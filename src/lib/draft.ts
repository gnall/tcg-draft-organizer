import { buildNextRound, rerollRound } from './pairing';
import type { Draft, FirstRoundPairing, MatchResult, Round } from './types';
import { recommendedRounds, shuffle, uid, type Rng } from './util';

export function createDraft(name = defaultDraftName()): Draft {
  const now = new Date().toISOString();
  return {
    id: uid(),
    name,
    createdAt: now,
    updatedAt: now,
    totalRounds: 3,
    firstRoundPairing: 'across',
    players: [],
    rounds: [],
  };
}

export function defaultDraftName(date = new Date()): string {
  return `Draft · ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`;
}

const touch = (d: Draft): Draft => ({ ...d, updatedAt: new Date().toISOString() });

export function playerHasMatches(draft: Draft, playerId: string): boolean {
  return draft.rounds.some((r) => r.matches.some((m) => m.p1 === playerId || m.p2 === playerId));
}

export function currentRound(draft: Draft): Round | null {
  return draft.rounds[draft.rounds.length - 1] ?? null;
}

export function roundComplete(round: Round): boolean {
  return round.matches.every((m) => m.result !== null);
}

/** Every result is in and the round has been confirmed. */
export function roundConfirmed(round: Round): boolean {
  return round.confirmed && roundComplete(round);
}

export function isFinished(draft: Draft): boolean {
  const last = currentRound(draft);
  return !!last && draft.rounds.length >= draft.totalRounds && roundConfirmed(last);
}

const unconfirm = (round: Round): Round => (round.confirmed ? { ...round, confirmed: false } : round);

export const ops = {
  rename: (d: Draft, name: string): Draft => touch({ ...d, name }),

  setTotalRounds: (d: Draft, n: number): Draft =>
    touch({ ...d, totalRounds: Math.max(Math.max(1, d.rounds.length), Math.min(20, Math.round(n))) }),

  setFirstRoundPairing: (d: Draft, mode: FirstRoundPairing): Draft => touch({ ...d, firstRoundPairing: mode }),

  addPlayer: (d: Draft, name: string): Draft => {
    const trimmed = name.trim();
    if (!trimmed) return d;
    const players = [...d.players, { id: uid(), name: trimmed, dropped: false }];
    // Keep the round count tracking the recommendation until the draft starts.
    const totalRounds = d.rounds.length ? d.totalRounds : recommendedRounds(players.length);
    return touch({ ...d, players, totalRounds });
  },

  renamePlayer: (d: Draft, id: string, name: string): Draft => {
    const trimmed = name.trim();
    if (!trimmed) return d;
    return touch({ ...d, players: d.players.map((p) => (p.id === id ? { ...p, name: trimmed } : p)) });
  },

  /** Deletes a player who hasn't played; otherwise they should be dropped instead. */
  removePlayer: (d: Draft, id: string): Draft => {
    if (playerHasMatches(d, id)) return d;
    const players = d.players.filter((p) => p.id !== id);
    const totalRounds = d.rounds.length ? d.totalRounds : recommendedRounds(players.length);
    return touch({ ...d, players, totalRounds });
  },

  setDropped: (d: Draft, id: string, dropped: boolean): Draft =>
    touch({ ...d, players: d.players.map((p) => (p.id === id ? { ...p, dropped } : p)) }),

  movePlayer: (d: Draft, id: string, delta: number): Draft => {
    const from = d.players.findIndex((p) => p.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= d.players.length) return d;
    const players = [...d.players];
    const [p] = players.splice(from, 1);
    players.splice(to, 0, p!);
    return touch({ ...d, players });
  },

  shuffleSeats: (d: Draft, rng?: Rng): Draft => touch({ ...d, players: shuffle(d.players, rng) }),

  startNextRound: (d: Draft, rng?: Rng): Draft => {
    const last = currentRound(d);
    if (last && !roundConfirmed(last)) return d;
    const round = buildNextRound(d, rng);
    const totalRounds = Math.max(d.totalRounds, round.number);
    return touch({ ...d, totalRounds, rounds: [...d.rounds, round] });
  },

  confirmRound: (d: Draft, roundNumber: number): Draft => {
    const round = d.rounds.find((r) => r.number === roundNumber);
    if (!round || !roundComplete(round) || round.confirmed) return d;
    return touch({
      ...d,
      rounds: d.rounds.map((r) => (r.number === roundNumber ? { ...r, confirmed: true } : r)),
    });
  },

  reroll: (d: Draft, roundNumber: number, rng?: Rng): Draft => {
    const round = { ...rerollRound(d, roundNumber, rng), confirmed: false };
    return touch({ ...d, rounds: d.rounds.map((r) => (r.number === roundNumber ? round : r)) });
  },

  deleteLastRound: (d: Draft): Draft => touch({ ...d, rounds: d.rounds.slice(0, -1) }),

  setResult: (d: Draft, roundNumber: number, matchId: string, result: MatchResult | null): Draft =>
    touch({
      ...d,
      rounds: d.rounds.map((r) =>
        r.number !== roundNumber
          ? r
          : unconfirm({
              ...r,
              matches: r.matches.map((m) => (m.id === matchId && m.p2 !== null ? { ...m, result } : m)),
            }),
      ),
    }),

  /** Swaps two players' seats within a round's pairings (manual pairing fix). Clears affected results. */
  swapInRound: (d: Draft, roundNumber: number, a: string, b: string): Draft => {
    if (a === b) return d;
    const swap = (id: string | null) => (id === a ? b : id === b ? a : id);
    return touch({
      ...d,
      rounds: d.rounds.map((r) => {
        if (r.number !== roundNumber) return r;
        const matches = r.matches.map((m) => {
          const touched = [m.p1, m.p2].includes(a) || [m.p1, m.p2].includes(b);
          if (!touched) return m;
          const p1 = swap(m.p1)!;
          const p2 = swap(m.p2);
          return { ...m, p1, p2, result: p2 === null ? { p1Wins: 2, p2Wins: 0, draws: 0 } : null };
        });
        return unconfirm({ ...r, matches });
      }),
    });
  },
};
