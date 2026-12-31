import type {DroneSettings, HudVisibility} from './types';

export const SETTINGS_STORAGE_KEY = 'aerotrainer_settings_v1';

export const DEFAULT_HUD_VISIBILITY: HudVisibility = {
  map: true,
  telemetry: true,
  compass: true,
  attitude: true,
  crosshair: true,
  joysticks: true,
  gimbalControls: true,
  flightButtons: true,
  cameraSwitcher: true,
  controlHints: true,
  batteryIndicator: true,
  stickLabels: true,
};

export const DEFAULT_DRONE_SETTINGS: DroneSettings = {
  hud: {...DEFAULT_HUD_VISIBILITY},
  hapticsEnabled: true,
  stickMode: 'mode2',
  flightAssist: 'gps',
  throttleSpringCenter: true,
  windEnabled: false,
  invertGimbalPitch: false,
  horizonLockFpv: true,
  defaultCamera: 'third-person',
};

export function mergeSettings(raw: unknown): DroneSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_DRONE_SETTINGS,
      hud: {...DEFAULT_HUD_VISIBILITY},
    };
  }
  const obj = raw as Record<string, unknown>;
  const rawHud = (obj.hud && typeof obj.hud === 'object' ? obj.hud : {}) as Record<
    string,
    unknown
  >;

  const hud: HudVisibility = {
    map: typeof rawHud.map === 'boolean' ? rawHud.map : DEFAULT_HUD_VISIBILITY.map,
    telemetry:
      typeof rawHud.telemetry === 'boolean' ? rawHud.telemetry : DEFAULT_HUD_VISIBILITY.telemetry,
    compass: typeof rawHud.compass === 'boolean' ? rawHud.compass : DEFAULT_HUD_VISIBILITY.compass,
    attitude:
      typeof rawHud.attitude === 'boolean' ? rawHud.attitude : DEFAULT_HUD_VISIBILITY.attitude,
    crosshair:
      typeof rawHud.crosshair === 'boolean' ? rawHud.crosshair : DEFAULT_HUD_VISIBILITY.crosshair,
    joysticks:
      typeof rawHud.joysticks === 'boolean' ? rawHud.joysticks : DEFAULT_HUD_VISIBILITY.joysticks,
    gimbalControls:
      typeof rawHud.gimbalControls === 'boolean'
        ? rawHud.gimbalControls
        : DEFAULT_HUD_VISIBILITY.gimbalControls,
    flightButtons:
      typeof rawHud.flightButtons === 'boolean'
        ? rawHud.flightButtons
        : DEFAULT_HUD_VISIBILITY.flightButtons,
    cameraSwitcher:
      typeof rawHud.cameraSwitcher === 'boolean'
        ? rawHud.cameraSwitcher
        : DEFAULT_HUD_VISIBILITY.cameraSwitcher,
    controlHints:
      typeof rawHud.controlHints === 'boolean'
        ? rawHud.controlHints
        : DEFAULT_HUD_VISIBILITY.controlHints,
    batteryIndicator:
      typeof rawHud.batteryIndicator === 'boolean'
        ? rawHud.batteryIndicator
        : DEFAULT_HUD_VISIBILITY.batteryIndicator,
    stickLabels:
      typeof rawHud.stickLabels === 'boolean'
        ? rawHud.stickLabels
        : DEFAULT_HUD_VISIBILITY.stickLabels,
  };

  return {
    hud,
    hapticsEnabled:
      typeof obj.hapticsEnabled === 'boolean'
        ? obj.hapticsEnabled
        : DEFAULT_DRONE_SETTINGS.hapticsEnabled,
    stickMode: obj.stickMode === 'mode1' || obj.stickMode === 'mode2' ? obj.stickMode : 'mode2',
    flightAssist:
      obj.flightAssist === 'gps' ||
      obj.flightAssist === 'cinematic' ||
      obj.flightAssist === 'sport'
        ? obj.flightAssist
        : 'gps',
    throttleSpringCenter:
      typeof obj.throttleSpringCenter === 'boolean'
        ? obj.throttleSpringCenter
        : DEFAULT_DRONE_SETTINGS.throttleSpringCenter,
    windEnabled:
      typeof obj.windEnabled === 'boolean' ? obj.windEnabled : DEFAULT_DRONE_SETTINGS.windEnabled,
    invertGimbalPitch:
      typeof obj.invertGimbalPitch === 'boolean'
        ? obj.invertGimbalPitch
        : DEFAULT_DRONE_SETTINGS.invertGimbalPitch,
    horizonLockFpv:
      typeof obj.horizonLockFpv === 'boolean'
        ? obj.horizonLockFpv
        : DEFAULT_DRONE_SETTINGS.horizonLockFpv,
    defaultCamera:
      obj.defaultCamera === 'fpv' || obj.defaultCamera === 'third-person'
        ? obj.defaultCamera
        : 'third-person',
  };
}

export function loadStoredSettings(): DroneSettings {
  if (typeof window === 'undefined') {
    return mergeSettings(null);
  }
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return mergeSettings(null);
    return mergeSettings(JSON.parse(raw));
  } catch {
    return mergeSettings(null);
  }
}

export function saveStoredSettings(settings: DroneSettings): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors in restricted browsing modes
  }
}

export interface HudToggleMeta {
  key: keyof HudVisibility;
  label: string;
  description: string;
}

export const HUD_TOGGLE_ITEMS: HudToggleMeta[] = [
  {key: 'map', label: 'Minimap', description: 'Live top-down radar with landmarks & camera cone'},
  {key: 'telemetry', label: 'Telemetry', description: 'Altitude, speed, vertical rate & home distance'},
  {key: 'compass', label: 'Compass Tape', description: 'Scrolling heading bar at top center'},
  {key: 'attitude', label: 'Attitude Gauge', description: 'Artificial horizon showing pitch, roll & tilt'},
  {key: 'crosshair', label: 'Center Crosshair', description: 'Framing reticle for camera alignment'},
  {key: 'joysticks', label: 'Touch Joysticks', description: 'On-screen dual RC sticks for mobile & pointer'},
  {key: 'stickLabels', label: 'Stick Axis Labels', description: 'THR / YAW / PITCH / ROLL hints on sticks'},
  {key: 'gimbalControls', label: 'Gimbal Controls', description: 'Camera pitch wheel, yaw pan & recenter'},
  {key: 'flightButtons', label: 'Flight Action Buttons', description: 'Takeoff/Land, Return Home & Brake'},
  {key: 'cameraSwitcher', label: 'View Toggle Button', description: 'Switch between 3rd-person & attached camera'},
  {key: 'batteryIndicator', label: 'Battery Readout', description: 'Visual pack indicator (free-flight safe)'},
  {key: 'controlHints', label: 'Keyboard Shortcuts Bar', description: 'Subtle desktop shortcut legend'},
];
