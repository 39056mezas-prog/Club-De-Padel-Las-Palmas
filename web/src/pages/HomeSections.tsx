import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import type { ClubEvent } from '../content/events';
import type { Standing } from '../lib/types';
import { clubFormat } from '../lib/clubTime';
import { CLUB } from '../content/club';
import { dayLabel, longDate } from '../lib/format';
import { useStore } from '../app/store';
import { Arrow } from '../ui/Button';
import { Directions } from '../ui/Directions';
import { Footer } from '../ui/Footer';
import { Link } from '../ui/SiteLink';
import { Depth } from '../ui/Depth';

export const wrap = 'mx-auto max-w-[1080px]';
export const sec = 'relative px-[var(--gutter)] scroll-mt-20';
export const sub = 'mt-4 max-w-[42ch] text-[15px] leading-relaxed text-cream/85';
export const photo = 'size-full object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.03]';

/* `/club` uses these sections too (pages/ClubSections.tsx), with its own pictures. */
interface Section { lang: 'es' | 'en'; img: string; /** for an upright picture */ tall?: boolean }

/** The next free court, live; the button opens Reservar with it chosen. */
export function Courts({ lang, img }: Section) {
  const { t } = useTranslation();
  const nav = useNavigate();
  const setAssigned = useStore((s) => s.setAssigned);
  const [next, setNext] = useState<api.Assigned | null>(null);
  useEffect(() => { void api.nextFreeSlot().then(setNext).catch((e) => console.error('home', e)); }, []);
  return (
    <section id="canchas" className="relative scroll-mt-0 overflow-hidden">
      <Depth tilt={14} scroll={70}><img src={img} alt="" loading="lazy" className="size-full object-cover object-[50%_60%]" /></Depth>
      <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,var(--color-ink),transparent_24%,transparent_60%,var(--color-ink)),linear-gradient(90deg,rgb(7_20_16/.9),rgb(7_20_16/.6)_45%,rgb(7_20_16/.12)_80%)]" />
      <div aria-hidden className="absolute inset-0 bg-ink/50 md:hidden" />
      <div className="relative px-[var(--gutter)] pb-36 pt-40 md:pb-56 md:pt-60">
        <div className={wrap}>
          <h2 className="t-h1">{t('home.courtsTitle')}</h2>
          <p className={sub}>{t('home.courtsSub')}</p>
          <p className="mt-8 min-h-[50px]" aria-live="polite">{next && <><span className="block text-[13px] text-cream/85">{t('home.nextFree')}</span><span className="mt-1 block font-title text-[20px] leading-tight md:text-[22px]">{next.court.name[lang]} · {dayLabel(next.slot.day, lang, t)} · {next.slot.start}</span></>}</p>
          <button className="btn-cta mt-6" onClick={() => { if (next) setAssigned(next); nav('/reservar'); }}>{t('home.courtsCta')}<Arrow /></button>
        </div>
      </div>
    </section>
  );
}

export function League({ lang, img, tall }: Section) {
  const { t } = useTranslation();
  const [table, setTable] = useState<Standing[]>([]);
  useEffect(() => { void api.tournament('palmasleague').then((x) => api.standings(x.id)).then(setTable).catch((e) => console.error('liga', e)); }, []);
  return (
    <section id="torneos" className={`${sec} pt-20 md:pt-40`}>
      <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-[8vw]`}>
        <Link to="/torneos" aria-label={t('home.leagueTitle')} className={`group relative block overflow-hidden rounded-[18px] ${tall ? 'aspect-[4/5]' : 'aspect-[3/2]'}`}><Depth tilt={10} scroll={28}><img src={img} alt="" loading="lazy" className={photo} /></Depth></Link>
        <div>
          <h2 className="t-h1">{t('home.leagueTitle')}</h2>
          <p className={sub}>{t('home.leagueSub')}</p>
          <ol className="mt-7 min-h-[184px]">
            {table.slice(0, 4).map((r) => (
              <li key={r.competitor} className="flex h-[46px] items-center gap-4 border-b border-[var(--cream-16)] text-[14px]">
                <span className={`w-5 tabular-nums ${r.position <= 2 ? 'font-semibold text-[var(--color-ball-text)]' : 'text-[var(--cream-64)]'}`}>{r.position}</span>
                <span className="min-w-0 flex-1 truncate">{r.competitorName}</span>
                <span className="font-semibold tabular-nums">{r.rankingPoints} <span className="text-[13px] font-normal text-[var(--cream-64)]">{t('league.pts')}</span></span>
              </li>
            ))}
          </ol>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <Link to="/torneos" className="btn-line">{t('events.fullLeague')}<Arrow /></Link>
            {!api.isMock() && <span className="text-[14px] text-[var(--cream-64)]">{t('league.asOf', { date: longDate(api.TABLE_DATE, lang === 'en' ? 'en-US' : 'es-MX') })}</span>}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Events({ lang, img, tall }: Section) {
  const { t } = useTranslation();
  const [list, setList] = useState<ClubEvent[]>([]);
  useEffect(() => { void api.events().then((e) => setList(e.filter((x) => Date.parse(x.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)).slice(0, 3))); }, []);
  const loc = lang === 'en' ? 'en-US' : 'es-MX';
  return (
    <section id="eventos" className={`${sec} pt-36 md:pt-60`}>
      <div className={`${wrap} grid items-center gap-12 lg:grid-cols-2 lg:gap-[8vw]`}>
        <div className="max-lg:order-2">
          <h2 className="t-h1">{t('home.eventsTitle')}</h2>
          <p className={sub}>{t('home.eventsSub')}</p>
          {list.length > 0 ? (
            <ul className="mt-7">
              {list.map((e) => (
                <li key={e.id} className="flex min-h-[52px] items-center gap-5 border-b border-[var(--cream-16)] py-2 text-[14px]">
                  <span className="w-[92px] shrink-0 text-[13px] text-[var(--cream-64)]">{clubFormat(e.starts_at, loc, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                  <span>{e.title}</span>
                </li>
              ))}
            </ul>
          ) : <p className="mt-5 text-[14px] text-[var(--cream-64)]">{t('events.soon')} <a href={CLUB.instagram} target="_blank" rel="noreferrer" className="text-cream underline underline-offset-4">@padelpalmas</a></p>}
          <Link to="/eventos" className="btn-line mt-8">{t('home.eventsCta')}<Arrow /></Link>
        </div>
        <Link to="/eventos" aria-label={t('home.eventsTitle')} className={`group relative block overflow-hidden rounded-[18px] ${tall ? 'aspect-[4/5]' : 'aspect-[3/2]'}`}><Depth tilt={10} scroll={28}><img src={img} alt="" loading="lazy" className={photo} /></Depth></Link>
      </div>
    </section>
  );
}

export function Bolea({ img, dishes }: { img: string; dishes: string[] }) {
  const { t } = useTranslation();
  return (
    <section id="restaurante" className="relative mt-36 md:mt-60">
      <div className="relative overflow-hidden">
        <Depth tilt={14} scroll={60}><img src={img} alt="" loading="lazy" className="size-full object-cover object-[50%_70%]" /></Depth>
        <div aria-hidden className="absolute inset-0 bg-[linear-gradient(180deg,var(--color-ink),transparent_30%),linear-gradient(0deg,var(--color-ink)_4%,rgb(7_20_16/.72)_40%,transparent_75%)]" />
        <div className="relative px-[var(--gutter)] pb-14 pt-[240px] md:pb-16 md:pt-[340px]">
          <div className={`${wrap} flex flex-wrap items-end justify-between gap-x-12 gap-y-7`}>
            <div><h2 className="t-h1">{t('links.restaurant')}</h2><p className={sub}>{t('home.boleaSub')}</p></div>
            <Link to="/restaurante" className="btn-line">{t('home.boleaCta')}<Arrow /></Link>
          </div>
        </div>
      </div>
      <div className="px-[var(--gutter)]"><ul className={`${wrap} grid grid-cols-3 gap-3 md:gap-8`}>
        {dishes.map((id) => <li key={id} className="relative aspect-[3/4] overflow-hidden rounded-[14px] md:aspect-[4/3] md:rounded-[18px]"><Depth tilt={6} scroll={12}><img src={`/photo/${id}.webp`} alt="" loading="lazy" className="size-full object-cover" /></Depth></li>)}
      </ul></div>
    </section>
  );
}

/** What the home scrolls down to: courts, tournaments, events, the restaurant, then shop, photos and the way here. */
export function HomeSections() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  return (
    <div className="relative bg-ink">
      <Courts lang={lang} img="/photo/court-dusk.webp" />
      <League lang={lang} img="/photo/women-night.webp" />
      <Events lang={lang} img="/photo/highfive.webp" />
      <Bolea img="/photo/entrance-dusk.webp" dishes={['dish-plate', 'tacos', 'sharing']} />
      <section className={`${sec} pt-36 md:pt-60`}>
        <div className={`${wrap} grid gap-8 lg:grid-cols-2 lg:gap-12`}>
          <div className="grid gap-8">
            {([['/shop', '/video/loop-shop.webp', t('nav.shop'), t('entrada.cards.shop.desc')], ['/galeria', '/photo/lounge.webp', t('nav.gallery'), t('home.galleryDesc')]] as const).map(([to, img, title, desc]) => (
              <Link key={to} to={to} className="group relative block min-h-[180px] overflow-hidden rounded-[18px]">
                <Depth scroll={16}><img src={img} alt="" loading="lazy" className={photo} /></Depth>
                <span aria-hidden className="absolute inset-0 bg-gradient-to-t from-ink/90 via-ink/30 to-transparent" />
                <span className="absolute bottom-0 p-6"><span className="t-h3 block">{title}</span><span className="mt-1 block text-[13px] text-cream/85">{desc}</span></span>
              </Link>
            ))}
          </div>
          <Directions />
        </div>
      </section>
      <Footer />
    </div>
  );
}
