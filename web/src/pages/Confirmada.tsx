import { useEffect } from 'react';
import { Link, Navigate } from 'react-router';
import { useTranslation } from 'react-i18next';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { COURT_PHOTO } from '../three/shots';
import { GlassPanel } from '../ui/GlassPanel';
import { Badge } from '../ui/Badge';
import { Arrow } from '../ui/Button';
import { CLUB } from '../content/club';
import { SURFACE_LABEL } from '../content/courts';
import { dayLabel, endTime, icsFor, maskPhone } from '../lib/format';

const Action = ({ href, onClick, children, download }: { href?: string; onClick?: () => void; children: React.ReactNode; download?: string }) => {
  const cls = 'flex h-12 items-center justify-between gap-3 rounded-[14px] border border-[var(--cream-16)] px-4 text-[15px] transition-colors hover:border-cream hover:bg-white/5';
  return href
    ? <a href={href} download={download} target={download ? undefined : '_blank'} rel="noreferrer" className={cls}>{children}<Arrow /></a>
    : <button onClick={onClick} className={cls}>{children}<Arrow /></button>;
};

/** Reserva confirmada — the same court, blurred behind a ticket. */
export default function Confirmada() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const { confirmed, setStop, tier, setCourtView } = useStore();
  const live = !!confirmed && tier !== 'poster';
  useBackdrop(confirmed && !live ? COURT_PHOTO[confirmed.court.n] : null, { blur: true, dim: 0.45 });
  useEffect(() => {
    if (!confirmed) return;
    setStop(`court-${confirmed.court.n}`);
    setCourtView({ freeCourts: null, selectedCourt: confirmed.court.n, showLabels: false });
    return () => setCourtView({ selectedCourt: null });
  }, [confirmed, setStop, setCourtView]);
  if (!confirmed) return <Navigate to="/reservar" replace />;

  const { booking, court, slot } = confirmed;
  const day = dayLabel(slot.day, lang, t);
  const time = `${slot.start} – ${endTime(slot.start)}`;
  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor({ title: `Pádel · ${court.name[lang]} · Las Palmas`, startISO: slot.startISO, endISO: slot.endISO, location: CLUB.address, description: `${t('done.code')}: ${booking.code ?? booking.id.slice(0, 6)}` }))}`;
  const share = `https://wa.me/?text=${encodeURIComponent(t('done.share', { court: court.name[lang], day, time: slot.start }))}`;
  const clubWa = CLUB.whatsapp ? `https://wa.me/${CLUB.whatsapp}?text=${encodeURIComponent(`${t('done.change')} · ${booking.code ?? ''}`)}` : CLUB.playtomic;

  return (
    <section className="relative min-h-dvh px-[var(--gutter)] pb-16 pt-28">
      <div aria-hidden className="pointer-events-none fixed inset-0 bg-ink/40" />
      <div className="relative mx-auto grid max-w-[1100px] gap-6 lg:grid-cols-[1.1fr_.9fr]">
        <GlassPanel strong className="p-7 md:p-9">
          <div className="grid size-14 place-items-center rounded-full bg-free/15 text-free" aria-hidden>
            <svg width="26" height="26" viewBox="0 0 26 26" fill="none"><path d="m6 13.5 4.5 4.5L20 8.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </div>
          <h1 className="t-h1 mt-5">{t('done.title')} <em className="italic">{court.name[lang]}.</em></h1>
          <p className="mt-3 text-[var(--cream-64)]">{t('done.holdNote')}</p>

          <div className="mt-7 rounded-[18px] border border-[var(--cream-16)] bg-ink/40 p-5">
            <div className="flex items-center justify-between">
              <span className="t-label">{t('done.ticket')}</span>
              <Badge t="free">{t('done.code')} {booking.code ?? booking.id.slice(0, 6).toUpperCase()}</Badge>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-6 gap-y-4">
              <div><dt className="t-label">{lang === 'en' ? 'Court' : 'Cancha'}</dt><dd className="t-data mt-1 text-[22px]">{court.name[lang]}</dd><dd className="text-[13px] text-[var(--cream-64)]">{SURFACE_LABEL[court.surface][lang]}</dd></div>
              <div><dt className="t-label">{t('court.day')}</dt><dd className="t-data mt-1 text-[22px]">{day}</dd><dd className="text-[13px] text-[var(--cream-64)]">{time}</dd></div>
              <div><dt className="t-label">{t('court.name')}</dt><dd className="mt-1">{booking.contact_name}</dd><dd className="text-[13px] text-[var(--cream-64)]">{maskPhone(booking.contact_phone ?? '')}</dd></div>
              <div><dt className="t-label">{t('court.price')}</dt><dd className="mt-1">{court.price ? `$${court.price} MXN` : t('court.priceTbd')}</dd></div>
            </dl>
          </div>

          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {[t('done.s1'), t('done.s2'), t('done.s3')].map((s, i) => (
              <li key={s} className="flex items-start gap-3">
                <span className={`t-data grid size-7 shrink-0 place-items-center rounded-full text-[14px] ${i === 0 ? 'bg-free text-ink' : 'border border-[var(--cream-40)]'}`}>{i === 0 ? '✓' : i + 1}</span>
                <span className="text-[14px] leading-snug">{s}</span>
              </li>
            ))}
          </ol>
        </GlassPanel>

        <div className="grid content-start gap-6">
          <GlassPanel className="grid gap-2 p-5 [animation-delay:80ms]">
            <Action href={ics} download="las-palmas-reserva.ics">{t('done.cal')}</Action>
            <Action href={CLUB.mapsUrl}>{t('done.map')}</Action>
            <Action href={share}>{t('done.team')}</Action>
            <Action href={clubWa}>{t('done.change')}</Action>
          </GlassPanel>

          <GlassPanel className="overflow-hidden [animation-delay:160ms]">
            <p className="t-label px-5 pt-5">{t('done.meanwhile')}</p>
            <Link to="/restaurante" className="group mt-3 block">
              <div className="relative aspect-[16/8] overflow-hidden">
                <img src="/photo/sharing.webp" alt="" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.04]" />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/90 to-transparent" />
                <div className="absolute bottom-0 p-5">
                  <Badge t="type">Social</Badge>
                  <p className="t-data mt-2 text-[26px] font-semibold leading-none">Noche en La Bolea</p>
                </div>
              </div>
            </Link>
            <Link to="/eventos" className="flex items-center justify-between px-5 py-4 text-[14px] hover:bg-white/5">{t('done.events')}<Arrow /></Link>
          </GlassPanel>
        </div>
      </div>
    </section>
  );
}
