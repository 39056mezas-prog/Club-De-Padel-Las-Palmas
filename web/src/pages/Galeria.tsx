import { useEffect, useState } from 'react';
import { Depth } from '../ui/Depth';
import { Link } from '../ui/SiteLink';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { PHOTOS, type PhotoTag } from '../content/photos';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Arrow } from '../ui/Button';
import { BottomBar } from '../ui/BottomBar';
import { Lightbox } from '../ui/Lightbox';
import { PromoTile } from '../ui/PromoTile';
import { ClubLinks } from '../ui/ClubLinks';
import { Footer } from '../ui/Footer';

const TAGS = ['all', 'padel', 'club', 'bolea'] as const;

/** 04 · Galería: every photo, over the club at dusk (a real photo: the owner does not want the 3D render here). */
export default function Galeria() {
  useMeta('gallery');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const setStop = useStore((s) => s.setStop);
  const [tag, setTag] = useState<'all' | PhotoTag>('all');
  const [at, setAt] = useState<number | null>(null);
  useBackdrop('/photo/court3-dusk.webp', { dim: 0.7 });
  useEffect(() => setStop('gallery'), [setStop]);
  const set = PHOTOS.filter((p) => tag === 'all' || p.tag === tag);
  const left = (6 - ((set.length + Math.ceil(set.length / 11)) % 6)) % 6; // every 11th photo is two wide

  return (
    <>
    <section className="relative flex min-h-dvh flex-col items-center px-[var(--gutter)] pb-10 pt-[104px] md:pt-[140px]">
      <p className="text-[15px]">{t('gallery.eyebrow')}</p>
      <h1 className="t-light mt-3 text-center">{t('gallery.title')}</h1>
      <div className="mt-5 flex gap-[5px]" role="group" aria-label={t('gallery.filter')}>
        {TAGS.map((k) => <button key={k} aria-pressed={tag === k} onClick={() => { setTag(k); setAt(null); }} className={`chip h-[33px] px-3 text-[11px] max-md:h-10 ${tag === k ? 'chip-on' : ''}`}>{t(`gallery.tags.${k}`)}</button>)}
      </div>
      <ul className="mt-8 grid w-full max-w-[1280px] auto-rows-auto grid-cols-2 gap-[10px] md:grid-cols-6">
        {set.map((p, i) => (
          <li key={p.id} className={i % 11 === 0 ? 'col-span-2' : ''}>
            <button onClick={() => setAt(i)} aria-label={p[lang]} className={`photo-tile group w-full ${i % 11 === 0 ? 'aspect-[2.05/1]' : 'aspect-square'}`}>
              <Depth tilt={5} scroll={12}><img src={`/photo/${p.id}${i % 11 === 0 ? '' : '-sq'}.webp`} alt="" loading={i < 11 ? 'eager' : 'lazy'} className="size-full object-cover object-[50%_35%] transition-transform duration-[600ms] group-hover:scale-[1.04]" /></Depth>
            </button>
          </li>
        ))}
        {left > 0 && <li className="hidden md:block" style={{ gridColumn: `span ${left}` }}><PromoTile span={1} fill square={left < 2} exclude="standings" /></li>}
      </ul>
      <div className="grid shrink-0 place-items-center py-10"><Link to="/reservar" className="btn-cta h-[54px] px-8">{t('entrada.bookCourt')}<Arrow /></Link></div>
      <Lightbox set={set} at={at} onAt={setAt} />
    </section>
    <ClubLinks />
    <Footer />
    <BottomBar />
    </>
  );
}
