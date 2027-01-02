import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { Link } from './SiteLink';

const LINKS = [['/reservar', 'book'], ['/torneos', 'tournaments'], ['/eventos', 'events'], ['/shop', 'shop'], ['/restaurante', 'bolea'], ['/galeria', 'gallery'], ['/reservar/pago', 'payExample']] as const;

export function Footer() {
  const { t } = useTranslation();
  const a = 'inline-flex min-h-11 items-center hover:underline underline-offset-4';
  return (
    <footer className="relative z-10 bg-ink px-[var(--gutter)] pb-28 pt-28 text-[12px] text-[var(--cream-64)] md:pt-40 md:pb-10">
      <div className="mx-auto max-w-[1080px] border-t border-[var(--cream-16)] pt-8">
      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <Link to="/" onClick={() => window.scrollTo(0, 0)} aria-label="Las Palmas Club de Pádel, inicio" className="flex min-h-11 items-center"><img src="/img/logo-lockup.webp" alt="" width="118" height="36" className="h-7 w-auto" /></Link>
        <ul className="flex flex-wrap gap-x-6 text-cream">{LINKS.map(([to, k]) => <li key={to}><Link to={to} className={a}>{t(`nav.${k}`)}</Link></li>)}</ul>
      </div>
      <p className="mt-3">{CLUB.address} · <a href={CLUB.instagram} target="_blank" rel="noreferrer" className={a}>@padelpalmas</a> · <a href={CLUB.instagramBolea} target="_blank" rel="noreferrer" className={a}>@labolearestaurante</a></p>
      <p className="mt-1">{t('foot.rights')}</p>
      </div>
    </footer>
  );
}
