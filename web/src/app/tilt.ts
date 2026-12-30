/** Depth: photos and titles shift a little when the phone tilts, the mouse moves or the page scrolls.
    One loop for the whole site; it sleeps when nothing moves. Reduced motion turns it off,
    and the white booking pages stay still (styles.css, .depth). */
import { useSyncExternalStore } from 'react';
import { prefersReducedMotion } from '../ui/motion';

export interface Layer {
  /** px the layer travels at full tilt; negative goes against the photo behind it */
  tilt: number;
  /** px it travels while its frame crosses the screen ('frame'), at most ('backdrop'), or per px scrolled ('page') */
  scroll: number;
  mode: 'frame' | 'backdrop' | 'page';
}

const DEG = Math.PI / 180;
/** Tilt from the resting position that gives the full shift. */
const FULL = 16 * DEG;
/** The resting position follows the hand, so any way of holding the phone becomes the centre. */
const REST_MS = 5000;
const clamp = (v: number, m = 1) => Math.max(-m, Math.min(m, v));

/** How the phone leans, as seen on the screen (radians). Uses the direction of gravity, so it does not jump when the phone is upright. */
export function lean(beta: number, gamma: number, screenAngle = 0) {
  const b = beta * DEG, g = gamma * DEG, a = screenAngle * DEG;
  const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);
  const x = ux * Math.cos(a) - uy * Math.sin(a), y = ux * Math.sin(a) + uy * Math.cos(a);
  return { roll: -Math.asin(clamp(x)), pitch: Math.atan2(y, uz) };
}

/** Turns leans into -1..1 around a resting position that calibrates itself. */
export function calibrator() {
  let rest: { roll: number; pitch: number } | null = null;
  let last = 0;
  const wrap = (v: number) => Math.atan2(Math.sin(v), Math.cos(v));
  return {
    reset() { rest = null; },
    read(l: { roll: number; pitch: number }, now: number) {
      if (!rest) rest = { ...l };
      const k = 1 - Math.exp(-Math.max(0, Math.min(now - last, 100)) / REST_MS);
      last = now;
      const axis = (key: 'roll' | 'pitch') => {
        let d = wrap(l[key] - rest![key]);
        rest![key] += d * k;
        d -= d * k;
        if (Math.abs(d) > FULL) { rest![key] += d - Math.sign(d) * FULL; d = Math.sign(d) * FULL; }
        return d / FULL;
      };
      return { x: axis('roll'), y: axis('pitch') };
    },
  };
}

const layers = new Map<HTMLElement, Layer & { seen: boolean }>();
const target = { x: 0, y: 0 };
const cur = { x: 0, y: 0 };
let raf = 0;
let prev = 0;
let io: IntersectionObserver | null = null;

function frame(now: number) {
  raf = 0;
  const dt = prev ? Math.min(now - prev, 50) : 16;
  const k = 1 - Math.exp(-dt / 170);
  cur.x += (target.x - cur.x) * k;
  cur.y += (target.y - cur.y) * k;
  const moving = Math.abs(target.x - cur.x) + Math.abs(target.y - cur.y) > 0.002;
  if (!moving) { cur.x = target.x; cur.y = target.y; }
  const vh = innerHeight, top = scrollY;
  // read everything first, then write
  const out: [HTMLElement, number, number][] = [];
  for (const [el, l] of layers) {
    if (!l.seen) continue;
    let y = 0;
    if (l.mode === 'page') y = top * l.scroll;
    else if (l.mode === 'backdrop') y = -l.scroll * (1 - Math.exp(-Math.max(0, top) / 800));
    else {
      const r = el.parentElement!.getBoundingClientRect();
      y = -l.scroll * clamp((r.top + r.height / 2 - vh / 2) / (vh / 2 + r.height / 2));
    }
    out.push([el, cur.x * l.tilt, y + cur.y * l.tilt]);
  }
  for (const [el, x, y] of out) el.style.translate = `${x.toFixed(2)}px ${y.toFixed(2)}px`;
  prev = moving ? now : 0;
  if (moving) wake();
}
const wake = () => { if (!raf && layers.size) raf = requestAnimationFrame(frame); };

export function addLayer(el: HTMLElement, layer: Layer) {
  if (prefersReducedMotion()) return () => {};
  start();
  const l = { ...layer, seen: layer.mode !== 'frame' };
  layers.set(el, l);
  const box = el.parentElement;
  if (layer.mode === 'frame' && box) {
    io ??= new IntersectionObserver((es) => {
      for (const e of es) for (const [n, x] of layers) if (x.mode === 'frame' && n.parentElement === e.target) x.seen = e.isIntersecting;
      wake();
    }, { rootMargin: '20%' });
    io.observe(box);
  }
  wake();
  return () => { layers.delete(el); if (box) io?.unobserve(box); };
}

/* ── the phone's motion sensor ── */
type Asks = { requestPermission?: () => Promise<'granted' | 'denied'> };
const sensor = () => (typeof DeviceOrientationEvent === 'undefined' ? null : (DeviceOrientationEvent as unknown as Asks));

/** iPhone only: the visitor must allow the sensor with a tap. True while that button is worth showing. */
let mustAsk = false;
const subs = new Set<() => void>();
const setMustAsk = (v: boolean) => { mustAsk = v; subs.forEach((f) => f()); };
export const useMustAsk = () => useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f); }; }, () => mustAsk, () => false);

const cal = calibrator();
function onLean(e: DeviceOrientationEvent) {
  if (e.beta == null || e.gamma == null) return; // a computer without the sensor
  const { x, y } = cal.read(lean(e.beta, e.gamma, screen.orientation?.angle ?? 0), e.timeStamp);
  target.x = x; target.y = y;
  wake();
}
let listening = false;
function listen() {
  if (listening) return;
  listening = true;
  addEventListener('deviceorientation', onLean);
  screen.orientation?.addEventListener?.('change', () => cal.reset());
  document.addEventListener('visibilitychange', () => cal.reset());
}

/** From a tap: opens the iPhone's own "allow motion" question. */
export async function askForTilt() {
  try {
    if ((await sensor()?.requestPermission?.()) === 'granted') listen();
  } catch (e) { console.warn('tilt', e); }
  setMustAsk(false);
}

let started = false;
function start() {
  if (started) return;
  started = true;
  addEventListener('scroll', wake, { passive: true });
  addEventListener('resize', wake);
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    target.x = clamp(1 - (2 * e.clientX) / innerWidth); target.y = clamp(1 - (2 * e.clientY) / innerHeight);
    wake();
  }, { passive: true });
  const s = sensor();
  if (!s) return;
  if (!s.requestPermission) return listen();
  // Already allowed in this visit: answers at once. Not yet: it refuses without a tap, so the button is offered.
  s.requestPermission().then((r) => { if (r === 'granted') listen(); }, () => setMustAsk(matchMedia('(pointer: coarse)').matches));
}
