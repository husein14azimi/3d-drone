'use client';

import {Play, Settings2} from 'lucide-react';

interface TitleOverlayProps {
  onStart: () => void;
  onOpenSettings: () => void;
}

export function TitleOverlay({onStart, onOpenSettings}: TitleOverlayProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 sm:p-10">
      {/* Subtle left-side contrast scrim so typography reads cleanly over bright sky */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-r from-[#0c1624]/80 via-[#0c1624]/30 to-transparent"
      />

      {/* Top empty spacer */}
      <div />

      {/* Left-third negative-space title lockup (keeps right-side hovering drone & lighthouse visible) */}
      <div className="relative z-10 max-w-md space-y-6 pointer-events-auto">
        <div className="space-y-3">
          {/* Custom inline SVG quadcopter emblem */}
          <div className="flex items-center gap-3">
            <svg
              viewBox="0 0 48 48"
              className="w-11 h-11 shrink-0"
              aria-hidden="true"
            >
              <g fill="none" stroke="#f59e0b" strokeWidth="2.6" strokeLinecap="round">
                <line x1="12" y1="12" x2="36" y2="36" />
                <line x1="36" y1="12" x2="12" y2="36" />
              </g>
              <g fill="none" stroke="#f8fafc" strokeWidth="2">
                <circle cx="11" cy="11" r="6.5" />
                <circle cx="37" cy="11" r="6.5" />
                <circle cx="11" cy="37" r="6.5" />
                <circle cx="37" cy="37" r="6.5" />
              </g>
              <rect x="19" y="19" width="10" height="10" rx="3" fill="#f8fafc" />
              <circle cx="24" cy="24" r="2.2" fill="#0f172a" />
            </svg>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-white">
              AeroTrainer
            </h1>
          </div>

          <p className="text-sm sm:text-base text-slate-200/95 leading-relaxed max-w-sm">
            Practice real-world quadcopter controls, articulated gimbal camera aiming, and dual
            third-person or cockpit views across a coastal training park.
          </p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStart();
            }}
            className="min-h-[48px] px-7 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-semibold text-sm flex items-center gap-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-all cursor-pointer"
          >
            <Play className="w-4 h-4 fill-current" />
            Start Flight
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenSettings();
            }}
            className="min-h-[48px] px-4 rounded-xl bg-[#0b121e]/78 hover:bg-[#162338] text-slate-100 border border-white/25 text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            Settings
          </button>
        </div>
      </div>

      {/* Bottom flat inline control hint */}
      <div className="relative z-10 text-xs text-slate-100/90 font-mono tracking-wide text-center">
        <span className="hidden sm:inline">
          WASD Throttle &amp; Yaw · Arrows Pitch &amp; Roll · I/J/K/L Gimbal · C Camera View · T
          Takeoff · Enter Start
        </span>
        <span className="sm:hidden">Dual touch joysticks · Gimbal tilt wheel · Free flight mode</span>
      </div>
    </div>
  );
}
