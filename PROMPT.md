# Master Prompt — AeroTrainer (3D Quadcopter Flight Simulator)

Copy and paste everything below into another AI coding chat to recreate **AeroTrainer** with the exact same architecture, visual style, controls, physics, settings, and GitHub Pages deployment setup.

---

## Prompt

Build a fast, lightweight, production-grade **3D quadcopter (quadrone) free-flight simulator web app** called **AeroTrainer** using **Next.js 15+ (App Router), React 19, TypeScript, Tailwind CSS v4, Lucide icons, and Three.js**.

Act as a senior frontend engineer optimizing for maintainability, clean modular architecture, standard community conventions, and zero heavy external assets.

### 1. Core Constraints & Goals
- **Pure Three.js primitive shapes only**: Build the entire quadcopter and environment strictly from lightweight Three.js primitive geometries (`BoxGeometry`, `CylinderGeometry`, `SphereGeometry`, `ConeGeometry`, `TorusGeometry`, `RingGeometry`, `PlaneGeometry`, `CircleGeometry`, `DodecahedronGeometry`) plus `InstancedMesh` for repeated props and foliage. Do NOT load external `.glb`, `.gltf`, `.obj`, `.hdr`, `.png`, or `.mp3` files.
- **Procedural textures only**: Generate lightweight `CanvasTexture` textures in code (`SRGBColorSpace` for albedo maps, `anisotropy` set to max device capability) for the helipad `H` marking, soft radial contact shadow disc, solar panel grid, checkered flight gate banner, foam crate stripes, beach ball texture, and subtle asphalt/concrete bump noise.
- **Zero sound effects** in this version.
- **Free exploration mode only**: No missions, timers to fail, or scoreboards. Players fly freely, practice real-world RC drone controls, aim the attached gimbal camera, and interact physically with objects in the world.
- **Mobile-first touch ergonomics + desktop keyboard support**: Primary target is mobile touchscreens (prevent pinch-zoom, overscroll, and text selection), with full desktop keyboard shortcuts as well.
- **Haptic feedback**: Use `navigator.vibrate` via a safe, rate-limited wrapper (`lib/haptics.ts`) for stick press, center detent crossing, outer gimbal limit hit, camera switch, takeoff/land, button toggles, resets, and obstacle/prop collision impacts scaled by impact velocity. Include a toggle in Settings to enable/disable haptics.
- **GitHub Pages static export ready**: Configure `next.config.ts` so `GITHUB_PAGES=true` outputs a static export (`output: 'export'`, `trailingSlash: true`, `images: { unoptimized: true }`, and automatic `basePath`/`assetPrefix` derived from `GITHUB_REPOSITORY` unless it is a `*.github.io` repo), while preserving default standalone builds locally. Include `.github/workflows/deploy.yml` so the only manual step on GitHub is setting Pages source to **GitHub Actions**.

### 2. Visual & Rendering Quality Standards
- **Renderer**: `WebGLRenderer` with `SRGBColorSpace`, `ACESFilmicToneMapping` (`toneMappingExposure: 1.08`), `PCFSoftShadowMap` shadows on real GPUs, pixel ratio capped at `Math.min(window.devicePixelRatio, 2)`.
- **Software WebGL Guard**: Detect software renderers (`SwiftShader`, `llvmpipe`, `softpipe`, `Software`, `Basic Render`) from `WEBGL_debug_renderer_info` (never UA sniffing). On software WebGL, keep the exact same scene content/layout/UI, but set pixel ratio `1`, disable shadows/antialiasing, and pace frames with a `fenceSync` `afterDraw()` helper instead of unthrottled `requestAnimationFrame`.
- **Lighting & Atmosphere**:
  - Procedural `RoomEnvironment` via `PMREMGenerator` so metallic motor bells, solar panels, camera optics, and water reflect crisply.
  - Warm directional sunlight key light with tight orthographic shadow frustum following the drone (`±58m`, `1024x1024` shadow map, `bias: -0.0005`, `normalBias: 0.02`), paired with cool sky/ground `HemisphereLight`, subtle rim directional light, and horizon-matched `FogExp2`.
  - Custom lightweight gradient sky dome `ShaderMaterial` blending zenith blue → mid sky blue → pale horizon haze.
- **No `backdrop-filter` / `backdrop-blur` over WebGL**: Use clean crisp dark translucent `rgba(11, 18, 30, 0.82)` surfaces with subtle hairlines (`border-white/15`) so rendering stays smooth on mobile and software WebGL.
- **Typography**: `Outfit` (display), `Plus Jakarta Sans` (UI labels), and `JetBrains Mono` (`tabular-nums` for telemetry numbers). Zero decorative pulsing dots, zero static pill badges for metadata.

### 3. Composite Primitive Quadcopter Model (`lib/drone/drone-model.ts`)
Front of the drone points toward `-Z` (so heading `0°` aligns with North `-Z`):
- Matte light-gray core chassis box + tapered angled nose fairing + dark belly frame.
- Removable top battery pack with orange aerodynamic stripe and **4 live battery LED segments** on the rear.
- Rear status LED bar (cyan normal, yellow RTH, orange on impact) + rear flashing white aviation strobe.
- Dual front stereo obstacle-avoidance sensor eyes with dark bezels and reflective optical glass.
- 4 angled arms, 4 copper coils, 4 metallic brushless motor bells, 4 counter-rotating dual-blade propellers with orange visibility tips, plus subtle translucent `RingGeometry` motion-blur discs whose opacity tracks motor thrust.
- Aviation-standard navigation LEDs under motor pods: **green front**, **red rear**.
- Front landing legs with rubber foot pads.
- **Articulated 3-Axis Camera Gimbal**: Mounted under the nose with `gimbalYawPivot` and `gimbalPitchPivot`, holding a detailed camera body, lens barrel, anodized orange lens ring, glossy glass lens circle, and a forward virtual `cameraLensAnchor` (`z = -0.14`) so attached FPV mode never clips inside the housing. Counter-stabilizes pitch smoothly during flight.

### 4. Detailed Coastal Drone Training Park (`lib/drone/world-builder.ts` + `world-layout.ts`)
Provide a shared deterministic `groundHeightAt(x, z)` function, `WORLD_LANDMARKS`, static colliders, and dynamic prop spawning so the 3D terrain, physics engine, and 2D minimap match 1:1:
- **Rolling vertex-colored terrain** extending well past the playable radius (`135m`) dipping into a shimmering eastern/southern coastal bay with gentle translucent water. No floating boxed walls—natural coastal cliffs/berms, ocean, and horizon fog.
- **Central Helipad Plaza**: Concrete apron, procedural `H` landing pad disc with yellow safety ring and red North arrow, 8 perimeter pad lights, orange safety cones, paved access roads east & west.
- **Animated Windsock**: Multi-segment red/white tapered cone on a mast that lifts and waves faster when wind gusts are enabled.
- **Pilot Control Gazebo**: Elevated wooden deck, 4 steel posts, white/amber canopy roof, folding bench table, roof telemetry antenna.
- **Coastal Lighthouse (signature vista landmark visible right on spawn)**: Peninsula plinth, 5 alternating red/white tapered tower segments, balcony ring, glowing glass lantern room, conical red roof, and rotating translucent twin light beams.
- **Harbor Pier & Moored Sailboat**: Wooden pier on pilings with a bobbing primitive sailboat (white hull, amber cabin, mast, vertical sail).
- **Fly-Under Curved Arch Bridge**: Torus arch spanning the coastal inlet with raised road deck and guardrails.
- **Modern Solar Pavilion**: Glass-walled visitor center with corner steel columns, flat **landable rooftop**, secondary mini helipad, 2x2 angled blue solar panel array, and spinning rooftop anemometer weather station.
- **3 Spinning Wind Turbines** on the north ridge (speed scales with wind toggle).
- **Radio Transmission Mast** (6 red/white lattice tiers with blinking top aviation beacon) & **Water Tower** on 4 angled stilts.
- **Shipping Container Yard**: 4 colorful stacked steel containers (landable tops!).
- **6 Fly-Through Racing/Freestyle Gates**: Colorful side pillars with ground pads and checkered top banners (open centers so the drone flies right through, solid posts/bars collide!).
- **Instanced Nature**: ~95 varied pine (`ConeGeometry`) & oak (`DodecahedronGeometry`) trees with per-instance scale/tint variation, ~46 coastal boulders, and 14 drifting fluffy multi-sphere clouds.
- **Interactive Physics Props (free-mode exploration toys)**:
  - **5 Giant Striped Beach Balls**: Roll, bounce, experience gravity/friction/wind, pushed by drone bumps AND rotor downwash airflow.
  - **6 Tethered Balloons**: Buoyant spheres with live-updated `THREE.Line` tether strings anchored to the ground, gently swaying in breeze and dipping/bouncing away from rotor downwash or drone taps.
  - **5 Stacked Foam Crates**: Pushable cargo cubes that tumble and scatter with friction when nudged.
- **Pooled Rotor Downwash Dust Puffs**: `InstancedMesh` ring buffer emitting expanding dust/spray puffs beneath the drone when hovering close to the ground/water.

### 5. Realistic Flight Physics Engine (`lib/drone/physics.ts`)
Keep `physics.ts` **100% pure TypeScript with zero Three.js imports** so it is unit-testable with `node:test`:
- **RC Stick Modes**:
  - **Mode 2 (default, DJI standard)**: Left stick = Throttle (`Y`) / Yaw (`X`); Right stick = Pitch (`Y`) / Roll (`X`).
  - **Mode 1**: Left stick = Pitch (`Y`) / Yaw (`X`); Right stick = Throttle (`Y`) / Roll (`X`).
- **Deadzone & Expo Curve**: Deadzone (`0.05`) + cubic expo smoothing (`0.30`) for precise micro-adjustments near center.
- **3 Flight Assist Profiles**: `Cinematic` (slow, heavily damped), `GPS Hold` (balanced default with altitude hold & crisp braking), `Sport` (fast, looser glide, stronger tilt angles).
- **Physical Behaviors**:
  - Heading-relative horizontal translation, smooth yaw rate, expressive pitch/roll body tilt derived from local velocity.
  - Ground-effect lift cushion near terrain (`< 1.5m`).
  - Optional deterministic **Wind Gusts** affecting drone drift (in Cine/Sport), wind turbine speed, windsock angle, balloons, and balls.
  - **Autopilot states**: `landed`, `taking-off`, `flying`, `landing`, `rth` (Return To Home climbs smoothly, rotates toward home pad, flies back, and auto-lands; pilot stick input cancels RTH immediately).
  - **Static collisions**: Cylinder and AABB colliders with elastic bounce restitution, landable rooftops/containers, soft outer boundary pushback, and ceiling clamp (`85m`).
  - **Interactive prop physics**: Rotor downwash cone force + sphere-drone elastic bump impulses + prop-to-prop elastic separation + terrain/water floor & wall bounce.
  - **Clamped `dt <= 0.05s`** and **free-flight-safe battery readout** (gently drains while flying as an educational indicator, floors at 12% so it never traps the player).
- **Unit Tests (`lib/drone/physics.test.ts`)**: Verify deadzone/expo, Mode 1 vs Mode 2 mapping, gimbal clamping (`[-90°, +25°]` pitch, `[-60°, +60°]` yaw), heading normalization, takeoff/climb, gimbal input while landed, cylinder tower collision blocking, dynamic ball bump impulse, RTH closing distance, and safe settings merge/parsing.

### 6. Dual Camera System
- **Third-Person Chase Camera**: Smooth exponentially damped follow behind the drone, terrain/water clearance clamping, subtle FOV widening with speed, and subtle look-target shift hinting at gimbal aim direction.
- **Attached Gimbal Camera (FPV View)**: Positioned at the drone's `cameraLensAnchor` (`fov: 76°` + speed kick), hides the drone mesh so it never blocks the lens, respects gimbal pitch (`-90°` nadir straight down to `+25°` upward) and gimbal yaw (`-60°` to `+60°`), with a **Horizon-Lock FPV** toggle (stabilizes roll level like a real 3-axis cinema gimbal).
- **Direct drag-to-aim gimbal** on the 3D canvas outside joysticks/buttons.

### 7. Controls, HUD & Customizable Settings (`components/`)
- **Title Screen (`TitleOverlay.tsx`)**: Live orbiting 3D showcase of the hovering quadcopter beside the helipad with the lighthouse visible in the vista. Asymmetric left-third lockup with custom inline SVG quadcopter emblem, **Start Flight** button (`data-start="true"`), **Settings** button, flat bottom shortcut line. Supports `?autostart=1` and `Enter`/`Space` to start.
- **Dual Multi-Touch Virtual Joysticks (`VirtualJoystick.tsx`)**:
  - Uses Pointer Events + `setPointerCapture` so two thumbs operate simultaneously on mobile without canceling each other.
  - Optional self-centering spring on throttle (`throttleSpringCenter` setting: on for DJI-style altitude hold, off for manual hold).
  - Crosshair guides, center detent ring, axis labels (`ALT+`/`ALT-`/`YAW L`/`YAW R` / `FWD`/`BACK`/`LEFT`/`RIGHT`), haptic pulses on tap/center/limit.
- **Flight Action Buttons**: `Takeoff` / `Land`, `RTH` (Return to Home), `Brake` (hold to hover-brake).
- **Gimbal Controls**: Dedicated camera pitch slider (`-90°` to `+25°`), step up/down buttons, pan left/right buttons, and `Center` button (`O`).
- **Live Radar Minimap (`Minimap.tsx`)**: SVG top-down view projecting real `WORLD_LANDMARKS`, coastal water, live positions of dynamic physics props, home return line, drone arrow, and **live camera gimbal FOV cone**.
- **Attitude Indicator (`AttitudeIndicator.tsx`)**: Artificial horizon showing drone pitch/roll + side marker dot for gimbal tilt angle.
- **Compass Tape (`CompassTape.tsx`)**: Scrolling heading bar with cardinal labels and integer degree readout.
- **Center Crosshair**: Clean alignment reticle (gains corner framing brackets in `Drone Cam` FPV view).
- **Telemetry Bar**: `ALT`, `SPD`, `DIST`, `VS`, `MODE`, plus visual battery % and flight timer (`tabular-nums`).
- **Desktop Keyboard Shortcuts**:
  - `W/S`: Throttle Up/Down
  - `A/D`: Yaw Left/Right
  - `Arrow Up/Down`: Pitch Forward/Back
  - `Arrow Left/Right`: Roll Left/Right
  - `I/K`: Gimbal Pitch Up/Down
  - `J/L`: Gimbal Yaw Left/Right
  - `O`: Recenter Gimbal
  - `C` or `V`: Toggle 3rd-Person / Attached Drone Camera
  - `T`: Auto Takeoff / Land
  - `H`: Return to Home (RTH)
  - `Space`: Hold Brake / Hover Lock
  - `Shift`: Speed Boost
  - `R`: Reset Drone & Props to Helipad
  - `M`: Toggle Minimap
  - `Esc` or `P`: Toggle Settings Drawer
- **Settings Drawer (`SettingsDrawer.tsx`)**:
  - Persists to `localStorage` (`aerotrainer_settings_v1`).
  - Individual toggle switches for **every** HUD element: `Minimap`, `Telemetry`, `Compass Tape`, `Attitude Gauge`, `Center Crosshair`, `Touch Joysticks`, `Stick Axis Labels`, `Gimbal Controls`, `Flight Action Buttons`, `View Toggle Button`, `Battery Readout`, `Keyboard Shortcuts Bar`.
  - Flight options: `Stick Mode` (`Mode 2`/`Mode 1`), `Flight Profile` (`Cine`/`GPS Hold`/`Sport`), `Haptic Feedback`, `Throttle Self-Center`, `Wind Gusts`, `Invert Gimbal Pitch`, `Horizon-Lock FPV Camera`, and `Reset Defaults`.

### 8. Recommended File Structure
```text
app/
  globals.css
  layout.tsx
  page.tsx
components/
  AttitudeIndicator.tsx
  CompassTape.tsx
  DroneSimulatorApp.tsx
  FlightHud.tsx
  Minimap.tsx
  SettingsDrawer.tsx
  TitleOverlay.tsx
  VirtualJoystick.tsx
hooks/
  use-drone-settings.ts
lib/
  haptics.ts
  drone/
    drone-model.ts
    engine.ts
    physics.ts
    physics.test.ts
    settings.ts
    textures.ts
    types.ts
    world-builder.ts
    world-layout.ts
.github/
  workflows/
    deploy.yml
next.config.ts
```

### 9. Verification Before Finishing
1. Run `npx --yes tsx --test lib/drone/physics.test.ts` — all unit tests must pass.
2. Verify both default build (`npm run build`) and static GitHub Pages export build (`GITHUB_PAGES=true npm run build`) succeed cleanly with zero TypeScript/ESLint errors.
3. Verify the running app in a headless browser on desktop (`1440x900`) and mobile (`390x844`): title screen framing, flying via keyboard, toggling 3rd-person ↔ attached drone camera, adjusting gimbal pitch, and toggling HUD elements in Settings with persistence across reloads.
