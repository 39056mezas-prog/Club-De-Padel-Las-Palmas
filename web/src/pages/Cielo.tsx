import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { Arrow } from '../ui/Button';
import { Where } from '../ui/Page';
import { Link } from '../ui/SiteLink';
import { useBackdrop, useTransition } from '../app/backdrop';
import { useStore } from '../app/store';
import { prefersReducedMotion } from '../ui/motion';

/** Inicio, after the owner's picture (December 30, 2026): the club, the city and the bay at dusk fill the screen,
    with one centered title and one button. The bar and the buttons are the ones of the white look.
    Background: a slow glide over the club (cielo-loop). "Explorar club" plays the drop to the entrance pavilion
    (apertura) as a transition, then lands on La entrada.
    Both clips are Blender previews until the final render replaces them (same file names). */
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
    <section className="home desk relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-5 pb-[132px] pt-[96px] text-center text-white">
      <div aria-hidden className={`fixed inset-0 z-20 bg-[#0b0a10] transition-opacity duration-[300ms] ${diving ? 'opacity-100' : 'pointer-events-none opacity-0'}`} />
      <div aria-hidden className="home-shade absolute inset-0 -z-10" />
      <p className="anim-rise text-[15px] text-white/90">{t('kicker')}</p>
      <h1 className="anim-rise mt-4 font-title text-[clamp(46px,8.1vw,136px)] leading-[1.02] tracking-[-.025em] [animation-delay:80ms] short:text-[64px]">{t('cielo.title1')} <em className="max-sm:block">{t('cielo.title2')}</em></h1>
      <button className="desk-cta anim-rise mt-9 gap-3 [animation-delay:160ms]" onClick={explore}>{t('cielo.cta')}<Arrow /></button>
      <div className="anim-rise absolute inset-x-5 bottom-[max(24px,env(safe-area-inset-bottom))] flex items-end justify-between gap-4 text-left [animation-delay:240ms] md:inset-x-[2.8vw] md:bottom-7">
        <div className="[text-shadow:0_1px_14px_rgb(0_0_0/.55)]"><Where /></div>
        <Link to="/reservar" className="btn-line shrink-0">{t('entrada.bookCourt')}</Link>
      </div>
    </section>
  );
}
