import type { ReactNode } from 'react';
import { courtKind } from '../../content/courts';
import type { Booking } from './useBooking';
import { Continue, CourtSelect, Days, Hours, Legend, MapSlot, Notice } from './parts';

const Label = ({ children }: { children: ReactNode }) => <h2 className="text-[13px] font-semibold text-[var(--cream-64)] short:sr-only">{children}</h2>;
const P = 'pointer-events-auto';

/** The booking desk, after iOS: the chosen court fills the screen, and two sheets of light glass float on it,
    the map on one and the choices on the other. The map's glass is drawn by World, under the shared canvas. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  return (
    <div className="desk">
      <div aria-hidden className="fixed inset-x-0 top-0 -z-10 h-[300px] bg-gradient-to-b from-black/50 to-transparent short:hidden" />
      <div className="mx-auto w-full max-w-[1160px] px-3.5 pb-[124px] pt-[116px] md:flex md:min-h-dvh md:flex-col md:justify-center md:px-6 md:pb-8 md:pt-[88px] short:pb-3 short:pt-[76px]">
        <h1 className="desk-title px-2 text-[34px] text-white [text-shadow:0_1px_18px_rgb(0_0_0/.45)] md:text-[44px] short:sr-only">{t('book.title')}</h1>
        <div className="mt-4 grid gap-3.5 md:mt-5 md:grid-cols-[minmax(0,1fr)_372px] short:mt-0">
          <div className="relative">
            <MapSlot b={b} className="h-[336px] md:h-full md:min-h-[min(520px,calc(100dvh_-_200px))] short:min-h-[calc(100dvh_-_88px)]" />
            <div className="pointer-events-none absolute inset-x-5 top-4 flex items-start justify-between gap-3 short:top-3">
              <p><span className="desk-title block text-[22px] short:text-[18px]">{court ? court.name[b.lang] : t('book.pick')}</span><span className="text-[13px] text-[var(--cream-64)] short:hidden">{court ? courtKind(court, b.lang) : t('desk.turn')}</span></p>
              {court && <button onClick={() => void b.tour()} className={`${P} pill inline-flex h-11 items-center gap-2 px-4 text-[14px] font-medium short:h-9`}><svg aria-hidden width="9" height="11" viewBox="0 0 9 11" fill="currentColor"><path d="M0 0v11l9-5.5z" /></svg>{t('book.tour')}</button>}
            </div>
            <Legend b={b} className="absolute inset-x-4 bottom-4 short:bottom-2.5" />
          </div>
          <div className={`${P} glass-light flex flex-col p-5 md:p-6 short:p-4`}>
            <div className="flex h-12 items-center justify-between gap-4 rounded-2xl bg-white/60 px-4 max-md:hidden short:h-11"><span className="text-[15px]">{t('book.court')}</span><CourtSelect b={b} className="min-w-0 flex-1 text-[15px] font-medium [&>select]:[text-align-last:right]" /></div>
            <div className="md:mt-6 short:mt-2.5"><Label>{t('court.day')}</Label><Days b={b} className="mt-2 grid grid-cols-7 short:mt-0" /></div>
            <div className="mt-5 short:mt-2.5"><Label>{t('book.hour')}</Label><Hours b={b} className="mt-2.5 grid grid-cols-4 gap-2 short:mt-0 short:grid-cols-5 short:gap-1.5" item="h-11 text-[15px] short:h-10 short:text-[14px]" /></div>
            <span aria-hidden className="block h-6 max-md:hidden short:h-2.5" />
            <Notice b={b} />
            <Continue b={b} className="mt-auto w-full max-md:!hidden short:min-h-11" />
          </div>
        </div>
      </div>
      <div className={`${P} glass-light fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex items-center gap-4 !rounded-[26px] py-2.5 pl-5 pr-2.5 md:hidden`}>
        <div className="min-w-0 flex-1">
          <CourtSelect b={b} className="text-[16px] font-medium" />
          <p className="truncate text-[13px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
        </div>
        <Continue b={b} className="!px-6" />
      </div>
    </div>
  );
}
