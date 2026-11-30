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

/* Full-screen clip between stops (the walk-in). Plays over the canvas, which is already
   rendering the destination; on the last frame it fades out to the live 3D. */
interface Transition { clip: { src: string; poster: string } | null; play: (c: { src: string; poster: string }) => Promise<void>; end: () => void; resolve: (() => void) | null }
export const useTransition = create<Transition>((set, get) => ({
  clip: null,
  resolve: null,
  play: (clip) => new Promise<void>((resolve) => set({ clip, resolve })),
  end: () => { get().resolve?.(); set({ clip: null, resolve: null }); },
}));
