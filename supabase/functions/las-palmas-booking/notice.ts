/* The email the club gets for each new booking. Plain text on purpose: the name comes from a stranger. */
export interface Notice { code: string; court: number; start: string; end: string; name: string; phone: string; mxn?: number }

const TZ = 'America/Tijuana';
const line = (v: string) => v.replace(/[\r\n\t]+/g, ' ').trim();

export function noticeEmail(b: Notice, to: string) {
  const day = new Date(b.start).toLocaleDateString('es-MX', { timeZone: TZ, weekday: 'long', day: 'numeric', month: 'long' });
  const hour = (iso: string) => new Date(iso).toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
  const time = `${hour(b.start)} a ${hour(b.end)}`;
  return {
    from: 'Las Palmas Reservas <onboarding@resend.dev>', // Resend's shared sender: it only delivers to the account's own address
    to: [to],
    subject: `Nueva reserva: Cancha ${b.court}, ${day}, ${hour(b.start)}`,
    text: ['Nueva reserva en la página', '', `Cancha: ${b.court}`, `Día: ${day}`, `Hora: ${time}`, `Nombre: ${line(b.name)}`, `WhatsApp: ${line(b.phone)}`, `Código: ${b.code}`, ...(b.mxn ? [`Pagado con tarjeta: $${b.mxn} MXN`] : []), '', 'Ver o cancelar: https://padelpalmas.vercel.app/recepcion'].join('\n'),
  };
}
