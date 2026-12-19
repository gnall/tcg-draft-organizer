import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackupSheet } from './components/BackupSheet';
import { FinalResults } from './components/FinalResults';
import { PlayersPanel } from './components/PlayersPanel';
import { RoundPanel } from './components/RoundPanel';
import { RoundTimer } from './components/RoundTimer';
import { SetupPanel } from './components/SetupPanel';
import { Icon } from './components/Sheet';
import { Standings } from './components/Standings';
import { BackupError, decodeShareCode } from './lib/backup';
import { currentRound, isFinished, ops, roundComplete, roundConfirmed } from './lib/draft';
import { computeStandings } from './lib/standings';
import { useDraftStore } from './useDraftStore';

export default function App() {
  const { draft, apply, replace, undo, undoLabel } = useDraftStore();
  const [backupOpen, setBackupOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [viewRound, setViewRound] = useState(draft.rounds.length);
  const [editingName, setEditingName] = useState(false);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Follow the newest round whenever one is added or removed.
  useEffect(() => setViewRound(draft.rounds.length), [draft.rounds.length]);

  // Restore from a "#backup=..." link.
  useEffect(() => {
    const m = location.hash.match(/^#backup=([A-Za-z0-9_-]+)/);
    if (!m) return;
    history.replaceState(null, '', location.pathname + location.search);
    decodeShareCode(m[1]!)
      .then((d) => {
        const desc = `"${d.name}" (${d.players.length} players, ${d.rounds.length} rounds)`;
        if (confirm(`Restore ${desc} from this link?\n\nThis replaces the draft on this device (you can undo).`)) {
          replace('Restore from link', d);
          notify(`Restored ${desc}.`);
        }
      })
      .catch((e) => notify(e instanceof BackupError ? e.message : 'That backup link is broken.'));
  }, [replace, notify]);

  useEffect(() => {
    document.title = draft.players.length ? `${draft.name} · TCG Draft Organizer` : 'TCG Draft Organizer';
  }, [draft.name, draft.players.length]);

  const standings = useMemo(() => computeStandings(draft), [draft]);
  const names = useMemo(() => new Map(draft.players.map((p) => [p.id, p.name])), [draft.players]);
  const started = draft.rounds.length > 0;
  const finished = isFinished(draft);
  const latest = currentRound(draft);

  let status = 'Setup';
  if (finished) status = 'Complete';
  else if (latest) status = `Round ${latest.number} of ${draft.totalRounds}`;

  let standingsSubtitle = '';
  let progress = 0;
  if (latest) {
    const reported = latest.matches.filter((m) => m.result).length;
    progress = roundConfirmed(latest) ? latest.number : latest.number - 1 + reported / latest.matches.length;
    standingsSubtitle = roundConfirmed(latest)
      ? `After round ${latest.number}`
      : roundComplete(latest)
        ? `Round ${latest.number}: confirm results`
        : `Round ${latest.number}: ${reported}/${latest.matches.length} in`;
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <div className="logo" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <div className="brand-text">
            {editingName ? (
              <input
                className="name-input"
                defaultValue={draft.name}
                autoFocus
                onBlur={(e) => {
                  const v = e.target.value.trim();
                  if (v && v !== draft.name) apply('Rename draft', (d) => ops.rename(d, v));
                  setEditingName(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  if (e.key === 'Escape') setEditingName(false);
                }}
                aria-label="Draft name"
              />
            ) : (
              <button className="draft-name" onClick={() => setEditingName(true)} title="Rename draft">
                {draft.name}
              </button>
            )}
            <div className="status">
              <span className={`dot ${finished ? 'done' : started ? 'live' : ''}`} />
              {status}
              {started && ` · ${draft.players.filter((p) => !p.dropped).length} players`}
            </div>
          </div>
        </div>
        <div className="topbar-actions">
          <button
            className="icon-btn"
            onClick={() => {
              undo();
              if (undoLabel) notify(`Undid: ${undoLabel}`);
            }}
            disabled={!undoLabel}
            aria-label={undoLabel ? `Undo ${undoLabel}` : 'Undo'}
            title={undoLabel ? `Undo: ${undoLabel}` : 'Nothing to undo'}
          >
            <Icon name="undo" />
          </button>
          <button className="btn small primary-soft" onClick={() => setBackupOpen(true)}>
            <Icon name="save" size={18} /> Backup or Restart
          </button>
        </div>
      </header>

      {started && (
        <div className="progress" aria-hidden="true">
          <div
            className="progress-bar"
            style={{ width: `${Math.min(100, (progress / draft.totalRounds) * 100)}%` }}
          />
        </div>
      )}

      {started && !finished && latest && <RoundTimer draftId={draft.id} roundNumber={latest.number} />}

      <main className="content">
        {!started ? (
          <SetupPanel draft={draft} apply={apply} />
        ) : (
          <>
            {finished && (
              <FinalResults
                draft={draft}
                standings={standings}
                apply={apply}
                onBackup={() => setBackupOpen(true)}
                onViewRound={setViewRound}
              />
            )}
            <RoundPanel
              draft={draft}
              apply={apply}
              viewRound={viewRound}
              setViewRound={setViewRound}
              notify={notify}
            />
            <details className="card collapsible">
              <summary className="card-head">
                <h2>Players</h2>
                <span className="pill">{draft.players.length}</span>
                <span className="chev">
                  <Icon name="chevron" size={18} />
                </span>
              </summary>
              <PlayersPanel draft={draft} apply={apply} started />
              <div className="field inline">
                <span>Total rounds</span>
                <div className="big-stepper compact">
                  <button
                    className="step-btn"
                    onClick={() => apply('Set rounds', (d) => ops.setTotalRounds(d, d.totalRounds - 1))}
                    disabled={draft.totalRounds <= draft.rounds.length}
                    aria-label="Fewer rounds"
                  >
                    −
                  </button>
                  <span className="step-value">{draft.totalRounds}</span>
                  <button
                    className="step-btn"
                    onClick={() => apply('Set rounds', (d) => ops.setTotalRounds(d, d.totalRounds + 1))}
                    aria-label="More rounds"
                  >
                    +
                  </button>
                </div>
              </div>
            </details>
            <Standings
              standings={standings}
              names={names}
              title={finished ? 'Final standings' : 'Live standings'}
              subtitle={standingsSubtitle}
            />
          </>
        )}
        <footer className="footer muted small">
          Saved automatically on this device ·{' '}
          <a href="https://github.com/gnall/tcg-draft-organizer" target="_blank" rel="noreferrer">
            Source
          </a>
        </footer>
      </main>

      <BackupSheet
        open={backupOpen}
        draft={draft}
        onClose={() => setBackupOpen(false)}
        onImport={(d) => replace('Import backup', d)}
        onNew={(d) => replace('New draft', d)}
        notify={notify}
      />

      <div className={`toast${toast ? ' show' : ''}`} role="status" aria-live="polite">
        {toast}
      </div>
    </div>
  );
}
