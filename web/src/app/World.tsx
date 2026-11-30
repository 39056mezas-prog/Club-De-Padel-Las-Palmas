import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from './store';
import { useBackdropStore, useTransition } from './backdrop';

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
    <div aria-hidden className={`fixed inset-0 z-[1] transition-opacity duration-[600ms] ease-[var(--ease-out)] ${src ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      {layers.map((l, i) => (
        <div key={l.key} className="anim-fade absolute inset-0 overflow-hidden" style={{ zIndex: i }}>
          {l.video && allowVideo ? (
            <video src={l.video} poster={l.src} autoPlay muted loop playsInline preload="auto"
              className={`size-full object-cover transition-[filter,transform] duration-[600ms] ${blur ? 'scale-110 blur-xl' : ''}`} />
          ) : (
            <img src={l.src} alt="" fetchPriority={i === layers.length - 1 ? 'high' : 'low'}
              className={`size-full object-cover transition-[filter,transform] duration-[600ms] ${blur ? 'scale-110 blur-xl' : ''} ${pan ? 'anim-pan' : ''}`} />
          )}
        </div>
      ))}
      <div className="absolute inset-0 z-10 bg-ink transition-opacity duration-[600ms]" style={{ opacity: dim }} />
    </div>
  );
}

/** The walk-in: full-screen clip with Saltar; fades to the live 3D on its last frame. */
function TransitionPlayer() {
  const { t } = useTranslation();
  const { clip, end } = useTransition();
  const [fading, setFading] = useState(false);
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => { setFading(false); }, [clip]);
  if (!clip) return null;
  const finish = () => { if (fading) return; setFading(true); setTimeout(end, 400); };
  return (
    <div className={`fixed inset-0 z-30 bg-ink transition-opacity duration-[400ms] ${fading ? 'opacity-0' : 'opacity-100'}`}>
      <video ref={ref} src={clip.src} poster={clip.poster} autoPlay muted playsInline onEnded={finish} onError={finish}
        onTimeUpdate={(e) => { const v = e.currentTarget; if (v.duration && v.duration - v.currentTime < 0.35) finish(); }}
        className="size-full object-cover" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink/60 via-transparent to-ink/30" />
      <button onClick={finish} className="glass t-label absolute bottom-8 right-[var(--gutter)] rounded-full px-5 py-3 !text-cream hover:bg-white/10">{t('cielo.skip')} →</button>
    </div>
  );
}

export function World() {
  const tier = useStore((s) => s.tier);
  const { src, blur } = useBackdropStore();
  const clip = useTransition((s) => s.clip);
  const [mount, setMount] = useState(false);

  // Keep first paint light: the 3D chunk and the scan load once the page is idle.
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

  const active = !src || blur || !!clip; // render only while visible
  return (
    <>
      <div className={`world transition-[filter] duration-[600ms] ${blur && !src ? 'blur-lg' : ''}`} aria-hidden>
        {mount && tier !== 'poster' && (
          <Suspense fallback={null}>
            <div className="world" style={{ filter: 'saturate(.9) brightness(.92) contrast(1.05)' }}>
              <ClubScene tier={tier} active={active} />
            </div>
            {/* dusk grade so the daytime scan sits in the brand's evening palette */}
            <div className="world pointer-events-none" style={{ background: 'linear-gradient(180deg, rgba(64,30,80,.34) 0%, rgba(247,97,20,.05) 40%, rgba(7,20,16,.35) 100%)' }} />
          </Suspense>
        )}
      </div>
      <PhotoLayer />
      <TransitionPlayer />
    </>
  );
}

export function SplatLoading() {
  const { t } = useTranslation();
  const { splatProgress, splatReady, tier } = useStore();
  if (splatReady || tier === 'poster') return null;
  return (
    <div role="status" className="glass t-label inline-flex w-fit items-center gap-3 rounded-full px-4 py-2">
      <span className="dot-live size-1.5 rounded-full bg-ball" />
      {t('loading3d')} · {Math.round(splatProgress * 100)}%
    </div>
  );
}
