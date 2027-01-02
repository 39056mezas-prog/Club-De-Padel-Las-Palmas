import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { COURTS } from '../../content/courts';
import { courtPhoto, type CourtPhoto as Photo } from '../../content/courtPhotos';

const FADE = 130;      // px in which the sharp photo melts into its blurred copy
const MAX_SCALE = 1.25; // larger than this the photo looks soft
const PHONE_COURT = 130; // px: on a phone the court is at least this tall, also when the free space is lower

interface Free { left: number; top: number; width: number; height: number; W: number; H: number }

/** Where the photo goes so the court lies in the free space and the photo still covers everything around it. */
export function frame(p: Photo, f: Free) {
  const phone = f.W < 1024;
  const fade = phone ? 30 : FADE; // on a phone the photo ends right behind the solid sheet
  const floor = phone ? Math.min(f.H, f.top + f.height + 52 + fade) : f.H - 90; // the photo reaches at least this far down; 52 is the row with the court's name
  const [x0, y0, x1, y1] = p.box;
  const cover = Math.max(f.W / p.w, floor / p.h);
  const least = phone ? PHONE_COURT / (y1 - y0) : 0;
  const s = Math.max(cover, least, Math.min(f.width / (x1 - x0), f.height / (y1 - y0), MAX_SCALE));
  const clamp = (v: number, min: number) => Math.min(0, Math.max(min, v));
  // on a computer a photo from the air may end behind the map and the form, so a court at its right edge is not hidden by them
  const side = phone ? f.W : Math.min(f.W, f.left + f.width + FADE);
  const x = clamp(f.left + f.width / 2 - ((x0 + x1) / 2) * s, side - p.w * s);
  const y = clamp(f.top + f.height / 2 - ((y0 + y1) / 2) * s, floor - p.h * s);
  return { s, x, y, fade, width: Math.min(f.W + FADE, x + p.w * s), height: phone ? floor : Math.min(f.H + FADE, y + p.h * s) };
}

/** The chosen court, full screen and sharp, behind the floating controls. `free` is the space the layout leaves empty:
    the court is framed there. Each court has its own render of the club (content/courtPhotos.ts); the one before stays until the next has arrived.
    It lies between the backdrop and the 3D canvas (World), because the map has to stay on top of it. */
export function CourtPhoto({ n, free }: { n: number; free: RefObject<HTMLElement | null> }) {
  const [f, setF] = useState<Free | null>(null);
  const [layers, setLayers] = useState<{ n: number; src: string }[]>([]);
  const [loaded, setLoaded] = useState<readonly string[]>([]);
  useLayoutEffect(() => {
    const put = () => {
      const r = free.current!.getBoundingClientRect();
      setF({ left: r.left, top: r.top + scrollY, width: r.width, height: r.height, W: document.documentElement.clientWidth, H: innerHeight });
    };
    put();
    const ro = new ResizeObserver(put);
    ro.observe(free.current!);
    addEventListener('resize', put);
    return () => { ro.disconnect(); removeEventListener('resize', put); };
  }, [free]);
  useLayoutEffect(() => {
    const { src } = courtPhoto(n);
    // the photo before stays under the new one until that one has arrived
    setLayers((l) => [...l.filter((x) => x.src !== src && loaded.includes(x.src)).slice(-1), { n, src }]);
  }, [n, loaded]);
  // have the other courts ready too, so a tap shows its court at once; a phone only loads what is asked for
  useEffect(() => {
    if (innerWidth < 1024 || (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const id = setTimeout(() => { for (const c of COURTS) new Image().src = courtPhoto(c.n).src; }, 2500);
    return () => clearTimeout(id);
  }, []);
  if (!f) return null;
  return createPortal(
    <div aria-hidden data-court-photo={n} className="court-photo pointer-events-none fixed inset-0 z-[1] overflow-hidden bg-[#0b1f17]">
      {layers.map((l) => {
        const p = courtPhoto(l.n), { s, x, y, fade, width, height } = frame(p, f);
        const down = height < f.H, right = width < f.W;
        const end = (dir: string, on: boolean) => `linear-gradient(to ${dir}, #000 calc(100% - ${on ? fade : 0}px), ${on ? 'transparent' : '#000'})`;
        const mask = down || right ? { maskImage: `${end('bottom', down)}, ${end('right', right)}`, maskComposite: 'intersect' } : undefined;
        const [cx, cy] = p.mark ?? [p.line.reduce((a, q) => a + q[0], 0) / 4, p.line.reduce((a, q) => a + q[1], 0) / 4];
        return (
          <div key={l.src} className="absolute inset-0 transition-opacity duration-500 ease-[var(--ease-out)]" style={{ opacity: loaded.includes(l.src) ? 1 : 0 }}>
            {mask && <img src={p.src} alt="" className="absolute inset-0 size-full scale-125 object-cover object-bottom blur-2xl brightness-[.72]" />}
            <div className="absolute left-0 top-0 overflow-hidden" style={{ width, height, ...mask }}>
              <div className="absolute left-0 top-0 origin-top-left transition-transform duration-[900ms] ease-[var(--ease-cam)] motion-reduce:!duration-0" style={{ width: p.w, height: p.h, transform: `translate3d(${x}px,${y}px,0) scale(${s})` }}>
                <img src={p.src} alt="" width={p.w} height={p.h} fetchPriority="high" className="block size-full max-w-none"
                  onLoad={() => setLoaded((all) => (all.includes(l.src) ? all : [...all, l.src]))} />
                  <div key={l.n} className="anim-fade absolute inset-0 [animation-delay:350ms]">
                    <span className="court-mark absolute grid size-[30px] place-items-center rounded-full text-[15px] font-bold leading-none" style={{ left: cx, top: cy, transform: `translate(-50%,-100%) scale(${1 / s})`, transformOrigin: '50% 100%' }}>{l.n}</span>
                  </div>
              </div>
            </div>
          </div>
        );
      })}
      <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(7_20_16/.8),rgb(7_20_16/.36)_130px,transparent_230px,transparent_calc(100%-420px),rgb(7_20_16/.5)_calc(100%-190px),rgb(7_20_16/.6))]" />
    </div>,
    document.body,
  );
}
