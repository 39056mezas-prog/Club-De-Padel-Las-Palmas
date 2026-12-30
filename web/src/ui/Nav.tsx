import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { useTranslation } from 'react-i18next';
import { Search } from './Search';

/** One bar for the whole site (the owner's choice, December 30, 2026): the same links, order, sizes and button on every
    page, with no icons on the links. A page never changes the bar; the booking pages only turn its colors to white. */
const LINKS = [
  { to: '/', key: 'home', on: ['/', '/club'] },
  { to: '/reservar', key: 'courts' },
  { to: '/torneos', key: 'league' },
  { to: '/eventos', key: 'events' },
  { to: '/shop', key: 'shop' },
  { to: '/restaurante', key: 'restaurant' },
  { to: '/galeria', key: 'gallery' },
] as const;
const isOn = (l: (typeof LINKS)[number], path: string) => ('on' in l ? (l.on as readonly string[]).includes(path) : path.startsWith(l.to));

function LangToggle() {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className="flex rounded-full border border-[var(--cream-16)] p-[3px] font-mono text-[11px] tracking-[.1em]">
      {(['es', 'en'] as const).map((l) => (
        <button key={l} aria-pressed={cur === l} onClick={() => void i18n.changeLanguage(l)}
          className={`h-7 w-8 rounded-full uppercase light:aria-pressed:bg-brand light:aria-pressed:text-white transition-colors duration-[220ms] ${cur === l ? 'text-cream bg-white/12' : 'text-[var(--cream-64)] hover:text-cream'}`}>{l}</button>
      ))}
    </div>
  );
}

const Glass = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button className="grid size-10 place-items-center rounded-full text-cream lg:hidden" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t('nav.close') : t('nav.menu')} onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
        {open ? <path d="M4 4l10 10M14 4 4 14" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
      </svg>
    </button>
  );
}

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
  const header = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    const onDown = (e: PointerEvent) => { if (!header.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('keydown', onKey); addEventListener('pointerdown', onDown);
    return () => { removeEventListener('keydown', onKey); removeEventListener('pointerdown', onDown); };
  }, [open]);
  /** A tap on the page you are already on closes the menu and goes back to its top. */
  const tap = (to: string) => () => { if (to === path) { setOpen(false); window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } };

  const menu = open && (
    <div id="mobile-menu" className="glass glass-strong anim-rise pointer-events-auto mt-2 rounded-[24px] p-3 lg:hidden">
      <ul className="grid">
        {LINKS.map((l) => {
          const on = isOn(l, path);
          return <li key={l.to}><Link to={l.to} onClick={tap(l.to)} aria-current={on ? 'page' : undefined} className={`flex h-12 items-center rounded-[14px] px-4 text-[20px] font-light light:rounded-full light:px-5 light:text-[17px] light:font-normal ${on ? 'bg-white/6 text-cream light:bg-white light:font-semibold' : 'text-[var(--cream-64)] light:text-cream light:hover:bg-white/60'}`}>{t(`nav.${l.key}`)}</Link></li>;
        })}
      </ul>
      <div className="mt-2 flex items-center justify-between px-2 pb-1">
        <button onClick={() => { setOpen(false); setSearching(true); }} className="flex h-10 items-center gap-2 px-2 text-[14px] text-[var(--cream-64)]"><Glass />{t('nav.search')}</button>
        <LangToggle />
      </div>
    </div>
  );
  const search = <Search open={searching} onClose={() => setSearching(false)} />;

  return (
    <header ref={header} className="pointer-events-none fixed inset-x-0 top-0 z-40 px-2.5 pt-2.5 md:px-[1.6vw]">
      <nav aria-label="Principal" className="glass-nav pointer-events-auto flex h-14 items-center rounded-full px-2 font-sans md:pl-5 lg:grid lg:grid-cols-[1fr_auto_1fr]">
        <div className="mr-auto pl-2 md:pl-0">
          <Link to="/" onClick={tap('/')} aria-label="Las Palmas Club de Pádel, inicio" className="flex h-14 w-fit shrink-0 items-center pr-3"><img src="/img/logo-lockup.webp" alt="" width="118" height="36" className="h-8 w-auto" /></Link>
        </div>
        <ul className="hidden items-center lg:flex xl:gap-1">
          {LINKS.map((l) => {
            const on = isOn(l, path);
            return <li key={l.to}><Link to={l.to} onClick={tap(l.to)} aria-current={on ? 'page' : undefined}
              className={`relative flex h-10 items-center whitespace-nowrap px-3 text-[14px] xl:px-4 ${on ? 'text-cream after:absolute after:inset-x-3 after:bottom-0 after:h-[2px] after:bg-ball light:after:bg-brand' : 'text-cream/85 hover:text-cream'}`}>{t(`nav.${l.key}`)}</Link></li>;
          })}
        </ul>
        <div className="flex items-center justify-end gap-2.5">
          <button aria-label={t('nav.search')} onClick={() => setSearching(true)} className="hidden size-10 place-items-center rounded-full text-cream/85 hover:text-cream lg:grid"><Glass /></button>
          <div className="hidden lg:block"><LangToggle /></div>
          <Link to="/reservar" onClick={tap('/reservar')} className="flex h-10 items-center gap-3 rounded-full bg-ball px-5 text-[14px] font-medium text-ink hover:brightness-110 light:bg-brand light:text-white">{t('nav.book')}<span aria-hidden className="text-[18px] leading-none">›</span></Link>
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
        </div>
      </nav>
      {search}{menu}
    </header>
  );
}
