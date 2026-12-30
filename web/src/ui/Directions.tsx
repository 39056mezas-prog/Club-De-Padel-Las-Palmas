import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { useTodayHours } from '../lib/useTodayHours';

const cta = 'btn-cta h-[50px] px-7';
const line = 'btn-line h-[50px] px-6';

/** How to get to the club: map, address, today's hours. */
export function Directions() {
  const { t } = useTranslation();
  const hours = useTodayHours();
  return (
    <div className="glass-card p-5 md:p-8">
      <h2 className="t-h2">{t('events.howTo')}</h2>
      <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" aria-label={t('events.openMaps')} className="mt-5 block overflow-hidden rounded-[18px]">
        <svg viewBox="0 0 548 160" className="block h-[160px] w-full" preserveAspectRatio="xMidYMid slice" aria-hidden>
          <rect width="548" height="160" fill="#113527" />
          <g stroke="#2b4d3f" strokeWidth="5" fill="none"><path d="M0 33 548 13M0 163l548-24" /><path d="m134-2 50 164M346-2l-26 164" strokeWidth="7" /></g>
          <path d="M0 117 548 66" stroke="#4d6557" strokeWidth="10" />
          <rect x="222" y="65" width="84" height="46" rx="3" fill="#184d39" /><circle cx="264" cy="73" r="15" fill="#f76114" /><circle cx="264" cy="73" r="5" fill="#071410" />
        </svg>
      </a>
      <address className="mt-4 text-[15px] not-italic leading-[24px] text-[var(--cream-64)]"><b className="block font-medium text-cream">Gral. Agustín Sanginés 206</b>Carlos Pacheco, 22890 Ensenada, B.C.{hours && <span className="block">{t('events.hours', { hours })}</span>}</address>
      <div className="mt-5 flex flex-wrap gap-2.5"><a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={cta}>{t('events.openMaps')}</a><a href={CLUB.wazeUrl} target="_blank" rel="noreferrer" className={line}>{t('events.waze')}</a>{CLUB.whatsapp && <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className={line}>{t('events.call')}</a>}</div>
    </div>
  );
}
