import { useEffect, useState } from 'react';
import type { MatchResult } from '../lib/types';
import { Sheet } from './Sheet';

export const QUICK_RESULTS: Array<[number, number]> = [
  [2, 0],
  [2, 1],
  [1, 1],
  [1, 2],
  [0, 2],
];

const PRESETS: MatchResult[] = [
  { p1Wins: 3, p2Wins: 0, draws: 0 },
  { p1Wins: 0, p2Wins: 3, draws: 0 },
  { p1Wins: 2, p2Wins: 0, draws: 1 },
  { p1Wins: 0, p2Wins: 2, draws: 1 },
  { p1Wins: 1, p2Wins: 0, draws: 0 },
  { p1Wins: 0, p2Wins: 1, draws: 0 },
  { p1Wins: 1, p2Wins: 1, draws: 1 },
  { p1Wins: 0, p2Wins: 0, draws: 0 },
];

interface CustomResultSheetProps {
  open: boolean;
  p1Name: string;
  p2Name: string;
  initial: MatchResult | null;
  onClose: () => void;
  onSave: (r: MatchResult | null) => void;
}

export function CustomResultSheet({ open, p1Name, p2Name, initial, onClose, onSave }: CustomResultSheetProps) {
  const [r, setR] = useState<MatchResult>(initial ?? { p1Wins: 0, p2Wins: 0, draws: 0 });
  useEffect(() => {
    if (open) setR(initial ?? { p1Wins: 0, p2Wins: 0, draws: 0 });
  }, [open, initial]);

  const set = (k: keyof MatchResult, delta: number) => setR((x) => ({ ...x, [k]: Math.max(0, Math.min(9, x[k] + delta)) }));
  const verdict =
    r.p1Wins > r.p2Wins ? `${p1Name} wins` : r.p2Wins > r.p1Wins ? `${p2Name} wins` : 'Match is a draw';
  const label = (x: MatchResult) => (x.draws ? `${x.p1Wins}-${x.p2Wins}-${x.draws}` : `${x.p1Wins}-${x.p2Wins}`);

  return (
    <Sheet open={open} title="Enter result" onClose={onClose}>
      <p className="muted small">Games won by each player, plus drawn games (e.g. 2-0-1 = two wins and a draw).</p>
      <div className="stepper-grid">
        <Stepper label={p1Name} value={r.p1Wins} onChange={(d) => set('p1Wins', d)} />
        <Stepper label={p2Name} value={r.p2Wins} onChange={(d) => set('p2Wins', d)} />
        <Stepper label="Drawn games" value={r.draws} onChange={(d) => set('draws', d)} />
      </div>
      <div className="preset-row">
        {PRESETS.map((p) => (
          <button key={label(p)} className="chip" onClick={() => setR(p)}>
            {label(p)}
          </button>
        ))}
      </div>
      <div className="verdict">
        <span className="verdict-score">{label(r)}</span>
        <span>{verdict}</span>
      </div>
      <div className="sheet-actions">
        {initial && (
          <button className="btn ghost danger" onClick={() => onSave(null)}>
            Clear result
          </button>
        )}
        <button className="btn primary grow" onClick={() => onSave(r)}>
          Save result
        </button>
      </div>
    </Sheet>
  );
}

function Stepper({ label, value, onChange }: { label: string; value: number; onChange: (delta: number) => void }) {
  return (
    <div className="stepper">
      <div className="stepper-label" title={label}>
        {label}
      </div>
      <div className="stepper-controls">
        <button className="step-btn" onClick={() => onChange(-1)} aria-label={`Decrease ${label}`} disabled={value === 0}>
          −
        </button>
        <span className="step-value">{value}</span>
        <button className="step-btn" onClick={() => onChange(1)} aria-label={`Increase ${label}`}>
          +
        </button>
      </div>
    </div>
  );
}
