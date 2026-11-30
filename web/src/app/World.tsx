import { lazy, Suspense, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useStore } from './store';
import { useBackdropStore } from './backdrop';

const ClubScene = lazy(() => import('../three/ClubScene'));

/** Photo layer cross-fades between sources; the canvas lives underneath and never unmounts. */
function PhotoLayer() {
  const { src, blur, dim, pan } = useBackdropStore();
  const [layers, setLayers] = useState<{ src: string; key: number }[]>([]);
  useEffect(() => {
    if (!src) { setLayers((l) => l.map((x) => ({ ...x }))); return; }
    setLayers((l) => (l.at(-1)?.src === src ? l : [...l.slice(-1), { src, key: Date.now() }]));
  }, [src]);
  return (
    <div aria-hidden className={`fixed inset-0 z-[1] transition-opacity duration-[600ms] ease-[var(--ease-out)] ${src ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
      {layers.map((l, i) => (
        <div key={l.key} className="anim-fade absolute inset-0 overflow-hidden" style={{ zIndex: i }}>
          <img
            src={l.src}
            alt=""
            fetchPriority={i === layers.length - 1 ? 'high' : 'low'}
            className={`size-full object-cover transition-[filter,transform] duration-[600ms] ${blur ? 'scale-110 blur-xl' : ''} ${pan ? 'anim-pan' : ''}`}
          />
        </div>
      ))}
      <div className="absolute inset-0 z-10 bg-ink transition-opacity duration-[600ms]" style={{ opacity: dim }} />
    </div>
  );
}

export function World() {
  const tier = useStore((s) => s.tier);
  const { src, blur } = useBackdropStore();
  const [mount, setMount] = useState(false);

  // Keep first paint light: the 3D chunk and splat load once the page is idle.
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

  const active = !src || blur; // render only while visible
  return (
    <>
      <div className={`world transition-[filter] duration-[600ms] ${blur && !src ? 'blur-lg' : ''}`} aria-hidden>
        {mount && tier !== 'poster' && (
          <Suspense fallback={null}>
            <div className="world" style={{ filter: 'saturate(.9) brightness(.92) contrast(1.05)' }}>
              <ClubScene tier={tier} active={active} />
            </div>
            {/* dusk grade so the daytime capture sits in the brand's evening palette */}
            <div className="world pointer-events-none" style={{ background: 'linear-gradient(180deg, rgba(64,30,80,.34) 0%, rgba(247,97,20,.05) 40%, rgba(7,20,16,.35) 100%)' }} />
          </Suspense>
        )}
      </div>
      <PhotoLayer />
    </>
  );
}

export function SplatLoading() {
  const { t } = useTranslation();
  const { splatProgress, splatReady, tier } = useStore();
  if (splatReady || tier === 'poster') return null;
  return (
    <div role="status" className="glass t-label inline-flex items-center gap-3 rounded-full px-4 py-2">
      <span className="dot-live size-1.5 rounded-full bg-ball" />
      {t('loading3d')} · {Math.round(splatProgress * 100)}%
    </div>
  );
}
