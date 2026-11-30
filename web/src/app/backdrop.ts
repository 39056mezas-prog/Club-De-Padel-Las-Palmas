import { useEffect } from 'react';
import { create } from 'zustand';

/** What sits on top of the 3D world for the current route:
    a photo (Cielo, La entrada, courts not yet captured, no-WebGL) or nothing (live 3D). */
interface Backdrop { src: string | null; blur: boolean; dim: number; pan: boolean; set: (b: Partial<Omit<Backdrop, 'set'>>) => void }
export const useBackdropStore = create<Backdrop>((set) => ({ src: null, blur: false, dim: 0.35, pan: false, set: (b) => set(b) }));

export function useBackdrop(src: string | null, opts: { blur?: boolean; dim?: number; pan?: boolean } = {}) {
  const set = useBackdropStore((s) => s.set);
  const { blur = false, dim = 0.35, pan = false } = opts;
  useEffect(() => { set({ src, blur, dim, pan }); }, [src, blur, dim, pan, set]);
}
