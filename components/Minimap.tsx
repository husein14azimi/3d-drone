'use client';

import type {TelemetrySnapshot} from '@/lib/drone/types';
import {WORLD_LANDMARKS, WORLD_RADIUS} from '@/lib/drone/world-layout';

interface MinimapProps {
  telemetry: TelemetrySnapshot;
  onClickHome?: () => void;
}

const SIZE = 126;
const HALF = SIZE / 2;
const MAP_SCALE = (HALF - 10) / (WORLD_RADIUS * 0.78);

function worldToMap(wx: number, wz: number): {mx: number; my: number} {
  return {
    mx: HALF + wx * MAP_SCALE,
    my: HALF + wz * MAP_SCALE,
  };
}

export function Minimap({telemetry, onClickHome}: MinimapProps) {
  const dronePt = worldToMap(telemetry.x, telemetry.z);
  const clampedX = Math.max(8, Math.min(SIZE - 8, dronePt.mx));
  const clampedY = Math.max(8, Math.min(SIZE - 8, dronePt.my));

  // Total visual camera heading (drone yaw + gimbal pan)
  const droneRotDeg = telemetry.headingDeg;
  const camRotDeg = telemetry.headingDeg + telemetry.gimbalYawDeg;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.currentTarget.blur();
        onClickHome?.();
      }}
      aria-label={`Radar minimap. Drone is ${Math.round(telemetry.distanceHomeM)} meters from home pad. Tap to recenter view`}
      data-testid="minimap"
      className="pointer-events-auto relative block shrink-0 w-[92px] h-[92px] sm:w-[126px] sm:h-[126px] rounded-xl overflow-hidden border border-white/20 bg-[#0b121e]/82 shadow-[0_6px_22px_rgba(0,0,0,0.38)] hover:border-amber-400/50 transition-colors cursor-pointer"
    >
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="w-full h-full">
        {/* Background terrain vs east coastal water tint */}
        <rect width={SIZE} height={SIZE} fill="#182b24" />
        <path
          d={`M ${HALF + 42 * MAP_SCALE} 0 L ${SIZE} 0 L ${SIZE} ${SIZE} L 0 ${SIZE} L 0 ${HALF + 64 * MAP_SCALE} Q ${HALF + 18 * MAP_SCALE} ${HALF + 52 * MAP_SCALE} ${HALF + 42 * MAP_SCALE} ${HALF + 20 * MAP_SCALE} Z`}
          fill="#0c3a59"
        />

        {/* Subtle range rings */}
        <circle
          cx={HALF}
          cy={HALF}
          r={35 * MAP_SCALE}
          fill="none"
          stroke="rgba(255,255,255,0.12)"
          strokeWidth="1"
        />
        <circle
          cx={HALF}
          cy={HALF}
          r={75 * MAP_SCALE}
          fill="none"
          stroke="rgba(255,255,255,0.1)"
          strokeDasharray="2 3"
          strokeWidth="1"
        />

        {/* Landmarks projected 1:1 from world-layout.ts */}
        {WORLD_LANDMARKS.map((lm) => {
          const p = worldToMap(lm.x, lm.z);
          if (lm.kind === 'helipad') {
            return (
              <g key={lm.id}>
                <circle
                  cx={p.mx}
                  cy={p.my}
                  r={5.2}
                  fill="#334155"
                  stroke="#f59e0b"
                  strokeWidth="1.2"
                />
                <text
                  x={p.mx}
                  y={p.my + 2.6}
                  textAnchor="middle"
                  fill="#f8fafc"
                  fontSize="6.5"
                  fontWeight="700"
                >
                  H
                </text>
              </g>
            );
          }
          if (lm.kind === 'pavilion' || lm.kind === 'container' || lm.kind === 'pier' || lm.kind === 'bridge') {
            const w = Math.max(4, (lm.width ?? 6) * MAP_SCALE);
            const d = Math.max(3, (lm.depth ?? 4) * MAP_SCALE);
            return (
              <rect
                key={lm.id}
                x={p.mx - w / 2}
                y={p.my - d / 2}
                width={w}
                height={d}
                rx="0.8"
                fill={lm.color}
                opacity="0.78"
              />
            );
          }
          return (
            <circle
              key={lm.id}
              cx={p.mx}
              cy={p.my}
              r={lm.kind === 'lighthouse' ? 3.8 : lm.kind === 'gate' ? 2.1 : 2.5}
              fill={lm.color}
              opacity="0.9"
            />
          );
        })}

        {/* Live dynamic physics props */}
        {telemetry.props.map((prop) => {
          const p = worldToMap(prop.x, prop.z);
          return (
            <circle
              key={prop.id}
              cx={p.mx}
              cy={p.my}
              r={prop.kind === 'balloon' ? 1.8 : 1.3}
              fill={prop.color}
              opacity="0.95"
            />
          );
        })}

        {/* Return line from drone back to Home H pad */}
        {telemetry.distanceHomeM > 4 && (
          <line
            x1={HALF}
            y1={HALF}
            x2={clampedX}
            y2={clampedY}
            stroke="rgba(251, 191, 36, 0.55)"
            strokeWidth="1"
            strokeDasharray="2 2"
          />
        )}

        {/* Camera gimbal field-of-view wedge */}
        <g transform={`translate(${clampedX}, ${clampedY}) rotate(${camRotDeg})`}>
          <path
            d="M 0 0 L -11 -22 A 24 24 0 0 1 11 -22 Z"
            fill="rgba(56, 189, 248, 0.25)"
            stroke="rgba(56, 189, 248, 0.65)"
            strokeWidth="0.6"
          />
        </g>

        {/* Drone arrow marker */}
        <g transform={`translate(${clampedX}, ${clampedY}) rotate(${droneRotDeg})`}>
          <path
            d="M 0 -6 L 4.6 4.5 L 0 2 L -4.6 4.5 Z"
            fill="#f59e0b"
            stroke="#fff7ed"
            strokeWidth="1"
          />
        </g>

        {/* Cardinal North tag */}
        <text x={HALF} y={9.5} textAnchor="middle" fill="#cbd5e1" fontSize="8" fontWeight="600">
          N
        </text>
      </svg>
    </button>
  );
}
