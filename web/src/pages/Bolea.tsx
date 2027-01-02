import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { MENU, menuSections } from '../content/menu';
import { FOOD } from '../content/photos';
import { CLUB } from '../content/club';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Depth } from '../ui/Depth';
import { BottomBar } from '../ui/BottomBar';
import { Lightbox } from '../ui/Lightbox';
import { Directions } from '../ui/Directions';
import { ClubLinks } from '../ui/ClubLinks';
import { Footer } from '../ui/Footer';

/** 03 · La Bolea: the bar at dusk on top (the owner's ask, January 2, 2027), the menu on one side and its food on the other, then the map. */
export default function Bolea() {
  useMeta('bolea');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const setStop = useStore((s) => s.setStop);
  const [at, setAt] = useState<number | null>(null);
  useBackdrop('solid');
  useEffect(() => setStop('bolea'), [setStop]);
  return (
    <>
    {/* The bar with its sign: the menu starts low enough to leave the sign uncovered. */}
    <div aria-hidden data-hero className="absolute inset-x-0 top-0 h-[64svh] min-h-[440px] overflow-hidden md:h-[92svh] md:min-h-[600px]">
      <Depth tilt={14} scroll={50}><img src="/photo/entrance-dusk.webp" alt="" fetchPriority="high" className="size-full object-cover object-[46%_50%]" /></Depth>
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_20_16/.7),transparent_24%),linear-gradient(0deg,var(--color-ink)_2%,rgb(7_20_16/.6)_26%,transparent_52%)]" />
    </div>
    <section className="relative mx-auto grid max-w-[calc(1080px+2*var(--gutter))] items-center gap-12 px-[var(--gutter)] pb-4 pt-[max(46svh,320px)] md:pb-20 md:pt-[max(60svh,400px)] lg:grid-cols-[minmax(0,320px)_1fr] lg:gap-[80px]">
      <div className="glass-card anim-rise px-[26px] pb-6 pt-8 md:pt-[46px] lg:self-start">
        <p className="text-[13px]">{t('bolea.kicker')}</p>
        <h1 className="t-light mt-3">{t('bolea.title')}</h1>
        <p className="mt-3 text-[14px] font-light leading-[22px] text-[var(--cream-64)]">{t('bolea.sub')}</p>
        {menuSections().map((s) => (
          <div key={s.title.es} className="mt-6">
            <h2 className="t-tag !text-[var(--color-ball-text)]">{s.title[lang]}</h2>
            <ul className="mt-2">
              {s.items.map((it) => (
                <li key={it.name.es} className="flex items-baseline gap-2 py-[4px] text-[13px] leading-5">
                  <span>{it.name[lang]}</span><i aria-hidden className="flex-1 border-b border-dotted border-[var(--cream-40)]" /><span className="text-[var(--cream-64)]">{it.price}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {!menuSections().length && <p className="mt-6 text-[15px] leading-[22px]">{t('bolea.ask')}</p>}
        {MENU.isSample && menuSections().length > 0 && <p className="mt-5 text-[10px] italic text-[var(--cream-64)]">{t('bolea.sample')}</p>}
        <a href={CLUB.instagramBolea} target="_blank" rel="noreferrer" className="mt-4 inline-block font-mono text-[11px] tracking-[.08em] text-[var(--cream-64)] hover:text-cream">@labolearestaurante</a>
      </div>
      <ul className="grid grid-cols-2 gap-3 lg:self-start md:gap-5 md:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        {FOOD.map((p, i) => (
          <li key={p.id} className={`anim-rise ${i === 0 ? 'col-span-2' : ''}`} style={{ animationDelay: `${i * 50}ms` }}>
            <button onClick={() => setAt(i)} aria-label={p[lang]} className={`photo-tile group w-full ${i === 0 ? 'aspect-[2.04/1]' : 'aspect-square'}`}>
              <Depth tilt={6} scroll={14}><img src={`/photo/${p.id}${i === 0 ? '' : '-sq'}.webp`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" /></Depth>
            </button>
          </li>
        ))}
      </ul>
      <Lightbox set={FOOD} at={at} onAt={setAt} />
    </section>
    <section className="relative px-[var(--gutter)] pt-28 md:pt-36"><div className="mx-auto max-w-[1080px]"><Directions /></div></section>
    <ClubLinks here="restaurant" />
    <Footer />
    <BottomBar />
    </>
  );
}
