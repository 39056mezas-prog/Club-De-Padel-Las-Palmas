import { useEffect, useLayoutEffect, useRef } from 'react';
import { COURTS, courtKind } from '../../content/courts';
import { useStore } from '../../app/store';
import { COURT_PHOTO, PHOTO_POS } from '../../three/shots';
import { Icon, type IconName } from '../../ui/Icon';
import type { Booking } from './useBooking';

/** A place in the layout for the 3D map. The one shared canvas is moved exactly over it and scrolls with the page. */
export function MapSlot({ b, className = '' }: { b: Booking; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const setMapSlot = useStore((s) => s.setMapSlot);
  useLayoutEffect(() => {
    if (b.poster) return;
    const put = () => {
      const r = el.current!.getBoundingClientRect();
      setMapSlot({ left: Math.round(r.left + scrollX), top: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height) });
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el.current!); ro.observe(document.getElementById('main')!);
    addEventListener('resize', put);
    return () => { ro.disconnect(); removeEventListener('resize', put); setMapSlot(null); };
  }, [b.poster, setMapSlot]);
  return (
    <div ref={el} className={`pointer-events-none relative ${className}`}>
      {b.poster && <div className="glass-light absolute inset-0 px-4 pb-14 pt-20"><img src="/photo/aerial-top.webp" alt="" className="size-full rounded-2xl object-cover" /></div>}
    </div>
  );
}

export function Legend({ b, className = '' }: { b: Booking; className?: string }) {
  const key = [['bg-[#17573f]', 'desk.free'], ['bg-[#b4b3aa]', 'desk.taken'], ['bg-[#e2700f]', 'desk.yours']] as const;
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-1.5 text-[13px] short:gap-x-4 short:gap-y-0.5 short:text-[12px] text-[var(--cream-64)] ${className}`}>
      {key.map(([c, k]) => <span key={k} className="flex items-center gap-2"><i aria-hidden className={`size-[18px] rounded-[5px] short:size-3.5 short:rounded-[4px] ${c}`} />{b.t(k)}</span>)}
      <span className="flex items-center gap-2 xl:border-l xl:border-[var(--cream-16)] xl:pl-6"><Icon name="person" size={18} />{b.t('desk.only9')}</span>
    </div>
  );
}

/** The court by name: for the keyboard, and for devices without 3D. */
export function CourtSelect({ b, className = '' }: { b: Booking; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      <select aria-label={b.t('book.court')} value={b.n ?? ''} onChange={(e) => b.setN(e.target.value ? Number(e.target.value) : null)}
        className="w-full cursor-pointer appearance-none truncate bg-transparent py-1 pr-6 outline-none [&>option]:bg-panel [&>option]:text-cream">
        <option value="">{b.t(b.poster ? 'book.pick' : 'desk.onMap')}</option>
        {COURTS.map((c) => <option key={c.n} value={c.n}>{c.name[b.lang]}{c.singles ? ' · 1v1' : ''}{b.free && !b.free.includes(c.n) ? ` · ${b.t('book.busy')}` : ''}</option>)}
      </select>
      <svg aria-hidden className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="m1 1 4 4 4-4" /></svg>
    </span>
  );
}

export function Days({ b, className }: { b: Booking; className: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickDay')} className={className}>
      {b.days.map((d) => (
        <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className="day flex flex-col items-center gap-1 rounded-2xl py-0.5 short:gap-0">
          <span className="text-[12px] leading-4 text-[var(--cream-64)]">{b.weekday(d)}</span>
          <span className="grid size-10 place-items-center rounded-full text-[18px] tabular-nums short:size-8 short:text-[16px] xl:size-12 xl:text-[21px]">{b.dayNum(d)}</span>
        </button>
      ))}
    </div>
  );
}

export function Hours({ b, className, item }: { b: Booking; className: string; item: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickTime')} className={className}>
      {!b.ready && Array.from({ length: 10 }, (_, i) => <span key={i} className={`${item} animate-pulse rounded bg-[var(--cream-16)] opacity-40`} />)}
      {b.ready?.slots.map((s) => {
        const ok = b.open(s);
        return <button key={s.start} disabled={!ok} aria-pressed={ok && s.start === b.start} onClick={() => b.setStart(s.start)} className={`desk-opt tabular-nums ${item}`}>{s.start}</button>;
      })}
    </div>
  );
}

/** One button. It stays quiet until court and hour are chosen. */
export function Continue({ b, className = '', icon }: { b: Booking; className?: string; icon?: boolean }) {
  return (
    <button className={`desk-cta gap-3 ${className}`} disabled={!b.ok} onClick={b.next}>
      {icon && <Icon name="check" size={22} />}{b.court && !b.ok ? b.t('court.pickTime') : b.t('desk.continue')}
    </button>
  );
}

export const Notice = ({ b }: { b: Booking }) => (b.msg ? <p role="alert" className="mt-4 border-l-2 border-ball pl-3 text-[14px]">{b.msg}</p> : null);

/** The two things the club needs to know. */
function Who({ b, tight }: { b: Booking; tight?: boolean }) {
  const { t } = b;
  return (
    <>
      <label className={`block text-[13px] text-[var(--cream-64)] ${tight ? '' : 'mt-7 short:mt-3'}`}><span className={tight ? 'short:sr-only' : ''}>{t('book.name')}</span>
        <input id="bk-name" autoComplete="name" placeholder={tight ? t('book.name') : undefined} value={b.who.name} aria-invalid={b.err.name || undefined} onChange={(e) => b.setWho({ name: e.target.value })} className="desk-field text-cream" />
      </label>
      <label className={`block text-[13px] text-[var(--cream-64)] ${tight ? 'mt-3 short:mt-1.5' : 'mt-5 short:mt-2'}`}><span className={tight ? 'short:sr-only' : ''}>{t('court.yourPhone')}</span>
        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder={tight ? t('court.yourPhone') : undefined} value={b.who.phone} aria-invalid={b.err.phone || undefined} onChange={(e) => b.setWho({ phone: e.target.value })} className="desk-field text-cream" />
      </label>
      {(b.err.name || b.err.phone) && <p role="alert" className="mt-3 text-[14px] short:mt-1 short:text-[12px]">{b.err.name ? t('court.errName') : t('court.errPhone')}</p>}
    </>
  );
}

/** The third card: the booking so far, and the last step. */
export function Summary({ b, className = '' }: { b: Booking; className?: string }) {
  const { t, court } = b;
  const line = (icon: IconName, text: string, set: boolean) => <p className={`flex items-center gap-3 text-[15px] short:text-[13px] ${set ? '' : 'text-[var(--cream-64)]'}`}><Icon name={icon} />{text}</p>;
  return (
    <form noValidate aria-label={t('desk.yourBooking')} onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className={`glass-light flex flex-col overflow-hidden ${className}`}>
      <div className="ticket-top flex h-[104px] items-center px-6 short:h-11 short:px-4"><h2 className="desk-title text-[24px] text-white short:text-[17px]">{t('desk.yourBooking')}</h2></div>
      <div className="ticket-body flex flex-1 flex-col p-5 xl:p-6 short:!p-3.5">
        <div className="flex items-start justify-between gap-3">
          <p><span className="desk-title block text-[21px] short:text-[17px]">{court ? court.name[b.lang] : t('book.pick')}</span><span className="text-[14px] text-[var(--cream-64)] short:hidden">{court ? courtKind(court, b.lang) : t('desk.onMap')}</span></p>
          <svg aria-hidden viewBox="0 0 76 100" className={`h-[92px] w-auto shrink-0 transition-opacity duration-300 short:hidden ${court ? '' : 'opacity-30'}`}><path d="M18 4 72 7 58 94 4 90z" fill="#0e3b2b" /><path d="M18 2 72 5 58 91 4 87z" fill="#1b6448" /><path d="m21 6 47 2.4-12.8 78.4L8.200 83.200zM18.600 19.500l47.400 2.800M10.600 69.500l47.400 3.200M14.600 44.800l47.400 3M42.300 21 34.300 71" fill="none" stroke="#fff" strokeWidth="1.1" opacity=".9" /></svg>
        </div>
        <hr className="my-4 border-[var(--cream-16)] short:my-2" />
        <div className="grid gap-3 short:gap-1">
          {line('calendar', b.longDay(b.day), true)}
          {line('clock', b.ok && b.slot ? `${b.slot.start} – ${b.end} (90 min)` : t('court.pickTime'), b.ok)}
        </div>
        <div className="mt-4 short:mt-2"><Who b={b} tight /></div>
        <button type="submit" disabled={!b.ok || b.busy} className="desk-cta desk-cta-soft mt-auto w-full gap-3 !px-4 short:!min-h-10">{b.busy ? t('court.holding') : t('court.confirm')}<Icon name="next" size={18} /></button>
      </div>
    </form>
  );
}

/** Step two, on its own sheet: what you chose, who you are, confirm. */
export function Details({ b }: { b: Booking }) {
  const ref = useRef<HTMLDialogElement>(null);
  const show = b.details && b.ok;
  useEffect(() => { const d = ref.current!; if (show && !d.open) d.showModal(); if (!show && d.open) d.close(); }, [show]);
  const { t, court } = b;
  const rows = court && b.slot ? [
    [t('court.day'), b.longDay(b.day)], [t('court.time'), `${b.slot.start} – ${b.end}`],
    [t('arrive.kind'), courtKind(court, b.lang)], [t('court.price'), court.price ? `$${court.price} MXN` : t('court.priceTbd')],
  ] : [];
  return (
    <dialog ref={ref} aria-label={t('desk.yourBooking')} onClose={() => b.setDetails(false)} onClick={(e) => { if (e.target === ref.current) b.setDetails(false); }} className="desk desk-dialog pointer-events-auto">
      {show && court && (
        <form noValidate onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className="flex min-h-full flex-col px-6 py-5 sm:px-8 sm:py-7 short:!py-3">
          <button type="button" onClick={() => b.setDetails(false)} className="-ml-1 self-start px-1 py-2 text-[14px] text-[var(--cream-64)] hover:text-cream">← {t('desk.back')}</button>
          <img src={COURT_PHOTO[court.n]} alt="" style={{ objectPosition: PHOTO_POS[COURT_PHOTO[court.n]]?.replace('50%', '78%') }} className="mt-4 h-[148px] w-full rounded-[20px] object-cover [@media(max-height:640px)]:hidden" />
          <h2 className="desk-title mt-6 text-[34px] short:mt-0 short:text-[26px]">{court.name[b.lang]}</h2>
          <dl className="mt-4 short:mt-1">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-[var(--cream-16)] py-3 short:py-1"><dt className="text-[var(--cream-64)]">{k}</dt><dd className="text-right">{v}</dd></div>)}
          </dl>
          <Who b={b} />
          <div className="mt-auto pt-8 short:pt-4">
            <button type="submit" className="desk-cta w-full" disabled={b.busy}>{b.busy ? t('court.holding') : t('court.confirm')}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
