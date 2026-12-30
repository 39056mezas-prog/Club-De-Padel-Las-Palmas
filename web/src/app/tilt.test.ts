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
  it('starts centred and stays in range', () => {
    const c = calibrator();
    expect(c.read({ roll: 0.3, pitch: 1 })).toEqual({ x: 0, y: 0 });
    expect(c.read({ roll: 1.4, pitch: 1 }).x).toBe(1);
    expect(c.read({ roll: -1.4, pitch: 1 }).x).toBe(-1);
  });
  it('ignores a trembling hand and stands still after a tilt', () => {
    const c = calibrator();
    const shake = (i: number) => 0.04 * Math.sin(i * 1.7); // about 2 degrees each way
    for (let i = 0; i < 500; i++) expect(c.read({ roll: shake(i), pitch: 1 + shake(i + 3) })).toEqual({ x: 0, y: 0 });
    for (let i = 0; i < 50; i++) c.read({ roll: 0.25 + shake(i), pitch: 1 });
    const at = c.read({ roll: 0.25, pitch: 1 }).x;
    expect(at).toBeGreaterThan(0.3);
    for (let i = 0; i < 500; i++) expect(c.read({ roll: 0.25 + shake(i) * 0.9, pitch: 1 }).x).toBe(at);
  });
});
