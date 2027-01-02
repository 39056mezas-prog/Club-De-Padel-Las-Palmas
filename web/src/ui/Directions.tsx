import { useTranslation } from 'react-i18next';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { useTodayHours } from '../lib/useTodayHours';

const cta = 'btn-cta';
const line = 'btn-line';

/** How to get to the club: map, address, today's hours. */
export function Directions({ tall = false }: { /** a bigger map, where it has the full width */ tall?: boolean }) {
  const { t, i18n } = useTranslation();
  const hours = useTodayHours();
  return (
    <div className="glass-card p-5 md:p-9">
      <h2 className="t-h2">{t('events.howTo')}</h2>
      {/* Google's own map: drag, zoom, reviews. It needs no key and loads only when the visitor gets near it. */}
      <iframe src={`${CLUB.mapEmbedUrl}&hl=${i18n.language === 'en' ? 'en' : 'es'}`} title={t('events.mapTitle')} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen
        className={`mt-5 block w-full rounded-[18px] border-0 bg-panel ${tall ? 'h-[300px] md:h-[420px]' : 'h-[220px] md:h-[250px]'}`} />
      <address className="mt-4 text-[14px] not-italic leading-[23px] text-[var(--cream-64)]"><b className="block font-medium text-cream">Gral. Agustín Sanginés 206</b>Carlos Pacheco, 22890 Ensenada, B.C.{hours && <span className="block">{t('events.hours', { hours })}</span>}</address>
      <div className="mt-5 flex flex-wrap gap-2.5"><a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className={cta}>{t('events.openMaps')}</a><a href={CLUB.wazeUrl} target="_blank" rel="noreferrer" className={line}>{t('events.waze')}</a>{CLUB.whatsapp && <a href={contactLink('Hola')} target="_blank" rel="noreferrer" className={line}>{t('events.call')}</a>}</div>
    </div>
  );
}
