import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { Link } from '../ui/SiteLink';
import { ON_PLAYTOMIC } from '../lib/bookOn';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import type { ClubEvent } from '../content/events';
import type { Standing, TakenRange, Tournament } from '../lib/types';
import { CLUB, MEMBERSHIP } from '../content/club';
import { COURTS, courtKind, type Court } from '../content/courts';
import { dayISO, freeCourtsAt, isTaken, type Slot } from '../lib/slots';
import { contactLink } from '../lib/contact';
import { dayLabel, longDate } from '../lib/format';
import { useTodayHours } from '../lib/useTodayHours';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { prefersReducedMotion } from '../ui/motion';
import { Arrow } from '../ui/Button';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';

type Lang = 'es' | 'en';
type DayData = { slots: Slot[]; taken: TakenRange[] };
const LEAD_MS = 20 * 60000;
const DAY = 86400000;
const h2 = 't-data text-[34px] font-semibold leading-none !tracking-[.01em] md:text-[38px]';
const card = 'rounded-[16px] border border-[var(--cream-16)] bg-[#0b2219]';
const btnCream = 'inline-flex h-11 items-center rounded-[10px] bg-cream px-4 text-[14px] font-medium text-ink hover:bg-white';
const btnLine = 'inline-flex h-11 items-center rounded-[10px] border border-[var(--cream-40)] px-4 text-[14px] font-medium hover:border-cream';
const locale = (l: Lang) => (l === 'en' ? 'en-US' : 'es-MX');
const when = (e: ClubEvent, lang: Lang) => { const d = new Date(e.starts_at); return [d.toLocaleDateString(locale(lang), { weekday: 'short', day: 'numeric', month: 'short' }), d.toLocaleTimeString(locale(lang), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })]; };

/** Wide slides with the neighbours peeking in on both sides; it goes round without an end. */
function Carousel({ items, lang }: { items: ClubEvent[]; lang: Lang }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const [hold, setHold] = useState(false);
  const n = items.length;
  useEffect(() => {
    if (n < 2 || hold || prefersReducedMotion()) return;
    const id = setInterval(() => setI((x) => x + 1), 8000);
    return () => clearInterval(id);
  }, [n, hold]);
  if (!n) return <div className="mx-auto h-[435px] w-[88vw] animate-pulse rounded-[18px] bg-white/5 md:w-[84.5vw]" />;
  const at = ((i % n) + n) % n;
  const arrow = 'absolute top-1/2 z-10 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-ink/45 hover:bg-ink/80 max-md:hidden';
  const chevron = (d: string) => <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>;
  return (
    <section aria-roledescription="carrusel" aria-label={t('events.featured')} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="overflow-x-clip">
        <div className="relative mx-auto h-[440px] w-[88vw] md:h-[clamp(400px,32vw,600px)] md:w-[84.5vw]">
          {[-2, -1, 0, 1, 2].map((o) => {
            const k = i + o, e = items[((k % n) + n) % n], [date, time] = when(e, lang), on = o === 0;
            return (
              <article key={k} inert={!on} aria-hidden={!on} style={{ transform: `translateX(calc(${o} * (100% + 1.4vw)))` }}
                className={`absolute inset-0 overflow-hidden rounded-[18px] transition-[transform,opacity] duration-[700ms] ease-[var(--ease-out)] ${on ? '' : 'opacity-60'}`}>
                <img src={e.hero ?? e.poster} alt="" className="absolute inset-0 size-full object-cover object-[50%_30%]" />
                <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(7_20_16/.88),rgb(7_20_16/.45)_52%,transparent_80%)]" />
                <div className="absolute inset-x-5 bottom-8 md:inset-x-[4vw] md:bottom-[12%]">
                  <div className="max-w-[620px] border-l-[6px] border-ball pl-4">
                    <h2 className="t-data text-[clamp(42px,4.7vw,78px)] font-bold leading-[.96] !tracking-[0]">{e.title}</h2>
                    <p className="mt-3 flex w-fit flex-wrap items-stretch bg-ink/70">
                      <span className="t-data grid place-items-center bg-ball px-3 py-1 text-[19px] font-semibold leading-6 text-ink">{t(`events.status.${e.status}`)}</span>
                      <span className="px-3 py-1.5 text-[15px]">{e.subtitle.split(' · ')[0]} | {date} | {time}</span>
                    </p>
                  </div>
                  <div className="mt-5 flex flex-wrap gap-2.5 md:pl-6">
                    {e.type === 'liga' ? (
                      <><Link to="/torneos" className={btnCream}>{t('events.seeTableShort')}</Link><Link to="/torneos" state={{ tab: 'calendar' }} className={btnLine}>{t('events.seeCalendar')}</Link></>
                    ) : (
                      <a href={contactLink(t('events.signupMsg', { title: e.title, when: `${date} ${time}` }))} target="_blank" rel="noreferrer" className={btnCream}>{t(`events.actions.${e.action}`)}</a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
          <button aria-label={t('events.prev')} onClick={() => setI(i - 1)} className={`${arrow} left-3`}>{chevron('M11 3 5 9l6 6')}</button>
          <button aria-label={t('events.next')} onClick={() => setI(i + 1)} className={`${arrow} right-3`}>{chevron('m7 3 6 6-6 6')}</button>
        </div>
      </div>
      <div className="mt-2 flex justify-center">
        {items.map((e, k) => (
          <button key={e.id} aria-label={e.title} aria-current={k === at} onClick={() => setI(i + k - at)} className="grid h-7 place-items-center px-[3px]"><i className={`block h-[5px] rounded-full transition-all ${k === at ? 'w-6 bg-ball' : 'w-2 bg-white/30'}`} /></button>
        ))}
      </div>
    </section>
  );
}

function Field({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 flex-1 rounded-[10px] border border-[var(--cream-16)] bg-ink/25 px-4 py-2 focus-within:border-ball hover:border-[var(--cream-40)]">
      <span className="block text-[11px] text-[var(--cream-64)]">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="w-full appearance-none truncate bg-transparent text-[15px] outline-none focus-visible:outline-none max-md:text-[16px]">{children}</select>
    </label>
  );
}

/** "Reserva tu cancha": day, hour and format; answers with the nearest free court. */
function BookingBar({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const setAssigned = useStore((s) => s.setAssigned);
  const days = useMemo(() => Array.from({ length: CLUB.daysAhead }, (_, k) => dayISO(new Date(new Date().setHours(12, 0, 0, 0) + k * DAY))), []);
  const [day, setDay] = useState('');
  const [start, setStart] = useState('');
  const [mode, setMode] = useState<'doubles' | 'solo'>('doubles');
  const [data, setData] = useState<(DayData & { day: string }) | null>(null);
  useEffect(() => { void api.nextFreeSlot().then((a) => { setDay(a?.slot.day ?? days[0]); setStart(a?.slot.start ?? ''); }); }, [days]);
  useEffect(() => {
    if (!day) return;
    let alive = true;
    void api.daySlots(day).then((x) => { if (alive) setData({ ...x, day }); });
    return () => { alive = false; };
  }, [day]);
  const open = useMemo(() => (data?.slots ?? []).filter((s) => Date.parse(s.startISO) > Date.now() + LEAD_MS), [data]);
  useEffect(() => { if (open.length && !open.some((s) => s.start === start)) setStart(open[0].start); }, [open, start]);
  const slot = data?.day === day ? open.find((s) => s.start === start) : undefined;
  const free = slot && data ? freeCourtsAt(COURTS.filter((c) => c.singles === (mode === 'solo')), slot, data.taken) : [];
  const court = free[0];
  return (
    <section className="flex flex-col gap-4 rounded-[16px] border border-[#2b5a47] bg-panel p-5 xl:flex-row xl:items-center md:px-6">
      <div className="shrink-0 xl:w-[196px]"><h2 className="t-data text-[25px] font-semibold leading-tight !tracking-[.02em]">{t('events.bookTitle')}</h2><p className="text-[12px] text-[var(--cream-64)]">{t('events.bookSub')}</p></div>
      <div className="grid flex-[2] grid-cols-2 gap-3 md:flex">
        <Field label={t('events.day')} value={day} onChange={setDay}>{days.map((d) => <option key={d} value={d} className="bg-panel">{dayLabel(d, lang, t)}</option>)}</Field>
        <Field label={t('events.hour')} value={start} onChange={setStart}>{open.map((s) => <option key={s.start} value={s.start} className="bg-panel">{s.start} · 90 min</option>)}</Field>
        <Field label={t('events.mode')} value={mode} onChange={(v) => setMode(v as 'doubles' | 'solo')}><option value="doubles" className="bg-panel">{t('events.doubles')}</option><option value="solo" className="bg-panel">1 v 1</option></Field>
      </div>
      <div aria-live="polite" className={`flex min-h-[56px] flex-1 items-center gap-3 rounded-[10px] border px-4 py-2 ${court ? 'border-[#3f7d57] bg-free/10' : 'border-[var(--cream-16)]'}`}>
        <i aria-hidden className={`size-2 shrink-0 rounded-full ${court ? 'bg-free' : 'bg-white/30'}`} />
        <span><b className="block text-[15px] font-medium leading-tight">{court ? t('events.courtFree', { court: court.name[lang] }) : t('events.noneFree')}</b>
          <span className="text-[12px] text-[var(--cream-64)]">{court ? `${courtKind(court, lang)} · ${court.price ? `$${court.price}` : t('court.priceTbd')}` : t('events.noneFreeSub')}</span></span>
      </div>
      <div className="flex items-center gap-4">
        <button disabled={!court} onClick={() => { if (court && slot) { setAssigned({ slot, court, free }); nav('/reservar'); } }} className="t-data h-[54px] flex-1 rounded-[10px] bg-ball px-7 text-[21px] font-semibold text-ink hover:brightness-110 disabled:opacity-40">{t('nav.book')}</button>
        <Link to="/reservar" className="flex h-11 items-center gap-2 whitespace-nowrap text-[13px] font-medium hover:text-white">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden><path d="m12 3 8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9" /></svg>{t('events.see3d')}
        </Link>
      </div>
    </section>
  );
}

/** While bookings are taken on Playtomic: one clear way there, and no free times we can't vouch for. */
function BookOnPlaytomic() {
  const { t } = useTranslation();
  return (
    <section className="flex flex-col gap-4 rounded-[16px] border border-[#2b5a47] bg-panel p-5 sm:flex-row sm:items-center sm:justify-between md:px-6">
      <div><h2 className="t-data text-[25px] font-semibold leading-tight !tracking-[.02em]">{t('events.bookTitle')}</h2><p className="mt-1 text-[14px] text-[var(--cream-64)]">{t('playtomic.pitch')}</p></div>
      <a href={CLUB.playtomic} target="_blank" rel="noreferrer" className="t-data grid h-[54px] shrink-0 place-items-center rounded-[10px] bg-ball px-7 text-[21px] font-semibold text-ink hover:brightness-110">{t('nav.book')}</a>
    </section>
  );
}

/** The nine courts with the next hour each one is free. Once today is over it shows tomorrow. */
function Available({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const setAssigned = useStore((s) => s.setAssigned);
  const [d, setD] = useState<{ tomorrow: boolean; rows: { court: Court; slot: Slot | null }[] } | null>(null);
  const load = useCallback(async () => {
    for (const k of [0, 1]) {
      const { slots, taken } = await api.daySlots(dayISO(new Date(Date.now() + k * DAY)));
      const open = slots.filter((s) => Date.parse(s.startISO) > Date.now() + LEAD_MS);
      if (!open.length && k === 0) continue;
      setD({ tomorrow: k === 1, rows: COURTS.map((court) => ({ court, slot: open.find((s) => !isTaken(court.id, s, taken)) ?? null })) });
      return;
    }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const first = d?.rows.map((r) => r.slot?.start ?? '99').sort()[0];
  return (
    <section>
      <div className="flex items-end justify-between gap-4"><h2 className={h2}>{d?.tomorrow ? t('events.availTomorrow') : t('events.availToday')}</h2><Link to="/reservar" className="shrink-0 text-[13px] font-medium hover:underline">{t('events.wholeDay')} →</Link></div>
      <ul className="no-scrollbar mt-5 flex gap-2.5 overflow-x-auto max-md:-mx-5 max-md:px-5 lg:grid lg:grid-cols-9">
        {(d?.rows ?? COURTS.map((court) => ({ court, slot: null }))).map(({ court, slot }) => (
          <li key={court.id} className="w-[128px] shrink-0 lg:w-auto">
            <button disabled={!slot} onClick={() => { if (slot) { setAssigned({ slot, court, free: [court] }); nav('/reservar'); } }}
              className={`h-[96px] w-full rounded-[12px] border bg-[#0d271d] px-3.5 text-left transition-colors hover:border-cream disabled:opacity-45 ${slot && slot.start === first ? 'border-[#3f7d57]' : 'border-[var(--cream-16)]'}`}>
              <span className="flex items-center gap-2 whitespace-nowrap text-[12px] text-cream/80">{court.singles && <i aria-hidden className="size-2 rounded-[2px] bg-solo" />}{court.name[lang]}{court.singles && ' · 1v1'}</span>
              <span className="mt-1.5 block font-data text-[29px] font-semibold leading-none">{slot ? slot.start : d ? t('events.fullCourt') : '–'}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function EventCard({ e, lang }: { e: ClubEvent; lang: Lang }) {
  const { t } = useTranslation();
  const [date, time] = when(e, lang);
  const league = e.type === 'liga', bits = e.subtitle.split(' · ');
  const title = league ? bits.slice(0, 2).join(' · ') : e.title;
  const tag = { liga: 'Palmas Padel League', americano: t(`events.levels.${e.level}`), torneo: t(`events.levels.${e.level}`), clinica: e.subtitle, social: 'La Bolea' }[e.type];
  const body = (
    <>
      <div className="relative aspect-[1.6] overflow-hidden rounded-[12px]">
        <img src={e.poster} alt="" loading="lazy" className="size-full object-cover object-[50%_30%] transition-transform duration-[600ms] group-hover:scale-[1.04]" />
        <span className={`absolute left-2.5 top-2.5 rounded-[4px] px-2 py-0.5 font-mono text-[11px] uppercase tracking-[.1em] text-ink ${league ? 'bg-ball' : 'bg-cream'}`}>{t(`events.types.${e.type}`)}</span>
      </div>
      <h3 className="mt-3 text-[16px] font-medium leading-snug">{title}</h3>
      <p className="text-[13px] text-[var(--cream-64)]">{date} · {time}{e.spots_left != null && ` · ${e.spots_left ? t('events.spots', { n: e.spots_left }) : t('events.full')}`}</p>
      <p className="mt-2 flex items-center gap-2 text-[13px] text-cream/80"><span className="rounded-[3px] bg-cream/75 px-1.5 py-px font-mono text-[9px] uppercase tracking-[.08em] text-ink">{t(`events.tags.${e.type}`)}</span>{tag}</p>
    </>
  );
  return league
    ? <Link to="/torneos" className="group block">{body}</Link>
    : <a href={contactLink(t('events.infoMsg', { title: e.title }))} target="_blank" rel="noreferrer" className="group block">{body}</a>;
}

function Upcoming({ events, lang }: { events: ClubEvent[]; lang: Lang }) {
  const announced = events.length > 0 || api.isMock();
  const { t } = useTranslation();
  const [span, setSpan] = useState<'week' | 'month'>('week');
  const now = Date.now(), until = now + (span === 'week' ? 7 : 31) * DAY;
  // league first, then by date
  const shown = events.filter((e) => Date.parse(e.ends_at ?? e.starts_at) > now && Date.parse(e.starts_at) < until)
    .sort((a, b) => Number(b.type === 'liga') - Number(a.type === 'liga') || a.starts_at.localeCompare(b.starts_at));
  const tab = (on: boolean) => `h-9 rounded-[8px] px-3.5 text-[13px] font-medium ${on ? 'bg-cream text-ink' : 'border border-[var(--cream-40)] hover:border-cream'}`;
  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 className={h2}>{t('events.upcoming')}</h2>
        {announced && <div className="flex gap-2"><button aria-pressed={span === 'week'} onClick={() => setSpan('week')} className={tab(span === 'week')}>{t('events.thisWeek')}</button><button aria-pressed={span === 'month'} onClick={() => setSpan('month')} className={tab(span === 'month')}>{t('events.thisMonth')}</button></div>}
      </div>
      <ul className="mt-5 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">{shown.map((e) => <li key={e.id}><EventCard e={e} lang={lang} /></li>)}</ul>
      {!announced && <p className="text-[var(--cream-64)]">{t('events.soon')} <a href={CLUB.instagram} target="_blank" rel="noreferrer" className="text-cream underline underline-offset-4">@padelpalmas</a></p>}
      {events.length > 0 && !shown.length && <p className="mt-4 text-[var(--cream-64)]">{t('events.none')}</p>}
      {api.isMock() && <p className="t-tag mt-6">{t('events.sample')}</p>}
    </section>
  );
}

function League({ table, cup }: { table: Standing[]; cup: Tournament | null }) {
  const { t } = useTranslation();
  return (
    <div className={`${card} p-6`}>
      <div className="flex items-end justify-between"><h2 className="t-data text-[31px] font-semibold leading-none !tracking-[.01em]">{t('events.leagueTitle')}</h2>{cup && <span className="font-mono text-[11px] uppercase text-[var(--cream-64)]">{t('events.matchesCount', { a: cup.matches_played ?? 0, b: cup.matches_total ?? 0 })}</span>}</div>
      <table className="mt-5 w-full text-left text-[15px]">
        <thead className="font-mono text-[10px] uppercase tracking-[.14em] text-[var(--cream-64)]"><tr><th className="w-10 pb-2 font-normal">{t('league.pos')}</th><th className="pb-2 font-normal">{t('league.team')}</th><th className="pb-2 text-right font-normal">{t('league.pts')}</th></tr></thead>
        <tbody>{table.slice(0, 5).map((r) => <tr key={r.competitor} className="h-10 border-t border-[var(--cream-16)]"><td className={r.position <= 2 ? 'font-semibold' : ''}>{r.position}</td><td>{r.competitorName}</td><td className={`text-right ${r.position <= 2 ? 'font-semibold' : ''}`}>{r.rankingPoints}</td></tr>)}</tbody>
      </table>
      <Link to="/torneos" className="mt-5 inline-block text-[13px] font-medium hover:underline">{t('events.fullLeague')} →</Link>
    </div>
  );
}

function Directions() {
  const { t } = useTranslation();
  const hours = useTodayHours();
  return (
    <div className={`${card} p-6`}>
      <h2 className="t-data text-[31px] font-semibold leading-none !tracking-[.01em]">{t('events.howTo')}</h2>
      <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" aria-label={t('events.openMaps')} className="mt-4 block overflow-hidden">
        <svg viewBox="0 0 548 160" className="block h-[160px] w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <rect width="548" height="160" fill="#113527" />
          <g stroke="#2b4d3f" strokeWidth="5" fill="none"><path d="M0 33 548 13M0 163l548-24" /><path d="m134-2 50 164M346-2l-26 164" strokeWidth="7" /></g>
          <path d="M0 117 548 66" stroke="#4d6557" strokeWidth="10" />
          <rect x="222" y="65" width="84" height="46" rx="3" fill="#5e4530" /><circle cx="264" cy="73" r="15" fill="#f76114" /><circle cx="264" cy="73" r="5" fill="#071410" />
        </svg>
      </a>
      <address className="mt-4 text-[14px] not-italic leading-[22px] text-[var(--cream-64)]"><b className="block font-medium text-cream">Gral. Agustín Sanginés 206</b>Carlos Pacheco, 22890 Ensenada, B.C.{hours && <span className="block">{t('events.hours', { hours })}</span>}</address>
      <div className="mt-4 flex flex-wrap gap-2"><a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={btnCream}>{t('events.openMaps')}</a><a href={CLUB.wazeUrl} target="_blank" rel="noreferrer" className={btnLine}>{t('events.waze')}</a>{CLUB.whatsapp && <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className={btnLine}>{t('events.call')}</a>}</div>
    </div>
  );
}

function MoreClub({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const tiles = [{ to: '/restaurante', img: '/photo/entrance-dusk.webp', title: 'La Bolea', sub: t('events.boleaDesc') }, { to: '/shop', img: '/video/loop-shop.webp', title: 'Shop', sub: t('events.shopDesc') }];
  return (
    <section>
      <h2 className={h2}>{t('events.more')}</h2>
      <div className="mt-5 grid gap-5 md:grid-cols-3">
        {tiles.map((x) => (
          <Link key={x.to} to={x.to} className="group relative h-[248px] overflow-hidden rounded-[16px]">
            <img src={x.img} alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
            <div className="absolute inset-0 bg-gradient-to-t from-ink/90 via-transparent" />
            <div className="absolute bottom-0 p-5"><p className="t-data text-[27px] font-semibold leading-tight">{x.title}</p><p className="text-[13px] text-cream/80">{x.sub}</p></div>
          </Link>
        ))}
        <a href={contactLink(MEMBERSHIP.name[lang])} target="_blank" rel="noreferrer" className="flex min-h-[248px] flex-col rounded-[16px] border border-[#2b5a47] bg-panel p-5 hover:border-cream">
          <p className="font-mono text-[10px] uppercase tracking-[.16em] text-[var(--cream-64)]">{t('events.membership')}</p>
          <p className="t-data mt-1 text-[28px] font-semibold leading-tight">{MEMBERSHIP.name[lang].replace(/^Membresía | Membership$/, '')}</p>
          <p><span className="font-data text-[42px] font-semibold leading-none">{MEMBERSHIP.price}</span> <span className="text-[13px] text-[var(--cream-64)]">{MEMBERSHIP.period[lang]}</span></p>
          <p className="mt-2 text-[13px] text-[var(--cream-64)]">{MEMBERSHIP.perks.map((p) => p[lang]).join(' · ')}</p>
          <p className="text-[13px] text-[var(--cream-64)]">{MEMBERSHIP.hours.map((h) => `${h[lang]} ${h.t}`).join(' · ')}</p>
          <span className="mt-auto inline-flex items-center gap-2 pt-3 text-[13px] font-medium">{t('events.membershipCta')}<Arrow /></span>
        </a>
      </div>
    </section>
  );
}

/** With no announced events the page opens on the league, which is always real. */
function LeagueHero({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  return (
    <section className="relative mx-auto h-[440px] w-[88vw] overflow-hidden rounded-[18px] md:h-[clamp(400px,32vw,600px)] md:w-[84.5vw]">
      <img src="/photo/women-night.webp" alt="" className="absolute inset-0 size-full object-cover object-[50%_30%]" />
      <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(7_20_16/.88),rgb(7_20_16/.45)_52%,transparent_80%)]" />
      <div className="absolute inset-x-5 bottom-8 md:inset-x-[4vw] md:bottom-[12%]">
        <div className="max-w-[620px] border-l-[6px] border-ball pl-4">
          <h2 className="t-data text-[clamp(42px,4.7vw,78px)] font-bold leading-[.96] !tracking-[0]">Palmas Padel League 2026</h2>
          <p className="mt-3 w-fit bg-ink/70 px-3 py-1.5 text-[15px]">{t('league.asOf', { date: longDate(api.TABLE_DATE, lang) })}</p>
        </div>
        <div className="mt-5 md:pl-6"><Link to="/torneos" className={btnCream}>{t('events.seeTableShort')}</Link></div>
      </div>
    </section>
  );
}

/** Eventos: what's on, a quick booking, and the rest of the club on one page. */
export default function Eventos() {
  useMeta('events');
  const { i18n } = useTranslation();
  const lang = (i18n.language === 'en' ? 'en' : 'es') as Lang;
  const setStop = useStore((s) => s.setStop);
  useBackdrop('solid');
  useEffect(() => setStop('map'), [setStop]);
  const [events, setEvents] = useState<ClubEvent[] | null>(null);
  const [table, setTable] = useState<Standing[]>([]);
  const [cup, setCup] = useState<Tournament | null>(null);
  useEffect(() => {
    void api.events().then(setEvents);
    void api.tournament('palmasleague').then((x) => { setCup(x); return api.standings(x.id); }).then(setTable).catch((e) => console.error('liga', e));
  }, []);
  return (
    <>
      <div className="relative pt-[120px] md:pt-[140px]">{events && !events.length ? <LeagueHero lang={lang} /> : <Carousel items={(events ?? []).filter((e) => e.featured)} lang={lang} />}</div>
      <div className="page-x relative mt-5 grid grid-cols-[minmax(0,1fr)] gap-14">
        {ON_PLAYTOMIC ? <BookOnPlaytomic /> : <><BookingBar lang={lang} /><Available lang={lang} /></>}
        {events && <Upcoming events={events} lang={lang} />}
        <section className="grid gap-5 lg:grid-cols-2"><League table={table} cup={cup} /><Directions /></section>
        <MoreClub lang={lang} />
      </div>
      <Footer />
      <BottomBar />
    </>
  );
}
