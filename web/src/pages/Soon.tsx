import { useTranslation } from 'react-i18next';
import { useBackdrop } from '../app/backdrop';
import { GlassPanel } from '../ui/GlassPanel';
import { ButtonLink } from '../ui/Button';

/** Eventos (Red Bull layout) and the Shop catalog are the next build step. */
export default function Soon({ which }: { which: 'events' | 'shop' }) {
  const { t } = useTranslation();
  useBackdrop(which === 'shop' ? '/poster/ch2b-shop.webp' : '/photo/highfive.webp', { dim: 0.55 });
  return (
    <section className="relative grid min-h-dvh place-items-center px-[var(--gutter)] py-28">
      <GlassPanel strong className="max-w-[560px] p-8">
        <p className="t-label">{t('soon.kicker')}</p>
        <h1 className="t-h1 mt-3">{t(`nav.${which}`)}</h1>
        <p className="mt-4 text-[var(--cream-64)]">{t(`soon.${which}`)}</p>
        <div className="mt-7 flex flex-wrap gap-3">
          <ButtonLink to="/reservar" arrow>{t('entrada.bookCourt')}</ButtonLink>
          <ButtonLink to="/club" variant="tertiary">{t('soon.back')}</ButtonLink>
        </div>
      </GlassPanel>
    </section>
  );
}
