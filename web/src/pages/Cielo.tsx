import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Button } from '../ui/Button';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { prefersReducedMotion } from '../ui/motion';

/** 01 · Cielo — the sky over Carlos Pacheco, one button. Poster until drone loop D1 arrives. */
export default function Cielo() {
  useMeta('home');
  const { t } = useTranslation();
  const nav = useNavigate();
  const { visited, markVisited, setStop } = useStore();
  const [diving, setDiving] = useState(false);
  useBackdrop('/img/aerial.webp', { dim: 0.42, pan: !visited });
  useEffect(() => setStop('sky'), [setStop]);

  const explore = () => {
    markVisited();
    if (prefersReducedMotion()) return nav('/club');
    setDiving(true); // stand-in for drone clip D2: zoom + fade into the entrance
    setTimeout(() => nav('/club'), 850);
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
