import { useRef, useState } from 'react';
import {
  BackupError,
  backupFileName,
  encodeShareCode,
  parseAnyBackup,
  serializeBackup,
  standingsCsv,
} from '../lib/backup';
import { createDraft } from '../lib/draft';
import type { Draft } from '../lib/types';
import { Icon, Sheet } from './Sheet';

interface Props {
  open: boolean;
  draft: Draft;
  onClose: () => void;
  onImport: (d: Draft) => void;
  onNew: (d: Draft) => void;
  notify: (msg: string) => void;
}

function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Fallback for older iOS / non-secure contexts.
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}

export function shareLink(code: string): string {
  return `${location.origin}${location.pathname}#backup=${code}`;
}

export function BackupSheet({ open, draft, onClose, onImport, onNew, notify }: Props) {
  const [paste, setPaste] = useState('');
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const doImport = async (text: string) => {
    setError(null);
    try {
      const d = await parseAnyBackup(text);
      const label = `"${d.name}" — ${d.players.length} players, ${d.rounds.length} round${d.rounds.length === 1 ? '' : 's'}`;
      if (draft.players.length && !confirm(`Replace the current draft with ${label}?\n\nYou can undo this.`)) return;
      onImport(d);
      setPaste('');
      onClose();
      notify(`Imported ${label}.`);
    } catch (e) {
      setError(e instanceof BackupError ? e.message : 'Could not import that backup.');
    }
  };

  const canShareFiles = typeof navigator !== 'undefined' && 'canShare' in navigator;

  return (
    <Sheet open={open} title="Backup or Restart" onClose={onClose}>
      <h3 className="sheet-section">Save a backup</h3>
      <p className="muted small">
        Everything autosaves on this device. Make a backup to move the draft to another phone or keep it safe — it
        restores players, seating, every round, and all results.
      </p>
      <div className="action-grid">
        <button
          className="action"
          onClick={async () => {
            const ok = await copy(shareLink(await encodeShareCode(draft)));
            notify(ok ? 'Backup link copied. Open it on any device to restore.' : 'Copy failed.');
          }}
        >
          <Icon name="link" />
          <span>Copy backup link</span>
        </button>
        <button
          className="action"
          onClick={() => {
            download(backupFileName(draft), serializeBackup(draft), 'application/json');
            notify('Backup file downloaded.');
          }}
        >
          <Icon name="save" />
          <span>Download file</span>
        </button>
        {canShareFiles && (
          <button
            className="action"
            onClick={async () => {
              const file = new File([serializeBackup(draft)], backupFileName(draft), { type: 'application/json' });
              try {
                if (navigator.canShare?.({ files: [file] })) {
                  await navigator.share({ files: [file], title: draft.name });
                } else {
                  await navigator.share({ title: draft.name, url: shareLink(await encodeShareCode(draft)) });
                }
              } catch {
                // User cancelled the share sheet.
              }
            }}
          >
            <Icon name="share" />
            <span>Share…</span>
          </button>
        )}
        <button
          className="action"
          onClick={async () => {
            const ok = await copy(serializeBackup(draft));
            notify(ok ? 'Backup JSON copied.' : 'Copy failed.');
          }}
        >
          <Icon name="copy" />
          <span>Copy as text</span>
        </button>
        <button
          className="action"
          onClick={() => {
            download(backupFileName(draft).replace(/\.json$/, '-standings.csv'), standingsCsv(draft), 'text/csv');
            notify('Standings CSV downloaded.');
          }}
        >
          <Icon name="table" />
          <span>Standings CSV</span>
        </button>
      </div>

      <h3 className="sheet-section">Restore</h3>
      <textarea
        className="input textarea"
        value={paste}
        onChange={(e) => {
          setPaste(e.target.value);
          setError(null);
        }}
        placeholder="Paste a backup link, code, or JSON"
        rows={3}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
      />
      {error && <p className="error-text small">{error}</p>}
      <div className="sheet-actions">
        <button className="btn ghost" onClick={() => fileRef.current?.click()}>
          <Icon name="upload" /> Open file
        </button>
        <button className="btn primary grow" disabled={!paste.trim()} onClick={() => doImport(paste)}>
          Restore
        </button>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json,text/plain"
        hidden
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) await doImport(await file.text());
        }}
      />

      <h3 className="sheet-section">Start over</h3>
      <button
        className="btn ghost danger full"
        onClick={() => {
          if (!confirm('Start a new draft? The current one will be cleared (you can undo right after).')) return;
          onNew(createDraft());
          onClose();
        }}
      >
        <Icon name="trash" /> New draft
      </button>
    </Sheet>
  );
}
