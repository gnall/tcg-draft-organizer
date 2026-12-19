import { computeStandings, type PlayerStats } from './standings';
import type { Draft, Match, Player, Round } from './types';
import { shuffle, uid, type Rng } from './util';

/**
 * Swiss pairing, as used for booster drafts under the MTG Tournament Rules:
 * - Round 1 is paired by seat (across the table by default) so you don't play your neighbours,
 *   whose colours you were fighting over or passing to.
 * - Later rounds pair players with the same match points against each other, randomly within
 *   that group. If a group has an odd count, one player is paired down to the next group.
 * - Never repeat an opponent unless it's mathematically unavoidable.
 * - With an odd number of players, the lowest-ranked player who hasn't had a bye gets it.
 *
 * Rather than greedy top-down pairing (which can paint itself into a corner and force a rematch),
 * we score every possible pairing and pick the cheapest with an exact minimum-cost matching.
 */

const REMATCH_COST = 10_000;
const AVOID_COST = 0.5;
const JITTER = 0.01;
const MAX_EXACT_PLAYERS = 20;

export type Pairing = [string, string | null];

function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function previousMeetings(draft: Draft, excludeRound?: number): Map<string, number> {
  const seen = new Map<string, number>();
  for (const round of draft.rounds) {
    if (round.number === excludeRound) continue;
    for (const m of round.matches) {
      if (m.p2 === null) continue;
      const key = pairKey(m.p1, m.p2);
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
  }
  return seen;
}

export function activePlayers(draft: Draft): Player[] {
  return draft.players.filter((p) => !p.dropped);
}

export function pairFirstRound(players: Player[], mode: Draft['firstRoundPairing'], rng: Rng): Pairing[] {
  let seats = players.map((p) => p.id);
  let bye: string | null = null;
  if (mode === 'random') seats = shuffle(seats, rng);
  if (seats.length % 2 === 1) {
    const idx = Math.floor(rng() * seats.length);
    bye = seats[idx]!;
    seats.splice(idx, 1);
  }
  const pairs: Pairing[] = [];
  if (mode === 'across') {
    const half = seats.length / 2;
    for (let i = 0; i < half; i++) pairs.push([seats[i]!, seats[i + half]!]);
  } else {
    for (let i = 0; i < seats.length; i += 2) pairs.push([seats[i]!, seats[i + 1]!]);
  }
  if (bye) pairs.push([bye, null]);
  return pairs;
}

/** Exact minimum-cost perfect matching via bitmask DP. n must be even and <= MAX_EXACT_PLAYERS. */
function exactMatching(n: number, cost: number[][]): Array<[number, number]> {
  const size = 1 << n;
  const full = size - 1;
  const dp = new Float64Array(size).fill(Infinity);
  const prev = new Int32Array(size).fill(-1);
  const pairA = new Int8Array(size);
  const pairB = new Int8Array(size);
  dp[0] = 0;
  for (let mask = 0; mask < full; mask++) {
    const base = dp[mask]!;
    if (base === Infinity) continue;
    let i = 0;
    while (mask & (1 << i)) i++;
    const withI = mask | (1 << i);
    const row = cost[i]!;
    for (let j = i + 1; j < n; j++) {
      if (mask & (1 << j)) continue;
      const next = withI | (1 << j);
      const c = base + row[j]!;
      if (c < dp[next]!) {
        dp[next] = c;
        prev[next] = mask;
        pairA[next] = i;
        pairB[next] = j;
      }
    }
  }
  const result: Array<[number, number]> = [];
  let mask = full;
  while (mask !== 0) {
    result.push([pairA[mask]!, pairB[mask]!]);
    mask = prev[mask]!;
  }
  return result;
}

/** Backtracking fallback for very large events: best-first, refuses rematches if it can. */
function greedyMatching(n: number, cost: number[][]): Array<[number, number]> {
  const used = new Array<boolean>(n).fill(false);
  const out: Array<[number, number]> = [];
  let steps = 0;
  const solve = (allowRematch: boolean): boolean => {
    const i = used.indexOf(false);
    if (i === -1) return true;
    if (++steps > 200_000) return false;
    used[i] = true;
    const candidates = [];
    for (let j = 0; j < n; j++) if (!used[j] && (allowRematch || cost[i]![j]! < REMATCH_COST)) candidates.push(j);
    candidates.sort((a, b) => cost[i]![a]! - cost[i]![b]!);
    for (const j of candidates) {
      used[j] = true;
      out.push([i, j]);
      if (solve(allowRematch)) return true;
      out.pop();
      used[j] = false;
    }
    used[i] = false;
    return false;
  };
  if (!solve(false)) {
    used.fill(false);
    out.length = 0;
    steps = 0;
    solve(true);
  }
  return out;
}

interface SwissOptions {
  rng?: Rng;
  /** Round number being (re)paired; its existing matches are ignored for rematch checks. */
  roundNumber?: number;
  /** Pairings to steer away from (used by "reroll" so you get something different if possible). */
  avoid?: Pairing[];
}

export function pairSwiss(draft: Draft, opts: SwissOptions = {}): Pairing[] {
  const rng = opts.rng ?? Math.random;
  const roundNumber = opts.roundNumber ?? draft.rounds.length + 1;
  const standings = computeStandings(draft, roundNumber - 1);
  const byId = new Map(standings.map((s) => [s.player.id, s]));
  const active = activePlayers(draft).map((p) => byId.get(p.id)!);
  const meetings = previousMeetings(draft, roundNumber);
  const avoid = new Set((opts.avoid ?? []).map(([a, b]) => (b ? pairKey(a, b) : `bye|${a}`)));

  const pairCost = (a: PlayerStats, b: PlayerStats) => {
    const diff = (a.matchPoints - b.matchPoints) / 3;
    let c = diff * diff * 10 + (meetings.get(pairKey(a.player.id, b.player.id)) ?? 0) * REMATCH_COST;
    if (avoid.has(pairKey(a.player.id, b.player.id))) c += AVOID_COST;
    return c + rng() * JITTER;
  };

  const solve = (players: PlayerStats[]): { pairs: Pairing[]; cost: number } => {
    const n = players.length;
    const cost: number[][] = players.map(() => new Array<number>(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const c = pairCost(players[i]!, players[j]!);
        cost[i]![j] = c;
        cost[j]![i] = c;
      }
    }
    const idx = n <= MAX_EXACT_PLAYERS ? exactMatching(n, cost) : greedyMatching(n, cost);
    let total = 0;
    const pairs: Pairing[] = idx.map(([i, j]) => {
      total += cost[i]![j]!;
      const a = players[i]!;
      const b = players[j]!;
      // Higher-ranked player is listed first.
      return standings.indexOf(a) <= standings.indexOf(b) ? [a.player.id, b.player.id] : [b.player.id, a.player.id];
    });
    return { pairs, cost: total };
  };

  let best: { pairs: Pairing[]; cost: number };
  if (active.length % 2 === 0) {
    best = solve(active);
  } else {
    // Bye goes to the lowest-ranked player without one; random among equals.
    const candidates = shuffle(active, rng).sort((a, b) => {
      if (a.byes !== b.byes) return a.byes - b.byes;
      return b.rank - a.rank;
    });
    best = { pairs: [], cost: Infinity };
    const tries = active.length <= MAX_EXACT_PLAYERS ? Math.min(candidates.length, 6) : 1;
    for (let t = 0; t < tries; t++) {
      const byePlayer = candidates[t]!;
      const rest = active.filter((p) => p !== byePlayer);
      const attempt = solve(rest);
      // Small penalty for passing over the "right" bye recipient, plus reroll steering.
      const penalty = t * 5 + (avoid.has(`bye|${byePlayer.player.id}`) ? AVOID_COST : 0);
      if (attempt.cost + penalty < best.cost) {
        best = { pairs: [...attempt.pairs, [byePlayer.player.id, null]], cost: attempt.cost + penalty };
      }
      if (attempt.cost < REMATCH_COST && t === 0 && !avoid.size) break;
    }
  }

  // Table 1 = highest-ranked pairing; bye always last.
  const rankOf = (id: string) => byId.get(id)?.rank ?? Infinity;
  return best.pairs.sort((x, y) => {
    if (x[1] === null) return 1;
    if (y[1] === null) return -1;
    return Math.min(rankOf(x[0]), rankOf(x[1])) - Math.min(rankOf(y[0]), rankOf(y[1]));
  });
}

export function pairingsToMatches(pairs: Pairing[]): Match[] {
  return pairs.map(([p1, p2], i) => ({
    id: uid(),
    table: i + 1,
    p1,
    p2,
    result: p2 === null ? { p1Wins: 2, p2Wins: 0, draws: 0 } : null,
  }));
}

export function buildNextRound(draft: Draft, rng: Rng = Math.random): Round {
  const number = draft.rounds.length + 1;
  const pairs =
    number === 1
      ? pairFirstRound(activePlayers(draft), draft.firstRoundPairing, rng)
      : pairSwiss(draft, { rng, roundNumber: number });
  return { number, matches: pairingsToMatches(pairs), confirmed: false };
}

export function rerollRound(draft: Draft, roundNumber: number, rng: Rng = Math.random): Round {
  const existing = draft.rounds.find((r) => r.number === roundNumber);
  const avoid: Pairing[] = existing ? existing.matches.map((m) => [m.p1, m.p2]) : [];
  const pairs = pairSwiss(draft, { rng, roundNumber, avoid });
  return { number: roundNumber, matches: pairingsToMatches(pairs), confirmed: false };
}

/** Matches in `round` between players who already met in an earlier round. */
export function rematchIds(draft: Draft, round: Round): Set<string> {
  const earlier = new Set<string>();
  for (const r of draft.rounds) {
    if (r.number >= round.number) continue;
    for (const m of r.matches) if (m.p2) earlier.add(pairKey(m.p1, m.p2));
  }
  return new Set(round.matches.filter((m) => m.p2 && earlier.has(pairKey(m.p1, m.p2))).map((m) => m.id));
}
