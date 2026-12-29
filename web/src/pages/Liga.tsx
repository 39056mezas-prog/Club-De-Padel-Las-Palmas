import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import { subscribeLeague } from '../lib/realtime';
import type { Match, Round, Standing, Team, Tournament } from '../lib/types';
import { longDate } from '../lib/format';
import { useStore } from '../app/store';
import { Badge } from '../ui/Badge';
import { Page } from '../ui/Page';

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
  const num = 'px-2 text-right text-[15px] text-[var(--cream-64)] tabular-nums max-md:hidden';

  return (
    <Page photo="/photo/court-serve.webp" title="Palmas Padel League 2026"
      sub={d && t('league.summary', { ties: d.m.length || 28, ...count })}
      caption={<img src="/img/league-crest.webp" alt="Palmas Padel League" className="h-[84px] w-auto lg:h-[124px]" />}>
      <div className="mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 lg:mt-14">
        <div className="flex gap-2.5" role="tablist">
          {tabs.map((k) => <button key={k} role="tab" aria-selected={shown === k} aria-pressed={shown === k} onClick={() => setTab(k)} className="desk-opt h-11 px-5 text-[15px]">{t(`league.tabs.${k}`)}</button>)}
        </div>
        <p className="text-[14px] text-[var(--cream-64)]">{api.isMock() ? t('league.sample') : t('league.asOf', { date: longDate(api.TABLE_DATE, lang) })}</p>
      </div>
      <div className="anim-rise mt-6">
        <div className="flex h-14 items-center gap-3">
          <h2 className="t-h2">{t('league.group')}</h2>
          {d && <span className="ml-auto text-[14px] text-[var(--cream-64)]">{t('league.count', count)}</span>}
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
                  <tr key={r.competitor} className={`h-[60px] border-t ${r.position === 3 ? 'border-t-brand' : 'border-t-[var(--cream-16)]'}`}>
                    <td className="pl-2"><span className={`grid size-[27px] place-items-center rounded-full text-[14px] font-semibold ${top ? 'bg-brand text-white' : ''}`}>{r.position}</span></td>
                    <td className="px-2">
                      <span className="flex items-center gap-3">
                        <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full text-[9px] font-bold text-cream" style={{ background: tm.color }}>{tm.abbr}</span>
                        <span className="text-[14px] font-medium"><span className="max-md:hidden">{r.competitorName}</span><span className="md:hidden" title={r.competitorName}>{tm.abbr || r.competitorName}</span></span>
                        {r.tied && <span className="rounded-full border border-[var(--cream-16)] px-2 py-[1px] text-[12px] text-[var(--cream-64)] md:ml-1">{t('league.tie')}</span>}
                      </span>
                    </td>
                    <td className={num}>{r.played}</td><td className={num}>{r.wins}–{r.losses}</td><td className={num}>{r.setsWon}–{r.setsLost}</td><td className={num}>{r.pointsFor}–{r.pointsAgainst}</td>
                    <td className={`${num} ${r.pointDiff > 0 ? '!text-free' : r.pointDiff < 0 ? '!text-[#a8341a]' : ''}`}>{r.pointDiff > 0 ? '+' : ''}{r.pointDiff}</td>
                    <td className="pr-3 text-right text-[18px] font-semibold tabular-nums">{r.rankingPoints}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
            {d && shown === 'calendar' && (
              <ol className="relative ml-3 border-l border-[var(--cream-16)] py-2 pr-4 max-md:ml-4 md:m-6">
                {d.r.map((rd) => {
                  const when = new Date(rd.starts_at);
                  const live = rd.status === 'in_progress';
                  return (
                    <li key={rd.id} className="relative py-3 pl-6">
                      <span className={`absolute -left-[5px] top-[21px] size-2.5 rounded-full ${live ? 'bg-brand' : rd.status === 'completed' ? 'bg-free' : 'border border-[var(--cream-40)] bg-ink'}`} />
                      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                        <span className="t-data w-32 whitespace-nowrap text-[17px] font-medium">{when.toLocaleDateString(lang, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                        <span className="font-medium">{rd.label}</span>
                        {live ? <Badge t="status">{t('league.live')}</Badge> : <span className="t-label">{t(`liga2.roundStatus.${rd.status}`)}</span>}
                        <span className="ml-auto text-[13px] text-[var(--cream-64)]">{t('liga2.ties', { n: d.m.filter((m) => m.round_id === rd.id).length })} · {when.toLocaleTimeString(lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span>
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
                    <div className="flex items-center gap-3"><span className="t-data text-[18px] font-semibold">{rd.label}</span>{rd.status === 'in_progress' && <Badge t="status">{t('league.live')}</Badge>}<span className="t-label ml-auto">{new Date(rd.starts_at).toLocaleDateString(lang, { day: 'numeric', month: 'short' })}</span></div>
                    <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                      {d.m.filter((m) => m.round_id === rd.id).map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-3 rounded-[10px] bg-white/70 px-3 py-2 text-[14px]">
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
      <p className="mt-5 max-w-[70ch] text-[13px] text-[var(--cream-64)]">{t('league.note')}</p>
    </Page>
  );
}
