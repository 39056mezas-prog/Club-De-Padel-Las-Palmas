import { useTranslation } from 'react-i18next';
import { Link } from './SiteLink';
import { Depth } from './Depth';

const PLACES = {
  restaurant: { to: '/restaurante', img: '/photo/entrance-dusk.webp' },
  league: { to: '/torneos', img: '/photo/women-night.webp' },
  events: { to: '/eventos', img: '/photo/highfive.webp' },
  shop: { to: '/shop', img: '/video/loop-shop.webp' },
} as const;
export type Place = keyof typeof PLACES;

/** The owner's rule: every page leads to the restaurant, the tournaments and the events.
    On one of those three pages the Shop takes its place. */
export function ClubLinks({ here, className }: { here?: Place; className?: string }) {
  const { t } = useTranslation();
  const keys = (['restaurant', 'league', 'events', 'shop'] as Place[]).filter((k) => k !== here).slice(0, 3);
  return (
    <nav aria-labelledby="club-links" className={className ?? 'relative bg-ink px-[var(--gutter)] pt-24 md:pt-32'}>
      <div className="mx-auto max-w-[1280px]">
        <h2 id="club-links" className="t-h2 light:!font-title">{t('events.more')}</h2>
        <ul className="mt-6 grid gap-4 md:grid-cols-[1.45fr_1fr_1fr] md:gap-5">
          {keys.map((k) => (
            <li key={k}>
              <Link to={PLACES[k].to} className="group relative block h-[210px] overflow-hidden rounded-[18px] md:h-[300px]">
                <Depth><img src={PLACES[k].img} alt="" loading="lazy" className="size-full object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.04]" /></Depth>
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-[rgb(7_20_16/.92)] via-[rgb(7_20_16/.35)] to-transparent" />
                <span className="absolute inset-x-0 bottom-0 p-5 text-white md:p-6">
                  <span className="t-h3 block light:!font-title">{t(`links.${k}`)}</span>
                  <span className="mt-1 block text-[15px] text-white/85">{t(`entrada.cards.${k}.desc`)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
