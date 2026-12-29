import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { ON_PLAYTOMIC } from '../lib/bookOn';
import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { useTodayHours } from '../lib/useTodayHours';
import { contactLink } from '../lib/contact';
import { Search } from './Search';
import { LiveDot } from './Badge';
import { Icon, type IconName } from './Icon';

interface Item { to: string; key: string; on?: string[]; icon?: IconName }
const SITE: Item[] = [
  { to: '/', key: 'home', on: ['/', '/club'] },
  { to: '/reservar', key: 'courts' },
  { to: '/torneos', key: 'league' },
  { to: '/eventos', key: 'events' },
  { to: '/shop', key: 'shop' },
  { to: '/restaurante', key: 'restaurant' },
];
const SKY: Item[] = [{ to: '/club', key: 'club', on: [] }, ...SITE.slice(1)];
const WORLD: Item[] = [
  { to: '/club', key: 'club' },
  { to: '/reservar', key: 'book' },
  { to: '/restaurante', key: 'bolea' },
  { to: '/galeria', key: 'gallery' },
];
/** The booking bar, with icons, after the owner's picture. Everything else is one tap away in the round menu. */
const BOOKING: Item[] = [
  { to: '/', key: 'home', icon: 'home' },
  { to: '/reservar', key: 'book', icon: 'calendar' },
  { to: '/club', key: 'club', icon: 'court' },
  { to: '/galeria', key: 'gallery', icon: 'image' },
];
const LEAGUE: Item[] = [{ to: '/club', key: 'club' }, { to: '/reservar', key: 'book' }, { to: '/torneos', key: 'tournaments' }];
const AGENDA: Item[] = [
  { to: '/', key: 'home' },
  { to: '/reservar', key: 'book' },
  { to: '/eventos', key: 'events' },
  { to: '/torneos', key: 'leagueShort' },
  { to: '/restaurante', key: 'bolea' },
  { to: '/shop', key: 'shop' },
];

type Style = 'plain' | 'line' | 'pill';
/** Each part of the site has its own bar: which links it shows and how the current one is marked. */
function barFor(path: string): { items: Item[]; style: Style; numbered?: boolean; compact?: boolean; icons?: boolean; cta: { to: string; key: string; tone: 'cream' | 'ball' } } {
  if (path === '/') return { items: SKY, style: 'plain', cta: { to: '/reservar', key: 'book', tone: 'cream' } };
  if (path === '/torneos') return { items: LEAGUE, style: 'pill', compact: true, cta: { to: '/reservar', key: 'book', tone: 'cream' } };
  if (path.startsWith('/reservar')) return { items: BOOKING, style: 'pill', icons: true, cta: { to: '/torneos', key: 'tournaments', tone: 'cream' } };
  if (path === '/restaurante' || path === '/galeria') return { items: WORLD, style: 'pill', numbered: true, cta: { to: '/torneos', key: 'tournaments', tone: 'cream' } };
  return { items: SITE, style: 'line', cta: { to: '/reservar', key: 'book', tone: 'ball' } };
}
const isOn = (i: Item, path: string) => (i.on ? i.on.includes(path) : i.to === '/' ? path === '/' : path.startsWith(i.to));

function LangToggle({ flat }: { flat?: boolean }) {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className={`flex font-mono text-[11px] tracking-[.1em] ${flat ? '' : 'rounded-full border border-[var(--cream-16)] p-[3px]'}`}>
      {(['es', 'en'] as const).map((l) => (
        <button key={l} aria-pressed={cur === l} onClick={() => void i18n.changeLanguage(l)}
          className={`h-7 w-8 rounded-full uppercase transition-colors duration-[220ms] ${cur === l ? `text-cream ${flat ? '' : 'bg-white/12'}` : 'text-[var(--cream-64)] hover:text-cream'}`}>{l}</button>
      ))}
    </div>
  );
}

const Glass = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;

function MenuButton({ open, onClick, always }: { open: boolean; onClick: () => void; always?: boolean }) {
  const { t } = useTranslation();
  return (
    <button className={`grid place-items-center rounded-full text-cream ${always ? 'size-11 bg-white/70 hover:bg-white' : 'size-10 lg:hidden'}`} aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t('nav.close') : t('nav.menu')} onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {open ? <path d="M4 4l10 10M14 4 4 14" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
      </svg>
    </button>
  );
}

const Logo = ({ className }: { className: string }) => (
  <Link to="/" aria-label="Las Palmas Club de Pádel, inicio" className="flex shrink-0 items-center"><img src="/img/logo-lockup.webp" alt="" width="118" height="36" className={className} /></Link>
);

export function Nav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const path = useLocation().pathname;
  const hours = useTodayHours();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]');
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); setSearching(true); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => setOpen(false), [path]);

  const menu = open && (
    <div id="mobile-menu" className={`glass glass-strong anim-rise pointer-events-auto mx-auto mt-2 rounded-[24px] p-3 max-lg:mx-3 ${path.startsWith('/reservar') ? 'lg:ml-auto lg:mr-0 lg:w-[320px]' : 'lg:hidden'}`}>
      <ul className="grid">
        {[...SITE, WORLD[3]].map((l) => (
          <li key={l.to}><Link to={l.to} aria-current={isOn(l, path) ? 'page' : undefined} className={`flex h-12 items-center rounded-[14px] px-4 text-[20px] font-light ${isOn(l, path) ? 'bg-white/6 text-cream' : 'text-[var(--cream-64)]'}`}>{t(`nav.${l.key}`)}</Link></li>
        ))}
      </ul>
      <div className="mt-2 flex items-center justify-between px-2 pb-1">
        <button onClick={() => { setOpen(false); setSearching(true); }} className="flex h-10 items-center gap-2 px-2 text-[14px] text-[var(--cream-64)]"><Glass />{t('nav.search')}</button>
        <LangToggle />
      </div>
    </div>
  );
  const search = <Search open={searching} onClose={() => setSearching(false)} />;

  if (path === '/eventos') {
    return (
      <header className="fixed inset-x-0 top-0 z-40 bg-ink">
        <div className="page-x flex h-9 items-center gap-5 text-[12px] text-[var(--cream-64)]">
          {!ON_PLAYTOMIC && <span className="flex items-center gap-2 text-cream"><LiveDot />{hours ? t('info.open', { hours }) : t('info.closed')}</span>}
          <span className={ON_PLAYTOMIC ? 'truncate' : 'max-lg:hidden'}>{CLUB.address}</span>
          <span className="ml-auto flex items-center gap-4">
            {CLUB.whatsapp && <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className="hover:text-cream max-md:hidden">{t('info.whatsapp')}</a>}
            <a href={CLUB.instagram} target="_blank" rel="noreferrer" className="hover:text-cream max-md:hidden">{t('info.instagram')}</a>
            <LangToggle flat />
          </span>
        </div>
        <nav aria-label="Principal" className="page-x flex h-16 items-center gap-6 border-b border-[var(--cream-16)] bg-gradient-to-b from-[#0d2a20] to-ink md:h-[76px]">
          <Logo className="h-8 w-auto md:h-[38px]" />
          <ul className="hidden h-full items-stretch lg:flex">
            {AGENDA.map((l) => (
              <li key={l.to} className="flex"><Link to={l.to} aria-current={isOn(l, path) ? 'page' : undefined} className={`t-data relative flex items-center px-[13px] text-[19px] font-semibold hover:text-cream ${isOn(l, path) ? 'text-cream after:absolute after:inset-x-0 after:bottom-1 after:h-[3px] after:bg-ball' : 'text-cream/90'}`}>{t(`nav.${l.key}`)}</Link></li>
            ))}
          </ul>
          <div className="ml-auto flex items-center gap-2">
            <button aria-label={t('nav.search')} onClick={() => setSearching(true)} className="flex h-11 items-center gap-3 rounded-[10px] border border-[var(--cream-16)] px-4 text-[14px] text-[var(--cream-64)] hover:border-[var(--cream-40)] max-xl:w-11 max-xl:justify-center max-xl:px-0 xl:w-[236px] whitespace-nowrap"><Glass /><span className="max-xl:hidden">{t('events.searchBox')}</span></button>
            <Link to="/reservar" className="t-data flex h-11 items-center rounded-[10px] bg-ball px-5 text-[18px] font-semibold text-ink hover:brightness-110 max-sm:hidden">{t('entrada.bookCourt')}</Link>
            <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
          </div>
        </nav>
        {search}{menu}
      </header>
    );
  }

  const bar = barFor(path);
  const link = (on: boolean) => {
    if (bar.icons) return `flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full px-4 text-[15px] transition-colors ${on ? 'bg-ball font-semibold' : 'text-cream hover:bg-white/60'}`;
    if (bar.style === 'pill') return `flex h-8 items-center whitespace-nowrap rounded-full text-[12px] tracking-[.06em] transition-colors ${bar.compact ? 'px-2.5 max-sm:text-[11px]' : 'px-3'} ${on ? 'bg-ball font-medium text-ink' : 'text-[var(--cream-64)] hover:text-cream'}`;
    if (bar.style === 'line') return `relative flex h-10 items-center px-4 text-[14px] ${on ? 'text-cream after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-ball' : 'text-cream/85 hover:text-cream'}`;
    return 'flex h-10 items-center px-4 text-[14px] text-cream/75 hover:text-cream';
  };
  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-2.5 pt-2.5 md:px-[1.6vw]">
      <nav aria-label="Principal" className="glass-nav pointer-events-auto flex h-14 items-center rounded-full px-2 md:pl-5 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className={`mr-auto pl-2 md:pl-0 ${bar.compact ? 'max-md:hidden' : ''}`}><Logo className="h-8 w-auto" /></div>
        <ul className={`items-center gap-1 ${bar.compact ? 'flex max-md:mr-auto' : 'hidden lg:flex'}`}>
          {bar.items.map((l, i) => {
            const on = isOn(l, path);
            return <li key={l.to}><Link to={l.to} aria-current={on ? 'page' : undefined} className={link(on)}>{l.icon && <Icon name={l.icon} />}{bar.numbered && <span aria-hidden className="mr-1.5 font-mono text-[9px] opacity-60">0{i + 1}</span>}{t(`nav.${l.key}`)}</Link></li>;
          })}
        </ul>
        <div className="flex items-center justify-end gap-2.5">
          <div className="hidden lg:block"><LangToggle /></div>
          <Link to={bar.cta.to} className={bar.cta.tone === 'cream'
            ? 'flex h-10 items-center gap-2 rounded-full bg-cream px-5 text-[12px] font-semibold uppercase tracking-[.1em] text-ink hover:bg-white'
            : 'flex h-10 items-center gap-3 rounded-full bg-ball px-5 text-[14px] font-medium text-ink hover:brightness-110'}>{bar.icons && <Icon name="trophy" size={18} />}{t(`nav.${bar.cta.key}`)}{bar.cta.tone === 'ball' && <span aria-hidden className="text-[18px] leading-none">›</span>}</Link>
          {!bar.compact && <MenuButton always={bar.icons} open={open} onClick={() => setOpen((o) => !o)} />}
        </div>
      </nav>
      {search}{menu}
    </header>
  );
}
