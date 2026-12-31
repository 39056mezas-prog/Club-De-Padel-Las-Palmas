import { useRef, useState } from 'react';
import { CLUB } from '../../content/club';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPhoto } from './CourtPhoto';
import { MapBox } from './MapBox';
import { Events, Matches, Tabs, type View } from './Tabs';
import { Continue, Courts, Days, Hours, Length, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The booking desk, as close as possible to the owner's picture of December 31, 2026: the court from the air on top with
    the club, the address and the court's name, and under it one solid dark sheet: tabs, length, day, hour, court, Continue.
    The serif is only for the club's and the court's name; everything you tap is sans serif on solid pills. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  const free = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>('book');
  return (
    <div className="desk">
      <div className="lg:grid lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_clamp(286px,22vw,340px)] lg:gap-x-[clamp(24px,3vw,56px)] lg:px-[clamp(24px,3.2vw,60px)] lg:pb-7 lg:pt-[96px] short:!pb-3 short:!pt-[74px]">
        <section className="flex min-h-[max(780px,100dvh)] flex-col pt-[74px] lg:min-h-0 lg:p-0">
          <header className="on-photo relative z-10 px-6 lg:px-0">
            <h1 className="font-title text-[clamp(23px,6.9vw,28px)] leading-tight tracking-[-.01em] lg:text-[clamp(32px,2.9vw,44px)] short:!text-[26px]">{CLUB.name}</h1>
            <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={`${P} mt-1 flex w-fit max-w-[336px] items-start gap-3 py-1 text-[14px] leading-[1.3] underline-offset-4 hover:underline lg:max-w-none lg:items-center lg:text-[16px] short:!mt-0 short:!text-[14px]`}>
              <svg aria-hidden width="15" height="20" viewBox="0 0 15 20" fill="currentColor" className="mt-0.5 shrink-0 lg:mt-0"><path fillRule="evenodd" d="M7.5 0A7.4 7.4 0 0 0 0 7.4C0 12.6 7.5 20 7.5 20S15 12.6 15 7.4A7.4 7.4 0 0 0 7.5 0Zm0 10a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4Z" /></svg>
              {CLUB.address}
            </a>
          </header>
          <div ref={free} className="min-h-[84px] flex-1" />
          {court && (
            <div className="relative z-10 flex items-center justify-between gap-3 px-5 pb-3 lg:justify-start lg:gap-6 lg:px-0 lg:pb-4 short:!pb-2">
              <p aria-live="polite" className="on-photo court-title whitespace-nowrap font-title text-[33px] leading-none lg:text-[clamp(38px,3.4vw,52px)] short:!text-[30px]">{court.name[b.lang]}</p>
              <button onClick={() => void b.tour()} className={`${P} dark-pill flex h-9 items-center gap-2.5 whitespace-nowrap px-4 text-[14px] font-medium lg:h-11 lg:px-5 lg:text-[15px]`}>
                <svg aria-hidden width="10" height="12" viewBox="0 0 10 12" fill="currentColor"><path d="M0 .8v10.4a.7.7 0 0 0 1.1.6l8.2-5.2a.7.7 0 0 0 0-1.2L1.1.2A.7.7 0 0 0 0 .8Z" /></svg>{t('book.tour')}
              </button>
            </div>
          )}
          <div className={`${P} desk-panel desk-sheet relative ${view === 'book' ? 'has-foot' : ''}`}>
            <span aria-hidden className="mx-auto mb-1 block h-1 w-7 rounded-full bg-white/60 lg:hidden" />
            <Tabs b={b} view={view} onView={setView} />
            <div id="desk-view" role="tabpanel" aria-labelledby={`tab-${view}`} className="pt-2.5 lg:pt-4 short:!pt-2">
              {view === 'matches' && <Matches b={b} />}
              {view === 'events' && <Events b={b} />}
              {view === 'book' && (
                <>
                  <div className="lg:flex lg:gap-[clamp(14px,3vw,48px)]"><Length b={b} /><Days b={b} /></div>
                  <Hours b={b} />
                  <Courts b={b} />
                  <Notice b={b} />
                </>
              )}
            </div>
          </div>
        </section>
        <section className="desk-map min-w-0 max-lg:px-5 max-lg:pb-9 max-lg:pt-2 lg:flex lg:w-full lg:flex-col lg:justify-between lg:gap-4 short:gap-2">
          <div className="mx-auto max-w-[600px] lg:mx-0 lg:max-w-none"><MapBox b={b} /></div>
          {b.wide && <Summary b={b} className={P} />}
        </section>
      </div>
      <div className="max-lg:bg-[var(--desk-bg)] lg:px-[clamp(24px,3.2vw,60px)] lg:pb-10">
        <ClubLinks className={`${P} px-5 pb-[104px] max-lg:mx-auto max-lg:max-w-[640px] [&_h2]:!font-title max-md:[&_h2]:text-[23px] lg:rounded-[28px] lg:border lg:border-white/10 lg:bg-[var(--desk-bg)] lg:p-10`} />
      </div>
      {!b.wide && view === 'book' && (
        <div className="desk-foot pointer-events-none fixed inset-x-0 bottom-0 z-30 px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-6">
          <Continue b={b} className={`${P} mx-auto flex !min-h-[46px] w-full max-w-[600px] !text-[18px]`} />
        </div>
      )}
      {/* last, so the free space it measures is already on the page */}
      <CourtPhoto n={b.n ?? 1} free={free} />
    </div>
  );
}
