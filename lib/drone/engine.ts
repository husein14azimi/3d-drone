import * as THREE from 'three';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
import {buildQuadcopterModel, type DroneRig} from './drone-model';
import {
  buildTelemetrySnapshot,
  createInitialDroneState,
  damp,
  stepDroneSimulation,
} from './physics';
import {createProceduralTextures, type ProceduralTexturePack} from './textures';
import type {
  CameraViewMode,
  ControlState,
  DroneSettings,
  DroneState,
  DynamicPropState,
  StaticCollider,
  TelemetrySnapshot,
} from './types';
import {buildDroneParkWorld, type AnimatedWorldHandles} from './world-builder';
import {
  buildStaticColliders,
  createInitialDynamicProps,
  groundHeightAt,
  WATER_LEVEL,
} from './world-layout';

interface DownwashParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
}

export interface EngineCallbacks {
  onTelemetry: (snap: TelemetrySnapshot) => void;
  onImpact: (strength: number) => void;
  onStatusChange?: (status: DroneState['status']) => void;
}

export class DroneSimulatorEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private textures: ProceduralTexturePack;
  private droneRig: DroneRig;
  private world: AnimatedWorldHandles;
  private droneShadow: THREE.Mesh;
  private sunLight: THREE.DirectionalLight;

  private drone: DroneState;
  private colliders: StaticCollider[];
  private props: DynamicPropState[];
  private control: ControlState;
  private settings: DroneSettings;
  private cameraMode: CameraViewMode;
  private scenePhase: 'title' | 'playing';
  private callbacks: EngineCallbacks;

  private frameId = 0;
  private disposed = false;
  private lastTimestamp = 0;
  private elapsedTime = 0;
  private lastTelemetryMs = 0;
  private lastStatus: DroneState['status'];

  // Smooth third-person camera state
  private chaseCamPos = new THREE.Vector3();
  private chaseCamLook = new THREE.Vector3();

  // Zero-GC reusable scratch objects
  private readonly _vec3A = new THREE.Vector3();
  private readonly _vec3B = new THREE.Vector3();
  private readonly _vec3C = new THREE.Vector3();
  private readonly _quatA = new THREE.Quaternion();
  private readonly _eulerA = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly _dummy = new THREE.Object3D();

  // Pooled downwash dust particles
  private dustInstanced: THREE.InstancedMesh;
  private dustPool: DownwashParticle[] = [];
  private dustCursor = 0;
  private dustSpawnAccum = 0;

  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    initialSettings: DroneSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = initialSettings;
    this.cameraMode = initialSettings.defaultCamera;
    this.scenePhase = 'title';
    this.callbacks = callbacks;

    this.control = {
      leftStick: {x: 0, y: 0},
      rightStick: {x: 0, y: 0},
      gimbalPitchRate: 0,
      gimbalYawRate: 0,
      boost: false,
      brake: false,
    };

    // Detect software WebGL (SwiftShader/llvmpipe) to adjust rendering cost only
    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const gpu = String(probe.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return false;
      }
    })();

    const width = Math.max(1, container.clientWidth || window.innerWidth);
    const height = Math.max(1, container.clientHeight || window.innerHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.92;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.setAttribute('data-testid', 'drone-canvas');
    container.appendChild(this.renderer.domElement);

    // WebGL context loss safety
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
    });

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xcbe4fc);
    this.scene.fog = new THREE.FogExp2(0xd5e8fb, 0.0046);

    // Studio environment reflection for brushed metals, camera glass, and water sheen
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(62, width / height, 0.12, 420);

    // Balanced warm/cool outdoor lighting rig (1 shadow-casting directional key light)
    const hemi = new THREE.HemisphereLight(0x9ecbf7, 0x455a36, 0.72);
    this.scene.add(hemi);

    this.sunLight = new THREE.DirectionalLight(0xffeed1, 1.55);
    this.sunLight.position.set(42, 68, 34);
    this.sunLight.castShadow = !this.isSoftwareGl;
    this.sunLight.shadow.mapSize.width = 1024;
    this.sunLight.shadow.mapSize.height = 1024;
    const d = 58;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 175;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    const rimLight = new THREE.DirectionalLight(0x93c5fd, 0.45);
    rimLight.position.set(-45, 22, -40);
    this.scene.add(rimLight);

    // Build textures, world, colliders, dynamic props & quadcopter model
    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.colliders = buildStaticColliders();
    this.props = createInitialDynamicProps();
    this.drone = createInitialDroneState();
    this.lastStatus = this.drone.status;

    this.world = buildDroneParkWorld(this.scene, this.textures, this.props);
    this.droneRig = buildQuadcopterModel();
    this.scene.add(this.droneRig.root);

    // Grounded soft radial contact shadow beneath drone
    const shadowGeo = new THREE.CircleGeometry(0.95, 20);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: this.textures.contactShadow,
      transparent: true,
      opacity: 0.52,
      depthWrite: false,
    });
    this.droneShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.scene.add(this.droneShadow);

    // Pooled rotor downwash dust puffs
    const dustCount = 32;
    const dustGeo = new THREE.SphereGeometry(0.18, 6, 5);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xf1f5f9,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    });
    this.dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, dustCount);
    this.dustInstanced.frustumCulled = false;
    this.scene.add(this.dustInstanced);
    for (let i = 0; i < dustCount; i++) {
      this.dustPool.push({x: 0, y: -50, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 1});
      this._dummy.position.set(0, -50, 0);
      this._dummy.scale.setScalar(0.001);
      this._dummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    this.dustInstanced.instanceMatrix.needsUpdate = true;

    // Seed initial camera framing directly behind drone facing coastal lighthouse
    this.syncDroneRigTransforms();
    this.snapChaseCamera();

    // Observe container size
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    // Pre-compile shaders on real GPUs
    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTimestamp = performance.now();
    this.emitTelemetry();
    this.tick();
  }

  public setPhase(phase: 'title' | 'playing'): void {
    this.scenePhase = phase;
    if (phase === 'playing') {
      this.snapChaseCamera();
    }
  }

  public updateSettings(next: DroneSettings): void {
    this.settings = next;
  }

  public setCameraMode(mode: CameraViewMode): void {
    this.cameraMode = mode;
    if (mode === 'third-person') {
      this.snapChaseCamera();
    }
    this.droneRig.root.visible = mode === 'third-person';
    this.camera.fov = mode === 'fpv' ? 76 : 62;
    this.camera.updateProjectionMatrix();
  }

  public updateControl(partial: Partial<ControlState>): void {
    if (partial.leftStick) {
      this.control.leftStick.x = partial.leftStick.x;
      this.control.leftStick.y = partial.leftStick.y;
    }
    if (partial.rightStick) {
      this.control.rightStick.x = partial.rightStick.x;
      this.control.rightStick.y = partial.rightStick.y;
    }
    if (typeof partial.gimbalPitchRate === 'number') {
      this.control.gimbalPitchRate = partial.gimbalPitchRate;
    }
    if (typeof partial.gimbalYawRate === 'number') {
      this.control.gimbalYawRate = partial.gimbalYawRate;
    }
    if (typeof partial.boost === 'boolean') {
      this.control.boost = partial.boost;
    }
    if (typeof partial.brake === 'boolean') {
      this.control.brake = partial.brake;
    }
  }

  public setGimbalPitchDeg(deg: number): void {
    this.drone.gimbalPitchDeg = Math.max(-90, Math.min(25, deg));
    this.emitTelemetry();
  }

  public setGimbalYawDeg(deg: number): void {
    this.drone.gimbalYawDeg = Math.max(-60, Math.min(60, deg));
    this.emitTelemetry();
  }

  public nudgeGimbal(deltaPitchDeg: number, deltaYawDeg: number): void {
    const dir = this.settings.invertGimbalPitch ? -deltaPitchDeg : deltaPitchDeg;
    this.drone.gimbalPitchDeg = Math.max(-90, Math.min(25, this.drone.gimbalPitchDeg + dir));
    this.drone.gimbalYawDeg = Math.max(-60, Math.min(60, this.drone.gimbalYawDeg + deltaYawDeg));
    this.emitTelemetry();
  }

  public recenterGimbal(): void {
    this.drone.gimbalPitchDeg = 0;
    this.drone.gimbalYawDeg = 0;
    this.emitTelemetry();
  }

  public toggleTakeoffLand(): 'taking-off' | 'landing' {
    if (this.drone.status === 'landed' || this.drone.status === 'landing') {
      this.drone.status = 'taking-off';
      this.emitTelemetry();
      return 'taking-off';
    }
    this.drone.status = 'landing';
    this.emitTelemetry();
    return 'landing';
  }

  public triggerRth(): void {
    if (this.drone.status === 'landed') return;
    this.drone.status = this.drone.status === 'rth' ? 'flying' : 'rth';
    this.emitTelemetry();
  }

  public resetDroneAndWorld(): void {
    this.drone = createInitialDroneState();
    this.props = createInitialDynamicProps();
    this.droneRig.root.visible = this.cameraMode === 'third-person';
    this.snapChaseCamera();
    this.emitTelemetry();
  }

  private handleResize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth || window.innerWidth);
    const height = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
  }

  private snapChaseCamera(): void {
    const sinY = Math.sin(this.drone.yaw);
    const cosY = Math.cos(this.drone.yaw);
    const dist = 3.6;
    const elev = 1.65;
    this.chaseCamPos.set(
      this.drone.x + sinY * dist,
      this.drone.y + elev,
      this.drone.z + cosY * dist,
    );
    this.chaseCamLook.set(
      this.drone.x - sinY * 2.4,
      this.drone.y + 0.15,
      this.drone.z - cosY * 2.4,
    );
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = Math.max(0.001, (now - this.lastTimestamp) / 1000);
    this.lastTimestamp = now;
    const dt = Math.min(rawDt, 0.05);
    this.elapsedTime += dt;

    if (this.scenePhase === 'playing') {
      stepDroneSimulation(
        this.drone,
        this.control,
        this.settings,
        this.colliders,
        this.props,
        dt,
        this.elapsedTime,
      );

      if (this.drone.pendingImpactStrength > 0) {
        this.callbacks.onImpact(this.drone.pendingImpactStrength);
      }

      if (this.drone.status !== this.lastStatus) {
        this.lastStatus = this.drone.status;
        this.callbacks.onStatusChange?.(this.drone.status);
      }
    } else {
      // Lively idle spin while hovering gently during title camera flyover
      this.drone.rotorAngle += dt * 16;
      this.drone.throttleLevel = 0.48;
      this.drone.y = 1.45 + Math.sin(this.elapsedTime * 1.4) * 0.14;
      this.drone.roll = Math.sin(this.elapsedTime * 0.9) * 0.025;
      this.drone.pitch = Math.cos(this.elapsedTime * 0.7) * 0.02;
    }

    this.syncDroneRigTransforms();
    this.updateWorldAnimations(dt);
    this.updateDownwashParticles(dt);
    this.updateCamera(dt);

    // Move directional shadow frustum smoothly with drone so crisp shadows follow everywhere
    this.sunLight.position.set(this.drone.x + 42, 68, this.drone.z + 34);
    this.sunLight.target.position.set(this.drone.x, 0, this.drone.z);

    this.renderer.render(this.scene, this.camera);

    // Throttle React telemetry HUD updates to ~10 Hz
    if (now - this.lastTelemetryMs >= 100) {
      this.lastTelemetryMs = now;
      this.emitTelemetry();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private syncDroneRigTransforms(): void {
    this.droneRig.root.position.set(this.drone.x, this.drone.y, this.drone.z);
    this.droneRig.root.rotation.set(0, this.drone.yaw, 0);
    this.droneRig.bodyTilt.rotation.set(this.drone.pitch, 0, this.drone.roll, 'YXZ');

    // Spin 4 counter-rotating propellers & modulate blur ring opacity
    const blurOpacity = Math.max(0.0, Math.min(0.26, (this.drone.throttleLevel - 0.18) * 0.34));
    for (let i = 0; i < this.droneRig.rotors.length; i++) {
      const r = this.droneRig.rotors[i];
      const dir = (r.userData.spinDir as number) || 1;
      r.rotation.y = this.drone.rotorAngle * dir;
      (this.droneRig.rotorBlurDiscs[i].material as THREE.MeshBasicMaterial).opacity = blurOpacity;
    }

    // Articulate 3-axis gimbal housing (counter-stabilized to keep camera crisp!)
    this.droneRig.gimbalYawPivot.rotation.y = (-this.drone.gimbalYawDeg * Math.PI) / 180;
    this.droneRig.gimbalPitchPivot.rotation.x =
      (this.drone.gimbalPitchDeg * Math.PI) / 180 - this.drone.pitch * 0.72;

    // Status LED reflects impact flash or flight state
    if (this.drone.impactFlash > 0.1) {
      this.droneRig.statusLedMat.color.setHex(0xf97316);
      this.droneRig.statusLedMat.emissive.setHex(0xf97316);
      this.droneRig.statusLedMat.emissiveIntensity = 2.4;
    } else if (this.drone.status === 'rth') {
      this.droneRig.statusLedMat.color.setHex(0xfacc15);
      this.droneRig.statusLedMat.emissive.setHex(0xfacc15);
      this.droneRig.statusLedMat.emissiveIntensity = 1.8;
    } else {
      this.droneRig.statusLedMat.color.setHex(0x38bdf8);
      this.droneRig.statusLedMat.emissive.setHex(0x38bdf8);
      this.droneRig.statusLedMat.emissiveIntensity = 1.25;
    }

    // Rear aviation strobe flash pulse
    const strobeOn = this.elapsedTime % 1.4 < 0.08;
    this.droneRig.strobeMat.emissiveIntensity = strobeOn ? 3.2 : 0.15;

    // Battery LEDs on pack back
    const litCount = Math.ceil((this.drone.batteryPct / 100) * 4);
    for (let i = 0; i < 4; i++) {
      const m = this.droneRig.batteryLeds[i];
      if (i < litCount) {
        const colHex = this.drone.batteryPct < 25 ? 0xef4444 : 0x22c55e;
        m.color.setHex(colHex);
        m.emissive.setHex(colHex);
        m.emissiveIntensity = 1.4;
      } else {
        m.color.setHex(0x1e293b);
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }

    // Grounded contact shadow follows terrain height below drone
    const gY = Math.max(groundHeightAt(this.drone.x, this.drone.z), WATER_LEVEL + 0.04);
    const heightAbove = Math.max(0, this.drone.y - gY);
    this.droneShadow.position.set(this.drone.x, gY + 0.035, this.drone.z);
    const scale = 1.0 + Math.min(2.4, heightAbove * 0.14);
    this.droneShadow.scale.setScalar(scale);
    (this.droneShadow.material as THREE.MeshBasicMaterial).opacity = Math.max(
      0.08,
      0.52 - heightAbove * 0.035,
    );
  }

  private updateWorldAnimations(dt: number): void {
    // Wind turbines spin faster when wind is enabled
    const windSpeed = this.settings.windEnabled
      ? Math.max(1.2, Math.hypot(this.drone.windX, this.drone.windZ) * 0.55)
      : 0.55;
    for (let i = 0; i < this.world.turbineRotors.length; i++) {
      this.world.turbineRotors[i].rotation.z -= dt * windSpeed * (0.9 + i * 0.1);
    }

    // Lighthouse beacon beam slowly sweeps
    this.world.lighthouseBeamPivot.rotation.y += dt * 0.55;

    // Rooftop weather station anemometer spins
    this.world.weatherSpinner.rotation.y += dt * (2.0 + windSpeed * 2.5);

    // Windsock reacts smoothly to breeze
    const sockAngle = this.settings.windEnabled
      ? Math.sin(this.elapsedTime * 4.5) * 0.08
      : -0.35 + Math.sin(this.elapsedTime * 1.8) * 0.05;
    for (let i = 0; i < this.world.windsockSegments.length; i++) {
      const s = this.world.windsockSegments[i];
      s.position.y = Math.sin(sockAngle) * (i * 0.18) + Math.sin(this.elapsedTime * 6 + i) * 0.03;
      s.rotation.z = sockAngle;
    }

    // Radio mast aviation beacon blink
    this.world.beaconMat.emissiveIntensity = Math.sin(this.elapsedTime * 3.0) > 0.3 ? 2.4 : 0.25;

    // Sailboat gently bobs on water
    this.world.boatGroup.position.y = WATER_LEVEL + 0.15 + Math.sin(this.elapsedTime * 1.4) * 0.12;
    this.world.boatGroup.rotation.z = Math.sin(this.elapsedTime * 1.1) * 0.04;

    // Drifting clouds
    for (let i = 0; i < this.world.clouds.length; i++) {
      const cl = this.world.clouds[i];
      cl.position.x += dt * (0.45 + (i % 3) * 0.25);
      if (cl.position.x > 165) cl.position.x = -165;
    }

    // Sync dynamic physics props & balloon tether strings
    for (let i = 0; i < this.props.length; i++) {
      const p = this.props[i];
      const handle = this.world.propMeshes.get(p.id);
      if (!handle) continue;
      handle.group.position.set(p.x, p.y, p.z);
      handle.group.rotation.set(p.rx, p.ry, p.rz);

      if (handle.tether) {
        const attr = handle.tether.geometry.attributes.position as THREE.BufferAttribute;
        attr.setXYZ(0, p.anchorX ?? p.homeX, p.anchorY ?? 0, p.anchorZ ?? p.homeZ);
        attr.setXYZ(1, p.x, p.y - p.radius * 1.1, p.z);
        attr.needsUpdate = true;
      }

      if (handle.shadow) {
        const gy = Math.max(groundHeightAt(p.x, p.z), WATER_LEVEL + 0.05);
        handle.shadow.position.set(p.x, gy + 0.03, p.z);
        const h = Math.max(0, p.y - p.radius - gy);
        handle.shadow.scale.setScalar(p.radius * (1.25 + h * 0.12));
      }
    }
  }

  private updateDownwashParticles(dt: number): void {
    const gY = Math.max(groundHeightAt(this.drone.x, this.drone.z), WATER_LEVEL + 0.05);
    const agl = this.drone.y - gY;
    const shouldSpawn = this.drone.throttleLevel > 0.22 && agl < 3.6 && this.scenePhase === 'playing';

    if (shouldSpawn) {
      this.dustSpawnAccum += dt * (18 * (1 - agl / 4.2));
      while (this.dustSpawnAccum >= 1) {
        this.dustSpawnAccum -= 1;
        const p = this.dustPool[this.dustCursor];
        this.dustCursor = (this.dustCursor + 1) % this.dustPool.length;
        const ang = Math.random() * Math.PI * 2;
        const rad = 0.25 + Math.random() * 0.45;
        p.x = this.drone.x + Math.cos(ang) * rad;
        p.y = gY + 0.12;
        p.z = this.drone.z + Math.sin(ang) * rad;
        p.vx = Math.cos(ang) * (1.6 + Math.random() * 1.8);
        p.vy = 0.35 + Math.random() * 0.5;
        p.vz = Math.sin(ang) * (1.6 + Math.random() * 1.8);
        p.life = 0;
        p.maxLife = 0.45 + Math.random() * 0.35;
      }
    }

    for (let i = 0; i < this.dustPool.length; i++) {
      const p = this.dustPool[i];
      if (p.life < p.maxLife && p.y > -20) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vx *= Math.exp(-3.0 * dt);
        p.vz *= Math.exp(-3.0 * dt);
        const t = p.life / p.maxLife;
        const s = (0.4 + t * 1.45) * (1 - t * 0.5);
        this._dummy.position.set(p.x, p.y, p.z);
        this._dummy.scale.setScalar(Math.max(0.001, s * (1 - t)));
      } else {
        this._dummy.position.set(0, -50, 0);
        this._dummy.scale.setScalar(0.001);
      }
      this._dummy.updateMatrix();
      this.dustInstanced.setMatrixAt(i, this._dummy.matrix);
    }
    this.dustInstanced.instanceMatrix.needsUpdate = true;
  }

  private updateCamera(dt: number): void {
    if (this.scenePhase === 'title') {
      // Smooth wide orbital hero showcase framing the hovering drone + lighthouse vista
      const angle = -0.35 + Math.sin(this.elapsedTime * 0.16) * 0.42;
      const dist = 5.4;
      const cx = this.drone.x + Math.sin(angle) * dist;
      const cz = this.drone.z + Math.cos(angle) * dist;
      const cy = 2.45 + Math.sin(this.elapsedTime * 0.25) * 0.35;
      this.camera.position.set(cx, cy, cz);
      // Offset look target slightly right so left negative space holds clean title lockup
      this.camera.lookAt(this.drone.x + 1.8, 1.35, this.drone.z - 2.6);
      return;
    }

    if (this.cameraMode === 'fpv') {
      // Attached Gimbal Camera View — directly from the quadcopter's articulated camera lens!
      this.droneRig.root.updateMatrixWorld(true);
      this.droneRig.cameraLensAnchor.getWorldPosition(this._vec3A);
      this.camera.position.copy(this._vec3A);

      if (this.settings.horizonLockFpv) {
        // Real camera drone gimbal stabilization (yaw follows drone+gimbal, pitch follows gimbal, roll locked level!)
        const totalYaw = this.drone.yaw - (this.drone.gimbalYawDeg * Math.PI) / 180;
        const totalPitch = (this.drone.gimbalPitchDeg * Math.PI) / 180;
        this._eulerA.set(totalPitch, totalYaw, 0, 'YXZ');
        this._quatA.setFromEuler(this._eulerA);
        this.camera.quaternion.copy(this._quatA);
      } else {
        // Dynamic FPV chase horizon (subtle roll & pitch tilt with drone body)
        this.droneRig.gimbalPitchPivot.getWorldQuaternion(this._quatA);
        this.camera.quaternion.copy(this._quatA);
      }

      // Subtle dynamic FOV widening with speed
      const speed = Math.hypot(this.drone.vx, this.drone.vz);
      const targetFov = 74 + Math.min(10, speed * 0.45);
      this.camera.fov = damp(this.camera.fov, targetFov, 5, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Third-person chase camera with exponential damping & terrain clearance
    const sinY = Math.sin(this.drone.yaw);
    const cosY = Math.cos(this.drone.yaw);
    const dist = 3.9 + Math.min(1.6, Math.hypot(this.drone.vx, this.drone.vz) * 0.08);
    const elev = 1.75;

    this._vec3B.set(
      this.drone.x + sinY * dist,
      this.drone.y + elev,
      this.drone.z + cosY * dist,
    );

    // Prevent camera from dipping below terrain or water surface
    const camGround = Math.max(groundHeightAt(this._vec3B.x, this._vec3B.z), WATER_LEVEL + 0.3);
    if (this._vec3B.y < camGround + 0.55) {
      this._vec3B.y = camGround + 0.55;
    }

    // Look ahead of drone AND reflect gimbal pitch/yaw cue subtly so third-person shows where camera aims
    const gimbalPitchRad = (this.drone.gimbalPitchDeg * Math.PI) / 180;
    const gimbalYawRad = (-this.drone.gimbalYawDeg * Math.PI) / 180;
    const lookYaw = this.drone.yaw + gimbalYawRad * 0.28;
    this._vec3C.set(
      this.drone.x - Math.sin(lookYaw) * 2.8,
      this.drone.y + 0.1 + Math.sin(gimbalPitchRad) * 0.65,
      this.drone.z - Math.cos(lookYaw) * 2.8,
    );

    const kPos = 1 - Math.exp(-7.5 * dt);
    const kLook = 1 - Math.exp(-10.5 * dt);
    this.chaseCamPos.lerp(this._vec3B, kPos);
    this.chaseCamLook.lerp(this._vec3C, kLook);

    this.camera.position.copy(this.chaseCamPos);
    this.camera.lookAt(this.chaseCamLook);

    const speed = Math.hypot(this.drone.vx, this.drone.vz);
    const targetFov = 60 + Math.min(9, speed * 0.38);
    this.camera.fov = damp(this.camera.fov, targetFov, 4.5, dt);
    this.camera.updateProjectionMatrix();
  }

  private emitTelemetry(): void {
    this.callbacks.onTelemetry(buildTelemetrySnapshot(this.drone, this.props));
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.droneRig.dispose();
    this.world.dispose();
    this.textures.dispose();
    this.dustInstanced.geometry.dispose();
    (this.dustInstanced.material as THREE.Material).dispose();
    this.droneShadow.geometry.dispose();
    (this.droneShadow.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
