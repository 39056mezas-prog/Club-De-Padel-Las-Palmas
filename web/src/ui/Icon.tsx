/** One thin line set, 20 px grid. */
const D = {
  calendar: 'M3.2 5.2h13.6v11.6H3.2zM3.2 8.6h13.6M6.8 3v3.4M13.2 3v3.4M6.4 11.4h.01M10 11.4h.01M13.6 11.4h.01M6.4 14h.01M10 14h.01',
  check: 'M3.2 5.2h13.6v11.6H3.2zM3.2 8.6h13.6M6.8 3v3.4M13.2 3v3.4M7.4 12.6l1.9 1.8 3.4-3.4',
  clock: 'M10 2.8a7.2 7.2 0 1 0 0 14.4 7.2 7.2 0 0 0 0-14.4M10 6v4.2l2.8 1.6',
  people: 'M7 9.4a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5M2.6 15.8c0-2.6 1.8-4.2 4.4-4.2s4.4 1.6 4.4 4.2M13.2 9.2a2.1 2.1 0 1 0-.6-4.1M13.6 11.6c2.2 0 3.8 1.4 3.8 3.8',
  person: 'M10 9.6a3 3 0 1 0 0-6 3 3 0 0 0 0 6M4.4 16.6c0-3 2.2-4.8 5.6-4.8s5.6 1.8 5.6 4.8',
  phone: 'M6.2 2.8h7.6v14.4H6.2zM9.2 14.8h1.6',
  next: 'm7.6 4.6 5.4 5.4-5.4 5.4',
} as const;
export type IconName = keyof typeof D;
export const Icon = ({ name, size = 20, className = '' }: { name: IconName; size?: number; className?: string }) => (
  <svg aria-hidden width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className}`}><path d={D[name]} /></svg>
);
