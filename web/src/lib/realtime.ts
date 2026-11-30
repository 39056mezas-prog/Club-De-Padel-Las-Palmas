import { cfg } from './api';

/** Live mode only: call `onChange` whenever league results or standings change (Supabase Realtime).
    The client is loaded on demand so mock mode and other pages never download it. */
export function subscribeLeague(tournamentId: string, onChange: () => void): () => void {
  if (cfg.mode !== 'supabase') return () => {};
  let stop = () => {};
  let cancelled = false;
  void import('@supabase/supabase-js').then(({ createClient }) => {
    if (cancelled) return;
    const sb = createClient(cfg.url, cfg.key, { auth: { persistSession: false } });
    const ch = sb.channel(`league-${tournamentId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'standings_snapshots', filter: `tournament_id=eq.${tournamentId}` }, onChange)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `tournament_id=eq.${tournamentId}` }, onChange)
      .subscribe();
    stop = () => { void sb.removeChannel(ch); };
  });
  return () => { cancelled = true; stop(); };
}
