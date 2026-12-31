import type {
  ControlState,
  DroneSettings,
  DroneState,
  DynamicPropState,
  FlightAssistMode,
  StaticCollider,
  TelemetrySnapshot,
} from './types';
import {
  DRONE_HOME,
  MAX_ALTITUDE,
  WATER_LEVEL,
  WORLD_RADIUS,
  groundHeightAt,
} from './world-layout';

export const DRONE_RADIUS = 0.62;
export const DRONE_HEIGHT_OFFSET = 0.14;
export const GIMBAL_PITCH_MIN = -90;
export const GIMBAL_PITCH_MAX = 25;
export const GIMBAL_YAW_MIN = -60;
export const GIMBAL_YAW_MAX = 60;
const GRAVITY = 9.81;

interface FlightProfile {
  maxHorizSpeed: number;
  maxVertSpeed: number;
  maxYawRate: number;
  horizAccel: number;
  vertAccel: number;
  drag: number;
  vertDrag: number;
  maxTiltRad: number;
  gimbalSpeedDeg: number;
}

const FLIGHT_PROFILES: Record<FlightAssistMode, FlightProfile> = {
  cinematic: {
    maxHorizSpeed: 7.5,
    maxVertSpeed: 3.5,
    maxYawRate: 1.15,
    horizAccel: 8.5,
    vertAccel: 6.5,
    drag: 2.8,
    vertDrag: 3.6,
    maxTiltRad: 0.22,
    gimbalSpeedDeg: 42,
  },
  gps: {
    maxHorizSpeed: 13.5,
    maxVertSpeed: 6.0,
    maxYawRate: 1.85,
    horizAccel: 17.0,
    vertAccel: 11.5,
    drag: 2.4,
    vertDrag: 3.2,
    maxTiltRad: 0.36,
    gimbalSpeedDeg: 68,
  },
  sport: {
    maxHorizSpeed: 23.0,
    maxVertSpeed: 9.5,
    maxYawRate: 2.8,
    horizAccel: 28.0,
    vertAccel: 16.0,
    drag: 1.15,
    vertDrag: 2.0,
    maxTiltRad: 0.54,
    gimbalSpeedDeg: 85,
  },
};

export function createInitialDroneState(): DroneState {
  const groundY = groundHeightAt(DRONE_HOME.x, DRONE_HOME.z);
  return {
    x: DRONE_HOME.x,
    y: groundY + DRONE_HEIGHT_OFFSET,
    z: DRONE_HOME.z,
    vx: 0,
    vy: 0,
    vz: 0,
    yaw: -0.68, // Initial heading faces diagonally toward the coastal lighthouse & flight gates
    yawRate: 0,
    pitch: 0,
    roll: 0,
    gimbalPitchDeg: -10,
    gimbalYawDeg: 0,
    rotorAngle: 0,
    throttleLevel: 0.14,
    status: 'landed',
    homeX: DRONE_HOME.x,
    homeY: groundY + DRONE_HEIGHT_OFFSET,
    homeZ: DRONE_HOME.z,
    batteryPct: 100,
    flightTimeSec: 0,
    windX: 0,
    windZ: 0,
    impactFlash: 0,
    groundY,
    altitudeAgl: 0,
    pendingImpactStrength: 0,
  };
}

export function applyDeadzoneAndExpo(value: number, deadzone = 0.05, expo = 0.3): number {
  const clamped = Math.max(-1, Math.min(1, value));
  const abs = Math.abs(clamped);
  if (abs <= deadzone) return 0;
  const normalized = (abs - deadzone) / (1 - deadzone);
  const curved = (1 - expo) * normalized + expo * normalized * normalized * normalized;
  return Math.sign(clamped) * curved;
}

export function clampGimbalPitch(deg: number): number {
  return Math.max(GIMBAL_PITCH_MIN, Math.min(GIMBAL_PITCH_MAX, deg));
}

export function clampGimbalYaw(deg: number): number {
  return Math.max(GIMBAL_YAW_MIN, Math.min(GIMBAL_YAW_MAX, deg));
}

export function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

export function normalizeHeadingDeg(yawRad: number): number {
  // yaw = 0 faces -Z (North 0°), turning right (-yaw) increases heading clockwise toward East 90°
  const rawDeg = ((-yawRad * 180) / Math.PI) % 360;
  return (rawDeg + 360) % 360;
}

export interface MappedAxes {
  throttle: number; // +1 up, -1 down
  yaw: number; // +1 turn left (CCW), -1 turn right (CW)
  pitch: number; // +1 forward, -1 backward
  roll: number; // +1 right, -1 left
}

/**
 * Maps physical left/right joysticks according to real-world RC Transmitter conventions.
 * Mode 2 (most common worldwide, DJI default):
 *   Left Stick: Throttle (Y) / Yaw (X)
 *   Right Stick: Pitch (Y) / Roll (X)
 * Mode 1:
 *   Left Stick: Pitch (Y) / Yaw (X)
 *   Right Stick: Throttle (Y) / Roll (X)
 */
export function mapSticksToFlightAxes(
  control: ControlState,
  stickMode: DroneSettings['stickMode'],
): MappedAxes {
  const lx = applyDeadzoneAndExpo(control.leftStick.x);
  const ly = applyDeadzoneAndExpo(control.leftStick.y);
  const rx = applyDeadzoneAndExpo(control.rightStick.x);
  const ry = applyDeadzoneAndExpo(control.rightStick.y);

  if (stickMode === 'mode1') {
    return {
      throttle: ry,
      yaw: -lx,
      pitch: ly,
      roll: rx,
    };
  }
  return {
    throttle: ly,
    yaw: -lx,
    pitch: ry,
    roll: rx,
  };
}

function getSupportHeightAt(
  x: number,
  z: number,
  currentY: number,
  colliders: StaticCollider[],
): number {
  let highest = Math.max(groundHeightAt(x, z), WATER_LEVEL + 0.05);
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind === 'box') {
      if (
        x >= c.minX - DRONE_RADIUS * 0.45 &&
        x <= c.maxX + DRONE_RADIUS * 0.45 &&
        z >= c.minZ - DRONE_RADIUS * 0.45 &&
        z <= c.maxZ + DRONE_RADIUS * 0.45 &&
        currentY >= c.maxY - 0.55
      ) {
        if (c.maxY > highest) highest = c.maxY;
      }
    }
  }
  return highest;
}

function resolveDroneColliderOverlap(drone: DroneState, colliders: StaticCollider[]): number {
  let maxImpact = 0;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    if (c.kind === 'cylinder') {
      if (drone.y < c.minY - DRONE_HEIGHT_OFFSET || drone.y > c.maxY + DRONE_HEIGHT_OFFSET) {
        continue;
      }
      const dx = drone.x - c.x;
      const dz = drone.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minDist = c.radius + DRONE_RADIUS;
      if (dist < minDist) {
        const nx = dist > 0.0001 ? dx / dist : 1;
        const nz = dist > 0.0001 ? dz / dist : 0;
        drone.x = c.x + nx * minDist;
        drone.z = c.z + nz * minDist;
        const vn = drone.vx * nx + drone.vz * nz;
        if (vn < 0) {
          maxImpact = Math.max(maxImpact, -vn);
          drone.vx -= 1.45 * vn * nx;
          drone.vz -= 1.45 * vn * nz;
        }
      }
    } else {
      // AABB collision (expand by drone radius in XZ, small half-height in Y)
      const halfH = 0.28;
      const closestX = Math.max(c.minX, Math.min(drone.x, c.maxX));
      const closestY = Math.max(c.minY, Math.min(drone.y, c.maxY));
      const closestZ = Math.max(c.minZ, Math.min(drone.z, c.maxZ));

      const dx = drone.x - closestX;
      const dy = drone.y - closestY;
      const dz = drone.z - closestZ;

      const distSq = dx * dx + dy * dy + dz * dz;
      const r = DRONE_RADIUS;
      if (distSq < r * r) {
        // Landable top surface when approaching from above
        if (drone.y >= c.maxY - halfH * 0.65 && drone.vy <= 0.4) {
          const impact = -drone.vy;
          drone.y = c.maxY + DRONE_HEIGHT_OFFSET;
          if (drone.vy < -1.5) {
            maxImpact = Math.max(maxImpact, impact);
            drone.vy = -drone.vy * 0.25;
          } else {
            drone.vy = 0;
          }
          continue;
        }

        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const nx = dx / dist;
          const ny = dy / dist;
          const nz = dz / dist;
          const pen = r - dist;
          drone.x += nx * pen;
          drone.y += ny * pen;
          drone.z += nz * pen;
          const vn = drone.vx * nx + drone.vy * ny + drone.vz * nz;
          if (vn < 0) {
            maxImpact = Math.max(maxImpact, -vn);
            drone.vx -= 1.45 * vn * nx;
            drone.vy -= 1.45 * vn * ny;
            drone.vz -= 1.45 * vn * nz;
          }
        } else {
          // Fallback push upward out of box center
          drone.y = c.maxY + DRONE_HEIGHT_OFFSET;
          drone.vy = Math.max(0, drone.vy);
        }
      }
    }
  }
  return maxImpact;
}

export function stepDroneSimulation(
  drone: DroneState,
  control: ControlState,
  settings: DroneSettings,
  colliders: StaticCollider[],
  props: DynamicPropState[],
  rawDt: number,
  elapsedTimeSec: number,
): void {
  const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
  const profile = FLIGHT_PROFILES[settings.flightAssist];
  const boostMul = control.boost ? 1.45 : 1.0;

  drone.pendingImpactStrength = 0;
  drone.impactFlash = Math.max(0, drone.impactFlash - dt * 3.2);

  // Smooth wind gusts (deterministic sine harmonics when wind enabled)
  if (settings.windEnabled) {
    const targetWx = Math.sin(elapsedTimeSec * 0.27) * 2.4 + Math.cos(elapsedTimeSec * 0.71) * 1.1;
    const targetWz = Math.cos(elapsedTimeSec * 0.23) * 2.1 + Math.sin(elapsedTimeSec * 0.63) * 0.9;
    drone.windX = damp(drone.windX, targetWx, 1.8, dt);
    drone.windZ = damp(drone.windZ, targetWz, 1.8, dt);
  } else {
    drone.windX = damp(drone.windX, 0, 3.0, dt);
    drone.windZ = damp(drone.windZ, 0, 3.0, dt);
  }

  // Articulated gimbal control always responds regardless of landed/airborne status
  const pitchDir = settings.invertGimbalPitch ? -control.gimbalPitchRate : control.gimbalPitchRate;
  drone.gimbalPitchDeg = clampGimbalPitch(
    drone.gimbalPitchDeg + pitchDir * profile.gimbalSpeedDeg * dt,
  );
  drone.gimbalYawDeg = clampGimbalYaw(
    drone.gimbalYawDeg + control.gimbalYawRate * profile.gimbalSpeedDeg * dt,
  );

  const axes = mapSticksToFlightAxes(control, settings.stickMode);
  const supportY = getSupportHeightAt(drone.x, drone.z, drone.y, colliders);
  drone.groundY = supportY;

  const hasPilotMovement =
    Math.abs(axes.pitch) > 0.05 ||
    Math.abs(axes.roll) > 0.05 ||
    Math.abs(axes.throttle) > 0.05 ||
    Math.abs(axes.yaw) > 0.05;

  // Allow pilot stick input to cancel automated RTH / landing immediately
  if (drone.status === 'rth' && (hasPilotMovement || control.brake)) {
    drone.status = 'flying';
  }
  if (drone.status === 'landing' && (axes.throttle > 0.15 || Math.abs(axes.pitch) > 0.2)) {
    drone.status = 'flying';
  }

  // Auto takeoff when pilot pushes throttle up from landed state
  if (drone.status === 'landed' && axes.throttle > 0.18) {
    drone.status = 'flying';
  }

  // State-driven autopilot targets vs direct pilot control
  let targetVx = 0;
  let targetVy = 0;
  let targetVz = 0;
  let targetYawRate = 0;
  let useAutoTarget = false;

  if (drone.status === 'taking-off') {
    useAutoTarget = true;
    const takeoffGoalY = Math.max(supportY + 2.8, drone.homeY + 2.6);
    const errY = takeoffGoalY - drone.y;
    targetVy = Math.max(0.8, Math.min(3.4, errY * 2.2));
    if (errY < 0.18) {
      drone.status = 'flying';
    }
  } else if (drone.status === 'landing') {
    useAutoTarget = true;
    const distAbove = drone.y - (supportY + DRONE_HEIGHT_OFFSET);
    targetVy = distAbove > 1.8 ? -2.2 : -Math.max(0.65, distAbove * 1.15);
    if (distAbove <= 0.06) {
      drone.y = supportY + DRONE_HEIGHT_OFFSET;
      drone.vx = 0;
      drone.vy = 0;
      drone.vz = 0;
      drone.pitch = 0;
      drone.roll = 0;
      drone.status = 'landed';
    }
  } else if (drone.status === 'rth') {
    useAutoTarget = true;
    const dx = drone.homeX - drone.x;
    const dz = drone.homeZ - drone.z;
    const horizDist = Math.hypot(dx, dz);
    const cruiseAlt = Math.max(drone.homeY + 14, drone.y);
    if (horizDist > 1.2) {
      const targetHeading = Math.atan2(-dx, -dz);
      let angleDiff = targetHeading - drone.yaw;
      while (angleDiff > Math.PI) angleDiff -= Math.PI * 2;
      while (angleDiff < -Math.PI) angleDiff += Math.PI * 2;
      targetYawRate = Math.max(-1.6, Math.min(1.6, angleDiff * 2.4));

      const speed = Math.min(9.5, Math.max(1.5, horizDist * 0.9));
      targetVx = (dx / horizDist) * speed;
      targetVz = (dz / horizDist) * speed;
      targetVy = (cruiseAlt - drone.y) * 1.2;
    } else {
      drone.status = 'landing';
    }
  }

  if (drone.status === 'landed') {
    drone.y = supportY + DRONE_HEIGHT_OFFSET;
    drone.vx = 0;
    drone.vy = 0;
    drone.vz = 0;
    drone.yawRate = damp(drone.yawRate, 0, 10, dt);
    drone.pitch = damp(drone.pitch, 0, 10, dt);
    drone.roll = damp(drone.roll, 0, 10, dt);
    drone.throttleLevel = damp(drone.throttleLevel, 0.08, 6, dt);
    // Idle arm spin for lively pre-flight look
    drone.rotorAngle += dt * 4.5;
  } else {
    drone.flightTimeSec += dt;
    // Gentle educational battery drain (never strands player; softly cycles at 12%)
    drone.batteryPct = Math.max(12, drone.batteryPct - dt * 0.065);

    if (useAutoTarget) {
      drone.yawRate = damp(drone.yawRate, targetYawRate, 8, dt);
      drone.yaw += drone.yawRate * dt;
      drone.vx = damp(drone.vx, targetVx, 3.8, dt);
      drone.vy = damp(drone.vy, targetVy, 4.2, dt);
      drone.vz = damp(drone.vz, targetVz, 3.8, dt);
    } else if (control.brake) {
      drone.yawRate = damp(drone.yawRate, 0, 10, dt);
      drone.vx = damp(drone.vx, 0, 7.2, dt);
      drone.vy = damp(drone.vy, 0, 7.2, dt);
      drone.vz = damp(drone.vz, 0, 7.2, dt);
    } else {
      // Yaw rotation (local Y axis)
      drone.yawRate = damp(drone.yawRate, axes.yaw * profile.maxYawRate, 9.0, dt);
      drone.yaw += drone.yawRate * dt;

      // Heading basis vectors (forward = -Z at yaw = 0)
      const sinY = Math.sin(drone.yaw);
      const cosY = Math.cos(drone.yaw);
      const fwdX = -sinY;
      const fwdZ = -cosY;
      const rightX = cosY;
      const rightZ = -sinY;

      const maxSpeed = profile.maxHorizSpeed * boostMul;
      const desiredMoveX = (fwdX * axes.pitch + rightX * axes.roll) * maxSpeed;
      const desiredMoveZ = (fwdZ * axes.pitch + rightZ * axes.roll) * maxSpeed;

      // Assist-mode acceleration vs momentum feel
      const hasHorizInput = Math.abs(axes.pitch) > 0.01 || Math.abs(axes.roll) > 0.01;
      if (hasHorizInput) {
        drone.vx = damp(drone.vx, desiredMoveX + drone.windX, profile.horizAccel / 4.2, dt);
        drone.vz = damp(drone.vz, desiredMoveZ + drone.windZ, profile.horizAccel / 4.2, dt);
      } else {
        // GPS & Cinematic brake smoothly against air resistance; Sport keeps more momentum glide
        const stopDrag = settings.flightAssist === 'sport' ? profile.drag : profile.drag * 1.45;
        const windTargetX = settings.flightAssist === 'gps' ? 0 : drone.windX;
        const windTargetZ = settings.flightAssist === 'gps' ? 0 : drone.windZ;
        drone.vx = damp(drone.vx, windTargetX, stopDrag, dt);
        drone.vz = damp(drone.vz, windTargetZ, stopDrag, dt);
      }

      // Vertical thrust with subtle ground-effect cushion when flying low
      const aglLocal = Math.max(0, drone.y - (supportY + DRONE_HEIGHT_OFFSET));
      const groundEffect = aglLocal < 1.5 ? (1 - aglLocal / 1.5) * 0.42 : 0;
      const desiredVy = axes.throttle * profile.maxVertSpeed * (control.boost ? 1.25 : 1) + groundEffect * (axes.throttle >= -0.05 ? 0.35 : 0);

      if (Math.abs(axes.throttle) > 0.01) {
        drone.vy = damp(drone.vy, desiredVy, profile.vertAccel / 2.2, dt);
      } else {
        // Altitude hold in GPS/Cinematic; subtle gentle settle in Sport
        const idleSink = settings.flightAssist === 'sport' ? -0.18 : 0;
        drone.vy = damp(drone.vy, idleSink, profile.vertDrag, dt);
      }
    }

    // Integrate position
    drone.x += drone.vx * dt;
    drone.y += drone.vy * dt;
    drone.z += drone.vz * dt;

    // Soft outer perimeter fence (gentle pushback inside coastal park horizon)
    const distOrigin = Math.hypot(drone.x, drone.z);
    if (distOrigin > WORLD_RADIUS - 6) {
      const nx = drone.x / distOrigin;
      const nz = drone.z / distOrigin;
      drone.x = nx * (WORLD_RADIUS - 6);
      drone.z = nz * (WORLD_RADIUS - 6);
      const vn = drone.vx * nx + drone.vz * nz;
      if (vn > 0) {
        drone.vx -= vn * 1.15 * nx;
        drone.vz -= vn * 1.15 * nz;
      }
    }

    // Ceiling clamp
    const ceilingY = drone.homeY + MAX_ALTITUDE;
    if (drone.y > ceilingY) {
      drone.y = ceilingY;
      drone.vy = Math.min(0, drone.vy);
    }

    // Static obstacle collisions
    const colImpact = resolveDroneColliderOverlap(drone, colliders);
    if (colImpact > 1.2) {
      drone.impactFlash = Math.min(1, colImpact / 8);
      drone.pendingImpactStrength = Math.max(drone.pendingImpactStrength, Math.min(1, colImpact / 10));
    }

    // Ground & water surface contact
    const newSupportY = getSupportHeightAt(drone.x, drone.z, drone.y, colliders);
    drone.groundY = newSupportY;
    const minAllowedY = newSupportY + DRONE_HEIGHT_OFFSET;
    if (drone.y <= minAllowedY) {
      const impact = -drone.vy;
      drone.y = minAllowedY;
      if (impact > 3.2) {
        drone.vy = impact * 0.22;
        drone.impactFlash = Math.min(1, impact / 10);
        drone.pendingImpactStrength = Math.max(drone.pendingImpactStrength, Math.min(1, impact / 10));
      } else {
        drone.vy = 0;
        if (axes.throttle < -0.3 && drone.status === 'flying') {
          drone.vx = damp(drone.vx, 0, 8, dt);
          drone.vz = damp(drone.vz, 0, 8, dt);
          drone.status = 'landed';
        }
      }
    }

    // Compute expressive physical pitch & roll tilt from local velocity + acceleration
    const sinY = Math.sin(drone.yaw);
    const cosY = Math.cos(drone.yaw);
    const localFwdVel = drone.vx * -sinY + drone.vz * -cosY;
    const localRightVel = drone.vx * cosY + drone.vz * -sinY;

    const targetPitch = -Math.max(
      -profile.maxTiltRad,
      Math.min(profile.maxTiltRad, (localFwdVel / (profile.maxHorizSpeed || 1)) * profile.maxTiltRad),
    );
    const targetRoll = -Math.max(
      -profile.maxTiltRad,
      Math.min(profile.maxTiltRad, (localRightVel / (profile.maxHorizSpeed || 1)) * profile.maxTiltRad),
    );

    drone.pitch = damp(drone.pitch, targetPitch, 9.5, dt);
    drone.roll = damp(drone.roll, targetRoll, 9.5, dt);

    // Visual rotor speed correlates with total thrust demand
    const horizFactor = Math.min(1, Math.hypot(drone.vx, drone.vz) / 14);
    const climbFactor = Math.max(-0.25, Math.min(0.45, drone.vy / 8));
    const targetThrottle = Math.max(0.28, Math.min(1, 0.56 + climbFactor * 0.5 + horizFactor * 0.2));
    drone.throttleLevel = damp(drone.throttleLevel, targetThrottle, 8, dt);
    drone.rotorAngle += dt * (18 + drone.throttleLevel * 44);
  }

  drone.altitudeAgl = Math.max(0, drone.y - drone.homeY);

  // Step interactive dynamic physics props (balls, tethered balloons, foam crates)
  stepDynamicProps(drone, props, colliders, settings, dt, elapsedTimeSec);
}

export function stepDynamicProps(
  drone: DroneState,
  props: DynamicPropState[],
  colliders: StaticCollider[],
  settings: DroneSettings,
  dt: number,
  elapsedTimeSec: number,
): void {
  const rotorActive = drone.status !== 'landed' || drone.throttleLevel > 0.2;

  for (let i = 0; i < props.length; i++) {
    const p = props[i];

    // 1. Rotor downwash airflow push beneath the drone
    if (rotorActive) {
      const dx = p.x - drone.x;
      const dz = p.z - drone.z;
      const dy = drone.y - p.y;
      const horizDist = Math.hypot(dx, dz);
      if (dy > 0.2 && dy < 7.2 && horizDist < 3.6) {
        const vertFalloff = 1 - dy / 7.2;
        const radFalloff = 1 - horizDist / 3.6;
        const strength = (1.8 + drone.throttleLevel * 4.5) * vertFalloff * radFalloff / p.mass;
        const nx = horizDist > 0.05 ? dx / horizDist : Math.cos(elapsedTimeSec + i);
        const nz = horizDist > 0.05 ? dz / horizDist : Math.sin(elapsedTimeSec + i);
        p.vx += nx * strength * dt * 2.2;
        p.vz += nz * strength * dt * 2.2;
        if (p.kind === 'balloon') {
          p.vy -= strength * dt * 1.4;
        }
      }
    }

    // 2. Direct drone-to-prop bump physics
    const cdx = p.x - drone.x;
    const cdy = p.y - drone.y;
    const cdz = p.z - drone.z;
    const dist = Math.hypot(cdx, cdy, cdz);
    const minDist = p.radius + DRONE_RADIUS;
    if (dist < minDist && dist > 0.0001) {
      const nx = cdx / dist;
      const ny = cdy / dist;
      const nz = cdz / dist;
      const pen = minDist - dist;

      // Move prop mainly; light pushback on drone
      p.x += nx * pen * 0.85;
      p.y += ny * pen * 0.85;
      p.z += nz * pen * 0.85;
      drone.x -= nx * pen * 0.15;
      drone.z -= nz * pen * 0.15;

      const rvx = p.vx - drone.vx;
      const rvy = p.vy - drone.vy;
      const rvz = p.vz - drone.vz;
      const vn = rvx * nx + rvy * ny + rvz * nz;
      if (vn < 0) {
        const impulse = (-(1 + p.restitution) * vn) / (1 / p.mass + 0.35);
        p.vx += (impulse / p.mass) * nx;
        p.vy += (impulse / p.mass) * ny;
        p.vz += (impulse / p.mass) * nz;
        drone.vx -= impulse * 0.22 * nx;
        drone.vz -= impulse * 0.22 * nz;

        if (-vn > 1.4) {
          drone.pendingImpactStrength = Math.max(
            drone.pendingImpactStrength,
            Math.min(0.65, -vn / 12),
          );
        }
      }
    }

    // 3. Kind-specific environmental forces
    if (p.kind === 'balloon') {
      const ax = p.anchorX ?? p.homeX;
      const ay = p.anchorY ?? 0;
      const az = p.anchorZ ?? p.homeZ;
      const maxLen = p.tetherLength ?? 6;

      // Buoyancy + subtle breeze sway
      p.vy += 2.6 * dt;
      p.vx += (Math.sin(elapsedTimeSec * 0.9 + i * 1.7) * 0.6 + drone.windX * 0.35) * dt;
      p.vz += (Math.cos(elapsedTimeSec * 0.75 + i * 2.1) * 0.6 + drone.windZ * 0.35) * dt;

      // Air damping
      p.vx *= Math.exp(-1.2 * dt);
      p.vy *= Math.exp(-1.6 * dt);
      p.vz *= Math.exp(-1.2 * dt);

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Tether length constraint
      const tx = p.x - ax;
      const ty = p.y - ay;
      const tz = p.z - az;
      const tDist = Math.hypot(tx, ty, tz);
      if (tDist > maxLen && tDist > 0.001) {
        const inv = maxLen / tDist;
        p.x = ax + tx * inv;
        p.y = ay + ty * inv;
        p.z = az + tz * inv;
        const radialDot = (p.vx * tx + p.vy * ty + p.vz * tz) / tDist;
        if (radialDot > 0) {
          p.vx -= (radialDot * tx) / tDist;
          p.vy -= (radialDot * ty) / tDist;
          p.vz -= (radialDot * tz) / tDist;
        }
      }

      const ground = groundHeightAt(p.x, p.z) + p.radius;
      if (p.y < ground) {
        p.y = ground;
        p.vy = Math.abs(p.vy) * 0.4;
      }
    } else {
      // Gravity for balls and crates
      p.vy -= GRAVITY * dt;
      if (settings.windEnabled && p.kind === 'ball') {
        p.vx += drone.windX * 0.12 * dt;
        p.vz += drone.windZ * 0.12 * dt;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;

      // Terrain & water floor
      const terrainY = groundHeightAt(p.x, p.z);
      const floorY = Math.max(terrainY, WATER_LEVEL + p.radius * 0.15) + p.radius;
      if (p.y <= floorY) {
        p.y = floorY;
        if (p.vy < -1.0) {
          p.vy = -p.vy * p.restitution;
        } else {
          p.vy = 0;
        }
        const friction = p.kind === 'crate' ? 4.8 : 1.35;
        p.vx *= Math.exp(-friction * dt);
        p.vz *= Math.exp(-friction * dt);
      } else {
        p.vx *= Math.exp(-0.25 * dt);
        p.vz *= Math.exp(-0.25 * dt);
      }

      // World boundary containment
      const d = Math.hypot(p.x, p.z);
      if (d > WORLD_RADIUS - 12) {
        const nx = p.x / d;
        const nz = p.z / d;
        p.x = nx * (WORLD_RADIUS - 12);
        p.z = nz * (WORLD_RADIUS - 12);
        const vn = p.vx * nx + p.vz * nz;
        if (vn > 0) {
          p.vx -= 1.6 * vn * nx;
          p.vz -= 1.6 * vn * nz;
        }
      }

      // Rolling / tumbling rotation
      if (p.kind === 'ball') {
        p.rx += (p.vz / p.radius) * dt;
        p.rz -= (p.vx / p.radius) * dt;
      } else {
        p.rx += (p.vz / p.radius) * dt * 0.4;
        p.rz -= (p.vx / p.radius) * dt * 0.4;
        p.rx = damp(p.rx, Math.round(p.rx / (Math.PI / 2)) * (Math.PI / 2), 2.5, dt);
        p.rz = damp(p.rz, Math.round(p.rz / (Math.PI / 2)) * (Math.PI / 2), 2.5, dt);
      }
    }

    // 4. Static collider bounce for props
    for (let j = 0; j < colliders.length; j++) {
      const c = colliders[j];
      if (c.kind === 'cylinder') {
        if (p.y < c.minY || p.y > c.maxY) continue;
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const distC = Math.hypot(dx, dz);
        const minC = c.radius + p.radius;
        if (distC < minC && distC > 0.0001) {
          const nx = dx / distC;
          const nz = dz / distC;
          p.x = c.x + nx * minC;
          p.z = c.z + nz * minC;
          const vn = p.vx * nx + p.vz * nz;
          if (vn < 0) {
            p.vx -= (1 + p.restitution) * vn * nx;
            p.vz -= (1 + p.restitution) * vn * nz;
          }
        }
      }
    }
  }

  // 5. Simple prop-to-prop elastic separation
  for (let i = 0; i < props.length; i++) {
    for (let j = i + 1; j < props.length; j++) {
      const a = props[i];
      const b = props[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dz = b.z - a.z;
      const minD = a.radius + b.radius;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < minD * minD && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const nx = dx / dist;
        const ny = dy / dist;
        const nz = dz / dist;
        const pen = minD - dist;
        const invSum = 1 / a.mass + 1 / b.mass;
        const ratioA = 1 / a.mass / invSum;
        const ratioB = 1 / b.mass / invSum;

        a.x -= nx * pen * ratioA;
        a.y -= ny * pen * ratioA;
        a.z -= nz * pen * ratioA;
        b.x += nx * pen * ratioB;
        b.y += ny * pen * ratioB;
        b.z += nz * pen * ratioB;

        const rvx = b.vx - a.vx;
        const rvy = b.vy - a.vy;
        const rvz = b.vz - a.vz;
        const vn = rvx * nx + rvy * ny + rvz * nz;
        if (vn < 0) {
          const e = Math.min(a.restitution, b.restitution);
          const imp = (-(1 + e) * vn) / invSum;
          a.vx -= (imp / a.mass) * nx;
          a.vy -= (imp / a.mass) * ny;
          a.vz -= (imp / a.mass) * nz;
          b.vx += (imp / b.mass) * nx;
          b.vy += (imp / b.mass) * ny;
          b.vz += (imp / b.mass) * nz;
        }
      }
    }
  }
}

export function buildTelemetrySnapshot(
  drone: DroneState,
  props: DynamicPropState[],
): TelemetrySnapshot {
  const windSpeedMs = Math.hypot(drone.windX, drone.windZ);
  const windDirDeg =
    windSpeedMs > 0.05 ? ((Math.atan2(drone.windX, -drone.windZ) * 180) / Math.PI + 360) % 360 : 0;

  return {
    altitudeM: drone.altitudeAgl,
    speedMs: Math.hypot(drone.vx, drone.vz),
    verticalSpeedMs: drone.vy,
    distanceHomeM: Math.hypot(drone.x - drone.homeX, drone.z - drone.homeZ),
    headingDeg: normalizeHeadingDeg(drone.yaw),
    pitchDeg: (drone.pitch * 180) / Math.PI,
    rollDeg: (drone.roll * 180) / Math.PI,
    gimbalPitchDeg: drone.gimbalPitchDeg,
    gimbalYawDeg: drone.gimbalYawDeg,
    status: drone.status,
    batteryPct: drone.batteryPct,
    flightTimeSec: drone.flightTimeSec,
    windSpeedMs,
    windDirDeg,
    throttlePct: drone.throttleLevel * 100,
    x: drone.x,
    y: drone.y,
    z: drone.z,
    yawRad: drone.yaw,
    props: props.map((p) => ({id: p.id, kind: p.kind, x: p.x, z: p.z, color: p.color})),
  };
}
