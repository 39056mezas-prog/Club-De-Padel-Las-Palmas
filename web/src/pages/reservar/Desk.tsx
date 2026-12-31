import { useRef, useState } from 'react';
import { CLUB } from '../../content/club';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPhoto } from './CourtPhoto';
import { MapBox } from './MapBox';
import { Events, Matches, Tabs, type View } from './Tabs';
import { Continue, Courts, Days, Hours, Length, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The booking desk, after the owner's picture (December 30, 2026): the chosen court fills the screen, and the day and
    the hour lie on one piece of dark glass at the bottom, as round buttons with no icons. One orange button goes on. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  const free = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('book');
  return (
    <div className="desk">
      <div className="px-2.5 lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(286px,22vw,340px)] lg:gap-x-[clamp(24px,3vw,56px)] lg:px-[clamp(24px,3.2vw,60px)] lg:pb-7 lg:pt-[104px] short:!pb-3 short:!pt-[76px]">
        <section className="flex min-h-[max(700px,100dvh)] flex-col pb-2.5 pt-[88px] sm:mx-auto sm:max-w-[640px] lg:mx-0 lg:min-h-0 lg:max-w-none lg:p-0">
          <header className="on-photo relative z-10 px-2.5 lg:px-0">
            <h1 className="font-title text-[clamp(23px,6.6vw,27px)] leading-tight tracking-[-.01em] lg:text-[clamp(32px,2.9vw,44px)] short:!text-[26px]">{CLUB.name}</h1>
            <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={`${P} mt-1 inline-block py-1 text-[14px] leading-snug underline-offset-4 hover:underline lg:text-[16px] short:!mt-0 short:!text-[14px]`}>{CLUB.address}</a>
          </header>
          <div ref={free} className="min-h-[90px] flex-1" />
          {court && (
            <div className="relative z-10 flex items-center justify-between gap-3 px-2.5 pb-3 lg:justify-start lg:gap-5 lg:px-0 lg:pb-4 short:!pb-2">
              <p aria-live="polite" className="on-photo court-title whitespace-nowrap font-title text-[34px] leading-none lg:text-[clamp(38px,3.4vw,52px)] short:!text-[30px]">{court.name[b.lang]}</p>
              <button onClick={() => void b.tour()} className={`${P} glass-pill h-10 whitespace-nowrap px-4 text-[14px] font-medium lg:h-11 lg:px-5 lg:text-[15px]`}>{t('book.tour')}</button>
            </div>
          )}
          <div className={`${P} desk-panel rounded-[32px] px-5 pt-2.5 ${view === 'book' ? 'pb-[90px]' : 'pb-2'} lg:px-7 lg:pb-6 lg:pt-3 lg:max-xl:px-5 short:!px-3 short:!pb-3 short:!pt-1`}>
            <Tabs b={b} view={view} onView={setView} />
            <div id="desk-view" role="tabpanel" aria-labelledby={`tab-${view}`}>
              {view === 'matches' && <Matches b={b} />}
              {view === 'events' && <Events b={b} />}
              {view === 'book' && (
                <>
                  <div className="lg:mt-4 lg:flex lg:items-center lg:justify-between lg:gap-4 short:!mt-2">
                    <Days b={b} className="mt-3 grid grid-cols-[repeat(7,minmax(0,40px))] justify-between sm:grid-cols-[repeat(7,52px)] lg:mt-0 lg:grid-cols-[repeat(7,clamp(42px,3.6vw,52px))] lg:justify-start lg:gap-3 lg:max-xl:gap-2 short:!grid-cols-[repeat(7,44px)]" />
                    <Length b={b} />
                  </div>
                  <Hours b={b} />
                  <Courts b={b} />
                  <Notice b={b} />
                </>
              )}
            </div>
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
      {!b.wide && view === 'book' && (
        <div className="fixed inset-x-[30px] bottom-[max(28px,env(safe-area-inset-bottom))] z-30 mx-auto max-w-[600px]">
          <Continue b={b} className={`${P} w-full !text-[17px] shadow-[0_14px_34px_-12px_rgb(0_0_0/.8)]`} />
        </div>
      )}
      {/* last, so the free space it measures is already on the page */}
      <CourtPhoto n={b.n ?? 1} free={free} />
    </div>
  );
}
