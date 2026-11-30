import type { CompetitorId, Issue, Result, RoundPlan } from '../types.ts';
import { err, fail, ok, warn } from '../types.ts';
import { buildBracket, type Bracket } from '../knockout.ts';
import { seededRng, shuffle } from '../rng.ts';
import { groupQualifiersToSeeds, roundRobin, sameGroupFirstRoundClashes, snakeGroups } from './roundrobin.ts';
import { qualify, type Standing } from '../rankings.ts';

/**
 * Fixed-team tournaments choose ONE structure. Each has its own validation and plan;
 * nothing forces a single-elimination event through a group stage or vice versa.
 */
export type FixedTeamStructure =
  | { kind: 'single_elimination'; thirdPlace: boolean }
  | { kind: 'round_robin'; doubleRound?: boolean }
  | { kind: 'groups_knockout'; groups: number; advancePerGroup: number; thirdPlace: boolean };

export type SeedingMethod = 'registration' | 'random' | 'manual';

export type FixedTeamPlan =
  | { kind: 'single_elimination'; bracket: Bracket }
  | { kind: 'round_robin'; rounds: RoundPlan[] }
  | { kind: 'groups_knockout'; groups: { label: string; teams: CompetitorId[]; rounds: RoundPlan[] }[]; knockoutEntrants: number };

export function validateFixedTeam(s: FixedTeamStructure, teamCount: number, courts: number): Issue[] {
  const out: Issue[] = [];
  if (teamCount < 2) out.push(err('fixed.too_few', `At least 2 teams are needed (have ${teamCount}).`));
  if (courts < 1) out.push(err('fixed.no_courts', 'At least 1 court is needed.'));
  if (out.length) return out;
  if (s.kind === 'single_elimination') {
    const size = 2 ** Math.ceil(Math.log2(teamCount));
    if (size !== teamCount) out.push(warn('fixed.byes', `${teamCount} teams: the top ${size - teamCount} seed(s) get a first-round bye.`));
    if (s.thirdPlace && teamCount < 4) out.push(err('fixed.third_place', 'A third-place match needs at least 4 teams.'));
  } else if (s.kind === 'round_robin') {
    const matches = (teamCount * (teamCount - 1)) / 2 * (s.doubleRound ? 2 : 1);
    if (teamCount > 10) out.push(warn('fixed.rr_long', `${teamCount} teams play ${matches} matches in a full round robin.`, 'Consider groups followed by a knockout.'));
  } else {
    const { groups, advancePerGroup } = s;
    if (groups < 1) out.push(err('fixed.groups', 'At least 1 group is needed.'));
    else if (teamCount < groups * 2) out.push(err('fixed.groups_small', `${teamCount} teams can't fill ${groups} groups of at least 2.`, `Use at most ${Math.floor(teamCount / 2)} groups.`));
    else {
      const smallest = Math.floor(teamCount / groups);
      if (advancePerGroup < 1 || advancePerGroup >= smallest) {
        out.push(err('fixed.advance', `Each group must advance between 1 and ${smallest - 1} team(s) (smallest group has ${smallest}).`));
      }
      const entrants = groups * advancePerGroup;
      if (entrants < 2) out.push(err('fixed.advance_total', 'At least 2 teams must reach the knockout.'));
      else if (2 ** Math.ceil(Math.log2(entrants)) !== entrants) {
        out.push(warn('fixed.ko_byes', `${entrants} teams reach the knockout: the top seeds get byes.`));
      }
      if (teamCount % groups !== 0) out.push(warn('fixed.uneven_groups', `Groups will have different sizes (${teamCount} teams in ${groups} groups).`, 'Rank by averages or win % if group sizes differ.'));
      if (s.thirdPlace && entrants < 4) out.push(err('fixed.third_place', 'A third-place match needs at least 4 knockout teams.'));
    }
  }
  return out;
}

export function seedTeams(teams: CompetitorId[], method: SeedingMethod, seed: string, manualOrder?: CompetitorId[]): Result<CompetitorId[]> {
  if (method === 'registration') return ok(teams.slice());
  if (method === 'random') return ok(shuffle(teams, seededRng(`seeding:${seed}`)));
  if (!manualOrder) return fail(err('fixed.manual_seeding_missing', 'Manual seeding needs an order.'));
  const set = new Set(teams);
  if (manualOrder.length !== teams.length || new Set(manualOrder).size !== teams.length || !manualOrder.every((t) => set.has(t))) {
    return fail(err('fixed.manual_seeding_invalid', 'The manual seeding must list every team exactly once.'));
  }
  return ok(manualOrder.slice());
}

export function planFixedTeam(s: FixedTeamStructure, seededTeams: CompetitorId[], courts: number): Result<FixedTeamPlan> {
  const issues = validateFixedTeam(s, seededTeams.length, courts);
  const errors = issues.filter((i) => i.severity === 'error');
  if (errors.length) return fail(...errors);
  const warnings = issues.filter((i) => i.severity === 'warning');
  if (s.kind === 'single_elimination') {
    const b = buildBracket(seededTeams, { thirdPlace: s.thirdPlace });
    return b.ok ? ok({ kind: 'single_elimination', bracket: b.value }, warnings) : b;
  }
  if (s.kind === 'round_robin') {
    const rr = roundRobin(seededTeams, courts);
    if (!rr.ok) return rr;
    let rounds = rr.value;
    if (s.doubleRound) {
      const back = rr.value.map((r) => ({
        ...r,
        round: r.round + rr.value.length,
        label: `${r.label ?? `Round ${r.round}`} (return)`,
        matches: r.matches.map((m) => ({ ...m, sideA: m.sideB, sideB: m.sideA })),
      }));
      rounds = [...rounds, ...back];
    }
    return ok({ kind: 'round_robin', rounds }, [...warnings, ...rr.warnings]);
  }
  const g = snakeGroups(seededTeams, s.groups);
  if (!g.ok) return g;
  // Groups share the courts: split courts across groups (at least one each, play in waves).
  const courtsPerGroup = Math.max(1, Math.floor(courts / s.groups));
  const groups = [];
  for (let i = 0; i < g.value.length; i++) {
    const rr = roundRobin(g.value[i], courtsPerGroup);
    if (!rr.ok) return rr;
    // offset court numbers so groups playing at the same time use different courts
    const offset = (i % Math.max(1, Math.floor(courts / courtsPerGroup))) * courtsPerGroup;
    const rounds = rr.value.map((r) => ({ ...r, matches: r.matches.map((m) => ({ ...m, court: m.court + offset })) }));
    groups.push({ label: String.fromCharCode(65 + i), teams: g.value[i], rounds });
  }
  if (courts < s.groups) {
    warnings.push(warn('fixed.groups_share_courts', `${s.groups} groups share ${courts} court(s); some group rounds must be played one after another.`));
  }
  return ok({ kind: 'groups_knockout', groups, knockoutEntrants: s.groups * s.advancePerGroup }, warnings);
}

/**
 * Builds the knockout from final group standings. Refuses if any group's cutoff is an unresolved tie.
 * groupStandings[g] = computed standings for group g.
 */
export function knockoutFromGroups(
  groupStandings: Standing[][],
  advancePerGroup: number,
  thirdPlace: boolean,
): Result<{ bracket: Bracket; seeds: CompetitorId[] }> {
  const perGroup: CompetitorId[][] = [];
  const issues: Issue[] = [];
  groupStandings.forEach((st, i) => {
    const q = qualify(st, advancePerGroup);
    if (q.cutoffTie.length) {
      issues.push(err('fixed.group_cutoff_tie', `Group ${String.fromCharCode(65 + i)}: ${q.cutoffTie.join(', ')} are tied at the qualification line.`, 'Resolve the tie before building the knockout.'));
    }
    perGroup.push(q.qualified.length === advancePerGroup ? q.qualified : st.slice(0, advancePerGroup).map((s) => s.competitor));
  });
  if (issues.length) return fail(...issues);
  const seeds = groupQualifiersToSeeds(perGroup, advancePerGroup);
  const groupOf = new Map(perGroup.flatMap((g, i) => g.map((t) => [t, i] as const)));
  const clashes = sameGroupFirstRoundClashes(seeds, groupOf);
  const b = buildBracket(seeds, { thirdPlace });
  if (!b.ok) return b;
  return ok(
    { bracket: b.value, seeds },
    clashes.length ? [warn('fixed.same_group_r1', `Unavoidable same-group first-round match(es): ${clashes.map((c) => c.join(' vs ')).join('; ')}.`)] : [],
  );
}
