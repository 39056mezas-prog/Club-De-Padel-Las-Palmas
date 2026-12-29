import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import { COURTS, courtKind } from '../content/courts';
import { menuSections } from '../content/menu';
import { ON_PLAYTOMIC, toPlaytomic } from '../lib/bookOn';
import type { ClubEvent } from '../content/events';
import type { Product } from '../content/products';

interface Hit { group: 'pages' | 'courts' | 'events' | 'products' | 'menu'; label: string; sub?: string; to: string; state?: unknown }
const norm = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** Site search: pages, courts, events, Shop items and La Bolea's menu. Opens with / or ⌘K. */
export function Search({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const nav = useNavigate();
  const dlg = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const [events, setEvents] = useState<ClubEvent[]>([]);
  const [products, setProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (open) { dlg.current?.showModal(); setQ(''); setSel(0); setTimeout(() => input.current?.focus(), 0);
      void api.events().then(setEvents); void api.products().then(setProducts); }
    else dlg.current?.close();
  }, [open]);

  const all = useMemo<Hit[]>(() => [
    { group: 'pages', label: t('nav.home'), to: '/' },
    { group: 'pages', label: t('nav.courts'), sub: t('entrada.cards.courts.desc'), to: '/reservar' },
    { group: 'pages', label: t('nav.league'), sub: 'Palmas Padel League 2026', to: '/torneos' },
    { group: 'pages', label: t('nav.events'), to: '/eventos' },
    { group: 'pages', label: t('nav.shop'), to: '/shop' },
    { group: 'pages', label: t('gallery.eyebrow'), to: '/galeria' },
    { group: 'pages', label: 'La Bolea', sub: t('nav.restaurant'), to: '/restaurante' },
    ...(ON_PLAYTOMIC ? [] : COURTS).map((c) => ({ group: 'courts' as const, label: c.name[lang], sub: `${courtKind(c, lang)} · ${c.meta[lang]}`, to: '/reservar', state: { court: c.n } })),
    ...events.map((e) => ({ group: 'events' as const, label: e.title, sub: `${t(`events.types.${e.type}`)} · ${new Date(e.starts_at).toLocaleDateString(lang === 'en' ? 'en-US' : 'es-MX', { weekday: 'short', day: 'numeric', month: 'short' })}`, to: '/eventos' })),
    ...products.map((p) => ({ group: 'products' as const, label: p.name, sub: p.kind[lang], to: '/shop' })),
    ...menuSections().flatMap((s) => s.items.map((it) => ({ group: 'menu' as const, label: it.name[lang], sub: s.title[lang], to: '/restaurante' }))),
  ], [t, lang, events, products]);

  const hits = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return all.filter((h) => h.group === 'pages');
    return all.filter((h) => norm(`${h.label} ${h.sub ?? ''}`).includes(n)).slice(0, 12);
  }, [q, all]);

  const go = (h: Hit) => {
    onClose();
    const out = toPlaytomic(h.to);
    if (out) window.open(out, '_blank', 'noopener'); else nav(h.to, { state: h.state });
  };

  return (
    <dialog ref={dlg} onClose={onClose} onClick={(e) => { if (e.target === dlg.current) onClose(); }} aria-label={t('search.title')}
      className="pointer-events-auto mx-auto mt-[12vh] w-[min(92vw,640px)] rounded-[30px] bg-ink p-0 text-cream shadow-[0_24px_60px_-20px_rgb(8_20_14/.45)] backdrop:bg-black/35 backdrop:backdrop-blur-sm">
      <div className="flex items-center gap-3 border-b border-[var(--cream-16)] px-5">
        <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden><circle cx="7" cy="7" r="5.2" stroke="currentColor" strokeWidth="1.5" /><path d="m11 11 3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
        <input ref={input} data-bare value={q} onChange={(e) => { setQ(e.target.value); setSel(0); }} placeholder={t('search.placeholder')} aria-label={t('search.title')}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(s + 1, hits.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(s - 1, 0)); }
            if (e.key === 'Enter' && hits[sel]) go(hits[sel]);
          }}
          className="h-14 flex-1 bg-transparent text-[16px] outline-none focus-visible:outline-none placeholder:text-[var(--cream-64)]" />
        <kbd className="t-label rounded-[6px] border border-[var(--cream-16)] px-1.5 !text-[12px]">Esc</kbd>
      </div>
      <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
        {!hits.length && <li className="p-4 text-[var(--cream-64)]">{t('search.empty', { q })}</li>}
        {hits.map((h, i) => (
          <li key={`${h.group}-${h.label}-${i}`} role="option" aria-selected={i === sel}>
            <button onMouseEnter={() => setSel(i)} onClick={() => go(h)}
              className={`flex w-full items-center gap-3 rounded-[14px] px-3 py-2.5 text-left ${i === sel ? 'bg-white' : ''}`}>
              <span className="t-label w-20 shrink-0 !text-[13px]">{t(`search.groups.${h.group}`)}</span>
              <span className="min-w-0 flex-1"><span className="block truncate">{h.label}</span>{h.sub && <span className="block truncate text-[13px] text-[var(--cream-64)]">{h.sub}</span>}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="t-label border-t border-[var(--cream-16)] px-5 py-3 !text-[13px]">{t('search.hint')}</p>
    </dialog>
  );
}
