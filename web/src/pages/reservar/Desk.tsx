import { useRef } from 'react';
import { courtKind } from '../../content/courts';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPhoto } from './CourtPhoto';
import { MapBox } from './MapBox';
import { Continue, Courts, Days, Hours, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The booking desk, after the owner's picture (December 30, 2026): the chosen court fills the screen, and the day and
    the hour lie on one piece of dark glass at the bottom, as round buttons with no icons. One orange button goes on. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  const free = useRef<HTMLDivElement>(null);
  return (
    <div className="desk">
      <div className="px-2.5 lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(286px,22vw,340px)] lg:gap-x-[clamp(24px,3vw,56px)] lg:px-[clamp(24px,3.2vw,60px)] lg:pb-7 lg:pt-[104px] short:!pb-3 short:!pt-[76px]">
        <section className="flex min-h-[max(600px,100dvh)] flex-col pb-2.5 pt-[88px] sm:mx-auto sm:max-w-[640px] lg:mx-0 lg:min-h-0 lg:max-w-none lg:p-0">
          <div className="relative z-10 flex items-start justify-between gap-3 px-2.5 lg:block lg:px-0">
            {court && <p aria-live="polite" className="on-photo court-title whitespace-nowrap font-title text-[clamp(38px,11.3vw,44px)] leading-none lg:text-[clamp(48px,4.6vw,72px)] short:!text-[34px]">{court.name[b.lang]}</p>}
            {court && (
              <div className="mt-1 flex gap-2.5 lg:mt-4 short:!mt-2.5">
                <button onClick={() => void b.tour()} className={`${P} glass-pill h-10 whitespace-nowrap px-4 text-[14px] font-medium lg:h-11 lg:px-5 lg:text-[15px]`}>{t('book.tour')}</button>
                <span className="glass-pill hidden h-11 items-center px-5 text-[15px] lg:flex">{courtKind(court, b.lang)}</span>
              </div>
            )}
          </div>
          <div ref={free} className="min-h-[90px] flex-1" />
          <div className={`${P} desk-panel rounded-[32px] px-5 pb-[90px] pt-5 lg:w-fit lg:p-7 lg:max-xl:p-5 short:!p-3`}>
            <div className="flex items-baseline justify-between gap-4">
              <h1 className="font-title text-[23px] leading-tight tracking-[-.01em] lg:text-[30px] short:!text-[22px]">{t('book.title')}</h1>
              <p className="whitespace-nowrap text-[14px]">{b.wide || !court ? t('book.hour') : `${courtKind(court, b.lang)} · 90 min`}</p>
            </div>
            {!b.wide && <Courts b={b} className="-mx-5 mt-4 px-5" />}
            <Days b={b} className="mt-4 grid grid-cols-[repeat(7,minmax(0,40px))] justify-between sm:grid-cols-[repeat(7,52px)] lg:mt-5 lg:grid-cols-[repeat(7,clamp(44px,3.7vw,54px))] lg:justify-start lg:gap-3.5 lg:max-xl:gap-2.5 short:mt-2 short:!grid-cols-[repeat(7,46px)]" />
            <Hours b={b} className="mt-4 grid grid-cols-[repeat(5,48px)] justify-between gap-y-2.5 sm:grid-cols-[repeat(5,56px)] lg:flex lg:flex-wrap lg:justify-start lg:gap-3.5 lg:max-xl:gap-2.5 short:!mt-2" item="aspect-square w-full text-[15px] lg:w-[clamp(44px,3.7vw,54px)] lg:text-[clamp(14px,1.18vw,17px)] short:!w-[46px] short:!text-[15px]" />
            <Notice b={b} />
          </div>
        </section>
        <section className="mx-auto flex min-w-0 max-w-[640px] flex-col justify-between gap-4 lg:mx-0 lg:w-full short:gap-2">
          <MapBox b={b} />
          {b.wide && <Summary b={b} className={P} />}
        </section>
      </div>
      <div className="mt-2.5 px-2.5 pb-[96px] lg:mt-0 lg:px-[clamp(24px,3.2vw,60px)] lg:pb-10">
        <ClubLinks className={`${P} desk-panel mx-auto w-full max-w-[640px] rounded-[32px] p-5 [&_h2]:!font-title max-md:[&_h2]:text-[23px] lg:max-w-none lg:p-10`} />
      </div>
      {!b.wide && (
        <div className="fixed inset-x-[30px] bottom-[max(28px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[600px]">
          <Continue b={b} className={`${P} w-full !text-[17px] shadow-[0_14px_34px_-12px_rgb(0_0_0/.8)]`} />
        </div>
      )}
      {/* last, so the free space it measures is already on the page */}
      <CourtPhoto n={b.n ?? 1} free={free} />
    </div>
  );
}
