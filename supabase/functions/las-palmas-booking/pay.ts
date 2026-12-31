/* Card payment with Stripe Checkout. No Deno or database imports, so `node --test` can run it.
   What a caller says is never believed: a payment counts only after Stripe's own API confirms it with our key.
   That is why the webhook needs no signing secret: a forged call only makes us look the page up again. */
import type { Notice } from './notice.ts';

export interface Session { id: string; url: string | null; status: string; payment_status: string; amount_total: number | null; currency: string | null; payment_intent: string | null; metadata: Record<string, string> | null }
export interface Paid { result: 'confirmed' | 'already' | 'cancelled' | 'refund'; id?: string; code?: string; start?: string; end?: string; name?: string; phone?: string; mxn?: number; created_at?: string; court?: number }
export interface PayDeps {
  stripe: <T>(method: 'GET' | 'POST', path: string, form?: Record<string, string>, idempotencyKey?: string) => Promise<T>;
  attach: (booking: string, session: string) => Promise<unknown>;
  sessionOf: (booking: string) => Promise<string | null>;
  release: (booking: string) => Promise<unknown>;
  done: (booking: string, session: string, mxn: number, intent: string | null) => Promise<Paid>;
  notify?: (b: Notice) => Promise<void>;
}
export interface ToPay { id: string; code: string; court: number; start: string; end: string; mxn: number }

const APP = 'las-palmas';
export const isSession = (v: unknown): v is string => typeof v === 'string' && /^cs_[A-Za-z0-9_]{10,200}$/.test(v);
export const isUuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(v);

/** Opens Stripe's page for a hold and answers its address. If Stripe fails, the court is released. */
export async function openCheckout(b: ToPay, site: string, d: PayDeps): Promise<string> {
  const f = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Tijuana', ...o });
  const hour = (iso: string) => f(iso, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  try {
    const s = await d.stripe<Session>('POST', 'checkout/sessions', {
      mode: 'payment', locale: 'auto',
      'payment_method_types[0]': 'card', // no cash vouchers: they are paid days later, and the court cannot wait
      'line_items[0][quantity]': '1',
      'line_items[0][price_data][currency]': 'mxn',
      'line_items[0][price_data][unit_amount]': String(b.mxn * 100),
      'line_items[0][price_data][product_data][name]': `Cancha ${b.court} · ${f(b.start, { weekday: 'long', day: 'numeric', month: 'long' })}, ${hour(b.start)} a ${hour(b.end)}`,
      'payment_intent_data[description]': `Las Palmas ${b.code}`,
      'metadata[app]': APP, 'metadata[booking]': b.id, 'metadata[code]': b.code,
      expires_at: String(Math.floor(Date.now() / 1000) + 31 * 60), // Stripe's minimum is 30; the hold lasts 35
      success_url: `${site}/reservar/confirmada?pago={CHECKOUT_SESSION_ID}`,
      cancel_url: `${site}/reservar`,
    });
    if (!s.url) throw new Error('no url');
    await d.attach(b.id, s.id);
    return s.url;
  } catch (e) { await d.release(b.id); throw e; }
}

/** What Stripe says about a page, applied to its booking. Safe to repeat: the webhook and the visitor both call it. */
export async function settle(session: string, d: PayDeps): Promise<Paid | { result: 'open' | 'expired' }> {
  const s = await d.stripe<Session>('GET', `checkout/sessions/${session}`);
  const booking = s.metadata?.app === APP ? s.metadata.booking : null;
  if (!isUuid(booking)) return { result: 'expired' }; // another shop on the same Stripe account
  if (s.payment_status !== 'paid') {
    if (s.status === 'expired') { await d.release(booking); return { result: 'expired' }; }
    return { result: 'open' };
  }
  const p = await d.done(booking, s.id, s.currency === 'mxn' ? (s.amount_total ?? 0) / 100 : 0, s.payment_intent);
  if (p.result === 'refund' && s.payment_intent) {
    try { await d.stripe('POST', 'refunds', { payment_intent: s.payment_intent }, `refund-${s.id}`); }
    catch (e) { if (!/charge_already_refunded/.test((e as Error).message)) throw e; }
  }
  if (p.result === 'confirmed' && d.notify) {
    try { await d.notify({ code: p.code!, court: p.court!, start: p.start!, end: p.end!, name: p.name ?? '', phone: p.phone ?? '', mxn: p.mxn }); } catch { /* the booking stands without the email */ }
  }
  return p;
}

/** The visitor came back without paying: close Stripe's page first, so it cannot be paid later. */
export async function giveUp(booking: string, d: PayDeps): Promise<void> {
  const session = await d.sessionOf(booking);
  if (!session) return;
  if ((await settle(session, d)).result !== 'open') return;
  await d.stripe('POST', `checkout/sessions/${session}/expire`);
  await d.release(booking);
}

/** Tells Stripe once where to report payments, for visitors who pay and close the tab. */
export async function setupWebhook(url: string, d: Pick<PayDeps, 'stripe'>): Promise<'exists' | 'created'> {
  const list = await d.stripe<{ data: { url: string; status: string }[] }>('GET', 'webhook_endpoints?limit=100');
  if (list.data.some((w) => w.url === url && w.status === 'enabled')) return 'exists';
  await d.stripe('POST', 'webhook_endpoints', { url, 'enabled_events[0]': 'checkout.session.completed', 'enabled_events[1]': 'checkout.session.expired', description: 'Las Palmas: reservas de cancha' });
  return 'created';
}
