import * as THREE from 'three';
import {
  BRIDGE_POS,
  CONTAINERS,
  FLIGHT_GATES,
  GAZEBO_POS,
  LIGHTHOUSE_POS,
  PAVILION_POS,
  PIER_POS,
  RADIO_TOWER_POS,
  WATER_LEVEL,
  WATER_TOWER_POS,
  WIND_TURBINES,
  groundHeightAt,
} from './world-layout';
import type {ProceduralTexturePack} from './textures';
import type {DynamicPropState} from './types';

export interface AnimatedWorldHandles {
  turbineRotors: THREE.Group[];
  windsockSegments: THREE.Mesh[];
  lighthouseBeamPivot: THREE.Group;
  weatherSpinner: THREE.Group;
  clouds: THREE.Group[];
  waterMesh: THREE.Mesh;
  boatGroup: THREE.Group;
  beaconMat: THREE.MeshStandardMaterial;
  propMeshes: Map<string, {group: THREE.Group; tether?: THREE.Line; shadow?: THREE.Mesh}>;
  dispose: () => void;
}

/** Deterministic PRNG for repeatable lush park layout */
function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildDroneParkWorld(
  scene: THREE.Scene,
  textures: ProceduralTexturePack,
  initialProps: DynamicPropState[],
): AnimatedWorldHandles {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };
  const rng = createRng(42071);

  const worldGroup = new THREE.Group();
  worldGroup.name = 'drone_park_world';
  scene.add(worldGroup);

  // 1. Sky Dome Gradient (lightweight shader sphere)
  const skyGeo = track(new THREE.SphereGeometry(290, 24, 16));
  const skyMat = track(
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: {value: new THREE.Color(0x2b6cb0)},
        midColor: {value: new THREE.Color(0x7cc4fa)},
        horizonColor: {value: new THREE.Color(0xdbeafe)},
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vWorldPos;
        void main() {
          float h = normalize(vWorldPos).y;
          vec3 col = mix(horizonColor, midColor, smoothstep(-0.04, 0.28, h));
          col = mix(col, topColor, smoothstep(0.24, 0.82, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    }),
  );
  worldGroup.add(new THREE.Mesh(skyGeo, skyMat));

  // 2. Rolling Vertex-Colored Coastal Terrain extending well past play perimeter
  const terrainSize = 360;
  const terrainSegs = 76;
  const terrainGeo = track(new THREE.PlaneGeometry(terrainSize, terrainSize, terrainSegs, terrainSegs));
  terrainGeo.rotateX(-Math.PI / 2);
  const posAttr = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(posAttr.count * 3);
  const col = new THREE.Color();

  for (let i = 0; i < posAttr.count; i++) {
    const x = posAttr.getX(i);
    const z = posAttr.getZ(i);
    const h = groundHeightAt(x, z);
    posAttr.setY(i, h);

    const dist = Math.hypot(x, z);
    if (h < WATER_LEVEL + 0.55) {
      // Wet coastal sand
      col.setHex(0xc2ac82);
    } else if (h < WATER_LEVEL + 1.35) {
      // Warm beach dune
      col.setHex(0xd4bf94);
    } else if (dist < 14.5) {
      // Trimmed launch plaza gravel border
      col.setHex(0x64748b);
    } else if (h > 7.0) {
      // Sunlit hillside olive-sage grass
      col.setHex(0x4d7337);
    } else {
      // Rich coastal meadow variation
      const patch = Math.sin(x * 0.08) * Math.cos(z * 0.09) * 0.5 + 0.5;
      col.setHex(patch > 0.5 ? 0x3e7438 : 0x336330);
    }
    colors[i * 3] = col.r;
    colors[i * 3 + 1] = col.g;
    colors[i * 3 + 2] = col.b;
  }
  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = track(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.0,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.06,
    }),
  );
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  worldGroup.add(terrainMesh);

  // 3. Shimmering Coastal Water Plane
  const waterGeo = track(new THREE.PlaneGeometry(460, 460, 1, 1));
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.16,
      metalness: 0.28,
      transparent: true,
      opacity: 0.86,
      envMapIntensity: 1.2,
    }),
  );
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  worldGroup.add(waterMesh);

  // Shared materials for structures
  const concreteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x7b8794,
      roughness: 0.88,
      metalness: 0.02,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.06,
    }),
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({color: 0x334155, roughness: 0.35, metalness: 0.72}),
  );
  const whitePaintMat = track(
    new THREE.MeshStandardMaterial({color: 0xf8fafc, roughness: 0.45, metalness: 0.05}),
  );
  const redPaintMat = track(
    new THREE.MeshStandardMaterial({color: 0xdc2626, roughness: 0.42, metalness: 0.06}),
  );
  const amberMat = track(
    new THREE.MeshStandardMaterial({color: 0xf59e0b, roughness: 0.38, metalness: 0.08}),
  );
  const woodMat = track(
    new THREE.MeshStandardMaterial({color: 0x92623a, roughness: 0.86, metalness: 0.0}),
  );
  const glassMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.1,
      metalness: 0.35,
      transparent: true,
      opacity: 0.52,
    }),
  );
  const beaconMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 2.0,
      roughness: 0.2,
    }),
  );

  // 4. Central Helipad Plaza & Launch Zone
  const apron = new THREE.Mesh(track(new THREE.CylinderGeometry(12.2, 12.6, 0.08, 32)), concreteMat);
  apron.position.set(0, 0.02, 0);
  apron.receiveShadow = true;
  worldGroup.add(apron);

  const padDisc = new THREE.Mesh(
    track(new THREE.CylinderGeometry(5.6, 5.7, 0.06, 32)),
    track(
      new THREE.MeshStandardMaterial({
        map: textures.helipad,
        color: 0xffffff,
        roughness: 0.72,
        metalness: 0.05,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
  );
  padDisc.position.set(0, 0.055, 0);
  padDisc.receiveShadow = true;
  worldGroup.add(padDisc);

  // Perimeter helipad corner lights
  const padLightGeo = track(new THREE.CylinderGeometry(0.14, 0.18, 0.22, 8));
  const padLightBulbMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const base = new THREE.Mesh(padLightGeo, darkMetalMat);
    base.position.set(Math.cos(a) * 6.3, 0.12, Math.sin(a) * 6.3);
    worldGroup.add(base);
    const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(0.09, 8, 6)), padLightBulbMat);
    bulb.position.set(Math.cos(a) * 6.3, 0.27, Math.sin(a) * 6.3);
    worldGroup.add(bulb);
  }

  // Safety traffic cones around plaza edge
  const coneGeo = track(new THREE.ConeGeometry(0.24, 0.62, 10));
  const coneBaseGeo = track(new THREE.BoxGeometry(0.5, 0.06, 0.5));
  const coneMat = track(new THREE.MeshStandardMaterial({color: 0xf97316, roughness: 0.45}));
  const coneCoords = [
    [9.4, -5.2],
    [10.8, 0.5],
    [9.2, 6.2],
    [-8.5, -6.5],
    [-4.5, -9.8],
    [4.5, 9.8],
  ];
  for (const [cx, cz] of coneCoords) {
    const cGrp = new THREE.Group();
    cGrp.position.set(cx, 0.06, cz);
    const b = new THREE.Mesh(coneBaseGeo, darkMetalMat);
    b.position.y = 0.03;
    const c = new THREE.Mesh(coneGeo, coneMat);
    c.position.y = 0.34;
    c.castShadow = true;
    cGrp.add(b, c);
    worldGroup.add(cGrp);
  }

  // Paved walkway strip leading east toward harbor pier & west toward pavilion
  const eastRoad = new THREE.Mesh(track(new THREE.BoxGeometry(34, 0.06, 3.6)), concreteMat);
  eastRoad.position.set(27, 0.06, 4);
  eastRoad.rotation.y = 0.2;
  eastRoad.receiveShadow = true;
  worldGroup.add(eastRoad);

  const westRoad = new THREE.Mesh(track(new THREE.BoxGeometry(24, 0.06, 3.4)), concreteMat);
  westRoad.position.set(-16, 0.08, 12);
  westRoad.rotation.y = -0.5;
  westRoad.receiveShadow = true;
  worldGroup.add(westRoad);

  // Windsock mast beside helipad (animated segments react to wind!)
  const windsockMast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.11, 5.4, 10)), whitePaintMat);
  windsockMast.position.set(8.6, 2.7, -8.2);
  windsockMast.castShadow = true;
  worldGroup.add(windsockMast);

  const windsockSegments: THREE.Mesh[] = [];
  const sockPivot = new THREE.Group();
  sockPivot.position.set(8.6, 5.15, -8.2);
  worldGroup.add(sockPivot);
  for (let i = 0; i < 4; i++) {
    const rTop = 0.28 - i * 0.04;
    const rBot = 0.24 - i * 0.04;
    const segGeo = track(new THREE.CylinderGeometry(rBot, rTop, 0.45, 10, 1, true));
    segGeo.rotateZ(Math.PI / 2);
    const segMat = i % 2 === 0 ? redPaintMat : whitePaintMat;
    const seg = new THREE.Mesh(segGeo, segMat);
    seg.material = segMat.clone();
    (seg.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    track(seg.material as THREE.Material);
    seg.position.set(0.28 + i * 0.44, 0, 0);
    sockPivot.add(seg);
    windsockSegments.push(seg);
  }

  // 5. Pilot Control Gazebo / Observation Deck
  const gazebo = new THREE.Group();
  const gzY = groundHeightAt(GAZEBO_POS.x, GAZEBO_POS.z);
  gazebo.position.set(GAZEBO_POS.x, gzY, GAZEBO_POS.z);
  gazebo.rotation.y = 0.72;
  worldGroup.add(gazebo);

  const gzDeck = new THREE.Mesh(track(new THREE.BoxGeometry(5.2, 0.22, 5.2)), woodMat);
  gzDeck.position.y = 0.11;
  gzDeck.receiveShadow = true;
  gazebo.add(gzDeck);

  for (const [px, pz] of [
    [-2.2, -2.2],
    [2.2, -2.2],
    [-2.2, 2.2],
    [2.2, 2.2],
  ]) {
    const post = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 3.0, 0.18)), darkMetalMat);
    post.position.set(px, 1.65, pz);
    post.castShadow = true;
    gazebo.add(post);
  }
  const gzRoof = new THREE.Mesh(track(new THREE.BoxGeometry(5.6, 0.25, 5.6)), whitePaintMat);
  gzRoof.position.y = 3.2;
  gzRoof.castShadow = true;
  gazebo.add(gzRoof);
  const gzTrim = new THREE.Mesh(track(new THREE.BoxGeometry(5.72, 0.12, 5.72)), amberMat);
  gzTrim.position.y = 3.06;
  gazebo.add(gzTrim);
  // Roof telemetry antenna
  const gzAnt = new THREE.Mesh(track(new THREE.CylinderGeometry(0.03, 0.05, 1.8, 8)), darkMetalMat);
  gzAnt.position.set(1.6, 4.15, -1.6);
  gazebo.add(gzAnt);
  // Equipment bench inside gazebo
  const tableTop = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.09, 0.85)), woodMat);
  tableTop.position.set(0, 0.88, -1.1);
  gazebo.add(tableTop);
  for (const lx of [-0.9, 0.9]) {
    const leg = new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.82, 0.65)), darkMetalMat);
    leg.position.set(lx, 0.44, -1.1);
    gazebo.add(leg);
  }

  // 6. Signature Landmark: Coastal Lighthouse on Peninsula (visible right from spawn!)
  const lh = new THREE.Group();
  const lhY = groundHeightAt(LIGHTHOUSE_POS.x, LIGHTHOUSE_POS.z);
  lh.position.set(LIGHTHOUSE_POS.x, lhY, LIGHTHOUSE_POS.z);
  worldGroup.add(lh);

  const lhPlinth = new THREE.Mesh(track(new THREE.CylinderGeometry(4.4, 5.2, 1.4, 16)), concreteMat);
  lhPlinth.position.y = 0.7;
  lhPlinth.receiveShadow = true;
  lh.add(lhPlinth);

  const stripeHeights = [4.0, 4.0, 4.0, 4.0, 4.0];
  let currY = 1.4;
  for (let i = 0; i < stripeHeights.length; i++) {
    const sh = stripeHeights[i];
    const rBot = 3.2 - i * 0.28;
    const rTop = 3.2 - (i + 1) * 0.28;
    const seg = new THREE.Mesh(
      track(new THREE.CylinderGeometry(rTop, rBot, sh, 16)),
      i % 2 === 0 ? whitePaintMat : redPaintMat,
    );
    seg.position.y = currY + sh / 2;
    seg.castShadow = true;
    seg.receiveShadow = true;
    lh.add(seg);
    currY += sh;
  }

  // Observation balcony & lantern room
  const lhDeck = new THREE.Mesh(track(new THREE.CylinderGeometry(2.55, 2.25, 0.55, 16)), darkMetalMat);
  lhDeck.position.y = currY + 0.25;
  lh.add(lhDeck);

  const lhGlass = new THREE.Mesh(
    track(new THREE.CylinderGeometry(1.45, 1.45, 2.3, 14)),
    track(
      new THREE.MeshStandardMaterial({
        color: 0xfef3c7,
        emissive: 0xfde68a,
        emissiveIntensity: 0.65,
        roughness: 0.15,
        transparent: true,
        opacity: 0.72,
      }),
    ),
  );
  lhGlass.position.y = currY + 1.6;
  lh.add(lhGlass);

  const lhRoof = new THREE.Mesh(track(new THREE.ConeGeometry(2.05, 1.9, 16)), redPaintMat);
  lhRoof.position.y = currY + 3.65;
  lhRoof.castShadow = true;
  lh.add(lhRoof);

  const lighthouseBeamPivot = new THREE.Group();
  lighthouseBeamPivot.position.y = currY + 1.6;
  lh.add(lighthouseBeamPivot);
  const beamGeo = track(new THREE.ConeGeometry(2.8, 22, 16, 1, true));
  beamGeo.rotateZ(Math.PI / 2);
  beamGeo.translate(11, 0, 0);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.16,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const beam1 = new THREE.Mesh(beamGeo, beamMat);
  const beam2 = new THREE.Mesh(beamGeo, beamMat);
  beam2.rotation.y = Math.PI;
  lighthouseBeamPivot.add(beam1, beam2);

  // 7. Harbor Pier & Moored Primitive Sailboat
  const pier = new THREE.Group();
  pier.position.set(PIER_POS.x, WATER_LEVEL + 1.15, PIER_POS.z);
  worldGroup.add(pier);
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(20, 0.3, 3.6)), woodMat);
  deck.castShadow = true;
  deck.receiveShadow = true;
  pier.add(deck);
  const pilingGeo = track(new THREE.CylinderGeometry(0.18, 0.2, 3.8, 8));
  for (let px = -8; px <= 8; px += 4) {
    for (const pz of [-1.45, 1.45]) {
      const piling = new THREE.Mesh(pilingGeo, woodMat);
      piling.position.set(px, -1.75, pz);
      pier.add(piling);
    }
  }

  // Moored sailboat bobbing softly beside pier
  const boatGroup = new THREE.Group();
  boatGroup.position.set(PIER_POS.x + 11, WATER_LEVEL + 0.15, PIER_POS.z + 6.5);
  boatGroup.rotation.y = -0.55;
  worldGroup.add(boatGroup);
  const hull = new THREE.Mesh(track(new THREE.BoxGeometry(2.4, 0.9, 5.4)), whitePaintMat);
  hull.position.y = 0.25;
  hull.castShadow = true;
  boatGroup.add(hull);
  const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(1.7, 0.7, 2.0)), amberMat);
  cabin.position.set(0, 0.95, 0.3);
  boatGroup.add(cabin);
  const mast = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8)), darkMetalMat);
  mast.position.set(0, 3.4, -0.4);
  boatGroup.add(mast);
  const sailGeo = track(new THREE.BoxGeometry(0.08, 4.6, 2.3));
  const sail = new THREE.Mesh(sailGeo, whitePaintMat);
  sail.position.set(0.05, 3.6, 0.85);
  sail.castShadow = true;
  boatGroup.add(sail);

  // 8. Fly-Under Curved Arch Bridge over coastal inlet
  const bridge = new THREE.Group();
  bridge.position.set(BRIDGE_POS.x, WATER_LEVEL + 0.2, BRIDGE_POS.z);
  worldGroup.add(bridge);
  const archGeo = track(new THREE.TorusGeometry(9.5, 1.35, 10, 24, Math.PI));
  const arch = new THREE.Mesh(archGeo, concreteMat);
  arch.position.y = 0;
  arch.scale.set(1.1, 0.62, 2.1);
  arch.castShadow = true;
  arch.receiveShadow = true;
  bridge.add(arch);
  const bridgeDeck = new THREE.Mesh(track(new THREE.BoxGeometry(22.5, 0.5, 5.4)), concreteMat);
  bridgeDeck.position.y = 5.6;
  bridgeDeck.castShadow = true;
  bridgeDeck.receiveShadow = true;
  bridge.add(bridgeDeck);
  for (const rz of [-2.55, 2.55]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(22.5, 0.85, 0.22)), darkMetalMat);
    rail.position.set(0, 6.2, rz);
    bridge.add(rail);
  }

  // 9. Modern Solar Pavilion (landable flat rooftop + secondary H pad!)
  const pav = new THREE.Group();
  const pavY = groundHeightAt(PAVILION_POS.x, PAVILION_POS.z);
  pav.position.set(PAVILION_POS.x, pavY, PAVILION_POS.z);
  worldGroup.add(pav);

  const pavBase = new THREE.Mesh(track(new THREE.BoxGeometry(15.2, 0.45, 10.2)), concreteMat);
  pavBase.position.y = 0.22;
  pavBase.receiveShadow = true;
  pav.add(pavBase);
  const pavGlass = new THREE.Mesh(track(new THREE.BoxGeometry(13.6, 4.6, 8.6)), glassMat);
  pavGlass.position.y = 2.75;
  pav.add(pavGlass);
  // Corner structural columns
  for (const cx of [-6.9, 6.9]) {
    for (const cz of [-4.4, 4.4]) {
      const colMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.65, 5.0, 0.65)), darkMetalMat);
      colMesh.position.set(cx, 2.8, cz);
      colMesh.castShadow = true;
      pav.add(colMesh);
    }
  }
  const pavRoof = new THREE.Mesh(track(new THREE.BoxGeometry(14.8, 0.5, 9.8)), concreteMat);
  pavRoof.position.y = 5.35;
  pavRoof.castShadow = true;
  pavRoof.receiveShadow = true;
  pav.add(pavRoof);
  // Rooftop mini landing pad target
  const roofPad = new THREE.Mesh(
    track(new THREE.CylinderGeometry(2.8, 2.8, 0.05, 24)),
    track(
      new THREE.MeshStandardMaterial({
        map: textures.helipad,
        color: 0xffffff,
        roughness: 0.72,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1,
      }),
    ),
  );
  roofPad.position.set(-3.2, 5.63, 0);
  pav.add(roofPad);

  // Solar panel array on right side of roof
  const solarMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.solarPanel,
      color: 0xffffff,
      roughness: 0.18,
      metalness: 0.65,
    }),
  );
  for (let row = 0; row < 2; row++) {
    for (let colIdx = 0; colIdx < 2; colIdx++) {
      const panel = new THREE.Mesh(track(new THREE.BoxGeometry(2.8, 0.08, 3.2)), solarMat);
      panel.position.set(2.0 + colIdx * 3.1, 6.0, -2.0 + row * 4.0);
      panel.rotation.x = 0.25;
      panel.castShadow = true;
      pav.add(panel);
    }
  }
  // Spinning anemometer weather station on roof
  const weatherPole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.06, 0.08, 2.2, 8)), darkMetalMat);
  weatherPole.position.set(-6.4, 6.65, -3.6);
  pav.add(weatherPole);
  const weatherSpinner = new THREE.Group();
  weatherSpinner.position.set(-6.4, 7.75, -3.6);
  pav.add(weatherSpinner);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group();
    arm.rotation.y = (i / 3) * Math.PI * 2;
    const rod = new THREE.Mesh(track(new THREE.BoxGeometry(0.85, 0.04, 0.04)), whitePaintMat);
    rod.position.x = 0.42;
    const cup = new THREE.Mesh(track(new THREE.SphereGeometry(0.11, 8, 6)), amberMat);
    cup.position.x = 0.85;
    arm.add(rod, cup);
    weatherSpinner.add(arm);
  }

  // 10. Three Tall Rotating Wind Turbines on North Ridge
  const turbineRotors: THREE.Group[] = [];
  const tBladeGeo = track(new THREE.BoxGeometry(0.65, 11.2, 0.22));
  tBladeGeo.translate(0, 5.6, 0);
  for (const t of WIND_TURBINES) {
    const ty = groundHeightAt(t.x, t.z);
    const tGrp = new THREE.Group();
    tGrp.position.set(t.x, ty, t.z);
    worldGroup.add(tGrp);

    const mastMesh = new THREE.Mesh(track(new THREE.CylinderGeometry(0.55, 1.12, 24, 14)), whitePaintMat);
    mastMesh.position.y = 12;
    mastMesh.castShadow = true;
    tGrp.add(mastMesh);

    const nacelle = new THREE.Mesh(track(new THREE.BoxGeometry(1.8, 1.6, 3.8)), whitePaintMat);
    nacelle.position.set(0, 24.1, 0.4);
    nacelle.castShadow = true;
    tGrp.add(nacelle);

    const rotor = new THREE.Group();
    rotor.position.set(0, 24.1, 2.55);
    tGrp.add(rotor);
    turbineRotors.push(rotor);

    const hub = new THREE.Mesh(track(new THREE.ConeGeometry(0.75, 1.4, 12)), redPaintMat);
    hub.rotation.x = Math.PI / 2;
    rotor.add(hub);

    for (let b = 0; b < 3; b++) {
      const bWrap = new THREE.Group();
      bWrap.rotation.z = (b / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(tBladeGeo, whitePaintMat);
      blade.castShadow = true;
      bWrap.add(blade);
      rotor.add(bWrap);
    }
  }

  // 11. Radio Mast & Water Tower
  const rtY = groundHeightAt(RADIO_TOWER_POS.x, RADIO_TOWER_POS.z);
  const rtGrp = new THREE.Group();
  rtGrp.position.set(RADIO_TOWER_POS.x, rtY, RADIO_TOWER_POS.z);
  worldGroup.add(rtGrp);
  for (let i = 0; i < 6; i++) {
    const seg = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.95 - i * 0.11, 1.05 - i * 0.11, 5.2, 4)),
      i % 2 === 0 ? redPaintMat : whitePaintMat,
    );
    seg.position.y = 2.6 + i * 5.2;
    seg.castShadow = true;
    rtGrp.add(seg);
  }
  const rtBeacon = new THREE.Mesh(track(new THREE.SphereGeometry(0.45, 10, 8)), beaconMat);
  rtBeacon.position.y = 31.6;
  rtGrp.add(rtBeacon);

  const wtY = groundHeightAt(WATER_TOWER_POS.x, WATER_TOWER_POS.z);
  const wtGrp = new THREE.Group();
  wtGrp.position.set(WATER_TOWER_POS.x, wtY, WATER_TOWER_POS.z);
  worldGroup.add(wtGrp);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const leg = new THREE.Mesh(track(new THREE.CylinderGeometry(0.22, 0.28, 9.2, 8)), darkMetalMat);
    leg.position.set(Math.cos(a) * 2.4, 4.5, Math.sin(a) * 2.4);
    leg.rotation.z = Math.cos(a) * 0.12;
    leg.rotation.x = -Math.sin(a) * 0.12;
    leg.castShadow = true;
    wtGrp.add(leg);
  }
  const tank = new THREE.Mesh(track(new THREE.CylinderGeometry(3.2, 3.2, 5.4, 16)), concreteMat);
  tank.position.y = 11.4;
  tank.castShadow = true;
  wtGrp.add(tank);
  const tankCap = new THREE.Mesh(track(new THREE.ConeGeometry(3.55, 2.2, 16)), amberMat);
  tankCap.position.y = 15.1;
  wtGrp.add(tankCap);

  // 12. Shipping Container Yard
  for (const c of CONTAINERS) {
    const cy = groundHeightAt(c.x, c.z) + (c.yOffset ?? 0);
    const mat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(c.color),
        roughness: 0.65,
        metalness: 0.28,
      }),
    );
    const box = new THREE.Mesh(track(new THREE.BoxGeometry(c.w, c.h, c.d)), mat);
    box.position.set(c.x, cy + c.h / 2, c.z);
    box.rotation.y = c.rot;
    box.castShadow = true;
    box.receiveShadow = true;
    worldGroup.add(box);
  }

  // 13. Colorful Fly-Through Flight Gates
  const bannerMat = track(
    new THREE.MeshStandardMaterial({
      map: textures.gateBanner,
      color: 0xffffff,
      roughness: 0.55,
      side: THREE.DoubleSide,
    }),
  );
  for (const g of FLIGHT_GATES) {
    const gy = groundHeightAt(g.x, g.z);
    const gateGrp = new THREE.Group();
    gateGrp.position.set(g.x, gy, g.z);
    gateGrp.rotation.y = g.rotation;
    worldGroup.add(gateGrp);

    const gMat = track(
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(g.color),
        roughness: 0.4,
        metalness: 0.12,
      }),
    );
    const postGeo = track(new THREE.CylinderGeometry(0.28, 0.34, g.height, 10));
    const leftPost = new THREE.Mesh(postGeo, gMat);
    leftPost.position.set(-g.width / 2, g.height / 2, 0);
    leftPost.castShadow = true;
    const rightPost = new THREE.Mesh(postGeo, gMat);
    rightPost.position.set(g.width / 2, g.height / 2, 0);
    rightPost.castShadow = true;
    const topBar = new THREE.Mesh(track(new THREE.BoxGeometry(g.width + 0.7, 0.65, 0.55)), bannerMat);
    topBar.position.set(0, g.height, 0);
    topBar.castShadow = true;

    // Ground base pads
    const footGeo = track(new THREE.BoxGeometry(0.95, 0.18, 0.95));
    const lf = new THREE.Mesh(footGeo, darkMetalMat);
    lf.position.set(-g.width / 2, 0.09, 0);
    const rf = new THREE.Mesh(footGeo, darkMetalMat);
    rf.position.set(g.width / 2, 0.09, 0);

    gateGrp.add(leftPost, rightPost, topBar, lf, rf);
  }

  // 14. Instanced Lush Trees & Coastal Boulders (ultra-lightweight draw calls!)
  const treePositions: Array<{x: number; z: number; s: number; kind: 'pine' | 'oak'}> = [];
  for (let i = 0; i < 160 && treePositions.length < 95; i++) {
    const angle = rng() * Math.PI * 2;
    const dist = 20 + rng() * 88;
    const tx = Math.cos(angle) * dist;
    const tz = Math.sin(angle) * dist;
    const ty = groundHeightAt(tx, tz);
    if (ty < WATER_LEVEL + 1.2) continue;

    // Keep clear of main landmarks & flight gates
    if (Math.hypot(tx - LIGHTHOUSE_POS.x, tz - LIGHTHOUSE_POS.z) < 12) continue;
    if (Math.hypot(tx - PAVILION_POS.x, tz - PAVILION_POS.z) < 14) continue;
    if (Math.hypot(tx + 24, tz + 26) < 12) continue;
    if (Math.hypot(tx - BRIDGE_POS.x, tz - BRIDGE_POS.z) < 12) continue;
    if (Math.hypot(tx - PIER_POS.x, tz - PIER_POS.z) < 12) continue;
    if (Math.abs(tz - 4) < 6 && tx > 8 && tx < 48) continue;
    if (FLIGHT_GATES.some((g) => Math.hypot(tx - g.x, tz - g.z) < 6.5)) continue;
    if (WIND_TURBINES.some((t) => Math.hypot(tx - t.x, tz - t.z) < 7)) continue;

    treePositions.push({x: tx, z: tz, s: 0.78 + rng() * 0.55, kind: rng() > 0.42 ? 'pine' : 'oak'});
  }

  const trunkGeo = track(new THREE.CylinderGeometry(0.22, 0.34, 2.4, 7));
  const pineCrownGeo = track(new THREE.ConeGeometry(1.75, 5.2, 7));
  const oakCrownGeo = track(new THREE.DodecahedronGeometry(2.15, 0));

  const trunkMat = track(new THREE.MeshStandardMaterial({color: 0x6b4423, roughness: 0.92}));
  const foliageMat = track(new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.86}));

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  const pineList = treePositions.filter((t) => t.kind === 'pine');
  const oakList = treePositions.filter((t) => t.kind === 'oak');
  const pines = new THREE.InstancedMesh(pineCrownGeo, foliageMat, Math.max(1, pineList.length));
  const oaks = new THREE.InstancedMesh(oakCrownGeo, foliageMat, Math.max(1, oakList.length));
  trunks.castShadow = true;
  pines.castShadow = true;
  oaks.castShadow = true;

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  treePositions.forEach((tp, idx) => {
    const gy = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, gy + 1.1 * tp.s, tp.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(tp.s, tp.s, tp.s);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();

  pineList.forEach((tp, idx) => {
    const gy = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, gy + 4.0 * tp.s, tp.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(tp.s, tp.s * (0.95 + rng() * 0.25), tp.s);
    dummy.updateMatrix();
    pines.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.32 + (rng() - 0.5) * 0.05, 0.42, 0.27 + rng() * 0.09);
    pines.setColorAt(idx, tint);
  });
  pines.instanceMatrix.needsUpdate = true;
  if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
  pines.computeBoundingSphere();

  oakList.forEach((tp, idx) => {
    const gy = groundHeightAt(tp.x, tp.z);
    dummy.position.set(tp.x, gy + 3.4 * tp.s, tp.z);
    dummy.rotation.set(rng() * 0.2, rng() * Math.PI * 2, rng() * 0.2);
    dummy.scale.set(tp.s * 1.1, tp.s * 0.9, tp.s * 1.05);
    dummy.updateMatrix();
    oaks.setMatrixAt(idx, dummy.matrix);
    tint.setHSL(0.28 + (rng() - 0.5) * 0.08, 0.46, 0.34 + rng() * 0.11);
    oaks.setColorAt(idx, tint);
  });
  oaks.instanceMatrix.needsUpdate = true;
  if (oaks.instanceColor) oaks.instanceColor.needsUpdate = true;
  oaks.computeBoundingSphere();

  worldGroup.add(trunks, pines, oaks);

  // Instanced coastal boulders
  const rockGeo = track(new THREE.DodecahedronGeometry(1, 0));
  const rockMat = track(new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.9}));
  const rockCount = 46;
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  let rockPlaced = 0;
  for (let i = 0; i < 120 && rockPlaced < rockCount; i++) {
    const rx = (rng() - 0.5) * 195;
    const rz = (rng() - 0.5) * 195;
    if (Math.hypot(rx, rz) < 18) continue;
    const ry = groundHeightAt(rx, rz);
    if (ry < WATER_LEVEL - 0.8) continue;
    const rs = 0.7 + rng() * 1.9;
    dummy.position.set(rx, ry + rs * 0.32, rz);
    dummy.rotation.set(rng() * Math.PI, rng() * Math.PI, rng() * Math.PI);
    dummy.scale.set(rs * 1.25, rs * 0.65, rs);
    dummy.updateMatrix();
    rocks.setMatrixAt(rockPlaced, dummy.matrix);
    const l = 0.42 + rng() * 0.22;
    tint.setRGB(l, l * 0.98, l * 0.94);
    rocks.setColorAt(rockPlaced, tint);
    rockPlaced++;
  }
  rocks.count = rockPlaced;
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  rocks.computeBoundingSphere();
  worldGroup.add(rocks);

  // 15. Soft Fluffy Low-Poly Clouds drifting overhead
  const clouds: THREE.Group[] = [];
  const cloudMat = track(
    new THREE.MeshStandardMaterial({color: 0xffffff, roughness: 0.95, metalness: 0.0}),
  );
  const puffGeo = track(new THREE.SphereGeometry(1, 10, 8));
  for (let i = 0; i < 14; i++) {
    const cl = new THREE.Group();
    const puffs = 3 + Math.floor(rng() * 3);
    for (let p = 0; p < puffs; p++) {
      const m = new THREE.Mesh(puffGeo, cloudMat);
      const s = 3.2 + rng() * 3.4;
      m.scale.set(s * 1.4, s * 0.65, s * 1.1);
      m.position.set((p - puffs / 2) * 3.8, (rng() - 0.5) * 1.6, (rng() - 0.5) * 2.2);
      cl.add(m);
    }
    cl.position.set((rng() - 0.5) * 240, 48 + rng() * 24, (rng() - 0.5) * 220);
    clouds.push(cl);
    worldGroup.add(cl);
  }

  // 16. Interactive Dynamic Physics Props (Balls, Tethered Balloons, Foam Crates)
  const propMeshes = new Map<string, {group: THREE.Group; tether?: THREE.Line; shadow?: THREE.Mesh}>();
  const shadowGeo = track(new THREE.CircleGeometry(1, 16));
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = track(
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  const tetherMat = track(new THREE.LineBasicMaterial({color: 0xf8fafc, transparent: true, opacity: 0.72}));

  for (const p of initialProps) {
    const group = new THREE.Group();
    group.position.set(p.x, p.y, p.z);

    if (p.kind === 'ball') {
      const bMat = track(
        new THREE.MeshStandardMaterial({
          color: 0xffffff,
          map: textures.beachBall,
          roughness: 0.28,
          metalness: 0.05,
        }),
      );
      const sphere = new THREE.Mesh(track(new THREE.SphereGeometry(p.radius, 18, 14)), bMat);
      sphere.castShadow = true;
      group.add(sphere);
    } else if (p.kind === 'balloon') {
      const blMat = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(p.color),
          roughness: 0.22,
          metalness: 0.06,
        }),
      );
      const bulb = new THREE.Mesh(track(new THREE.SphereGeometry(p.radius, 16, 12)), blMat);
      bulb.scale.y = 1.16;
      bulb.castShadow = true;
      group.add(bulb);
      const knot = new THREE.Mesh(track(new THREE.ConeGeometry(0.16, 0.24, 8)), blMat);
      knot.position.y = -p.radius * 1.12;
      group.add(knot);
    } else {
      const cMat = track(
        new THREE.MeshStandardMaterial({
          color: new THREE.Color(p.color),
          map: textures.crate,
          roughness: 0.75,
          metalness: 0.05,
        }),
      );
      const side = p.radius * 1.92;
      const box = new THREE.Mesh(track(new THREE.BoxGeometry(side, side, side)), cMat);
      box.castShadow = true;
      box.receiveShadow = true;
      group.add(box);
    }

    worldGroup.add(group);

    let tether: THREE.Line | undefined;
    if (p.kind === 'balloon') {
      const tGeo = track(
        new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(p.anchorX ?? p.x, p.anchorY ?? 0, p.anchorZ ?? p.z),
          new THREE.Vector3(p.x, p.y - p.radius * 1.1, p.z),
        ]),
      );
      tether = new THREE.Line(tGeo, tetherMat);
      worldGroup.add(tether);
    }

    let shadow: THREE.Mesh | undefined;
    if (p.kind !== 'balloon') {
      shadow = new THREE.Mesh(shadowGeo, shadowMat);
      shadow.scale.setScalar(p.radius * 1.35);
      shadow.position.set(p.x, groundHeightAt(p.x, p.z) + 0.03, p.z);
      worldGroup.add(shadow);
    }

    propMeshes.set(p.id, {group, tether, shadow});
  }

  return {
    turbineRotors,
    windsockSegments,
    lighthouseBeamPivot,
    weatherSpinner,
    clouds,
    waterMesh,
    boatGroup,
    beaconMat,
    propMeshes,
    dispose: () => {
      scene.remove(worldGroup);
      for (const d of disposables) d.dispose();
    },
  };
}
