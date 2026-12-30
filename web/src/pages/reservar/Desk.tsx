import { useRef } from 'react';
import { courtKind } from '../../content/courts';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPhoto } from './CourtPhoto';
import { CourtPicker } from './CourtPicker';
import { MapBox } from './MapBox';
import { Continue, Days, Hours, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The booking desk. The chosen court fills the screen, sharp and uncovered, and everything else floats on it in small
    pieces of glass: round days and hours at the bottom left, the map and the booking on the right. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  const free = useRef<HTMLDivElement>(null);
  return (
    <div className="desk">
      <div className="px-4 lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(276px,22vw,330px)] lg:gap-x-[clamp(24px,3vw,56px)] lg:px-[clamp(24px,3.2vw,60px)] lg:pb-7 lg:pt-[104px] short:!pb-3 short:!pt-[76px]">
        <section className="flex min-h-[max(600px,calc(100dvh-96px))] flex-col pb-4 pt-[84px] sm:mx-auto sm:max-w-[640px] lg:mx-0 lg:min-h-0 lg:max-w-none lg:p-0">
          <div className="on-photo flex items-center justify-between gap-4 lg:block">
            {court && <p><span className="block font-title text-[40px] leading-none tracking-[-.015em] lg:text-[clamp(48px,4.6vw,72px)] short:!text-[34px]">{court.name[b.lang]}</span></p>}
            {court && <button onClick={() => void b.tour()} className={`${P} glass-pill inline-flex h-11 items-center gap-2.5 whitespace-nowrap px-5 text-[14px] font-medium lg:mt-5 lg:text-[15px] short:!mt-3`}><svg aria-hidden width="10" height="12" viewBox="0 0 9 11" fill="currentColor"><path d="M0 0v11l9-5.5z" /></svg>{t('book.tour')}</button>}
            {court && <span className="glass-pill ml-2.5 hidden h-11 items-center px-5 align-top text-[15px] lg:mt-5 lg:inline-flex short:!mt-3">{courtKind(court, b.lang)}</span>}
          </div>
          <div ref={free} className="min-h-[90px] flex-1" />
          <div className="on-photo flex items-center justify-between gap-4 lg:justify-start lg:gap-4">
            <h1 className="font-title text-[27px] leading-tight tracking-[-.01em] lg:text-[34px] short:!text-[24px]">{t('book.title')}</h1>
            <p className="glass-pill flex h-8 items-center px-3.5 text-[13px]">{t('book.hour')}</p>
          </div>
          <Days b={b} className={`${P} mt-3 grid grid-cols-7 gap-1.5 sm:w-fit sm:grid-cols-[repeat(7,66px)] sm:gap-2.5 lg:grid-cols-[repeat(7,clamp(52px,4.7vw,66px))] short:mt-2 short:!grid-cols-[repeat(7,48px)]`} />
          <Hours b={b} className={`${P} mt-3 grid grid-cols-6 gap-2 sm:grid-cols-[repeat(8,66px)] sm:gap-2.5 lg:mt-3.5 lg:flex lg:flex-wrap short:!mt-2`} item="aspect-square text-[clamp(14px,4.3vw,18px)] lg:w-[clamp(52px,4.7vw,66px)] lg:text-[clamp(17px,1.45vw,20px)] short:!w-12 short:!text-[16px]" />
          <Notice b={b} />
        </section>
        <section className="mx-auto flex min-w-0 max-w-[640px] flex-col justify-between gap-4 lg:mx-0 lg:w-full short:gap-2">
          <MapBox b={b} />
          {b.wide && <Summary b={b} className={P} />}
        </section>
      </div>
      <div className="mt-4 px-4 pb-[120px] lg:mt-0 lg:px-[clamp(24px,3.2vw,60px)] lg:pb-10">
        <ClubLinks className={`${P} mx-auto w-full max-w-[640px] rounded-[26px] bg-white p-5 lg:max-w-none lg:p-10`} />
      </div>
      <div className={`${P} glass-light fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-[640px] items-center gap-4 !rounded-[26px] py-2.5 pl-5 pr-2.5 lg:hidden`}>
        <div className="min-w-0 flex-1">
          <CourtPicker b={b} bar />
          <p className="-mt-1.5 truncate pb-1 text-[13px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
        </div>
        <Continue b={b} className="!px-6" />
      </div>
      {/* last, so the free space it measures is already on the page */}
      <CourtPhoto n={b.n ?? 1} free={free} />
    </div>
  );
}
