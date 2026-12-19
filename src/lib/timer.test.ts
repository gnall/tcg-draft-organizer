import { describe, expect, it } from 'vitest';
import { clampDurationSec, formatClock, parseTimerState, remainingMs, resetForRound, defaultTimerState } from './timer';

describe('round timer', () => {
  it('formats a countdown and overtime', () => {
    expect(formatClock(50 * 60 * 1000)).toBe('50:00');
    expect(formatClock(65_000)).toBe('1:05');
    expect(formatClock(0)).toBe('0:00');
    expect(formatClock(-1500)).toBe('+0:01');
  });

  it('counts down from the end timestamp while running', () => {
    const state = { ...defaultTimerState(), running: true, endsAt: 10_000, remainingMs: 5_000 };
    expect(remainingMs(state, 4_000)).toBe(6_000);
    expect(remainingMs({ ...state, running: false, endsAt: null }, 4_000)).toBe(5_000);
  });

  it('resets when the round changes and keeps the chosen length', () => {
    const state = {
      ...defaultTimerState(),
      enabled: true,
      durationSec: 40 * 60,
      draftId: 'd1',
      roundNumber: 1,
      remainingMs: 12_000,
      running: true,
      endsAt: 99,
    };
    const next = resetForRound(state, 'd1', 2);
    expect(next.roundNumber).toBe(2);
    expect(next.remainingMs).toBe(40 * 60 * 1000);
    expect(next.running).toBe(false);
    expect(next.enabled).toBe(true);
    expect(resetForRound(next, 'd1', 2)).toBe(next);
  });

  it('clamps duration and ignores a corrupt saved timer', () => {
    expect(clampDurationSec(10)).toBe(60);
    expect(clampDurationSec(99999)).toBe(180 * 60);
    expect(parseTimerState(null).enabled).toBe(false);
    expect(parseTimerState({ enabled: true, durationSec: 1800, running: true }).running).toBe(false);
  });
});
