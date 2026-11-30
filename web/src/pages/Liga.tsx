import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import { subscribeLeague } from '../lib/realtime';
import type { Match, Round, Standing, Team, Tournament } from '../lib/types';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Badge, LiveDot } from '../ui/Badge';
import { GlassPanel } from '../ui/GlassPanel';
import { ButtonLink } from '../ui/Button';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';
import { courtById } from '../content/courts';

export default function Liga() {
  useMeta('league');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en-US' : 'es-MX';
  const setStop = useStore((s) => s.setStop);
  const [tab, setTab] = useState<'table' | 'matches' | 'calendar'>('table');
  const [tick, setTick] = useState(0);
  const [d, setD] = useState<{ t: Tournament; s: Standing[]; m: Match[]; r: Round[]; teams: Team[] } | null>(null);
  useBackdrop('/photo/night-match.webp', { dim: 0.72, blur: true });
  useEffect(() => setStop('overview'), [setStop]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const tt = await api.tournament('palmasleague');
      const [s, m, r, teams] = await Promise.all([api.standings(tt.id), api.matches(tt.id), api.rounds(tt.id), api.competitors(tt.id)]);
      if (alive) setD({ t: tt, s, m, r, teams });
    })().catch((e) => console.error('liga', e));
    return () => { alive = false; };
  }, [tick]);
  useEffect(() => subscribeLeague('palmasleague', () => setTick((x) => x + 1)), []);
  const name = (id: string) => d?.teams.find((x) => x.id === id)?.name ?? id;

  return (
    <>
    <section className="relative min-h-dvh px-[var(--gutter)] pb-16 pt-28">
      <div className="relative mx-auto max-w-[1280px]">
        <div className="flex flex-wrap items-center gap-3"><Badge t="status">{t('league.live')}</Badge><span className="t-label">{t('league.kicker')}</span></div>
        <h1 className="t-h1 mt-4">Palmas Padel League <em className="italic">2026</em></h1>
        {d && <p className="mt-3 text-[var(--cream-64)]">{t('league.group')} · 8 · {t('league.played', { a: d.t.matches_played, b: d.t.matches_total })}</p>}

        <div className="mt-8 flex gap-1 border-b border-[var(--cream-16)]" role="tablist">
          {(['table', 'matches', 'calendar'] as const).map((k) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
              className={`relative h-11 px-4 text-[15px] ${tab === k ? 'text-cream after:absolute after:inset-x-3 after:-bottom-px after:h-[2px] after:bg-ball' : 'text-[var(--cream-64)] hover:text-cream'}`}>{t(`league.tabs.${k}`)}</button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <GlassPanel className="overflow-x-auto p-2 md:p-4">
            {!d && <p className="p-8 text-center text-[var(--cream-64)]">…</p>}
            {d && tab === 'table' && (
              <table className="w-full min-w-[560px] text-left">
                <thead className="t-label">
                  <tr>{['pos', 'team', 'pj', 'pg', 'pp', 'sets', 'pts'].map((k) => <th key={k} className={`px-3 py-3 font-normal ${k === 'team' ? '' : 'text-right'}`}>{t(`league.${k}`)}</th>)}</tr>
                </thead>
                <tbody>
                  {d.s.map((r) => (
                    <tr key={r.competitor} className="border-t border-[var(--cream-16)]">
                      <td className="t-data px-3 py-3 text-right text-[18px] text-[var(--cream-64)]">{r.position}</td>
                      <td className="px-3 py-3 font-medium">{r.competitorName}</td>
                      <td className="t-data px-3 py-3 text-right text-[18px]">{r.played}</td>
                      <td className="t-data px-3 py-3 text-right text-[18px]">{r.wins}</td>
                      <td className="t-data px-3 py-3 text-right text-[18px]">{r.losses}</td>
                      <td className="t-data px-3 py-3 text-right text-[18px] text-[var(--cream-64)]">{r.setsWon}–{r.setsLost}</td>
                      <td className="t-data px-3 py-3 text-right text-[22px] font-semibold">{r.rankingPoints}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {d && tab === 'calendar' && (
              <ol className="relative ml-3 border-l border-[var(--cream-16)] py-2">
                {d.r.map((rd) => {
                  const when = new Date(rd.starts_at);
                  const live = rd.status === 'in_progress';
                  return (
                    <li key={rd.id} className="relative py-3 pl-6">
                      <span className={`absolute -left-[5px] top-[22px] size-2.5 rounded-full ${live ? 'bg-ball' : rd.status === 'completed' ? 'bg-free' : 'border border-[var(--cream-40)] bg-ink'}`} />
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <span className="t-data w-28 text-[18px] font-semibold">{when.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span className="font-medium">{rd.label}</span>
                        {live ? <Badge t="status">{t('league.live')}</Badge> : <span className="t-label text-[10px]">{t(`liga2.roundStatus.${rd.status}`)}</span>}
                        <span className="ml-auto text-[13px] text-[var(--cream-64)]">{t('liga2.ties', { n: d.m.filter((m) => m.round_id === rd.id).length })} · {when.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {d && tab === 'matches' && (
              <ul>
                {d.r.map((rd) => (
                  <li key={rd.id} className="border-t border-[var(--cream-16)] px-3 py-4 first:border-0">
                    <div className="flex items-center gap-3"><span className="t-data text-[18px] font-semibold">{rd.label}</span>{rd.status === 'in_progress' && <Badge t="status">{t('league.live')}</Badge>}<span className="t-label ml-auto">{new Date(rd.starts_at).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</span></div>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {d.m.filter((m) => m.round_id === rd.id).map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-white/3 px-3 py-2 text-[14px]">
                          <span className="truncate">{name(m.sideA)}</span>
                          <span className="t-data shrink-0 text-[17px]">{m.score ? `${m.score.a}–${m.score.b}` : t('league.vs')}</span>
                          <span className="truncate text-right">{name(m.sideB)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </GlassPanel>
          <div className="grid content-start gap-4">
            {api.isMock() && <p className="t-label flex items-center gap-2"><LiveDot className="!bg-ball" />{t('league.sample')}</p>}
            {d && (
              <GlassPanel className="p-5">
                <div className="flex items-baseline justify-between"><h2 className="font-serif text-[28px]">{t('liga2.upcoming')}</h2><button onClick={() => setTab('matches')} className="text-[13px] text-[var(--cream-64)] hover:text-cream">{t('liga2.seeAll')} →</button></div>
                <ul className="mt-3 grid gap-2">
                  {d.m.filter((m) => m.status !== 'completed').slice(0, 3).map((m) => {
                    const when = new Date(m.scheduled_at);
                    return (
                      <li key={m.id} className="rounded-[14px] border border-[var(--cream-16)] bg-white/3 p-3 text-center">
                        <p className="flex items-center justify-center gap-3 font-semibold"><span className="truncate">{name(m.sideA)}</span><span className="t-label text-[10px]">{t('league.vs')}</span><span className="truncate">{name(m.sideB)}</span></p>
                        <p className="t-data mt-1 text-[14px] text-[var(--cream-64)]">{when.toLocaleDateString(lang, { day: 'numeric', month: 'short' })} · {when.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit' })} · {t('liga2.court', { n: courtById(m.court_id)?.n ?? '–' })}</p>
                      </li>
                    );
                  })}
                </ul>
              </GlassPanel>
            )}
            <GlassPanel className="overflow-hidden">
              <img src="/photo/court-night.webp" alt="" className="aspect-[16/10] w-full object-cover" />
              <div className="p-5">
                <p className="font-serif text-[28px] leading-tight">{lang === 'en-US' ? 'Sign up your team' : 'Inscribe a tu equipo'}</p>
                <ButtonLink to="/eventos" size="sm" arrow className="mt-4">{lang === 'en-US' ? 'Next season' : 'Próxima temporada'}</ButtonLink>
              </div>
            </GlassPanel>
          </div>
        </div>
      </div>
    </section>
    <Footer />
    <BottomBar />
    </>
  );
}
