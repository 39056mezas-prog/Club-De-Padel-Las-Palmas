import { courtKind } from '../../content/courts';
import { COURT_PHOTO, PHOTO_POS } from '../../three/shots';
import type { Booking } from './useBooking';
import { ClubLinks } from '../../ui/ClubLinks';
import { CourtPicker } from './CourtPicker';
import { MapBox } from './MapBox';
import { Continue, Days, Hours, Notice, Summary } from './parts';

const P = 'pointer-events-auto';

/** The court on its photo: its name and the walk. */
function OnPhoto({ b, className }: { b: Booking; className: string }) {
  const { t, court } = b;
  if (!court) return <div className={className} />;
  return (
    <div className={`text-white [text-shadow:0_1px_14px_rgb(0_0_0/.55)] ${className}`}>
      <p><span className="block font-title text-[30px] leading-tight xl:text-[38px] short:!text-[24px]">{court.name[b.lang]}</span><span className="text-[15px] short:text-[13px]">{courtKind(court, b.lang)}</span></p>
      <button onClick={() => void b.tour()} className={`${P} inline-flex h-11 items-center gap-2.5 whitespace-nowrap text-[15px] font-medium underline decoration-white/50 underline-offset-[6px] hover:decoration-white short:text-[13px]`}><svg aria-hidden width="10" height="12" viewBox="0 0 9 11" fill="currentColor"><path d="M0 0v11l9-5.5z" /></svg>{t('book.tour')}</button>
    </div>
  );
}

/** The court itself, cropped for the narrow place so the court is the subject. */
function Photo({ b, className }: { b: Booking; className: string }) {
  const src = COURT_PHOTO[b.n ?? 3];
  return <div aria-hidden className={`-z-10 overflow-hidden ${className}`}><img key={src} src={src} alt="" style={{ objectPosition: PHOTO_POS[src] }} className="anim-fade size-full object-cover" /><div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" /></div>;
}

/** The booking desk. One calm sheet with a lot of white space: the day and the hour lead, the map comes second
    with a court already chosen, and the booking waits under it. The court photo stays visible beside and through it. */
export function Desk({ b }: { b: Booking }) {
  const { t } = b;
  return (
    <div className="desk">
      <Photo b={b} className="fixed inset-y-0 left-0 w-[23vw] max-lg:hidden" />
      <OnPhoto b={b} className="fixed bottom-7 left-[2vw] max-lg:hidden short:bottom-3" />
      <div className="relative lg:hidden"><Photo b={b} className="absolute inset-0" /><OnPhoto b={b} className="flex h-[250px] items-end justify-between px-5 pb-5" /></div>
      <div data-sheet className={`lg:ml-[23vw] lg:min-h-dvh ${b.poster ? 'desk-sheet' : ''}`}>
        <div className="mx-auto grid w-full max-w-[1240px] gap-y-11 px-5 pb-16 pt-9 max-lg:max-w-[640px] lg:min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(340px,.72fr)] lg:items-center lg:gap-x-[clamp(36px,5.4vw,104px)] lg:px-[clamp(30px,4.4vw,84px)] lg:pb-8 lg:pt-[100px] short:!pb-3 short:!pt-[78px]">
          <section className={P}>
            <h1 className="font-title text-[38px] leading-[1.05] tracking-[-.015em] lg:text-[clamp(44px,4.1vw,68px)] short:!text-[30px]">{t('book.title')}</h1>
            <h2 className="mt-9 text-[14px] text-[var(--cream-64)] lg:mt-[clamp(28px,6vh,64px)] short:sr-only">{t('court.day')}</h2>
            <Days b={b} className="-mx-1.5 mt-3 grid grid-cols-7 lg:-ml-3 lg:max-w-[560px] short:mt-3" />
            <h2 className="mt-9 text-[14px] text-[var(--cream-64)] lg:mt-[clamp(24px,5vh,52px)] short:sr-only">{t('book.hour')}</h2>
            <Hours b={b} className="mt-4 grid grid-cols-3 gap-2.5 sm:grid-cols-4 lg:max-w-[560px] lg:gap-3 short:!mt-4 short:!grid-cols-5 short:!gap-2" item="h-[52px] text-[20px] lg:h-[58px] lg:text-[22px] short:!h-11 short:!text-[18px]" />
            <Notice b={b} />
          </section>
          <section className="min-w-0">
            <MapBox b={b} />
            {b.wide && <Summary b={b} className={`${P} mt-6 short:mt-2.5`} />}
          </section>
        </div>
        <ClubLinks className={`${P} mx-auto w-full max-w-[1240px] px-5 pb-[136px] max-lg:max-w-[640px] lg:px-[clamp(30px,4.4vw,84px)] lg:pb-16 lg:pt-10`} />
      </div>
      <div className={`${P} glass-light fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-[640px] items-center gap-4 !rounded-[26px] py-2.5 pl-5 pr-2.5 lg:hidden`}>
        <div className="min-w-0 flex-1">
          <CourtPicker b={b} bar />
          <p className="-mt-1.5 truncate pb-1 text-[13px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p>
        </div>
        <Continue b={b} className="!px-6" />
      </div>
    </div>
  );
}
