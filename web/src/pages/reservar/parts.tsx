import { useEffect, useLayoutEffect, useRef } from 'react';
import { courtKind } from '../../content/courts';
import { useStore } from '../../app/store';
import { courtPhoto, photoPos } from '../../content/courtPhotos';
import { Icon } from '../../ui/Icon';
import { CourtPicker } from './CourtPicker';
import type { Booking } from './useBooking';

/** A place in the layout for the 3D map. The one shared canvas is moved exactly over it and scrolls with the page. */
export function MapSlot({ b, className = '' }: { b: Booking; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const setMapSlot = useStore((s) => s.setMapSlot);
  useLayoutEffect(() => {
    if (b.poster) return;
    const put = () => {
      const box = (e: Element) => { const r = e.getBoundingClientRect(); return { left: Math.round(r.left + scrollX), top: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height) }; };
      setMapSlot(box(el.current!));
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

export function Legend({ b, className = '' }: { b: Booking; className?: string }) {
  const key = [['bg-[#17573f]', 'desk.free'], ['bg-[#b4b3aa]', 'desk.taken'], ['bg-[#e2700f]', 'desk.yours']] as const;
  return (
    <div className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[13px] lg:gap-x-3 lg:gap-y-1 short:text-[12px] text-[var(--cream-64)] ${className}`}>
      {key.map(([c, k]) => <span key={k} className="flex items-center gap-2 lg:gap-1.5"><i aria-hidden className={`size-3.5 rounded-[4px] ${c}`} />{b.t(k)}</span>)}
    </div>
  );
}

export function Days({ b, className }: { b: Booking; className: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickDay')} className={className}>
      {b.days.map((d) => (
        <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className="glass-dot flex aspect-square flex-col items-center justify-center">
          <span className="text-[11px] leading-[13px] lg:text-[12px]">{b.weekday(d)}</span>
          <span className="font-title text-[20px] leading-[21px] lining-nums tabular-nums lg:text-[25px] lg:leading-[26px] short:!text-[20px] short:!leading-[20px]">{b.dayNum(d)}</span>
        </button>
      ))}
    </div>
  );
}

export function Hours({ b, className, item }: { b: Booking; className: string; item: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickTime')} className={className}>
      {!b.ready && Array.from({ length: 10 }, (_, i) => <span key={i} className={`${item} glass-dot animate-pulse`} />)}
      {b.ready?.slots.map((s) => {
        const ok = b.open(s);
        return <button key={s.start} disabled={!ok} aria-pressed={ok && s.start === b.start} onClick={() => b.setStart(s.start)} className={`glass-dot font-title lining-nums tabular-nums ${item}`}>{s.start}</button>;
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

export const Notice = ({ b }: { b: Booking }) => (b.msg ? <p role="alert" className="glass-pill mt-3 w-fit px-5 py-2.5 text-[14px]">{b.msg}</p> : null);

/** The two things the club needs to know. `float`: each field is its own piece of glass over the photo. */
function Who({ b, float }: { b: Booking; float?: boolean }) {
  const { t } = b;
  const box = float ? 'glass-pill flex h-[54px] flex-col justify-center px-6 short:h-11' : 'block text-[13px] text-[var(--cream-64)]';
  const label = float ? 'text-[12px] leading-4 short:sr-only' : '', field = float ? 'pill-field' : 'desk-field text-cream';
  return (
    <>
      <label className={`${box} ${float ? '' : 'mt-7 short:mt-3'}`}><span className={label}>{t('book.name')}</span>
        <input id="bk-name" autoComplete="name" placeholder={float ? t('book.name') : undefined} value={b.who.name} aria-invalid={b.err.name || undefined} onChange={(e) => b.setWho({ name: e.target.value })} className={field} />
      </label>
      <label className={`${box} ${float ? '' : 'mt-5 short:mt-2'}`}><span className={label}>{t('court.yourPhone')}</span>
        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder={float ? t('info.whatsapp') : undefined} value={b.who.phone} aria-invalid={b.err.phone || undefined} onChange={(e) => b.setWho({ phone: e.target.value })} className={field} />
      </label>
      {(b.err.name || b.err.phone) && <p role="alert" className={`text-[14px] text-[#8f2a0b] ${float ? 'glass-pill px-6 py-2 font-medium' : 'mt-3'}`}>{b.err.name ? t('court.errName') : t('court.errPhone')}</p>}
    </>
  );
}

/** Under the map: the booking so far, and the last step. */
export function Summary({ b, className = '' }: { b: Booking; className?: string }) {
  const { t } = b;
  return (
    <form noValidate aria-label={t('desk.yourBooking')} onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className={`grid grid-cols-[minmax(0,1fr)] gap-2.5 short:gap-1.5 ${className}`}>
      <CourtPicker b={b} />
      <Who b={b} float />
      <button type="submit" disabled={!b.ok || b.busy} className="desk-cta desk-cta-float w-full gap-3 lg:min-h-[54px] short:!min-h-11">{b.busy ? t('court.holding') : b.ok ? t('court.confirm') : t('court.pickTime')}{b.ok && !b.busy && <Icon name="next" size={18} />}</button>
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
          <img src={courtPhoto(court.n).src} alt="" style={{ objectPosition: photoPos(court.n) }} className="mt-4 h-[148px] w-full rounded-[20px] object-cover [@media(max-height:640px)]:hidden" />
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
