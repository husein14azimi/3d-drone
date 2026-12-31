import * as THREE from 'three';

export interface DroneRig {
  root: THREE.Group;
  bodyTilt: THREE.Group;
  rotors: THREE.Group[];
  rotorBlurDiscs: THREE.Mesh[];
  gimbalYawPivot: THREE.Group;
  gimbalPitchPivot: THREE.Group;
  cameraLensAnchor: THREE.Object3D;
  statusLedMat: THREE.MeshStandardMaterial;
  batteryLeds: THREE.MeshStandardMaterial[];
  strobeMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/**
 * Builds a sleek, modern consumer quadcopter purely from lightweight Three.js primitive shapes.
 * Front of the drone points toward -Z so heading 0 aligns with North (-Z).
 */
export function buildQuadcopterModel(): DroneRig {
  const disposables: Array<{dispose: () => void}> = [];
  const track = <T extends {dispose: () => void}>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  root.name = 'quadcopter_root';

  const bodyTilt = new THREE.Group();
  bodyTilt.name = 'quadcopter_body_tilt';
  root.add(bodyTilt);

  // Materials (varied roughness >= 0.25 between matte hull, metallic arms, glossy optics)
  const shellMat = track(
    new THREE.MeshStandardMaterial({color: 0xe2e8f0, roughness: 0.38, metalness: 0.08}),
  );
  const darkFrameMat = track(
    new THREE.MeshStandardMaterial({color: 0x1e293b, roughness: 0.72, metalness: 0.22}),
  );
  const accentOrangeMat = track(
    new THREE.MeshStandardMaterial({color: 0xf59e0b, roughness: 0.35, metalness: 0.1}),
  );
  const motorBellMat = track(
    new THREE.MeshStandardMaterial({color: 0x334155, roughness: 0.26, metalness: 0.85}),
  );
  const copperCoilMat = track(
    new THREE.MeshStandardMaterial({color: 0xb45309, roughness: 0.32, metalness: 0.8}),
  );
  const glassLensMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.06,
      metalness: 0.92,
      envMapIntensity: 1.4,
    }),
  );
  const propBladeMat = track(
    new THREE.MeshStandardMaterial({color: 0x0f172a, roughness: 0.55, metalness: 0.15}),
  );
  const propTipMat = track(
    new THREE.MeshStandardMaterial({color: 0xf97316, roughness: 0.4, metalness: 0.05}),
  );
  const blurDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.18,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  const frontLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x22c55e,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  const rearLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xef4444,
      emissiveIntensity: 1.8,
      roughness: 0.2,
    }),
  );
  const statusLedMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    }),
  );
  const strobeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.2,
      roughness: 0.2,
    }),
  );

  // 1. Primary Chassis Hull
  const coreGeo = track(new THREE.BoxGeometry(0.32, 0.11, 0.56));
  const core = new THREE.Mesh(coreGeo, shellMat);
  core.position.set(0, 0.08, 0.01);
  core.castShadow = true;
  bodyTilt.add(core);

  // Tapered front nose fairing
  const noseGeo = track(new THREE.BoxGeometry(0.26, 0.085, 0.16));
  const nose = new THREE.Mesh(noseGeo, shellMat);
  nose.position.set(0, 0.075, -0.31);
  nose.rotation.x = 0.22;
  nose.castShadow = true;
  bodyTilt.add(nose);

  // Underbelly chassis frame
  const bellyGeo = track(new THREE.BoxGeometry(0.26, 0.045, 0.48));
  const belly = new THREE.Mesh(bellyGeo, darkFrameMat);
  belly.position.set(0, 0.02, 0.02);
  bodyTilt.add(belly);

  // Top removable battery pack with orange aerodynamic stripe
  const batteryGeo = track(new THREE.BoxGeometry(0.24, 0.07, 0.34));
  const battery = new THREE.Mesh(batteryGeo, darkFrameMat);
  battery.position.set(0, 0.16, 0.06);
  battery.castShadow = true;
  bodyTilt.add(battery);

  const stripeGeo = track(new THREE.BoxGeometry(0.08, 0.012, 0.32));
  const stripe = new THREE.Mesh(stripeGeo, accentOrangeMat);
  stripe.position.set(0, 0.198, 0.06);
  bodyTilt.add(stripe);

  // 4-segment battery LED indicator bar on rear-top of pack
  const batteryLeds: THREE.MeshStandardMaterial[] = [];
  const ledGeo = track(new THREE.BoxGeometry(0.028, 0.014, 0.022));
  for (let i = 0; i < 4; i++) {
    const bMat = track(
      new THREE.MeshStandardMaterial({
        color: 0x22c55e,
        emissive: 0x22c55e,
        emissiveIntensity: 1.5,
        roughness: 0.25,
      }),
    );
    batteryLeds.push(bMat);
    const led = new THREE.Mesh(ledGeo, bMat);
    led.position.set(-0.06 + i * 0.04, 0.192, 0.22);
    bodyTilt.add(led);
  }

  // Rear strobe beacon
  const strobeGeo = track(new THREE.SphereGeometry(0.024, 10, 8));
  const strobe = new THREE.Mesh(strobeGeo, strobeMat);
  strobe.position.set(0, 0.08, 0.305);
  bodyTilt.add(strobe);

  // Front obstacle-avoidance stereo sensor eyes
  const sensorRimGeo = track(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 12));
  sensorRimGeo.rotateX(Math.PI / 2);
  for (const sx of [-0.085, 0.085]) {
    const rim = new THREE.Mesh(sensorRimGeo, darkFrameMat);
    rim.position.set(sx, 0.095, -0.355);
    bodyTilt.add(rim);
    const eye = new THREE.Mesh(
      track(new THREE.CircleGeometry(0.016, 12)),
      glassLensMat,
    );
    eye.rotation.y = Math.PI;
    eye.position.set(sx, 0.095, -0.366);
    bodyTilt.add(eye);
  }

  // Rear status bar LED
  const statusBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.018, 0.018)), statusLedMat);
  statusBar.position.set(0, 0.04, 0.295);
  bodyTilt.add(statusBar);

  // 2. Four Folding-Style Arms, Motors, Props & Navigation LEDs
  const armPositions = [
    {x: -0.36, z: -0.32, front: true, dir: 1}, // Front-Left (CW)
    {x: 0.36, z: -0.32, front: true, dir: -1}, // Front-Right (CCW)
    {x: -0.36, z: 0.34, front: false, dir: -1}, // Rear-Left (CCW)
    {x: 0.36, z: 0.34, front: false, dir: 1}, // Rear-Right (CW)
  ];

  const armGeo = track(new THREE.BoxGeometry(0.048, 0.036, 0.44));
  const motorBellGeo = track(new THREE.CylinderGeometry(0.048, 0.052, 0.055, 16));
  const coilGeo = track(new THREE.CylinderGeometry(0.038, 0.038, 0.032, 12));
  const spinnerGeo = track(new THREE.ConeGeometry(0.022, 0.032, 12));
  const bladeGeo = track(new THREE.BoxGeometry(0.32, 0.008, 0.036));
  const bladeTipGeo = track(new THREE.BoxGeometry(0.045, 0.009, 0.036));
  const discGeo = track(new THREE.RingGeometry(0.045, 0.215, 24));
  discGeo.rotateX(-Math.PI / 2);
  const footGeo = track(new THREE.CylinderGeometry(0.016, 0.022, 0.14, 8));
  const navLedGeo = track(new THREE.BoxGeometry(0.06, 0.018, 0.024));

  const rotors: THREE.Group[] = [];
  const rotorBlurDiscs: THREE.Mesh[] = [];

  for (const ap of armPositions) {
    const armHeight = ap.front ? 0.09 : 0.06;
    const armPivot = new THREE.Group();
    armPivot.position.set(ap.x * 0.5, armHeight, ap.z * 0.5);
    const dx = ap.x;
    const dz = ap.z;
    const len = Math.hypot(dx * 0.72, dz * 0.72);
    const angle = Math.atan2(dx, dz);
    armPivot.rotation.y = angle;

    const armMesh = new THREE.Mesh(armGeo, shellMat);
    armMesh.scale.z = len / 0.44;
    armMesh.castShadow = true;
    armPivot.add(armMesh);
    bodyTilt.add(armPivot);

    // Front landing legs beneath front motors (gives classic camera drone stance)
    const leg = new THREE.Mesh(footGeo, darkFrameMat);
    leg.position.set(ap.x * (ap.front ? 0.96 : 0.65), -0.04, ap.z * (ap.front ? 0.96 : 0.65));
    leg.castShadow = true;
    bodyTilt.add(leg);

    const footPad = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.022, 8, 6)),
      darkFrameMat,
    );
    footPad.position.set(ap.x * (ap.front ? 0.96 : 0.65), -0.115, ap.z * (ap.front ? 0.96 : 0.65));
    bodyTilt.add(footPad);

    // Motor pod housing
    const podY = armHeight + 0.012;
    const motorGroup = new THREE.Group();
    motorGroup.position.set(ap.x, podY, ap.z);
    bodyTilt.add(motorGroup);

    const coil = new THREE.Mesh(coilGeo, copperCoilMat);
    coil.position.y = 0.01;
    motorGroup.add(coil);

    const bell = new THREE.Mesh(motorBellGeo, motorBellMat);
    bell.position.y = 0.032;
    bell.castShadow = true;
    motorGroup.add(bell);

    // Navigation LED on outer edge of motor pod (Green front / Red rear — real aviation standard)
    const navLed = new THREE.Mesh(navLedGeo, ap.front ? frontLedMat : rearLedMat);
    navLed.position.set(0, -0.015, ap.front ? -0.048 : 0.048);
    motorGroup.add(navLed);

    // Spinning rotor assembly
    const rotorGroup = new THREE.Group();
    rotorGroup.position.y = 0.068;
    rotorGroup.userData.spinDir = ap.dir;
    motorGroup.add(rotorGroup);
    rotors.push(rotorGroup);

    const spinner = new THREE.Mesh(spinnerGeo, accentOrangeMat);
    spinner.position.y = 0.012;
    rotorGroup.add(spinner);

    // Dual-blade propeller with orange visibility tips
    const blade = new THREE.Mesh(bladeGeo, propBladeMat);
    blade.castShadow = true;
    rotorGroup.add(blade);

    const tipL = new THREE.Mesh(bladeTipGeo, propTipMat);
    tipL.position.x = -0.175;
    rotorGroup.add(tipL);
    const tipR = new THREE.Mesh(bladeTipGeo, propTipMat);
    tipR.position.x = 0.175;
    rotorGroup.add(tipR);

    // Subtle motion-blur ring disc shown when motors spin fast
    const blurDisc = new THREE.Mesh(discGeo, blurDiscMat);
    blurDisc.position.y = 0.072;
    motorGroup.add(blurDisc);
    rotorBlurDiscs.push(blurDisc);
  }

  // 3. Articulated 3-Axis Gimbal & Attached Optical Camera
  const gimbalMount = new THREE.Group();
  gimbalMount.position.set(0, -0.01, -0.25);
  bodyTilt.add(gimbalMount);

  const gimbalYawPivot = new THREE.Group();
  gimbalMount.add(gimbalYawPivot);

  const yawArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.025, 0.08)), darkFrameMat);
  yawArm.position.set(0, -0.02, 0.02);
  gimbalYawPivot.add(yawArm);

  const yokeArm = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.095, 0.045)), motorBellMat);
  yokeArm.position.set(-0.062, -0.055, -0.01);
  gimbalYawPivot.add(yokeArm);

  const gimbalPitchPivot = new THREE.Group();
  gimbalPitchPivot.position.set(0, -0.078, -0.02);
  gimbalYawPivot.add(gimbalPitchPivot);

  // Camera housing body
  const camBody = new THREE.Mesh(track(new THREE.BoxGeometry(0.115, 0.082, 0.095)), darkFrameMat);
  camBody.castShadow = true;
  gimbalPitchPivot.add(camBody);

  // Optical lens barrel pointing forward (-Z)
  const barrelGeo = track(new THREE.CylinderGeometry(0.036, 0.04, 0.05, 18));
  barrelGeo.rotateX(Math.PI / 2);
  const barrel = new THREE.Mesh(barrelGeo, motorBellMat);
  barrel.position.set(0, 0, -0.055);
  gimbalPitchPivot.add(barrel);

  // Accent anodized ring on lens
  const ringGeo = track(new THREE.TorusGeometry(0.037, 0.004, 8, 20));
  const lensRing = new THREE.Mesh(ringGeo, accentOrangeMat);
  lensRing.position.set(0, 0, -0.078);
  gimbalPitchPivot.add(lensRing);

  // Optical glass element
  const lensGlass = new THREE.Mesh(track(new THREE.CircleGeometry(0.031, 18)), glassLensMat);
  lensGlass.rotation.y = Math.PI;
  lensGlass.position.set(0, 0, -0.081);
  gimbalPitchPivot.add(lensGlass);

  // Virtual camera viewpoint anchor positioned just ahead of the lens so housing never clips view
  const cameraLensAnchor = new THREE.Object3D();
  cameraLensAnchor.position.set(0, 0, -0.14);
  gimbalPitchPivot.add(cameraLensAnchor);

  return {
    root,
    bodyTilt,
    rotors,
    rotorBlurDiscs,
    gimbalYawPivot,
    gimbalPitchPivot,
    cameraLensAnchor,
    statusLedMat,
    batteryLeds,
    strobeMat,
    dispose: () => {
      for (const d of disposables) {
        d.dispose();
      }
    },
  };
}
