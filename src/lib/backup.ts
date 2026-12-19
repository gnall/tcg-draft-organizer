import { computeStandings, recordString } from './standings';
import type { Draft, FirstRoundPairing, Match, Player, Round } from './types';

export const BACKUP_APP = 'tcg-draft-organizer';
export const BACKUP_VERSION = 1;

export interface BackupFile {
  app: typeof BACKUP_APP;
  version: number;
  exportedAt: string;
  draft: Draft;
}

export function toBackup(draft: Draft): BackupFile {
  return { app: BACKUP_APP, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), draft };
}

export function serializeBackup(draft: Draft): string {
  return JSON.stringify(toBackup(draft), null, 2);
}

export function backupFileName(draft: Draft): string {
  const slug = draft.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'draft';
  const done = draft.rounds.length;
  return `${slug}-round-${done}.json`;
}

export class BackupError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const nonNegInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Parses JSON text (a backup file, or a bare draft object) into a validated Draft. */
export function parseBackup(text: string): Draft {
  let data: unknown;
  try {
    data = JSON.parse(text.trim());
  } catch {
    throw new BackupError("That doesn't look like a backup — it isn't valid JSON.");
  }
  const raw = isObj(data) && isObj(data.draft) ? data.draft : data;
  if (isObj(data) && typeof data.version === 'number' && data.version > BACKUP_VERSION) {
    throw new BackupError('This backup was made by a newer version of the app. Refresh and try again.');
  }
  return validateDraft(raw);
}

export function validateDraft(raw: unknown): Draft {
  if (!isObj(raw)) throw new BackupError('Backup is missing the draft data.');
  if (!Array.isArray(raw.players)) throw new BackupError('Backup is missing the player list.');

  const players: Player[] = raw.players.map((p, i) => {
    if (!isObj(p) || typeof p.id !== 'string' || typeof p.name !== 'string') {
      throw new BackupError(`Player #${i + 1} is malformed.`);
    }
    return { id: p.id, name: p.name, dropped: p.dropped === true };
  });
  const ids = new Set(players.map((p) => p.id));
  if (ids.size !== players.length) throw new BackupError('Backup has duplicate player ids.');

  const roundsRaw = Array.isArray(raw.rounds) ? raw.rounds : [];
  const rounds: Round[] = roundsRaw.map((r, ri) => {
    if (!isObj(r) || !Array.isArray(r.matches)) throw new BackupError(`Round ${ri + 1} is malformed.`);
    const matches: Match[] = r.matches.map((m, mi) => {
      const where = `Round ${ri + 1}, match ${mi + 1}`;
      if (!isObj(m) || typeof m.p1 !== 'string' || !ids.has(m.p1)) throw new BackupError(`${where} has an unknown player.`);
      if (m.p2 !== null && (typeof m.p2 !== 'string' || !ids.has(m.p2))) {
        throw new BackupError(`${where} has an unknown opponent.`);
      }
      let result: Match['result'] = null;
      if (isObj(m.result)) {
        const { p1Wins, p2Wins, draws } = m.result;
        if (!nonNegInt(p1Wins) || !nonNegInt(p2Wins) || !nonNegInt(draws ?? 0)) {
          throw new BackupError(`${where} has an invalid result.`);
        }
        result = { p1Wins, p2Wins, draws: (draws as number | undefined) ?? 0 };
      }
      if (m.p2 === null) result = { p1Wins: 2, p2Wins: 0, draws: 0 };
      return {
        id: typeof m.id === 'string' ? m.id : `${ri}-${mi}`,
        table: nonNegInt(m.table) ? m.table : mi + 1,
        p1: m.p1,
        p2: m.p2 as string | null,
        result,
      };
    });
    // Older backups have no flag. A round that already has a later round was
    // accepted when that pairing was made; a finished last round stays finished.
    const confirmed =
      typeof r.confirmed === 'boolean' ? r.confirmed : ri < roundsRaw.length - 1 || matches.every((m) => m.result);
    return { number: ri + 1, matches, confirmed };
  });

  const modes: FirstRoundPairing[] = ['across', 'adjacent', 'random'];
  const now = new Date().toISOString();
  return {
    id: typeof raw.id === 'string' ? raw.id : `import-${Date.now()}`,
    name: typeof raw.name === 'string' && raw.name.trim() ? raw.name : 'Imported draft',
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : now,
    updatedAt: now,
    totalRounds: Math.max(rounds.length, nonNegInt(raw.totalRounds) && raw.totalRounds > 0 ? raw.totalRounds : 3),
    firstRoundPairing: modes.includes(raw.firstRoundPairing as FirstRoundPairing)
      ? (raw.firstRoundPairing as FirstRoundPairing)
      : 'across',
    players,
    rounds,
  };
}

const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function standingsCsv(draft: Draft): string {
  const rows: Array<Array<string | number>> = [
    ['Rank', 'Player', 'Record', 'Match Points', 'OMW%', 'GW%', 'OGW%', 'Games W-L-D', 'Dropped'],
  ];
  const pct = (v: number | null) => (v === null ? '' : (v * 100).toFixed(2));
  for (const s of computeStandings(draft)) {
    rows.push([
      s.rank,
      s.player.name,
      recordString(s),
      s.matchPoints,
      pct(s.omw),
      pct(s.matchesPlayed ? s.gwp : null),
      pct(s.ogw),
      `${s.gameWins}-${s.gameLosses}-${s.gameDraws}`,
      s.player.dropped ? 'yes' : '',
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\n');
}

/** Compact, URL-safe backup code (deflate + base64url) for sharing via text or link. */
export async function encodeShareCode(draft: Draft): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(toBackup(draft)));
  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of compressed) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function decodeShareCode(code: string): Promise<Draft> {
  try {
    const b64 = code.trim().replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    return parseBackup(await new Response(stream).text());
  } catch (e) {
    if (e instanceof BackupError) throw e;
    throw new BackupError("That backup code couldn't be read. Make sure you copied all of it.");
  }
}

/** Accepts either JSON or a share code. */
export async function parseAnyBackup(text: string): Promise<Draft> {
  const t = text.trim();
  if (!t) throw new BackupError('Paste a backup first.');
  if (t.startsWith('{')) return parseBackup(t);
  const hashMatch = t.match(/#backup=([A-Za-z0-9_-]+)/);
  return decodeShareCode(hashMatch ? hashMatch[1]! : t);
}
