import type { ReactNode } from 'react';
type Tone = 'status' | 'type' | 'free';
const tone: Record<Tone, string> = {
  status: 'bg-brand text-white',
  type: 'bg-white text-cream',
  free: 'bg-free/15 text-free border border-free/30',
};
export function Badge({ children, t = 'type', className = '' }: { children: ReactNode; t?: Tone; className?: string }) {
  return <span className={`t-data inline-flex items-center gap-1.5 rounded-full px-3 py-[3px] text-[13px] font-medium leading-5 ${tone[t]} ${className}`}>{children}</span>;
}
export const LiveDot = ({ className = '' }: { className?: string }) => <span aria-hidden className={`dot-live inline-block size-2 rounded-full bg-free ${className}`} />;
