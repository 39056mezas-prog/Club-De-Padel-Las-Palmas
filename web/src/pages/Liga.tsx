import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import { subscribeLeague } from '../lib/realtime';
import type { Match, Round, Standing, Team, Tournament } from '../lib/types';
import { clubFormat } from '../lib/clubTime';
import { longDate } from '../lib/format';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Depth } from '../ui/Depth';
import { Badge } from '../ui/Badge';
import { ClubLinks } from '../ui/ClubLinks';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';

const TABS = ['table', 'matches', 'calendar'] as const;
type Tab = (typeof TABS)[number];
/* One colour per team, in seed order. */
const TEAM_COLOR = ['#ff5a3c', '#0fc6b4', '#3f7ddb', '#dba62f', '#a272f5', '#33b061', '#f2619c', '#33a1dd'];

/** Torneos: the league's table, matches and calendar. */
export default function Liga() {
  useMeta('league');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en-US' : 'es-MX';
  const setStop = useStore((s) => s.setStop);
  const asked = (useLocation().state as { tab?: Tab } | null)?.tab;
  const [tab, setTab] = useState<Tab>(asked ?? 'table');
  const [tick, setTick] = useState(0);
  const [d, setD] = useState<{ t: Tournament; s: Standing[]; m: Match[]; r: Round[]; teams: Team[] } | null>(null);
  useBackdrop('solid');
  useEffect(() => setStop('map'), [setStop]);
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

  const team = (id: string) => { const i = d?.teams.findIndex((x) => x.id === id) ?? -1; return { abbr: d?.teams[i]?.abbr ?? '', color: TEAM_COLOR[Math.max(i, 0) % TEAM_COLOR.length] }; };
  // matches and calendar appear once there are real ones
  const tabs = TABS.filter((k) => k === 'table' || !d || (k === 'matches' ? d.m.length : d.r.length) > 0);
  const shown = tabs.includes(tab) ? tab : 'table';
  const count = d ? { a: d.t.matches_played ?? 0, b: d.t.matches_total ?? 0 } : { a: 0, b: 0 };
  const num = 'px-2 text-right text-[14px] text-cream/75 tabular-nums max-md:hidden';

  return (
    <>
    <section className="relative mx-auto min-h-dvh max-w-[calc(1080px+2*var(--gutter))] px-[var(--gutter)] pb-16 pt-[110px] md:pt-[128px]">
      <div className="relative flex min-h-[144px] items-center gap-4 overflow-hidden px-4 py-5 md:h-[176px] md:gap-7 md:px-8">
        <Depth tilt={10} scroll={14}><img src="/photo/poster-jornada.webp" alt="" className="size-full object-cover object-[50%_62%] opacity-30" /></Depth>
        <div aria-hidden className="absolute inset-0 bg-gradient-to-r from-ink/80 via-transparent to-ink/60" />
        <img src="/img/league-crest.webp" alt="Palmas Padel League" className="relative h-[58px] w-auto md:h-[78px]" />
        <div className="relative min-w-0 flex-1">
          <p className="t-tag">{t('league.org')}</p>
          <h1 className="mt-1.5 text-[20px] font-light leading-[1.1] tracking-[-.01em] md:text-[28px]">Palmas Padel League 2026</h1>
          {d && <p className="mt-2 text-[13px] text-[var(--cream-64)]">{t('league.summary', { ties: d.m.length || 28, ...count })}</p>}
        </div>
        {d && count.b > 0 && <div className="relative text-right max-md:hidden"><p className="t-tag">{t('league.season')}</p><p className="mt-1 text-[19px] font-semibold">{Math.round((count.a / count.b) * 100)}%</p></div>}
      </div>

      {!api.isMock() && <p className="t-tag mt-7">{t('league.asOf', { date: longDate(api.TABLE_DATE, lang) })}</p>}
      {api.isMock() && <p className="t-tag mt-7 inline-flex items-center gap-2.5 rounded-full border border-ball/60 bg-ball/8 px-4 py-2 !text-[var(--color-ball-text)]"><i className="size-1.5 shrink-0 rounded-full bg-ball" />{t('league.sample')}</p>}
      <h2 className="mt-12 text-[22px] font-light md:mt-16 md:text-[28px]">{t('league.heading')}</h2>

      <div className="mt-8 flex border-b border-[var(--cream-16)] md:mt-10" role="tablist">
        {tabs.map((k) => (
          <button key={k} role="tab" aria-selected={shown === k} onClick={() => setTab(k)}
            className={`relative h-11 px-[16px] text-[11px] uppercase tracking-[.16em] ${shown === k ? 'text-cream after:absolute after:inset-x-0 after:-bottom-px after:h-[2px] after:bg-ball' : 'text-[var(--cream-64)] hover:text-cream'}`}>{t(`league.tabs.${k}`)}</button>
        ))}
      </div>

      <div className="glass-card anim-rise mt-8 overflow-hidden">
        <div className="flex h-[54px] items-center gap-3 border-b border-[var(--cream-16)] bg-white/4 px-5">
          <span aria-hidden className="grid size-7 place-items-center rounded-full bg-ball/20 text-[12px] font-semibold text-[var(--color-ball-text)]">A</span>
          <h3 className="text-[14px] font-medium">{t('league.group')}</h3>
          {d && <span className="ml-auto font-mono text-[11px] text-[var(--cream-64)]">{t('league.count', count)}</span>}
        </div>
        {!d && <p className="p-8 text-center text-[var(--cream-64)]">…</p>}
        {d && shown === 'table' && (
          <table className="w-full text-left">
            <thead className="t-tag">
              <tr>
                <th className="w-[52px] py-2 pl-2 font-normal">{t('league.pos')}</th><th className="px-2 font-normal">{t('league.team')}</th>
                {['pj', 'wl', 'sets', 'games', 'dif'].map((k) => <th key={k} className="px-2 text-right font-normal max-md:hidden">{t(`league.${k}`)}</th>)}
                <th className="pr-3 text-right font-normal">{t('league.pts')}</th>
              </tr>
            </thead>
            <tbody>
              {d.s.map((r) => {
                const tm = team(r.competitor), top = r.position <= 2;
                return (
                  <tr key={r.competitor} className={`h-[50px] border-t ${r.position === 3 ? 'border-t-ball' : 'border-t-white/8'}`}>
                    <td className="pl-2"><span className={`grid size-[27px] place-items-center rounded-[7px] text-[14px] font-semibold ${top ? 'bg-ball/20 text-[var(--color-ball-text)]' : ''}`}>{r.position}</span></td>
                    <td className="px-2">
                      <span className="flex items-center gap-3">
                        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full text-[8px] font-bold text-ink ring-2 ring-ink/60" style={{ background: tm.color }}>{tm.abbr}</span>
                        <span className="text-[13px] font-medium"><span className="max-md:hidden">{r.competitorName}</span><span className="md:hidden" title={r.competitorName}>{tm.abbr || r.competitorName}</span></span>
                        {r.tied && <span className="rounded-full border border-ball/60 px-2 py-[2px] text-[8px] uppercase tracking-[.14em] text-[var(--color-ball-text)] md:ml-1">{t('league.tie')}</span>}
                      </span>
                    </td>
                    <td className={num}>{r.played}</td><td className={num}>{r.wins}–{r.losses}</td><td className={num}>{r.setsWon}–{r.setsLost}</td><td className={num}>{r.pointsFor}–{r.pointsAgainst}</td>
                    <td className={`${num} ${r.pointDiff > 0 ? '!text-free' : r.pointDiff < 0 ? '!text-[#f08a78]' : ''}`}>{r.pointDiff > 0 ? '+' : ''}{r.pointDiff}</td>
                    <td className="pr-3 text-right text-[15px] font-semibold tabular-nums">{r.rankingPoints}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
            {d && shown === 'calendar' && (
              <ol className="relative ml-3 border-l border-[var(--cream-16)] py-2 pr-4 max-md:ml-4 md:m-6">
                {d.r.map((rd) => {
                  const live = rd.status === 'in_progress';
                  return (
                    <li key={rd.id} className="relative py-3 pl-6">
                      <span className={`absolute -left-[5px] top-[22px] size-2.5 rounded-full ${live ? 'bg-ball' : rd.status === 'completed' ? 'bg-free' : 'border border-[var(--cream-40)] bg-ink'}`} />
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <span className="t-data w-28 text-[18px] font-semibold">{clubFormat(rd.starts_at, lang, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span className="font-medium">{rd.label}</span>
                        {live ? <Badge t="status">{t('league.live')}</Badge> : <span className="t-label text-[10px]">{t(`liga2.roundStatus.${rd.status}`)}</span>}
                        <span className="ml-auto text-[13px] text-[var(--cream-64)]">{t('liga2.ties', { n: d.m.filter((m) => m.round_id === rd.id).length })} · {clubFormat(rd.starts_at, lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {d && shown === 'matches' && (
              <ul>
                {d.r.map((rd) => (
                  <li key={rd.id} className="border-t border-[var(--cream-16)] px-3 py-4 first:border-0">
                    <div className="flex items-center gap-3"><span className="t-data text-[18px] font-semibold">{rd.label}</span>{rd.status === 'in_progress' && <Badge t="status">{t('league.live')}</Badge>}<span className="t-label ml-auto">{clubFormat(rd.starts_at, lang, { day: 'numeric', month: 'short' })}</span></div>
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
      </div>
      <p className="mt-4 text-[11px] text-[var(--cream-64)]">{t('league.note')}</p>
    </section>
    <ClubLinks here="league" />
    <Footer />
    <BottomBar />
    </>
  );
}
