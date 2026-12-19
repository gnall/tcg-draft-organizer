import { useState } from 'react';
import { ops, playerHasMatches } from '../lib/draft';
import type { Draft } from '../lib/types';
import { Icon } from './Sheet';

interface Props {
  draft: Draft;
  apply: (label: string, fn: (d: Draft) => Draft) => void;
  started: boolean;
}

export function PlayersPanel({ draft, apply, started }: Props) {
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const add = () => {
    // Allow pasting a whole list: one name per line or comma separated.
    const names = name.split(/[\n,]/).map((n) => n.trim()).filter(Boolean);
    if (!names.length) return;
    apply(names.length > 1 ? `Add ${names.length} players` : `Add ${names[0]}`, (d) =>
      names.reduce((acc, n) => ops.addPlayer(acc, n), d),
    );
    setName('');
  };

  const commitRename = () => {
    if (editing && editName.trim()) apply('Rename player', (d) => ops.renamePlayer(d, editing, editName));
    setEditing(null);
  };

  const active = draft.players.filter((p) => !p.dropped).length;

  return (
    <div className="players">
      <form
        className="add-row"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}
      >
        <input
          className="input grow"
          value={name}
          onChange={(e) => setName(e.target.value)}
          onPaste={(e) => {
            const text = e.clipboardData.getData('text');
            if (/[\n,]/.test(text)) {
              e.preventDefault();
              setName(text);
            }
          }}
          placeholder={started ? 'Add a late player…' : 'Player name (or paste a list)'}
          enterKeyHint="done"
          autoComplete="off"
          aria-label="Player name"
        />
        <button className="btn primary" type="submit" disabled={!name.trim()} aria-label="Add player">
          <Icon name="plus" /> Add
        </button>
      </form>

      {draft.players.length === 0 ? (
        <div className="empty">
          <div className="empty-title">No players yet</div>
          <div className="muted small">Add everyone in seating order around the table — round 1 pairs people across from each other.</div>
        </div>
      ) : (
        <ol className="player-list">
          {draft.players.map((p, i) => {
            const played = playerHasMatches(draft, p.id);
            return (
              <li key={p.id} className={`player-row${p.dropped ? ' is-dropped' : ''}`}>
                <span className="seat" title="Seat">{i + 1}</span>
                {editing === p.id ? (
                  <input
                    className="input grow slim"
                    value={editName}
                    autoFocus
                    onChange={(e) => setEditName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setEditing(null);
                    }}
                    aria-label="Rename player"
                  />
                ) : (
                  <button
                    className="player-name"
                    onClick={() => {
                      setEditing(p.id);
                      setEditName(p.name);
                    }}
                    title="Tap to rename"
                  >
                    {p.name}
                    {p.dropped && <span className="tag">dropped</span>}
                  </button>
                )}
                <div className="row-actions">
                  {!started && (
                    <>
                      <button
                        className="icon-btn"
                        onClick={() => apply('Move player', (d) => ops.movePlayer(d, p.id, -1))}
                        disabled={i === 0}
                        aria-label={`Move ${p.name} up`}
                      >
                        <Icon name="up" />
                      </button>
                      <button
                        className="icon-btn"
                        onClick={() => apply('Move player', (d) => ops.movePlayer(d, p.id, 1))}
                        disabled={i === draft.players.length - 1}
                        aria-label={`Move ${p.name} down`}
                      >
                        <Icon name="down" />
                      </button>
                    </>
                  )}
                  {played ? (
                    <button
                      className={`btn small ${p.dropped ? 'ghost' : 'ghost danger'}`}
                      onClick={() =>
                        apply(p.dropped ? `Re-add ${p.name}` : `Drop ${p.name}`, (d) => ops.setDropped(d, p.id, !p.dropped))
                      }
                    >
                      {p.dropped ? 'Re-add' : 'Drop'}
                    </button>
                  ) : (
                    <button
                      className="icon-btn danger"
                      onClick={() => apply(`Remove ${p.name}`, (d) => ops.removePlayer(d, p.id))}
                      aria-label={`Remove ${p.name}`}
                    >
                      <Icon name="trash" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {!started && draft.players.length > 2 && (
        <button className="btn ghost full" onClick={() => apply('Shuffle seats', (d) => ops.shuffleSeats(d))}>
          <Icon name="shuffle" /> Randomize seats
        </button>
      )}
      {started && (
        <p className="muted small">
          {active} active player{active === 1 ? '' : 's'}. Dropped players keep their record and count toward opponents'
          tiebreakers. Late players join with 0 points next round.
        </p>
      )}
    </div>
  );
}
