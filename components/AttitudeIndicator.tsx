'use client';

import type {TelemetrySnapshot} from '@/lib/drone/types';

interface AttitudeIndicatorProps {
  telemetry: TelemetrySnapshot;
}

export function AttitudeIndicator({telemetry}: AttitudeIndicatorProps) {
  const pitchOffsetPx = Math.max(-18, Math.min(18, telemetry.pitchDeg * 0.65));
  const rollDeg = Math.max(-45, Math.min(45, telemetry.rollDeg));
  const gimbalY = Math.max(-18, Math.min(18, -telemetry.gimbalPitchDeg * 0.2));

  return (
    <div
      data-testid="attitude-indicator"
      aria-label={`Attitude gauge. Pitch ${Math.round(telemetry.pitchDeg)} degrees, Roll ${Math.round(telemetry.rollDeg)} degrees`}
      className="pointer-events-none relative w-[64px] h-[64px] sm:w-[74px] sm:h-[74px] rounded-full overflow-hidden border border-white/25 bg-[#0b121e]/82 shadow-[0_6px_18px_rgba(0,0,0,0.35)]"
    >
      <svg viewBox="0 0 80 80" className="w-full h-full">
        {/* Moving sky / ground horizon ball */}
        <g transform={`translate(40, 40) rotate(${-rollDeg}) translate(0, ${pitchOffsetPx})`}>
          <rect x="-60" y="-60" width="120" height="60" fill="#1d4ed8" opacity="0.62" />
          <rect x="-60" y="0" width="120" height="60" fill="#475569" opacity="0.72" />
          <line x1="-50" y1="0" x2="50" y2="0" stroke="#f8fafc" strokeWidth="1.2" opacity="0.85" />
          <line x1="-12" y1="-10" x2="12" y2="-10" stroke="#cbd5e1" strokeWidth="0.9" />
          <line x1="-12" y1="10" x2="12" y2="10" stroke="#cbd5e1" strokeWidth="0.9" />
        </g>

        {/* Gimbal pitch marker dot on right edge */}
        <circle cx="71" cy={40 + gimbalY} r="2.6" fill="#38bdf8" stroke="#0f172a" strokeWidth="0.8" />

        {/* Fixed aircraft wings reticle */}
        <path
          d="M 18 40 H 31 L 36 44 M 62 40 H 49 L 44 44"
          fill="none"
          stroke="#fbbf24"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <circle cx="40" cy="40" r="2.2" fill="#fbbf24" />
      </svg>
    </div>
  );
}
