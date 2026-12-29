import { courtKind } from '../../content/courts';
import { Icon } from '../../ui/Icon';
import type { Booking } from './useBooking';
import { Continue, CourtSelect, Days, Hours, Legend, MapSlot, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The booking desk, after the owner's picture: the court photo fills the screen and three light sheets float on it:
    the map, the date, the booking. The map's glass is drawn by World, under the shared canvas. */
export function Desk({ b }: { b: Booking }) {
  const { t, court } = b;
  return (
    <div className="desk">
      <div aria-hidden className="fixed inset-x-0 top-0 -z-10 h-[340px] bg-gradient-to-b from-black/55 to-transparent short:hidden" />
      <div className="mx-auto w-full max-w-[1640px] px-3.5 pb-[124px] pt-[104px] md:flex md:min-h-dvh md:flex-col md:justify-center md:px-[2.6vw] md:pb-8 md:pt-[96px] short:pb-3 short:pt-[76px]">
        <header className="px-2 text-white [text-shadow:0_1px_18px_rgb(0_0_0/.5)] short:sr-only">
          <h1 className="desk-title text-[36px] md:text-[clamp(44px,4.2vw,68px)]">{t('book.title')}</h1>
          <p className="mt-1.5 text-[16px] md:text-[clamp(17px,1.4vw,22px)]">{t('desk.tagline')}</p>
          <svg aria-hidden viewBox="0 0 260 14" className="mt-1.5 h-3 w-[190px] md:w-[240px]"><path d="M1 12C60 3 120 3 168 8c34 3 62 2 91-3-30 9-62 11-94 8C120 8 62 7 1 12Z" fill="#f08a24" /></svg>
        </header>
        <div className="mt-4 grid gap-3.5 md:mt-5 md:grid-cols-[minmax(0,1fr)_350px] lg:grid-cols-[minmax(0,1.68fr)_minmax(330px,1fr)_minmax(252px,.7fr)] xl:gap-[18px] short:mt-0">
          <div className="relative">
            <MapSlot b={b} className="h-[404px] md:h-full md:min-h-[min(560px,calc(100dvh_-_270px))] short:min-h-[calc(100dvh_-_88px)]" />
            <div className="pointer-events-none absolute inset-x-5 top-4 flex items-start justify-between gap-3 short:top-2.5">
              <div className="flex items-center gap-3.5">
                <span aria-hidden className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[var(--desk-cta)] text-white short:size-8 max-md:size-11 md:max-lg:hidden"><Icon name="court" size={26} className="short:size-[18px]" /></span>
                <p className="whitespace-nowrap"><span className="desk-title block text-[22px] short:text-[18px]">{court ? court.name[b.lang] : t('book.pick')}</span><span className="flex items-center gap-2 text-[14px] text-[var(--cream-64)] short:hidden">{court ? <>{courtKind(court, b.lang)}<Icon name={court.singles ? 'person' : 'people'} size={17} /></> : t('desk.turn')}</span></p>
              </div>
              {court && <button onClick={() => void b.tour()} className={`${P} pill inline-flex h-11 shrink-0 items-center gap-2.5 px-5 text-[14px] font-medium shadow-[0_6px_18px_-8px_rgb(20_33_27/.4)] short:h-9 max-md:px-4`}><svg aria-hidden width="10" height="12" viewBox="0 0 9 11" fill="var(--desk-cta)"><path d="M0 0v11l9-5.5z" /></svg>{t('book.tour')}</button>}
            </div>
            <Legend b={b} className="absolute inset-x-4 bottom-5 max-md:bottom-3 short:bottom-2.5" />
          </div>
          <div className={`${P} glass-light sheet flex flex-col p-5 xl:p-6 short:!p-4`}>
            <div className="flex items-center justify-between gap-4 max-md:hidden">
              <h2 className="flex items-center gap-3 text-[18px] font-semibold short:text-[15px]"><span aria-hidden className="grid size-10 place-items-center rounded-full bg-[#cfe3d3] short:size-8"><Icon name="calendar" size={22} /></span>{t('desk.date')}</h2>
              <CourtSelect b={b} className="desk-pick min-w-0 max-w-[190px] text-[15px] font-medium" />
            </div>
            <div className="md:mt-5 md:border-t md:border-[var(--cream-16)] md:pt-4 short:!mt-2.5 short:!border-0 short:!pt-0"><h3 className="text-[14px] font-semibold short:sr-only">{t('court.day')}</h3><Days b={b} className="mt-2 grid grid-cols-7 short:mt-0" /></div>
            <div className="mt-4 border-t border-[var(--cream-16)] pt-4 short:mt-2 short:pt-2.5"><h3 className="flex items-center gap-2.5 text-[14px] font-semibold short:sr-only"><Icon name="clock" />{t('book.hour')}</h3><Hours b={b} className="mt-3 grid grid-cols-4 gap-2 short:mt-0 short:grid-cols-5 short:gap-1.5" item="h-11 text-[15px] xl:h-[50px] xl:text-[17px] short:!h-10 short:!text-[14px]" /></div>
            <Notice b={b} />
            <span aria-hidden className="block h-6 max-md:hidden short:h-2.5" />
            <Continue b={b} icon className="mt-auto w-full xl:!min-h-[60px] xl:!text-[18px] max-md:!hidden short:!min-h-11 short:!text-[16px]" />
          </div>
          {b.wide && <Summary b={b} className={`${P} sheet`} />}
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
