import { Fragment, useState } from 'react';
import type { PlayerStats } from '../lib/standings';
import { recordString } from '../lib/standings';
import { formatPct } from '../lib/util';

interface Props {
  standings: PlayerStats[];
  names: Map<string, string>;
  title: string;
  subtitle: string;
}

export function Standings({ standings, names, title, subtitle }: Props) {
  const [open, setOpen] = useState<string | null>(null);

  return (
    <section className="card" id="standings">
      <div className="card-head">
        <h2>{title}</h2>
        <span className="muted small">{subtitle}</span>
      </div>
      <div className="table-wrap">
        <table className="standings">
          <thead>
            <tr>
              <th className="num">#</th>
              <th>Player</th>
              <th className="num">Record</th>
              <th className="num">Pts</th>
              <th className="num" title="Opponents' match-win %">OMW</th>
              <th className="num hide-sm" title="Game-win %">GW</th>
              <th className="num hide-sm" title="Opponents' game-win %">OGW</th>
            </tr>
          </thead>
          <tbody>
            {standings.map((s) => {
              const isOpen = open === s.player.id;
              return (
                <Fragment key={s.player.id}>
                  <tr
                    className={`srow${isOpen ? ' is-open' : ''}${s.player.dropped ? ' is-dropped' : ''} rank-${s.rank}`}
                    onClick={() => setOpen(isOpen ? null : s.player.id)}
                    tabIndex={0}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpen(isOpen ? null : s.player.id)}
                    aria-expanded={isOpen}
                  >
                    <td className="num rank">
                      <span className="rank-badge">{s.rank}</span>
                    </td>
                    <td className="name">
                      {s.player.name}
                      {s.player.dropped && <span className="tag">drop</span>}
                    </td>
                    <td className="num mono">{recordString(s)}</td>
                    <td className="num mono strong">{s.matchPoints}</td>
                    <td className="num mono">{formatPct(s.omw)}</td>
                    <td className="num mono hide-sm">{formatPct(s.gamesPlayed ? s.gwp : null)}</td>
                    <td className="num mono hide-sm">{formatPct(s.ogw)}</td>
                  </tr>
                  {isOpen && (
                    <tr className="detail-row">
                      <td colSpan={7}>
                        <PlayerDetail s={s} names={names} />
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
      <details className="explainer">
        <summary>How rankings work</summary>
        <p>
          Standard Swiss scoring used by Magic (MTR), Pokémon, Lorcana and most TCG events: a match win is worth 3 points,
          a draw 1, a loss 0. A bye counts as a 2-0 win.
        </p>
        <ol>
          <li>
            <b>Match points</b>
          </li>
          <li>
            <b>OMW%</b> — average match-win % of everyone you played (strength of schedule)
          </li>
          <li>
            <b>GW%</b> — share of game points you earned (game win = 3, drawn game = 1)
          </li>
          <li>
            <b>OGW%</b> — average game-win % of your opponents
          </li>
        </ol>
        <p>
          Each percentage is floored at 33% so one bad opponent can't sink your tiebreakers, and byes are left out of the
          opponent averages. Players tied on everything share a rank.
        </p>
      </details>
    </section>
  );
}

function PlayerDetail({ s, names }: { s: PlayerStats; names: Map<string, string> }) {
  return (
    <div className="pdetail">
      <div className="pdetail-stats">
        <Stat label="Games" value={`${s.gameWins}-${s.gameLosses}${s.gameDraws ? `-${s.gameDraws}` : ''}`} />
        <Stat label="Match win" value={formatPct(s.matchesPlayed ? s.mwp : null)} />
        <Stat label="Game win" value={formatPct(s.gamesPlayed ? s.gwp : null)} />
        <Stat label="Opp. GW" value={formatPct(s.ogw)} />
      </div>
      {s.history.length > 0 ? (
        <ul className="history">
          {s.history.map((h) => (
            <li key={h.round}>
              <span className="muted">R{h.round}</span>
              <span className={`outcome o-${h.outcome}`}>{h.outcome === 'BYE' ? 'BYE' : h.outcome}</span>
              <span className="grow">{h.opponentId ? `vs ${names.get(h.opponentId) ?? '?'}` : 'Bye'}</span>
              {h.opponentId && (
                <span className="mono">
                  {h.wins}-{h.losses}
                  {h.draws ? `-${h.draws}` : ''}
                </span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">No results yet.</p>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}
