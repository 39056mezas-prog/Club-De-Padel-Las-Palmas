import { Link } from 'react-router';
import type { ComponentProps, ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'tertiary';
const base = 'inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-[transform,background-color,box-shadow,opacity] duration-[220ms] ease-[var(--ease-out)] active:scale-[.98] disabled:opacity-50 disabled:pointer-events-none';
const styles: Record<Variant, string> = {
  primary: 'bg-ball text-ink hover:brightness-110 hover:shadow-[0_8px_30px_-8px_rgba(247,97,20,.6)]',
  secondary: 'bg-cream text-ink hover:bg-white',
  tertiary: 'border border-[var(--cream-40)] text-cream hover:border-cream hover:bg-white/5',
};
const sizes = { sm: 'h-9 px-4 text-[14px]', md: 'h-11 px-5 text-[15px]', lg: 'h-14 px-7 text-[16px]' };

export const Arrow = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden fill="none"><path d="M1 7h11M8 3l4 4-4 4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

interface Common { variant?: Variant; size?: keyof typeof sizes; arrow?: boolean; children: ReactNode; className?: string }

export function Button({ variant = 'primary', size = 'md', arrow, children, className = '', ...rest }: Common & ComponentProps<'button'>) {
  return <button className={`${base} ${styles[variant]} ${sizes[size]} ${className}`} {...rest}>{children}{arrow && <Arrow />}</button>;
}

export function ButtonLink({ variant = 'primary', size = 'md', arrow, children, className = '', ...rest }: Common & ComponentProps<typeof Link>) {
  return <Link className={`${base} ${styles[variant]} ${sizes[size]} ${className}`} {...rest}>{children}{arrow && <Arrow />}</Link>;
}
