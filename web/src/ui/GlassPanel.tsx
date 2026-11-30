import type { ComponentProps } from 'react';
export function GlassPanel({ className = '', strong, ...rest }: ComponentProps<'div'> & { strong?: boolean }) {
  return <div className={`glass ${strong ? 'glass-strong' : ''} rounded-[26px] anim-rise ${className}`} {...rest} />;
}
