import type { ReactNode } from 'react';
type Tone = 'status' | 'type' | 'free';
const tone: Record<Tone, string> = {
  status: 'bg-ball text-ink',
  type: 'bg-cream text-ink light:bg-white light:text-cream',
  free: 'bg-free/15 text-free border border-free/30',
};
export function Badge({ children, t = 'type', className = '' }: { children: ReactNode; t?: Tone; className?: string }) {
  return <span className={`t-data inline-flex items-center gap-1.5 rounded-[6px] px-2 py-[2px] text-[13px] font-semibold leading-5 light:rounded-full light:px-3 light:py-[3px] light:font-medium ${tone[t]} ${className}`}>{children}</span>;
}
export const LiveDot = ({ className = '' }: { className?: string }) => <span aria-hidden className={`dot-live inline-block size-2 rounded-full bg-free ${className}`} />;
