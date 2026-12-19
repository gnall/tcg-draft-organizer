export type Rng = () => number;

export function uid(): string {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
}

/** Deterministic PRNG, used by tests. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export function formatPct(value: number | null): string {
  if (value === null) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

export function formatResult(r: { p1Wins: number; p2Wins: number; draws: number }): string {
  return r.draws > 0 ? `${r.p1Wins}-${r.p2Wins}-${r.draws}` : `${r.p1Wins}-${r.p2Wins}`;
}

/** Swiss rounds needed to find a single undefeated player. */
export function recommendedRounds(playerCount: number): number {
  if (playerCount <= 2) return 1;
  return Math.max(1, Math.ceil(Math.log2(playerCount)));
}
