import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { CLUB } from '../content/club';
import { PHOTOS, type PhotoTag } from '../content/photos';
import { useStore } from '../app/store';
import { Lightbox } from '../ui/Lightbox';
import { Caption, Page } from '../ui/Page';

const TAGS = ['all', 'padel', 'club', 'bolea'] as const;

/** Galería: every photo of the club. Real photos only: the owner does not want the 3D render here. */
export default function Galeria() {
  useMeta('gallery');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const setStop = useStore((s) => s.setStop);
  const [tag, setTag] = useState<'all' | PhotoTag>('all');
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => setStop('gallery'), [setStop]);
  const set = PHOTOS.filter((p) => tag === 'all' || p.tag === tag);
  return (
    <Page photo="/photo/night-palms.webp" title={t('gallery.eyebrow')} sub={t('gallery.title')} caption={<Caption name="@padelpalmas" href={CLUB.instagram} link={t('info.instagram')} />}>
      <div className="mt-10 flex flex-wrap gap-2.5" role="group" aria-label={t('gallery.filter')}>
        {TAGS.map((k) => <button key={k} aria-pressed={tag === k} onClick={() => { setTag(k); setAt(null); }} className="desk-opt h-11 px-5 text-[15px]">{t(`gallery.tags.${k}`)}</button>)}
      </div>
      <ul className="mt-8 grid grid-flow-dense grid-cols-2 gap-3 md:grid-cols-4 lg:gap-4">
        {set.map((p, i) => {
          const wide = i % 7 === 0;
          return (
            <li key={p.id} className={wide ? 'col-span-2' : ''}>
              <button onClick={() => setAt(i)} aria-label={p[lang]} className={`photo-tile group w-full ${wide ? 'aspect-[2.04/1]' : 'aspect-square'}`}>
                <img src={`/photo/${p.id}${wide ? '' : '-sq'}.webp`} alt="" loading={i < 9 ? 'eager' : 'lazy'} className="size-full object-cover object-[50%_35%] transition-transform duration-[600ms] group-hover:scale-[1.04]" />
              </button>
            </li>
          );
        })}
      </ul>
      <Lightbox set={set} at={at} onAt={setAt} />
    </Page>
  );
}
