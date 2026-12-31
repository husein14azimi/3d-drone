'use client';

interface CompassTapeProps {
  headingDeg: number;
}

const CARDINALS: Array<{deg: number; label: string}> = [
  {deg: 0, label: 'N'},
  {deg: 45, label: 'NE'},
  {deg: 90, label: 'E'},
  {deg: 135, label: 'SE'},
  {deg: 180, label: 'S'},
  {deg: 225, label: 'SW'},
  {deg: 270, label: 'W'},
  {deg: 315, label: 'NW'},
];

export function CompassTape({headingDeg}: CompassTapeProps) {
  const rounded = Math.round(headingDeg) % 360;
  const pxPerDeg = 2.0;

  return (
    <div
      data-testid="compass-tape"
      aria-label={`Compass heading ${rounded} degrees`}
      className="pointer-events-none relative w-[180px] sm:w-[228px] h-9 rounded-lg overflow-hidden bg-[#0b121e]/78 border border-white/15"
    >
      {/* Center pointer needle */}
      <div className="absolute left-1/2 top-0 -translate-x-1/2 w-0 h-0 border-l-[4px] border-r-[4px] border-t-[5px] border-l-transparent border-r-transparent border-t-amber-400 z-10" />

      {/* Current heading integer */}
      <div className="absolute left-1/2 bottom-0.5 -translate-x-1/2 font-mono text-[10px] font-semibold text-amber-300 tabular-nums z-10">
        {String(rounded).padStart(3, '0')}°
      </div>

      {/* Moving tick marks */}
      <div className="absolute inset-x-0 top-0 h-6 overflow-hidden">
        {Array.from({length: 24}).map((_, idx) => {
          const deg = idx * 15;
          let delta = deg - headingDeg;
          if (delta > 180) delta -= 360;
          if (delta < -180) delta += 360;
          if (Math.abs(delta) > 58) return null;
          const x = delta * pxPerDeg;
          const cardinal = CARDINALS.find((c) => c.deg === deg);
          return (
            <div
              key={deg}
              className="absolute top-1.5 flex flex-col items-center -translate-x-1/2"
              style={{left: `calc(50% + ${x}px)`}}
            >
              {cardinal ? (
                <span className="font-mono text-[10px] font-semibold text-white leading-none">
                  {cardinal.label}
                </span>
              ) : (
                <span className="w-px h-2 bg-white/40" />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
