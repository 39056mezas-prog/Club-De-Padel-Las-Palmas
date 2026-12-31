import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as api from '../../lib/api';
import { clubDay, clubDays, clubTime } from '../../lib/clubTime';
import { freeCourtsAt, isTaken, slotLength, slotsForDay, type Slot } from '../../lib/slots';
import { SlotTakenError, type ClubHoursRow, type TakenRange } from '../../lib/types';
import { COURTS, courtByN, courtPrice, type Court } from '../../content/courts';
import { CLUB } from '../../content/club';
import { useStore } from '../../app/store';
import { useTransition, walkClip } from '../../app/backdrop';
import { prefersReducedMotion } from '../../ui/motion';
import { validPhone } from '../../lib/format';

const WIDE = '(min-width:1024px)';
const LEAD_MS = 20 * 60000;
export type Lang = 'es' | 'en';

/** Everything the booking knows and does. The layouts only draw it. */
export function useBooking() {
  const { t, i18n } = useTranslation();
  const lang: Lang = i18n.language === 'en' ? 'en' : 'es';
  const nav = useNavigate();
  const loc = useLocation();
  const { assigned, setAssigned, contact, setContact, setConfirmed, tier, pick, setCourtView } = useStore();
  const playClip = useTransition((s) => s.play);

  // a court or an hour chosen on another page (Eventos, search) arrives already picked
  const [n, setCourt] = useState<number | null>(() => assigned?.court.n ?? (loc.state as { court?: number } | null)?.court ?? null);
  const [picked, setPicked] = useState(n !== null);
  // set in the same instant as the choice, so a proposal already on its way can never overwrite it
  const chose = useRef(n !== null);
  const [day, setDay] = useState(() => assigned?.slot.day ?? clubDay());
  const [start, setStartRaw] = useState<string | null>(() => assigned?.slot.start ?? null);
  const [minutes, setLength] = useState<number>(() => (assigned ? slotLength(assigned.slot) : CLUB.slotMinutes));
  const [data, setData] = useState<{ day: string; hours: ClubHoursRow[]; taken: TakenRange[] } | null>(null);
  const [who, setWhoRaw] = useState(contact);
  const [err, setErr] = useState<{ name?: boolean; phone?: boolean }>({});
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [details, setDetails] = useState(false);
  const [arrived, setArrived] = useState(false);
  const poster = tier === 'poster';
  const [wide, setWide] = useState(() => matchMedia(WIDE).matches);
  useEffect(() => { const m = matchMedia(WIDE), on = () => { setWide(m.matches); if (m.matches) setDetails(false); }; m.addEventListener('change', on); return () => m.removeEventListener('change', on); }, []);

  /* A court without a price for this length is not offered for it (the 1v1 is only played 60 minutes). Picking that
     court goes back to its own length, and picking a longer game proposes another court: never a dead end. */
  const setN = useCallback((v: number | null) => {
    chose.current = v !== null; setCourt(v); setPicked(v !== null); setMsg(null);
    const c = v ? courtByN(v) : undefined;
    if (c) setLength((m) => (courtPrice(c, m) === null ? CLUB.durations.find((d) => courtPrice(c, d) !== null) ?? m : m));
  }, []);
  const setMinutes = (m: number) => {
    setLength(m); setMsg(null);
    if (court && courtPrice(court, m) === null) { chose.current = false; setCourt(null); setPicked(false); }
  };
  const setStart = useCallback((v: string | null) => { setStartRaw(v); setMsg(null); }, []);
  const setWho = (v: Partial<typeof who>) => { setWhoRaw((w) => ({ ...w, ...v })); setErr({}); };

  const days = useMemo(() => clubDays(CLUB.daysAhead), []);
  const load = useCallback(async (d: string) => { const x = await api.daySlots(d); setData({ day: d, ...x }); }, []);
  useEffect(() => { void load(day); }, [day, load]);
  useEffect(() => { setAssigned(null); }, [setAssigned]);

  // hours that already went by are not offered; late at night the page opens on tomorrow
  const ready = useMemo(() => (data?.day === day ? { ...data, slots: slotsForDay(day, CLUB.slotStarts, minutes, data.hours).filter((s) => Date.parse(s.startISO) > Date.now() + LEAD_MS) } : null), [data, day, minutes]);
  useEffect(() => { if (day === days[0] && ready && !ready.slots.length) setDay(days[1]); }, [ready, day, days]);
  const court = n ? courtByN(n) : undefined;
  const isFree = useCallback((c: Court, s: Slot) => !!ready && courtPrice(c, slotLength(s)) !== null && !isTaken(c.id, s, ready.taken) && Date.parse(s.startISO) > Date.now() + LEAD_MS, [ready]);
  const slot = ready?.slots.find((s) => s.start === start) ?? null;
  const open = (s: Slot) => (picked && court ? isFree(court, s) : COURTS.some((c) => isFree(c, s)));
  const free = useMemo(() => (slot && ready ? freeCourtsAt(COURTS, slot, ready.taken).filter((c) => courtPrice(c, slotLength(slot)) !== null).map((c) => c.n) : null), [slot, ready]);
  /* time comes first: until the visitor picks a court, the page proposes one that is free then */
  useEffect(() => {
    if (picked || chose.current || !ready) return;
    const s = slot ?? ready.slots.find((x) => COURTS.some((c) => isFree(c, x)));
    if (!s || (court && isFree(court, s))) return;
    const c = COURTS.find((x) => !x.singles && isFree(x, s)) ?? COURTS.find((x) => isFree(x, s));
    if (c) setCourt(c.n);
  }, [picked, ready, slot, court, isFree]);
  // the chosen hour only counts while this court is free then
  const ok = !!slot && !!court && isFree(court, slot);

  /* the map follows the booking, and a tap on the map is a choice */
  useEffect(() => { setCourtView({ selectedCourt: n, freeCourts: free, showLabels: true }); }, [n, free, setCourtView]);
  useEffect(() => () => setCourtView({ selectedCourt: null, freeCourts: null, showLabels: false }), [setCourtView]);
  const seen = useRef(pick?.at ?? 0);
  useEffect(() => { if (pick && pick.at !== seen.current) { seen.current = pick.at; setN(pick.n); } }, [pick, setN]);

  const tour = async () => {
    setDetails(false);
    if (!prefersReducedMotion() && !poster) await playClip(walkClip());
    setArrived(true);
  };

  /** On a wide screen the third card already asks for the name; elsewhere it opens on its own sheet. */
  const next = () => { if (wide) setTimeout(() => document.getElementById('bk-name')?.focus(), 60); else setDetails(true); };

  const confirm = async () => {
    if (!court || !slot || !ok) return;
    const e = { name: !who.name.trim(), phone: !validPhone(who.phone) };
    setErr(e); setMsg(null);
    if (e.name || e.phone) { setTimeout(() => document.querySelector<HTMLInputElement>('.desk [aria-invalid]')?.focus(), 50); return; }
    const c = { name: who.name.trim(), phone: who.phone.trim() };
    setContact(c); setBusy(true);
    try {
      const booking = await api.hold({ courtId: court.id, startISO: slot.startISO, endISO: slot.endISO, ...c });
      setConfirmed({ booking, court, slot });
      nav('/reservar/confirmada');
    } catch (x) {
      setDetails(false);
      if (x instanceof SlotTakenError) { setMsg(t('court.taken')); setStartRaw(null); await load(day); } else setMsg(String((x as Error).message));
    } finally { setBusy(false); }
  };

  const loc2 = lang === 'en' ? 'en-US' : 'es-MX';
  const fmt = (d: string, o: Intl.DateTimeFormatOptions) => { const s = new Date(`${d}T00:00:00`).toLocaleDateString(loc2, o).replace('.', ''); return s.charAt(0).toUpperCase() + s.slice(1); };
  const end = slot ? clubTime(slot.endISO) : null;

  return {
    t, lang, poster, n, setN, day, setDay, minutes, setMinutes, start, setStart, days, ready, court, slot, end, ok, open, isFree, free, who, setWho, err, msg, busy,
    details, setDetails, arrived, setArrived, tour, confirm, next, wide,
    weekday: (d: string) => (d === days[0] ? t('court.today') : fmt(d, { weekday: 'short' })),
    dayNum: (d: string) => Number(d.slice(8)),
    month: (d: string) => fmt(d, { month: 'long' }),
    longDay: (d: string) => fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }),
    shortDay: (d: string) => fmt(d, { weekday: 'short', day: 'numeric', month: 'short' }),
  };
}
export type Booking = ReturnType<typeof useBooking>;
