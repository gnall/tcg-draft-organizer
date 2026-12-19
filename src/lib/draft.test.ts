import { describe, expect, it } from 'vitest';
import { createDraft, isFinished, ops, roundConfirmed } from './draft';
import { mulberry32 } from './util';

function eight() {
  let d = createDraft('t');
  for (const n of ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H']) d = ops.addPlayer(d, n);
  return d;
}

describe('draft operations', () => {
  it('tracks the recommended round count until the draft starts', () => {
    let d = eight();
    expect(d.totalRounds).toBe(3);
    d = ops.addPlayer(d, 'I');
    expect(d.totalRounds).toBe(4);
    d = ops.startNextRound(d, mulberry32(1));
    d = ops.addPlayer(d, 'Late');
    expect(d.totalRounds).toBe(4);
  });

  it('reorders seats', () => {
    let d = eight();
    const a = d.players[0]!.id;
    d = ops.movePlayer(d, a, 1);
    expect(d.players[1]!.id).toBe(a);
    expect(ops.movePlayer(d, d.players[0]!.id, -1)).toBe(d);
  });

  it('only deletes players without matches; others are dropped', () => {
    let d = ops.startNextRound(eight(), mulberry32(2));
    const id = d.players[0]!.id;
    expect(ops.removePlayer(d, id)).toBe(d);
    d = ops.setDropped(d, id, true);
    expect(d.players[0]!.dropped).toBe(true);
  });

  it('swaps two players between tables and clears affected results', () => {
    let d = ops.startNextRound(eight(), mulberry32(3));
    const [m1, m2, m3] = d.rounds[0]!.matches;
    d = ops.setResult(d, 1, m1!.id, { p1Wins: 2, p2Wins: 0, draws: 0 });
    d = ops.setResult(d, 1, m3!.id, { p1Wins: 2, p2Wins: 0, draws: 0 });
    d = ops.swapInRound(d, 1, m1!.p1, m2!.p2!);
    const [n1, n2, n3] = d.rounds[0]!.matches;
    expect(n1!.p1).toBe(m2!.p2);
    expect(n2!.p2).toBe(m1!.p1);
    expect(n1!.result).toBeNull();
    expect(n3!.result).not.toBeNull();
  });

  it('knows when the draft is finished and allows extra rounds', () => {
    const rng = mulberry32(4);
    let d = eight();
    for (let r = 1; r <= 3; r++) {
      d = ops.startNextRound(d, rng);
      for (const m of d.rounds[r - 1]!.matches) d = ops.setResult(d, r, m.id, { p1Wins: 2, p2Wins: 1, draws: 0 });
      expect(isFinished(d)).toBe(false);
      d = ops.confirmRound(d, r);
    }
    expect(isFinished(d)).toBe(true);
    d = ops.startNextRound(d, rng);
    expect(d.totalRounds).toBe(4);
    expect(isFinished(d)).toBe(false);
  });

  it('will not pair the next round until results are confirmed', () => {
    const rng = mulberry32(8);
    let d = ops.startNextRound(eight(), rng);
    for (const m of d.rounds[0]!.matches) d = ops.setResult(d, 1, m.id, { p1Wins: 2, p2Wins: 0, draws: 0 });
    expect(roundConfirmed(d.rounds[0]!)).toBe(false);
    expect(ops.startNextRound(d, rng)).toBe(d);

    d = ops.confirmRound(d, 1);
    expect(d.rounds[0]!.confirmed).toBe(true);
    d = ops.startNextRound(d, rng);
    expect(d.rounds).toHaveLength(2);

    const match = d.rounds[0]!.matches.find((m) => m.p2)!;
    d = ops.setResult(d, 1, match.id, { p1Wins: 0, p2Wins: 2, draws: 0 });
    expect(d.rounds[0]!.confirmed).toBe(false);
  });

  it('never lets total rounds drop below rounds already played', () => {
    let d = ops.startNextRound(eight(), mulberry32(5));
    for (const m of d.rounds[0]!.matches) d = ops.setResult(d, 1, m.id, { p1Wins: 2, p2Wins: 0, draws: 0 });
    d = ops.confirmRound(d, 1);
    d = ops.startNextRound(d, mulberry32(6));
    expect(ops.setTotalRounds(d, 1).totalRounds).toBe(2);
  });
});
