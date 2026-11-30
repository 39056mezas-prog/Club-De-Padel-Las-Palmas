import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { ButtonLink } from './Button';
import { Search } from './Search';

const LINKS = [
  { to: '/', key: 'home', end: true },
  { to: '/reservar', key: 'courts' },
  { to: '/torneos', key: 'league' },
  { to: '/eventos', key: 'events' },
  { to: '/shop', key: 'shop' },
  { to: '/restaurante', key: 'restaurant' },
] as const;

function LangToggle() {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className="flex rounded-full border border-[var(--cream-16)] p-[3px] font-mono text-[11px] tracking-[.12em]">
      {(['es', 'en'] as const).map((l) => (
        <button
          key={l}
          aria-pressed={cur === l}
          onClick={() => void i18n.changeLanguage(l)}
          className={`h-7 w-8 rounded-full uppercase transition-colors duration-[220ms] ${cur === l ? 'bg-white/12 text-cream' : 'text-[var(--cream-40)] hover:text-cream'}`}
        >{l}</button>
      ))}
    </div>
  );
}

export function Nav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]');
      if ((e.key === '/' && !typing) || (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey))) { e.preventDefault(); setSearching(true); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => setOpen(false), [loc.pathname]);
  const isCourts = (p: string) => p.startsWith('/reservar');

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-40 px-[max(12px,calc(var(--gutter)/2))] pt-3 md:pt-4">
      <nav aria-label="Principal" className="glass pointer-events-auto mx-auto flex h-14 max-w-[1280px] items-center gap-3 rounded-full pl-4 pr-2 md:h-[60px] md:pl-5">
        <NavLink to="/" aria-label="Las Palmas Club de Pádel, inicio" className="mr-auto flex items-center">
          <img src="/img/logo-lockup.webp" alt="Las Palmas Club de Pádel" width="118" height="36" className="h-8 w-auto md:h-9" />
        </NavLink>

        <button aria-label={t('nav.search')} onClick={() => setSearching(true)} className="grid size-9 place-items-center rounded-full text-[var(--cream-64)] hover:text-cream">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        </button>

        <ul className="hidden items-center gap-1 lg:flex">
          {LINKS.map((l) => (
            <li key={l.to}>
              <NavLink
                to={l.to}
                end={'end' in l}
                className={({ isActive }) => {
                  const on = isActive || (l.key === 'courts' && isCourts(loc.pathname)) || (l.key === 'home' && loc.pathname === '/club');
                  return `relative flex h-10 items-center px-3 text-[14px] transition-colors duration-[220ms] ${on ? 'text-cream after:absolute after:inset-x-3 after:-bottom-[10px] after:h-[2px] after:rounded-full after:bg-ball' : 'text-[var(--cream-64)] hover:text-cream'}`;
                }}
              >{t(`nav.${l.key}`)}</NavLink>
            </li>
          ))}
        </ul>

        <div className="hidden lg:block"><LangToggle /></div>
        <ButtonLink to="/reservar" size="sm" arrow className="h-10 px-5">{t('nav.book')}</ButtonLink>
        <button
          className="grid size-10 place-items-center rounded-full text-cream lg:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          aria-label={open ? t('nav.close') : t('nav.menu')}
          onClick={() => setOpen((o) => !o)}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
            {open ? <path d="M4 4l10 10M14 4 4 14" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
          </svg>
        </button>
      </nav>

      <Search open={searching} onClose={() => setSearching(false)} />
      {open && (
        <div id="mobile-menu" className="glass glass-strong anim-rise pointer-events-auto mx-auto mt-2 max-w-[1280px] rounded-[24px] p-3 lg:hidden">
          <ul className="grid">
            {LINKS.map((l) => (
              <li key={l.to}>
                <NavLink to={l.to} end={'end' in l} className={({ isActive }) => `flex h-12 items-center rounded-[14px] px-4 font-serif text-[26px] ${isActive ? 'bg-white/6 text-cream' : 'text-[var(--cream-64)]'}`}>{t(`nav.${l.key}`)}</NavLink>
              </li>
            ))}
          </ul>
          <div className="mt-2 flex justify-end px-2 pb-1"><LangToggle /></div>
        </div>
      )}
    </header>
  );
}
