import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Button } from '../ui/Button';
import { useBackdrop, useTransition } from '../app/backdrop';
import { useStore } from '../app/store';
import { prefersReducedMotion } from '../ui/motion';

/** 01 · Cielo — the sky over Carlos Pacheco, one button.
    Background: the 360 spin over the club (cielo-loop). "Explorar club" plays the zoom down to the
    entrance pavilion (apertura) as a transition, then lands on La entrada.
    Both clips are the Blender previews until the Higgsfield versions replace them (same file names). */
export default function Cielo() {
  useMeta('home');
  const { t } = useTranslation();
  const nav = useNavigate();
  const { markVisited, setStop } = useStore();
  const [diving, setDiving] = useState(false);
  const play = useTransition((s) => s.play);
  useBackdrop('/video/cielo-loop.webp', { dim: 0.28, video: '/video/cielo-loop.mp4' });
  useEffect(() => setStop('sky'), [setStop]);

  const explore = () => {
    markVisited();
    if (prefersReducedMotion()) return nav('/club');
    setDiving(true); // fade the title out, then the zoom down to the pavilion
    setTimeout(() => {
      void play({ sources: [{ src: '/video/apertura.mp4', type: 'video/mp4' }], poster: '/video/apertura.webp' })
        .then(() => nav('/club'));
    }, 300);
  };

  return (
    <section className="relative grid min-h-dvh place-items-center overflow-hidden px-[var(--gutter)]">
      <div aria-hidden className={`pointer-events-none fixed inset-0 z-0 bg-ink transition-opacity duration-[850ms] ease-in ${diving ? 'opacity-100' : 'opacity-0'}`} />
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[radial-gradient(ellipse_at_50%_55%,transparent_0%,rgba(7,20,16,.55)_75%)]" />
      <div className={`relative text-center transition-[transform,opacity] duration-[850ms] ease-in ${diving ? 'scale-[1.08] opacity-0' : ''}`}>
        <p className="t-label anim-rise mb-6">{t('kicker')}</p>
        <h1 className="t-display anim-rise text-balance [animation-delay:80ms]">{t('cielo.title')}</h1>
        <div className="anim-rise mt-10 [animation-delay:160ms]">
          <Button size="lg" arrow onClick={explore}>{t('cielo.cta')}</Button>
        </div>
      </div>
      <div className="t-label fixed bottom-6 left-[var(--gutter)] z-10 hidden items-center gap-3 md:flex">
        <span className="flex gap-1.5" aria-hidden>
          <i className="h-[2px] w-8 rounded bg-ball" /><i className="h-[2px] w-5 rounded bg-white/20" /><i className="h-[2px] w-5 rounded bg-white/20" /><i className="h-[2px] w-5 rounded bg-white/20" />
        </span>
        {t('cielo.step')}
      </div>
    </section>
  );
}
