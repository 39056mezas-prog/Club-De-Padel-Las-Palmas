import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Arrow } from '../ui/Button';
import { Link } from '../ui/SiteLink';
import { useBackdrop, useTransition } from '../app/backdrop';
import { useStore } from '../app/store';
import { prefersReducedMotion } from '../ui/motion';

/** Inicio: the sky over Carlos Pacheco beside the white sheet.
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
      void play({ sources: [{ src: '/video/apertura.mp4', type: 'video/mp4' }], poster: '/video/apertura.webp' })
        .then(() => nav('/club'));
    }, 300);
  };

  return (
    <section className="desk relative min-h-dvh overflow-hidden">
      <div aria-hidden className={`fixed inset-0 z-20 bg-ink transition-opacity duration-[300ms] ${diving ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      {/* the club from the air stays crisp; the words sit on the same white sheet as every page */}
      <div className="desk-sheet relative mt-[46dvh] flex min-h-[54dvh] flex-col justify-center px-5 py-12 lg:mt-0 lg:min-h-dvh lg:w-[clamp(480px,43vw,760px)] lg:px-[clamp(40px,4.6vw,84px)] lg:pt-[100px]">
        <p className="anim-rise text-[15px] text-[var(--cream-64)]">{t('kicker')}</p>
        <h1 className="anim-rise mt-4 font-title text-[clamp(44px,5vw,80px)] leading-[1.02] tracking-[-.02em] [animation-delay:80ms]">{t('cielo.title1')} <br />{t('cielo.title2')}</h1>
        <p className="anim-rise mt-6 max-w-[38ch] text-[17px] leading-[1.55] text-[var(--cream-64)] [animation-delay:120ms]">{t('cielo.sub')}</p>
        <div className="anim-rise mt-10 flex flex-wrap gap-3 [animation-delay:160ms]">
          <button className="desk-cta gap-3" onClick={explore}>{t('cielo.cta')}<Arrow /></button>
          <Link to="/reservar" className="btn-line">{t('entrada.bookCourt')}</Link>
        </div>
      </div>
    </section>
  );
}
