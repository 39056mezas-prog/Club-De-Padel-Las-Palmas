// deno-lint-ignore-file no-explicit-any
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { handle } from '../las-palmas-booking/handler.ts';

/* Secrets (supabase secrets set …):
     IP_SALT            random string, so IP hashes can't be reversed
     ALLOWED_ORIGINS    comma-separated, e.g. https://laspalmaspadel.com
     STAFF_WEBHOOK_URL  optional: receives {code, court, start, name, phone} for each new hold
                        (Make/Zapier/n8n → WhatsApp or email to the club)
   SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform. */
const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const salt = Deno.env.get('IP_SALT') ?? '';
const webhook = Deno.env.get('STAFF_WEBHOOK_URL');

async function hashIp(ip: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ip));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

Deno.serve((req) => handle(req, {
  rpc: async (args) => {
    const { data, error } = await sb.rpc('request_hold', args);
    return { data: data as any, error: error ? { code: (error as any).code, message: error.message } : null };
  },
  hashIp,
  notify: webhook ? async (b) => { await fetch(webhook, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) }); } : undefined,
  allowedOrigins: (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean),
}));
