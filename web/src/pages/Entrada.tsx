import { useEffect, useRef, useState } from 'react';
import { useNavigate, useNavigationType } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { DiscoveryCard } from '../ui/DiscoveryCard';
import { ButtonLink } from '../ui/Button';
import { useBackdrop, useTransition, walkClip } from '../app/backdrop';
import { prefersReducedMotion } from '../ui/motion';
import { useStore } from '../app/store';

const CARDS = [
  { key: 'courts', to: '/reservar', img: '/photo/clay-dusk-sq.webp' },
  { key: 'league', to: '/torneos', img: '/photo/women-night-sq.webp' },
  { key: 'events', to: '/eventos', img: '/photo/highfive-sq.webp' },
  { key: 'shop', to: '/shop', img: '/poster/ch2b-shop.webp' },
  { key: 'restaurant', to: '/restaurante', img: '/photo/tacos-sq.webp' },
] as const;

/** 02 · La entrada — Netflix-style discovery. ← → move focus, Enter opens. */
export default function Entrada() {
  useMeta('club');
  const { t } = useTranslation();
  const nav = useNavigate();
  const setStop = useStore((s) => s.setStop);
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  useBackdrop('/photo/entrance-dusk.webp', { dim: 0.5 });
  useEffect(() => setStop('gate'), [setStop]); // camera waits at the gate, ready for the walk-in
  const navType = useNavigationType();
  const { walkedIn, setWalkedIn, tier } = useStore();
  const playClip = useTransition((s) => s.play);
  // Back from the court plays the walk reversed (plan § hand-off)
  useEffect(() => {
    if (navType === 'POP' && walkedIn && tier !== 'poster' && !prefersReducedMotion()) void playClip(walkClip('back'));
    setWalkedIn(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // the next likely clip is the walk-in: warm the cache while the visitor reads the cards
  useEffect(() => {
    if (tier === 'poster') return;
    const c = walkClip('in');
    const l = document.createElement('link');
    l.rel = 'prefetch'; l.as = 'video'; l.href = c.sources[document.createElement('video').canPlayType('video/webm') ? 0 : 1].src;
    document.head.appendChild(l);
    return () => l.remove();
  }, [tier]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input,textarea,select')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const n = (active + (e.key === 'ArrowRight' ? 1 : -1) + CARDS.length) % CARDS.length;
        setActive(n);
        (listRef.current?.querySelectorAll('a')[n] as HTMLElement | undefined)?.focus({ preventScroll: false });
      } else if (e.key === 'Enter' && document.activeElement === document.body) nav(CARDS[active].to);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [active, nav]);

  return (
    <section className="relative flex min-h-dvh flex-col justify-end px-[var(--gutter)] pb-8 pt-28 md:pb-10">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-gradient-to-t from-ink via-ink/50 to-ink/10" />
      <div className="relative mx-auto w-full max-w-[1280px]">
        <p className="t-label anim-rise mb-4">{t('entrada.kicker')}</p>
        <h1 className="t-h1 anim-rise max-w-[11ch] [animation-delay:60ms]">{t('entrada.title1')} <em className="italic">{t('entrada.title2')}</em></h1>
        <p className="anim-rise mt-4 text-[18px] text-[var(--cream-64)] [animation-delay:120ms] md:text-[22px]">{t('entrada.sub')}</p>

        <ul ref={listRef} className="no-scrollbar anim-rise -mx-[var(--gutter)] mt-10 flex snap-x snap-mandatory gap-4 overflow-x-auto px-[var(--gutter)] py-4 [animation-delay:180ms] md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-0">
          {CARDS.map((c, i) => (
            <li key={c.key} className="w-[68vw] shrink-0 snap-start sm:w-[42vw] md:w-auto">
              <DiscoveryCard
                to={c.to}
                state={c.key === 'courts' ? { walk: true } : undefined}
                img={c.img}
                title={t(`entrada.cards.${c.key}.title`)}
                desc={t(`entrada.cards.${c.key}.desc`)}
                active={active === i}
                onFocus={() => setActive(i)}
              />
            </li>
          ))}
        </ul>

        <div className="mt-6 flex items-center justify-between gap-4">
          <p className="t-label hidden md:block">{t('entrada.hint')}</p>
          <ButtonLink to="/reservar" variant="tertiary" size="sm" className="ml-auto">{t('entrada.bookCourt')}</ButtonLink>
        </div>
      </div>
    </section>
  );
}
