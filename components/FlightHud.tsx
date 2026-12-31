'use client';

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  BatteryMedium,
  Camera,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Eye,
  Home,
  Octagon,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import {AttitudeIndicator} from './AttitudeIndicator';
import {CompassTape} from './CompassTape';
import {Minimap} from './Minimap';
import {VirtualJoystick} from './VirtualJoystick';
import type {
  CameraViewMode,
  DroneSettings,
  StickInput,
  TelemetrySnapshot,
} from '@/lib/drone/types';
import {triggerHaptic} from '@/lib/haptics';

interface FlightHudProps {
  telemetry: TelemetrySnapshot;
  settings: DroneSettings;
  cameraMode: CameraViewMode;
  brakeActive: boolean;
  onLeftStickChange: (stick: StickInput) => void;
  onRightStickChange: (stick: StickInput) => void;
  onGimbalPitchChange: (deg: number) => void;
  onGimbalPanNudge: (deltaYawDeg: number) => void;
  onGimbalRecenter: () => void;
  onToggleTakeoffLand: () => void;
  onToggleRth: () => void;
  onBrakeDown: () => void;
  onBrakeUp: () => void;
  onToggleCameraMode: () => void;
  onResetDrone: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

function formatFlightTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getStatusLabel(status: TelemetrySnapshot['status']): string {
  switch (status) {
    case 'landed':
      return 'Landed';
    case 'taking-off':
      return 'Taking Off';
    case 'landing':
      return 'Landing';
    case 'rth':
      return 'Returning';
    default:
      return 'Flying';
  }
}

export function FlightHud({
  telemetry,
  settings,
  cameraMode,
  brakeActive,
  onLeftStickChange,
  onRightStickChange,
  onGimbalPitchChange,
  onGimbalPanNudge,
  onGimbalRecenter,
  onToggleTakeoffLand,
  onToggleRth,
  onBrakeDown,
  onBrakeUp,
  onToggleCameraMode,
  onResetDrone,
  onOpenSettings,
  onReturnTitle,
}: FlightHudProps) {
  const {hud} = settings;
  const isAirborne = telemetry.status !== 'landed' && telemetry.status !== 'landing';

  const leftHints =
    settings.stickMode === 'mode2'
      ? {top: 'ALT+', bottom: 'ALT-', left: 'YAW L', right: 'YAW R'}
      : {top: 'FWD', bottom: 'BACK', left: 'YAW L', right: 'YAW R'};
  const rightHints =
    settings.stickMode === 'mode2'
      ? {top: 'FWD', bottom: 'BACK', left: 'LEFT', right: 'RIGHT'}
      : {top: 'ALT+', bottom: 'ALT-', left: 'LEFT', right: 'RIGHT'};

  const throttleSpring = settings.stickMode === 'mode2' ? settings.throttleSpringCenter : true;
  const rightSpring = settings.stickMode === 'mode1' ? settings.throttleSpringCenter : true;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between safe-top safe-bottom safe-left safe-right">
      {/* Center Crosshair / Camera Framing Reticle */}
      {hud.crosshair && (
        <div
          aria-hidden="true"
          data-testid="crosshair"
          className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        >
          <svg
            viewBox="0 0 64 64"
            className={cameraMode === 'fpv' ? 'w-14 h-14 opacity-75' : 'w-9 h-9 opacity-40'}
          >
            <g stroke="#ffffff" strokeWidth="1.5" fill="none">
              <line x1="16" y1="32" x2="26" y2="32" />
              <line x1="38" y1="32" x2="48" y2="32" />
              <line x1="32" y1="16" x2="32" y2="26" />
              <line x1="32" y1="38" x2="32" y2="48" />
              {cameraMode === 'fpv' && (
                <>
                  <path d="M 8 20 V 8 H 20" strokeOpacity="0.55" />
                  <path d="M 56 20 V 8 H 44" strokeOpacity="0.55" />
                  <path d="M 8 44 V 56 H 20" strokeOpacity="0.55" />
                  <path d="M 56 44 V 56 H 44" strokeOpacity="0.55" />
                </>
              )}
              <circle cx="32" cy="32" r="2.2" fill="#f59e0b" stroke="none" />
            </g>
          </svg>
        </div>
      )}

      {/* TOP BAR */}
      <div className="flex items-start justify-between gap-2 px-3 pt-1">
        {/* Top-Left: Status / Telemetry */}
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              triggerHaptic('tap', settings.hapticsEnabled);
              onReturnTitle();
            }}
            aria-label="Back to title screen"
            className="pointer-events-auto min-w-[40px] min-h-[40px] px-2.5 rounded-lg bg-[#0b121e]/82 border border-white/15 text-slate-100 hover:bg-[#162338] flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <span className="font-display text-xs font-bold tracking-tight">AT</span>
          </button>

          {hud.telemetry && (
            <div
              data-testid="telemetry-bar"
              className="pointer-events-none flex items-center gap-2 sm:gap-4 px-2 sm:px-3 py-1.5 rounded-lg bg-[#0b121e]/82 border border-white/15 text-white shrink-0"
            >
              <TelemetryStat label="ALT" value={`${telemetry.altitudeM.toFixed(1)}`} unit="m" />
              <TelemetryStat label="SPD" value={`${telemetry.speedMs.toFixed(1)}`} unit="" />
              <TelemetryStat
                label="DIST"
                value={`${Math.round(telemetry.distanceHomeM)}`}
                unit="m"
                className="hidden sm:flex"
              />
              <TelemetryStat
                label="VS"
                value={`${telemetry.verticalSpeedMs >= 0 ? '+' : ''}${telemetry.verticalSpeedMs.toFixed(1)}`}
                unit=""
                className="hidden md:flex"
              />
              <div className="hidden md:flex flex-col leading-tight border-l border-white/12 pl-3">
                <span className="text-[9px] font-medium tracking-wider text-slate-400">MODE</span>
                <span className="text-xs font-semibold text-amber-300 whitespace-nowrap">
                  {getStatusLabel(telemetry.status)}
                </span>
              </div>
            </div>
          )}
        </div>

        {/* Top-Center: Compass Tape (desktop & wider mobile) */}
        {hud.compass && (
          <div className="hidden sm:flex flex-col items-center shrink-0">
            <CompassTape headingDeg={telemetry.headingDeg} />
          </div>
        )}

        {/* Top-Right: Battery + Utility Action Buttons */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {hud.batteryIndicator && (
            <div
              data-testid="battery-indicator"
              aria-label={`Battery ${Math.round(telemetry.batteryPct)} percent, flight time ${formatFlightTime(telemetry.flightTimeSec)}`}
              className="hidden sm:flex items-center gap-2 px-2.5 h-[40px] rounded-lg bg-[#0b121e]/82 border border-white/15"
            >
              <BatteryMedium
                className={`w-4 h-4 ${
                  telemetry.batteryPct < 25 ? 'text-red-400' : 'text-emerald-400'
                }`}
              />
              <span className="font-mono text-xs font-semibold tabular-nums text-white">
                {Math.round(telemetry.batteryPct)}%
              </span>
              <span className="text-slate-500 text-xs">·</span>
              <span className="font-mono text-[11px] tabular-nums text-slate-300">
                {formatFlightTime(telemetry.flightTimeSec)}
              </span>
            </div>
          )}

          {hud.cameraSwitcher && (
            <button
              type="button"
              data-testid="camera-toggle"
              onClick={(e) => {
                e.currentTarget.blur();
                triggerHaptic('switchCamera', settings.hapticsEnabled);
                onToggleCameraMode();
              }}
              aria-label={
                cameraMode === 'third-person'
                  ? 'Switch to attached drone camera view'
                  : 'Switch to third-person view'
              }
              className={`pointer-events-auto min-h-[40px] px-3 rounded-lg border flex items-center gap-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                cameraMode === 'fpv'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#0b121e]/82 text-white border-white/15 hover:bg-[#162338]'
              }`}
            >
              {cameraMode === 'fpv' ? (
                <>
                  <Camera className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">Drone Cam</span>
                  <span className="sm:hidden">FPV</span>
                </>
              ) : (
                <>
                  <Eye className="w-4 h-4 shrink-0" />
                  <span className="hidden sm:inline">3rd Person</span>
                  <span className="sm:hidden">3P</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              triggerHaptic('reset', settings.hapticsEnabled);
              onResetDrone();
            }}
            aria-label="Reset drone to helipad"
            title="Reset Drone (R)"
            className="pointer-events-auto min-w-[40px] min-h-[40px] rounded-lg bg-[#0b121e]/82 border border-white/15 text-slate-100 hover:bg-[#162338] flex items-center justify-center transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="settings-button"
            onClick={(e) => {
              e.currentTarget.blur();
              triggerHaptic('tap', settings.hapticsEnabled);
              onOpenSettings();
            }}
            aria-label="Open settings"
            title="Settings (Esc)"
            className="pointer-events-auto min-w-[40px] min-h-[40px] rounded-lg bg-[#0b121e]/82 border border-white/15 text-slate-100 hover:bg-[#162338] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* MOBILE SECOND ROW: Compass & Wind micro readout (only on <sm screens) */}
      <div className="sm:hidden flex items-center justify-center px-3 pt-1">
        {hud.compass && <CompassTape headingDeg={telemetry.headingDeg} />}
      </div>

      {/* SPACER keeps center 3D viewport unobstructed */}
      <div className="flex-1 min-h-0" />

      {/* BOTTOM CONTROL ZONE */}
      <div className="px-2.5 sm:px-3 pb-2 space-y-2">
        {/* Aux Row: Minimap + Attitude Indicator above Joysticks (left) & Gimbal Control Wheel (right) */}
        <div className="flex items-end justify-between gap-1.5 sm:gap-2">
          <div className="flex items-end gap-1.5 sm:gap-2 min-w-0">
            {hud.map && <Minimap telemetry={telemetry} onClickHome={onGimbalRecenter} />}
            {hud.attitude && (
              <div className="hidden sm:block">
                <AttitudeIndicator telemetry={telemetry} />
              </div>
            )}
          </div>

          {hud.gimbalControls && (
            <div
              data-testid="gimbal-controls"
              className="pointer-events-auto shrink-0 flex flex-col items-end gap-1 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-xl bg-[#0b121e]/82 border border-white/15"
            >
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-300">
                <span className="text-slate-400">GIMBAL</span>
                <span className="text-amber-300 tabular-nums font-semibold">
                  {Math.round(telemetry.gimbalPitchDeg)}°
                </span>
                <span className="text-slate-500">/</span>
                <span className="text-sky-300 tabular-nums font-semibold">
                  {Math.round(telemetry.gimbalYawDeg)}°
                </span>
              </div>

              {/* Camera Pitch Slider */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('detent', settings.hapticsEnabled);
                    onGimbalPitchChange(telemetry.gimbalPitchDeg - 10);
                  }}
                  aria-label="Tilt camera down"
                  className="w-7 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <input
                  type="range"
                  min={-90}
                  max={25}
                  step={1}
                  value={Math.round(telemetry.gimbalPitchDeg)}
                  aria-label="Camera gimbal pitch angle"
                  onChange={(e) => onGimbalPitchChange(Number(e.target.value))}
                  className="gimbal-slider w-[76px] sm:w-28 h-6"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('detent', settings.hapticsEnabled);
                    onGimbalPitchChange(telemetry.gimbalPitchDeg + 10);
                  }}
                  aria-label="Tilt camera up"
                  className="w-7 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Camera Yaw Pan + Recenter */}
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('detent', settings.hapticsEnabled);
                    onGimbalPanNudge(-15);
                  }}
                  aria-label="Pan camera left"
                  className="w-8 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('tap', settings.hapticsEnabled);
                    onGimbalRecenter();
                  }}
                  aria-label="Recenter camera gimbal"
                  className="px-2.5 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center gap-1 text-[10px] font-semibold text-white cursor-pointer whitespace-nowrap"
                >
                  <Crosshair className="w-3 h-3 text-amber-400" />
                  Center
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('detent', settings.hapticsEnabled);
                    onGimbalPanNudge(15);
                  }}
                  aria-label="Pan camera right"
                  className="w-8 h-7 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Mobile-only centered Flight Action Strip sitting cleanly above dual circular sticks */}
        {hud.flightButtons && (
          <div className="flex sm:hidden justify-center">
            <div className="pointer-events-auto flex items-center gap-1.5 p-1 rounded-xl bg-[#0b121e]/82 border border-white/15">
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  triggerHaptic(isAirborne ? 'land' : 'takeoff', settings.hapticsEnabled);
                  onToggleTakeoffLand();
                }}
                aria-label={isAirborne ? 'Auto land drone' : 'Auto takeoff drone'}
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  isAirborne
                    ? 'bg-slate-700 hover:bg-slate-600 text-white'
                    : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                }`}
              >
                {isAirborne ? (
                  <>
                    <ArrowDownToLine className="w-4 h-4" />
                    <span>Land</span>
                  </>
                ) : (
                  <>
                    <ArrowUpFromLine className="w-4 h-4" />
                    <span>Takeoff</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.currentTarget.blur();
                  triggerHaptic('toggle', settings.hapticsEnabled);
                  onToggleRth();
                }}
                disabled={telemetry.status === 'landed'}
                aria-label="Return drone to home helipad"
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                  telemetry.status === 'rth'
                    ? 'bg-amber-500 text-slate-950 cursor-pointer'
                    : telemetry.status === 'landed'
                      ? 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                      : 'bg-white/10 hover:bg-white/20 text-white cursor-pointer'
                }`}
              >
                <Home className="w-4 h-4" />
                <span>RTH</span>
              </button>
              <button
                type="button"
                onPointerDown={() => {
                  triggerHaptic('tap', settings.hapticsEnabled);
                  onBrakeDown();
                }}
                onPointerUp={onBrakeUp}
                onPointerCancel={onBrakeUp}
                onPointerLeave={onBrakeUp}
                aria-label="Hold to brake and hover"
                className={`min-h-[42px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                  brakeActive ? 'bg-red-500 text-white' : 'bg-white/10 hover:bg-white/20 text-white'
                }`}
              >
                <Octagon className="w-4 h-4" />
                <span>Brake</span>
              </button>
            </div>
          </div>
        )}

        {/* Main Thumb-Zone Row: Left Stick | Desktop Flight Action Buttons | Right Stick */}
        <div className="flex items-end justify-between gap-2 sm:gap-4">
          {hud.joysticks ? (
            <VirtualJoystick
              id="joystick-left"
              label={
                settings.stickMode === 'mode2'
                  ? 'Left stick: Throttle and Yaw'
                  : 'Left stick: Pitch and Yaw'
              }
              axisHints={leftHints}
              showLabels={hud.stickLabels}
              springY={throttleSpring}
              hapticsEnabled={settings.hapticsEnabled}
              onChange={onLeftStickChange}
            />
          ) : (
            <div className="w-1" />
          )}

          {/* Desktop Center Flight Action Strip */}
          {hud.flightButtons && (
            <div
              data-testid="flight-buttons"
              className="pointer-events-auto hidden sm:flex flex-col items-center gap-1.5 mb-1"
            >
              <div className="flex items-center gap-2 p-1.5 rounded-xl bg-[#0b121e]/82 border border-white/15">
                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic(isAirborne ? 'land' : 'takeoff', settings.hapticsEnabled);
                    onToggleTakeoffLand();
                  }}
                  aria-label={isAirborne ? 'Auto land drone' : 'Auto takeoff drone'}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    isAirborne
                      ? 'bg-slate-700 hover:bg-slate-600 text-white'
                      : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                  }`}
                >
                  {isAirborne ? (
                    <>
                      <ArrowDownToLine className="w-4 h-4" />
                      <span>Land</span>
                    </>
                  ) : (
                    <>
                      <ArrowUpFromLine className="w-4 h-4" />
                      <span>Takeoff</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    triggerHaptic('toggle', settings.hapticsEnabled);
                    onToggleRth();
                  }}
                  disabled={telemetry.status === 'landed'}
                  aria-label="Return drone to home helipad"
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                    telemetry.status === 'rth'
                      ? 'bg-amber-500 text-slate-950 cursor-pointer'
                      : telemetry.status === 'landed'
                        ? 'bg-slate-800/70 text-slate-500 cursor-not-allowed'
                        : 'bg-white/10 hover:bg-white/20 text-white cursor-pointer'
                  }`}
                >
                  <Home className="w-4 h-4" />
                  <span>RTH</span>
                </button>

                <button
                  type="button"
                  onPointerDown={() => {
                    triggerHaptic('tap', settings.hapticsEnabled);
                    onBrakeDown();
                  }}
                  onPointerUp={onBrakeUp}
                  onPointerCancel={onBrakeUp}
                  onPointerLeave={onBrakeUp}
                  aria-label="Hold to brake and hover"
                  className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    brakeActive
                      ? 'bg-red-500 text-white'
                      : 'bg-white/10 hover:bg-white/20 text-white'
                  }`}
                >
                  <Octagon className="w-4 h-4" />
                  <span>Brake</span>
                </button>
              </div>

              {hud.controlHints && (
                <div
                  data-testid="control-hints"
                  className="hidden md:block text-[10px] font-mono text-white/80 tracking-wide px-2 py-0.5 rounded bg-[#0b121e]/60"
                >
                  WASD Thr/Yaw · Arrows Pitch/Roll · I/J/K/L Gimbal · O Center · C View · T
                  Takeoff · Space Brake
                </div>
              )}
            </div>
          )}

          {hud.joysticks ? (
            <VirtualJoystick
              id="joystick-right"
              label={
                settings.stickMode === 'mode2'
                  ? 'Right stick: Pitch and Roll'
                  : 'Right stick: Throttle and Roll'
              }
              axisHints={rightHints}
              showLabels={hud.stickLabels}
              springY={rightSpring}
              hapticsEnabled={settings.hapticsEnabled}
              onChange={onRightStickChange}
            />
          ) : (
            <div className="w-1" />
          )}
        </div>
      </div>
    </div>
  );
}

function TelemetryStat({
  label,
  value,
  unit,
  className = '',
}: {
  label: string;
  value: string;
  unit: string;
  className?: string;
}) {
  return (
    <div className={`flex flex-col leading-tight ${className}`}>
      <span className="text-[9px] font-medium tracking-wider text-slate-400">{label}</span>
      <span className="font-mono text-xs sm:text-sm font-semibold tabular-nums whitespace-nowrap">
        {value}
        {unit && <span className="text-[10px] font-normal text-slate-400 ml-0.5">{unit}</span>}
      </span>
    </div>
  );
}
