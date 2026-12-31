'use client';

import {useCallback, useEffect, useRef, useState} from 'react';
import {FlightHud} from './FlightHud';
import {SettingsDrawer} from './SettingsDrawer';
import {TitleOverlay} from './TitleOverlay';
import {useDroneSettings} from '@/hooks/use-drone-settings';
import {DroneSimulatorEngine} from '@/lib/drone/engine';
import {DEFAULT_DRONE_SETTINGS} from '@/lib/drone/settings';
import type {CameraViewMode, StickInput, TelemetrySnapshot} from '@/lib/drone/types';
import {triggerHaptic, triggerImpactHaptic} from '@/lib/haptics';

const INITIAL_TELEMETRY: TelemetrySnapshot = {
  altitudeM: 0,
  speedMs: 0,
  verticalSpeedMs: 0,
  distanceHomeM: 0,
  headingDeg: 39,
  pitchDeg: 0,
  rollDeg: 0,
  gimbalPitchDeg: -10,
  gimbalYawDeg: 0,
  status: 'landed',
  batteryPct: 100,
  flightTimeSec: 0,
  windSpeedMs: 0,
  windDirDeg: 0,
  throttlePct: 14,
  x: 0,
  y: 0.14,
  z: 0,
  yawRad: -0.68,
  props: [],
};

export function DroneSimulatorApp() {
  const mountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<DroneSimulatorEngine | null>(null);
  const {settings, updateSettings, toggleHudItem, resetDefaults} = useDroneSettings();
  const settingsRef = useRef(DEFAULT_DRONE_SETTINGS);
  const [phase, setPhase] = useState<'title' | 'playing'>('title');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cameraMode, setCameraMode] = useState<CameraViewMode>('third-person');
  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(INITIAL_TELEMETRY);
  const [brakeActive, setBrakeActive] = useState(false);

  // Separate keyboard & touch stick states so they blend cleanly without overwriting each other
  const touchLeftRef = useRef<StickInput>({x: 0, y: 0});
  const touchRightRef = useRef<StickInput>({x: 0, y: 0});
  const keysRef = useRef<Set<string>>(new Set());
  const brakeBtnRef = useRef(false);

  const syncCombinedInputs = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const keys = keysRef.current;

    const kLeftX = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const kLeftY = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const kRightX = (keys.has('ArrowRight') ? 1 : 0) - (keys.has('ArrowLeft') ? 1 : 0);
    const kRightY = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);

    const gimbalPitchRate = (keys.has('KeyI') ? 1 : 0) - (keys.has('KeyK') ? 1 : 0);
    const gimbalYawRate = (keys.has('KeyL') ? 1 : 0) - (keys.has('KeyJ') ? 1 : 0);
    const boost = keys.has('ShiftLeft') || keys.has('ShiftRight');
    const brake = keys.has('Space') || brakeBtnRef.current;

    const clamp = (v: number) => Math.max(-1, Math.min(1, v));

    engine.updateControl({
      leftStick: {
        x: clamp(touchLeftRef.current.x + kLeftX),
        y: clamp(touchLeftRef.current.y + kLeftY),
      },
      rightStick: {
        x: clamp(touchRightRef.current.x + kRightX),
        y: clamp(touchRightRef.current.y + kRightY),
      },
      gimbalPitchRate,
      gimbalYawRate,
      boost,
      brake,
    });
  }, []);

  // Mount Three.js engine exactly once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new DroneSimulatorEngine(el, settingsRef.current, {
      onTelemetry: (snap) => {
        setTelemetry(snap);
      },
      onImpact: (strength) => {
        triggerImpactHaptic(strength, settingsRef.current.hapticsEnabled);
      },
    });
    engineRef.current = engine;

    // Support ?autostart=1 for instant play / automated testing
    const params = new URLSearchParams(window.location.search);
    let autostartRaf = 0;
    if (params.get('autostart') === '1') {
      engine.setPhase('playing');
      document.body.dataset.state = 'playing';
      autostartRaf = window.requestAnimationFrame(() => {
        setPhase('playing');
      });
    } else {
      document.body.dataset.state = 'title';
    }

    return () => {
      window.cancelAnimationFrame(autostartRaf);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Push settings updates into engine without recreating WebGL canvas
  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.updateSettings(settings);
  }, [settings]);

  // Keep body data-state synchronized with game shell state
  useEffect(() => {
    document.body.dataset.state = settingsOpen && phase === 'playing' ? 'paused' : phase;
  }, [phase, settingsOpen]);

  const handleStart = useCallback(() => {
    triggerHaptic('takeoff', settings.hapticsEnabled);
    keysRef.current.clear();
    brakeBtnRef.current = false;
    setBrakeActive(false);
    setPhase('playing');
    document.body.dataset.state = 'playing';
    engineRef.current?.setPhase('playing');
    syncCombinedInputs();
  }, [settings.hapticsEnabled, syncCombinedInputs]);

  const handleReturnTitle = useCallback(() => {
    keysRef.current.clear();
    brakeBtnRef.current = false;
    setBrakeActive(false);
    setPhase('title');
    document.body.dataset.state = 'title';
    engineRef.current?.setPhase('title');
    engineRef.current?.setCameraMode('third-person');
    setCameraMode('third-person');
  }, []);

  const handleToggleCameraMode = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraViewMode = prev === 'third-person' ? 'fpv' : 'third-person';
      engineRef.current?.setCameraMode(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts & focus-loss hygiene
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }

      if (phase === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          handleStart();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        e.preventDefault();
        setSettingsOpen((open) => !open);
        return;
      }

      // Single-press utility bindings (ignore key repeat)
      if (!e.repeat) {
        if (e.code === 'KeyC' || e.code === 'KeyV') {
          triggerHaptic('switchCamera', settingsRef.current.hapticsEnabled);
          handleToggleCameraMode();
          return;
        }
        if (e.code === 'KeyT') {
          const result = engineRef.current?.toggleTakeoffLand();
          if (result) triggerHaptic(result === 'taking-off' ? 'takeoff' : 'land', settingsRef.current.hapticsEnabled);
          return;
        }
        if (e.code === 'KeyH') {
          triggerHaptic('toggle', settingsRef.current.hapticsEnabled);
          engineRef.current?.triggerRth();
          return;
        }
        if (e.code === 'KeyO') {
          triggerHaptic('detent', settingsRef.current.hapticsEnabled);
          engineRef.current?.recenterGimbal();
          return;
        }
        if (e.code === 'KeyR') {
          triggerHaptic('reset', settingsRef.current.hapticsEnabled);
          engineRef.current?.resetDroneAndWorld();
          return;
        }
        if (e.code === 'KeyM') {
          triggerHaptic('toggle', settingsRef.current.hapticsEnabled);
          toggleHudItem('map');
          return;
        }
      }

      // Prevent browser scrolling on arrow keys / spacebar
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      keysRef.current.add(e.code);
      if (e.code === 'Space') setBrakeActive(true);
      syncCombinedInputs();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.code);
      if (e.code === 'Space') setBrakeActive(brakeBtnRef.current);
      syncCombinedInputs();
    };

    const clearAllKeys = () => {
      keysRef.current.clear();
      brakeBtnRef.current = false;
      setBrakeActive(false);
      touchLeftRef.current = {x: 0, y: 0};
      touchRightRef.current = {x: 0, y: 0};
      syncCombinedInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearAllKeys);
    document.addEventListener('visibilitychange', clearAllKeys);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearAllKeys);
      document.removeEventListener('visibilitychange', clearAllKeys);
    };
  }, [handleStart, handleToggleCameraMode, phase, settingsRef, syncCombinedInputs, toggleHudItem]);

  // Direct canvas drag-to-aim gimbal when in playing mode (ideal on mobile & trackpad!)
  const dragAimRef = useRef<{id: number; x: number; y: number} | null>(null);
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (phase !== 'playing' || settingsOpen) return;
    dragAimRef.current = {id: e.pointerId, x: e.clientX, y: e.clientY};
  };
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragAimRef.current || dragAimRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragAimRef.current.x;
    const dy = e.clientY - dragAimRef.current.y;
    dragAimRef.current.x = e.clientX;
    dragAimRef.current.y = e.clientY;
    engineRef.current?.nudgeGimbal(-dy * 0.25, dx * 0.28);
  };
  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragAimRef.current?.id === e.pointerId) {
      dragAimRef.current = null;
    }
  };

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0e1726]">
      {/* Isolated WebGL mount container outside sibling HUD overlays */}
      <div
        ref={mountRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerCancel={handleCanvasPointerUp}
        style={{touchAction: 'none'}}
        className="fixed inset-0 z-0"
      />

      {phase === 'title' ? (
        <TitleOverlay
          onStart={handleStart}
          onOpenSettings={() => setSettingsOpen(true)}
        />
      ) : (
        <FlightHud
          telemetry={telemetry}
          settings={settings}
          cameraMode={cameraMode}
          brakeActive={brakeActive}
          onLeftStickChange={(val) => {
            touchLeftRef.current = val;
            syncCombinedInputs();
          }}
          onRightStickChange={(val) => {
            touchRightRef.current = val;
            syncCombinedInputs();
          }}
          onGimbalPitchChange={(deg) => engineRef.current?.setGimbalPitchDeg(deg)}
          onGimbalPanNudge={(delta) => engineRef.current?.nudgeGimbal(0, delta)}
          onGimbalRecenter={() => engineRef.current?.recenterGimbal()}
          onToggleTakeoffLand={() => engineRef.current?.toggleTakeoffLand()}
          onToggleRth={() => engineRef.current?.triggerRth()}
          onBrakeDown={() => {
            brakeBtnRef.current = true;
            setBrakeActive(true);
            syncCombinedInputs();
          }}
          onBrakeUp={() => {
            brakeBtnRef.current = false;
            setBrakeActive(keysRef.current.has('Space'));
            syncCombinedInputs();
          }}
          onToggleCameraMode={handleToggleCameraMode}
          onResetDrone={() => engineRef.current?.resetDroneAndWorld()}
          onOpenSettings={() => setSettingsOpen(true)}
          onReturnTitle={handleReturnTitle}
        />
      )}

      <SettingsDrawer
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onToggleHud={toggleHudItem}
        onUpdateSettings={updateSettings}
        onResetDefaults={resetDefaults}
      />
    </main>
  );
}
