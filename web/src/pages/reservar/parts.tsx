import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { COURTS, courtKind } from '../../content/courts';
import { useStore } from '../../app/store';
import { COURT_PHOTO, PHOTO_POS } from '../../three/shots';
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
      {b.poster && <img src="/photo/aerial-top.webp" alt="" className="size-full object-cover" />}
    </div>
  );
}

/** The real club beside the desk: full height on a computer, a band on a phone. A new court fades in over the last one. */
export function PhotoSide({ src, children }: { src: string; children?: ReactNode }) {
  return (
    <div className="photo-side relative h-[232px] overflow-hidden text-white md:h-[280px] lg:fixed lg:inset-y-0 lg:left-0 lg:h-auto lg:w-[25vw]">
      <PhotoStack src={src} />
      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/40 to-transparent px-5 pb-4 pt-16 lg:px-[clamp(20px,2.2vw,40px)] lg:pb-8 short:lg:pb-4">{children}</div>
    </div>
  );
}
function PhotoStack({ src }: { src: string }) {
  const last = useRef(src), under = useRef(src);
  if (last.current !== src) { under.current = last.current; last.current = src; }
  return <><img src={under.current} alt="" style={{ objectPosition: PHOTO_POS[under.current] }} className="absolute inset-0 size-full object-cover" /><img key={src} src={src} alt="" style={{ objectPosition: PHOTO_POS[src] }} className="photo-in absolute inset-0 size-full object-cover" /></>;
}

export function Legend({ b, className = '' }: { b: Booking; className?: string }) {
  const key = [['bg-[#3f6653]', 'desk.free'], ['bg-[#cbc9b8]', 'desk.taken'], ['bg-[#c4562b]', 'desk.yours']] as const;
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-[13px] text-[var(--cream-64)] ${className}`}>
      {key.map(([c, k]) => <span key={k} className="flex items-center gap-2"><i aria-hidden className={`h-3.5 w-2 rounded-[1px] ${c}`} />{b.t(k)}</span>)}
      <span>{b.t('desk.only9')}</span>
    </div>
  );
}

/** The court by name: for the keyboard, and for devices without 3D. */
export function CourtSelect({ b, className = '' }: { b: Booking; className?: string }) {
  return (
    <span className={`relative block ${className}`}>
      <select aria-label={b.t('book.court')} value={b.n ?? ''} onChange={(e) => b.setN(e.target.value ? Number(e.target.value) : null)}
        className="w-full cursor-pointer appearance-none truncate bg-transparent pr-6 outline-none [&>option]:bg-panel [&>option]:text-cream">
        <option value="">{b.t(b.poster ? 'book.pick' : 'desk.onMap')}</option>
        {COURTS.map((c) => <option key={c.n} value={c.n}>{c.name[b.lang]}{c.singles ? ' · 1v1' : ''}{b.free && !b.free.includes(c.n) ? ` · ${b.t('book.busy')}` : ''}</option>)}
      </select>
      <svg aria-hidden className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" strokeWidth="1.2"><path d="m1 1 4 4 4-4" /></svg>
    </span>
  );
}

export function Days({ b, className, item }: { b: Booking; className: string; item: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickDay')} className={className}>
      {b.days.map((d) => (
        <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className={`desk-opt flex flex-col items-center justify-center ${item}`}>
          <span className="text-[12px] leading-4 opacity-75">{b.weekday(d)}</span>
          <span className="text-[17px] leading-6 tabular-nums">{b.dayNum(d)}</span>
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
    <button className={`desk-cta ${className}`} disabled={!b.ok} onClick={() => b.setDetails(true)}>
      {b.court && !b.ok ? b.t('court.pickTime') : b.t('desk.continue')}
    </button>
  );
}

export const Notice = ({ b }: { b: Booking }) => (b.msg ? <p role="alert" className="mt-4 border-l-2 border-ball pl-3 text-[14px]">{b.msg}</p> : null);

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
        <form noValidate onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className="flex min-h-full flex-col px-7 py-7 sm:px-10 sm:py-9 short:!py-3">
          <button type="button" onClick={() => b.setDetails(false)} className="-ml-1 self-start px-1 py-2 text-[14px] text-[var(--cream-64)] hover:text-cream">← {t('desk.back')}</button>
          <img src={COURT_PHOTO[court.n]} alt="" style={{ objectPosition: PHOTO_POS[COURT_PHOTO[court.n]]?.replace('50%', '78%') }} className="mt-4 h-[148px] w-full rounded object-cover [@media(max-height:640px)]:hidden" />
          <h2 className="desk-title mt-6 text-[34px] short:mt-0 short:text-[26px]">{court.name[b.lang]}</h2>
          <dl className="mt-4 short:mt-1">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-[var(--cream-16)] py-3 short:py-1"><dt className="text-[var(--cream-64)]">{k}</dt><dd className="text-right">{v}</dd></div>)}
          </dl>
          <label className="mt-7 block short:mt-3 text-[13px] text-[var(--cream-64)]">{t('book.name')}
            <input id="bk-name" autoComplete="name" value={b.who.name} aria-invalid={b.err.name || undefined} onChange={(e) => b.setWho({ name: e.target.value })} className="desk-field text-cream" />
          </label>
          <label className="mt-5 block short:mt-2 text-[13px] text-[var(--cream-64)]">{t('court.yourPhone')}
            <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" value={b.who.phone} aria-invalid={b.err.phone || undefined} onChange={(e) => b.setWho({ phone: e.target.value })} className="desk-field text-cream" />
          </label>
          {(b.err.name || b.err.phone) && <p role="alert" className="mt-3 text-[14px]">{b.err.name ? t('court.errName') : t('court.errPhone')}</p>}
          <div className="mt-auto pt-8 short:pt-4">
            <button type="submit" className="desk-cta w-full" disabled={b.busy}>{b.busy ? t('court.holding') : t('court.confirm')}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
