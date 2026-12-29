import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { useTranslation } from 'react-i18next';
import { Search } from './Search';
import { Icon, type IconName } from './Icon';

interface Item { to: string; key: string; icon: IconName }
/** The bar the owner approved on /reservar, the same on every page. Everything else is one tap away in the round menu. */
const BAR: Item[] = [
  { to: '/', key: 'home', icon: 'home' },
  { to: '/reservar', key: 'book', icon: 'calendar' },
  { to: '/club', key: 'club', icon: 'court' },
  { to: '/galeria', key: 'gallery', icon: 'image' },
];
const MENU = [['/', 'home'], ['/reservar', 'book'], ['/club', 'club'], ['/torneos', 'tournaments'], ['/eventos', 'events'], ['/shop', 'shop'], ['/restaurante', 'bolea'], ['/galeria', 'gallery']] as const;
const isOn = (to: string, path: string) => (to === '/' ? path === '/' : path.startsWith(to));

function LangToggle() {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className="flex rounded-full border border-[var(--cream-16)] p-[3px] text-[12px] font-medium">
      {(['es', 'en'] as const).map((l) => (
        <button key={l} aria-pressed={cur === l} onClick={() => void i18n.changeLanguage(l)}
          className={`h-7 w-8 rounded-full uppercase transition-colors duration-[220ms] ${cur === l ? 'bg-brand text-white' : 'text-[var(--cream-64)] hover:text-cream'}`}>{l}</button>
      ))}
    </div>
  );
}

const Glass = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button className="grid size-11 place-items-center rounded-full bg-white/70 text-cream hover:bg-white" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t('nav.close') : t('nav.menu')} onClick={onClick}>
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

  return (
    <header className="desk pointer-events-none fixed inset-x-0 top-0 z-40 px-2.5 pt-2.5 md:px-[1.6vw]">
      <nav aria-label="Principal" className="glass-nav pointer-events-auto flex h-14 items-center px-2 md:pl-5 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="mr-auto pl-2 md:pl-0"><Logo className="h-8 w-auto" /></div>
        <ul className="hidden items-center gap-1 lg:flex">
          {BAR.map((l) => {
            const on = isOn(l.to, path);
            return <li key={l.to}><Link to={l.to} aria-current={on ? 'page' : undefined} className={`flex h-10 items-center gap-2.5 whitespace-nowrap rounded-full px-4 text-[15px] transition-colors ${on ? 'bg-brand font-semibold text-white' : 'text-cream hover:bg-white/60'}`}><Icon name={l.icon} />{t(`nav.${l.key}`)}</Link></li>;
          })}
        </ul>
        <div className="flex items-center justify-end gap-2.5">
          <div className="hidden lg:block"><LangToggle /></div>
          <Link to="/torneos" aria-current={path === '/torneos' ? 'page' : undefined} className="flex h-10 items-center gap-2 rounded-full bg-brand px-5 text-[12px] font-semibold uppercase tracking-[.1em] text-white transition-[filter] hover:brightness-125"><Icon name="trophy" size={18} />{t('nav.tournaments')}</Link>
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
        </div>
      </nav>
      <Search open={searching} onClose={() => setSearching(false)} />
      {open && (
        <div id="mobile-menu" className="glass anim-rise pointer-events-auto mt-2 p-3 lg:ml-auto lg:w-[320px]">
          <ul className="grid">
            {MENU.map(([to, key]) => (
              <li key={to}><Link to={to} aria-current={isOn(to, path) ? 'page' : undefined} className={`flex h-12 items-center rounded-full px-5 text-[17px] ${isOn(to, path) ? 'bg-white font-semibold' : 'hover:bg-white/60'}`}>{t(`nav.${key}`)}</Link></li>
            ))}
          </ul>
          <div className="mt-2 flex items-center justify-between px-2 pb-1">
            <button onClick={() => { setOpen(false); setSearching(true); }} className="flex h-11 items-center gap-2 px-3 text-[15px] text-[var(--cream-64)]"><Glass />{t('nav.search')}</button>
            <LangToggle />
          </div>
        </div>
      )}
    </header>
  );
}
