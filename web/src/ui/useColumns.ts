import { useEffect, useState } from 'react';
/** Columns of a responsive grid (2 phone / 3 tablet / 4 desktop), matching the grid classes. */
export function useColumns(map: { base: number; md: number; lg: number } = { base: 2, md: 3, lg: 4 }) {
  const get = () => (matchMedia('(min-width: 1024px)').matches ? map.lg : matchMedia('(min-width: 768px)').matches ? map.md : map.base);
  const [n, setN] = useState(get);
  useEffect(() => { const on = () => setN(get()); addEventListener('resize', on); return () => removeEventListener('resize', on); });
  return n;
}
