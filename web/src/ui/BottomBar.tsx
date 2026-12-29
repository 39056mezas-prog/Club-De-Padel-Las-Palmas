import { NavLink } from 'react-router';
import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { ON_PLAYTOMIC } from '../lib/bookOn';

const I = {
  home: 'M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z',
  book: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  events: 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.6 6.7 19.4l1.2-6L3.4 9.3l6-.7z',
  league: 'M7 4h10v5a5 5 0 0 1-10 0zM5 5H3v2a3 3 0 0 0 3 3M19 5h2v2a3 3 0 0 1-3 3M12 14v4M8 21h8',
  pin: 'M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
};
const Icon = ({ d }: { d: string }) => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" aria-hidden><path d={d} /></svg>;

/** Phone-only one-hand bar: Inicio · Reservar · Eventos · Liga · Llegar. */
export function BottomBar() {
  const { t } = useTranslation();
  const item = 'flex flex-1 flex-col items-center gap-1 py-2 text-[11px]';
  const cls = ({ isActive }: { isActive: boolean }) => `${item} ${isActive ? 'font-semibold text-brand' : 'text-[var(--cream-64)]'}`;
  return (
    <nav aria-label="Atajos" className="glass-light desk fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-30 flex !rounded-[26px] px-2 md:hidden">
      <NavLink to="/club" className={cls}><Icon d={I.home} />{t('bar.home')}</NavLink>
      {ON_PLAYTOMIC
        ? <a href={CLUB.playtomic} target="_blank" rel="noreferrer" className={`${item} text-[var(--cream-64)]`}><Icon d={I.book} />{t('bar.book')}</a>
        : <NavLink to="/reservar" className={cls}><Icon d={I.book} />{t('bar.book')}</NavLink>}
      <NavLink to="/eventos" className={cls}><Icon d={I.events} />{t('bar.events')}</NavLink>
      <NavLink to="/torneos" className={cls}><Icon d={I.league} />{t('bar.league')}</NavLink>
      <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={`${item} text-[var(--cream-64)]`}><Icon d={I.pin} />{t('bar.directions')}</a>
    </nav>
  );
}
