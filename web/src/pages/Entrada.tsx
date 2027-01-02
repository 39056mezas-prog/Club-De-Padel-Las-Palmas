import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { Link } from '../ui/SiteLink';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { DiscoveryCard } from '../ui/DiscoveryCard';
import { Arrow } from '../ui/Button';
import { ScrollHint } from '../ui/ScrollHint';
import { ClubSections } from './ClubSections';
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
  // The owner's ask (January 2, 2027): the 3D render, not the photo. It is the last picture of the final dusk film, where the zoom from the home page lands.
  useBackdrop('/photo/entrance-render.webp', { dim: 0, pos: '58% 0%' });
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
        nav(CARDS[active].to);
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [active, nav]);

  return (
    <>
    <section className="relative flex min-h-dvh flex-col justify-end px-5 pb-8 pt-28 md:pb-12 md:px-[2.8vw] lg:px-[5vw] xl:px-[var(--gutter)]">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[linear-gradient(90deg,rgb(4_24_15/.96)_4%,rgb(4_24_15/.72)_28%,transparent_50%),linear-gradient(0deg,rgb(4_24_15)_14%,rgb(4_24_15/.86)_36%,transparent_56%)]" />
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-ink/30 md:hidden" />
      <div className="relative">
        <p className="anim-rise flex items-center gap-4 font-mono text-[11px] uppercase tracking-[.2em] max-md:text-[10px] text-[var(--color-ball-text)]">{t('entrada.kicker')}<i aria-hidden className="h-px w-28 max-md:w-10 bg-gradient-to-r from-ball to-transparent" /></p>
        <h1 className="anim-rise mt-4 font-title text-[clamp(32px,3.5vw,52px)] leading-[1.06] tracking-[-.02em] text-white [animation-delay:60ms]">{t('entrada.title1')}<br /><em>{t('entrada.title2')}</em></h1>
        <p className="anim-rise mt-4 text-[15px] text-cream/80 [animation-delay:120ms]">{t('entrada.sub')}</p>

        <ul ref={listRef} className="no-scrollbar anim-rise -mx-5 mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 py-3 [animation-delay:180ms] md:mx-0 md:grid md:grid-cols-5 md:gap-6 md:overflow-visible md:px-0">
          {CARDS.map((c, i) => (
            <li key={c.key} className="w-[50vw] shrink-0 snap-center sm:w-[34vw] md:w-auto">
              <DiscoveryCard to={c.to} img={c.img} title={t(`entrada.cards.${c.key}.title`)} desc={t(`entrada.cards.${c.key}.desc`)} active={active === i} onFocus={() => setActive(i)} />
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <ScrollHint className="-ml-4" />
        <Link to="/reservar" className="flex h-11 w-fit items-center gap-2.5 rounded-full border border-[var(--cream-40)] px-5 text-[13px] lg:h-10 hover:border-cream">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden><path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4" /></svg>
          {t('entrada.bookCourt')}<Arrow />
        </Link>
        </div>
      </div>
    </section>
    <ClubSections />
    </>
  );
}
