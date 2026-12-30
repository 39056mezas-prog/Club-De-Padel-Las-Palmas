import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Depth } from '../ui/Depth';
import { TiltButton } from '../ui/TiltButton';
import { Arrow } from '../ui/Button';
import { useBackdrop, useTransition } from '../app/backdrop';
import { useStore } from '../app/store';
import { HomeSections } from './HomeSections';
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
        <p className="t-label anim-rise mb-6 !text-cream">{t('kicker')}</p>
        <h1 className="t-display anim-rise text-balance [animation-delay:80ms]">{t('cielo.title1')} <em>{t('cielo.title2')}</em></h1>
        <div className="anim-rise relative mt-10 [animation-delay:160ms]">
          <button className="btn-cta h-[58px] px-8 !text-[14px]" onClick={explore}>{t('cielo.cta')}<Arrow /></button>
          <TiltButton className="absolute left-1/2 top-full mt-4 -translate-x-1/2" />
        </div>
      </div>
      </Depth>
      <a href="#canchas" onClick={(e) => { e.preventDefault(); document.getElementById('canchas')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }}
        className={`absolute inset-x-0 bottom-6 mx-auto flex h-12 w-fit items-center gap-3 px-4 text-[15px] text-cream/90 transition-opacity hover:text-cream ${diving ? 'opacity-0' : ''}`}>
        {t('home.scroll')}<svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" /></svg>
      </a>
    </section>
    <HomeSections />
    </>
  );
}
