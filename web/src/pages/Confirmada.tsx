import { useEffect, useState } from 'react';
import * as api from '../lib/api';
import type { ClubEvent } from '../content/events';
import { Link, Navigate, useSearchParams } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { courtPhoto, photoPos } from '../content/courtPhotos';
import { GlassPanel } from '../ui/GlassPanel';
import { Badge } from '../ui/Badge';
import { Arrow } from '../ui/Button';
import { ClubLinks } from '../ui/ClubLinks';
import { clubDay, clubFormat, clubTime } from '../lib/clubTime';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { courtById, courtKind, courtPrice } from '../content/courts';
import { dayLabel, icsFor, maskPhone } from '../lib/format';

const Action = ({ href, onClick, children, download }: { href?: string; onClick?: () => void; children: React.ReactNode; download?: string }) => {
  const cls = 'flex h-12 items-center justify-between gap-3 rounded-[18px] border border-[var(--cream-16)] px-4 text-[15px] transition-colors hover:border-cream hover:bg-white/5';
  return href
    ? <a href={href} download={download} target={download ? undefined : '_blank'} rel="noreferrer" className={cls}>{children}<Arrow /></a>
    : <button onClick={onClick} className={cls}>{children}<Arrow /></button>;
};

/** Reserva confirmada — the same court, blurred behind a ticket. */
export default function Confirmada() {
  useMeta('done');
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const { confirmed, setConfirmed, setStop } = useStore();
  const [query, setQuery] = useSearchParams();
  const pago = api.cfg.mode === 'booking' ? query.get('pago') : null;
  const [pay, setPay] = useState<'wait' | 'unpaid' | 'refunded' | 'cancelled' | 'error'>('wait');
  useEffect(() => {
    if (!pago) return;
    let on = true;
    api.paid(pago).then((b) => {
      const court = b && typeof b === 'object' ? courtById(b.club_court_id) : undefined;
      if (!on) return;
      if (!b || typeof b === 'string' || !court) return setPay(typeof b === 'string' ? b : 'unpaid');
      setConfirmed({ booking: b, court, slot: { day: clubDay(b.during_start), start: clubTime(b.during_start), startISO: b.during_start, endISO: b.during_end } });
      setQuery({}, { replace: true });
    }).catch(() => on && setPay('error'));
    return () => { on = false; };
  }, [pago, setConfirmed, setQuery]);
  const n = confirmed?.court.n;
  useBackdrop(confirmed ? courtPhoto(confirmed.court.n).src : null, { dim: 0.5, pos: photoPos(confirmed?.court.n) });
  useEffect(() => { if (n) setStop(`court-${n}`); }, [n, setStop]);
  const [upcoming, setUpcoming] = useState<ClubEvent[]>([]);
  useEffect(() => { void api.events().then((e) => setUpcoming(e.filter((x) => Date.parse(x.starts_at) > Date.now()).sort((a, b) => a.starts_at.localeCompare(b.starts_at)))); }, []);
  if (pago) return (
    <section className="desk relative min-h-dvh">
      <div className="relative mx-auto max-w-[620px] px-3.5 pt-[120px]">
        <GlassPanel strong className="p-7 md:p-9">
          <div role="status">
            <h1 className="desk-title text-[32px] md:text-[40px]">{t(`pay.${pay}`)}</h1>
            <p className="mt-3 text-[var(--cream-64)]">{t(`pay.${pay}Note`)}</p>
          </div>
          {pay === 'error' && <button onClick={() => location.reload()} className="btn-cta mt-6">{t('pay.retry')}</button>}
          {(pay === 'unpaid' || pay === 'refunded' || pay === 'cancelled') && <Link to="/reservar" className="btn-cta mt-6">{t('pay.again')}</Link>}
        </GlassPanel>
      </div>
    </section>
  );
  if (!confirmed) return <Navigate to="/reservar" replace />;
  const sameDay = upcoming.find((e) => e.type === 'social' && clubDay(e.starts_at) === confirmed.slot.day);
  const pick = sameDay ?? upcoming.find((e) => e.type === 'social') ?? upcoming[0];
  const loc = lang === 'en' ? 'en-US' : 'es-MX';

  const { booking, court, slot } = confirmed;
  const price = booking.paid_mxn ?? courtPrice(court, (Date.parse(slot.endISO) - Date.parse(slot.startISO)) / 60_000);
  const day = dayLabel(slot.day, lang, t);
  const time = `${slot.start} – ${clubTime(slot.endISO)}`;
  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor({ title: `Pádel · ${court.name[lang]} · Las Palmas`, startISO: slot.startISO, endISO: slot.endISO, location: CLUB.address, description: `${t('done.code')}: ${booking.code ?? booking.id.slice(0, 6)}` }))}`;
  const share = `https://wa.me/?text=${encodeURIComponent(t('done.share', { court: court.name[lang], day, time: slot.start }))}`;
  const clubWa = contactLink(`${t('done.change')} · ${booking.code ?? ''}`);
  const sure = booking.status === 'confirmed'; // a hold still waits for the club

  return (
    <section className="desk relative min-h-dvh">
      <div className="relative mx-auto grid max-w-[1100px] gap-3.5 px-3.5 pb-16 pt-[92px] md:px-6 lg:grid-cols-[1.25fr_1fr]">
        <GlassPanel strong className="p-7 md:p-9">
          <div className="grid size-14 place-items-center rounded-full bg-free/15 text-free" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none"><path d="m6 13.5 4.5 4.5L20 8.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <h1 className="desk-title mt-5 text-[36px] md:text-[44px]">{t('done.title')} <em className="not-italic">{court.name[lang]}.</em></h1>
          <p className="mt-3 text-[var(--cream-64)]">{t(sure ? 'done.sureNote' : 'done.holdNote')}</p>

          <div className="mt-7 rounded-[18px] border border-[var(--cream-16)] bg-white/5 p-5">
            <div className="flex items-center justify-between">
              <span className="t-label">{t('done.ticket')}</span>
              <Badge t="free">{t('done.code')} {booking.code ?? booking.id.slice(0, 6).toUpperCase()}</Badge>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
              <div><dt className="t-label">{lang === 'en' ? 'Court' : 'Cancha'}</dt><dd className="t-data mt-1 text-[22px]">{court.name[lang]}</dd><dd className="text-[13px] text-[var(--cream-64)]">{courtKind(court, lang)}</dd></div>
              <div><dt className="t-label">{t('court.day')}</dt><dd className="t-data mt-1 text-[22px]">{day}</dd><dd className="text-[13px] text-[var(--cream-64)]">{time}</dd></div>
              <div><dt className="t-label">{t('court.name')}</dt><dd className="mt-1">{booking.contact_name}</dd><dd className="text-[13px] text-[var(--cream-64)]">{maskPhone(booking.contact_phone ?? '')}</dd></div>
              <div><dt className="t-label">{t('court.price')}</dt><dd className="mt-1">{price ? `$${price} MXN${booking.paid_mxn ? ` · ${t('pay.paid')}` : ''}` : t('court.priceTbd')}</dd></div>
            </dl>
          </div>

          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {[t(sure ? 'done.sure1' : 'done.s1'), t(sure ? 'done.sure2' : 'done.s2'), t('done.s3')].map((s, i) => (
              <li key={s} className="flex items-start gap-3">
                <span className={`t-data grid size-7 shrink-0 place-items-center rounded-full text-[14px] ${i === 0 ? 'bg-brand text-white' : 'border border-[var(--cream-40)]'}`}>{i === 0 ? '✓' : i + 1}</span>
                <span className="text-[14px] leading-snug">{s}</span>
              </li>
            ))}
          </ol>
        </GlassPanel>

        <div className="grid content-start gap-3.5">
          <GlassPanel className="grid gap-2 p-5 [animation-delay:80ms]">
            <Action href={ics} download="las-palmas-reserva.ics">{t('done.cal')}</Action>
            <Action href={CLUB.mapsUrl}>{t('done.map')}</Action>
            <Action href={share}>{t('done.team')}</Action>
            <Action href={clubWa}>{t('done.change')}</Action>
            {!booking.paid_mxn && <p className="px-1 pt-2 text-[13px] text-[var(--cream-64)]">{t('payExample.atClub')} <Link to="/reservar/pago" state={{ court: court.n, slot, booked: true }} className="inline-block py-1.5 text-cream underline underline-offset-4">{t('payExample.see')}</Link></p>}
          </GlassPanel>

          <GlassPanel className="overflow-hidden [animation-delay:160ms]">
            <p className="t-label px-5 pt-5">{t('done.meanwhile')}</p>
            <Link to={!pick || pick.type === 'social' ? '/restaurante' : '/eventos'} className="group mt-3 block">
              <div className="relative aspect-[16/8] overflow-hidden">
                <img src={pick?.poster ?? '/photo/sharing.webp'} alt="" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 to-transparent" />
                <div className="absolute bottom-0 p-5 text-white">
                  <Badge t="type">{t('done.tonight')}</Badge>
                  <p className="t-data mt-2 font-title text-[26px] leading-none">{pick?.title ?? 'La Bolea'}</p>
                  {pick && <p className="t-data mt-1 text-[14px] text-white/85">{clubFormat(pick.starts_at, loc, { weekday: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</p>}
                </div>
              </div>
            </Link>
            {upcoming.length > 1 && <p className="t-label px-5 pt-4">{t('done.upcoming')}</p>}
            <ul className="no-scrollbar flex gap-3 overflow-x-auto px-5 pb-1 pt-3">
              {upcoming.filter((e) => e.id !== pick?.id).slice(0, 4).map((e) => (
                <li key={e.id} className="w-[150px] shrink-0">
                  <Link to="/eventos" className="block">
                    <img src={e.poster} alt="" loading="lazy" className="aspect-[4/3] w-full rounded-[12px] border border-[var(--cream-16)] object-cover" />
                    <p className="mt-1.5 truncate text-[13px] font-medium">{e.title}</p>
                    <p className="t-data text-[12px] text-[var(--cream-64)]">{clubFormat(e.starts_at, loc, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                  </Link>
                </li>
              ))}
            </ul>
            <Link to="/eventos" className="flex items-center justify-between px-5 py-4 text-[14px] hover:bg-white/5">{t('done.events')}<Arrow /></Link>
          </GlassPanel>
        </div>
        <ClubLinks className="mt-8 lg:col-span-2" />
      </div>
    </section>
  );
}
