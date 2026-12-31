export type CameraViewMode = 'third-person' | 'fpv';

export type StickMode = 'mode2' | 'mode1';

export type FlightAssistMode = 'gps' | 'cinematic' | 'sport';

export type FlightStatus = 'landed' | 'taking-off' | 'flying' | 'landing' | 'rth';

export interface HudVisibility {
  map: boolean;
  telemetry: boolean;
  compass: boolean;
  attitude: boolean;
  crosshair: boolean;
  joysticks: boolean;
  gimbalControls: boolean;
  flightButtons: boolean;
  cameraSwitcher: boolean;
  controlHints: boolean;
  batteryIndicator: boolean;
  stickLabels: boolean;
}

export interface DroneSettings {
  hud: HudVisibility;
  hapticsEnabled: boolean;
  stickMode: StickMode;
  flightAssist: FlightAssistMode;
  throttleSpringCenter: boolean;
  windEnabled: boolean;
  invertGimbalPitch: boolean;
  horizonLockFpv: boolean;
  defaultCamera: CameraViewMode;
}

export interface StickInput {
  /** Left-right axis in [-1, 1] */
  x: number;
  /** Up-down axis in [-1, 1] (+1 is up / forward) */
  y: number;
}

export interface ControlState {
  leftStick: StickInput;
  rightStick: StickInput;
  /** Gimbal pitch rate input in [-1, 1] (+1 tilts up) */
  gimbalPitchRate: number;
  /** Gimbal yaw rate input in [-1, 1] (+1 pans right) */
  gimbalYawRate: number;
  /** Optional direct boost multiplier (e.g. Shift key on desktop) */
  boost: boolean;
  /** Active hover brake (Spacebar or Brake button) */
  brake: boolean;
}

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface StaticColliderBox {
  id: string;
  kind: 'box';
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export interface StaticColliderCylinder {
  id: string;
  kind: 'cylinder';
  x: number;
  z: number;
  radius: number;
  minY: number;
  maxY: number;
  label?: string;
}

export type StaticCollider = StaticColliderBox | StaticColliderCylinder;

export type DynamicPropKind = 'ball' | 'balloon' | 'crate';

export interface DynamicPropState {
  id: string;
  kind: DynamicPropKind;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  mass: number;
  color: string;
  restitution: number;
  /** Rotation angles in radians for visual tumbling */
  rx: number;
  ry: number;
  rz: number;
  angularVx: number;
  angularVz: number;
  /** Anchor position for tethered balloons */
  anchorX?: number;
  anchorY?: number;
  anchorZ?: number;
  tetherLength?: number;
  /** Starting coordinates for reset */
  homeX: number;
  homeY: number;
  homeZ: number;
}

export interface DroneState {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Heading around Y axis in radians (0 faces -Z North) */
  yaw: number;
  yawRate: number;
  /** Visual tilt around local X axis in radians (negative = nose down forward) */
  pitch: number;
  /** Visual tilt around local Z axis in radians (negative = lean right) */
  roll: number;
  /** Gimbal tilt in degrees, clamped to [-90, 25] */
  gimbalPitchDeg: number;
  /** Gimbal pan relative to drone nose in degrees, clamped to [-60, 60] */
  gimbalYawDeg: number;
  /** Rotor spin angle (radians) */
  rotorAngle: number;
  /** Normalized motor thrust [0, 1] */
  throttleLevel: number;
  status: FlightStatus;
  /** Home coordinates for RTH */
  homeX: number;
  homeY: number;
  homeZ: number;
  /** Cumulative gentle simulation battery percentage (visual & educational; never traps free flight) */
  batteryPct: number;
  /** Seconds airborne */
  flightTimeSec: number;
  /** Current wind vector in m/s */
  windX: number;
  windZ: number;
  /** Pulse intensity [0, 1] when bouncing off an obstacle */
  impactFlash: number;
  /** Ground elevation directly underneath drone */
  groundY: number;
  /** Altitude above home pad (m) */
  altitudeAgl: number;
  /** Last impact strength for haptic triggers */
  pendingImpactStrength: number;
}

export interface TelemetrySnapshot {
  altitudeM: number;
  speedMs: number;
  verticalSpeedMs: number;
  distanceHomeM: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  gimbalPitchDeg: number;
  gimbalYawDeg: number;
  status: FlightStatus;
  batteryPct: number;
  flightTimeSec: number;
  windSpeedMs: number;
  windDirDeg: number;
  throttlePct: number;
  x: number;
  y: number;
  z: number;
  yawRad: number;
  props: Array<{id: string; kind: DynamicPropKind; x: number; z: number; color: string}>;
}

export interface WorldLandmark {
  id: string;
  name: string;
  kind:
    | 'helipad'
    | 'lighthouse'
    | 'pavilion'
    | 'turbine'
    | 'bridge'
    | 'tower'
    | 'gate'
    | 'container'
    | 'pier'
    | 'gazebo';
  x: number;
  z: number;
  radius: number;
  width?: number;
  depth?: number;
  rotation?: number;
  color: string;
}
