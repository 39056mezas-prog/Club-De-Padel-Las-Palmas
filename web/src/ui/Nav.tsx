import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { useTranslation } from 'react-i18next';
import { Search } from './Search';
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
const MENU = [['/', 'home'], ['/reservar', 'book'], ['/club', 'club'], ['/torneos', 'tournaments'], ['/eventos', 'events'], ['/shop', 'shop'], ['/restaurante', 'bolea'], ['/galeria', 'gallery']] as const;

type Style = 'line' | 'pill';
/** Each part of the site has its own bar: which links it shows and how the current one is marked. */
function barFor(path: string): { items: Item[]; style: Style; numbered?: boolean; compact?: boolean; icons?: boolean; cta: { to: string; key: string; tone: 'cream' | 'ball' } } {
  if (path === '/torneos') return { items: LEAGUE, style: 'pill', compact: true, cta: { to: '/reservar', key: 'book', tone: 'cream' } };
  if (path.startsWith('/reservar')) return { items: BOOKING, style: 'pill', icons: true, cta: { to: '/torneos', key: 'tournaments', tone: 'cream' } };
  if (path === '/restaurante' || path === '/galeria') return { items: WORLD, style: 'pill', numbered: true, cta: { to: '/torneos', key: 'tournaments', tone: 'cream' } };
  return { items: SITE, style: 'line', cta: { to: '/reservar', key: 'book', tone: 'ball' } };
}
const isOn = (i: Item, path: string) => (i.on ? i.on.includes(path) : i.to === '/' ? path === '/' : path.startsWith(i.to));

function LangToggle() {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className="flex rounded-full border border-[var(--cream-16)] p-[3px] font-mono text-[11px] tracking-[.1em] light:[font-family:inherit] light:text-[12px] light:font-medium light:tracking-normal">
      {(['es', 'en'] as const).map((l) => (
        <button key={l} aria-pressed={cur === l} onClick={() => void i18n.changeLanguage(l)}
          className={`h-7 w-8 rounded-full uppercase light:aria-pressed:bg-brand light:aria-pressed:text-white transition-colors duration-[220ms] ${cur === l ? 'text-cream bg-white/12' : 'text-[var(--cream-64)] hover:text-cream'}`}>{l}</button>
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
    <div id="mobile-menu" className={`glass glass-strong anim-rise pointer-events-auto mx-auto mt-2 rounded-[24px] p-3 max-lg:mx-3 max-lg:light:mx-0 ${path.startsWith('/reservar') ? 'lg:ml-auto lg:mr-0 lg:w-[320px]' : 'lg:hidden'}`}>
      <ul className="grid">
        {MENU.map(([to, key]) => {
          const on = to === '/' ? path === '/' : path.startsWith(to);
          return <li key={to}><Link to={to} aria-current={on ? 'page' : undefined} className={`flex h-12 items-center rounded-[14px] px-4 text-[20px] font-light light:rounded-full light:px-5 light:text-[17px] light:font-normal ${on ? 'bg-white/6 text-cream light:bg-white light:font-semibold' : 'text-[var(--cream-64)] light:text-cream light:hover:bg-white/60'}`}>{t(`nav.${key}`)}</Link></li>;
        })}
      </ul>
      <div className="mt-2 flex items-center justify-between px-2 pb-1">
        <button onClick={() => { setOpen(false); setSearching(true); }} className="flex h-10 items-center gap-2 px-2 text-[14px] text-[var(--cream-64)]"><Glass />{t('nav.search')}</button>
        <LangToggle />
      </div>
    </div>
  );
  const search = <Search open={searching} onClose={() => setSearching(false)} />;

  const bar = barFor(path);
  const link = (on: boolean) => {
    if (bar.icons) return `flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full px-4 text-[15px] transition-colors ${on ? 'bg-ball font-semibold' : 'text-cream hover:bg-white/60'}`;
    if (bar.style === 'pill') return `flex h-8 items-center whitespace-nowrap rounded-full text-[12px] tracking-[.06em] transition-colors ${bar.compact ? 'px-2.5 max-sm:text-[11px]' : 'px-3'} ${on ? 'bg-ball font-medium text-ink' : 'text-[var(--cream-64)] hover:text-cream'}`;
    return `relative flex h-10 items-center px-4 text-[14px] ${on ? 'text-cream after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-ball' : 'text-cream/85 hover:text-cream'}`;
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
          {!bar.icons && <button aria-label={t('nav.search')} onClick={() => setSearching(true)} className="hidden size-10 place-items-center rounded-full text-cream/85 hover:text-cream lg:grid"><Glass /></button>}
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
