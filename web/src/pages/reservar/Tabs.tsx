import { useEffect, useState } from 'react';
import type { ClubEvent } from '../../content/events';
import * as api from '../../lib/api';
import { clubFormat } from '../../lib/clubTime';
import { contactLink } from '../../lib/contact';
import { Link } from '../../ui/SiteLink';
import { Icon } from './parts';
import type { Booking } from './useBooking';

export const VIEWS = ['book', 'matches', 'events'] as const;
export type View = (typeof VIEWS)[number];

/** Book, open matches and events on one screen, like the booking app the club's players already know. */
export function Tabs({ b, view, onView }: { b: Booking; view: View; onView: (v: View) => void }) {
  const go = (e: React.KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const to = VIEWS[(VIEWS.indexOf(view) + step + VIEWS.length) % VIEWS.length];
    onView(to); document.getElementById(`tab-${to}`)?.focus();
  };
  return (
    <div role="tablist" aria-label={b.t('book.title')} onKeyDown={go} className="flex items-center justify-between lg:justify-start lg:gap-7">
      {VIEWS.map((v) => (
        <button key={v} id={`tab-${v}`} role="tab" aria-selected={v === view} aria-controls="desk-view" tabIndex={v === view ? 0 : -1} onClick={() => onView(v)} className="desk-tab">{v === 'book' && <Icon d="calendar" size={15} />}{b.t(`book.tabs.${v}`)}</button>
      ))}
    </div>
  );
}

const act = (b: Booking) => `${b.wide ? 'dark-pill inline-flex h-10 items-center px-5 text-[13px] font-medium' : 'desk-cta w-full'} mt-7`;

/** Nobody can publish a match on the site yet, so this says so and leads to the club. No made-up matches. */
export function Matches({ b }: { b: Booking }) {
  return (
    <div className="py-3">
      <p className="text-[16px] font-medium leading-tight lg:text-[17px]">{b.t('book.matchesNone')}</p>
      <p className="mt-2 max-w-[46ch] text-[13.5px]">{b.t('book.matchesHow')}</p>
      <a href={contactLink(b.t('book.matchesMsg'))} target="_blank" rel="noreferrer" className={act(b)}>{b.t('book.matchesCta')}</a>
    </div>
  );
}

/** The next events, each with its price; with none announced, the league, which is always real. */
export function Events({ b }: { b: Booking }) {
  const { t } = b, lang = b.lang === 'en' ? 'en-US' : 'es-MX';
  const [list, setList] = useState<ClubEvent[] | null>(null);
  useEffect(() => { let on = true; void api.events().then((x) => { if (on) setList(x); }).catch(() => { if (on) setList([]); }); return () => { on = false; }; }, []);
  const next = (list ?? []).filter((e) => Date.parse(e.ends_at ?? e.starts_at) > Date.now()).sort((x, y) => x.starts_at.localeCompare(y.starts_at)).slice(0, 3);
  return (
    <div className="py-3">
      {next.length > 0 ? (
        <ul className="-mt-3">
          {next.map((e) => (
            <li key={e.id} className="flex items-baseline justify-between gap-4 border-b border-[var(--cream-16)] py-2.5">
              <span><span className="block text-[14px] font-medium leading-6">{e.title}</span>
                <span className="text-[12.5px] text-[var(--cream-64)]">{clubFormat(e.starts_at, lang, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span></span>
              {e.price && <span className="text-[14px] font-medium tabular-nums">{e.price}</span>}
            </li>
          ))}
        </ul>
      ) : list && (
        <><p className="text-[16px] font-medium leading-tight lg:text-[17px]">Palmas Padel League 2026</p><p className="mt-2 max-w-[46ch] text-[13.5px]">{t('events.soon')}</p></>
      )}
      {next.length > 0 && api.isMock() && <p className="mt-3 text-[13px] text-[var(--cream-64)]">{t('events.sample')}</p>}
      {list && <Link to={next.length ? '/eventos' : '/torneos'} className={act(b)}>{t(next.length ? 'book.eventsAll' : 'events.seeTableShort')}</Link>}
    </div>
  );
}
