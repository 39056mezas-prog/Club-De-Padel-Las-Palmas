import { describe, expect, it } from 'vitest';
import es from './es.json';
import en from './en.json';

const keys = (o: object, p = ''): string[] => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' ? keys(v, `${p}${k}.`) : [`${p}${k}`]));

describe('i18n', () => {
  it('every ES key has an EN key and vice versa', () => {
    expect(keys(en).sort()).toEqual(keys(es).sort());
  });
});
