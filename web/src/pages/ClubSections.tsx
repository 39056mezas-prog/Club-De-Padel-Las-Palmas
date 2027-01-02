import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import type { Product } from '../content/products';
import { COURTS, courtKind, courtPrice } from '../content/courts';
import { courtPhoto } from '../content/courtPhotos';
import { Arrow } from '../ui/Button';
import { Depth } from '../ui/Depth';
import { Directions } from '../ui/Directions';
import { Footer } from '../ui/Footer';
import { Link } from '../ui/SiteLink';
import { Bolea, Courts, Events, League, photo, sec, sub, wrap } from './HomeSections';

/** Cuts the court out of its drone photo: a 4:3 piece with the court in the middle, never past the edge of the photo. */
function cut(n: number) {
  const { src, w, h, box: [l, t, r, b] } = courtPhoto(n);
  const width = Math.min(w, Math.max(r - l, (b - t) * 4 / 3) * 1.12), height = width * 3 / 4;
  const keep = (v: number, max: number) => Math.min(max, Math.max(0, v));
  const x = keep((l + r) / 2 - width / 2, w - width), y = keep((t + b) / 2 - height / 2, h - height);
  return { src, style: { width: `${w / width * 100}%`, left: `${-x / width * 100}%`, top: `${-y / height * 100}%` } };
}

/** All nine courts, each with its own photo. One tap opens Reservar with that court chosen. */
function AllCourts({ lang }: { lang: 'es' | 'en' }) {
  const { t } = useTranslation();
  return (
    <section id="todas" className={`${sec} pt-10 md:pt-16`}>
      <div className={wrap}>
        <h2 className="t-h1">{t('clubPage.courtsTitle')}</h2>
        <p className={sub}>{t('clubPage.courtsSub')}</p>
        <ul className="no-scrollbar -mx-[var(--gutter)] mt-10 flex snap-x scroll-px-[var(--gutter)] gap-4 overflow-x-auto px-[var(--gutter)] md:mx-0 md:grid md:grid-cols-3 md:gap-x-8 md:gap-y-12 md:overflow-visible md:px-0">
          {COURTS.map((c) => {
            const p = cut(c.n);
            return (
              <li key={c.id} className="w-[62vw] shrink-0 snap-start sm:w-[38vw] md:w-auto">
                <Link to="/reservar" state={{ court: c.n }} className="group block">
                  <span className="relative block aspect-[4/3] overflow-hidden rounded-[18px] bg-panel"><img src={p.src} alt="" loading="lazy" className="absolute h-auto max-w-none" style={p.style} /></span>
                  <span className="mt-3 flex items-baseline justify-between gap-3"><span className="font-title text-[18px] group-hover:underline underline-offset-4">{c.name[lang]}</span><span className="text-[13px] tabular-nums text-cream/85">{t('clubPage.hour', { price: courtPrice(c, 60) })}</span></span>
                  <span className="mt-0.5 block text-[13px] text-[var(--cream-64)]">{courtKind(c, lang)} · {c.meta[lang]}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

function Shop({ lang }: { lang: 'es' | 'en' }) {
  const { t } = useTranslation();
  const [items, setItems] = useState<Product[]>([]);
  useEffect(() => { void api.products().then((p) => setItems(p.slice(0, 4))).catch((e) => console.error('shop', e)); }, []);
  return (
    <section id="shop" className={`${sec} pt-36 md:pt-60`}>
      <div className={wrap}>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-7">
          <div><h2 className="t-h1">{t('nav.shop')}</h2><p className={sub}>{t('clubPage.shopSub')}</p></div>
          <Link to="/shop" className="btn-line">{t('home.shopCta')}<Arrow /></Link>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-4 md:gap-x-8">
          {items.map((p) => (
            <li key={p.id}><Link to="/shop" className="group block">
              <span className="block aspect-square overflow-hidden rounded-[18px] bg-panel"><img src={p.photo} alt="" loading="lazy" className={photo} /></span>
              <span className="mt-3 block text-[14px] leading-snug">{p.name}</span><span className="mt-0.5 block text-[13px] text-[var(--cream-64)]">{p.kind[lang]}</span>
            </Link></li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Gallery() {
  const { t } = useTranslation();
  return (
    <section id="galeria" className={`${sec} pt-36 md:pt-60`}>
      <div className={wrap}>
        <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-7">
          <div><h2 className="t-h1">{t('nav.gallery')}</h2><p className={sub}>{t('clubPage.gallerySub')}</p></div>
          <Link to="/galeria" className="btn-line">{t('clubPage.galleryCta')}<Arrow /></Link>
        </div>
        <Link to="/galeria" aria-label={t('clubPage.galleryCta')} className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-[2fr_1fr_1fr] md:gap-8">
          {['/video/loop-glass.webp', '/photo/kid.webp', '/photo/night-serve.webp'].map((id, i) => (
            <span key={id} className={`relative block overflow-hidden rounded-[18px] ${i ? 'aspect-[3/4] md:aspect-auto md:h-[320px]' : 'aspect-[3/2] max-md:col-span-2 md:aspect-auto md:h-[320px]'}`}><Depth scroll={16}><img src={id} alt="" loading="lazy" className="size-full object-cover" /></Depth></span>
          ))}
        </Link>
      </div>
    </section>
  );
}

/** What /club scrolls down to. The owner (January 1, 2027): the home page is the cinematic intro and this is the real index,
    "like the index but extended". Its pictures are its own, none from the home page. */
export function ClubSections() {
  const { i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div className="relative bg-ink">
      <Courts lang={lang} img="/video/loop-court.webp" />
      <AllCourts lang={lang} />
      <div className="pt-16 md:pt-20"><League lang={lang} img="/photo/night-match.webp" tall /></div>
      <Events lang={lang} img="/photo/social-terrace.webp" tall />
      <Bolea img="/img/bolea-inside.webp" dishes={['toast', 'drinks-two', 'michelada']} />
      <Shop lang={lang} />
      <Gallery />
      <section id="llegar" className={`${sec} pt-36 md:pt-60`}><div className={wrap}><Directions tall /></div></section>
      <Footer />
    </div>
  );
}
