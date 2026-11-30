import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import { dayISO, freeCourtsAt, type Slot } from '../lib/slots';
import { SlotTakenError, type TakenRange } from '../lib/types';
import { COURTS, SURFACE_LABEL, type Court } from '../content/courts';
import { CLUB } from '../content/club';
import { useStore } from '../app/store';
import { useBackdrop, useTransition } from '../app/backdrop';
import { COURT_PHOTO } from '../three/shots';
import { prefersReducedMotion } from '../ui/motion';
import { Button } from '../ui/Button';
import { GlassPanel } from '../ui/GlassPanel';
import { LiveDot } from '../ui/Badge';
import { dayLabel, endTime, maskPhone, validPhone } from '../lib/format';

type Lang = 'es' | 'en';
const Chevron = ({ dir }: { dir: 'l' | 'r' }) => (
  <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><path d={dir === 'l' ? 'M10 3 5 8l5 5' : 'm6 3 5 5-5 5'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

function Row({ label, children, action }: { label: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex min-h-[52px] items-center gap-3 border-b border-[var(--cream-16)] py-2">
      <span className="t-label w-[92px] shrink-0">{label}</span>
      <span className="min-w-0 flex-1 truncate text-[16px]">{children}</span>
      {action}
    </div>
  );
}
const LinkBtn = (p: React.ComponentProps<'button'>) => <button {...p} className="text-[13px] font-medium text-cream underline decoration-[var(--cream-40)] underline-offset-4 hover:decoration-ball" />;

/** 03 · Tu cancha + 04 · ‹ › selector */
export default function Reservar() {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === 'en' ? 'en' : 'es') as Lang;
  const nav = useNavigate();
  const { assigned, setAssigned, courtIdx, setCourtIdx, contact, setContact, setConfirmed, setStop, tier, setCourtView, pick } = useStore();
  const loc = useLocation();
  const playClip = useTransition((s) => s.play);
  const [loading, setLoading] = useState(!assigned);
  const [none, setNone] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [editing, setEditing] = useState<'none' | 'when' | 'who'>(contact.name ? 'none' : 'who');
  const [draft, setDraft] = useState(contact);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ name?: boolean; phone?: boolean }>({});

  const load = useCallback(async () => {
    setLoading(true);
    const a = await api.nextFreeSlot();
    setAssigned(a); setNone(!a); setLoading(false);
  }, [setAssigned]);
  useEffect(() => { if (!assigned) void load(); }, [assigned, load]);

  const court: Court | undefined = assigned?.free[courtIdx];
  const live = tier !== 'poster';
  const [arrived, setArrived] = useState(false);

  // walk-in: the recorded walk from the entrance, then the camera settles on the club and glides to the court
  useEffect(() => {
    const walk = (loc.state as { walk?: boolean } | null)?.walk && live && !prefersReducedMotion();
    if (!walk) { setArrived(true); return; }
    setStop('gate');
    const small = matchMedia('(max-width: 767px)').matches;
    void playClip({ src: small ? '/video/walkin-m.mp4' : '/video/walkin.mp4', poster: '/video/walkin.webp' }).then(() => {
      setStop('overview');
      setTimeout(() => setArrived(true), 900);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { if (arrived && court) setStop(`court-${court.n}`); }, [arrived, court, setStop]);

  // the 3D club shows which courts are free at this slot and which one is yours
  useEffect(() => {
    setCourtView({ freeCourts: assigned ? assigned.free.map((c) => c.n) : null, selectedCourt: court?.n ?? null, showLabels: true });
  }, [assigned, court, setCourtView]);
  useEffect(() => () => setCourtView({ freeCourts: null, selectedCourt: null, showLabels: false }), [setCourtView]);

  // a court clicked in 3D
  useEffect(() => {
    if (!pick || !assigned || Date.now() - pick.at > 1000) return;
    const i = assigned.free.findIndex((c) => c.n === pick.n);
    if (i >= 0) { setCourtIdx(i); setMsg(null); }
    else setMsg(t('court.busy', { court: COURTS.find((c) => c.n === pick.n)?.name[lang] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pick]);

  useBackdrop(live ? null : court ? COURT_PHOTO[court.n] : '/poster/ch3-walkway.webp', { dim: live ? 0 : 0.3 });

  const step = useCallback((d: number) => {
    if (!assigned) return;
    setCourtIdx((courtIdx + d + assigned.free.length) % assigned.free.length);
  }, [assigned, courtIdx, setCourtIdx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select,[role=dialog]')) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [step]);

  const confirm = async () => {
    if (!assigned || !court) return;
    const who = editing === 'who' ? draft : contact;
    const e = { name: !who.name.trim(), phone: !validPhone(who.phone) };
    setErr(e);
    if (e.name || e.phone) { setEditing('who'); return; }
    setContact({ name: who.name.trim(), phone: who.phone.trim() });
    setBusy(true); setMsg(null);
    try {
      const booking = await api.hold({ courtId: court.id, startISO: assigned.slot.startISO, endISO: assigned.slot.endISO, name: who.name.trim(), phone: who.phone.trim() });
      setConfirmed({ booking, court, slot: assigned.slot });
      setAssigned(null);
      nav('/reservar/confirmada');
    } catch (x) {
      if (x instanceof SlotTakenError) { setMsg(t('court.taken')); await load(); } else setMsg(String((x as Error).message));
    } finally { setBusy(false); }
  };

  const n = assigned?.free.length ?? 0;

  return (
    <section className="relative min-h-dvh px-[var(--gutter)] pb-6 pt-24 md:pt-28">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-r from-ink/35 via-transparent to-ink/45" />
      <div aria-hidden className="pointer-events-none fixed inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/70 to-transparent" />

      <div className="relative mx-auto flex min-h-[calc(100dvh-8rem)] max-w-[1400px] flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="flex flex-col gap-3">
          <div className="glass t-label inline-flex w-fit items-center gap-2.5 rounded-full px-4 py-2 max-md:text-[10px] max-md:tracking-[.14em]"><LiveDot />{t('court.assigned')}</div>
          {assigned && (
            <div className="glass inline-flex w-fit flex-wrap items-center gap-x-4 gap-y-1 rounded-[14px] px-4 py-2.5 text-[12px] max-md:hidden">
              <span className="t-data text-[14px]">{t('court.freeAt', { time: assigned.slot.start })} · {assigned.free.length}</span>
              {(['glass', 'clay', 'solo'] as const).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5 text-[var(--cream-64)]"><i className="size-2.5 rounded-[3px]" style={{ background: k === 'glass' ? 'var(--color-glass-court)' : k === 'clay' ? 'var(--color-clay)' : 'var(--color-solo)' }} />{t(`legend.${k}`)}</span>
              ))}
              <span className="inline-flex items-center gap-1.5 text-[var(--cream-64)]"><i className="size-2.5 rounded-full border-2 border-free" />{t('legend.free')}</span>
              {live && <span className="t-label basis-full text-[10px]">{t('court.tapCourt')}</span>}
            </div>
          )}
          {api.isMock() && <div className="t-label w-fit rounded-full border border-[var(--cream-16)] px-3 py-1.5 text-[10px]">{t('sampleData')}</div>}
        </div>

        {/* booking card */}
        <GlassPanel strong className="order-last mt-auto w-full p-6 md:order-none md:mt-0 md:w-[420px] md:p-7" aria-live="polite">
          {loading && <p className="py-10 text-center text-[var(--cream-64)]">{t('court.loading')}</p>}
          {!loading && none && <p className="py-10 text-center text-[var(--cream-64)]">{t('court.none')}</p>}
          {!loading && court && assigned && (
            <div key={court.id} className="anim-fade">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[14px] text-[var(--cream-64)]">{courtIdx === 0 ? t('court.yours') : t('court.goingTo')}</p>
                  <h1 className="t-h1 mt-1 !text-[44px] md:!text-[56px]">{court.name[lang]}</h1>
                  <p className="t-label mt-2">{SURFACE_LABEL[court.surface][lang]} · {court.singles ? '1 v 1' : lang === 'en' ? 'Doubles' : 'Dobles'} · {court.meta[lang]}</p>
                </div>
                <img src="/img/logo-mark.webp" alt="" width="34" height="44" className="mt-1 h-11 w-auto opacity-90" />
              </div>

              <div className="mt-5">
                <Row label={t('court.day')} action={<LinkBtn onClick={() => setEditing(editing === 'when' ? 'none' : 'when')}>{t('court.change')}</LinkBtn>}>{dayLabel(assigned.slot.day, lang, t)}</Row>
                <Row label={t('court.time')} action={<LinkBtn onClick={() => setEditing(editing === 'when' ? 'none' : 'when')}>{t('court.change')}</LinkBtn>}>{assigned.slot.start} – {endTime(assigned.slot.start)}</Row>
                {editing === 'when' && <WhenPicker onPick={(a) => { setAssigned(a); setEditing('none'); }} current={assigned.slot} />}
                <Row label={t('court.price')}>{court.price ? `$${court.price} MXN` : <span className="text-[var(--cream-64)]">{t('court.priceTbd')}</span>}</Row>
                {editing === 'who' ? (
                  <div className="grid gap-2 border-b border-[var(--cream-16)] py-3">
                    <label className="sr-only" htmlFor="bk-name">{t('court.yourName')}</label>
                    <input id="bk-name" autoComplete="name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t('court.yourName')} aria-invalid={err.name || undefined}
                      className="h-11 rounded-[10px] border border-[var(--cream-16)] bg-ink/40 px-3 text-[16px] placeholder:text-[var(--cream-40)] focus:border-ball focus:outline-none aria-[invalid]:border-ball" />
                    <label className="sr-only" htmlFor="bk-phone">{t('court.yourPhone')}</label>
                    <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder={t('court.yourPhone')} aria-invalid={err.phone || undefined}
                      className="h-11 rounded-[10px] border border-[var(--cream-16)] bg-ink/40 px-3 text-[16px] placeholder:text-[var(--cream-40)] focus:border-ball focus:outline-none aria-[invalid]:border-ball" />
                    {(err.name || err.phone) && <p className="text-[13px] text-cream">{err.name ? t('court.errName') : t('court.errPhone')}</p>}
                  </div>
                ) : (
                  <Row label={t('court.name')} action={<LinkBtn onClick={() => { setDraft(contact); setEditing('who'); }}>{t('court.edit')}</LinkBtn>}>{contact.name} · {maskPhone(contact.phone)}</Row>
                )}
              </div>

              {contact.name && editing !== 'who' && (
                <p className="mt-3 flex items-center gap-2 text-[13px] text-[var(--cream-64)]"><span className="text-free">✓</span>{t('court.saved')}</p>
              )}
              {msg && <p role="alert" className="mt-3 rounded-[10px] bg-ball/15 px-3 py-2 text-[14px]">{msg}</p>}
              <Button size="lg" arrow className="mt-5 w-full" onClick={confirm} disabled={busy}>{busy ? t('court.holding') : t('court.confirm')}</Button>
              {!contact.name && <p className="mt-3 text-center text-[13px] text-[var(--cream-64)]">{t('court.firstTime')}</p>}
            </div>
          )}
        </GlassPanel>

        {/* ‹ › selector */}
        {court && n > 0 && (
          <div className="flex flex-col gap-2 max-md:mt-[30vh] md:fixed md:bottom-8 md:left-[var(--gutter)]">
            <p className="t-label hidden md:block">{t('court.hint')}</p>
            <div className="glass flex w-full items-center gap-3 rounded-full p-2 md:w-auto">
              <button onClick={() => step(-1)} aria-label="Cancha anterior" disabled={n < 2} className="grid size-12 place-items-center rounded-full border border-[var(--cream-16)] text-cream transition-colors hover:bg-white/8 disabled:opacity-40"><Chevron dir="l" /></button>
              <div className="min-w-0 flex-1 px-1 md:min-w-[230px]">
                <div className="flex items-baseline gap-3">
                  <span className="whitespace-nowrap font-serif text-[26px] leading-none">{court.name[lang]}</span>
                  <span className="t-label truncate text-[10px]"><span className="max-md:hidden">{t('court.otherCourt')} · </span>{t('court.ofFree', { i: courtIdx + 1, n })}</span>
                </div>
                <div className="mt-1.5 flex gap-1" aria-hidden>
                  {assigned!.free.map((c, i) => <i key={c.id} className={`h-[3px] rounded-full transition-all duration-[220ms] ${i === courtIdx ? 'w-5 bg-ball' : 'w-1.5 bg-white/30'}`} />)}
                </div>
              </div>
              <button onClick={() => step(1)} aria-label="Siguiente cancha" disabled={n < 2} className="grid size-12 place-items-center rounded-full bg-cream text-ink transition-transform hover:scale-105 disabled:opacity-40"><Chevron dir="r" /></button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** Day + time chips. Times with no free court are disabled. */
function WhenPicker({ current, onPick }: { current: Slot; onPick: (a: api.Assigned) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const days = useMemo(() => Array.from({ length: CLUB.daysAhead }, (_, i) => { const d = new Date(); d.setDate(d.getDate() + i); return dayISO(d); }), []);
  const [day, setDay] = useState(current.day);
  const [data, setData] = useState<{ slots: Slot[]; taken: TakenRange[] } | null>(null);
  useEffect(() => { let ok = true; setData(null); void api.daySlots(day).then((d) => ok && setData(d)); return () => { ok = false; }; }, [day]);
  const now = Date.now() + 20 * 60000;

  return (
    <div className="anim-fade border-b border-[var(--cream-16)] py-3" role="group" aria-label={t('court.pickDay')}>
      <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-2">
        {days.map((d) => (
          <button key={d} onClick={() => setDay(d)} aria-pressed={d === day}
            className={`t-data h-9 shrink-0 rounded-full px-3 text-[14px] transition-colors ${d === day ? 'bg-cream text-ink' : 'border border-[var(--cream-16)] text-cream hover:border-cream'}`}>{dayLabel(d, lang, t)}</button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-1.5" aria-label={t('court.pickTime')}>
        {!data && Array.from({ length: 8 }, (_, i) => <span key={i} className="h-9 animate-pulse rounded-[10px] bg-white/5" />)}
        {data?.slots.map((s) => {
          const free = freeCourtsAt(COURTS, s, data.taken);
          const past = Date.parse(s.startISO) < now;
          const on = s.startISO === current.startISO;
          return (
            <button key={s.start} disabled={!free.length || past} aria-pressed={on}
              onClick={() => onPick({ slot: s, court: free[0], free })}
              className={`t-data h-9 rounded-[10px] text-[15px] transition-colors disabled:opacity-30 ${on ? 'bg-ball text-ink' : 'border border-[var(--cream-16)] hover:border-cream'}`}>{s.start}</button>
          );
        })}
      </div>
    </div>
  );
}
