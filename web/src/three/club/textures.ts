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
  g.fillStyle = state === 'selected' ? '#f76114' : state === 'taken' ? 'rgba(7,20,16,.6)' : 'rgba(7,20,16,.9)';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = state === 'free' ? '#7be08a' : state === 'selected' ? '#f76114' : 'rgba(236,239,226,.45)';
  g.stroke();
  g.fillStyle = state === 'selected' ? '#071410' : state === 'taken' ? 'rgba(236,239,226,.45)' : '#ecefe2';
  g.font = '600 64px "Barlow Condensed", "Arial Narrow", Arial, sans-serif';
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
  g.fillStyle = '#10211a'; g.fillRect(0, 0, 512, 128);
  g.fillStyle = '#f2ead6';
  g.font = '400 58px "Instrument Serif", Georgia, serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  cache.set(key, t);
  return t;
}

/** Dusk sky gradient for the dome. */
export function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#0b1830');
  grad.addColorStop(0.32, '#2a3d6a');
  grad.addColorStop(0.56, '#6a5a8a');
  grad.addColorStop(0.76, '#c07a5a');
  grad.addColorStop(0.9, '#e08a46');
  grad.addColorStop(1, '#7a3c22');
  g.fillStyle = grad; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
