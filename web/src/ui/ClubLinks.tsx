import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router';
import { Link } from './SiteLink';
import { Depth } from './Depth';

const PLACES = { restaurant: '/restaurante', league: '/torneos', events: '/eventos', shop: '/shop' } as const;
export type Place = keyof typeof PLACES;

/* The owner saw the same pictures on every page (December 31, 2026), so each page has its own.
   None of them is on the home page, and none is used again on the page itself. */
type Photos = Partial<Record<Place, string>>;
const PHOTOS: Record<string, Photos> = {
  '/reservar': { restaurant: '/photo/drinks-two.webp', league: '/photo/night-serve.webp', events: '/photo/social-buckets.webp' },
  '/galeria': { restaurant: '/photo/toast.webp', league: '/photo/night-match.webp', events: '/photo/kid.webp' },
  '/shop': { restaurant: '/photo/toast.webp', league: '/photo/brand-court.webp', events: '/photo/social-terrace.webp' },
  '/restaurante': { league: '/photo/night-serve.webp', events: '/photo/kid.webp', shop: '/img/ball-court.webp' },
  '/eventos': { restaurant: '/photo/michelada.webp', league: '/photo/brand-court.webp', shop: '/photo/entrance-day.webp' },
  '/torneos': { restaurant: '/photo/drinks-two.webp', events: '/photo/social-buckets.webp', shop: '/img/ball-court.webp' },
};
/** the booking confirmation, and any page without a row of its own */
const OTHER: Photos = { restaurant: '/photo/michelada.webp', league: '/photo/brand-court.webp', events: '/photo/social-terrace.webp', shop: '/img/ball-court.webp' };

/** The owner's rule: every page leads to the restaurant, the tournaments and the events.
    On one of those three pages the Shop takes its place. On a phone they are three small pictures in one row. */
export function ClubLinks({ here, className }: { here?: Place; className?: string }) {
  const { t } = useTranslation();
  const photos = PHOTOS[useLocation().pathname] ?? OTHER;
  const keys = (['restaurant', 'league', 'events', 'shop'] as Place[]).filter((k) => k !== here).slice(0, 3);
  return (
    <nav aria-labelledby="club-links" className={className ?? 'relative bg-ink px-[var(--gutter)] pt-28 md:pt-44'}>
      <div className="mx-auto max-w-[1080px]">
        <h2 id="club-links" className="t-h2 light:!font-title">{t('events.more')}</h2>
        <ul className="mt-4 grid md:mt-8 grid-cols-3 gap-4 md:gap-8">
          {keys.map((k) => {
            const src = photos[k] ?? OTHER[k]!;
            return (
              <li key={k}>
                <Link to={PLACES[k]} className="group relative block md:h-[190px] md:overflow-hidden md:rounded-[18px]">
                  <span className="relative block aspect-square overflow-hidden rounded-[14px] md:absolute md:inset-0 md:aspect-auto md:rounded-none">
                    <Depth><picture className="contents">
                      {src.startsWith('/photo/') && src !== '/photo/entrance-day.webp' && <source media="(max-width: 767px)" srcSet={src.replace('.webp', '-sq.webp')} />}
                      <img src={src} alt="" loading="lazy" className={`size-full object-cover ${src.includes('ball-court') ? 'object-right' : ''} transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.04]`} />
                    </picture></Depth>
                    <span aria-hidden className="absolute inset-0 hidden bg-gradient-to-t from-[rgb(7_20_16/.92)] via-[rgb(7_20_16/.35)] to-transparent md:block" />
                  </span>
                  <span className="mt-2.5 block md:absolute md:inset-x-0 md:bottom-0 md:mt-0 md:p-5 md:text-white">
                    <span className="block font-title text-[14px] leading-tight md:font-serif md:text-[20px] md:leading-[1.2]">{t(`links.${k}`)}</span>
                    <span className="mt-1 hidden text-[13px] text-white/85 md:block">{t(`entrada.cards.${k}.desc`)}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      </div>
    </nav>
  );
}
