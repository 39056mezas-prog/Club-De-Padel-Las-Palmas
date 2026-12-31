import { useRef } from 'react';
import { courtKind } from '../../content/courts';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPhoto } from './CourtPhoto';
import { CourtPicker } from './CourtPicker';
import { MapBox } from './MapBox';
import { Continue, Days, Hours, Notice, Summary } from './parts';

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
          <div className="relative z-10 px-2.5 lg:px-0">
            {b.wide ? court && <p className="on-photo court-title font-title text-[clamp(48px,4.6vw,72px)] leading-none short:!text-[34px]">{court.name[b.lang]}</p>
              : <div className={P}><CourtPicker b={b} title /></div>}
            {court && (
              <div className="mt-4 flex gap-2.5 short:mt-2.5">
                <button onClick={() => void b.tour()} className={`${P} glass-pill h-11 whitespace-nowrap px-5 text-[15px] font-medium`}>{t('book.tour')}</button>
                <span className="glass-pill hidden h-11 items-center px-5 text-[15px] lg:flex">{courtKind(court, b.lang)}</span>
              </div>
            )}
          </div>
          <div ref={free} className="min-h-[90px] flex-1" />
          <div className={`${P} desk-panel rounded-[32px] px-3 pb-[84px] pt-5 sm:px-5 lg:w-fit lg:p-5 short:!p-3`}>
            <div className="flex items-baseline justify-between gap-4 px-1.5">
              <h1 className="font-title text-[26px] leading-tight tracking-[-.01em] lg:text-[32px] short:!text-[22px]">{t('book.title')}</h1>
              <p className="whitespace-nowrap text-[14px]">{t('book.hour')}</p>
            </div>
            <Days b={b} className="mt-3.5 grid grid-cols-7 gap-1.5 sm:w-fit sm:grid-cols-[repeat(7,66px)] sm:gap-2.5 lg:grid-cols-[repeat(7,clamp(50px,4.5vw,64px))] short:mt-2 short:!grid-cols-[repeat(7,46px)]" />
            <Hours b={b} className="mt-3 grid grid-cols-5 gap-x-3 gap-y-2.5 sm:w-fit sm:grid-cols-[repeat(5,66px)] sm:gap-2.5 lg:mt-3 lg:flex lg:flex-wrap lg:max-xl:gap-1.5 short:!mt-2" item="aspect-square w-full max-w-[60px] justify-self-center text-[17px] sm:max-w-none lg:w-[clamp(50px,4.5vw,64px)] lg:text-[clamp(16px,1.4vw,20px)] short:!w-[46px] short:!text-[15px]" />
            <Notice b={b} />
          </div>
        </section>
        <section className="mx-auto flex min-w-0 max-w-[640px] flex-col justify-between gap-4 lg:mx-0 lg:w-full short:gap-2">
          <MapBox b={b} />
          {b.wide && <Summary b={b} className={P} />}
        </section>
      </div>
      <div className="mt-2.5 px-2.5 pb-[96px] lg:mt-0 lg:px-[clamp(24px,3.2vw,60px)] lg:pb-10">
        <ClubLinks className={`${P} desk-panel mx-auto w-full max-w-[640px] rounded-[32px] p-5 lg:max-w-none lg:p-10`} />
      </div>
      {!b.wide && (
        <div className="fixed inset-x-5 bottom-[max(22px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[600px]">
          <Continue b={b} className={`${P} !min-h-[56px] w-full !text-[18px] shadow-[0_14px_34px_-12px_rgb(0_0_0/.8)]`} />
        </div>
      )}
      {/* last, so the free space it measures is already on the page */}
      <CourtPhoto n={b.n ?? 1} free={free} />
    </div>
  );
}
