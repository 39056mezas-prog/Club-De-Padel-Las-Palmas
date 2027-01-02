import { CLUB } from '../../content/club';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { COURTS, courtKind, courtPrice } from '../../content/courts';
import { useStore } from '../../app/store';
import { courtPhoto, photoPos } from '../../content/courtPhotos';
import { prefersReducedMotion } from '../../ui/motion';
import { Link } from '../../ui/SiteLink';
import type { PayExample } from '../PagoEjemplo';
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
    <div className={`flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5 text-[12px] lg:gap-x-3 lg:gap-y-1 lg:text-[11px] text-[var(--cream-64)] ${className}`}>
      {key.map(([c, k]) => <span key={k} className="flex items-center gap-2 lg:gap-1.5"><i aria-hidden className={`size-2.5 rounded-[3px] ${c}`} />{b.t(k)}</span>)}
    </div>
  );
}

/* the small line icons of the owner's picture, one beside each label */
const ICONS = {
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM12 7.2V12l3 2',
  calendar: 'M5 5h14a1.5 1.5 0 0 1 1.5 1.5v12A1.5 1.5 0 0 1 19 20H5a1.5 1.5 0 0 1-1.5-1.5v-12A1.5 1.5 0 0 1 5 5ZM3.5 9.5h17M8 3v4M16 3v4M8 13h.01M12 13h.01M16 13h.01M8 16.5h.01M12 16.5h.01M16 16.5h.01',
  court: 'M4 4h16v16H4zM4 12h16M4 8h16M4 16h16M12 8v8',
  next: 'm9 5 7 7-7 7', prev: 'm15 5-7 7 7 7',
};
export const Icon = ({ d, size = 18, className = '' }: { d: keyof typeof ICONS; size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={ICONS[d]} /></svg>
);

const Label = ({ id, icon, children }: { id: string; icon: keyof typeof ICONS; children: React.ReactNode }) => (
  <p id={id} className="flex items-center gap-2 text-[12px] leading-4 text-[var(--cream-64)]"><Icon d={icon} size={14} />{children}</p>
);

const smooth = () => (prefersReducedMotion() ? 'auto' as const : 'smooth' as const);

/** A labelled row that slides on a phone, with arrows so nobody misses what lies further; on a computer everything shows at once. */
function Slider({ b, id, icon, label, to, className, children }: { b: Booking; id: string; icon: keyof typeof ICONS; label: string; to: unknown; className: string; children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState({ start: true, end: true });
  const look = () => { const el = row.current; if (el) setAt({ start: el.scrollLeft < 8, end: el.scrollLeft + el.clientWidth > el.scrollWidth - 8 }); };
  useEffect(() => {
    const el = row.current!, on = el.querySelector<HTMLElement>('[data-show]');
    if (on) {
      const page = on.closest<HTMLElement>('[data-page]') ?? on;
      el.scrollTo({ left: page === on ? on.offsetLeft - (el.clientWidth - on.offsetWidth) / 2 : page.offsetLeft - 16, behavior: smooth() });
    }
    look();
  }, [to]);
  useEffect(() => { addEventListener('resize', look); return () => removeEventListener('resize', look); }, []);
  const go = (k: number) => row.current!.scrollBy({ left: k * (row.current!.clientWidth - 16), behavior: smooth() });
  const arrow = 'grid size-9 place-items-center rounded-full disabled:opacity-30';
  return (
    <div className="mt-5 lg:mt-7 short:!mt-2.5">
      <div className="flex items-center justify-between">
        <Label id={id} icon={icon}>{label}</Label>
        {!(at.start && at.end) && (
          <div className="-my-2.5 -mr-2 flex">
            <button aria-label={`${label}: ${b.t('events.prev')}`} disabled={at.start} onClick={() => go(-1)} className={arrow}><Icon d="prev" size={17} /></button>
            <button aria-label={`${label}: ${b.t('events.next')}`} disabled={at.end} onClick={() => go(1)} className={arrow}><Icon d="next" size={17} /></button>
          </div>
        )}
      </div>
      <div ref={row} role="group" aria-labelledby={id} onScroll={look} className={`no-scrollbar relative -mx-4 mt-1.5 flex snap-x snap-mandatory scroll-px-4 overflow-x-auto px-4 py-1 short:!mt-0.5 ${className}`}>{children}</div>
    </div>
  );
}

/** Every court with its price for the chosen length: three at a time on a phone, all nine at once on a computer. */
export function Courts({ b }: { b: Booking }) {
  return (
    <Slider b={b} id="pick-court" icon="court" label={b.t('book.pick')} to={b.n} className="gap-2.5 lg:mx-0 lg:grid lg:grid-cols-9 lg:gap-2 lg:overflow-visible lg:px-0">
      {COURTS.map((c) => {
        const price = courtPrice(c, b.minutes), busy = !price || (!!b.free && !b.free.includes(c.n)), on = c.n === b.n;
        return (
          <button key={c.n} data-court={c.n} data-show={on || undefined} aria-pressed={on} onClick={() => b.setN(c.n)} className={`pick flex h-[42px] w-[calc((100%-40px)/4)] shrink-0 snap-start flex-col items-center justify-center whitespace-nowrap rounded-[12px] lg:w-auto short:!h-9 ${busy && !on ? 'pick-off' : ''}`}>
            <span className="text-[12px] leading-[15px] lg:max-xl:text-[11.5px]">{c.name[b.lang]}</span>
            <span className="text-[11px] leading-[14px] tabular-nums">{!price ? <><span className="sr-only">{b.t('book.only')} </span>{CLUB.durations.find((m) => courtPrice(c, m))} min</> : busy ? b.t('desk.taken') : <>{c.singles && <span className="lg:max-xl:hidden">{courtKind(c, b.lang)} </span>}${price}</>}</span>
          </button>
        );
      })}
    </Slider>
  );
}

export function Days({ b }: { b: Booking }) {
  return (
    <div className="mt-5 lg:mt-0">
      <Label id="pick-day" icon="calendar">{b.t('book.pickDate')}</Label>
      <div role="group" aria-labelledby="pick-day" className="mt-2.5 grid grid-cols-7 gap-2 lg:grid-cols-[repeat(7,36px)] xl:grid-cols-[repeat(7,42px)] short:!mt-1.5">
        {b.days.map((d) => (
          <button key={d} aria-pressed={d === b.day} onClick={() => b.setDay(d)} className="pick pick-day flex h-[42px] flex-col items-center justify-center rounded-[12px] short:!h-9">
            <span className="text-[11px] leading-[13px] opacity-80">{b.weekday(d)}</span>
            <span className="text-[14px] font-medium leading-[17px] tabular-nums">{b.dayNum(d)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** How long the game is, in minutes. */
export function Length({ b }: { b: Booking }) {
  return (
    <div>
      <Label id="pick-length" icon="clock">{b.t('book.length')}</Label>
      <div role="group" aria-labelledby="pick-length" className="mt-2.5 grid max-w-[280px] grid-cols-3 gap-2.5 lg:grid-cols-[repeat(3,66px)] lg:gap-2 lg:pt-[5px] short:!mt-1.5 short:!pt-0.5">
        {CLUB.durations.map((m) => (
          <button key={m} aria-pressed={m === b.minutes} onClick={() => b.setMinutes(m)} className="pick h-8 whitespace-nowrap rounded-full text-[13px] tabular-nums">{m} min</button>
        ))}
      </div>
    </div>
  );
}

/* hours on one page, the rest one tap away: three rows of five on a phone, as in the owner's picture; two of eight on a computer */
const PAGE = 15, PAGE_WIDE = 16;

/** A start every half hour, in order. */
export function Hours({ b }: { b: Booking }) {
  const size = b.wide ? PAGE_WIDE : PAGE;
  const slots = b.ready?.slots, focus = b.start ?? slots?.find((s) => b.open(s))?.start;
  const pages = slots ? Array.from({ length: Math.ceil(slots.length / size) }, (_, i) => slots.slice(i * size, (i + 1) * size)) : [null];
  const pill = 'pick h-7 rounded-full text-[12.5px] tabular-nums lg:h-[30px] short:!h-[26px]';
  return (
    <Slider b={b} id="pick-hour" icon="clock" label={b.t('book.pickTime')} to={`${focus} ${b.day} ${pages.length} ${!slots}`} className="gap-4">
      {pages.map((page, i) => (
        <div key={i} data-page className="grid w-full shrink-0 snap-start auto-rows-min grid-cols-5 gap-x-2.5 gap-y-2 lg:grid-cols-8 lg:gap-x-2 lg:gap-y-2.5 short:!gap-y-1.5">
          {page ? page.map((s) => {
            const ok = b.open(s);
            return <button key={s.start} data-start={s.start} data-show={s.start === focus || undefined} disabled={!ok} aria-pressed={ok && s.start === b.start} onClick={() => b.setStart(s.start)} className={pill}>{s.start}</button>;
          }) : Array.from({ length: size }, (_, k) => <span key={k} className={`${pill} animate-pulse`} />)}
        </div>
      ))}
    </Slider>
  );
}

/** One button. It stays quiet until court and hour are chosen. */
export function Continue({ b, className = '' }: { b: Booking; className?: string }) {
  return (
    <button className={`desk-cta ${className}`} disabled={!b.ok} onClick={b.next}>
      {b.court && !b.ok ? b.t('court.pickTime') : <>{b.t('desk.continue')}<svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="ml-2.5"><path d="M4 12h16M14 6l6 6-6 6" /></svg></>}
    </button>
  );
}

export const Notice = ({ b }: { b: Booking }) => (b.msg ? <p role="alert" className="mt-3 text-[14px] text-[var(--desk-err)]">{b.msg}</p> : null);

/** The two things the club needs to know. `float`: each field is its own piece of glass over the photo. */
function Who({ b, float }: { b: Booking; float?: boolean }) {
  const { t } = b;
  const box = float ? 'field-pill flex h-[44px] flex-col justify-center px-5 short:h-10' : 'block text-[13px] text-[var(--cream-64)]';
  const label = float ? 'text-[11px] leading-[14px] opacity-75 short:sr-only' : '', field = float ? 'pill-field' : 'desk-field text-cream';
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

/** Payment is at the club for now; the link shows how paying online will work. */
function PayNote({ b, className = '' }: { b: Booking; className?: string }) {
  const setContact = useStore((s) => s.setContact);
  const state: PayExample | undefined = b.court && b.slot && b.ok ? { court: b.court.n, slot: b.slot } : undefined;
  return <p className={`text-center text-[12.5px] leading-snug text-[var(--cream-64)] ${className}`}>{b.t('payExample.atClub')} <Link to="/reservar/pago" state={state} onClick={() => setContact(b.who)} className="inline-block py-1.5 text-cream underline underline-offset-4">{b.t('payExample.see')}</Link></p>;
}

/** Under the map: the booking so far, and the last step. */
export function Summary({ b, className = '' }: { b: Booking; className?: string }) {
  const { t, court } = b, price = court && courtPrice(court, b.minutes);
  return (
    <form noValidate aria-label={t('desk.yourBooking')} onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className={`desk-panel grid grid-cols-[minmax(0,1fr)] gap-3.5 rounded-[24px] p-5 short:gap-1.5 short:p-2 ${className}`}>
      <div className="px-1 pb-1.5 short:pb-0">
        <p className="flex items-baseline justify-between gap-3 text-[15px] font-medium leading-6 tabular-nums short:leading-5"><span>{court ? court.name[b.lang] : t('book.pick')}</span>{price && <span>${price} MXN</span>}</p>
        <p className="text-[12.5px] tabular-nums text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
      </div>
      <Who b={b} float />
      <button type="submit" disabled={!b.ok || b.busy} className="desk-cta w-full !min-h-[40px] !text-[14px]">{b.busy ? t('court.holding') : b.ok ? t('court.confirm') : t('court.pickTime')}</button>
      <PayNote b={b} className="short:hidden" />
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
        <form noValidate onSubmit={(e) => { e.preventDefault(); void b.confirm(); }} className="flex min-h-full flex-col px-7 py-5 sm:px-9 sm:py-8 short:!py-3">
          <button type="button" onClick={() => b.setDetails(false)} className="-ml-1 self-start px-1 py-2 text-[14px] text-[var(--cream-64)] hover:text-cream">← {t('desk.back')}</button>
          <img src={courtPhoto(court.n).src} alt="" style={{ objectPosition: photoPos(court.n) }} className="mt-4 h-[132px] w-full rounded-[18px] object-cover [@media(max-height:640px)]:hidden" />
          <h2 className="desk-title mt-8 text-[26px] short:mt-0 short:text-[22px]">{court.name[b.lang]}</h2>
          <dl className="mt-4 short:mt-1">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-6 border-b border-[var(--cream-16)] py-3 text-[14px] short:py-1"><dt className="text-[var(--cream-64)]">{k}</dt><dd className="text-right">{v}</dd></div>)}
          </dl>
          <Who b={b} />
          <div className="mt-auto pt-8 short:pt-4">
            <button type="submit" className="desk-cta w-full" disabled={b.busy}>{b.busy ? t('court.holding') : t('court.confirm')}</button>
            <PayNote b={b} className="mt-3 short:mt-1" />
          </div>
        </form>
      )}
    </dialog>
  );
}
