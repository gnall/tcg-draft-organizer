import { ops } from '../lib/draft';
import type { Draft, FirstRoundPairing } from '../lib/types';
import { recommendedRounds } from '../lib/util';
import { PlayersPanel } from './PlayersPanel';
import { Icon } from './Sheet';

interface Props {
  draft: Draft;
  apply: (label: string, fn: (d: Draft) => Draft) => void;
}

const MODES: Array<{ id: FirstRoundPairing; label: string; hint: string }> = [
  { id: 'across', label: 'Across', hint: 'Seat 1 plays seat 5 in an 8-person pod (standard for drafts)' },
  { id: 'adjacent', label: 'Neighbors', hint: 'Seat 1 plays seat 2, seat 3 plays seat 4…' },
  { id: 'random', label: 'Random', hint: 'Ignore seating entirely' },
];

export function SetupPanel({ draft, apply }: Props) {
  const count = draft.players.length;
  const rec = recommendedRounds(count);
  const mode = MODES.find((m) => m.id === draft.firstRoundPairing)!;

  return (
    <>
      <section className="card">
        <div className="card-head">
          <h2>Players</h2>
          <span className="pill">{count}</span>
        </div>
        <PlayersPanel draft={draft} apply={apply} started={false} />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Format</h2>
        </div>

        <div className="field">
          <div className="field-label">
            <span>Rounds</span>
            {count >= 2 && (
              <button
                className={`link-btn${draft.totalRounds === rec ? ' is-active' : ''}`}
                onClick={() => apply('Set rounds', (d) => ops.setTotalRounds(d, rec))}
              >
                Recommended: {rec}
              </button>
            )}
          </div>
          <div className="big-stepper">
            <button
              className="step-btn"
              onClick={() => apply('Set rounds', (d) => ops.setTotalRounds(d, d.totalRounds - 1))}
              disabled={draft.totalRounds <= 1}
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
          {count >= 2 && draft.totalRounds >= count && (
            <p className="warn-text small">
              <Icon name="warn" size={14} /> With {count} players, more than {count - 1} rounds means rematches.
            </p>
          )}
        </div>

        <div className="field">
          <div className="field-label">
            <span>Round 1 pairings</span>
          </div>
          <div className="segmented" role="radiogroup" aria-label="Round 1 pairings">
            {MODES.map((m) => (
              <button
                key={m.id}
                role="radio"
                aria-checked={draft.firstRoundPairing === m.id}
                className={draft.firstRoundPairing === m.id ? 'is-active' : ''}
                onClick={() => apply('Round 1 pairing', (d) => ops.setFirstRoundPairing(d, m.id))}
              >
                {m.label}
              </button>
            ))}
          </div>
          <p className="muted small">{mode.hint}</p>
        </div>
      </section>

      <div className="cta-bar">
        <button
          className="btn primary xl full"
          disabled={count < 2}
          onClick={() => apply('Start draft', (d) => ops.startNextRound(d))}
        >
          <Icon name="play" /> {count < 2 ? 'Add at least 2 players' : `Start draft · ${count} players`}
        </button>
      </div>
    </>
  );
}
