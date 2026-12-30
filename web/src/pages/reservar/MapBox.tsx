import { useEffect, useRef } from 'react';
import { useStore } from '../../app/store';
import { RAD_PER_PX, turn } from '../../three/club/turn';
import { prefersReducedMotion } from '../../ui/motion';
import type { Booking } from './useBooking';
import { Legend, MapSlot } from './parts';

/* a pointing hand, from Lucide (ISC license) */
const HAND = ['M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 0 1 4 0v5.5', 'M11 10V9a2 2 0 0 1 4 0v1', 'M15 10a2 2 0 0 1 4 0v1'];
const Hand = ({ size, fill = 'none' }: { size: number; fill?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">{HAND.map((d) => <path key={d} d={d} />)}</svg>
);

const REACH = 48;           // px the hand slides to each side
const SWING = 3400, REST = 5200, FIRST = 900; // ms: one swing, the pause after it, the wait before the first
const ease = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/** The hand that drags the map: hand and map really move together, so nobody takes the map for a picture.
    It plays while the map is on screen and stops for good the moment the visitor touches the map. */
function DragDemo() {
  const root = useRef<HTMLDivElement>(null), hand = useRef<HTMLDivElement>(null);
  const ready = useStore((s) => s.worldReady), touched = useStore((s) => s.mapTouched);
  const play = ready && !touched && !prefersReducedMotion();
  useEffect(() => {
    if (!play) return;
    const el = root.current!;
    let raf = 0, t0 = 0;
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const p = ((now - t0) % (SWING + REST)) / SWING; // 0..1 is the swing, the rest is the pause
      // centre, right, left, centre
      const x = now < t0 || p >= 1 ? 0 : p < 0.15 || p > 0.88 ? 0 : p < 0.35 ? ease((p - 0.15) / 0.2) : p < 0.67 ? 1 - 2 * ease((p - 0.35) / 0.32) : -1 + ease((p - 0.67) / 0.21);
      el.style.opacity = String(now < t0 || p >= 1 ? 0 : Math.min(1, p / 0.1, (1 - p) / 0.1));
      hand.current!.style.transform = `translateX(${x * REACH}px)`;
      turn.offset = -x * REACH * RAD_PER_PX;
    };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; turn.offset = 0; el.style.opacity = '0'; };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting && !raf) { t0 = performance.now() + FIRST; raf = requestAnimationFrame(frame); }
      if (!e.isIntersecting) stop();
    }, { threshold: 0.6, rootMargin: '0px 0px -80px 0px' });
    io.observe(el.parentElement!);
    return () => { io.disconnect(); stop(); };
  }, [play]);
  return (
    <div ref={root} aria-hidden style={{ opacity: 0 }} className="drag-demo absolute inset-0 grid place-items-center">
      <div className="relative grid h-14 w-[176px] place-items-center rounded-full">
        <svg width="176" height="56" viewBox="0 0 176 56" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="absolute inset-0"><path d="M18 28h140M27 19l-9 9 9 9M149 19l9 9-9 9" /></svg>
        <div ref={hand} className="relative translate-y-3 text-brand"><Hand size={46} fill="#fff" /></div>
      </div>
    </div>
  );
}

/** The 3D map in a white square box, with what you can do with it written under it.
    The canvas lies below the page, so the box is a white frame around an opening, never a filled panel. */
export function MapBox({ b }: { b: Booking }) {
  return (
    <div className="map-box">
      <div className="relative">
        <MapSlot b={b} className="h-[min(326px,calc(100vw-64px))] lg:h-[clamp(150px,100dvh_-_522px,280px)] short:!h-[128px]" />
        {!b.poster && <DragDemo />}
      </div>
      <div className="bg-white pb-3 pt-2.5 short:pb-1.5 short:pt-1.5">
        {!b.poster && <p className="mb-1.5 flex items-center justify-center gap-2 text-[14px] lg:text-[13px] lg:max-xl:gap-1.5 lg:max-xl:text-[12px] font-medium text-brand short:hidden"><Hand size={18} />{b.t('book.hint')}</p>}
        <Legend b={b} />
      </div>
    </div>
  );
}
