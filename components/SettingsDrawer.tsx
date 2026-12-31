'use client';

import {RotateCcw, X} from 'lucide-react';
import {HUD_TOGGLE_ITEMS} from '@/lib/drone/settings';
import type {DroneSettings, FlightAssistMode, HudVisibility, StickMode} from '@/lib/drone/types';
import {triggerHaptic} from '@/lib/haptics';

interface SettingsDrawerProps {
  open: boolean;
  settings: DroneSettings;
  onClose: () => void;
  onToggleHud: (key: keyof HudVisibility) => void;
  onUpdateSettings: (updater: (prev: DroneSettings) => DroneSettings) => void;
  onResetDefaults: () => void;
}

export function SettingsDrawer({
  open,
  settings,
  onClose,
  onToggleHud,
  onUpdateSettings,
  onResetDefaults,
}: SettingsDrawerProps) {
  if (!open) return null;

  const setField = <K extends keyof DroneSettings>(key: K, value: DroneSettings[K]) => {
    triggerHaptic('toggle', settings.hapticsEnabled);
    onUpdateSettings((prev) => ({...prev, [key]: value}));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Simulator settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[390px] h-full bg-[#0e1726] border-l border-white/15 flex flex-col shadow-2xl">
        {/* Drawer Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/12">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Settings</h2>
            <p className="text-xs text-slate-400">Customize controls, physics, and screen elements</p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', settings.hapticsEnabled);
              onClose();
            }}
            aria-label="Close settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
          {/* Flight & Control Options */}
          <section className="space-y-3">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400">Flight Controls</h3>

            {/* Stick Mode */}
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-medium text-slate-100">Stick Mode</div>
                <div className="text-xs text-slate-400">Mode 2 matches DJI & most real drones</div>
              </div>
              <div className="flex p-0.5 rounded-lg bg-slate-800 border border-white/10 shrink-0">
                {(['mode2', 'mode1'] as StickMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setField('stickMode', mode)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      settings.stickMode === mode
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode === 'mode2' ? 'Mode 2' : 'Mode 1'}
                  </button>
                ))}
              </div>
            </div>

            {/* Flight Assist Mode */}
            <div className="space-y-1.5">
              <div className="text-sm font-medium text-slate-100">Flight Profile</div>
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-800 border border-white/10">
                {(
                  [
                    {id: 'cinematic', label: 'Cine'},
                    {id: 'gps', label: 'GPS Hold'},
                    {id: 'sport', label: 'Sport'},
                  ] as Array<{id: FlightAssistMode; label: string}>
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setField('flightAssist', item.id)}
                    className={`min-h-[38px] text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      settings.flightAssist === item.id
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Behavior Switches */}
            <SwitchRow
              label="Haptic Feedback"
              description="Subtle vibration on sticks, detents & bumps"
              checked={settings.hapticsEnabled}
              onToggle={() => setField('hapticsEnabled', !settings.hapticsEnabled)}
            />
            <SwitchRow
              label="Throttle Self-Center"
              description="On for DJI-style altitude hold, off for manual hold"
              checked={settings.throttleSpringCenter}
              onToggle={() => setField('throttleSpringCenter', !settings.throttleSpringCenter)}
            />
            <SwitchRow
              label="Wind Gusts"
              description="Dynamic breeze affects drone drift, balloons & windsock"
              checked={settings.windEnabled}
              onToggle={() => setField('windEnabled', !settings.windEnabled)}
            />
            <SwitchRow
              label="Invert Gimbal Pitch"
              description="Reverse camera tilt up/down direction"
              checked={settings.invertGimbalPitch}
              onToggle={() => setField('invertGimbalPitch', !settings.invertGimbalPitch)}
            />
            <SwitchRow
              label="Horizon-Lock FPV Camera"
              description="Stabilize gimbal roll level during turns"
              checked={settings.horizonLockFpv}
              onToggle={() => setField('horizonLockFpv', !settings.horizonLockFpv)}
            />
          </section>

          <hr className="border-white/10" />

          {/* Screen Element Visibility Toggles */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-semibold tracking-wider text-slate-400">Screen Elements</h3>
            <div className="space-y-1">
              {HUD_TOGGLE_ITEMS.map((item) => (
                <SwitchRow
                  key={item.key}
                  label={item.label}
                  description={item.description}
                  checked={settings.hud[item.key]}
                  onToggle={() => {
                    triggerHaptic('toggle', settings.hapticsEnabled);
                    onToggleHud(item.key);
                  }}
                />
              ))}
            </div>
          </section>
        </div>

        {/* Drawer Footer */}
        <div className="px-5 py-3 border-t border-white/12 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('reset', settings.hapticsEnabled);
              onResetDefaults();
            }}
            className="min-h-[44px] px-3.5 rounded-lg text-xs font-medium text-slate-200 hover:bg-white/10 border border-white/15 flex items-center gap-2 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Reset Defaults
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('tap', settings.hapticsEnabled);
              onClose();
            }}
            className="min-h-[44px] px-5 rounded-lg text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  description,
  checked,
  onToggle,
}: {
  label: string;
  description: string;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onToggle}
      className="w-full min-h-[48px] px-2.5 py-2 rounded-lg flex items-center justify-between gap-3 text-left hover:bg-white/5 transition-colors cursor-pointer"
    >
      <div className="min-w-0">
        <div className="text-sm font-medium text-slate-100 leading-tight">{label}</div>
        <div className="text-xs text-slate-400 leading-snug mt-0.5">{description}</div>
      </div>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked
            ? 'bg-amber-500 border-amber-400'
            : 'bg-slate-700 border-slate-600'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </button>
  );
}
