import { CLUB } from '../../content/club';
import { useEffect, useLayoutEffect, useRef } from 'react';
import { COURTS, courtKind, courtPrice } from '../../content/courts';
import { useStore } from '../../app/store';
import { courtPhoto, photoPos } from '../../content/courtPhotos';
import { prefersReducedMotion } from '../../ui/motion';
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

/** Every court with its price for the chosen length: a row to slide on a phone, all nine at once on a computer. */
export function Courts({ b }: { b: Booking }) {
  const row = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = row.current!, on = el.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [b.n]);
  return (
    <div ref={row} role="group" aria-label={b.t('book.pick')} className="court-row relative -mx-5 mt-3 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:mt-4 lg:grid lg:grid-cols-9 lg:gap-1.5 lg:overflow-visible lg:px-0 lg:![mask-image:none] lg:![-webkit-mask-image:none] short:!mt-2">
      {COURTS.map((c) => {
        const price = courtPrice(c, b.minutes), busy = !price || (!!b.free && !b.free.includes(c.n));
        return (
          <button key={c.n} data-court={c.n} aria-pressed={c.n === b.n} onClick={() => b.setN(c.n)} className={`glass-dot flex h-[52px] shrink-0 flex-col items-center justify-center whitespace-nowrap px-4 lg:px-0 lg:max-xl:rounded-[18px] short:!h-10 ${busy && c.n !== b.n ? '!text-[var(--cream-64)]' : ''}`}>
            <span className="font-title text-[17px] leading-[19px] lining-nums lg:max-xl:text-[13px] short:!text-[15px] short:!leading-4">{c.name[b.lang]}</span>
            <span className="text-[13px] leading-4 tabular-nums lg:max-xl:text-[12px] short:!text-[12px] short:!leading-[14px]">{!price ? <><span className="lg:max-xl:sr-only">{b.t('book.only')} </span>{CLUB.durations.find((m) => courtPrice(c, m))} min</> : busy ? b.t('desk.taken') : <>{c.singles && <span className="lg:max-xl:hidden">{courtKind(c, b.lang)} · </span>}${price}</>}</span>
          </button>
        );
      })}
    </div>
  );
}

export function Days({ b, className }: { b: Booking; className: string }) {
  return (
    <div role="group" aria-label={b.t('court.pickDay')} className={className}>
      {b.days.map((d) => (
        <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className="glass-dot glass-day flex aspect-square flex-col items-center justify-center">
          <span className="text-[11px] leading-[12px] lg:leading-[13px]">{b.weekday(d)}</span>
          <span className="font-title text-[18px] leading-[18px] lining-nums tabular-nums lg:text-[21px] lg:leading-[22px] short:!text-[20px] short:!leading-[20px]">{b.dayNum(d)}</span>
        </button>
      ))}
    </div>
  );
}

/** How long the game is, in minutes. */
export function Length({ b }: { b: Booking }) {
  return (
    <div role="group" aria-label={b.t('book.length')} className="mt-3 grid grid-cols-3 gap-2 lg:mt-0 lg:flex">
      {CLUB.durations.map((m) => (
        <button key={m} aria-pressed={m === b.minutes} onClick={() => b.setMinutes(m)} className="glass-dot h-9 whitespace-nowrap font-title text-[16px] leading-none lining-nums tabular-nums lg:h-10 lg:px-4 lg:max-xl:px-2.5 lg:max-xl:text-[14px]">{m} min</button>
      ))}
    </div>
  );
}

/** A start every half hour, in two rows: the hour above, its half hour below. It slides on a phone. */
export function Hours({ b }: { b: Booking }) {
  const row = useRef<HTMLDivElement>(null);
  const slots = b.ready?.slots, focus = b.start ?? slots?.find((s) => b.open(s))?.start;
  useEffect(() => {
    const el = row.current!, on = focus && el.querySelector<HTMLElement>(`[data-start="${focus}"]`);
    if (on) el.scrollTo({ left: on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
  }, [focus, b.day, !slots]); // eslint-disable-line react-hooks/exhaustive-deps
  const dot = 'glass-dot aspect-square w-full text-[15px] lg:max-xl:w-11 short:!w-10 short:!text-[13px]';
  const hourOf = (start: string) => Number(start.slice(0, 2)), first = slots?.length ? hourOf(slots[0].start) : 0;
  return (
    <div ref={row} role="group" aria-label={b.t('court.pickTime')}
      className="court-row relative -mx-5 mt-3 grid auto-cols-[46px] grid-flow-col grid-rows-2 gap-2 overflow-x-auto px-5 lg:mx-0 lg:mt-5 lg:gap-1.5 lg:overflow-visible lg:px-0 lg:![mask-image:none] lg:![-webkit-mask-image:none] lg:max-xl:flex lg:max-xl:flex-wrap xl:auto-cols-[minmax(0,54px)] short:!mt-2 short:!flex short:!flex-wrap short:!gap-1">
      {!slots && Array.from({ length: 20 }, (_, i) => <span key={i} className={`${dot} animate-pulse`} />)}
      {slots?.map((s) => {
        const ok = b.open(s);
        return <button key={s.start} data-start={s.start} disabled={!ok} aria-pressed={ok && s.start === b.start} onClick={() => b.setStart(s.start)} style={{ gridRow: s.start.endsWith(':30') ? 2 : 1, gridColumn: hourOf(s.start) - first + 1 }} className={`${dot} font-title lining-nums tabular-nums`}>{s.start}</button>;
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

export const Notice = ({ b }: { b: Booking }) => (b.msg ? <p role="alert" className="mt-3 text-[14px] text-[var(--desk-err)]">{b.msg}</p> : null);

/** The two things the club needs to know. `float`: each field is its own piece of glass over the photo. */
function Who({ b, float }: { b: Booking; float?: boolean }) {
  const { t } = b;
  const box = float ? 'field-pill flex h-[50px] flex-col justify-center px-6 short:h-11' : 'block text-[13px] text-[var(--cream-64)]';
  const label = float ? 'text-[12px] leading-4 short:sr-only' : '', field = float ? 'pill-field' : 'desk-field text-cream';
  return (
    <>
      <label className={`${box} ${float ? '' : 'mt-8 short:mt-3'}`}><span className={label}>{t('book.name')}</span>
        <input id="bk-name" autoComplete="name" placeholder={float ? t('book.name') : undefined} value={b.who.name} aria-invalid={b.err.name || undefined} onChange={(e) => b.setWho({ name: e.target.value })} className={field} />
      </label>
      <label className={`${box} ${float ? '' : 'mt-6 short:mt-2'}`}><span className={label}>{t('court.yourPhone')}</span>
        <input id="bk-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder={float ? t('info.whatsapp') : undefined} value={b.who.phone} aria-invalid={b.err.phone || undefined} onChange={(e) => b.setWho({ phone: e.target.value })} className={field} />
      </label>
      {(b.err.name || b.err.phone) && <p role="alert" className={`text-[14px] text-[var(--desk-err)] ${float ? 'px-2 font-medium' : 'mt-3'}`}>{b.err.name ? t('court.errName') : t('court.errPhone')}</p>}
    </>
  );
}

/** Under the map: the booking so far, and the last step. */
export function Summary({ b, className = '' }: { b: Booking; className?: string }) {
  const { t, court } = b, price = court && courtPrice(court, b.minutes);
  return (
    <form noValidate aria-label={t('desk.yourBooking')} onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className={`desk-panel grid grid-cols-[minmax(0,1fr)] gap-3.5 rounded-[34px] p-5 lg:max-xl:p-4 short:gap-1.5 short:p-2 ${className}`}>
      <div className="px-2 pt-1">
        <p className="flex items-baseline justify-between gap-3 font-title text-[22px] leading-7 lining-nums short:text-[18px] short:leading-5"><span>{court ? court.name[b.lang] : t('book.pick')}</span>{price && <span>${price} MXN</span>}</p>
        <p className="text-[14px] tabular-nums">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
      </div>
      <Who b={b} float />
      <button type="submit" disabled={!b.ok || b.busy} className="desk-cta w-full lg:min-h-[50px] short:!min-h-11">{b.busy ? t('court.holding') : b.ok ? t('court.confirm') : t('court.pickTime')}</button>
    </form>
  );
}

/** Step two, on its own sheet: what you chose, who you are, confirm. */
export function Details({ b }: { b: Booking }) {
  const ref = useRef<HTMLDialogElement>(null);
  const show = b.details && b.ok;
  useEffect(() => { const d = ref.current!; if (show && !d.open) d.showModal(); if (!show && d.open) d.close(); }, [show]);
  const { t, court } = b;
  const price = court && courtPrice(court, b.minutes);
  const rows = court && b.slot ? [
    [t('court.day'), b.longDay(b.day)], [t('court.time'), `${b.slot.start} – ${b.end} · ${b.minutes} min`],
    [t('arrive.kind'), courtKind(court, b.lang)], [t('court.price'), price ? `$${price} MXN` : t('court.priceTbd')],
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
