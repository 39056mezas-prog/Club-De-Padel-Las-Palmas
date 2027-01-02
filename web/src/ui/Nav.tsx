import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { useTranslation } from 'react-i18next';
import { Search } from './Search';

/** One bar for the whole site (the owner's choice, December 30, 2026): the same tabs, order, sizes and button on every
    page, with no icons on the links. A page never changes the bar.
    The owner found seven links in a row too crowded, so they live in two drop-down tabs. */
type Leaf = { to: string; key: string; on?: string[] };
type Tab = Leaf | { key: string; items: Leaf[] };
const TABS: Tab[] = [
  { to: '/', key: 'home', on: ['/', '/club'] },
  { key: 'play', items: [{ to: '/reservar', key: 'courts' }, { to: '/torneos', key: 'league' }, { to: '/eventos', key: 'events' }] },
  { key: 'theClub', items: [{ to: '/restaurante', key: 'restaurant' }, { to: '/shop', key: 'shop' }, { to: '/galeria', key: 'gallery' }] },
];
const isOn = (l: Tab, path: string): boolean => ('items' in l ? l.items.some((i) => isOn(i, path)) : l.on ? l.on.includes(path) : path.startsWith(l.to));

const Chevron = ({ up }: { up: boolean }) => <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-[220ms] ${up ? 'rotate-180' : ''}`}><path d="m2 3.5 3 3 3-3" /></svg>;

const tabClass = (on: boolean) => `relative flex h-9 items-center gap-2 whitespace-nowrap px-4 text-[13px] ${on ? 'text-cream after:absolute after:inset-x-4 after:bottom-0 after:h-[2px] after:bg-ball light:after:bg-brand' : 'text-cream/85 hover:text-cream'}`;

/** A drop-down tab: opens under the mouse, with a tap or with the keyboard. Closes with Esc, or when the mouse or the focus leaves. */
function DropTab({ tab, path, tap }: { tab: Extract<Tab, { items: Leaf[] }>; path: string; tap: (to: string) => () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const hover = useRef(false);
  const timer = useRef(0);
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => setOpen(false), [path]);
  const id = `tab-${tab.key}`;
  return (
    <li className="relative"
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') { clearTimeout(timer.current); hover.current = true; setOpen(true); } }}
      onPointerLeave={(e) => { if (e.pointerType === 'mouse') { hover.current = false; timer.current = window.setTimeout(() => setOpen(false), 160); } }}
      onBlur={(e) => { if (!hover.current && !e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => { if (e.key === 'Escape' && open) { setOpen(false); button.current?.focus(); } }}>
      <button ref={button} aria-expanded={open} aria-controls={id} onClick={(e) => { e.currentTarget.focus(); setOpen((o) => hover.current || !o); }} className={tabClass(isOn(tab, path))}>{t(`nav.${tab.key}`)}<Chevron up={open} /></button>
      {open && (
        <div id={id} className="absolute left-1/2 top-full w-[200px] -translate-x-1/2 pt-4">
          <ul className="nav-drop anim-fade rounded-[18px] p-2">
            {tab.items.map((l) => {
              const on = isOn(l, path);
              return <li key={l.to}><Link to={l.to} onClick={() => { tap(l.to)(); setOpen(false); }} aria-current={on ? 'page' : undefined}
                className={`flex h-11 items-center rounded-[12px] px-4 text-[14px] ${on ? 'bg-white/8 text-cream light:bg-brand/10' : 'text-cream/85 hover:bg-white/6 hover:text-cream light:hover:bg-brand/6'}`}>{t(`nav.${l.key}`)}</Link></li>;
            })}
          </ul>
        </div>
      )}
    </li>
  );
}

/** The phone menu: the same tabs as the bar. A drop-down tab opens in place, and the one with the current page starts open. */
function PhoneTabs({ path, tap }: { path: string; tap: (to: string) => () => void }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(() => TABS.find((x) => 'items' in x && isOn(x, path))?.key);
  const row = 'flex h-12 w-full items-center justify-between rounded-[14px] px-4 text-[17px] font-light light:text-[18px] light:font-normal';
  const leaf = (l: Leaf, cls: string) => {
    const on = isOn(l, path);
    return <li key={l.to}><Link to={l.to} onClick={tap(l.to)} aria-current={on ? 'page' : undefined} className={`${cls} ${on ? 'bg-white/8 text-cream light:bg-white light:font-semibold' : 'text-cream/85 light:hover:bg-white/60'}`}>{t(`nav.${l.key}`)}</Link></li>;
  };
  return (
    <ul className="grid gap-1">
      {TABS.map((tab) => !('items' in tab) ? leaf(tab, row) : (
        <li key={tab.key}>
          <button aria-expanded={open === tab.key} aria-controls={`phone-${tab.key}`} onClick={() => setOpen((o) => (o === tab.key ? undefined : tab.key))} className={`${row} text-cream`}>{t(`nav.${tab.key}`)}<Chevron up={open === tab.key} /></button>
          {open === tab.key && <ul id={`phone-${tab.key}`} className="anim-fade grid pb-2 pl-4">{tab.items.map((l) => leaf(l, 'flex h-11 items-center rounded-[12px] px-4 text-[15px]'))}</ul>}
        </li>
      ))}
    </ul>
  );
}

function LangToggle() {
  const { i18n } = useTranslation();
  const cur = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div role="group" aria-label="Idioma / Language" className="flex rounded-full border border-[var(--cream-16)] p-[3px] font-mono text-[10px] tracking-[.1em]">
      {(['es', 'en'] as const).map((l) => (
        <button key={l} aria-pressed={cur === l} onClick={() => void i18n.changeLanguage(l)}
          className={`h-6 w-7 rounded-full uppercase light:aria-pressed:bg-brand light:aria-pressed:text-white transition-colors duration-[220ms] ${cur === l ? 'text-cream bg-white/12' : 'text-[var(--cream-64)] hover:text-cream'}`}>{l}</button>
      ))}
    </div>
  );
}

const Glass = () => <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>;

function MenuButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button className="relative grid size-9 place-items-center rounded-full border after:absolute after:-inset-1 after:content-[''] border-[var(--cream-40)] text-cream lg:hidden" aria-expanded={open} aria-controls="mobile-menu" aria-label={open ? t('nav.close') : t('nav.menu')} onClick={onClick}>
      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {open ? <path d="M4 4l10 10M14 4 4 14" /> : <path d="M2 5h14M2 9h14M2 13h14" />}
      </svg>
    </button>
  );
}

export function Nav() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [top, setTop] = useState(() => scrollY < 12);
  useEffect(() => { const on = () => setTop(scrollY < 12); on(); addEventListener('scroll', on, { passive: true }); return () => removeEventListener('scroll', on); }, []);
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
      <PhoneTabs path={path} tap={tap} />
      <div className="mt-2 flex items-center justify-between px-2 pb-1">
        <button onClick={() => { setOpen(false); setSearching(true); }} className="flex h-10 items-center gap-2 px-2 text-[14px] text-[var(--cream-64)]"><Glass />{t('nav.search')}</button>
        <LangToggle />
      </div>
    </div>
  );
  const search = <Search open={searching} onClose={() => setSearching(false)} />;

  return (
    <header ref={header} className="pointer-events-none fixed inset-x-0 top-0 z-40 px-2.5 pt-2.5 md:px-[1.6vw]">
      <nav aria-label="Principal" className={`glass-nav ${top ? 'nav-bare' : ''} pointer-events-auto flex h-12 items-center rounded-full px-1.5 font-sans md:pl-5 lg:grid lg:grid-cols-[1fr_auto_1fr]`}>
        <div className="mr-auto pl-2 md:pl-0">
          {/* The owner's ask (January 2, 2027): the logo leads to the welcome page, not to the home film. "Inicio" still does. */}
          <Link to="/club" onClick={tap('/club')} aria-label="Las Palmas Club de Pádel, bienvenida" className="flex h-12 w-fit shrink-0 items-center pr-3"><img src="/img/logo-lockup.webp" alt="" width="118" height="36" className="h-8 w-auto lg:h-7" /></Link>
        </div>
        <ul className="hidden items-center gap-2 lg:flex">
          {TABS.map((tab) => 'items' in tab ? <DropTab key={tab.key} tab={tab} path={path} tap={tap} /> : (
            <li key={tab.key}><Link to={tab.to} onClick={tap(tab.to)} aria-current={isOn(tab, path) ? 'page' : undefined} className={tabClass(isOn(tab, path))}>{t(`nav.${tab.key}`)}</Link></li>
          ))}
        </ul>
        <div className="flex items-center justify-end gap-2.5">
          <button aria-label={t('nav.search')} onClick={() => setSearching(true)} className="hidden size-9 place-items-center rounded-full text-cream/85 hover:text-cream lg:grid"><Glass /></button>
          <div className="hidden lg:block"><LangToggle /></div>
          <Link to="/reservar" onClick={tap('/reservar')} className="relative flex h-9 items-center gap-2 rounded-full bg-ball px-4 text-[13px] after:absolute after:-inset-y-1 after:inset-x-0 after:content-[''] font-medium text-ink hover:brightness-110 light:bg-brand light:text-white">{t('nav.book')}<span aria-hidden className="text-[16px] leading-none">›</span></Link>
          <MenuButton open={open} onClick={() => setOpen((o) => !o)} />
        </div>
      </nav>
      {search}{menu}
    </header>
  );
}
