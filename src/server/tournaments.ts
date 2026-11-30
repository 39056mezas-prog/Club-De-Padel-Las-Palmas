import type { Issue } from '../engine/index.ts';
import { warn } from '../engine/index.ts';
import type { Sql } from './db.ts';
import { audit, backendTx, conflict, invalid, json, requireUuid } from './db.ts';
import { requireAdmin } from './access.ts';
import { validateConfig, type TournamentConfig } from './config.ts';
import { latestStandings, recomputeStandings } from './standings.ts';

export interface ConfigChangeResponse {
  applied: boolean;
  /** What the change does to existing matches/results. When non-empty and not acknowledged, nothing is applied. */
  impacts: Issue[];
  configVersion?: number;
}

/**
 * Changes tournament rules. Before the tournament starts, changes apply directly. Once it is running, the
 * backend first explains the consequences; the change is only applied when the organizer acknowledges them.
 * Confirmed results are never rewritten: they keep the rules version they were validated under.
 */
export async function updateTournamentConfig(
  sql: Sql,
  input: { actorId: string; tournamentId: string; config: unknown; acknowledgeImpacts?: boolean },
): Promise<ConfigChangeResponse> {
  requireUuid(input.tournamentId, 'tournamentId');
  const v = validateConfig(input.config);
  if (!v.config) throw invalid('config_invalid', 'The new rules are invalid.', v.issues);
  const next = v.config;
  return backendTx(sql, input.actorId, async (tx) => {
    await requireAdmin(tx, input.tournamentId, input.actorId);
    const [t] = await tx`select status, config from tournaments where id = ${input.tournamentId} for update`;
    if (['completed', 'cancelled'].includes(t.status)) throw conflict('tournament_closed', `Rules of a ${t.status} tournament cannot change.`);
    const cur = json<TournamentConfig>(t.config);
    const impacts: Issue[] = [];
    const started = !['draft', 'registration'].includes(t.status);
    if (started) {
      const [n] = await tx`select count(*)::int as n from match_results r join matches m on m.id = r.match_id
                           where m.tournament_id = ${input.tournamentId} and r.status = 'confirmed'`;
      if (JSON.stringify(cur.scoring) !== JSON.stringify(next.scoring) && n.n > 0) {
        impacts.push(warn('impact.scoring', `${n.n} confirmed result(s) were recorded under the old scoring. They stay exactly as recorded; only new results use the new scoring.`));
      }
      if (JSON.stringify(cur.ranking) !== JSON.stringify(next.ranking)) {
        const stages = await tx`select id, name from stages where tournament_id = ${input.tournamentId} and kind <> 'knockout'`;
        for (const s of stages) {
          const before = await latestStandings(tx, s.id);
          if (before?.length) impacts.push(warn('impact.ranking', `Standings for "${s.name}" will be recalculated with the new ranking rules; positions may change. Earlier snapshots are kept.`));
        }
      }
      const [ko] = await tx`select count(*)::int as n from stages where tournament_id = ${input.tournamentId} and kind = 'knockout'`;
      if (ko.n > 0 && JSON.stringify(cur.knockout) !== JSON.stringify(next.knockout)) {
        impacts.push(warn('impact.knockout', 'The knockout already exists; new qualification settings will not change it.'));
      }
      if (impacts.length && !input.acknowledgeImpacts) return { applied: false, impacts };
    }
    const [row] = await tx`update tournaments set config = ${JSON.stringify(next)}::text::jsonb where id = ${input.tournamentId} returning config_version`;
    if (started && JSON.stringify(cur.ranking) !== JSON.stringify(next.ranking)) {
      const stages = await tx`select id from stages where tournament_id = ${input.tournamentId} and kind <> 'knockout'`;
      for (const s of stages) await recomputeStandings(tx, input.tournamentId, s.id);
    }
    await audit(tx, { tournamentId: input.tournamentId, actor: input.actorId, action: 'config.update', entity: 'tournament', entityId: input.tournamentId, before: cur, after: next });
    return { applied: true, impacts, configVersion: row.config_version };
  });
}
