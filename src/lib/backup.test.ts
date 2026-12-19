import { describe, expect, it } from 'vitest';
import { BackupError, decodeShareCode, encodeShareCode, parseAnyBackup, parseBackup, serializeBackup, standingsCsv } from './backup';
import { createDraft, ops } from './draft';
import { mulberry32 } from './util';

function sampleDraft() {
  const rng = mulberry32(1);
  let d = createDraft('Friday "Cube", night');
  for (const n of ['Ana', 'Ben', 'Cy', 'Dee', 'Eve']) d = ops.addPlayer(d, n);
  d = ops.startNextRound(d, rng);
  const m = d.rounds[0]!.matches.find((x) => x.p2)!;
  d = ops.setResult(d, 1, m.id, { p1Wins: 2, p2Wins: 0, draws: 1 });
  return d;
}

describe('backup', () => {
  it('round-trips through JSON exactly (apart from updatedAt)', () => {
    const d = sampleDraft();
    const back = parseBackup(serializeBackup(d));
    expect({ ...back, updatedAt: '' }).toEqual({ ...d, updatedAt: '' });
  });

  it('round-trips through a compressed share code', async () => {
    const d = sampleDraft();
    const code = await encodeShareCode(d);
    expect(code).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = await decodeShareCode(code);
    expect(back.rounds).toEqual(d.rounds);
    const viaLink = await parseAnyBackup(`https://example.com/app/#backup=${code}`);
    expect(viaLink.players).toEqual(d.players);
  });

  it('rejects garbage with a friendly error', async () => {
    expect(() => parseBackup('nope')).toThrow(BackupError);
    expect(() => parseBackup('{"players": [{"id": 1}]}')).toThrow(/Player #1/);
    expect(() =>
      parseBackup(JSON.stringify({ players: [{ id: 'a', name: 'A' }], rounds: [{ matches: [{ p1: 'z', p2: null }] }] })),
    ).toThrow(/unknown player/);
    await expect(parseAnyBackup('!!!')).rejects.toThrow(BackupError);
  });

  it('treats a finished round from an older backup as confirmed', () => {
    const raw = JSON.parse(serializeBackup(sampleDraft())) as { draft: { rounds: Array<{ confirmed?: boolean }> } };
    delete raw.draft.rounds[0]!.confirmed;
    // sampleDraft only reports one match, so an unfinished older round stays open.
    expect(parseBackup(JSON.stringify(raw)).rounds[0]!.confirmed).toBe(false);

    let d = sampleDraft();
    for (const m of d.rounds[0]!.matches) {
      if (m.p2) d = ops.setResult(d, 1, m.id, { p1Wins: 2, p2Wins: 0, draws: 0 });
    }
    const finished = JSON.parse(serializeBackup(d)) as { draft: { rounds: Array<{ confirmed?: boolean }> } };
    delete finished.draft.rounds[0]!.confirmed;
    expect(parseBackup(JSON.stringify(finished)).rounds[0]!.confirmed).toBe(true);
  });

  it('exports standings as CSV with escaping', () => {
    const csv = standingsCsv(sampleDraft());
    const lines = csv.split('\n');
    expect(lines[0]).toContain('OMW%');
    expect(lines).toHaveLength(6);
  });
});
