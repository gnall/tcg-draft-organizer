import { TIMER_PRESETS_MIN, formatClock } from '../lib/timer';
import { useRoundTimer } from '../useRoundTimer';
import { Icon } from './Sheet';

interface Props {
  draftId: string;
  roundNumber: number;
}

export function RoundTimer({ draftId, roundNumber }: Props) {
  const timer = useRoundTimer(draftId, roundNumber, true);
  const clock = formatClock(timer.leftMs);

  return (
    <div
      className={`round-timer${timer.enabled ? ' is-on' : ''}${timer.warning ? ' is-warn' : ''}${timer.expired ? ' is-up' : ''}`}
    >
      <div className="timer-bar">
        <button
          className={`timer-toggle${timer.enabled ? ' is-on' : ''}`}
          role="switch"
          aria-checked={timer.enabled}
          aria-label="Timer"
          onClick={timer.toggle}
        >
          <Icon name="clock" size={18} />
          <span>Timer</span>
          <span className="timer-switch" aria-hidden="true" />
        </button>

        {timer.enabled && (
          <>
            <div className="timer-clock mono" aria-live="polite" aria-label={`Round ${roundNumber} timer ${clock}`}>
              {clock}
              <span className="timer-status muted small">{timer.expired ? 'Time' : timer.running ? `Round ${roundNumber}` : 'Paused'}</span>
            </div>
            <div className="timer-controls">
              <button
                className="btn small"
                onClick={timer.running ? timer.pause : timer.start}
                disabled={!timer.running && timer.leftMs <= 0}
              >
                <Icon name={timer.running ? 'pause' : 'play'} size={16} />
                {timer.running ? 'Pause' : 'Start'}
              </button>
              <button className="btn small ghost" onClick={timer.reset}>
                Reset
              </button>
            </div>
          </>
        )}
      </div>

      {timer.enabled && (
        <div className="timer-presets" role="group" aria-label="Round length">
          {TIMER_PRESETS_MIN.map((min) => (
            <button
              key={min}
              className={`chip${timer.durationMin === min ? ' is-active' : ''}`}
              onClick={() => timer.setMinutes(min)}
              aria-pressed={timer.durationMin === min}
            >
              {min}m
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
