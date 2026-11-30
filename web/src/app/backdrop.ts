import { useEffect } from 'react';
import { create } from 'zustand';

/** What sits on top of the 3D world for the current route:
    a photo or a muted video loop (Cielo, La entrada, other pages, no-WebGL) — or nothing (live 3D). */
interface Backdrop { src: string | null; video: string | null; blur: boolean; dim: number; pan: boolean; set: (b: Partial<Omit<Backdrop, 'set'>>) => void }
export const useBackdropStore = create<Backdrop>((set) => ({ src: null, video: null, blur: false, dim: 0.35, pan: false, set: (b) => set(b) }));

export function useBackdrop(src: string | null, opts: { blur?: boolean; dim?: number; pan?: boolean; video?: string | null } = {}) {
  const set = useBackdropStore((s) => s.set);
  const { blur = false, dim = 0.35, pan = false, video = null } = opts;
  useEffect(() => { set({ src, blur, dim, pan, video }); }, [src, blur, dim, pan, video, set]);
}

/* A clip between stops (the walk-in, ~2.5 s). It is a transition, not a screen: it plays full screen
   over the canvas, which is already rendering the destination pose, and on its last frame
   crossfades (~150 ms) to the live scan. Tap or Esc cuts straight to the end. */
export interface Clip { sources: { src: string; type: string }[]; poster: string }
interface Transition { clip: Clip | null; play: (c: Clip) => Promise<void>; end: () => void; resolve: (() => void) | null }
export const useTransition = create<Transition>((set, get) => ({
  clip: null,
  resolve: null,
  play: (clip) => new Promise<void>((resolve) => set({ clip, resolve })),
  end: () => { get().resolve?.(); set({ clip: null, resolve: null }); },
}));

/** The walk-in and its reversed copy (Back), sized for the screen. */
export function walkClip(dir: 'in' | 'back' = 'in'): Clip {
  const small = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 767px)').matches;
  const base = `/video/walkin${small ? '-m' : ''}`;
  return dir === 'in'
    ? { sources: [{ src: `${base}.webm`, type: 'video/webm' }, { src: `${base}.mp4`, type: 'video/mp4' }], poster: '/video/walkin.webp' }
    : { sources: [{ src: `${base}-back.mp4`, type: 'video/mp4' }], poster: '/video/walkin-end.webp' };
}
