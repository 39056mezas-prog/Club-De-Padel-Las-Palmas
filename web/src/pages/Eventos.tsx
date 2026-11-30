import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import type { ClubEvent, EventType } from '../content/events';
import type { Standing } from '../lib/types';
import { CLUB, MEMBERSHIP } from '../content/club';
import { COURTS, SURFACE_LABEL } from '../content/courts';
import { dayISO, freeCourtsAt } from '../lib/slots';
import { contactLink } from '../lib/contact';
import { icsFor } from '../lib/format';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Badge, LiveDot } from '../ui/Badge';
import { Arrow, ButtonLink } from '../ui/Button';
import { PromoTile, useGapFill } from '../ui/PromoTile';
import { useColumns } from '../ui/useColumns';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';

type Lang = 'es' | 'en';
const TYPES: EventType[] = ['liga', 'americano', 'torneo', 'clinica', 'social'];
const startOfWeek = (d = new Date()) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };

function InfoBar() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-[var(--cream-64)]">
      <span className="inline-flex items-center gap-2 text-cream"><LiveDot />{t('info.open', { hours: '6:00 – 23:00' })}</span>
      <span className="max-md:hidden">{CLUB.address}</span>
      <span className="ml-auto flex gap-4">
        <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className="hover:text-cream">{t('info.whatsapp')}</a>
        <a href={CLUB.instagram} target="_blank" rel="noreferrer" className="hover:text-cream">{t('info.instagram')}</a>
      </span>
    </div>
  );
}

function Featured({ items, lang }: { items: ClubEvent[]; lang: Lang }) {
  const { t } = useTranslation();
  const [i, setI] = useState(0);
  const n = items.length;
  useEffect(() => { if (n < 2) return; const id = setInterval(() => setI((x) => (x + 1) % n), 8000); return () => clearInterval(id); }, [n]);
  if (!n) return null;
  const loc = lang === 'en' ? 'en-US' : 'es-MX';
  return (
    <section aria-roledescription="carrusel" aria-label={t('events.featured')} className="relative overflow-x-clip">
      <div className="overflow-hidden">
        <div className="flex gap-4 transition-transform duration-[700ms] ease-[var(--ease-out)]" style={{ paddingInline: 'calc((100vw - min(86vw, 1100px)) / 2)', transform: `translateX(calc(${-i} * (min(86vw, 1100px) + 16px)))` }}>
          {items.map((e, k) => {
            const d = new Date(e.starts_at);
            return (
              <article key={e.id} aria-hidden={k !== i} className={`relative aspect-[4/5] w-[min(86vw,1100px)] shrink-0 overflow-hidden rounded-[22px] border border-[var(--cream-16)] transition-opacity duration-[700ms] sm:aspect-[16/10] md:aspect-[21/8] ${k === i ? 'opacity-100' : 'opacity-40'}`}>
                <img src={e.poster} alt="" className="absolute inset-0 size-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/70 to-transparent" />
                <div className="relative flex h-full max-w-[640px] flex-col justify-end gap-3 p-6 md:p-10">
                  <p className="t-label">{t('events.featured')}</p>
                  <h2 className="t-h1 border-l-4 border-ball pl-4 !text-[clamp(36px,5vw,64px)]">{e.title}</h2>
                  <div className="flex flex-wrap items-center gap-3">
                    <Badge t="status">{t(`events.status.${e.status}`)}</Badge>
                    <span className="t-data text-[17px]">{e.subtitle} | {d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })} | {d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}</span>
                  </div>
                  {k === i && (
                    <div className="mt-2 flex flex-wrap gap-3">
                      {e.type === 'liga'
                        ? <ButtonLink to="/torneos" variant="secondary" size="sm">{t('events.seeTable')}</ButtonLink>
                        : <a href={contactLink(t('events.signupMsg', { title: e.title, when: d.toLocaleString(loc) }))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-full bg-cream px-4 text-[14px] font-medium text-ink">{t(`events.actions.${e.action}`)}</a>}
                      <a href={`data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor({ title: e.title, startISO: e.starts_at, endISO: e.ends_at ?? new Date(d.getTime() + 2 * 3600e3).toISOString(), location: CLUB.address, description: e.subtitle }))}`} download={`${e.id}.ics`} className="inline-flex h-9 items-center rounded-full border border-[var(--cream-40)] px-4 text-[14px] hover:border-cream">{t('events.addCal')}</a>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-4">
        <button aria-label={t('events.prev')} onClick={() => setI((i - 1 + n) % n)} className="grid size-9 place-items-center rounded-full border border-[var(--cream-16)] hover:bg-white/8">‹</button>
        <div className="flex gap-1.5" role="tablist">
          {items.map((e, k) => <button key={e.id} role="tab" aria-selected={k === i} aria-label={e.title} onClick={() => setI(k)} className={`h-[3px] rounded-full transition-all ${k === i ? 'w-6 bg-ball' : 'w-2 bg-white/30'}`} />)}
        </div>
        <button aria-label={t('events.next')} onClick={() => setI((i + 1) % n)} className="grid size-9 place-items-center rounded-full border border-[var(--cream-16)] hover:bg-white/8">›</button>
      </div>
    </section>
  );
}

function QuickBook({ lang }: { lang: Lang }) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const setAssigned = useStore((s) => s.setAssigned);
  const [a, setA] = useState<api.Assigned | null>(null);
  const [alts, setAlts] = useState<api.Assigned[]>([]);
  useEffect(() => {
    void (async () => {
      const first = await api.nextFreeSlot();
      setA(first);
      if (!first) return;
      const { slots, taken } = await api.daySlots(first.slot.day);
      const later = slots.filter((s) => s.startISO > first.slot.startISO).map((s) => ({ slot: s, free: freeCourtsAt(COURTS, s, taken) })).filter((x) => x.free.length).slice(0, 2).map((x) => ({ slot: x.slot, court: x.free[0], free: x.free }));
      const tm = new Date(`${first.slot.day}T00:00:00`); tm.setDate(tm.getDate() + 1);
      const tmr = await api.daySlots(dayISO(tm));
      const evening = tmr.slots.filter((s) => s.start >= '19:00').map((s) => ({ slot: s, free: freeCourtsAt(COURTS, s, tmr.taken) })).find((x) => x.free.length);
      setAlts([...later, ...(evening ? [{ slot: evening.slot, court: evening.free[0], free: evening.free }] : [])]);
    })();
  }, []);
  const go = (x: api.Assigned) => { setAssigned(x); nav('/reservar'); };
  const today = a && a.slot.day === dayISO(new Date());
  return (
    <section className="glass rounded-[22px] p-5 md:flex md:items-center md:gap-8 md:p-6">
      <div className="min-w-0 flex-1">
        <p className="t-label flex items-center gap-2"><LiveDot />{t('events.quickKicker')}</p>
        {a ? (
          <>
            <p className="t-data mt-2 text-[34px] font-bold leading-none md:text-[40px]">{today ? t('court.today') : a.slot.day} {a.slot.start} · {a.court.name[lang]}</p>
            <p className="mt-1 text-[14px] text-[var(--cream-64)]">{SURFACE_LABEL[a.court.surface][lang]} · {a.court.singles ? '1 v 1' : lang === 'en' ? 'doubles' : 'dobles'} · 90 min</p>
          </>
        ) : <p className="t-data mt-2 h-10 w-64 animate-pulse rounded bg-white/5" />}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 md:mt-0">
        <span className="t-label mr-1">{t('events.otherTime')}</span>
        {alts.map((x) => (
          <button key={x.slot.startISO} onClick={() => go(x)} className="t-data h-10 rounded-[10px] border border-[var(--cream-16)] px-3 text-[16px] hover:border-cream">
            {x.slot.day === a?.slot.day ? x.slot.start : `${t('events.tomorrow')} ${x.slot.start}`}
          </button>
        ))}
      </div>
      <button disabled={!a} onClick={() => a && go(a)} className="mt-4 w-full rounded-[14px] bg-ball px-8 py-3 text-ink transition hover:brightness-110 disabled:opacity-50 md:mt-0 md:w-auto">
        <span className="t-data block text-[24px] font-bold leading-none">{t('events.quickCta')}</span>
        <span className="block text-[12px]">{t('events.quickSub')}</span>
      </button>
    </section>
  );
}

function EventCard({ e, lang }: { e: ClubEvent; lang: Lang }) {
  const { t } = useTranslation();
  const d = new Date(e.starts_at);
  const loc = lang === 'en' ? 'en-US' : 'es-MX';
  const href = e.type === 'liga' ? undefined : contactLink(t('events.infoMsg', { title: e.title }));
  const body = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden rounded-[14px] border border-[var(--cream-16)]">
        <img src={e.poster} alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.05]" />
        <Badge t={e.type === 'liga' ? 'status' : 'type'} className="absolute left-3 top-3">{t(`events.types.${e.type}`)}</Badge>
        {e.spots_left != null && <span className="t-data absolute right-3 top-3 rounded-[6px] bg-ink/80 px-2 text-[13px]">{e.spots_left ? t('events.spotsLeft', { n: e.spots_left }) : t('events.full')}</span>}
      </div>
      <h3 className="mt-3 text-[16px] font-semibold leading-snug">{e.title}</h3>
      <p className="t-data text-[15px] text-[var(--cream-64)]">{d.toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })} · {d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}</p>
      <p className="mt-1 text-[13px] text-[var(--cream-64)]">{e.subtitle}</p>
    </>
  );
  return e.type === 'liga'
    ? <Link to="/torneos" className="group block">{body}</Link>
    : <a href={href} target="_blank" rel="noreferrer" className="group block">{body}</a>;
}

export default function Eventos() {
  useMeta('events');
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === 'en' ? 'en' : 'es') as Lang;
  const loc = lang === 'en' ? 'en-US' : 'es-MX';
  const setStop = useStore((s) => s.setStop);
  useBackdrop('/photo/night-match.webp', { dim: 0.82, blur: true });
  useEffect(() => setStop('overview'), [setStop]);

  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [table, setTable] = useState<Standing[]>([]);
  const [type, setType] = useState<EventType | 'all'>('all');
  const [week, setWeek] = useState<0 | 1>(0);
  const [level, setLevel] = useState<ClubEvent['level']>('todos');
  const [day, setDay] = useState(() => dayISO(new Date()));
  const [dayTouched, setDayTouched] = useState(false);
  useEffect(() => {
    void api.events().then(setEvents);
    void api.tournament('palmasleague').then((x) => api.standings(x.id)).then(setTable);
  }, []);

  const wk0 = startOfWeek(); wk0.setDate(wk0.getDate() + week * 7);
  const wk1 = new Date(wk0); wk1.setDate(wk1.getDate() + 7);
  const filtered = useMemo(() => events.filter((e) => (type === 'all' || e.type === type) && (level === 'todos' || e.level === level || e.level === 'todos')), [events, type, level]);
  const inWeek = filtered.filter((e) => { const d = new Date(e.starts_at); return d >= wk0 && d < wk1; });
  const cols = useColumns();
  const gap = useGapFill(inWeek.length, cols);
  const days = Array.from({ length: 7 }, (_, k) => { const d = new Date(wk0); d.setDate(d.getDate() + k); return d; });
  const agenda = filtered.filter((e) => dayISO(new Date(e.starts_at)) === day);
  // open the calendar on the first day from today that has something on
  useEffect(() => {
    if (dayTouched || !events.length) return;
    const today = dayISO(new Date());
    const first = events.map((e) => dayISO(new Date(e.starts_at))).filter((d) => d >= today).sort()[0];
    if (first) setDay(first);
  }, [events, dayTouched]);
  const featured = events.filter((e) => e.featured);

  const chip = (on: boolean) => `h-9 shrink-0 rounded-full px-4 text-[14px] transition-colors ${on ? 'bg-cream text-ink' : 'border border-[var(--cream-16)] text-cream hover:border-cream'}`;

  return (
    <>
      <div className="relative px-[var(--gutter)] pt-24 md:pt-28">
        <InfoBar />
      </div>
      <div className="relative mt-5">
        <Featured items={featured} lang={lang} />
      </div>

      <div className="relative mx-auto mt-8 grid max-w-[1280px] grid-cols-[minmax(0,1fr)] gap-10 px-[var(--gutter)] md:box-content">
        <QuickBook lang={lang} />

        {/* filters */}
        <section className="glass flex flex-wrap items-center gap-3 rounded-[18px] p-3 md:p-4" aria-label={t('events.filter')}>
          <span className="t-data px-2 text-[16px] font-semibold">{t('events.filter')}</span>
          <div className="no-scrollbar flex gap-2 overflow-x-auto max-md:-mr-3 max-md:w-full">
            <button className={chip(type === 'all')} aria-pressed={type === 'all'} onClick={() => setType('all')}>{t('events.all')}</button>
            {TYPES.map((k) => <button key={k} className={chip(type === k)} aria-pressed={type === k} onClick={() => setType(k)}>{t(`events.typesPlural.${k}`)}</button>)}
          </div>
          <div className="ml-auto flex gap-2">
            <label className="flex flex-col rounded-[10px] border border-[var(--cream-16)] px-3 py-1 text-[11px] text-[var(--cream-64)]">{t('events.when')}
              <select value={week} onChange={(e) => setWeek(Number(e.target.value) as 0 | 1)} className="bg-transparent text-[14px] text-cream outline-none">
                <option value={0} className="bg-panel">{t('events.thisWeek')}</option><option value={1} className="bg-panel">{t('events.nextWeek')}</option>
              </select>
            </label>
            <label className="flex flex-col rounded-[10px] border border-[var(--cream-16)] px-3 py-1 text-[11px] text-[var(--cream-64)]">{t('events.level')}
              <select value={level} onChange={(e) => setLevel(e.target.value as ClubEvent['level'])} className="bg-transparent text-[14px] text-cream outline-none">
                {(['todos', 'principiante', 'intermedio', 'avanzado'] as const).map((l) => <option key={l} value={l} className="bg-panel">{t(`events.levels.${l}`)}</option>)}
              </select>
            </label>
          </div>
        </section>

        {/* this week */}
        <section>
          <div className="flex items-end justify-between">
            <h2 className="t-h2">{week ? t('events.nextWeekTitle') : t('events.weekTitle')}</h2>
            <a href="#calendario" className="text-[14px] text-[var(--cream-64)] hover:text-cream">{t('events.fullCal')} →</a>
          </div>
          {api.isMock() && <p className="t-label mt-2 text-[10px]">{t('sampleData')}</p>}
          <ul className="mt-5 grid grid-cols-2 gap-4 md:grid-cols-3 md:gap-5 lg:grid-cols-4">
            {inWeek.map((e) => <li key={e.id}><EventCard e={e} lang={lang} /></li>)}
            {gap.span > 0 && inWeek.length > 0 && <PromoTile span={gap.span} square={gap.square} exclude="event" />}
          </ul>
          {!inWeek.length && <p className="mt-6 text-[var(--cream-64)]">{t('events.none')}</p>}
        </section>

        {/* calendar */}
        <section id="calendario" className="scroll-mt-28">
          <div className="flex items-end justify-between">
            <h2 className="t-h2">{t('events.calendar')}</h2>
            <div className="flex items-center gap-2">
              <button aria-label={t('events.prev')} onClick={() => setWeek(0)} disabled={week === 0} className="grid size-9 place-items-center rounded-full border border-[var(--cream-16)] disabled:opacity-30">‹</button>
              <span className="t-data text-[15px]">{days[0].getDate()} – {days[6].toLocaleDateString(loc, { day: 'numeric', month: 'short' })}</span>
              <button aria-label={t('events.next')} onClick={() => setWeek(1)} disabled={week === 1} className="grid size-9 place-items-center rounded-full border border-[var(--cream-16)] disabled:opacity-30">›</button>
            </div>
          </div>
          <div className="no-scrollbar mt-5 grid grid-flow-col auto-cols-[minmax(64px,1fr)] gap-2 overflow-x-auto">
            {days.map((d) => {
              const iso = dayISO(d), on = iso === day, isToday = iso === dayISO(new Date());
              const has = filtered.some((e) => dayISO(new Date(e.starts_at)) === iso);
              return (
                <button key={iso} onClick={() => { setDay(iso); setDayTouched(true); }} aria-pressed={on}
                  className={`rounded-[14px] px-2 py-3 text-center transition-colors ${on ? 'bg-cream text-ink' : 'glass hover:border-cream'}`}>
                  <span className="t-label block !text-current text-[10px] opacity-70">{isToday ? t('events.today') : d.toLocaleDateString(loc, { weekday: 'short' })}</span>
                  <span className="t-data block text-[26px] font-semibold leading-tight">{d.getDate()}</span>
                  <span className={`mx-auto mt-1 block size-1.5 rounded-full ${has ? 'bg-ball' : 'bg-transparent'}`} />
                </button>
              );
            })}
          </div>
          <ul className="glass mt-4 divide-y divide-[var(--cream-16)] rounded-[18px]">
            {!agenda.length && <li className="p-6 text-[var(--cream-64)]">{type === 'all' && level === 'todos' ? t('events.noneDay') : t('events.none')}</li>}
            {agenda.map((e) => {
              const d = new Date(e.starts_at);
              const note = e.spots_left != null ? (e.spots_left ? t('events.spotsLeft', { n: e.spots_left }) : t('events.full')) : e.type === 'liga' ? t('events.free') : t('events.open');
              return (
                <li key={e.id} className="grid grid-cols-[64px_1fr_auto] items-center gap-3 p-4 md:grid-cols-[90px_110px_1fr_180px_auto] md:gap-5">
                  <span className="t-data text-[20px] font-semibold">{d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })}</span>
                  <span className="max-md:hidden"><Badge t={e.type === 'liga' ? 'status' : 'type'}>{t(`events.types.${e.type}`)}</Badge></span>
                  <span className="min-w-0"><span className="block truncate font-medium">{e.title}</span><span className="block truncate text-[13px] text-[var(--cream-64)]">{e.subtitle}{e.price ? ` · ${e.price}` : ''}</span></span>
                  <span className="text-[13px] text-[var(--cream-64)] max-md:hidden">{note}</span>
                  {e.type === 'liga'
                    ? <ButtonLink to="/torneos" variant="tertiary" size="sm">{t(`events.actions.${e.action}`)}</ButtonLink>
                    : e.action === 'inscribirme'
                      ? <a href={contactLink(t('events.signupMsg', { title: e.title, when: d.toLocaleString(loc) }))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-full bg-ball px-4 text-[14px] font-medium text-ink">{t('events.actions.inscribirme')}</a>
                      : <a href={contactLink(t('events.infoMsg', { title: e.title }))} target="_blank" rel="noreferrer" className="inline-flex h-9 items-center rounded-full border border-[var(--cream-40)] px-4 text-[14px]">{t('events.actions.detalles')}</a>}
                </li>
              );
            })}
          </ul>
        </section>

        {/* league + directions */}
        <section className="grid gap-6 lg:grid-cols-2">
          <div className="glass rounded-[18px] p-5">
            <div className="flex items-center justify-between"><h2 className="t-data text-[24px] font-bold">{t('events.leagueTitle')}</h2><Link to="/torneos" className="text-[14px] text-[var(--cream-64)] hover:text-cream">{t('events.fullTable')} →</Link></div>
            <ol className="mt-3">
              {table.slice(0, 5).map((r) => (
                <li key={r.competitor} className="flex items-center gap-3 border-t border-[var(--cream-16)] py-2.5 first:border-0">
                  <span className="t-data w-5 text-[17px] text-[var(--cream-64)]">{r.position}</span>
                  <span className="flex-1">{r.competitorName}</span>
                  <span className="t-data text-[20px] font-semibold">{r.rankingPoints}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="glass overflow-hidden rounded-[18px]">
            <div className="p-5 pb-3"><h2 className="t-data text-[24px] font-bold">{t('events.howTo')}</h2><p className="mt-1 text-[14px] text-[var(--cream-64)]">{CLUB.address}</p></div>
            <iframe title={t('events.howTo')} loading="lazy" referrerPolicy="no-referrer-when-downgrade" className="h-[200px] w-full border-0 opacity-90 [filter:invert(.9)_hue-rotate(180deg)_saturate(.6)]"
              src={`https://maps.google.com/maps?q=${encodeURIComponent('Club de Padel Las Palmas, Ensenada')}&z=16&output=embed`} />
            <div className="grid grid-cols-3 gap-2 p-4">
              <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-full bg-cream text-[14px] font-medium text-ink">{t('events.go')}</a>
              <a href={CLUB.wazeUrl} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--cream-40)] text-[14px]">{t('events.waze')}</a>
              <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className="inline-flex h-10 items-center justify-center rounded-full border border-[var(--cream-40)] text-[14px]">{t('events.call')}</a>
            </div>
          </div>
        </section>

        {/* more at the club */}
        <section>
          <h2 className="t-data text-[28px] font-bold">{t('events.more')}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            <Link to="/restaurante" className="group relative aspect-[16/10] overflow-hidden rounded-[18px] border border-[var(--cream-16)]">
              <img src="/photo/entrance-dusk.webp" alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/90 to-transparent" />
              <div className="absolute bottom-0 p-5"><p className="t-data text-[24px] font-bold">La Bolea</p><p className="text-[13px] text-[var(--cream-64)]">{t('events.boleaDesc')}</p></div>
            </Link>
            <Link to="/shop" className="group relative aspect-[16/10] overflow-hidden rounded-[18px] border border-[var(--cream-16)]">
              <img src="/video/loop-shop.webp" alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
              <div className="absolute inset-0 bg-gradient-to-t from-ink/90 to-transparent" />
              <div className="absolute bottom-0 p-5"><p className="t-data text-[24px] font-bold">Shop</p><p className="text-[13px] text-[var(--cream-64)]">{t('events.shopDesc')}</p></div>
            </Link>
            <a href={contactLink(MEMBERSHIP.name[lang])} target="_blank" rel="noreferrer" className="flex flex-col rounded-[18px] border border-[var(--cream-16)] bg-panel p-5 hover:border-cream">
              <p className="t-label">{t('events.membership')}</p>
              <p className="t-data mt-2 text-[24px] font-bold">{MEMBERSHIP.name[lang]}</p>
              <p className="mt-1"><span className="t-data text-[40px] font-bold">{MEMBERSHIP.price}</span> <span className="text-[14px] text-[var(--cream-64)]">{MEMBERSHIP.period[lang]}</span></p>
              <p className="text-[13px] text-[var(--cream-64)]">{MEMBERSHIP.perks.map((p) => p[lang]).join(' · ')}</p>
              <p className="text-[13px] text-[var(--cream-64)]">{MEMBERSHIP.hours.map((h) => `${h[lang]} ${h.t}`).join(' · ')}</p>
              <span className="mt-auto inline-flex items-center gap-2 pt-4 text-[14px]">{t('events.membershipCta')}<Arrow /></span>
            </a>
          </div>
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <a href={contactLink(t('events.teamTile'))} target="_blank" rel="noreferrer" className="group relative min-h-[150px] overflow-hidden rounded-[18px] border border-[var(--cream-16)]">
              <img src="/photo/women-night.webp" alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-50" />
              <div className="relative p-5"><p className="font-serif text-[30px] leading-tight">{t('events.teamTile')}</p><p className="mt-1 text-[13px] text-[var(--cream-64)]">{t('events.teamTileSub')}</p></div>
            </a>
            <a href={contactLink(t('events.privateTile'))} target="_blank" rel="noreferrer" className="group relative min-h-[150px] overflow-hidden rounded-[18px] border border-[var(--cream-16)]">
              <img src="/photo/social-buckets.webp" alt="" loading="lazy" className="absolute inset-0 size-full object-cover opacity-50" />
              <div className="relative p-5"><p className="font-serif text-[30px] leading-tight">{t('events.privateTile')}</p><p className="mt-1 text-[13px] text-[var(--cream-64)]">{t('events.privateTileSub')}</p></div>
            </a>
          </div>
        </section>

      </div>
      <Footer />
      <BottomBar />
    </>
  );
}
