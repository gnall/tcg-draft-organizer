import { describe, expect, it } from 'vitest';
import { createDraft, ops } from './draft';
import { pairFirstRound, pairSwiss, rematchIds } from './pairing';
import { computeStandings } from './standings';
import type { Draft } from './types';
import { mulberry32, type Rng } from './util';

function withPlayers(n: number): Draft {
  let d = createDraft('t');
  for (let i = 0; i < n; i++) d = ops.addPlayer(d, `P${i + 1}`);
  return d;
}

/** Plays out the current round with random (but valid) results. */
function playRound(d: Draft, rng: Rng): Draft {
  const round = d.rounds[d.rounds.length - 1]!;
  for (const m of round.matches) {
    if (!m.p2) continue;
    const roll = rng();
    const result = roll < 0.45 ? { p1Wins: 2, p2Wins: rng() < 0.5 ? 0 : 1, draws: 0 }
      : roll < 0.9 ? { p1Wins: rng() < 0.5 ? 0 : 1, p2Wins: 2, draws: 0 }
      : { p1Wins: 1, p2Wins: 1, draws: 0 };
    d = ops.setResult(d, round.number, m.id, result);
  }
  return ops.confirmRound(d, round.number);
}

function allPairs(d: Draft): string[] {
  return d.rounds.flatMap((r) => r.matches.filter((m) => m.p2).map((m) => [m.p1, m.p2!].sort().join('|')));
}

describe('first round', () => {
  it('pairs across the table by seat', () => {
    const players = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => ({ id, name: id, dropped: false }));
    expect(pairFirstRound(players, 'across', mulberry32(1))).toEqual([
      ['a', 'e'],
      ['b', 'f'],
      ['c', 'g'],
      ['d', 'h'],
    ]);
    expect(pairFirstRound(players, 'adjacent', mulberry32(1))[0]).toEqual(['a', 'b']);
  });

  it('gives exactly one bye with an odd count', () => {
    const players = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id, name: id, dropped: false }));
    const pairs = pairFirstRound(players, 'across', mulberry32(3));
    expect(pairs.filter((p) => p[1] === null)).toHaveLength(1);
    expect(new Set(pairs.flat().filter(Boolean)).size).toBe(5);
  });
});

describe('swiss pairing', () => {
  it.each([4, 6, 7, 8, 9, 12, 16])('never forces rematches across a %i-player draft', (n) => {
    for (let seed = 1; seed <= 25; seed++) {
      const rng = mulberry32(seed * 97 + n);
      let d = withPlayers(n);
      const rounds = Math.min(n - 1, Math.ceil(Math.log2(n)) + (n >= 8 ? 1 : 0));
      d = ops.setTotalRounds(d, rounds);
      for (let r = 0; r < rounds; r++) {
        d = ops.startNextRound(d, rng);
        const round = d.rounds[r]!;
        const ids = round.matches.flatMap((m) => [m.p1, m.p2]).filter(Boolean);
        expect(new Set(ids).size).toBe(n);
        expect(round.matches.filter((m) => m.p2 === null).length).toBe(n % 2);
        expect(rematchIds(d, round).size).toBe(0);
        d = playRound(d, rng);
      }
      const pairs = allPairs(d);
      expect(new Set(pairs).size).toBe(pairs.length);
    }
  });

  it('pairs players with equal records together when possible', () => {
    const rng = mulberry32(42);
    let d = withPlayers(8);
    d = ops.startNextRound(d, rng);
    d = playRound(d, rng);
    d = ops.startNextRound(d, rng);
    const pts = new Map(computeStandings(d, 1).map((s) => [s.player.id, s.matchPoints]));
    for (const m of d.rounds[1]!.matches) {
      expect(pts.get(m.p1)).toBe(pts.get(m.p2!));
    }
  });

  it('gives the bye to the lowest-ranked player and never twice', () => {
    const rng = mulberry32(7);
    let d = withPlayers(5);
    d = ops.setTotalRounds(d, 4);
    const byes = new Set<string>();
    for (let r = 0; r < 4; r++) {
      d = ops.startNextRound(d, rng);
      const round = d.rounds[r]!;
      const bye = round.matches.find((m) => m.p2 === null)!.p1;
      expect(byes.has(bye)).toBe(false);
      byes.add(bye);
      if (r > 0) {
        const standings = computeStandings(d, r);
        const byeStats = standings.find((s) => s.player.id === bye)!;
        const eligible = standings.filter((s) => s.byes === 0 && !byes.has(s.player.id) || s.player.id === bye);
        const minPts = Math.min(...eligible.map((s) => s.matchPoints));
        expect(byeStats.matchPoints).toBe(minPts);
      }
      d = playRound(d, rng);
    }
  });

  it('skips dropped players', () => {
    const rng = mulberry32(5);
    let d = withPlayers(8);
    d = ops.startNextRound(d, rng);
    d = playRound(d, rng);
    d = ops.setDropped(d, d.players[0]!.id, true);
    d = ops.startNextRound(d, rng);
    const ids = d.rounds[1]!.matches.flatMap((m) => [m.p1, m.p2]);
    expect(ids).not.toContain(d.players[0]!.id);
    expect(d.rounds[1]!.matches.some((m) => m.p2 === null)).toBe(true);
  });

  it('reroll produces different pairings when an equally good option exists', () => {
    const rng = mulberry32(11);
    let d = withPlayers(8);
    d = ops.startNextRound(d, rng);
    d = playRound(d, rng);
    d = ops.startNextRound(d, rng);
    const before = d.rounds[1]!.matches.map((m) => [m.p1, m.p2].sort().join('|')).sort();
    d = ops.reroll(d, 2, rng);
    const after = d.rounds[1]!.matches.map((m) => [m.p1, m.p2].sort().join('|')).sort();
    expect(after).not.toEqual(before);
    expect(rematchIds(d, d.rounds[1]!).size).toBe(0);
  });

  it('handles large events with the fallback matcher', () => {
    const rng = mulberry32(99);
    let d = withPlayers(32);
    for (let r = 0; r < 5; r++) {
      d = ops.startNextRound(d, rng);
      expect(rematchIds(d, d.rounds[r]!).size).toBe(0);
      d = playRound(d, rng);
    }
    expect(pairSwiss(d, { rng }).length).toBe(16);
  });
});
