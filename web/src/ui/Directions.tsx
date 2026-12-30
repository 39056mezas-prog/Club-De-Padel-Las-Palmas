import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { useTodayHours } from '../lib/useTodayHours';

const cta = 'btn-cta h-[50px] px-7';
const line = 'btn-line h-[50px] px-6';

/** How to get to the club: map, address, today's hours. */
export function Directions() {
  const { t, i18n } = useTranslation();
  const hours = useTodayHours();
  return (
    <div className="glass-card p-5 md:p-8">
      <h2 className="t-h2">{t('events.howTo')}</h2>
      {/* Google's own map: drag, zoom, reviews. It needs no key and loads only when the visitor gets near it. */}
      <iframe src={`${CLUB.mapEmbedUrl}&hl=${i18n.language === 'en' ? 'en' : 'es'}`} title={t('events.mapTitle')} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen
        className="mt-5 block h-[280px] w-full rounded-[18px] border-0 bg-panel md:h-[320px]" />
      <address className="mt-4 text-[15px] not-italic leading-[24px] text-[var(--cream-64)]"><b className="block font-medium text-cream">Gral. Agustín Sanginés 206</b>Carlos Pacheco, 22890 Ensenada, B.C.{hours && <span className="block">{t('events.hours', { hours })}</span>}</address>
      <div className="mt-5 flex flex-wrap gap-2.5"><a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={cta}>{t('events.openMaps')}</a><a href={CLUB.wazeUrl} target="_blank" rel="noreferrer" className={line}>{t('events.waze')}</a>{CLUB.whatsapp && <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className={line}>{t('events.call')}</a>}</div>
    </div>
  );
}
