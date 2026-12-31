'use client';

import {useCallback, useRef, useState} from 'react';
import {triggerHaptic} from '@/lib/haptics';
import type {StickInput} from '@/lib/drone/types';

interface VirtualJoystickProps {
  id: string;
  label: string;
  axisHints?: {
    top: string;
    bottom: string;
    left: string;
    right: string;
  };
  showLabels?: boolean;
  springY?: boolean;
  hapticsEnabled: boolean;
  onChange: (value: StickInput) => void;
}

export function VirtualJoystick({
  id,
  label,
  axisHints,
  showLabels = true,
  springY = true,
  hapticsEnabled,
  onChange,
}: VirtualJoystickProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const wasAtLimitRef = useRef(false);
  const wasCenteredRef = useRef(true);
  const [knobPos, setKnobPos] = useState<StickInput>({x: 0, y: 0});
  const [dragging, setDragging] = useState(false);

  const computeAndEmit = useCallback(
    (clientX: number, clientY: number) => {
      const el = padRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const radius = Math.max(1, rect.width / 2 - 22);
      const dx = clientX - (rect.left + rect.width / 2);
      const dy = clientY - (rect.top + rect.height / 2);
      const dist = Math.hypot(dx, dy);
      const clampedDist = Math.min(dist, radius);
      const angle = Math.atan2(dy, dx);
      const nx = dist > 0.001 ? (Math.cos(angle) * clampedDist) / radius : 0;
      const ny = dist > 0.001 ? (-Math.sin(angle) * clampedDist) / radius : 0;

      // Subtle tactile feedback on crossing center detent or hitting gimbal rim
      const atLimit = clampedDist >= radius * 0.96;
      const atCenter = clampedDist <= radius * 0.1;
      if (atLimit && !wasAtLimitRef.current) {
        triggerHaptic('limit', hapticsEnabled, 90);
      } else if (atCenter && !wasCenteredRef.current) {
        triggerHaptic('detent', hapticsEnabled, 100);
      }
      wasAtLimitRef.current = atLimit;
      wasCenteredRef.current = atCenter;

      const value = {
        x: Math.max(-1, Math.min(1, nx)),
        y: Math.max(-1, Math.min(1, ny)),
      };
      setKnobPos(value);
      onChange(value);
    },
    [hapticsEnabled, onChange],
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerId.current !== null) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointerId.current = e.pointerId;
      setDragging(true);
      triggerHaptic('tap', hapticsEnabled, 30);
      computeAndEmit(e.clientX, e.clientY);
    },
    [computeAndEmit, hapticsEnabled],
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerId.current !== e.pointerId) return;
      e.preventDefault();
      computeAndEmit(e.clientX, e.clientY);
    },
    [computeAndEmit],
  );

  const releaseStick = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (activePointerId.current !== e.pointerId) return;
      e.preventDefault();
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      activePointerId.current = null;
      setDragging(false);
      wasAtLimitRef.current = false;
      wasCenteredRef.current = true;
      setKnobPos((prev) => {
        const next = {x: 0, y: springY ? 0 : prev.y};
        onChange(next);
        return next;
      });
    },
    [onChange, springY],
  );

  return (
    <div
      id={id}
      ref={padRef}
      role="group"
      aria-label={label}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={releaseStick}
      onPointerCancel={releaseStick}
      style={{touchAction: 'none'}}
      className={`pointer-events-auto relative shrink-0 aspect-square w-[116px] h-[116px] sm:w-[144px] sm:h-[144px] rounded-full border transition-colors ${
        dragging
          ? 'bg-[#0b121e]/75 border-amber-400/70'
          : 'bg-[#0b121e]/55 border-white/25'
      } shadow-[0_6px_24px_rgba(0,0,0,0.35)]`}
    >
      {/* Crosshair axis guides */}
      <div className="pointer-events-none absolute inset-x-4 top-1/2 h-px -translate-y-1/2 bg-white/15" />
      <div className="pointer-events-none absolute inset-y-4 left-1/2 w-px -translate-x-1/2 bg-white/15" />
      {/* Center detent ring */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-7 w-7 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/25" />

      {/* Outer gimbal axis directional labels */}
      {showLabels && axisHints && (
        <>
          <span className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 text-[9px] font-mono font-medium tracking-wider text-slate-300/85">
            {axisHints.top}
          </span>
          <span className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 text-[9px] font-mono font-medium tracking-wider text-slate-300/85">
            {axisHints.bottom}
          </span>
          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-[9px] font-mono font-medium tracking-wider text-slate-300/85">
            {axisHints.left}
          </span>
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[9px] font-mono font-medium tracking-wider text-slate-300/85">
            {axisHints.right}
          </span>
        </>
      )}

      {/* Knurled RC thumbstick cap */}
      <div
        className="pointer-events-none absolute left-1/2 top-1/2 w-12 h-12 sm:w-14 sm:h-14 rounded-full border-2 shadow-[0_4px_12px_rgba(0,0,0,0.45)] flex items-center justify-center"
        style={{
          transform: `translate(calc(-50% + ${knobPos.x * 36}px), calc(-50% + ${-knobPos.y * 36}px))`,
          background: dragging
            ? 'radial-gradient(circle at 35% 30%, #fbbf24, #d97706)'
            : 'radial-gradient(circle at 35% 30%, #e2e8f0, #64748b)',
          borderColor: dragging ? '#fff7ed' : '#f1f5f9',
          transition: dragging ? 'none' : 'transform 110ms cubic-bezier(0.16, 1, 0.3, 1)',
        }}
      >
        <div
          className={`w-6 h-6 rounded-full border ${
            dragging ? 'border-amber-900/35' : 'border-slate-700/40'
          }`}
        />
      </div>
    </div>
  );
}
