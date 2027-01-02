import { useState } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { clubTime } from '../lib/clubTime';
import { dayLabel } from '../lib/format';
import { slotLength, type Slot } from '../lib/slots';
import { CLUB } from '../content/club';
import { COURTS, courtByN, courtPrice } from '../content/courts';
import { courtPhoto, photoPos } from '../content/courtPhotos';
import { Link } from '../ui/SiteLink';
import { ClubLinks } from '../ui/ClubLinks';

/** What the link brings along: the booking being made, or the one just confirmed. */
export interface PayExample { court: number; slot: Slot; booked?: boolean }

/** How online payment will look, for the club's clients (the owner's ask, January 1, 2027). Nothing here is real: no request
    leaves the page, and the card is printed text, never a field, so nobody can type a card number. */
export default function PagoEjemplo() {
  useMeta('payExample');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const from = useLocation().state as PayExample | null;
  const { setAssigned } = useStore();
  const [done, setDone] = useState(false);
  const court = (from && courtByN(from.court)) ?? COURTS[0], slot = from?.slot;
  const minutes = slot ? slotLength(slot) : CLUB.slotMinutes, price = courtPrice(court, minutes);
  useBackdrop(courtPhoto(court.n).src, { dim: 0.6, pos: photoPos(court.n) });
  const row = 'flex justify-between gap-6 border-b border-[var(--cream-16)] py-3 text-[14px]';
  const card = [['number', '•••• •••• •••• 4242'], ['expiry', '12 / 34'], ['cvc', '•••'], ['holder', t('payExample.holderValue')]];
  const back = from?.booked ? '/reservar/confirmada' : '/reservar';
  // the choice made before looking at the example is still there on the way back
  const keep = () => { if (slot && !from?.booked) setAssigned({ court, slot, free: [court] }); };

  return (
    <section className="desk relative min-h-dvh">
      <div className="relative mx-auto max-w-[560px] px-6 pb-16 pt-[96px]">
        <div className="desk-panel rounded-[26px] p-6 sm:p-9">
          <p className="w-fit rounded-full bg-[var(--desk-cta-bg)] px-3 py-1 text-[12px] font-semibold text-[var(--desk-cta-ink)]">{t('payExample.badge')}</p>
          <h1 className="desk-title mt-5 text-[30px] sm:text-[36px]">{t(done ? 'payExample.doneTitle' : 'payExample.title')}</h1>
          <p role="status" className="mt-3 text-[15px] leading-relaxed text-[var(--cream-64)]">{t(done ? (from?.booked ? 'payExample.doneBooked' : 'payExample.doneNote') : 'payExample.intro')}</p>

          <dl className="mt-6">
            <div className={row}><dt className="text-[var(--cream-64)]">{t('payExample.court')}</dt><dd>{court.name[lang]}</dd></div>
            <div className={row}><dt className="text-[var(--cream-64)]">{t('court.time')}</dt><dd className="text-right tabular-nums">{slot ? `${dayLabel(slot.day, lang, t)}, ${slot.start} – ${clubTime(slot.endISO)}` : `${minutes} min`}</dd></div>
            <div className={row}><dt className="text-[var(--cream-64)]">{t(done ? 'payExample.wouldPay' : 'payExample.total')}</dt><dd className="font-semibold tabular-nums">${price} MXN</dd></div>
          </dl>

          {!done && (
            <figure className="mt-7 rounded-[18px] border border-dashed border-[var(--cream-40)] p-5">
              <figcaption className="text-[13px] text-[var(--cream-64)]">{t('payExample.cardNote')}</figcaption>
              <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4 text-[15px]">
                {card.map(([k, v]) => <div key={k} className={k === 'number' || k === 'holder' ? 'col-span-2' : ''}><dt className="text-[12px] text-[var(--cream-64)]">{t(`payExample.${k}`)}</dt><dd className="mt-1 tabular-nums">{v}</dd></div>)}
              </dl>
            </figure>
          )}

          <div className="mt-7 grid gap-3">
            {done
              ? <button onClick={() => setDone(false)} className="h-11 text-[14px] underline underline-offset-4">{t('payExample.again')}</button>
              : <button onClick={() => { setDone(true); window.scrollTo(0, 0); }} className="desk-cta w-full">{t('payExample.cta')}</button>}
            <Link to={back} onClick={keep} className={done ? 'desk-cta order-first w-full' : 'grid h-11 place-items-center text-[14px] underline underline-offset-4'}>{t(from?.booked ? 'payExample.backTicket' : 'payExample.back')}</Link>
          </div>
          <p className="mt-4 text-[13px] leading-relaxed text-[var(--cream-64)]">{t('payExample.today')}</p>
        </div>
        <ClubLinks className="mt-10" />
      </div>
    </section>
  );
}
