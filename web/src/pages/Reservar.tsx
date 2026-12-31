import { useEffect } from 'react';
import { useMeta } from '../lib/seo';
import { courtKind } from '../content/courts';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { courtPhoto, photoPos } from '../content/courtPhotos';
import { useBooking, type Booking } from './reservar/useBooking';
import { Details } from './reservar/parts';
import { Desk } from './reservar/Desk';

/** 02 · Reservar: choose a court, a day and an hour in any order; a second sheet takes the name and confirms. */
export default function Reservar() {
  useMeta('book');
  const b = useBooking();
  const setStop = useStore((s) => s.setStop);
  const arrived = b.arrived && !!b.court;
  useEffect(() => { setStop('map'); }, [setStop]);
  useBackdrop(courtPhoto(b.court?.n).src, { dim: arrived ? 0.35 : 0, pos: photoPos(b.court?.n) });
  if (arrived) return <Arrived b={b} />;
  return <section className="relative min-h-dvh"><Desk b={b} /><Details b={b} /></section>;
}

/** The walk ends here: the court's own photo and the choice so far. */
function Arrived({ b }: { b: Booking }) {
  const { t, lang } = b, court = b.court!;
  const back = () => b.setArrived(false);
  return (
    <section className="desk pointer-events-auto relative flex min-h-dvh items-end justify-center px-5 pb-5 pt-24 md:justify-start md:pl-[50%] md:pr-0">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-b from-black/40 via-transparent to-black/30" />
      <div className="desk-panel anim-rise relative w-full max-w-[404px] px-7 pb-7 pt-8">
        <img src="/img/logo-mark.webp" alt="" className="h-[68px] w-auto" />
        <p className="mt-4 text-center text-[16px]">{t('arrive.kicker')}</p>
        <h1 className="mt-2 text-center font-title text-[34px] leading-tight">{court.name[lang]}</h1>
        <dl className="mt-6">
          {[[t('court.day'), b.shortDay(b.day)], [t('court.time'), b.ok ? b.start : t('arrive.noTime')], [t('arrive.kind'), courtKind(court, lang)]].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-[var(--cream-16)] py-[10px] last:border-0"><dt className="t-tag">{k}</dt><dd className="text-[15px] font-medium">{v}</dd></div>
          ))}
        </dl>
        <button className="desk-cta mt-5 w-full" onClick={() => { back(); if (b.ok) b.next(); }}>{b.ok ? t('desk.continue') : t('court.pickTime')}</button>
        <button className="glass-pill mt-3 h-12 w-full text-[15px] font-medium" onClick={back}>{t('arrive.back')}</button>
      </div>
    </section>
  );
}
