import { useEffect, useLayoutEffect, useRef } from 'react';
import { COURTS, courtKind } from '../../content/courts';
import { useStore } from '../../app/store';
import { COURT_PHOTO, PHOTO_POS } from '../../three/shots';
import { Icon } from '../../ui/Icon';
import type { Booking } from './useBooking';

/** A place in the layout for the 3D map. The one shared canvas is moved exactly over it and scrolls with the page. */
export function MapSlot({ b, className = '' }: { b: Booking; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const setMapSlot = useStore((s) => s.setMapSlot);
  useLayoutEffect(() => {
    if (b.poster) return;
    const put = () => {
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: Math.round(r.left + scrollX), top: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height) }; };
      const sheet = el.current!.closest('[data-sheet]');
      setMapSlot({ ...box(el.current!), sheet: sheet && box(sheet) });
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(el.current!); ro.observe(document.getElementById('main')!);
    addEventListener('resize', put);
    return () => { ro.disconnect(); removeEventListener('resize', put); setMapSlot(null); };
  }, [b.poster, setMapSlot]);
  return (
    <div ref={el} className={`pointer-events-none relative ${className}`}>
      {b.poster && <img src="/photo/aerial-top.webp" alt="" className="size-full rounded-3xl object-cover" />}
    </div>
  );
}

export function Legend({ b, className = '' }: { b: Booking; className?: string }) {
  const key = [['bg-[#17573f]', 'desk.free'], ['bg-[#b4b3aa]', 'desk.taken'], ['bg-[#e2700f]', 'desk.yours']] as const;
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[13px] short:gap-x-4 short:text-[12px] text-[var(--cream-64)] ${className}`}>
      {key.map(([c, k]) => <span key={k} className="flex items-center gap-2"><i aria-hidden className={`size-3.5 rounded-[4px] ${c}`} />{b.t(k)}</span>)}
      <span className="short:hidden">{b.t('desk.only9')}</span>
    </div>
  );
}

/** The court by name: for the keyboard, and for devices without 3D. */
export function CourtSelect({ b, className = '' }: { b: Booking; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      <select aria-label={b.t('book.court')} value={b.n ?? ''} onChange={(e) => b.setN(e.target.value ? Number(e.target.value) : null)}
        className="w-full cursor-pointer appearance-none truncate bg-transparent py-1 pr-6 outline-none [&>option]:bg-panel [&>option]:text-cream">
        {b.n === null && <option value="">{b.t(b.poster ? 'book.pick' : 'desk.onMap')}</option>}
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
        <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className="day flex flex-col items-center gap-2 rounded-2xl py-0.5 short:gap-0.5">
          <span className="text-[13px] leading-4 text-[var(--cream-64)]">{b.weekday(d)}</span>
          <span className="grid size-11 place-items-center rounded-full text-[20px] tabular-nums lg:size-14 lg:text-[23px] short:!size-10 short:!text-[17px]">{b.dayNum(d)}</span>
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
export function Continue({ b, className = '' }: { b: Booking; className?: string }) {
  return (
    <button className={`desk-cta ${className}`} disabled={!b.ok} onClick={b.next}>
      {b.court && !b.ok ? b.t('court.pickTime') : b.t('desk.continue')}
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
      <label className={`block text-[13px] text-[var(--cream-64)] ${tight ? '' : 'mt-5 short:mt-2'}`}><span className={tight ? 'short:sr-only' : ''}>{t('court.yourPhone')}</span>
        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder={tight ? t('info.whatsapp') : undefined} value={b.who.phone} aria-invalid={b.err.phone || undefined} onChange={(e) => b.setWho({ phone: e.target.value })} className="desk-field text-cream" />
      </label>
      {(b.err.name || b.err.phone) && <p role="alert" className="col-span-2 mt-3 text-[14px] text-[#a8330f] short:mt-1 short:text-[12px]">{b.err.name ? t('court.errName') : t('court.errPhone')}</p>}
    </>
  );
}

/** Under the map: the booking so far, and the last step. */
export function Summary({ b, className = '' }: { b: Booking; className?: string }) {
  const { t, court } = b;
  return (
    <form noValidate aria-label={t('desk.yourBooking')} onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className={className}>
      <div className="flex items-end justify-between gap-6 short:items-center">
        <div className="min-w-0">
          <h2 className="text-[13px] text-[var(--cream-64)] short:sr-only">{t('desk.yourBooking')}</h2>
          <CourtSelect b={b} className="-mb-1 font-title text-[28px] short:mb-0 short:text-[21px]" />
        </div>
        <p className="shrink-0 text-right text-[15px] leading-6 short:text-[13px] short:leading-5">{b.shortDay(b.day)}<br /><span className={b.ok ? 'font-semibold tabular-nums' : 'text-[var(--cream-64)]'}>{b.ok && b.slot ? `${b.slot.start} – ${b.end}` : court && courtKind(court, b.lang)}</span></p>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-3 short:mt-2"><Who b={b} tight /></div>
      <button type="submit" disabled={!b.ok || b.busy} className="desk-cta mt-5 w-full gap-3 lg:min-h-[56px] short:mt-2.5 short:!min-h-11">{b.busy ? t('court.holding') : b.ok ? t('court.confirm') : t('court.pickTime')}{b.ok && !b.busy && <Icon name="next" size={18} />}</button>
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
