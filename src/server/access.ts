import type { Sql } from './db.ts';
import { forbidden, notFound } from './db.ts';

export type StaffRole = 'owner' | 'admin' | 'assistant';

/**
 * Permission matrix (enforced here, in the backend, for every operation):
 *   enter & confirm results ............ owner, admin, assistant
 *   correct / void a confirmed result ... owner, admin
 *   substitutions, knockout, rules ...... owner, admin
 *   submit a result for review .......... a player in that match, only if the tournament allows it
 */
export async function staffRole(tx: Sql, tournamentId: string, userId: string): Promise<StaffRole | null> {
  const [t] = await tx`select owner_id from tournaments where id = ${tournamentId}`;
  if (!t) throw notFound('Tournament');
  if (t.owner_id === userId) return 'owner';
  const [s] = await tx`select role from tournament_staff where tournament_id = ${tournamentId} and user_id = ${userId}`;
  return (s?.role as StaffRole) ?? null;
}

export async function requireStaff(tx: Sql, tournamentId: string, userId: string): Promise<StaffRole> {
  const r = await staffRole(tx, tournamentId, userId);
  if (!r) throw forbidden('Only tournament staff can do this.');
  return r;
}

export async function requireAdmin(tx: Sql, tournamentId: string, userId: string): Promise<StaffRole> {
  const r = await staffRole(tx, tournamentId, userId);
  if (r !== 'owner' && r !== 'admin') throw forbidden('Only the tournament owner or an admin can do this.');
  return r;
}

/** Tournament participants linked to this user account (a user may be linked to a player profile). */
export async function linkedParticipants(tx: Sql, tournamentId: string, userId: string): Promise<string[]> {
  const rows = await tx`select tp.id from tournament_participants tp join players p on p.id = tp.player_id
                        where tp.tournament_id = ${tournamentId} and p.user_id = ${userId}`;
  return rows.map((r) => r.id as string);
}
