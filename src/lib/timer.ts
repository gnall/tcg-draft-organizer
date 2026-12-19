export const TIMER_PRESETS_MIN = [30, 40, 50, 60] as const;
export const DEFAULT_TIMER_MINUTES = 50;
export const TIMER_STORAGE_KEY = 'tcg-draft-organizer:timer:v1';

export interface TimerState {
  enabled: boolean;
  durationSec: number;
  draftId: string | null;
  roundNumber: number | null;
  /** Remaining time while paused. Ignored while `endsAt` is set. */
  remainingMs: number;
  running: boolean;
  /** Epoch ms when the countdown hits zero. Null while paused. */
  endsAt: number | null;
}

export function defaultTimerState(): TimerState {
  const durationSec = DEFAULT_TIMER_MINUTES * 60;
  return {
    enabled: false,
    durationSec,
    draftId: null,
    roundNumber: null,
    remainingMs: durationSec * 1000,
    running: false,
    endsAt: null,
  };
}

export function clampDurationSec(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_TIMER_MINUTES * 60;
  return Math.max(60, Math.min(180 * 60, Math.round(seconds)));
}

/** Positive while time remains, negative once the round is over time. */
export function remainingMs(state: TimerState, now: number): number {
  if (state.running && state.endsAt !== null) return state.endsAt - now;
  return state.remainingMs;
}

export function formatClock(ms: number): string {
  const overtime = ms < 0;
  const total = Math.floor(Math.abs(ms) / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${overtime ? '+' : ''}${minutes}:${seconds.toString().padStart(2, '0')}`;
}

export function resetForRound(state: TimerState, draftId: string, roundNumber: number): TimerState {
  if (state.draftId === draftId && state.roundNumber === roundNumber) return state;
  return {
    ...state,
    draftId,
    roundNumber,
    remainingMs: state.durationSec * 1000,
    running: false,
    endsAt: null,
  };
}

export function parseTimerState(raw: unknown): TimerState {
  const fallback = defaultTimerState();
  if (typeof raw !== 'object' || raw === null) return fallback;
  const v = raw as Record<string, unknown>;
  const durationSec = clampDurationSec(typeof v.durationSec === 'number' ? v.durationSec : fallback.durationSec);
  const remaining =
    typeof v.remainingMs === 'number' && Number.isFinite(v.remainingMs) ? v.remainingMs : durationSec * 1000;
  const endsAt = typeof v.endsAt === 'number' && Number.isFinite(v.endsAt) ? v.endsAt : null;
  const running = v.running === true && endsAt !== null;
  return {
    enabled: v.enabled === true,
    durationSec,
    draftId: typeof v.draftId === 'string' ? v.draftId : null,
    roundNumber: typeof v.roundNumber === 'number' && Number.isInteger(v.roundNumber) ? v.roundNumber : null,
    remainingMs: remaining,
    running,
    endsAt: running ? endsAt : null,
  };
}
