/** One thin line set, 20 px grid. */
const D = {
  home: 'M3 9.2 10 3.4l7 5.8M4.8 8v8.6h3.6v-4.8h3.2v4.8h3.6V8',
  calendar: 'M3.2 5.2h13.6v11.6H3.2zM3.2 8.6h13.6M6.8 3v3.4M13.2 3v3.4M6.4 11.4h.01M10 11.4h.01M13.6 11.4h.01M6.4 14h.01M10 14h.01',
  check: 'M3.2 5.2h13.6v11.6H3.2zM3.2 8.6h13.6M6.8 3v3.4M13.2 3v3.4M7.4 12.6l1.9 1.8 3.4-3.4',
  trophy: 'M6.2 3.4h7.6v4.8a3.8 3.8 0 0 1-7.6 0zM6.2 5H3.4c0 2.8 1 4.2 3 4.4M13.8 5h2.8c0 2.8-1 4.2-3 4.4M10 12v2.6M6.8 16.8h6.4M8 14.6h4',
  image: 'M3 4h14v12H3zM3 13.4l4-3.8 3.4 3 2.4-2 4.2 3.6M12.8 7.4h.01',
  clock: 'M10 2.8a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4M10 6v4.2l2.8 1.6',
  people: 'M7 9.4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M2.6 15.8c0-2.6 1.8-4.2 4.4-4.2s4.4 1.6 4.4 4.2M13.2 9.2a2.1 2.1 0 1 0-.6-4.1M13.6 11.6c2.2 0 3.8 1.4 3.8 3.8',
  person: 'M10 9.6a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4.4 16.6c0-3 2.2-4.8 5.6-4.8s5.6 1.8 5.6 4.8',
  phone: 'M6.2 2.8h7.6v14.4H6.2zM9.2 14.8h1.6',
  court: 'M5 2.6h10v14.8H5zM5 10h10M5 6h10M5 14h10M10 6v8',
  next: 'm7.6 4.6 5.4 5.4-5.4 5.4',
} as const;
export type IconName = keyof typeof D;
export const Icon = ({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={D[name]} /></svg>
);
