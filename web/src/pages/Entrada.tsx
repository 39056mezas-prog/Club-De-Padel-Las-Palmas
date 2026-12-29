import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { useStore } from '../app/store';
import { DiscoveryCard } from '../ui/DiscoveryCard';
import { Page, Where } from '../ui/Page';

const CARDS = [
  { key: 'courts', to: '/reservar', img: '/photo/court-dusk.webp' },
  { key: 'league', to: '/torneos', img: '/photo/women-night.webp' },
  { key: 'events', to: '/eventos', img: '/photo/social-buckets.webp' },
  { key: 'shop', to: '/shop', img: '/poster/ch2b-shop.webp' },
  { key: 'restaurant', to: '/restaurante', img: '/photo/dish-plate.webp' },
  { key: 'gallery', to: '/galeria', img: '/photo/highfive.webp' },
] as const;

/** El club: the welcome, and every place you can go from here. */
export default function Entrada() {
  useMeta('club');
  const { t } = useTranslation();
  const setStop = useStore((s) => s.setStop);
  useEffect(() => setStop('map'), [setStop]);
  return (
    <Page photo="/photo/entrance-dusk.webp" title={<>{t('entrada.title1')} {t('entrada.title2')}</>} sub={t('entrada.sub')} caption={<Where />}>
      <ul className="mt-12 grid gap-x-7 gap-y-12 sm:grid-cols-2 lg:mt-16 xl:grid-cols-3">
        {CARDS.map((c) => <li key={c.key}><DiscoveryCard to={c.to} img={c.img} title={t(`entrada.cards.${c.key}.title`)} desc={t(`entrada.cards.${c.key}.desc`)} /></li>)}
      </ul>
    </Page>
  );
}
