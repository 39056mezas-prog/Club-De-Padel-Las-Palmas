import { CLUB } from '../content/club';

const locale = (lang: string) => (lang === 'en' ? 'en-US' : 'es-MX');

export function dayLabel(day: string, lang: string, t: (k: string) => string): string {
  const d = new Date(`${day}T00:00:00`);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
  const wd = d.toLocaleDateString(locale(lang), { weekday: 'short' }).replace('.', '');
  const rest = `${wd} ${d.getDate()}`;
  if (diff === 0) return `${t('court.today')}, ${rest}`;
  if (diff === 1) return `${t('court.tomorrow')}, ${rest}`;
  return rest.charAt(0).toUpperCase() + rest.slice(1);
}

export function endTime(start: string): string {
  const [h, m] = start.split(':').map(Number);
  const tot = h * 60 + m + CLUB.slotMinutes;
  return `${String(Math.floor(tot / 60) % 24).padStart(2, '0')}:${String(tot % 60).padStart(2, '0')}`;
}

/** "2026-11-22" → "22 de noviembre de 2026" */
export const longDate = (day: string, lang: string) => new Date(`${day}T12:00:00`).toLocaleDateString(locale(lang.slice(0, 2)), { day: 'numeric', month: 'long', year: 'numeric' });

export const maskPhone = (p: string) => {
  const d = p.replace(/\D/g, '');
  return d.length >= 3 ? `${d.slice(0, 3)} ••• ••` : p;
};

export const validPhone = (p: string) => p.replace(/\D/g, '').length >= 10;

/** .ics for "Agregar al calendario" */
export function icsFor(o: { title: string; startISO: string; endISO: string; location: string; description: string }): string {
  const z = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Las Palmas Club de Padel//ES', 'BEGIN:VEVENT',
    `UID:${crypto.randomUUID()}@padelpalmas`, `DTSTAMP:${z(new Date().toISOString())}`,
    `DTSTART:${z(o.startISO)}`, `DTEND:${z(o.endISO)}`,
    `SUMMARY:${o.title}`, `LOCATION:${o.location.replace(/,/g, '\\,')}`, `DESCRIPTION:${o.description}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
}
