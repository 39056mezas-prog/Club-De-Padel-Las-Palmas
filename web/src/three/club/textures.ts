import * as THREE from 'three';

const cache = new Map<string, THREE.Texture>();

/** Court surface with padel lines: outer box, net, service lines, centre line. */
export function courtTexture(base: string): THREE.Texture {
  const key = `court:${base}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 256; c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = 'rgba(255,255,255,.88)'; g.lineWidth = 5;
  g.strokeRect(10, 10, 236, 492);
  for (const y of [150, 256, 362]) { g.beginPath(); g.moveTo(10, y); g.lineTo(246, y); g.stroke(); }
  g.beginPath(); g.moveTo(128, 150); g.lineTo(128, 362); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  cache.set(key, t);
  return t;
}

export type LabelState = 'free' | 'taken' | 'selected' | 'idle';

/** Round number badge. Free = green ring, selected = orange fill, taken = dimmed. */
export function numberTexture(n: number, state: LabelState): THREE.Texture {
  const key = `num:${n}:${state}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.beginPath(); g.arc(64, 64, 56, 0, Math.PI * 2);
  g.fillStyle = state === 'taken' ? 'rgba(16,24,22,.72)' : '#18201e';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = state === 'selected' ? '#f76114' : state === 'taken' ? 'rgba(200,205,198,.35)' : '#b9beb8';
  g.stroke();
  g.fillStyle = state === 'selected' ? '#ffffff' : state === 'taken' ? 'rgba(200,205,198,.4)' : '#c9cdc7';
  g.font = '700 66px "Inter Variable", Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(String(n), 64, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

export function signTexture(text: string): THREE.Texture {
  const key = `sign:${text}`;
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#101a17'; g.beginPath(); g.roundRect(6, 6, 500, 116, 40); g.fill();
  g.lineWidth = 5; g.strokeStyle = '#f76114'; g.stroke();
  g.fillStyle = '#ecefe2';
  g.font = '500 54px "Inter Variable", Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text.toUpperCase(), 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Evening sky for the dome: blue overhead, green where it meets the grounds. */
export function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0e4a75');
  grad.addColorStop(0.3, '#17557f');
  grad.addColorStop(0.46, '#1f5a78');
  grad.addColorStop(0.5, '#275f63');
  grad.addColorStop(0.53, '#24602e');
  grad.addColorStop(1, '#24602e');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const make = (key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture => {
  if (cache.has(key)) return cache.get(key)!;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  cache.set(key, t);
  return t;
};

/** The same court in one tone with hairlines, for the model (ClubPlan). */
export const planCourtTexture = (base: string, line: string) => make(`plan:${base}:${line}`, 256, 512, (g) => {
  g.fillStyle = base; g.fillRect(0, 0, 256, 512);
  g.strokeStyle = line; g.lineWidth = 4;
  for (const y of [78, 434]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); }
  for (const [a, b] of [[78, 290], [420, 434]]) { g.beginPath(); g.moveTo(128, a); g.lineTo(128, b); g.stroke(); } // gap for the number
});

/** A bare number, painted on the near half of the court. */
export const planNumber = (n: number, ink: string) => make(`pnum:${n}:${ink}`, 128, 128, (g) => {
  g.fillStyle = ink; g.font = '500 74px "Inter Variable", Inter, Arial, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(n), 64, 69);
});

/** A small place name. */
export function planWord(text: string, ink: string, paper?: string) {
  const w = 70 + text.length * 34, h = 84;
  return { ratio: w / h, map: make(`pword:${text}:${ink}:${paper}`, w, h, (g) => {
    if (paper) { g.fillStyle = paper; g.beginPath(); g.roundRect(0, 0, w, h, 14); g.fill(); }
    g.fillStyle = ink; g.font = '500 48px "Inter Variable", Inter, Arial, sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, w / 2, h / 2 + 3);
  }) };
}
