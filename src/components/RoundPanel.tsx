import { useMemo, useState } from 'react';
import { currentRound, isFinished, ops, roundComplete, roundConfirmed } from '../lib/draft';
import { rematchIds } from '../lib/pairing';
import { computeStandings, recordString } from '../lib/standings';
import type { Draft, Match, MatchResult } from '../lib/types';
import { formatResult } from '../lib/util';
import { CustomResultSheet, QUICK_RESULTS } from './ResultPicker';
import { Icon } from './Sheet';

interface Props {
  draft: Draft;
  apply: (label: string, fn: (d: Draft) => Draft) => void;
  viewRound: number;
  setViewRound: (n: number) => void;
  notify: (msg: string) => void;
}

export function RoundPanel({ draft, apply, viewRound, setViewRound, notify }: Props) {
  const latest = currentRound(draft)!;
  const round = draft.rounds.find((r) => r.number === viewRound) ?? latest;
  const isLatest = round.number === latest.number;
  const [swapMode, setSwapMode] = useState(false);
  const [swapPick, setSwapPick] = useState<string | null>(null);
  const [custom, setCustom] = useState<Match | null>(null);

  const names = useMemo(() => new Map(draft.players.map((p) => [p.id, p.name])), [draft.players]);
  const before = useMemo(
    () => new Map(computeStandings(draft, round.number - 1).map((s) => [s.player.id, s])),
    [draft, round.number],
  );
  const rematches = useMemo(() => rematchIds(draft, round), [draft, round]);

  const done = round.matches.filter((m) => m.result).length;
  const complete = roundComplete(round);
  const confirmed = roundConfirmed(round);
  const finished = isFinished(draft);
  const hasResults = round.matches.some((m) => m.p2 && m.result);

  const setResult = (m: Match, r: MatchResult | null) => {
    apply(r ? 'Enter result' : 'Clear result', (d) => ops.setResult(d, round.number, m.id, r));
    if (!isLatest && r) notify(`Round ${round.number} updated — standings recalculated.`);
  };

  const reroll = () => {
    if (hasResults && !confirm('Reroll pairings? Results already entered for this round will be cleared.')) return;
    apply(`Reroll round ${round.number}`, (d) => ops.reroll(d, round.number));
    notify('New pairings generated.');
  };

  const pickForSwap = (id: string) => {
    if (!swapPick) return setSwapPick(id);
    if (swapPick !== id) {
      apply('Swap players', (d) => ops.swapInRound(d, round.number, swapPick, id));
      notify(`Swapped ${names.get(swapPick)} and ${names.get(id)}.`);
    }
    setSwapPick(null);
  };

  const confirmResults = () => {
    apply(`Confirm round ${round.number} results`, (d) => ops.confirmRound(d, round.number));
    notify(`Round ${round.number} results confirmed.`);
  };

  const nextRound = () => {
    apply(`Pair round ${latest.number + 1}`, (d) => ops.startNextRound(d));
    setViewRound(latest.number + 1);
    setSwapMode(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteRound = () => {
    if (!confirm(`Delete round ${latest.number} and its pairings${hasResults ? ' and results' : ''}?`)) return;
    apply(`Delete round ${latest.number}`, (d) => ops.deleteLastRound(d));
    setViewRound(latest.number - 1);
  };

  const playerChip = (id: string, side: 'left' | 'right', m: Match) => {
    const s = before.get(id);
    const won =
      m.result && m.p2 && (side === 'left' ? m.result.p1Wins > m.result.p2Wins : m.result.p2Wins > m.result.p1Wins);
    const selected = swapPick === id;
    const content = (
      <>
        <span className="pname">{names.get(id) ?? '?'}</span>
        <span className="precord">{s && s.matchesPlayed ? `${recordString(s)} · ${s.matchPoints} pts` : '0 pts'}</span>
      </>
    );
    const cls = `pchip ${side}${won ? ' won' : ''}${selected ? ' picked' : ''}`;
    return swapMode && isLatest ? (
      <button className={`${cls} swappable`} onClick={() => pickForSwap(id)}>
        {content}
      </button>
    ) : (
      <div className={cls}>{content}</div>
    );
  };

  return (
    <section className="card round-card">
      <div className="round-tabs" role="tablist">
        {Array.from({ length: Math.max(draft.totalRounds, draft.rounds.length) }, (_, i) => i + 1).map((n) => {
          const r = draft.rounds.find((x) => x.number === n);
          return (
            <button
              key={n}
              role="tab"
              aria-selected={n === round.number}
              disabled={!r}
              className={`round-tab${n === round.number ? ' is-active' : ''}${r && roundConfirmed(r) ? ' is-done' : ''}`}
              onClick={() => {
                setViewRound(n);
                setSwapMode(false);
              }}
            >
              <span>R{n}</span>
              {r && roundConfirmed(r) && <Icon name="check" size={12} />}
            </button>
          );
        })}
      </div>

      <div className="card-head">
        <h2>Round {round.number}</h2>
        <span className={`pill ${confirmed ? 'ok' : ''}`}>
          {confirmed ? 'Confirmed' : `${done}/${round.matches.length} reported`}
        </span>
      </div>

      {!isLatest && (
        <div className="banner info">
          <Icon name="edit" size={16} />
          <span>
            Editing a past round. Standings update right away; pairings already made for later rounds stay as they are.
          </span>
        </div>
      )}
      {rematches.size > 0 && (
        <div className="banner warn">
          <Icon name="warn" size={16} />
          <span>
            {rematches.size} rematch{rematches.size > 1 ? 'es' : ''} this round — no other pairing was possible.
          </span>
        </div>
      )}
      {complete && !confirmed && (
        <div className="banner accent">
          <Icon name="check" size={16} />
          <span>
            {isLatest
              ? 'Check every table, then confirm these results before pairing the next round.'
              : 'These results changed. Confirm them again. Pairings already made for later rounds stay as they are.'}
          </span>
        </div>
      )}
      {isLatest && confirmed && !finished && (
        <div className="banner info">
          <Icon name="check" size={16} />
          <span>Results confirmed. Changing a score unlocks the round, and you will need to confirm again.</span>
        </div>
      )}
      {swapMode && isLatest && (
        <div className="banner accent">
          <Icon name="swap" size={16} />
          <span>{swapPick ? `Now tap who ${names.get(swapPick)} should switch with.` : 'Tap a player, then tap another to swap them.'}</span>
        </div>
      )}

      <ul className="matches">
        {round.matches.map((m) => (
          <li key={m.id} className={`match${m.result ? ' has-result' : ''}${rematches.has(m.id) ? ' is-rematch' : ''}`}>
            <div className="match-meta">
              <span>Table {m.table}</span>
              {m.result && m.p2 && <span className="score">{formatResult(m.result)}</span>}
            </div>
            {m.p2 === null ? (
              <div className="match-players bye">
                {playerChip(m.p1, 'left', m)}
                <div className="bye-tag">BYE · counts as 2-0 win</div>
              </div>
            ) : (
              <>
                <div className="match-players">
                  {playerChip(m.p1, 'left', m)}
                  <span className="vs">vs</span>
                  {playerChip(m.p2, 'right', m)}
                </div>
                {!swapMode && (
                  <div className="quick-results" role="group" aria-label="Result">
                    {QUICK_RESULTS.map(([a, b]) => {
                      const active = m.result?.p1Wins === a && m.result.p2Wins === b && m.result.draws === 0;
                      const side = a > b ? 'left' : b > a ? 'right' : 'draw';
                      return (
                        <button
                          key={`${a}-${b}`}
                          className={`qr ${side}${active ? ' is-active' : ''}`}
                          onClick={() => setResult(m, { p1Wins: a, p2Wins: b, draws: 0 })}
                        >
                          {a}-{b}
                        </button>
                      );
                    })}
                    <button
                      className={`qr more${m.result && (m.result.draws > 0 || !QUICK_RESULTS.some(([a, b]) => m.result!.p1Wins === a && m.result!.p2Wins === b)) ? ' is-active' : ''}`}
                      onClick={() => setCustom(m)}
                      aria-label="Other result"
                    >
                      <Icon name="more" />
                    </button>
                  </div>
                )}
              </>
            )}
          </li>
        ))}
      </ul>

      {isLatest && (
        <div className="round-actions">
          <button className="btn ghost" onClick={reroll} disabled={swapMode}>
            <Icon name="dice" /> Reroll
          </button>
          <button
            className={`btn ghost${swapMode ? ' is-on' : ''}`}
            onClick={() => {
              setSwapMode((s) => !s);
              setSwapPick(null);
            }}
          >
            <Icon name="swap" /> {swapMode ? 'Done' : 'Swap'}
          </button>
          <button className="btn ghost danger" onClick={deleteRound} disabled={swapMode}>
            <Icon name="trash" /> Delete
          </button>
        </div>
      )}

      {complete && !confirmed && (
        <ul className="confirm-review">
          {round.matches.map((m) => (
            <li key={m.id}>
              <span className="muted">T{m.table}</span>
              <span className="grow">
                {names.get(m.p1) ?? '?'}
                {m.p2 ? ` vs ${names.get(m.p2) ?? '?'}` : ' · bye'}
              </span>
              <span className="mono">{m.p2 && m.result ? formatResult(m.result) : '2-0'}</span>
            </li>
          ))}
        </ul>
      )}

      {complete && !confirmed && (
        <div className="cta-bar">
          <button className="btn primary xl full" onClick={confirmResults} disabled={swapMode}>
            <Icon name="check" /> Confirm round {round.number} results
          </button>
        </div>
      )}

      {isLatest && !finished && (complete ? confirmed : true) && (
        <div className="cta-bar">
          {!complete ? (
            <button className="btn primary xl full" disabled>
              Report {round.matches.length - done} more result{round.matches.length - done === 1 ? '' : 's'}
            </button>
          ) : (
            <button className="btn primary xl full" onClick={nextRound}>
              <Icon name="play" /> Pair round {latest.number + 1}
            </button>
          )}
        </div>
      )}

      <CustomResultSheet
        open={!!custom}
        p1Name={custom ? names.get(custom.p1) ?? '' : ''}
        p2Name={custom?.p2 ? names.get(custom.p2) ?? '' : ''}
        initial={custom?.result ?? null}
        onClose={() => setCustom(null)}
        onSave={(r) => {
          if (custom) setResult(custom, r);
          setCustom(null);
        }}
      />
    </section>
  );
}
