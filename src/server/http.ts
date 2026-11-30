// HTTP layer for the `tournament-ops` edge function. Runtime-agnostic (Request -> Response), so the same
// handler runs in Supabase Edge Functions (Deno) and in the Bun integration tests.
import type { Sql } from './db.ts';
import { ServiceError, invalid } from './db.ts';
import { confirmSubmission, rejectSubmission, submitResult, voidResult } from './results.ts';
import { substitute } from './substitutions.ts';
import { createKnockout } from './bracket.ts';
import { updateTournamentConfig } from './tournaments.ts';
import { generateRounds, previewRounds } from './rounds.ts';

export interface HttpDeps {
  sql: Sql;
  /** Verifies the caller's Supabase access token and returns the user id, or null if invalid. */
  verifyUser(token: string): Promise<string | null>;
  allowedOrigin?: string;
  log?: (msg: string, err?: unknown) => void;
}

type Handler = (sql: Sql, actorId: string, body: any) => Promise<unknown>;

const routes: Record<string, Handler> = {
  '/results/submit': (sql, actorId, b) => submitResult(sql, { ...b, actorId }),
  '/results/confirm': (sql, actorId, b) => confirmSubmission(sql, { resultId: b.resultId, expectedVersion: b.expectedVersion, actorId }),
  '/results/reject': (sql, actorId, b) => rejectSubmission(sql, { resultId: b.resultId, reason: b.reason, actorId }),
  '/results/void': (sql, actorId, b) => voidResult(sql, { matchId: b.matchId, reason: b.reason, expectedVersion: b.expectedVersion, actorId }),
  '/substitutions': (sql, actorId, b) => substitute(sql, { ...b, actorId }),
  '/knockout': (sql, actorId, b) => createKnockout(sql, { tournamentId: b.tournamentId, entrants: b.entrants, thirdPlace: !!b.thirdPlace, name: b.name, actorId }),
  '/rounds/preview': (sql, actorId, b) => previewRounds(sql, { tournamentId: b.tournamentId, mode: b.mode, count: b.count, unavailable: b.unavailable, actorId }),
  '/rounds/generate': (sql, actorId, b) => generateRounds(sql, {
    tournamentId: b.tournamentId, mode: b.mode, count: b.count, unavailable: b.unavailable,
    idempotencyKey: b.idempotencyKey, expectedRoundCount: b.expectedRoundCount, actorId,
  }),
  '/config': (sql, actorId, b) => updateTournamentConfig(sql, { tournamentId: b.tournamentId, config: b.config, acknowledgeImpacts: !!b.acknowledgeImpacts, actorId }),
};

const MAX_BODY = 64 * 1024;

export async function handleRequest(req: Request, deps: HttpDeps): Promise<Response> {
  const cors = {
    'access-control-allow-origin': deps.allowedOrigin ?? '*',
    'access-control-allow-headers': 'authorization, content-type, x-client-info, apikey',
    'access-control-allow-methods': 'POST, OPTIONS',
  };
  const reply = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...cors } });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return reply(405, { error: { code: 'method_not_allowed', message: 'Use POST.' } });

  const path = '/' + new URL(req.url).pathname.split('/tournament-ops/')[1]?.replace(/\/+$/, '');
  const handler = routes[path];
  if (!handler) return reply(404, { error: { code: 'unknown_operation', message: `Unknown operation ${path}.` } });

  const token = req.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const actorId = token ? await deps.verifyUser(token).catch(() => null) : null;
  if (!actorId) return reply(401, { error: { code: 'unauthenticated', message: 'Sign in to continue.' } });

  let body: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY) throw invalid('too_large', 'Request is too large.');
    body = JSON.parse(text || '{}');
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw invalid('bad_request', 'Body must be a JSON object.');
    // never let the client choose who it is
    delete (body as any).actorId;
  } catch (e) {
    if (e instanceof ServiceError) return reply(e.status, { error: { code: e.code, message: e.message } });
    return reply(400, { error: { code: 'bad_json', message: 'Body must be valid JSON.' } });
  }

  try {
    const result = await handler(deps.sql, actorId, body);
    return reply(200, { data: result });
  } catch (e: any) {
    if (e instanceof ServiceError) return reply(e.status, { error: { code: e.code, message: e.message, details: e.details } });
    const sqlstate = e?.errno ?? e?.code;
    if (sqlstate === '23505') return reply(409, { error: { code: 'duplicate', message: 'This change conflicts with an existing record (it may already have been applied).' } });
    if (sqlstate === '40001' || sqlstate === '40P01') return reply(409, { error: { code: 'retry', message: 'Another change happened at the same time. Please retry.' } });
    if (sqlstate === '22P02') return reply(422, { error: { code: 'bad_request', message: 'A value in the request has the wrong format.' } });
    deps.log?.('tournament-ops failed', e);
    return reply(500, { error: { code: 'internal', message: 'Something went wrong. Nothing was changed.' } });
  }
}
