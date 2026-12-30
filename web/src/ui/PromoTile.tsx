import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router';
import { useTranslation } from 'react-i18next';
import * as api from '../lib/api';
import type { ClubEvent } from '../content/events';
import type { Standing } from '../lib/types';
import { clubFormat } from '../lib/clubTime';
import { longDate } from '../lib/format';
import { Badge, LiveDot } from './Badge';
import { Arrow } from './Button';

type Kind = 'event' | 'signup' | 'standings';
let cache: Promise<{ events: ClubEvent[]; table: Standing[] }> | null = null;
const load = () => (cache ??= Promise.all([api.events(), api.tournament('palmasleague').then((t) => api.standings(t.id))]).then(([events, table]) => ({ events, table })));

/** Fills the empty slots in the last row of a grid. Rotates: next event → league sign-up → live standings.
    Never shows the page it's on (`exclude`). `fill` takes the height of its row. */
export function PromoTile({ span, square, fill, exclude }: { span: number; square?: boolean; fill?: boolean; exclude?: Kind }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en-US' : 'es-MX';
  const [d, setD] = useState<{ events: ClubEvent[]; table: Standing[] } | null>(null);
  useEffect(() => { void load().then(setD); }, []);
  const next = d?.events.filter((e) => Date.parse(e.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at))[0];
  const kinds = useMemo(() => (['event', 'signup', 'standings'] as Kind[]).filter((k) => k !== exclude && (k !== 'event' || next)), [exclude, next]);
  const [i, setI] = useState(0);
  useEffect(() => { const id = setInterval(() => setI((x) => x + 1), 7000); return () => clearInterval(id); }, []);
  const kind = kinds[i % Math.max(kinds.length, 1)];
  const style = { gridColumn: `span ${span} / span ${span}` };
  const base = `relative overflow-hidden rounded-[18px] border border-[var(--cream-16)] bg-panel ${fill ? 'h-full' : square ? 'aspect-square' : 'min-h-[260px]'}`;

  if (!d) return <div style={style} className={`${base} animate-pulse`} />;

  if (kind === 'event' && next) {
    return (
      <Link to="/eventos" style={style} className={`${base} group block`}>
        <img src={next.poster} alt="" className="absolute inset-0 size-full object-cover opacity-70 transition-transform duration-[600ms] group-hover:scale-[1.04]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/50 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <Badge t="status">{t('promo.nextEvent')}</Badge>
          <p className={`mt-3 font-serif leading-[1.02] ${square ? 'text-[24px]' : 'text-[34px]'}`}>{next.title}</p>
          <p className="t-data mt-1 text-[15px] text-[var(--cream-64)]">{clubFormat(next.starts_at, lang, { weekday: 'short', day: 'numeric', month: 'short' })} · {clubFormat(next.starts_at, lang, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</p>
          {!square && <span className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-ball px-4 text-[14px] font-medium text-ink">{t('promo.seeEvent')}<Arrow /></span>}
        </div>
      </Link>
    );
  }
  if (kind === 'signup') {
    return (
      <Link to="/torneos" style={style} className={`${base} group block`}>
        <img src="/photo/night-match.webp" alt="" className="absolute inset-0 size-full object-cover opacity-60 transition-transform duration-[600ms] group-hover:scale-[1.04]" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-5">
          <p className={`font-serif leading-[1.02] ${square ? 'text-[24px]' : 'text-[34px]'}`}>{t('promo.signup')}</p>
          {!square && <p className="mt-1 text-[14px] text-[var(--cream-64)]">{t('promo.signupSub')}</p>}
          <span className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-ball px-4 text-[14px] font-medium text-ink">{t('promo.signupCta')}<Arrow /></span>
        </div>
      </Link>
    );
  }
  return (
    <Link to="/torneos" style={style} className={`${base} group flex flex-col p-5`}>
      <p className="t-label flex items-center gap-2">{api.cfg.mode === 'booking' ? t('league.asOf', { date: longDate(api.TABLE_DATE, lang) }) : <><LiveDot />{t('promo.live')} · Palmas Padel League</>}</p>
      <ol className="mt-3 grid gap-1.5">
        {d.table.slice(0, 4).map((r) => (
          <li key={r.competitor} className="flex items-center gap-3 text-[14px]">
            <span className="t-data w-4 text-[var(--cream-64)]">{r.position}</span>
            <span className="flex-1 truncate">{r.competitorName}</span>
            <span className="t-data text-[18px] font-semibold">{r.rankingPoints}</span>
          </li>
        ))}
      </ol>
      <span className="mt-auto inline-flex items-center gap-2 pt-4 text-[14px] text-cream">{t('promo.seeTable')}<Arrow /></span>
    </Link>
  );
}

/** Grid that closes its last row with a PromoTile spanning exactly the leftover columns. */
export function useGapFill(count: number, cols: number) {
  const left = count % cols === 0 ? 0 : cols - (count % cols);
  return { span: left, square: cols <= 2 };
}
