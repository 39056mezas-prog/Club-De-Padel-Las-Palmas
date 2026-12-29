import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { MENU, menuSections } from '../content/menu';
import { FOOD } from '../content/photos';
import { CLUB } from '../content/club';
import { useStore } from '../app/store';
import { Lightbox } from '../ui/Lightbox';
import { Caption, Page } from '../ui/Page';

/** La Bolea: its food first, then the menu. */
export default function Bolea() {
  useMeta('bolea');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const setStop = useStore((s) => s.setStop);
  const [at, setAt] = useState<number | null>(null);
  useEffect(() => setStop('bolea'), [setStop]);
  const menu = menuSections();
  return (
    <Page photo="/photo/tacos.webp" title={t('bolea.title')} sub={t('bolea.sub')} caption={<Caption name={t('bolea.kicker')} href={CLUB.instagramBolea} link="@labolearestaurante" />}>
      <ul className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-4 lg:mt-14 lg:gap-4">
        {FOOD.map((p, i) => (
          <li key={p.id} className={i === 0 ? 'col-span-2' : ''}>
            <button onClick={() => setAt(i)} aria-label={p[lang]} className={`photo-tile group w-full ${i === 0 ? 'aspect-[2.04/1]' : 'aspect-square'}`}>
              <img src={`/photo/${p.id}${i === 0 ? '' : '-sq'}.webp`} alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
            </button>
          </li>
        ))}
      </ul>
      {menu.length ? (
        <div className="mt-16 grid gap-x-14 gap-y-10 md:grid-cols-3">
          {menu.map((s) => (
            <section key={s.title.es}>
              <h2 className="t-h2">{s.title[lang]}</h2>
              <ul className="mt-4">{s.items.map((it) => <li key={it.name.es} className="flex justify-between gap-4 border-t border-[var(--cream-16)] py-3"><span>{it.name[lang]}</span><span className="text-[var(--cream-64)]">{it.price}</span></li>)}</ul>
            </section>
          ))}
          {MENU.isSample && <p className="text-[13px] text-[var(--cream-64)] md:col-span-3">{t('bolea.sample')}</p>}
        </div>
      ) : <p className="mt-12 max-w-[56ch] border-t border-[var(--cream-16)] pt-7 text-[17px] leading-[1.55]">{t('bolea.ask')}</p>}
      <Lightbox set={FOOD} at={at} onAt={setAt} />
    </Page>
  );
}
