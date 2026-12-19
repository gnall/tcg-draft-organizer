import type { Draft, MatchResult, Player } from './types';

/**
 * Scoring and tiebreakers follow the Magic: The Gathering Tournament Rules (Appendix C),
 * which most TCG organizers (Pokémon, Lorcana, One Piece, Flesh and Blood, etc.) mirror:
 *   match win = 3 pts, match draw = 1 pt; game win = 3 pts, game draw = 1 pt
 *   1. Match points  2. Opponents' match-win %  3. Game-win %  4. Opponents' game-win %
 * Percentages are floored at 33% so one bad opponent can't tank your tiebreakers, and
 * byes count as a 2-0 win but are left out of opponent averages.
 */
export const MATCH_WIN_POINTS = 3;
export const MATCH_DRAW_POINTS = 1;
export const GAME_WIN_POINTS = 3;
export const GAME_DRAW_POINTS = 1;
export const PCT_FLOOR = 1 / 3;
const EPS = 1e-9;

export type Outcome = 'W' | 'L' | 'D' | 'BYE';

export interface HistoryEntry {
  round: number;
  opponentId: string | null;
  /** From this player's perspective. */
  wins: number;
  losses: number;
  draws: number;
  outcome: Outcome;
}

export interface PlayerStats {
  player: Player;
  seat: number;
  rank: number;
  matchPoints: number;
  matchWins: number;
  matchLosses: number;
  matchDraws: number;
  byes: number;
  matchesPlayed: number;
  gameWins: number;
  gameLosses: number;
  gameDraws: number;
  gamesPlayed: number;
  gamePoints: number;
  /** Match-win %, floored at 33%. */
  mwp: number;
  /** Game-win %, floored at 33%. */
  gwp: number;
  /** null when the player has had no real opponents yet. */
  omw: number | null;
  ogw: number | null;
  opponents: string[];
  history: HistoryEntry[];
}

export function matchOutcome(r: MatchResult): 'p1' | 'p2' | 'draw' {
  if (r.p1Wins > r.p2Wins) return 'p1';
  if (r.p2Wins > r.p1Wins) return 'p2';
  return 'draw';
}

export function computeStandings(draft: Draft, throughRound?: number): PlayerStats[] {
  const stats = new Map<string, PlayerStats>();
  draft.players.forEach((player, seat) => {
    stats.set(player.id, {
      player,
      seat,
      rank: 0,
      matchPoints: 0,
      matchWins: 0,
      matchLosses: 0,
      matchDraws: 0,
      byes: 0,
      matchesPlayed: 0,
      gameWins: 0,
      gameLosses: 0,
      gameDraws: 0,
      gamesPlayed: 0,
      gamePoints: 0,
      mwp: 0,
      gwp: 0,
      omw: null,
      ogw: null,
      opponents: [],
      history: [],
    });
  });

  const record = (s: PlayerStats, round: number, opp: string | null, w: number, l: number, d: number) => {
    let outcome: Outcome;
    if (opp === null) outcome = 'BYE';
    else if (w > l) outcome = 'W';
    else if (l > w) outcome = 'L';
    else outcome = 'D';

    s.matchesPlayed += 1;
    if (outcome === 'W' || outcome === 'BYE') {
      s.matchWins += 1;
      s.matchPoints += MATCH_WIN_POINTS;
    } else if (outcome === 'L') {
      s.matchLosses += 1;
    } else {
      s.matchDraws += 1;
      s.matchPoints += MATCH_DRAW_POINTS;
    }
    if (outcome === 'BYE') s.byes += 1;
    else s.opponents.push(opp!);

    s.gameWins += w;
    s.gameLosses += l;
    s.gameDraws += d;
    s.gamesPlayed += w + l + d;
    s.gamePoints += w * GAME_WIN_POINTS + d * GAME_DRAW_POINTS;
    s.history.push({ round, opponentId: opp, wins: w, losses: l, draws: d, outcome });
  };

  for (const round of draft.rounds) {
    if (throughRound !== undefined && round.number > throughRound) break;
    for (const m of round.matches) {
      const s1 = stats.get(m.p1);
      if (!s1) continue;
      if (m.p2 === null) {
        record(s1, round.number, null, 2, 0, 0);
        continue;
      }
      const s2 = stats.get(m.p2);
      if (!s2 || !m.result) continue;
      const { p1Wins, p2Wins, draws } = m.result;
      record(s1, round.number, m.p2, p1Wins, p2Wins, draws);
      record(s2, round.number, m.p1, p2Wins, p1Wins, draws);
    }
  }

  for (const s of stats.values()) {
    s.mwp = s.matchesPlayed ? Math.max(PCT_FLOOR, s.matchPoints / (MATCH_WIN_POINTS * s.matchesPlayed)) : 0;
    s.gwp = s.gamesPlayed ? Math.max(PCT_FLOOR, s.gamePoints / (GAME_WIN_POINTS * s.gamesPlayed)) : 0;
  }
  for (const s of stats.values()) {
    const opps = s.opponents.map((id) => stats.get(id)).filter((o): o is PlayerStats => !!o);
    if (opps.length) {
      s.omw = opps.reduce((sum, o) => sum + o.mwp, 0) / opps.length;
      s.ogw = opps.reduce((sum, o) => sum + o.gwp, 0) / opps.length;
    }
  }

  const list = [...stats.values()].sort(compareStats);
  list.forEach((s, i) => {
    const prev = list[i - 1];
    s.rank = prev && compareStats(prev, s, false) === 0 ? prev.rank : i + 1;
  });
  return list;
}

/** Sorts best-first. With `withFallback`, exact ties fall back to name so the order is stable. */
export function compareStats(a: PlayerStats, b: PlayerStats, withFallback = true): number {
  const keys: Array<[number, number]> = [
    [a.matchPoints, b.matchPoints],
    [a.omw ?? 0, b.omw ?? 0],
    [a.gwp, b.gwp],
    [a.ogw ?? 0, b.ogw ?? 0],
  ];
  for (const [x, y] of keys) {
    if (Math.abs(x - y) > EPS) return y - x;
  }
  return withFallback ? a.player.name.localeCompare(b.player.name) : 0;
}

export function recordString(s: Pick<PlayerStats, 'matchWins' | 'matchLosses' | 'matchDraws'>): string {
  return s.matchDraws
    ? `${s.matchWins}-${s.matchLosses}-${s.matchDraws}`
    : `${s.matchWins}-${s.matchLosses}`;
}

export interface DraftSummary {
  matchesPlayed: number;
  gamesPlayed: number;
  sweeps: number;
  threeGameMatches: number;
  drawnMatches: number;
  drawnGames: number;
  byes: number;
  undefeated: PlayerStats[];
  bestGameWinRate: PlayerStats | null;
  mostGameWins: PlayerStats | null;
  toughestSchedule: PlayerStats | null;
}

export function summarize(draft: Draft, standings: PlayerStats[]): DraftSummary {
  let matchesPlayed = 0;
  let gamesPlayed = 0;
  let sweeps = 0;
  let threeGameMatches = 0;
  let drawnMatches = 0;
  let drawnGames = 0;
  let byes = 0;
  for (const round of draft.rounds) {
    for (const m of round.matches) {
      if (m.p2 === null) {
        byes += 1;
        continue;
      }
      if (!m.result) continue;
      const { p1Wins, p2Wins, draws } = m.result;
      matchesPlayed += 1;
      gamesPlayed += p1Wins + p2Wins + draws;
      drawnGames += draws;
      if (matchOutcome(m.result) === 'draw') drawnMatches += 1;
      else if (Math.min(p1Wins, p2Wins) === 0 && draws === 0) sweeps += 1;
      if (p1Wins + p2Wins + draws >= 3) threeGameMatches += 1;
    }
  }
  const played = standings.filter((s) => s.gamesPlayed > 0);
  const maxBy = (fn: (s: PlayerStats) => number) =>
    played.reduce<PlayerStats | null>((best, s) => (!best || fn(s) > fn(best) + EPS ? s : best), null);
  return {
    matchesPlayed,
    gamesPlayed,
    sweeps,
    threeGameMatches,
    drawnMatches,
    drawnGames,
    byes,
    undefeated: standings.filter((s) => s.matchesPlayed > 0 && s.matchLosses === 0 && s.matchDraws === 0),
    bestGameWinRate: maxBy((s) => s.gameWins / Math.max(1, s.gamesPlayed)),
    mostGameWins: maxBy((s) => s.gameWins),
    toughestSchedule: maxBy((s) => s.omw ?? 0),
  };
}
