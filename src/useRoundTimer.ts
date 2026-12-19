import { useCallback, useEffect, useRef, useState } from 'react';
import {
  TIMER_STORAGE_KEY,
  clampDurationSec,
  defaultTimerState,
  parseTimerState,
  remainingMs,
  resetForRound,
  type TimerState,
} from './lib/timer';

function load(): TimerState {
  try {
    const raw = localStorage.getItem(TIMER_STORAGE_KEY);
    if (raw) return parseTimerState(JSON.parse(raw));
  } catch {
    // Ignore a bad or unavailable store; the timer still works for this session.
  }
  return defaultTimerState();
}

function save(state: TimerState) {
  try {
    localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode or full storage.
  }
}

function alertTimeUp() {
  try {
    navigator.vibrate?.([180, 80, 180]);
  } catch {
    // Vibration is optional.
  }
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.05;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
    osc.onended = () => void ctx.close();
  } catch {
    // Autoplay may be blocked; the on-screen clock still shows time is up.
  }
}

export function useRoundTimer(draftId: string, roundNumber: number, active: boolean) {
  const [state, setState] = useState<TimerState>(load);
  const [now, setNow] = useState(() => Date.now());
  const alerted = useRef(false);

  useEffect(() => {
    setState((prev) => resetForRound(prev, draftId, roundNumber));
  }, [draftId, roundNumber]);

  useEffect(() => {
    save(state);
  }, [state]);

  useEffect(() => {
    if (!active || !state.enabled || !state.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [active, state.enabled, state.running]);

  const left = remainingMs(state, now);

  useEffect(() => {
    if (!state.running || left > 0) {
      if (left > 0) alerted.current = false;
      return;
    }
    if (alerted.current) return;
    alerted.current = true;
    alertTimeUp();
  }, [state.running, left]);

  const update = useCallback((fn: (s: TimerState) => TimerState) => {
    setState((prev) => fn(prev));
    setNow(Date.now());
  }, []);

  const toggle = useCallback(() => {
    update((s) => {
      if (!s.enabled) return { ...s, enabled: true };
      const pausedLeft = remainingMs(s, Date.now());
      return { ...s, enabled: false, running: false, endsAt: null, remainingMs: pausedLeft };
    });
  }, [update]);

  const start = useCallback(() => {
    update((s) => {
      const leftNow = remainingMs(s, Date.now());
      return { ...s, enabled: true, running: true, remainingMs: leftNow, endsAt: Date.now() + leftNow };
    });
  }, [update]);

  const pause = useCallback(() => {
    update((s) => ({ ...s, running: false, endsAt: null, remainingMs: remainingMs(s, Date.now()) }));
  }, [update]);

  const reset = useCallback(() => {
    update((s) => ({ ...s, running: false, endsAt: null, remainingMs: s.durationSec * 1000 }));
  }, [update]);

  const setMinutes = useCallback(
    (minutes: number) => {
      const durationSec = clampDurationSec(minutes * 60);
      update((s) => ({
        ...s,
        durationSec,
        running: false,
        endsAt: null,
        remainingMs: durationSec * 1000,
      }));
    },
    [update],
  );

  return {
    enabled: state.enabled,
    running: state.running,
    durationMin: Math.round(state.durationSec / 60),
    leftMs: left,
    expired: state.enabled && left <= 0,
    warning: state.enabled && left > 0 && left <= 5 * 60 * 1000,
    toggle,
    start,
    pause,
    reset,
    setMinutes,
  };
}
