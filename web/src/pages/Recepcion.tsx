import { useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import { SlotTakenError, type ClubHoursRow } from '../lib/types';
import { clubDays, clubTime as hhmm } from '../lib/clubTime';
import { slotsForDay } from '../lib/slots';
import { dayLabel } from '../lib/format';
import { CLUB } from '../content/club';
import { COURTS } from '../content/courts';
import { useTone } from '../app/tone';
import { Badge } from '../ui/Badge';
import { GlassPanel } from '../ui/GlassPanel';

const KEY = 'lp-staff-key';
const EVERY_MS = 30_000;
const wa = (p: string) => { const d = p.replace(/\D/g, ''); return `https://wa.me/${d.length === 10 ? `52${d}` : d}`; };

/** The key arrives once in the private link (#clave=…, which never reaches a server log) or is typed. */
function firstKey(): string {
  const k = new URLSearchParams(location.hash.slice(1)).get('clave');
  if (k) { localStorage.setItem(KEY, k); history.replaceState(null, '', location.pathname); return k; }
  return localStorage.getItem(KEY) ?? '';
}

/** /recepcion: the club's own list of bookings. Staff only, not linked from the site. */
export default function Recepcion() {
  useTone(true);
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const [key, setKey] = useState(firstKey);
  const [typed, setTyped] = useState('');
  const days = useMemo(() => clubDays(CLUB.daysAhead + 1), []);
  const [day, setDay] = useState(days[0]);
  const [list, setList] = useState<{ day: string; rows: api.StaffBooking[] } | null>(null);
  const [hours, setHours] = useState<ClubHoursRow[]>([]);
  const [msg, setMsg] = useState('');
  const [asking, setAsking] = useState('');
  const [block, setBlock] = useState({ court: '1', start: '', name: '', minutes: CLUB.slotMinutes as number });

  useEffect(() => {
    document.title = `${t('staff.title')} · Las Palmas`;
    const m = document.head.appendChild(Object.assign(document.createElement('meta'), { name: 'robots', content: 'noindex' }));
    return () => { m.remove(); };
  }, [t]);

  const fail = useCallback((e: unknown) => {
    if (e instanceof api.StaffKeyError) { localStorage.removeItem(KEY); setKey(''); setList(null); setMsg(t('staff.wrong')); }
    else setMsg(t(e instanceof SlotTakenError ? 'staff.taken' : 'staff.fail'));
  }, [t]);

  useEffect(() => {
    if (!key) return;
    let alive = true;
    const load = () => api.staffBookings(key, day).then((rows) => { if (alive) setList({ day, rows }); }).catch((e) => { if (alive) fail(e); });
    void load();
    void api.hours().then((h) => { if (alive) setHours(h); }).catch(() => {});
    const id = setInterval(load, EVERY_MS);
    return () => { alive = false; clearInterval(id); };
  }, [key, day, fail]);

  const act = async (work: Promise<void>) => {
    setMsg('');
    try { await work; setList({ day, rows: await api.staffBookings(key, day) }); return true; } catch (e) { fail(e); return false; }
  };
  const slots = slotsForDay(day, CLUB.slotStarts, block.minutes, hours);
  const rows = list?.day === day ? list.rows : null;

  if (!key) {
    return (
      <main className="desk grid min-h-dvh place-items-center px-5 text-cream">
        <form className="w-full max-w-[380px]" onSubmit={(e) => { e.preventDefault(); const k = typed.trim(); if (k) { localStorage.setItem(KEY, k); setMsg(''); setKey(k); } }}>
          <h1 className="desk-title text-[36px]">{t('staff.title')}</h1>
          <label className="mt-6 block text-[14px]">{t('staff.enter')}<input type="password" autoComplete="current-password" value={typed} onChange={(e) => setTyped(e.target.value)} className="desk-field" /></label>
          <p role="alert" className="mt-3 min-h-5 text-[14px]">{msg}</p>
          <button className="desk-cta mt-2 w-full">{t('staff.open')}</button>
        </form>
      </main>
    );
  }
  return (
    <main className="desk min-h-dvh text-cream">
      <div className="mx-auto max-w-[860px] px-5 pb-16 pt-8">
        <header className="flex items-baseline justify-between gap-4">
          <h1 className="desk-title text-[36px]">{t('staff.title')}</h1>
          <button onClick={() => { localStorage.removeItem(KEY); setKey(''); setTyped(''); setList(null); }} className="h-11 text-[14px] underline">{t('staff.exit')}</button>
        </header>
        <p className="text-[14px] text-[var(--cream-64)]">{t('staff.refresh')}</p>
        <div role="group" aria-label={t('court.pickDay')} className="no-scrollbar -mx-5 mt-6 flex gap-2 overflow-x-auto px-5 py-1">
          {days.map((d) => <button key={d} aria-pressed={d === day} onClick={() => { setDay(d); setAsking(''); setMsg(''); }} className="desk-opt h-11 shrink-0 px-4">{dayLabel(d, lang, t)}</button>)}
        </div>
        <p role="alert" className="mt-4 min-h-5 text-[15px] font-medium">{msg}</p>

        <ul className="mt-2 divide-y divide-[var(--cream-16)]">
          {rows?.map((b) => (
            <li key={b.code} className="flex flex-wrap items-center gap-x-5 gap-y-2 py-4">
              <span className="w-[112px] text-[18px] font-semibold tabular-nums">{hhmm(b.starts_at)}–{hhmm(b.ends_at)}</span>
              <span className="min-w-[180px] flex-1">
                <b className="font-semibold">{lang === 'en' ? 'Court' : 'Cancha'} {b.court_number}</b>{b.contact_name && ` · ${b.contact_name}`}
                {Date.now() - Date.parse(b.created_at) < 30 * 60_000 && b.source === 'web' && <span className="ml-2"><Badge t="free">{t('staff.new')}</Badge></span>}
                <span className="block text-[14px] text-[var(--cream-64)]">{b.code} · {t(b.source === 'web' ? 'staff.web' : 'staff.walk_in')}{b.contact_phone && <> · <a href={wa(b.contact_phone)} target="_blank" rel="noreferrer" aria-label={`${t('staff.message')}: ${b.contact_phone}`} className="underline">{b.contact_phone}</a></>}</span>
              </span>
              {Date.parse(b.ends_at) > Date.now() && (
                <button onClick={() => { if (asking !== b.code) setAsking(b.code); else { setAsking(''); void act(api.staffCancel(key, b.code)); } }} className="desk-opt h-11 px-4 text-[14px]">{t(asking === b.code ? 'staff.sure' : 'staff.cancel')}</button>
              )}
            </li>
          ))}
        </ul>
        {rows && !rows.length && <p className="py-8 text-[var(--cream-64)]">{t('staff.empty')}</p>}

        <GlassPanel className="mt-10 p-6">
          <h2 className="desk-title text-[24px]">{t('staff.block')}</h2>
          <p className="mt-1 text-[14px] text-[var(--cream-64)]">{t('staff.blockSub')}</p>
          <form className="mt-4 grid items-end gap-3 sm:grid-cols-[1fr_1fr_1fr_1.4fr_auto]" onSubmit={async (e) => {
            e.preventDefault();
            const s = slots.find((x) => x.start === block.start) ?? slots[0];
            if (s && await act(api.staffBlock(key, Number(block.court), s.startISO, block.name.trim(), block.minutes))) setBlock((x) => ({ ...x, name: '' }));
          }}>
            <label className="text-[14px]">{lang === 'en' ? 'Court' : 'Cancha'}<select value={block.court} onChange={(e) => setBlock({ ...block, court: e.target.value })} className="desk-field">{COURTS.map((c) => <option key={c.n} value={c.n}>{c.name[lang]}</option>)}</select></label>
            <label className="text-[14px]">{t('court.time')}<select value={block.start || slots[0]?.start} onChange={(e) => setBlock({ ...block, start: e.target.value })} className="desk-field">{slots.map((s) => <option key={s.start}>{s.start}</option>)}</select></label>
            <label className="text-[14px]">{t('book.length')}<select value={block.minutes} onChange={(e) => setBlock({ ...block, minutes: Number(e.target.value) })} className="desk-field">{CLUB.durations.map((m) => <option key={m} value={m}>{m} min</option>)}</select></label>
            <label className="text-[14px]">{t('staff.who')}<input value={block.name} maxLength={80} onChange={(e) => setBlock({ ...block, name: e.target.value })} className="desk-field" /></label>
            <button disabled={!slots.length} className="desk-cta">{t('staff.save')}</button>
          </form>
        </GlassPanel>
      </div>
    </main>
  );
}
