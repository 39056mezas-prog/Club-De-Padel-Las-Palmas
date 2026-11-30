import type { Tier } from '../app/store';

/** Pick the 3D tier: desktop scan (970k splats), mobile scan (437k splats), or photo posters (no WebGL2).
    `?tier=desktop|mobile|poster` overrides for testing. */
export function detectTier(): Tier {
  const forced = new URLSearchParams(location.search).get('tier');
  if (forced === 'desktop' || forced === 'mobile' || forced === 'poster') return forced;
  try {
    const c = document.createElement('canvas');
    if (!c.getContext('webgl2')) return 'poster';
  } catch { return 'poster'; }
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean; effectiveType?: string } };
  if (nav.connection?.saveData) return 'poster';
  const coarse = matchMedia('(pointer: coarse)').matches;
  const small = Math.min(screen.width, screen.height) < 820;
  const lowMem = (nav.deviceMemory ?? 8) <= 4;
  const slowNet = ['slow-2g', '2g', '3g'].includes(nav.connection?.effectiveType ?? '');
  return coarse || small || lowMem || slowNet ? 'mobile' : 'desktop';
}
