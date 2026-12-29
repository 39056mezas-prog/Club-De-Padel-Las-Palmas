import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Arrow } from '../ui/Button';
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
  useBackdrop('/video/cielo-loop.webp', { dim: 0.5, video: '/video/cielo-loop.mp4' });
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
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-[linear-gradient(115deg,rgba(96,28,20,.5),transparent_42%),linear-gradient(200deg,rgba(60,78,88,.3),transparent_50%),linear-gradient(0deg,rgba(7,20,16,.85),transparent_55%)]" />
      <div className={`relative text-center transition-[transform,opacity] duration-[850ms] ease-in ${diving ? 'scale-[1.08] opacity-0' : ''}`}>
        <p className="t-label anim-rise mb-6 !text-cream">{t('kicker')}</p>
        <h1 className="t-display anim-rise text-balance [animation-delay:80ms]">{t('cielo.title1')} <em>{t('cielo.title2')}</em></h1>
        <div className="anim-rise mt-10 [animation-delay:160ms]">
          <button className="btn-cta h-[58px] px-8 !text-[14px]" onClick={explore}>{t('cielo.cta')}<Arrow /></button>
        </div>
      </div>
      <div className="t-label fixed bottom-7 left-[2.8vw] z-10 hidden md:block">
        <span className="mb-3 flex gap-2" aria-hidden><i className="h-[4px] w-[54px] rounded bg-ball" />{[1, 2, 3, 4].map((k) => <i key={k} className="h-[4px] w-7 rounded bg-white/25" />)}</span>
        {t('cielo.step')}
      </div>
    </section>
  );
}
