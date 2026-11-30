import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { MENU } from '../content/menu';
import { CLUB } from '../content/club';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { GlassPanel } from '../ui/GlassPanel';
import { ButtonLink } from '../ui/Button';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';

export default function Bolea() {
  useMeta('bolea');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const setStop = useStore((s) => s.setStop);
  useBackdrop('/video/loop-bolea.webp', { dim: 0.6, video: '/video/loop-bolea.mp4' });
  useEffect(() => setStop('bolea'), [setStop]);
  return (
    <>
    <section className="relative min-h-dvh px-[var(--gutter)] pb-16 pt-28">
      <div className="relative mx-auto grid max-w-[1280px] items-start gap-6 lg:grid-cols-[440px_1fr]">
        <GlassPanel strong className="p-7 md:p-8 lg:sticky lg:top-28">
          <p className="t-label">{t('bolea.kicker')}</p>
          <h1 className="t-h1 mt-3">{t('bolea.title')}</h1>
          <p className="mt-3 text-[var(--cream-64)]">{t('bolea.sub')}</p>
          {MENU.sections.map((s) => (
            <div key={s.title.es} className="mt-6">
              <p className="t-label !text-cream">{s.title[lang]}</p>
              <ul className="mt-2">
                {s.items.map((it) => (
                  <li key={it.name.es} className="flex items-baseline justify-between gap-4 border-b border-[var(--cream-16)] py-2.5 text-[15px]">
                    <span>{it.name[lang]}</span><span className="t-data text-[var(--cream-64)]">{it.price}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div className="mt-6 flex items-center justify-between">
            {MENU.isSample && <span className="t-label text-[10px]">{t('bolea.sample')}</span>}
            <a href={CLUB.instagramBolea} target="_blank" rel="noreferrer" className="text-[14px] underline decoration-[var(--cream-40)] underline-offset-4 hover:decoration-ball">@labolearestaurante</a>
          </div>
          <ButtonLink to="/club" variant="tertiary" size="sm" className="mt-6">{t('bolea.back')}</ButtonLink>
        </GlassPanel>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4">
          {MENU.gallery.map((src, i) => (
            <li key={src} className={`anim-rise overflow-hidden rounded-[18px] border border-[var(--cream-16)] ${i === 0 ? 'col-span-2 row-span-2' : ''}`} style={{ animationDelay: `${i * 60}ms` }}>
              <img src={src} alt="" loading="lazy" className="size-full object-cover" />
            </li>
          ))}
        </ul>
      </div>
    </section>
    <Footer />
    <BottomBar />
    </>
  );
}
