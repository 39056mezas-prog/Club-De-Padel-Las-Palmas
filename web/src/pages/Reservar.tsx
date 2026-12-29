import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import { dayISO, freeCourtsAt, isTaken, type Slot } from '../lib/slots';
import { SlotTakenError, type TakenRange } from '../lib/types';
import { COURTS, courtByN, courtKind, type Court } from '../content/courts';
import { CLUB } from '../content/club';
import { useStore } from '../app/store';
import { useBackdrop, useTransition, walkClip } from '../app/backdrop';
import { COURT_PHOTO } from '../three/shots';
import { prefersReducedMotion } from '../ui/motion';
import { Arrow } from '../ui/Button';
import { validPhone } from '../lib/format';

type Lang = 'es' | 'en';
type View = 'map' | 'arrived';
const LEAD_MS = 20 * 60000;

const shortDay = (day: string, lang: Lang) => new Date(`${day}T00:00:00`).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { weekday: 'short' }).replace('.', '').slice(0, 3);

/** 02 · Reservar: the nine courts in 3D. Pick one and the panel beside it is the whole booking.
    "Ver el recorrido" plays the walk to the court and ends on the "Llegaste" card. */
export default function Reservar() {
  useMeta('book');
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === 'en' ? 'en' : 'es') as Lang;
  const nav = useNavigate();
  const loc = useLocation();
  const { assigned, setAssigned, contact, setContact, setConfirmed, setStop, tier, pick, setCourtView, setMapFrame } = useStore();
  const playClip = useTransition((s) => s.play);

  // a court or an hour chosen on another page (Eventos, search) arrives already picked
  const [n, setN] = useState<number | null>(() => assigned?.court.n ?? (loc.state as { court?: number } | null)?.court ?? null);
  const [day, setDay] = useState(() => assigned?.slot.day ?? dayISO(new Date()));
  const [start, setStart] = useState<string | null>(() => assigned?.slot.start ?? null);
  const [data, setData] = useState<{ day: string; slots: Slot[]; taken: TakenRange[] } | null>(null);
  const [who, setWho] = useState(contact);
  const [err, setErr] = useState<{ name?: boolean; phone?: boolean }>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState<View>('map');
  const [toured, setToured] = useState(false);
  const panel = useRef<HTMLElement>(null);

  const court = n ? courtByN(n) : undefined;
  const days = useMemo(() => Array.from({ length: CLUB.daysAhead }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return dayISO(d); }), []);

  const load = useCallback(async (d: string) => {
    const x = await api.daySlots(d);
    setData({ day: d, ...x });
  }, []);
  useEffect(() => { void load(day); }, [day, load]);
  useEffect(() => { setAssigned(null); }, [setAssigned]);

  const ready = data?.day === day ? data : null;
  const isFree = useCallback((c: Court, s: Slot) => !!ready && !isTaken(c.id, s, ready.taken) && Date.parse(s.startISO) > Date.now() + LEAD_MS, [ready]);
  const slot = ready?.slots.find((s) => s.start === start) ?? null;
  // the chosen hour only counts while this court is free then
  // with no court yet, an hour is open while any court is free
  const open = (s: Slot) => (court ? isFree(court, s) : COURTS.some((c) => isFree(c, s)));
  const slotOk = !!slot && !!court && isFree(court, slot);
  // the last step opens under the hours: bring it into view where the panel scrolls
  const contactRow = useRef<HTMLDivElement>(null);
  useEffect(() => { if (slotOk) contactRow.current?.scrollIntoView({ block: 'nearest', behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }, [slotOk]);

  /* ── the 3D club follows the booking ── */
  useEffect(() => { setStop(court ? `court-${court.n}` : 'map'); }, [court, setStop]);
  const free = useMemo(() => (slot && ready ? freeCourtsAt(COURTS, slot, ready.taken).map((c) => c.n) : null), [slot, ready]);
  useEffect(() => { setCourtView({ selectedCourt: n, freeCourts: free, showLabels: true }); }, [n, free, setCourtView]);
  useEffect(() => () => setCourtView({ selectedCourt: null, freeCourts: null, showLabels: false }), [setCourtView]);
  const seen = useRef(pick?.at ?? 0);
  useEffect(() => {
    if (!pick || pick.at === seen.current) return;
    seen.current = pick.at;
    setN(pick.n); setMsg(null);
  }, [pick]);

  const poster = tier === 'poster';
  useBackdrop(view === 'arrived' && court ? COURT_PHOTO[court.n] : '/photo/court-dusk.webp', { dim: view === 'arrived' ? 0.35 : 0.78 });
  useEffect(() => { setMapFrame(!poster && view !== 'arrived'); }, [poster, view, setMapFrame]);
  useEffect(() => () => setMapFrame(false), [setMapFrame]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) { if (view === 'arrived') setView('map'); else setN(null); } };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [view]);

  const tour = async () => {
    if (!prefersReducedMotion() && !poster) await playClip(walkClip());
    setToured(true); setView('arrived');
  };

  const confirm = async () => {
    if (!court || !slot || !slotOk) return;
    const e = { name: !who.name.trim(), phone: !validPhone(who.phone) };
    setErr(e); setMsg(null);
    if (e.name || e.phone) {
      setView('map');
      setTimeout(() => panel.current?.querySelector<HTMLInputElement>('[aria-invalid]')?.focus(), 50);
      return;
    }
    const c = { name: who.name.trim(), phone: who.phone.trim() };
    setContact(c); setBusy(true);
    try {
      const booking = await api.hold({ courtId: court.id, startISO: slot.startISO, endISO: slot.endISO, ...c });
      setConfirmed({ booking, court, slot });
      nav('/reservar/confirmada');
    } catch (x) {
      setView('map');
      if (x instanceof SlotTakenError) { setMsg(t('court.taken')); setStart(null); await load(day); } else setMsg(String((x as Error).message));
    } finally { setBusy(false); }
  };

  const dayText = (d: string) => { const w = shortDay(d, lang); return `${w.charAt(0).toUpperCase()}${w.slice(1)} ${Number(d.slice(8))}`; };
  const field = 'h-10 w-full rounded-[10px] border border-[var(--cream-16)] bg-white/4 px-3 text-[13px] outline-none placeholder:text-[var(--cream-40)] focus:border-ball focus-visible:outline-none aria-[invalid]:border-ball max-md:text-[16px]';

  if (view === 'arrived' && court) {
    return (
      <section className="pointer-events-auto relative flex min-h-dvh items-end justify-center px-5 pt-24 md:pl-[calc(50%_-_0px)] md:pr-0 md:justify-start">
        <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-b from-ink/60 via-transparent to-ink/50" />
        <div className="arrive-card anim-rise relative w-full max-w-[404px] px-7 pb-8 pt-9">
          <img src="/img/logo-mark.webp" alt="" className="h-[68px] w-auto" />
          <p className="mt-4 text-center text-[16px]">{t('arrive.kicker')}</p>
          <h1 className="mt-2 text-center font-title text-[34px] leading-tight">{court.name[lang]}</h1>
          <dl className="mt-6">
            {[[t('court.day'), dayText(day)], [t('court.time'), slotOk ? start : t('arrive.noTime')], [t('arrive.kind'), courtKind(court, lang)]].map(([k, v]) => (
              <div key={k} className="flex items-center justify-between border-b border-[var(--cream-16)] py-[10px] last:border-0">
                <dt className="t-tag">{k}</dt><dd className="text-[15px] font-medium">{v}</dd>
              </div>
            ))}
          </dl>
          <button className="btn-cta mt-5 h-[50px] w-full" disabled={busy} onClick={slotOk ? confirm : () => setView('map')}>{busy ? t('court.holding') : slotOk ? t('court.confirm') : t('court.pickTime')}</button>
          <button className="btn-line mt-2 h-[46px] w-full" onClick={() => setView('map')}>{t('arrive.back')}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="relative min-h-dvh">
      {/* what the map needs, written on the map */}
      {!poster && (
        <p className="map-area pointer-events-none z-[3] flex items-end justify-between gap-3 whitespace-nowrap px-4 pb-3 text-[11px] text-cream/85 md:px-5 md:pb-4 md:text-[13px]">
          <span>{t('book.hint')}</span>
          <span className="flex items-center gap-2"><i className="size-2 rounded-full bg-solo" />{t('book.solo')}</span>
        </p>
      )}

      <aside ref={panel} aria-label={t('book.here')} className="book-panel book-side pointer-events-auto z-20 flex flex-col overflow-hidden">
        <div className="book-in min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-4 md:pt-5">
          <h1 className="text-[26px] font-light leading-[1.1] tracking-[-.01em] md:text-[30px]">{t('book.title')}</h1>

          {/* the map is the way to choose; this names the choice, and works from the keyboard and without 3D */}
          <div className="book-pick relative mt-3">
            <select aria-label={t('book.court')} value={n ?? ''} onChange={(e) => { setN(e.target.value ? Number(e.target.value) : null); setMsg(null); }}
              className={`h-12 w-full cursor-pointer appearance-none rounded-[12px] border bg-white/5 pl-4 pr-10 text-[17px] outline-none focus-visible:border-cream [&>option]:bg-ink [&>option]:text-cream ${court ? 'border-ball font-medium' : 'border-[var(--cream-40)] text-cream/80'}`}>
              <option value="">{t(poster ? 'book.pick' : 'book.pickOnMap')}</option>
              {COURTS.map((c) => <option key={c.n} value={c.n}>{c.name[lang]}{c.singles ? ' · 1v1' : ''}{free && !free.includes(c.n) ? ` · ${t('book.busy')}` : ''}</option>)}
            </select>
            <span aria-hidden className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[11px] text-cream/70">▾</span>
          </div>
          {court && (
            <div className="book-meta mt-2 flex items-center justify-between text-[13px] text-[var(--cream-64)]">
              <span>{courtKind(court, lang)} · {court.meta[lang]}</span>
              <button className="py-1 underline underline-offset-4 hover:text-cream" onClick={() => void tour()}>{toured ? t('book.tourAgain') : t('book.tour')}</button>
            </div>
          )}

          <h2 className="mt-4 text-[13px] font-medium">{t('court.day')}</h2>
          <div className="mt-2 grid grid-cols-7 gap-[5px]" role="group" aria-label={t('court.pickDay')}>
            {days.map((d, i) => (
              <button key={d} aria-pressed={d === day} onClick={() => setDay(d)} className="pick h-[46px] flex-col">
                <b className="text-[14px] font-semibold leading-4">{Number(d.slice(8))}</b>
                <span className="text-[10px] leading-3 opacity-70">{i === 0 ? t('court.today') : shortDay(d, lang)}</span>
              </button>
            ))}
          </div>

          <h2 className="mt-4 text-[13px] font-medium">{t('book.hour')}</h2>
          <div className="mt-2 grid grid-cols-5 gap-[5px]" role="group" aria-label={t('court.pickTime')}>
            {!ready && Array.from({ length: 10 }, (_, i) => <span key={i} className="h-10 animate-pulse rounded-[10px] bg-white/5" />)}
            {ready?.slots.map((s) => {
              const ok = open(s);
              return <button key={s.start} disabled={!ok} aria-pressed={ok && s.start === start} onClick={() => { setStart(s.start); setMsg(null); }} className="pick h-10 text-[13px]">{s.start}</button>;
            })}
          </div>

          {slotOk && (
            <div ref={contactRow} className="anim-rise mt-4 grid scroll-mb-4 grid-cols-2 gap-2">
              <label className="text-[13px] font-medium">{t('book.name')}
                <input id="bk-name" autoComplete="name" value={who.name} aria-invalid={err.name || undefined} onChange={(e) => { setWho({ ...who, name: e.target.value }); setErr({ ...err, name: false }); }} placeholder={t('court.yourName')} className={`${field} mt-2 font-normal`} />
              </label>
              <label className="text-[13px] font-medium">WhatsApp
                <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={who.phone} aria-invalid={err.phone || undefined} onChange={(e) => { setWho({ ...who, phone: e.target.value }); setErr({ ...err, phone: false }); }} placeholder="646 …" className={`${field} mt-2 font-normal`} />
              </label>
            </div>
          )}
          {(err.name || err.phone) && <p role="alert" className="mt-2 text-[13px]">{err.name ? t('court.errName') : t('court.errPhone')}</p>}
          {msg && <p role="alert" className="mt-3 rounded-[10px] bg-ball/15 px-3 py-2 text-[13px]">{msg}</p>}
        </div>

        {/* one button, always in the same place: it says what is missing until the booking is ready */}
        <div className="book-foot shrink-0 border-t border-[var(--cream-16)] px-5 py-3">
          <button className="btn-cta h-12 w-full" disabled={!slotOk || busy} onClick={confirm}>{busy ? t('court.holding') : !court ? t('book.pick') : !slotOk ? t('court.pickTime') : <>{t('court.confirm')}<Arrow /></>}</button>
        </div>
      </aside>
    </section>
  );
}
