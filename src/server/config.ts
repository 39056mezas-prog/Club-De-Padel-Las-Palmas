// Tournament rules as stored in tournaments.config, with explicit validation.
// (Hand-written validators because this build had no npm access; the shape maps 1:1 to a Zod schema.)
import type {
  RankingConfig, ScoringConfig, SubstitutionPolicyConfig, PairFormation, Issue, RepeatPolicy, MexicanoPattern, FixedTeamStructure, SeedingMethod,
} from '../engine/index.ts';
import { DEFAULT_AMERICANO_RANKING, DEFAULT_TEAM_RANKING, validateRankingConfig } from '../engine/index.ts';

export interface TournamentConfig {
  scoring: ScoringConfig;
  /** Scoring for knockout matches; defaults to `scoring`. Knockout matches never allow draws. */
  knockoutScoring?: ScoringConfig;
  ranking: RankingConfig;
  substitutions: SubstitutionPolicyConfig;
  knockout?: { pairFormation: PairFormation; qualifiers: number; thirdPlace: boolean };
  /** Score the winner and loser receive for a walkover in this scoring mode (derived if omitted). */
  walkover?: { winner: number; loser: number };
  /** How rounds and matches are generated. Optional so older configs stay valid; generation checks what it needs. */
  schedule?: ScheduleConfig;
}

export interface ScheduleConfig {
  /** Americano / Mexicano: number of qualifying rounds (required to generate). */
  rounds?: number;
  /** Americano: repeat handling (default 'minimize' for both). */
  partnerRepeats?: RepeatPolicy;
  opponentRepeats?: RepeatPolicy;
  /** Americano: keep sides' summed skill level close (uses players.skill_level). */
  balanceBySkill?: boolean;
  mexicano?: { pattern?: MexicanoPattern; firstRound?: 'random' | 'skill' | 'registration'; avoidRepeatPartners?: boolean };
  /** Fixed-team tournaments: exactly one structure (required for format 'fixed_team'; 'round_robin' defaults to it). */
  fixedTeam?: FixedTeamStructure;
  /** Fixed-team seeding: registration order (teams.seed, then name), random (reproducible), or manual (teams.seed required). */
  seeding?: SeedingMethod;
  /** Only checked-in players are scheduled. */
  requireCheckIn?: boolean;
}

export const TEAM_FORMATS = new Set(['fixed_team', 'round_robin']);

export function defaultConfig(format: string): TournamentConfig {
  const team = TEAM_FORMATS.has(format);
  return {
    scoring: team
      ? { mode: 'sets', bestOf: 3, gamesPerSet: 6, tiebreakAt: 6, superTiebreakDecider: true }
      : { mode: 'points_total', total: 24 },
    ranking: structuredClone(team ? DEFAULT_TEAM_RANKING : DEFAULT_AMERICANO_RANKING),
    substitutions: {
      allowedMethods: ['manual', 'automatic_waitlist', 'automatic_ranking', 'temporary'],
      allowedPolicies: ['keep_with_original', 'transfer_to_substitute', 'credit_original'],
    },
    knockout: team ? undefined : { pairFormation: 'balanced', qualifiers: 8, thirdPlace: false },
  };
}

const isInt = (v: unknown, min = 0) => typeof v === 'number' && Number.isInteger(v) && v >= min;

function scoringIssues(s: any, path: string): Issue[] {
  const e = (m: string): Issue => ({ code: 'config.scoring', message: `${path}: ${m}`, severity: 'error' });
  if (!s || typeof s !== 'object') return [e('missing')];
  switch (s.mode) {
    case 'points_total': return isInt(s.total, 1) ? [] : [e('total must be a positive whole number')];
    case 'points_race': return isInt(s.target, 1) ? [] : [e('target must be a positive whole number')];
    case 'games':
      if (s.target !== undefined && !isInt(s.target, 1)) return [e('target must be a positive whole number')];
      return typeof s.allowDraw === 'boolean' ? [] : [e('allowDraw must be true or false')];
    case 'sets':
      if (![1, 3, 5].includes(s.bestOf)) return [e('bestOf must be 1, 3 or 5')];
      if (!isInt(s.gamesPerSet, 1) || !isInt(s.tiebreakAt, 1)) return [e('gamesPerSet and tiebreakAt must be positive')];
      return typeof s.superTiebreakDecider === 'boolean' ? [] : [e('superTiebreakDecider must be true or false')];
    default:
      return [e(`unknown mode "${s.mode}"`)];
  }
}

export function validateConfig(raw: unknown): { config?: TournamentConfig; issues: Issue[] } {
  const issues: Issue[] = [];
  const c = raw as any;
  if (!c || typeof c !== 'object') return { issues: [{ code: 'config.missing', message: 'Tournament rules are missing.', severity: 'error' }] };
  issues.push(...scoringIssues(c.scoring, 'scoring'));
  if (c.knockoutScoring !== undefined) issues.push(...scoringIssues(c.knockoutScoring, 'knockoutScoring'));
  if (!c.ranking || typeof c.ranking !== 'object') issues.push({ code: 'config.ranking', message: 'Ranking rules are missing.', severity: 'error' });
  else issues.push(...validateRankingConfig(c.ranking));
  const subs = c.substitutions;
  if (!subs || !Array.isArray(subs.allowedMethods) || !Array.isArray(subs.allowedPolicies)) {
    issues.push({ code: 'config.substitutions', message: 'Substitution rules are missing.', severity: 'error' });
  }
  if (c.knockout !== undefined) {
    const k = c.knockout;
    if (!['balanced', 'top_with_top', 'adjacent', 'manual'].includes(k?.pairFormation)) issues.push({ code: 'config.knockout', message: 'Unknown knockout pair formation.', severity: 'error' });
    if (!isInt(k?.qualifiers, 2)) issues.push({ code: 'config.knockout', message: 'Knockout qualifiers must be at least 2.', severity: 'error' });
    else if (k.pairFormation && k.qualifiers % 2 !== 0) {
      issues.push({ code: 'config.knockout_odd', message: `${k.qualifiers} qualifiers cannot form doubles pairs.`, suggestion: `Use ${k.qualifiers - 1} or ${k.qualifiers + 1}.`, severity: 'error' });
    }
  }
  if (c.walkover !== undefined && !(isInt(c.walkover?.winner) && isInt(c.walkover?.loser))) {
    issues.push({ code: 'config.walkover', message: 'Walkover scores must be whole numbers.', severity: 'error' });
  }
  if (c.schedule !== undefined) issues.push(...scheduleIssues(c.schedule));
  return issues.some((i) => i.severity === 'error') ? { issues } : { config: c as TournamentConfig, issues };
}

/** The score recorded for a walkover, so it can be validated and ranked like any other result. */
export function walkoverScore(cfg: TournamentConfig, scoring: ScoringConfig, winner: 'A' | 'B') {
  let w: number;
  let l: number;
  let sets: { a: number; b: number }[] | undefined;
  if (cfg.walkover) [w, l] = [cfg.walkover.winner, cfg.walkover.loser];
  else if (scoring.mode === 'points_total') [w, l] = [scoring.total, 0];
  else if (scoring.mode === 'points_race') [w, l] = [scoring.target, 0];
  else if (scoring.mode === 'games') [w, l] = [scoring.target ?? 6, 0];
  else {
    const need = Math.ceil(scoring.bestOf / 2);
    sets = Array.from({ length: need }, () => (winner === 'A' ? { a: scoring.gamesPerSet, b: 0 } : { a: 0, b: scoring.gamesPerSet }));
    [w, l] = [need, 0];
  }
  return winner === 'A' ? { a: w, b: l, sets } : { a: l, b: w, sets };
}

function scheduleIssues(s: any): Issue[] {
  const e = (m: string): Issue => ({ code: 'config.schedule', message: `schedule: ${m}`, severity: 'error' });
  if (!s || typeof s !== 'object') return [e('must be an object')];
  const out: Issue[] = [];
  if (s.rounds !== undefined && !isInt(s.rounds, 1)) out.push(e('rounds must be a whole number of 1 or more'));
  if (s.rounds !== undefined && s.rounds > 100) out.push(e('rounds cannot exceed 100'));
  for (const k of ['partnerRepeats', 'opponentRepeats'] as const) {
    if (s[k] !== undefined && !['allow', 'minimize', 'forbid'].includes(s[k])) out.push(e(`${k} must be allow, minimize or forbid`));
  }
  for (const k of ['balanceBySkill', 'requireCheckIn'] as const) {
    if (s[k] !== undefined && typeof s[k] !== 'boolean') out.push(e(`${k} must be true or false`));
  }
  if (s.mexicano !== undefined) {
    const m = s.mexicano;
    if (m.pattern !== undefined && !['1+4_vs_2+3', '1+3_vs_2+4', '1+2_vs_3+4'].includes(m.pattern)) out.push(e('unknown mexicano pattern'));
    if (m.firstRound !== undefined && !['random', 'skill', 'registration'].includes(m.firstRound)) out.push(e('unknown mexicano firstRound'));
  }
  if (s.fixedTeam !== undefined) {
    const f = s.fixedTeam;
    if (!['single_elimination', 'round_robin', 'groups_knockout'].includes(f?.kind)) out.push(e('fixedTeam.kind must be single_elimination, round_robin or groups_knockout'));
    if (f?.kind === 'groups_knockout' && !(isInt(f.groups, 1) && isInt(f.advancePerGroup, 1))) out.push(e('groups_knockout needs groups and advancePerGroup'));
  }
  if (s.seeding !== undefined && !['registration', 'random', 'manual'].includes(s.seeding)) out.push(e('seeding must be registration, random or manual'));
  return out;
}
