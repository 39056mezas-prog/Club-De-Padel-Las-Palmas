import type { ReactNode } from 'react';
import { courtKind } from '../../content/courts';
import { COURT_PHOTO } from '../../three/shots';
import type { Booking } from './useBooking';
import { Continue, CourtSelect, Days, Hours, Legend, MapSlot, Notice, PhotoSide } from './parts';

const Label = ({ children }: { children: ReactNode }) => <h2 className="text-[13px] text-[var(--cream-64)]">{children}</h2>;
const P = 'pointer-events-auto';
const row = 'border-t border-[var(--cream-16)] py-5 short:py-2';

/** The booking desk: a tall photo of the chosen court, a small map with air around it, one narrow column of choices.
    On a phone: photo, map, day, hour, and a bar at the thumb that keeps the choice and the button together. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  return (
    <div className="desk lg:pl-[25vw]">
      <PhotoSide src={court ? COURT_PHOTO[court.n] : '/photo/court3-dusk.webp'}>
        {court && (
          <div className={`${P} flex items-end justify-between gap-3 lg:block`}>
            <p><span className="desk-title block text-[26px] lg:text-[34px] short:text-[26px]">{court.name[b.lang]}</span><span className="text-[14px] text-white/85">{courtKind(court, b.lang)}</span></p>
            <button onClick={() => void b.tour()} className="inline-flex min-h-11 items-center gap-2.5 text-[14px] underline decoration-white/50 underline-offset-[5px] hover:decoration-white lg:mt-2">
              <svg aria-hidden width="9" height="11" viewBox="0 0 9 11" fill="currentColor"><path d="M0 0v11l9-5.5z" /></svg>{t('book.tour')}
            </button>
          </div>
        )}
      </PhotoSide>
      <div className="mx-auto w-full max-w-[1120px] px-5 pb-[128px] pt-7 md:flex md:flex-col md:justify-center md:px-[clamp(28px,4.4vw,80px)] md:pb-10 lg:min-h-dvh lg:pt-[92px] short:pb-4 short:pt-[80px]">
        <div className="grid md:grid-cols-[minmax(0,1fr)_336px] md:grid-rows-[auto_1fr] md:gap-x-[clamp(28px,4.6vw,88px)]">
          <h1 className="desk-title text-[32px] md:col-start-2 md:text-[40px] short:text-[28px]">{t('book.title')}</h1>
          <div className="mt-5 md:col-start-1 md:row-span-2 md:row-start-1 md:mt-0 md:self-center">
            <MapSlot b={b} className="h-[250px] md:mx-auto md:h-[clamp(260px,calc(100dvh_-_400px),420px)] md:max-w-[600px] short:h-[calc(100dvh_-_170px)]" />
            <Legend b={b} className="mt-4 md:mt-7 short:mt-2" />
          </div>
          <div className={`${P} mt-7 md:col-start-2 short:mt-3`}>
            <div className={`${row} max-md:hidden`}><div className="short:sr-only"><Label>{t('book.court')}</Label></div><CourtSelect b={b} className="mt-1 text-[17px] short:mt-0" /></div>
            <div className={row}><div className="short:sr-only"><Label>{t('court.day')}</Label></div><Days b={b} className="mt-2.5 grid grid-cols-7 short:mt-0" item="h-[52px] short:h-12" /></div>
            <div className={row}><div className="short:sr-only"><Label>{t('book.hour')}</Label></div><Hours b={b} className="mt-2.5 grid grid-cols-5 gap-y-1 short:mt-0" item="h-11 text-[15px] short:h-10" /></div>
            <Notice b={b} />
            <Continue b={b} className="mt-3 w-full max-md:!hidden short:mt-1 short:min-h-11" />
          </div>
        </div>
      </div>
      <div className={`${P} fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t border-[var(--cream-16)] bg-[var(--desk-sheet)] px-5 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 md:hidden`}>
        <div className="min-w-0 flex-1">
          <CourtSelect b={b} className="text-[16px]" />
          <p className="truncate text-[13px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
        </div>
        <Continue b={b} className="!px-6" />
      </div>
    </div>
  );
}
