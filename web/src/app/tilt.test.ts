import { describe, expect, it } from 'vitest';
import { calibrator, lean } from './tilt';

describe('tilt', () => {
  it('leans the same way in portrait and in landscape', () => {
    expect(lean(45, 10).roll).toBeGreaterThan(0);
    expect(lean(45, -10).roll).toBeLessThan(0);
    // turned 90° to the left, tipping the top edge of the phone moves the picture sideways
    expect(Math.abs(lean(10, -45, 90).roll)).toBeCloseTo((10 * Math.PI) / 180, 1);
  });
  it('does not jump when the phone passes upright', () => {
    // the browser flips gamma from 80 to -80 there while the phone barely moves
    const a = lean(89, 4), b = lean(91, 4);
    expect(Math.abs(a.pitch - b.pitch)).toBeLessThan(0.1);
    expect(Math.abs(a.roll - b.roll)).toBeLessThan(0.1);
  });
  it('starts centred, stays in range and comes back to the centre', () => {
    const c = calibrator();
    expect(c.read({ roll: 0.3, pitch: 1 }, 0)).toEqual({ x: 0, y: 0 });
    expect(c.read({ roll: 1.4, pitch: 1 }, 16).x).toBe(1);
    let v = { x: 1, y: 0 };
    for (let t = 32; t < 30000; t += 16) v = c.read({ roll: 1.4, pitch: 1 }, t);
    expect(Math.abs(v.x)).toBeLessThan(0.02);
  });
});
