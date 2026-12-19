export interface Player {
  id: string;
  name: string;
  dropped: boolean;
}

/** Game results from the perspective of the match's p1. */
export interface MatchResult {
  p1Wins: number;
  p2Wins: number;
  draws: number;
}

export interface Match {
  id: string;
  table: number;
  p1: string;
  /** null means p1 has a bye. */
  p2: string | null;
  result: MatchResult | null;
}

export interface Round {
  number: number;
  matches: Match[];
  /** Results are locked in. The next round can be paired only after this is true. */
  confirmed: boolean;
}

export type FirstRoundPairing = 'across' | 'adjacent' | 'random';

export interface Draft {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  totalRounds: number;
  firstRoundPairing: FirstRoundPairing;
  /** Array order is seating order around the draft table. */
  players: Player[];
  rounds: Round[];
}
