import { POLICY } from '@nexus/shared';

export interface ShiftClock {
  status: 'active' | 'paused' | 'ended';
  plannedDurationMs: number;
  accumulatedMs: number;
  activeSince: number | null;
}

/** Active (non-paused) time consumed by a shift. Pure; the company clock never uses AI. */
export function shiftElapsedMs(shift: ShiftClock, now: number): number {
  const running = shift.status === 'active' && shift.activeSince != null ? Math.max(0, now - shift.activeSince) : 0;
  return shift.accumulatedMs + running;
}

export function shiftRemainingMs(shift: ShiftClock, now: number): number {
  return Math.max(0, shift.plannedDurationMs - shiftElapsedMs(shift, now));
}

/** Remaining daily budget, given time already used today by other (ended) shifts. */
export function dailyRemainingMs(usedTodayMs: number, maxDailyMs: number = POLICY.maxDailyShiftMs): number {
  return Math.max(0, maxDailyMs - usedTodayMs);
}

/** Local calendar day (YYYY-MM-DD) used for the persisted daily limit. */
export function localDay(now: number): string {
  const d = new Date(now);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
