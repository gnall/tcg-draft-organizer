import { describe, expect, it } from 'vitest';
import { computeStandings, recordString, summarize } from './standings';
import type { Draft, Match } from './types';

const P = (id: string) => ({ id, name: id.toUpperCase(), dropped: false });
const M = (p1: string, p2: string | null, r?: [number, number, number?]): Match => ({
  id: `${p1}-${p2}`,
  table: 1,
  p1,
  p2,
  result: p2 === null ? { p1Wins: 2, p2Wins: 0, draws: 0 } : r ? { p1Wins: r[0], p2Wins: r[1], draws: r[2] ?? 0 } : null,
});

function draft(players: string[], rounds: Match[][]): Draft {
  return {
    id: 'd',
    name: 'Test',
    createdAt: '',
    updatedAt: '',
    totalRounds: rounds.length,
    firstRoundPairing: 'across',
    players: players.map(P),
    rounds: rounds.map((matches, i) => ({ number: i + 1, matches, confirmed: false })),
  };
}

describe('computeStandings', () => {
  it('scores matches and games with MTR points', () => {
    const d = draft(['a', 'b'], [[M('a', 'b', [2, 1])]]);
    const [a, b] = computeStandings(d);
    expect(a!.player.id).toBe('a');
    expect(a!.matchPoints).toBe(3);
    expect(a!.gameWins).toBe(2);
    expect(a!.gwp).toBeCloseTo(2 / 3);
    expect(b!.matchPoints).toBe(0);
    expect(b!.gwp).toBeCloseTo(1 / 3);
  });

  it('handles draws including drawn games like 2-0-1 and 1-1', () => {
    const d = draft(['a', 'b', 'c', 'd'], [[M('a', 'b', [1, 1]), M('c', 'd', [2, 0, 1])]]);
    const s = Object.fromEntries(computeStandings(d).map((x) => [x.player.id, x]));
    expect(s.a!.matchPoints).toBe(1);
    expect(s.a!.matchDraws).toBe(1);
    expect(recordString(s.a!)).toBe('0-0-1');
    expect(s.c!.matchPoints).toBe(3);
    // 2 wins + 1 drawn game = 7 game points out of 9
    expect(s.c!.gwp).toBeCloseTo(7 / 9);
    expect(s.d!.gameDraws).toBe(1);
  });

  it('floors percentages at 33% and excludes byes from opponent averages', () => {
    const d = draft(
      ['a', 'b', 'c'],
      [
        [M('a', 'b', [2, 0]), M('c', null)],
        [M('c', 'a', [2, 0]), M('b', null)],
      ],
    );
    const s = Object.fromEntries(computeStandings(d).map((x) => [x.player.id, x]));
    expect(s.b!.byes).toBe(1);
    expect(s.b!.opponents).toEqual(['a']);
    expect(s.c!.mwp).toBe(1);
    // a: 1-1 => MWP 0.5; c's only real opponent is a.
    expect(s.c!.omw).toBeCloseTo(0.5);
    // b lost to a 0-2: GWP would be 0 but floors at 1/3
    const d2 = draft(['a', 'b'], [[M('a', 'b', [2, 0])]]);
    const b2 = computeStandings(d2).find((x) => x.player.id === 'b')!;
    expect(b2.gwp).toBeCloseTo(1 / 3);
  });

  it('ranks by points, then OMW, then GW, then OGW, and shares rank on full ties', () => {
    // a and c both 1-0; a beat b who later won, c beat d who later lost => a has better OMW.
    const d = draft(
      ['a', 'b', 'c', 'd', 'e', 'f'],
      [
        [M('a', 'b', [2, 0]), M('c', 'd', [2, 0]), M('e', 'f', [2, 0])],
        [M('b', 'f', [2, 0]), M('d', 'e', [0, 2])],
      ],
    );
    const order = computeStandings(d, 2).map((x) => x.player.id);
    expect(order[0]).toBe('e');
    expect(order.indexOf('a')).toBeLessThan(order.indexOf('c'));

    const tie = draft(['a', 'b', 'c', 'd'], [[M('a', 'b', [2, 0]), M('c', 'd', [2, 0])]]);
    const st = computeStandings(tie);
    expect(st[0]!.rank).toBe(1);
    expect(st[1]!.rank).toBe(1);
    expect(st[2]!.rank).toBe(3);
  });

  it('ignores matches without results', () => {
    const d = draft(['a', 'b'], [[M('a', 'b')]]);
    expect(computeStandings(d).every((s) => s.matchesPlayed === 0)).toBe(true);
  });

  it('summarizes the event', () => {
    const d = draft(['a', 'b', 'c', 'd'], [[M('a', 'b', [2, 1]), M('c', 'd', [2, 0])]]);
    const sum = summarize(d, computeStandings(d));
    expect(sum.matchesPlayed).toBe(2);
    expect(sum.gamesPlayed).toBe(5);
    expect(sum.sweeps).toBe(1);
    expect(sum.threeGameMatches).toBe(1);
    expect(sum.undefeated.map((s) => s.player.id).sort()).toEqual(['a', 'c']);
  });
});
