import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { useBackdrop } from '../app/backdrop';
import { useMeta } from '../lib/seo';
import { Arrow } from '../ui/Button';

/** /reservar while bookings are taken on Playtomic: goes straight there, with a button if the browser does not. */
export default function EnPlaytomic() {
  useMeta('book');
  const { t } = useTranslation();
  useBackdrop('/photo/court3-dusk.webp', { dim: 0.5 });
  useEffect(() => { window.location.replace(CLUB.playtomic); }, []);
  return (
    <section className="relative grid min-h-dvh place-items-center px-[var(--gutter)] text-center">
      <div>
        <h1 className="t-light">{t('playtomic.title')}</h1>
        <p className="mt-4 text-[18px]">{t('playtomic.sub')}</p>
        <a href={CLUB.playtomic} className="btn-cta mt-8 h-[54px] px-8">{t('playtomic.cta')}<Arrow /></a>
      </div>
    </section>
  );
}
