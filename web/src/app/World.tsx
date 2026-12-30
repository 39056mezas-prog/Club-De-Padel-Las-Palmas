import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useStore } from './store';
import { useBackdropStore, useTransition } from './backdrop';
import { PHOTO_POS } from '../three/shots';
import { Depth } from '../ui/Depth';

const ClubScene = lazy(() => import('../three/ClubScene'));

const saveData = () => (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;

/** Photo / video layer cross-fades between sources; the canvas lives underneath and never unmounts. */
function PhotoLayer() {
  const { src, video, blur, dim, pan } = useBackdropStore();
  const tier = useStore((s) => s.tier);
  const [layers, setLayers] = useState<{ src: string; video: string | null; key: number }[]>([]);
  useEffect(() => {
    if (!src) return;
    setLayers((l) => (l.at(-1)?.src === src ? l : [...l.slice(-1), { src, video, key: Date.now() }]));
  }, [src, video]);
  const allowVideo = tier !== 'poster' && !saveData() && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <div aria-hidden className={`fixed inset-0 z-[1] overflow-hidden transition-opacity duration-[600ms] ease-[var(--ease-out)] ${src ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      <Depth mode="backdrop" tilt={16} scroll={36}>
      {layers.map((l, i) => (
        <div key={l.key} className="anim-fade absolute inset-0 overflow-hidden" style={{ zIndex: i }}>
          {l.src === 'solid' ? <div className="size-full bg-[radial-gradient(ellipse_at_50%_0%,#0c2119,#071410_65%)]" /> : l.video && allowVideo ? (
            <video src={l.video} poster={l.src} autoPlay muted loop playsInline preload="auto"
              className={`size-full object-cover transition-[filter,transform] duration-[600ms] ${blur ? 'scale-110 blur-xl' : ''}`} />
          ) : (
            <img src={l.src} alt="" style={{ objectPosition: PHOTO_POS[l.src] }} fetchPriority={i === layers.length - 1 ? 'high' : 'low'}
              className={`size-full object-cover transition-[filter,transform] duration-[600ms] ${blur ? 'scale-110 blur-xl' : ''} ${pan ? 'anim-pan' : ''}`} />
          )}
        </div>
      ))}
      </Depth>
      <div className="absolute inset-0 z-10 bg-ink transition-opacity duration-[600ms]" style={{ opacity: src === 'solid' ? 0 : dim }} />
    </div>
  );
}

/* Evening grade for the clips. */
const GRADE_FILTER = 'saturate(.9) brightness(.92) contrast(1.05)';
const GRADE_OVERLAY = 'linear-gradient(180deg, rgba(64,30,80,.34) 0%, rgba(247,97,20,.05) 40%, rgba(7,20,16,.35) 100%)';

/** The walk-in: a ~2.5 s clip, no UI. Crossfades to the page on its last frame. */
function TransitionPlayer() {
  const { clip, end } = useTransition();
  const [fading, setFading] = useState(false);
  const done = useRef(false);
  useEffect(() => { setFading(false); done.current = false; }, [clip]);
  useEffect(() => {
    if (!clip) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') finish(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });
  if (!clip) return null;
  function finish() {
    if (done.current) return;
    done.current = true;
    setFading(true);
    setTimeout(end, 150);
  }
  return (
    <div aria-hidden onClick={finish} className={`fixed inset-0 z-30 cursor-pointer bg-ink transition-opacity duration-150 ease-linear ${fading ? 'opacity-0' : 'opacity-100'}`}>
      <video poster={clip.poster} autoPlay muted playsInline preload="auto" onEnded={finish} onError={finish}
        onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration && v.duration - v.currentTime < 0.15) finish(); }}
        className="size-full object-cover" style={clip.graded ? undefined : { filter: GRADE_FILTER }}>
        {clip.sources.map((s) => <source key={s.src} src={s.src} type={s.type} />)}
      </video>
      {!clip.graded && <div className="pointer-events-none absolute inset-0" style={{ background: GRADE_OVERLAY }} />}
    </div>
  );
}

export function World() {
  const tier = useStore((s) => s.tier);
  const slot = useStore((s) => s.mapSlot);
  const { src, blur } = useBackdropStore();
  const clip = useTransition((s) => s.clip);
  const [mount, setMount] = useState(false);

  // Keep first paint light: the 3D chunk loads once the page is idle.
  useEffect(() => {
    if (tier === 'poster') return;
    const go = () => setMount(true);
    const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
    const schedule = () => {
      if (w.requestIdleCallback) { const id = w.requestIdleCallback(go, { timeout: 1500 }); return () => w.cancelIdleCallback?.(id); }
      const id = setTimeout(go, 600); return () => clearTimeout(id);
    };
    if (document.readyState === 'complete') return schedule();
    let cancel: (() => void) | undefined;
    const onLoad = () => { cancel = schedule(); };
    addEventListener('load', onLoad, { once: true });
    return () => { removeEventListener('load', onLoad); cancel?.(); };
  }, [tier]);

  const active = !src || blur || !!clip || !!slot; // render only while visible
  return (
    <>
      <div className={`world ${slot ? 'world-slot' : ''} transition-[filter] duration-[600ms] ${blur && !src ? 'blur-lg' : ''}`} style={slot ? { left: slot.left, top: slot.top, width: slot.width, height: slot.height } : undefined} aria-hidden>
        {mount && tier !== 'poster' && (
          <Suspense fallback={null}>
            <div className="world">
              <ClubScene tier={tier} active={active} />
            </div>
            {/* the club fades into the dark at the edges, so the title and the panel read */}
            {!slot && <div className="world world-shade pointer-events-none" />}
          </Suspense>
        )}
      </div>
      <PhotoLayer />
      {slot?.sheet && <div aria-hidden className="desk-sheet absolute z-[1]" style={{ ...slot.sheet }} />}
      <TransitionPlayer />
    </>
  );
}

