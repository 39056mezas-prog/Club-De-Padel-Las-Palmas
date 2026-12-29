/* Five layouts for the owner to compare (?v=a…e). A is the page; delete B to E once he has chosen. */
import type { ReactNode } from 'react';
import { COURTS, courtKind } from '../../content/courts';
import type { Booking } from './useBooking';
import { Continue, CourtSelect, Days, Hours, Legend, MapNote, MapSlot, Notice } from './parts';

const Label = ({ children }: { children: ReactNode }) => <h2 className="text-[13px] text-[var(--cream-64)]">{children}</h2>;
const shell = 'desk mx-auto w-full px-5 md:px-[max(40px,6vw)]';
const P = 'pointer-events-auto';

const Tour = ({ b, className = '' }: { b: Booking; className?: string }) => b.court && (
  <button onClick={() => void b.tour()} className={`text-[13px] text-[var(--cream-64)] underline decoration-[var(--cream-40)] underline-offset-4 hover:text-cream ${className}`}>{b.t('book.tour')}</button>
);

/** A · Resort, the council's choice: a page of stationery. A small map with air around it, one narrow column of choices.
    On a phone: map, day, hour, and a bar at the thumb that keeps the choice and the button together. */
export function Resort({ b }: { b: Booking }) {
  const { t } = b;
  const row = 'border-t border-[var(--cream-16)] py-5 short:py-2';
  return (
    <div className={`${shell} max-w-[1180px] pb-[128px] pt-[92px] md:flex md:min-h-dvh md:flex-col md:justify-center md:pb-10 short:pb-4 short:pt-[80px]`}>
      <div className="grid md:grid-cols-[minmax(0,1fr)_336px] md:grid-rows-[auto_1fr] md:gap-x-[clamp(48px,8vw,128px)]">
        <h1 className="desk-title text-[32px] md:col-start-2 md:text-[40px] short:text-[28px]">{t('book.title')}</h1>
        <div className="mt-5 md:col-start-1 md:row-span-2 md:row-start-1 md:mt-0 md:self-center">
          <MapSlot b={b} tone="light" className="h-[236px] md:mx-auto md:h-[clamp(260px,calc(100dvh_-_400px),400px)] md:max-w-[560px] short:h-[calc(100dvh_-_150px)] short:max-w-[460px]" />
          <Legend b={b} className="mt-5 md:mt-8 short:mt-3" />
        </div>
        <div className={`${P} mt-7 md:col-start-2 md:mt-7 short:mt-3`}>
          <div className={`${row} max-md:hidden`}>
            <div className="flex justify-between short:hidden"><Label>{t('book.court')}</Label><Tour b={b} /></div>
            <CourtSelect b={b} className="mt-1 text-[17px] short:mt-0" />
          </div>
          <div className={row}><div className="short:sr-only"><Label>{t('court.day')}</Label></div><Days b={b} className="mt-2.5 grid grid-cols-7 short:mt-0" item="h-[52px] short:h-12" /></div>
          <div className={row}><div className="short:sr-only"><Label>{t('book.hour')}</Label></div><Hours b={b} className="mt-2.5 grid grid-cols-5 gap-y-1 short:mt-0" item="h-11 text-[15px] short:h-10" /></div>
          <Tour b={b} className="-ml-2 px-2 py-3 md:hidden" />
          <Notice b={b} />
          <Continue b={b} className="mt-3 w-full max-md:!hidden short:mt-1 short:min-h-11" />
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

/** B · Airline: fare-calendar dates, hours, then the seat map. The choice rides in a bar at the bottom. */
export function Airline({ b }: { b: Booking }) {
  const { t, court } = b;
  return (
    <>
      <div className={`${shell} max-w-[1120px] pb-[120px] pt-[92px] md:pt-[100px] short:pb-[84px] short:pt-[74px]`}>
        <h1 className="desk-title text-[30px] md:text-[34px] short:sr-only">{t('book.title')}</h1>
        <Days b={b} className={`${P} no-scrollbar mt-5 flex border-b border-[var(--cream-16)] max-md:overflow-x-auto short:mt-0`} item="h-[58px] short:h-[48px] min-w-[64px] flex-1 !rounded-b-none" />
        <Hours b={b} className={`${P} no-scrollbar mt-3 flex short:mt-1 max-md:overflow-x-auto`} item="h-11 short:h-9 min-w-[72px] flex-1 text-[15px]" />
        <Notice b={b} />
        <MapSlot b={b} tone="light" className="mx-auto mt-8 h-[300px] max-w-[760px] md:h-[clamp(300px,calc(100dvh_-_430px),460px)] short:mt-3 short:h-[calc(100dvh_-_260px)]" />
        <div className="mt-5 flex flex-wrap items-center justify-center short:mt-3 gap-x-7 gap-y-2 text-[13px] text-[var(--cream-64)]">
          {[['#466457', 'desk.free'], ['#d6d3c6', 'desk.taken'], ['#c4562b', 'desk.yours']].map(([c, k]) => <span key={k} className="flex items-center gap-2"><i className="h-3.5 w-2 rounded-[1px]" style={{ background: c }} />{t(k)}</span>)}
          <span>{t('desk.only9')}</span>
        </div>
      </div>
      <div className={`${P} fixed inset-x-0 bottom-0 z-30 border-t border-[var(--cream-16)] bg-[#fffdf8]`}>
        <div className="desk mx-auto flex max-w-[1120px] items-center gap-6 px-5 py-3 md:px-[max(40px,6vw)]">
          <div className="min-w-0 flex-1 md:flex md:items-baseline md:gap-8">
            <CourtSelect b={b} className="text-[17px] md:w-[270px]" />
            <p className="truncate text-[14px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.slot && ` · ${b.slot.start} – ${b.end}`}{court && <span className="max-md:hidden"> · {courtKind(court, b.lang)}</span>}</p>
          </div>
          <Continue b={b} className="max-md:!px-5" />
        </div>
      </div>
    </>
  );
}

/** C · Night club: dark green, the map alone on the right, type and choices on the left. */
export function Night({ b }: { b: Booking }) {
  const { t } = b;
  return (
    <div className={`${shell} max-w-[1440px] pb-16 pt-[96px] md:pt-[104px] short:pb-6 short:pt-[80px]`}>
      <div className="grid gap-y-8 md:grid-cols-[340px_minmax(0,1fr)] md:gap-x-[clamp(48px,8vw,140px)]">
        <div className={P}>
          <h1 className="desk-title text-[36px] md:text-[44px] short:text-[30px]">{t('book.title')}</h1>
          <CourtSelect b={b} className="mt-6 border-b border-[var(--cream-40)] pb-3 short:mt-2 short:pb-2 text-[17px]" />
          <div className="mt-6 short:mt-3"><Label>{b.month(b.day)}</Label><Days b={b} className="-mx-1.5 mt-2 grid short:mt-0 grid-cols-7" item="h-[52px] short:h-12" /></div>
          <div className="mt-5 short:mt-2"><Label>{t('book.hour')}</Label><Hours b={b} className="-mx-1.5 mt-2 grid short:mt-0 grid-cols-5 gap-y-1" item="h-10 text-[15px] short:h-9" /></div>
          <Notice b={b} />
          <Continue b={b} className="mt-7 w-full short:mt-3" />
        </div>
        <div>
          <MapSlot b={b} tone="dark" className="h-[300px] md:h-[clamp(290px,calc(100dvh_-_210px),560px)] short:h-[calc(100dvh_-_140px)]" />
          <MapNote b={b} className="mt-4 text-center" />
        </div>
      </div>
    </div>
  );
}

/** D · Hotel bar: one line of questions, like a hotel search, and the map calmly below. */
export function HotelBar({ b }: { b: Booking }) {
  const { t } = b;
  const cell = 'min-w-0 px-6 py-3.5 max-md:border-b md:border-r border-[var(--cream-16)]';
  const sel = 'mt-0.5 w-full cursor-pointer appearance-none truncate bg-transparent text-[17px] outline-none [&>option]:bg-panel';
  return (
    <div className={`${shell} max-w-[1160px] pb-20 pt-[96px] md:pt-[104px] short:pb-6 short:pt-[78px]`}>
      <h1 className="desk-title text-center text-[34px] md:text-[42px] short:text-[28px]">{t('book.title')}</h1>
      <div className={`${P} mt-6 grid border short:mt-3 border-[var(--cream-16)] bg-[#fffdf8] md:grid-cols-[1.25fr_1fr_1.35fr_auto]`}>
        <label className={cell}><span className="text-[13px] text-[var(--cream-64)]">{t('court.day')}</span>
          <select className={sel} value={b.day} onChange={(e) => b.setDay(e.target.value)}>{b.days.map((d) => <option key={d} value={d}>{b.longDay(d)}</option>)}</select></label>
        <label className={cell}><span className="text-[13px] text-[var(--cream-64)]">{t('book.hour')}</span>
          <select className={sel} value={b.slot && b.open(b.slot) ? b.start! : ''} onChange={(e) => b.setStart(e.target.value || null)}><option value="">{t('court.pickTime')}</option>{b.ready?.slots.filter((s) => b.open(s)).map((s) => <option key={s.start} value={s.start}>{s.start}</option>)}</select></label>
        <div className={cell}><span className="text-[13px] text-[var(--cream-64)]">{t('book.court')}</span><CourtSelect b={b} className="mt-0.5 text-[17px]" /></div>
        <div className="flex items-center p-3"><Continue b={b} className="w-full" /></div>
      </div>
      <Notice b={b} />
      <MapSlot b={b} tone="light" className="mx-auto mt-10 h-[300px] max-w-[820px] md:h-[clamp(300px,calc(100dvh_-_350px),480px)] short:mt-4 short:h-[calc(100dvh_-_250px)]" />
      <MapNote b={b} className="mt-5 text-center" />
    </div>
  );
}

/** E · Timetable: every free hour of every court at a glance, one tap picks both. The map confirms where. */
export function Timetable({ b }: { b: Booking }) {
  const { t, lang } = b;
  return (
    <div className={`${shell} max-w-[1400px] pb-20 pt-[92px] md:pt-[100px] short:pb-6 short:pt-[74px]`}>
      <div className={`${P} flex flex-wrap items-end justify-between gap-x-10 gap-y-4`}>
        <h1 className="desk-title text-[34px] md:text-[38px]">{t('book.title')}</h1>
        <Days b={b} className="flex max-md:w-full max-md:justify-between" item="h-[52px] w-12" />
      </div>
      <div className="mt-6 short:mt-1 grid gap-x-[clamp(32px,5vw,88px)] gap-y-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,1fr)]">
        <div className={`${P} no-scrollbar overflow-x-auto`}>
          <table className="w-full min-w-[560px] border-collapse">
            <thead><tr className="text-[12px] text-[var(--cream-64)]"><th className="sr-only">{t('book.court')}</th>{b.ready?.slots.map((s) => <th key={s.start} scope="col" className="pb-2 text-center font-normal tabular-nums">{s.start}</th>)}</tr></thead>
            <tbody>
              {COURTS.map((c) => (
                <tr key={c.n} className="border-t border-[var(--cream-16)]">
                  <th scope="row" className={`whitespace-nowrap py-1 pr-4 short:py-0 text-left text-[15px] font-normal ${c.n === b.n ? '' : 'text-cream/80'}`}>{c.name[lang]}{c.singles && <span className="ml-2 text-[12px] text-[var(--cream-64)]">1v1</span>}</th>
                  {b.ready?.slots.map((s) => {
                    const ok = b.isFree(c, s), on = ok && c.n === b.n && s.start === b.start;
                    return <td key={s.start} className="px-[3px] py-1 short:py-[2px]">{ok
                      ? <button aria-pressed={on} aria-label={`${c.name[lang]}, ${s.start}`} onClick={() => { b.setN(c.n); b.setStart(s.start); }} className={`block h-8 w-full short:h-[26px] rounded-[3px] transition-colors duration-300 ${on ? 'bg-ball' : 'bg-cream/14 hover:bg-cream/45'}`} />
                      : <span className="mx-auto block h-px w-3 bg-cream/20" />}</td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="flex flex-col">
          <MapSlot b={b} tone="dark" className="h-[240px] lg:h-[clamp(200px,calc(100dvh_-_330px),340px)] short:h-[calc(100dvh_-_240px)]" />
          <div className={`${P} mt-6 flex items-center justify-between gap-6`}>
            <div className="min-w-0"><CourtSelect b={b} className="text-[17px]" /><p className="mt-1 text-[14px] text-[var(--cream-64)]">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</p></div>
            <Continue b={b} />
          </div>
          <Notice b={b} />
        </div>
      </div>
    </div>
  );
}
