import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Link } from '../ui/SiteLink';
import { toPlaytomic } from '../lib/bookOn';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { DiscoveryCard } from '../ui/DiscoveryCard';
import { Arrow } from '../ui/Button';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';

const CARDS = [
  { key: 'courts', to: '/reservar', img: '/photo/court-dusk-sq.webp' },
  { key: 'league', to: '/torneos', img: '/photo/women-night-sq.webp' },
  { key: 'events', to: '/eventos', img: '/photo/social-buckets-sq.webp' },
  { key: 'shop', to: '/shop', img: '/poster/ch2b-shop.webp' },
  { key: 'restaurant', to: '/restaurante', img: '/photo/dish-plate-sq.webp' },
] as const;

/** 02 · La entrada — Netflix-style discovery. ← → move focus, Enter opens. */
export default function Entrada() {
  useMeta('club');
  const { t } = useTranslation();
  const nav = useNavigate();
  const setStop = useStore((s) => s.setStop);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  useBackdrop('/photo/entrance-day.webp', { dim: 0.12 });
  useEffect(() => setStop('map'), [setStop]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const n = (active + (e.key === 'ArrowRight' ? 1 : -1) + CARDS.length) % CARDS.length;
        setActive(n);
        (listRef.current?.querySelectorAll('a')[n] as HTMLElement | undefined)?.focus({ preventScroll: false });
      } else if (e.key === 'Enter' && document.activeElement === document.body) {
        const out = toPlaytomic(CARDS[active].to);
        if (out) window.open(out, '_blank', 'noopener'); else nav(CARDS[active].to);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [active, nav]);

  return (
    <section className="relative flex min-h-dvh flex-col justify-end px-5 pb-6 pt-28 md:px-[2.8vw]">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[linear-gradient(90deg,rgb(4_24_15/.96)_4%,rgb(4_24_15/.72)_30%,transparent_58%),linear-gradient(0deg,rgb(4_24_15)_14%,rgb(4_24_15/.86)_42%,transparent_62%)]" />
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-ink/45 md:hidden" />
      <div className="relative">
        <p className="anim-rise flex items-center gap-4 font-mono text-[12px] uppercase tracking-[.2em] max-md:text-[10px] text-[var(--color-ball-text)] md:ml-5">{t('entrada.kicker')}<i aria-hidden className="h-px w-28 max-md:w-10 bg-gradient-to-r from-ball to-transparent" /></p>
        <h1 className="anim-rise mt-4 font-title text-[clamp(46px,6.1vw,98px)] leading-[.98] tracking-[-.02em] text-white [animation-delay:60ms] md:ml-5">{t('entrada.title1')}<br /><em>{t('entrada.title2')}</em></h1>
        <p className="anim-rise mt-4 text-[18px] text-cream/80 [animation-delay:120ms] md:ml-5 md:text-[21px]">{t('entrada.sub')}</p>

        <ul ref={listRef} className="no-scrollbar anim-rise -mx-5 mt-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 py-3 [animation-delay:180ms] md:mx-0 md:grid md:grid-cols-5 md:gap-[15px] md:overflow-visible md:px-0">
          {CARDS.map((c, i) => (
            <li key={c.key} className="w-[68vw] shrink-0 snap-center sm:w-[42vw] md:w-auto">
              <DiscoveryCard to={c.to} img={c.img} title={t(`entrada.cards.${c.key}.title`)} desc={t(`entrada.cards.${c.key}.desc`)} active={active === i} onFocus={() => setActive(i)} />
            </li>
          ))}
        </ul>

        <Link to="/reservar" className="ml-auto mt-2 flex h-12 w-fit items-center gap-3 rounded-full border border-[var(--cream-40)] px-6 text-[14px] hover:border-cream">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg>
          {t('entrada.bookCourt')}<Arrow />
        </Link>
      </div>
    </section>
  );
}
