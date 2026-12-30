import { useEffect } from 'react';
import { create } from 'zustand';

/** What sits on top of the 3D world for the current route:
    a photo or a muted video loop, 'solid' for the plain dark ground, or nothing (live 3D). */
interface Backdrop { src: string | null; video: string | null; blur: boolean; dim: number; pan: boolean; /** object-position */ pos?: string; set: (b: Partial<Omit<Backdrop, 'set'>>) => void }
export const useBackdropStore = create<Backdrop>((set) => ({ src: null, video: null, blur: false, dim: 0.35, pan: false, set: (b) => set(b) }));

export function useBackdrop(src: string | null, opts: { blur?: boolean; dim?: number; pan?: boolean; video?: string | null; pos?: string } = {}) {
  const set = useBackdropStore((s) => s.set);
  const { blur = false, dim = 0.35, pan = false, video = null, pos } = opts;
  useEffect(() => { set({ src, blur, dim, pan, video, pos }); }, [src, blur, dim, pan, video, pos, set]);
}

/* A clip between stops (the walk-in, ~2.5 s). It is a transition, not a screen: it plays full screen
   over everything, and on its last frame crossfades (~150 ms) to the page. Tap or Esc cuts straight to the end. */
export interface Clip { sources: { src: string; type: string }[]; poster: string; /** already shot at dusk: no evening grade on top */ graded?: boolean }
interface Transition { clip: Clip | null; play: (c: Clip) => Promise<void>; end: () => void; resolve: (() => void) | null }
export const useTransition = create<Transition>((set, get) => ({
  clip: null,
  resolve: null,
  play: (clip) => new Promise<void>((resolve) => set({ clip, resolve })),
  end: () => { get().resolve?.(); set({ clip: null, resolve: null }); },
}));

/** The recorded walk from the entrance to the courts, sized for the screen. */
export function walkClip(): Clip {
  const small = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 767px)').matches;
  const base = `/video/walkin${small ? '-m' : ''}`;
  return { sources: [{ src: `${base}.webm`, type: 'video/webm' }, { src: `${base}.mp4`, type: 'video/mp4' }], poster: '/video/walkin.webp' };
}
