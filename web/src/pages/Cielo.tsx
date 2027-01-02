import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Depth } from '../ui/Depth';
import { TiltButton } from '../ui/TiltButton';
import { Arrow } from '../ui/Button';
import { ScrollHint } from '../ui/ScrollHint';
import { useBackdrop, useTransition } from '../app/backdrop';
import { useStore } from '../app/store';
import { HomeSections } from './HomeSections';
import { prefersReducedMotion } from '../ui/motion';

/** 01 · Cielo — the sky over Carlos Pacheco, one button.
    Background: the 360 spin over the club (cielo-loop). "Explorar club" plays the zoom down to the
    entrance pavilion (apertura) as a transition, then lands on La entrada.
    Both clips are cut from the final graded 4K dusk render (December 31, 2026). */
export default function Cielo() {
  useMeta('home');
  const { t } = useTranslation();
  const nav = useNavigate();
  const { markVisited, setStop } = useStore();
  const [diving, setDiving] = useState(false);
  const play = useTransition((s) => s.play);
  useBackdrop('/video/cielo-loop.webp', { dim: 0, video: '/video/cielo-loop.mp4' });
  useEffect(() => setStop('sky'), [setStop]);

  const explore = () => {
    markVisited();
    if (prefersReducedMotion()) return nav('/club');
    setDiving(true); // fade the title out, then the zoom down to the pavilion
    setTimeout(() => {
      void play({ sources: [{ src: '/video/apertura.mp4', type: 'video/mp4' }], poster: '/video/apertura.webp', graded: true })
        .then(() => nav('/club'));
    }, 300);
  };

  return (
    <>
    <section className="relative grid min-h-dvh place-items-center overflow-hidden px-[var(--gutter)]">
      <div aria-hidden className={`pointer-events-none fixed inset-0 z-0 bg-ink transition-opacity duration-[850ms] ease-in ${diving ? 'opacity-100' : 'opacity-0'}`} />
      <div aria-hidden className="pointer-events-none fixed inset-0 home-shade" />
      <Depth mode="page" tilt={-7} scroll={0.22} className="relative">
      <div className={`relative text-center transition-[transform,opacity] duration-[850ms] ease-in ${diving ? 'scale-[1.08] opacity-0' : ''}`}>
        <p className="t-label anim-rise mb-7 !text-cream">{t('kicker')}</p>
        <h1 className="t-display anim-rise text-balance [animation-delay:80ms]">{t('cielo.title1')} <em>{t('cielo.title2')}</em></h1>
        <div className="anim-rise relative mt-10 [animation-delay:160ms]">
          <button className="btn-cta" onClick={explore}>{t('cielo.cta')}<Arrow /></button>
          <TiltButton className="absolute left-1/2 top-full mt-4 -translate-x-1/2" />
        </div>
      </div>
      </Depth>
      <ScrollHint className={`absolute inset-x-0 bottom-6 mx-auto ${diving ? 'opacity-0' : ''}`} />
    </section>
    <HomeSections />
    </>
  );
}
