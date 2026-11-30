/* Motion tokens — one source for CSS (styles.css) and the camera rig. */
export const MOTION = {
  hover: { ms: 220, ease: 'cubic-bezier(.16,1,.3,1)' },
  panel: { ms: 400, rise: 12 },
  camera: { minS: 1.2, maxS: 2.4 },
  reduced: { ms: 200 },
} as const;

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** easeInOutCubic for camera flights */
export const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
