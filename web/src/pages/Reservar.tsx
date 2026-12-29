import { useEffect } from 'react';
import { useSearchParams } from 'react-router';
import { useMeta } from '../lib/seo';
import { courtKind } from '../content/courts';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { COURT_PHOTO } from '../three/shots';
import { useBooking, type Booking } from './reservar/useBooking';
import { Details } from './reservar/parts';
import { Airline, HotelBar, Night, Resort, Timetable } from './reservar/layouts';

const LAYOUTS = { a: [Resort, 'light'], b: [Airline, 'light'], c: [Night, 'dark'], d: [HotelBar, 'light'], e: [Timetable, 'dark'] } as const;

/** 02 · Reservar: choose a court, a day and an hour in any order; a second sheet takes the name and confirms. */
export default function Reservar() {
  useMeta('book');
  const b = useBooking();
  const setStop = useStore((s) => s.setStop);
  const [q] = useSearchParams();
  const [Layout, tone] = LAYOUTS[(q.get('v') ?? 'a') as keyof typeof LAYOUTS] ?? LAYOUTS.a;
  const arrived = b.arrived && !!b.court;
  useEffect(() => { setStop('map'); }, [setStop]);
  useBackdrop(arrived ? COURT_PHOTO[b.court!.n] : null, { dim: 0.35 });
  useEffect(() => {
    if (arrived) return;
    document.documentElement.dataset.tone = tone;
    return () => { delete document.documentElement.dataset.tone; };
  }, [tone, arrived]);
  if (arrived) return <Arrived b={b} />;
  return <section className="relative min-h-dvh"><Layout b={b} /><Details b={b} /></section>;
}

/** The walk ends here: the court's own photo and the choice so far. */
function Arrived({ b }: { b: Booking }) {
  const { t, lang } = b, court = b.court!;
  const back = () => b.setArrived(false);
  return (
    <section className="pointer-events-auto relative flex min-h-dvh items-end justify-center px-5 pt-24 md:justify-start md:pl-[50%] md:pr-0">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-b from-ink/60 via-transparent to-ink/50" />
      <div className="arrive-card anim-rise relative w-full max-w-[404px] px-7 pb-8 pt-9">
        <img src="/img/logo-mark.webp" alt="" className="h-[68px] w-auto" />
        <p className="mt-4 text-center text-[16px]">{t('arrive.kicker')}</p>
        <h1 className="mt-2 text-center font-title text-[34px] leading-tight">{court.name[lang]}</h1>
        <dl className="mt-6">
          {[[t('court.day'), b.shortDay(b.day)], [t('court.time'), b.ok ? b.start : t('arrive.noTime')], [t('arrive.kind'), courtKind(court, lang)]].map(([k, v]) => (
            <div key={k} className="flex items-center justify-between border-b border-[var(--cream-16)] py-[10px] last:border-0"><dt className="t-tag">{k}</dt><dd className="text-[15px] font-medium">{v}</dd></div>
          ))}
        </dl>
        <button className="btn-cta mt-5 h-[50px] w-full" onClick={() => { back(); b.setDetails(b.ok); }}>{b.ok ? t('desk.continue') : t('court.pickTime')}</button>
        <button className="btn-line mt-2 h-[46px] w-full" onClick={back}>{t('arrive.back')}</button>
      </div>
    </section>
  );
}
