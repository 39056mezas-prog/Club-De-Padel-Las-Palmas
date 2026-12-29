import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
export function Footer() {
  const { t } = useTranslation();
  return (
    <footer className="relative z-10 mt-20 border-t border-[var(--cream-16)] bg-ink px-[var(--gutter)] py-8 pb-28 md:pb-8">
      <div className="mx-auto flex max-w-[1280px] flex-col gap-4 text-[13px] text-[var(--cream-64)] md:flex-row md:items-center md:justify-between">
        <img src="/img/logo-lockup.webp" alt="Las Palmas Club de Pádel" width="98" height="30" className="h-8 w-auto self-start md:self-auto" />
        <p>
          {CLUB.address} · <a href={CLUB.instagram} target="_blank" rel="noreferrer" className="hover:text-cream">@padelpalmas</a> · <a href={CLUB.instagramBolea} target="_blank" rel="noreferrer" className="hover:text-cream">@labolearestaurante</a>
        </p>
        <p>{t('foot.rights')}</p>
      </div>
    </footer>
  );
}
