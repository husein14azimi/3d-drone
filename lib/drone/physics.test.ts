import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDeadzoneAndExpo,
  clampGimbalPitch,
  clampGimbalYaw,
  createInitialDroneState,
  mapSticksToFlightAxes,
  normalizeHeadingDeg,
  stepDroneSimulation,
} from './physics';
import {DEFAULT_DRONE_SETTINGS, mergeSettings} from './settings';
import type {ControlState, DynamicPropState, StaticCollider} from './types';

function emptyControl(): ControlState {
  return {
    leftStick: {x: 0, y: 0},
    rightStick: {x: 0, y: 0},
    gimbalPitchRate: 0,
    gimbalYawRate: 0,
    boost: false,
    brake: false,
  };
}

function defaultSettings() {
  return {
    ...DEFAULT_DRONE_SETTINGS,
    hud: {...DEFAULT_DRONE_SETTINGS.hud},
  };
}

test('deadzone filters tiny stick drift and preserves full range', () => {
  assert.equal(applyDeadzoneAndExpo(0.03), 0);
  assert.equal(applyDeadzoneAndExpo(-0.04), 0);
  assert.ok(Math.abs(applyDeadzoneAndExpo(1) - 1) < 1e-6);
  assert.ok(Math.abs(applyDeadzoneAndExpo(-1) + 1) < 1e-6);
  assert.ok(applyDeadzoneAndExpo(0.5) < 0.5, 'expo softens mid-stick precision');
});

test('Mode 2 and Mode 1 map transmitter sticks correctly', () => {
  const control = emptyControl();
  control.leftStick = {x: 0.5, y: 0.8};
  control.rightStick = {x: -0.4, y: 0.6};

  const m2 = mapSticksToFlightAxes(control, 'mode2');
  assert.ok(m2.throttle > 0.5, 'Mode 2 throttle is left stick Y');
  assert.ok(m2.pitch > 0.3, 'Mode 2 pitch is right stick Y');
  assert.ok(m2.yaw < 0, 'Pushing stick right produces negative yaw (clockwise)');
  assert.ok(m2.roll < 0, 'Mode 2 roll is right stick X');

  const m1 = mapSticksToFlightAxes(control, 'mode1');
  assert.ok(m1.throttle > 0.3 && m1.throttle < m2.throttle, 'Mode 1 throttle is right stick Y');
  assert.ok(m1.pitch > 0.5, 'Mode 1 pitch is left stick Y');
});

test('gimbal clamps strictly within real-world mechanical limits', () => {
  assert.equal(clampGimbalPitch(-140), -90);
  assert.equal(clampGimbalPitch(60), 25);
  assert.equal(clampGimbalPitch(-22), -22);
  assert.equal(clampGimbalYaw(-120), -60);
  assert.equal(clampGimbalYaw(90), 60);
});

test('heading normalization maps 0 rad to North 0 deg and right turn to East 90 deg', () => {
  assert.equal(Math.round(normalizeHeadingDeg(0)), 0);
  assert.equal(Math.round(normalizeHeadingDeg(-Math.PI / 2)), 90);
  assert.equal(Math.round(normalizeHeadingDeg(Math.PI / 2)), 270);
});

test('drone takes off and climbs when pilot pushes throttle up', () => {
  const drone = createInitialDroneState();
  const control = emptyControl();
  control.leftStick.y = 0.8;
  const settings = defaultSettings();

  for (let i = 0; i < 60; i++) {
    stepDroneSimulation(drone, control, settings, [], [], 0.016, i * 0.016);
  }

  assert.equal(drone.status, 'flying');
  assert.ok(drone.altitudeAgl > 1.5, `Expected altitude > 1.5m, got ${drone.altitudeAgl}`);
  assert.ok(drone.vy > 0.5);
});

test('gimbal responds to input while drone is landed', () => {
  const drone = createInitialDroneState();
  const control = emptyControl();
  control.gimbalPitchRate = -1;
  control.gimbalYawRate = 1;
  const settings = defaultSettings();

  const startPitch = drone.gimbalPitchDeg;
  const startYaw = drone.gimbalYawDeg;

  for (let i = 0; i < 30; i++) {
    stepDroneSimulation(drone, control, settings, [], [], 0.016, i * 0.016);
  }

  assert.ok(drone.gimbalPitchDeg < startPitch);
  assert.ok(drone.gimbalYawDeg > startYaw);
});

test('static cylinder collider blocks drone from flying through tower', () => {
  const drone = createInitialDroneState();
  drone.status = 'flying';
  drone.yaw = 0; // facing -Z
  drone.x = 0;
  drone.y = 5;
  drone.z = 2;

  const tower: StaticCollider[] = [
    {id: 'tower', kind: 'cylinder', x: 0, z: -2, radius: 1.5, minY: 0, maxY: 20},
  ];
  const control = emptyControl();
  control.rightStick.y = 1.0; // fly forward into tower
  const settings = defaultSettings();

  for (let i = 0; i < 120; i++) {
    stepDroneSimulation(drone, control, settings, tower, [], 0.016, i * 0.016);
  }

  const distToCenter = Math.hypot(drone.x - 0, drone.z - -2);
  assert.ok(distToCenter >= 1.5 + 0.55, `Drone penetrated tower: dist=${distToCenter}`);
});

test('drone bumps and moves dynamic physics ball', () => {
  const drone = createInitialDroneState();
  drone.status = 'flying';
  drone.yaw = 0;
  drone.x = 0;
  drone.y = 1.0;
  drone.z = 0;
  drone.vz = -6.0;

  const ball: DynamicPropState = {
    id: 'test-ball',
    kind: 'ball',
    x: 0,
    y: 0.9,
    z: -1.3,
    vx: 0,
    vy: 0,
    vz: 0,
    radius: 0.9,
    mass: 0.8,
    color: '#ef4444',
    restitution: 0.7,
    rx: 0,
    ry: 0,
    rz: 0,
    angularVx: 0,
    angularVz: 0,
    homeX: 0,
    homeY: 0.9,
    homeZ: -1.3,
  };

  const settings = defaultSettings();
  stepDroneSimulation(drone, emptyControl(), settings, [], [ball], 0.02, 0.02);

  assert.ok(ball.vz < -1.0, `Expected ball pushed forward (-Z), got vz=${ball.vz}`);
  assert.ok(ball.z < -1.3);
});

test('Return To Home steers drone back toward helipad', () => {
  const drone = createInitialDroneState();
  drone.status = 'rth';
  drone.x = 25;
  drone.y = 12;
  drone.z = 0;

  const startDist = Math.hypot(drone.x - drone.homeX, drone.z - drone.homeZ);
  const settings = defaultSettings();

  for (let i = 0; i < 90; i++) {
    stepDroneSimulation(drone, emptyControl(), settings, [], [], 0.016, i * 0.016);
  }

  const endDist = Math.hypot(drone.x - drone.homeX, drone.z - drone.homeZ);
  assert.ok(endDist < startDist - 5, `RTH should close distance: start=${startDist}, end=${endDist}`);
});

test('settings merge safely handles partial or malformed stored JSON', () => {
  const merged = mergeSettings({
    hud: {map: false, compass: 'bad-value'},
    stickMode: 'mode1',
    windEnabled: true,
    unknownKey: 42,
  });

  assert.equal(merged.hud.map, false);
  assert.equal(merged.hud.compass, true);
  assert.equal(merged.hud.telemetry, true);
  assert.equal(merged.stickMode, 'mode1');
  assert.equal(merged.windEnabled, true);
  assert.equal(merged.hapticsEnabled, true);
});
