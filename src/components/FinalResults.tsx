import { ops } from '../lib/draft';
import { recordString, summarize, type PlayerStats } from '../lib/standings';
import type { Draft } from '../lib/types';
import { formatPct } from '../lib/util';
import { Icon } from './Sheet';

interface Props {
  draft: Draft;
  standings: PlayerStats[];
  apply: (label: string, fn: (d: Draft) => Draft) => void;
  onBackup: () => void;
  onViewRound: (n: number) => void;
}

export function FinalResults({ draft, standings, apply, onBackup, onViewRound }: Props) {
  const sum = summarize(draft, standings);
  const podium = standings.slice(0, 3);
  const order = [podium[1], podium[0], podium[2]].filter((s): s is PlayerStats => !!s);
  const pct = (n: number, d: number) => (d ? `${Math.round((n / d) * 100)}%` : '—');

  return (
    <section className="card final">
      <div className="final-hero">
        <Icon name="trophy" size={28} />
        <div>
          <div className="eyebrow">Draft complete</div>
          <h2>{podium[0]?.player.name ?? '—'} takes it</h2>
        </div>
      </div>

      <div className="podium">
        {order.map((s) => (
          <div key={s.player.id} className={`podium-step place-${s.rank <= 3 ? s.rank : 3}`}>
            <div className="podium-name">{s.player.name}</div>
            <div className="podium-record">{recordString(s)}</div>
            <div className="podium-block">
              <span>{s.rank}</span>
            </div>
          </div>
        ))}
      </div>

      <div className="stat-grid">
        <Tile value={sum.matchesPlayed} label="Matches" />
        <Tile value={sum.gamesPlayed} label="Games" />
        <Tile value={pct(sum.sweeps, sum.matchesPlayed)} label="Sweeps (2-0)" />
        <Tile value={pct(sum.threeGameMatches, sum.matchesPlayed)} label="Went to game 3" />
        <Tile value={sum.drawnMatches} label="Drawn matches" />
        <Tile value={sum.byes} label="Byes" />
      </div>

      <ul className="awards">
        {sum.undefeated.length > 0 && (
          <Award
            title="Undefeated"
            who={sum.undefeated.map((s) => s.player.name).join(', ')}
            detail="No match losses or draws"
          />
        )}
        {sum.bestGameWinRate && (
          <Award
            title="Best game win rate"
            who={sum.bestGameWinRate.player.name}
            detail={`${sum.bestGameWinRate.gameWins}-${sum.bestGameWinRate.gameLosses} in games (${formatPct(
              sum.bestGameWinRate.gameWins / Math.max(1, sum.bestGameWinRate.gamesPlayed),
            )})`}
          />
        )}
        {sum.mostGameWins && (
          <Award title="Most game wins" who={sum.mostGameWins.player.name} detail={`${sum.mostGameWins.gameWins} games won`} />
        )}
        {sum.toughestSchedule && (
          <Award
            title="Toughest schedule"
            who={sum.toughestSchedule.player.name}
            detail={`Opponents won ${formatPct(sum.toughestSchedule.omw)} of their matches`}
          />
        )}
      </ul>

      <div className="final-actions">
        <button className="btn primary" onClick={onBackup}>
          <Icon name="save" /> Save results
        </button>
        <button
          className="btn ghost"
          onClick={() => {
            apply('Add a round', (d) => ops.startNextRound(d));
            onViewRound(draft.rounds.length + 1);
          }}
        >
          <Icon name="plus" /> Extra round
        </button>
      </div>
    </section>
  );
}

function Tile({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="tile">
      <div className="tile-value">{value}</div>
      <div className="tile-label">{label}</div>
    </div>
  );
}

function Award({ title, who, detail }: { title: string; who: string; detail: string }) {
  return (
    <li className="award">
      <div className="award-title">{title}</div>
      <div className="award-who">{who}</div>
      <div className="muted small">{detail}</div>
    </li>
  );
}
