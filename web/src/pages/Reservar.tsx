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
import { StatusLine } from '../ui/StatusLine';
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
  const { assigned, setAssigned, contact, setContact, setConfirmed, setStop, tier, pick, setCourtView, setHoverCourt, setMapFrame } = useStore();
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
  const slotOk = !!slot && !!court && isFree(court, slot);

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
  useBackdrop(view === 'arrived' && court ? COURT_PHOTO[court.n] : '/photo/court-dusk.webp', { dim: view === 'arrived' ? 0.35 : 0.64 });
  useEffect(() => { setMapFrame(poster || view === 'arrived' ? null : n ? 'booking' : 'pick'); }, [poster, view, n, setMapFrame]);
  useEffect(() => () => setMapFrame(null), [setMapFrame]);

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
      {/* title */}
      <div className={`${court ? 'max-md:hidden' : ''} relative max-w-[330px] px-5 pt-[84px] md:ml-12 md:px-0 md:pt-[96px] xl:pt-[max(84px,calc(50dvh_-_256px))]`}>
        <p className="text-[15px]">{t('book.eyebrow')}</p>
        <h1 className="t-light mt-2 md:mt-3">{t('book.title')}</h1>
        <p className="mt-3 text-[15px] max-w-[285px] leading-[22px] text-[var(--cream-64)] max-md:hidden">{t('book.sub')}</p>
        <ul className="t-tag mt-3 flex md:mt-7 md:max-xl:hidden" aria-label={t('book.legend')}>
          <li className="flex items-center gap-2"><i className="size-2 rounded-full bg-solo" />{t('book.solo')}</li>
        </ul>
      </div>

      {/* the same nine courts as buttons: quick, and the way in without 3D */}
      {!court && (
        <div role="group" aria-label={t('book.pick')} className={`book-panel pointer-events-auto mx-5 rounded-[16px] p-4 md:absolute md:right-12 md:top-[max(84px,calc(50dvh_-_256px))] md:mx-0 md:w-[366px] md:p-[21px] ${poster ? 'mt-6' : 'mt-[calc(var(--map-h)_+_36px)] md:mt-0'}`}>
          <h2 className="text-[20px] font-light md:text-[27px]">{t('book.pick')}</h2>
          <div className="mt-3 grid grid-cols-9 gap-1.5 md:mt-5 md:grid-cols-3 md:gap-2.5">
            {COURTS.map((c) => (
              <button key={c.n} aria-label={c.name[lang]} onClick={() => { setN(c.n); setMsg(null); }} onMouseEnter={() => setHoverCourt(c.n)} onMouseLeave={() => setHoverCourt(null)}
                className="chip h-11 flex-col text-[17px] font-semibold md:h-[76px] md:text-[24px]">{c.n}{c.singles && <span className="text-[8px] font-normal uppercase tracking-[.12em] text-solo md:text-[10px]">1v1</span>}</button>
            ))}
          </div>
        </div>
      )}

      {/* booking panel */}
      {court && (
        <aside key={court.id} ref={panel} aria-label={court.name[lang]}
          className="book-panel anim-rise pointer-events-auto fixed inset-x-0 bottom-0 z-20 max-h-[62dvh] overflow-y-auto rounded-t-[20px] px-5 pb-5 pt-4 md:absolute md:inset-x-auto md:bottom-auto md:right-12 md:top-[max(84px,calc(50dvh_-_256px))] md:max-h-[calc(100dvh_-_104px)] md:w-[366px] md:rounded-[16px] md:p-[21px]">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="text-[27px] font-light leading-[30px]">{court.name[lang]}</h2>
              <p className="t-tag mt-2 !text-[var(--color-ball-text)]">{courtKind(court, lang)} · {court.meta[lang]}</p>
            </div>
            <button aria-label={t('book.close')} onClick={() => setN(null)} className="grid size-7 shrink-0 place-items-center rounded-full border border-[var(--cream-16)] text-[13px] text-[var(--cream-64)] hover:border-cream hover:text-cream max-md:size-10">×</button>
          </div>

          <p className="t-tag mt-5">{t('court.day')}</p>
          <div className="mt-2 flex flex-wrap gap-[5px] max-md:no-scrollbar max-md:flex-nowrap max-md:overflow-x-auto" role="group" aria-label={t('court.pickDay')}>
            {days.map((d, i) => (
              <button key={d} aria-pressed={d === day} onClick={() => setDay(d)} className={`chip h-[47px] w-[45px] shrink-0 flex-col ${d === day ? 'chip-on' : ''}`}>
                <b className="text-[12px] font-semibold leading-4">{Number(d.slice(8))}</b>
                <span className="text-[8px] uppercase leading-3 tracking-[.12em] opacity-70">{i === 0 ? t('court.today') : shortDay(d, lang)}</span>
              </button>
            ))}
          </div>

          <p className="t-tag mt-5">{t('book.hour')}</p>
          <div className="mt-2 grid grid-cols-5 gap-[5px]" role="group" aria-label={t('court.pickTime')}>
            {!ready && Array.from({ length: 10 }, (_, i) => <span key={i} className="h-[33px] animate-pulse rounded-[10px] bg-white/5" />)}
            {ready?.slots.map((s) => {
              const ok = isFree(court, s);
              return <button key={s.start} disabled={!ok} aria-pressed={ok && s.start === start} onClick={() => { setStart(s.start); setMsg(null); }} className={`chip h-[33px] text-[12px] ${ok && s.start === start ? 'chip-on' : ''}`}>{s.start}</button>;
            })}
          </div>

          <div className="mt-5 grid grid-cols-2 gap-2">
            <label className="t-tag">{t('book.name')}
              <input id="bk-name" autoComplete="name" value={who.name} aria-invalid={err.name || undefined} onChange={(e) => { setWho({ ...who, name: e.target.value }); setErr({ ...err, name: false }); }} placeholder={t('court.yourName')} className={`${field} mt-2 normal-case tracking-normal text-cream`} />
            </label>
            <label className="t-tag">WhatsApp
              <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={who.phone} aria-invalid={err.phone || undefined} onChange={(e) => { setWho({ ...who, phone: e.target.value }); setErr({ ...err, phone: false }); }} placeholder="646 …" className={`${field} mt-2 normal-case tracking-normal text-cream`} />
            </label>
          </div>
          {(err.name || err.phone) && <p role="alert" className="mt-2 text-[13px]">{err.name ? t('court.errName') : t('court.errPhone')}</p>}
          {msg && <p role="alert" className="mt-3 rounded-[10px] bg-ball/15 px-3 py-2 text-[13px]">{msg}</p>}

          <button className="btn-cta mt-5 h-[52px] w-full" disabled={!slotOk || busy} onClick={confirm}>{busy ? t('court.holding') : t('court.confirm')}<Arrow /></button>
          <button className="t-tag mx-auto mt-3 block px-3 py-2 hover:text-cream" onClick={() => void tour()}>{toured ? t('book.tourAgain') : t('book.tour')}</button>
        </aside>
      )}
      <StatusLine here={t('book.here')} drag={!poster && !court} />
    </section>
  );
}
