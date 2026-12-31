import type {DynamicPropState, StaticCollider, WorldLandmark} from './types';

export const WORLD_RADIUS = 135;
export const MAX_ALTITUDE = 85;
export const WATER_LEVEL = -1.6;
export const DRONE_HOME = {x: 0, y: 0.14, z: 0};

/**
 * Deterministic ground elevation used identically by the 3D terrain mesh,
 * prop placement, drone physics, and contact shadows.
 */
export function groundHeightAt(x: number, z: number): number {
  const distFromCenter = Math.hypot(x, z);

  // Flat paved plaza around the main helipad
  if (distFromCenter < 14) {
    return 0;
  }

  // Smooth blend outward from plaza
  const plazaBlend = Math.min(1, Math.max(0, (distFromCenter - 14) / 14));

  // Gentle rolling coastal meadow hills
  let h =
    (Math.sin(x * 0.032) * Math.cos(z * 0.028) * 1.45 +
      Math.sin((x + z) * 0.018) * 1.1 +
      Math.cos(x * 0.065 - z * 0.05) * 0.45) *
    plazaBlend;

  // North ridge behind the wind turbines
  if (z < -42) {
    const ridgeT = Math.min(1, (-42 - z) / 48);
    h += ridgeT * ridgeT * 11.5;
  }

  // West hillock for radio tower
  const westTowerDist = Math.hypot(x + 56, z + 26);
  if (westTowerDist < 26) {
    const t = 1 - westTowerDist / 26;
    h += t * t * 6.5;
  }

  // East coastal inlet dipping smoothly below water level
  const eastCoastStart = 42 + Math.sin(z * 0.045) * 8;
  if (x > eastCoastStart) {
    const coastT = Math.min(1, (x - eastCoastStart) / 26);
    h = h * (1 - coastT) + -3.8 * coastT;
  }

  // Raised coastal peninsula for the Lighthouse at (x=76, z=-34)
  const lhDist = Math.hypot(x - 76, z + 34);
  if (lhDist < 18) {
    const t = 1 - lhDist / 18;
    const islandH = 2.6 * t + 0.5;
    if (islandH > h) h = islandH;
  }

  // South winding bay channel crossing south-east
  const southCoastStart = 58 + Math.cos(x * 0.04) * 9;
  if (z > southCoastStart) {
    const t = Math.min(1, (z - southCoastStart) / 28);
    h = Math.min(h, h * (1 - t) + -3.8 * t);
  }

  // Outer grassy berm around west/north-west boundary so world never feels abruptly cut off
  if (distFromCenter > 98 && x < 35 && z < 45) {
    const rimT = Math.min(1, (distFromCenter - 98) / 36);
    h += rimT * rimT * 14;
  }

  // Keep spawn flight corridor flat (to the east toward lighthouse pier)
  const pierStripDist = Math.abs(z - 4);
  if (x > 10 && x < 48 && pierStripDist < 7) {
    const t = 1 - pierStripDist / 7;
    h = h * (1 - t * 0.75) + 0.05 * t * 0.75;
  }

  // Flatten area around Modern Pavilion at (-30, 18)
  const pavDist = Math.hypot(x + 30, z - 18);
  if (pavDist < 16) {
    const t = Math.min(1, Math.max(0, (pavDist - 11) / 5));
    h = 0.25 * (1 - t) + h * t;
  }

  // Flatten area around Cargo & Shipping Container Yard at (-24, -26)
  const cargoDist = Math.hypot(x + 24, z + 26);
  if (cargoDist < 15) {
    const t = Math.min(1, Math.max(0, (cargoDist - 10) / 5));
    h = 0.2 * (1 - t) + h * t;
  }

  return h;
}

export interface FlightGateDef {
  id: string;
  x: number;
  z: number;
  rotation: number;
  width: number;
  height: number;
  color: string;
}

export const FLIGHT_GATES: FlightGateDef[] = [
  {id: 'gate-1', x: 0, z: -20, rotation: 0, width: 7.5, height: 6.2, color: '#f59e0b'},
  {id: 'gate-2', x: 18, z: -32, rotation: -0.55, width: 7.5, height: 6.2, color: '#0ea5e9'},
  {id: 'gate-3', x: 34, z: -18, rotation: -1.15, width: 7.2, height: 6.0, color: '#ef4444'},
  {id: 'gate-4', x: 26, z: 14, rotation: 0.45, width: 7.5, height: 6.0, color: '#10b981'},
  {id: 'gate-5', x: -6, z: 26, rotation: 0.85, width: 8.0, height: 6.4, color: '#f59e0b'},
  {id: 'gate-6', x: -16, z: -6, rotation: 1.4, width: 7.0, height: 5.8, color: '#0ea5e9'},
];

export const WIND_TURBINES = [
  {id: 'turbine-1', x: -24, z: -66},
  {id: 'turbine-2', x: 6, z: -72},
  {id: 'turbine-3', x: 34, z: -64},
];

export const CONTAINERS = [
  {id: 'container-1', x: -28, z: -24, rot: 0.08, color: '#d97706', w: 6.2, h: 2.7, d: 2.6},
  {id: 'container-2', x: -28, z: -27.4, rot: 0.02, color: '#0284c7', w: 6.2, h: 2.7, d: 2.6},
  {id: 'container-3', x: -28, z: -24, rot: 0.05, color: '#dc2626', w: 6.2, h: 2.7, d: 2.6, yOffset: 2.7},
  {id: 'container-4', x: -19, z: -31, rot: Math.PI / 2 - 0.12, color: '#0f766e', w: 6.0, h: 2.7, d: 2.6},
];

export const LIGHTHOUSE_POS = {x: 76, z: -34};
export const PAVILION_POS = {x: -30, z: 18};
export const RADIO_TOWER_POS = {x: -56, z: -26};
export const WATER_TOWER_POS = {x: -44, z: -2};
export const GAZEBO_POS = {x: -10.5, z: 9.5};
export const BRIDGE_POS = {x: 56, z: -4};
export const PIER_POS = {x: 54, z: 16};

export const WORLD_LANDMARKS: WorldLandmark[] = [
  {id: 'lm-helipad', name: 'Home Pad', kind: 'helipad', x: 0, z: 0, radius: 6.5, color: '#f59e0b'},
  {id: 'lm-gazebo', name: 'Control Deck', kind: 'gazebo', x: GAZEBO_POS.x, z: GAZEBO_POS.z, radius: 3.2, color: '#e2e8f0'},
  {id: 'lm-lighthouse', name: 'Lighthouse', kind: 'lighthouse', x: LIGHTHOUSE_POS.x, z: LIGHTHOUSE_POS.z, radius: 4.8, color: '#ef4444'},
  {id: 'lm-pavilion', name: 'Solar Pavilion', kind: 'pavilion', x: PAVILION_POS.x, z: PAVILION_POS.z, radius: 9.5, width: 15, depth: 10, color: '#38bdf8'},
  {id: 'lm-radio', name: 'Radio Mast', kind: 'tower', x: RADIO_TOWER_POS.x, z: RADIO_TOWER_POS.z, radius: 3.0, color: '#fb7185'},
  {id: 'lm-watertower', name: 'Water Tower', kind: 'tower', x: WATER_TOWER_POS.x, z: WATER_TOWER_POS.z, radius: 4.0, color: '#94a3b8'},
  {id: 'lm-bridge', name: 'Arch Bridge', kind: 'bridge', x: BRIDGE_POS.x, z: BRIDGE_POS.z, radius: 6, width: 22, depth: 6, color: '#cbd5e1'},
  {id: 'lm-pier', name: 'Harbor Pier', kind: 'pier', x: PIER_POS.x, z: PIER_POS.z, radius: 5, width: 20, depth: 4, color: '#b45309'},
  ...WIND_TURBINES.map((t, idx) => ({
    id: `lm-${t.id}`,
    name: `Turbine ${idx + 1}`,
    kind: 'turbine' as const,
    x: t.x,
    z: t.z,
    radius: 2.6,
    color: '#f8fafc',
  })),
  ...FLIGHT_GATES.map((g, idx) => ({
    id: `lm-${g.id}`,
    name: `Gate ${idx + 1}`,
    kind: 'gate' as const,
    x: g.x,
    z: g.z,
    radius: 3.2,
    rotation: g.rotation,
    color: g.color,
  })),
  ...CONTAINERS.slice(0, 2).map((c) => ({
    id: `lm-${c.id}`,
    name: 'Cargo',
    kind: 'container' as const,
    x: c.x,
    z: c.z,
    radius: 3.5,
    width: c.w,
    depth: c.d,
    rotation: c.rot,
    color: c.color,
  })),
];

export function buildStaticColliders(): StaticCollider[] {
  const colliders: StaticCollider[] = [];

  // Lighthouse cylindrical tower + lantern
  const lhGround = groundHeightAt(LIGHTHOUSE_POS.x, LIGHTHOUSE_POS.z);
  colliders.push({
    id: 'col-lighthouse',
    kind: 'cylinder',
    x: LIGHTHOUSE_POS.x,
    z: LIGHTHOUSE_POS.z,
    radius: 3.4,
    minY: lhGround,
    maxY: lhGround + 26,
    label: 'Lighthouse',
  });

  // Modern pavilion main body (rooftop is landable!)
  const pavGround = groundHeightAt(PAVILION_POS.x, PAVILION_POS.z);
  colliders.push({
    id: 'col-pavilion',
    kind: 'box',
    minX: PAVILION_POS.x - 7.4,
    maxX: PAVILION_POS.x + 7.4,
    minY: pavGround,
    maxY: pavGround + 5.6,
    minZ: PAVILION_POS.z - 4.9,
    maxZ: PAVILION_POS.z + 4.9,
    label: 'Solar Pavilion',
  });

  // Gazebo posts / roof canopy
  const gazGround = groundHeightAt(GAZEBO_POS.x, GAZEBO_POS.z);
  colliders.push({
    id: 'col-gazebo-roof',
    kind: 'box',
    minX: GAZEBO_POS.x - 2.6,
    maxX: GAZEBO_POS.x + 2.6,
    minY: gazGround + 2.9,
    maxY: gazGround + 3.45,
    minZ: GAZEBO_POS.z - 2.6,
    maxZ: GAZEBO_POS.z + 2.6,
    label: 'Control Deck Roof',
  });

  // Wind turbine masts
  for (const t of WIND_TURBINES) {
    const gy = groundHeightAt(t.x, t.z);
    colliders.push({
      id: `col-${t.id}`,
      kind: 'cylinder',
      x: t.x,
      z: t.z,
      radius: 1.05,
      minY: gy,
      maxY: gy + 26,
      label: t.id,
    });
  }

  // Radio tower central lattice
  const rtGround = groundHeightAt(RADIO_TOWER_POS.x, RADIO_TOWER_POS.z);
  colliders.push({
    id: 'col-radio-tower',
    kind: 'cylinder',
    x: RADIO_TOWER_POS.x,
    z: RADIO_TOWER_POS.z,
    radius: 1.5,
    minY: rtGround,
    maxY: rtGround + 32,
    label: 'Radio Mast',
  });

  // Water tower tank & stilts
  const wtGround = groundHeightAt(WATER_TOWER_POS.x, WATER_TOWER_POS.z);
  colliders.push({
    id: 'col-water-tower-tank',
    kind: 'cylinder',
    x: WATER_TOWER_POS.x,
    z: WATER_TOWER_POS.z,
    radius: 3.3,
    minY: wtGround + 8.5,
    maxY: wtGround + 15.2,
    label: 'Water Tower',
  });

  // Shipping containers (landable on top!)
  for (const c of CONTAINERS) {
    const gy = groundHeightAt(c.x, c.z) + (c.yOffset ?? 0);
    const halfW = Math.abs(Math.cos(c.rot)) * (c.w / 2) + Math.abs(Math.sin(c.rot)) * (c.d / 2);
    const halfD = Math.abs(Math.sin(c.rot)) * (c.w / 2) + Math.abs(Math.cos(c.rot)) * (c.d / 2);
    colliders.push({
      id: `col-${c.id}`,
      kind: 'box',
      minX: c.x - halfW,
      maxX: c.x + halfW,
      minY: gy,
      maxY: gy + c.h,
      minZ: c.z - halfD,
      maxZ: c.z + halfD,
      label: 'Cargo Container',
    });
  }

  // Flight gate side pillars (open center so drone flies right through!)
  for (const g of FLIGHT_GATES) {
    const gy = groundHeightAt(g.x, g.z);
    const cosR = Math.cos(g.rotation);
    const sinR = Math.sin(g.rotation);
    const half = g.width / 2;
    const leftX = g.x - cosR * half;
    const leftZ = g.z + sinR * half;
    const rightX = g.x + cosR * half;
    const rightZ = g.z - sinR * half;

    colliders.push({
      id: `col-${g.id}-l`,
      kind: 'cylinder',
      x: leftX,
      z: leftZ,
      radius: 0.36,
      minY: gy,
      maxY: gy + g.height,
    });
    colliders.push({
      id: `col-${g.id}-r`,
      kind: 'cylinder',
      x: rightX,
      z: rightZ,
      radius: 0.36,
      minY: gy,
      maxY: gy + g.height,
    });
    // Crossbar approx box
    colliders.push({
      id: `col-${g.id}-top`,
      kind: 'box',
      minX: g.x - Math.abs(cosR * half) - 0.35,
      maxX: g.x + Math.abs(cosR * half) + 0.35,
      minY: gy + g.height - 0.45,
      maxY: gy + g.height + 0.45,
      minZ: g.z - Math.abs(sinR * half) - 0.35,
      maxZ: g.z + Math.abs(sinR * half) + 0.35,
    });
  }

  return colliders;
}

export function createInitialDynamicProps(): DynamicPropState[] {
  const props: DynamicPropState[] = [];

  // Giant beach / physics balls around the training field
  const balls = [
    {id: 'ball-1', x: 10.5, z: -6.5, r: 0.95, color: '#ef4444'},
    {id: 'ball-2', x: 12.2, z: 5.5, r: 0.85, color: '#0ea5e9'},
    {id: 'ball-3', x: -8.5, z: -11.5, r: 1.05, color: '#f59e0b'},
    {id: 'ball-4', x: 24, z: -6, r: 0.95, color: '#10b981'},
    {id: 'ball-5', x: -16, z: 10, r: 0.9, color: '#f97316'},
  ];

  for (const b of balls) {
    const gy = groundHeightAt(b.x, b.z) + b.r;
    props.push({
      id: b.id,
      kind: 'ball',
      x: b.x,
      y: gy,
      z: b.z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: b.r,
      mass: 0.85,
      color: b.color,
      restitution: 0.72,
      rx: 0,
      ry: 0,
      rz: 0,
      angularVx: 0,
      angularVz: 0,
      homeX: b.x,
      homeY: gy,
      homeZ: b.z,
    });
  }

  // Tethered colorful balloons to bump or blow with rotor downwash
  const balloons = [
    {id: 'balloon-1', x: 6, z: -12, len: 5.5, r: 1.1, color: '#f43f5e'},
    {id: 'balloon-2', x: -12, z: -14, len: 7.0, r: 1.25, color: '#38bdf8'},
    {id: 'balloon-3', x: 16, z: 2, len: 6.2, r: 1.05, color: '#facc15'},
    {id: 'balloon-4', x: 28, z: -22, len: 8.5, r: 1.3, color: '#a855f7'},
    {id: 'balloon-5', x: -18, z: 22, len: 6.8, r: 1.15, color: '#14b8a6'},
    {id: 'balloon-6', x: 42, z: -12, len: 9.0, r: 1.2, color: '#fb923c'},
  ];

  for (const bl of balloons) {
    const gy = groundHeightAt(bl.x, bl.z);
    const startY = gy + bl.len;
    props.push({
      id: bl.id,
      kind: 'balloon',
      x: bl.x,
      y: startY,
      z: bl.z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: bl.r,
      mass: 0.35,
      color: bl.color,
      restitution: 0.85,
      rx: 0,
      ry: 0,
      rz: 0,
      angularVx: 0,
      angularVz: 0,
      anchorX: bl.x,
      anchorY: gy + 0.15,
      anchorZ: bl.z,
      tetherLength: bl.len,
      homeX: bl.x,
      homeY: startY,
      homeZ: bl.z,
    });
  }

  // Lightweight pushable foam crates stacked near the cargo yard & plaza
  const crateStacks = [
    {id: 'crate-1', x: -13.5, z: -18.5, yLayer: 0, color: '#eab308'},
    {id: 'crate-2', x: -11.9, z: -18.5, yLayer: 0, color: '#f97316'},
    {id: 'crate-3', x: -12.7, z: -18.5, yLayer: 1, color: '#38bdf8'},
    {id: 'crate-4', x: 8.5, z: 10.5, yLayer: 0, color: '#eab308'},
    {id: 'crate-5', x: 10.1, z: 10.5, yLayer: 0, color: '#f43f5e'},
  ];

  for (const cr of crateStacks) {
    const r = 0.68;
    const gy = groundHeightAt(cr.x, cr.z) + r + cr.yLayer * r * 1.98;
    props.push({
      id: cr.id,
      kind: 'crate',
      x: cr.x,
      y: gy,
      z: cr.z,
      vx: 0,
      vy: 0,
      vz: 0,
      radius: r,
      mass: 1.15,
      color: cr.color,
      restitution: 0.35,
      rx: 0,
      ry: 0,
      rz: 0,
      angularVx: 0,
      angularVz: 0,
      homeX: cr.x,
      homeY: gy,
      homeZ: cr.z,
    });
  }

  return props;
}
