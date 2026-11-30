// Minimal database interface shared by Bun's built-in SQL client (tests) and postgres.js (edge functions).
// Both expose a tagged-template query function and `begin(fn)` for transactions.

export interface Sql {
  <T = Row>(strings: TemplateStringsArray, ...values: unknown[]): Promise<T[]>;
  begin<T>(fn: (tx: Sql) => Promise<T>): Promise<T>;
}

export type Row = Record<string, any>;

/** jsonb comes back parsed from postgres.js but as text from Bun; accept both. */
export function json<T = any>(v: unknown): T {
  return (typeof v === 'string' ? JSON.parse(v) : v) as T;
}

export class ServiceError extends Error {
  code: string;
  status: number;
  details?: unknown;
  constructor(code: string, status: number, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export const forbidden = (msg = 'You are not allowed to do this.') => new ServiceError('forbidden', 403, msg);
export const notFound = (what: string) => new ServiceError('not_found', 404, `${what} not found.`);
export const conflict = (code: string, msg: string, details?: unknown) => new ServiceError(code, 409, msg, details);
export const invalid = (code: string, msg: string, details?: unknown) => new ServiceError(code, 422, msg, details);

/**
 * Runs `fn` in one transaction with the backend markers set, so the database triggers accept
 * rule changes and the audit trail knows who acted.
 */
export async function backendTx<T>(sql: Sql, actorId: string, fn: (tx: Sql) => Promise<T>): Promise<T> {
  return sql.begin(async (tx) => {
    await tx`select set_config('app.via_backend', 'on', true), set_config('app.actor', ${actorId}, true)`;
    return fn(tx);
  });
}

export async function audit(
  tx: Sql,
  e: { tournamentId: string; actor: string; action: string; entity: string; entityId?: string | null; before?: unknown; after?: unknown; reason?: string | null },
) {
  await tx`insert into audit_log (tournament_id, actor, action, entity, entity_id, before, after, reason)
           values (${e.tournamentId}, ${e.actor}, ${e.action}, ${e.entity}, ${e.entityId ?? null},
                   ${e.before === undefined ? null : JSON.stringify(e.before)}::text::jsonb,
                   ${e.after === undefined ? null : JSON.stringify(e.after)}::text::jsonb, ${e.reason ?? null})`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function requireUuid(v: unknown, field: string): string {
  if (typeof v !== 'string' || !UUID.test(v)) throw invalid('bad_request', `${field} must be a UUID.`);
  return v;
}
export function requireString(v: unknown, field: string, { min = 1, max = 500 } = {}): string {
  if (typeof v !== 'string' || v.trim().length < min || v.length > max) throw invalid('bad_request', `${field} is required (${min}-${max} characters).`);
  return v.trim();
}
export function requireInt(v: unknown, field: string): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw invalid('bad_request', `${field} must be a whole number.`);
  return v;
}
