// Core engine types. The engine is pure: no I/O, no DB, no UI.
// The backend (Postgres functions / edge functions) calls it and persists results.

export type PlayerId = string;
/** A competitor is whatever gets ranked: a player (individual formats) or a team (fixed-team formats). */
export type CompetitorId = string;

/** One side of a padel match. Individual formats: two player ids. Team formats: one team id. */
export type Side = CompetitorId[];

export interface Issue {
  code: string;
  message: string;
  /** Concrete suggestion the UI can show the organizer. */
  suggestion?: string;
  severity: 'error' | 'warning';
}

export type Result<T> = { ok: true; value: T; warnings: Issue[] } | { ok: false; issues: Issue[] };

export const ok = <T>(value: T, warnings: Issue[] = []): Result<T> => ({ ok: true, value, warnings });
export const fail = <T = never>(...issues: Issue[]): Result<T> => ({ ok: false, issues });
export const err = (code: string, message: string, suggestion?: string): Issue => ({
  code,
  message,
  suggestion,
  severity: 'error',
});
export const warn = (code: string, message: string, suggestion?: string): Issue => ({
  code,
  message,
  suggestion,
  severity: 'warning',
});

export interface PlannedMatch {
  court: number; // 1-based
  sideA: Side;
  sideB: Side;
}

export interface RoundPlan {
  round: number; // 1-based
  matches: PlannedMatch[];
  /** Chose to sit out this round (eligible for rest compensation, if enabled). */
  resting: CompetitorId[];
  /** Could not play this round (late, injured, withdrawn). Not a rest: no compensation, no rest count. */
  unavailable?: CompetitorId[];
  /** Display label, e.g. "Round 3 · slot 1/2". */
  label?: string;
}

// ---------- Scoring ----------

export type ScoringConfig =
  /** Classic Americano: a fixed pool of points is played (e.g. 24 or 32); a + b must equal total. */
  | { mode: 'points_total'; total: number }
  /** First side to reach target points. */
  | { mode: 'points_race'; target: number }
  /** Games. target undefined = timed match (any score). With target, a tiebreak game at target-target is allowed. */
  | { mode: 'games'; target?: number; allowDraw: boolean }
  /** Traditional sets. Optional super tie-break (to 10, win by 2) instead of a deciding set. */
  | {
      mode: 'sets';
      bestOf: 1 | 3 | 5;
      gamesPerSet: number; // usually 6
      tiebreakAt: number; // usually 6 (6-6 -> 7-6)
      superTiebreakDecider: boolean;
    };

export interface SetScore {
  a: number;
  b: number;
}

export interface MatchScore {
  /** Points / games / sets won by side A (meaning depends on scoring mode). */
  a: number;
  b: number;
  sets?: SetScore[];
}

export type MatchOutcome = 'normal' | 'walkover' | 'abandoned';

export interface ConfirmedMatch {
  id: string;
  round: number;
  stage: 'qualifying' | 'knockout';
  sideA: Side;
  sideB: Side;
  score: MatchScore; // validated
  outcome: MatchOutcome;
  /** For walkover: which side won by walkover. */
  walkoverWinner?: 'A' | 'B';
}

/** What a single match contributes to a single competitor. */
export interface MatchEntry {
  matchId: string;
  round: number;
  competitor: CompetitorId;
  /** The competitor this entry is credited to after applying substitution policy. */
  creditedTo: CompetitorId;
  partners: CompetitorId[];
  opponents: CompetitorId[];
  scored: number; // points/games for
  conceded: number;
  setsWon: number;
  setsLost: number;
  result: 'W' | 'D' | 'L';
  outcome: MatchOutcome;
}
