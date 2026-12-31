let lastHapticMs = 0;

function canVibrate(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

export type HapticPattern =
  | 'tap'
  | 'toggle'
  | 'detent'
  | 'limit'
  | 'takeoff'
  | 'land'
  | 'impact'
  | 'reset'
  | 'switchCamera';

const PATTERNS: Record<HapticPattern, number | number[]> = {
  tap: 10,
  toggle: 16,
  detent: 8,
  limit: 14,
  takeoff: [18, 35, 24],
  land: [26, 30, 14],
  impact: [32, 20, 18],
  reset: [12, 24, 12],
  switchCamera: 20,
};

export function triggerHaptic(pattern: HapticPattern, enabled: boolean, minIntervalMs = 45): void {
  if (!enabled || !canVibrate()) return;
  const now = performance.now();
  if (now - lastHapticMs < minIntervalMs) return;
  lastHapticMs = now;
  try {
    navigator.vibrate(PATTERNS[pattern]);
  } catch {
    // Ignore blocked vibrate calls before user gesture
  }
}

export function triggerImpactHaptic(strength: number, enabled: boolean): void {
  if (!enabled || !canVibrate()) return;
  const now = performance.now();
  if (now - lastHapticMs < 110) return;
  lastHapticMs = now;
  const clamped = Math.min(1, Math.max(0.15, strength));
  const ms = Math.round(14 + clamped * 38);
  try {
    navigator.vibrate(ms);
  } catch {
    // Ignore
  }
}
