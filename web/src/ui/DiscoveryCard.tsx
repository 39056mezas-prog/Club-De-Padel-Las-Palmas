import { Link } from 'react-router';
import { Arrow } from './Button';

interface Props { to: string; state?: unknown; img: string; title: string; desc: string; active?: boolean; onFocus?: () => void; className?: string }

/** Photo card: thin cream border at rest; hover/focus → scale 1.05, orange outline, one-line description. */
export function DiscoveryCard({ to, state, img, title, desc, active, onFocus, className = '' }: Props) {
  return (
    <Link
      to={to}
      state={state}
      onMouseEnter={onFocus}
      onFocus={onFocus}
      data-active={active || undefined}
      className={`group relative block aspect-[3/4] overflow-hidden rounded-[18px] border border-[var(--cream-40)] bg-panel outline-none
        transition-[transform,box-shadow,border-color] duration-[220ms] ease-[var(--ease-out)]
        md:hover:scale-[1.05] hover:border-transparent hover:shadow-[0_0_0_2px_var(--color-ball),0_30px_60px_-20px_rgba(0,0,0,.7)]
        md:focus-visible:scale-[1.05] focus-visible:border-transparent focus-visible:shadow-[0_0_0_2px_var(--color-ball),0_30px_60px_-20px_rgba(0,0,0,.7)]
        md:data-[active]:scale-[1.05] data-[active]:border-transparent data-[active]:shadow-[0_0_0_2px_var(--color-ball),0_30px_60px_-20px_rgba(0,0,0,.7)]
        focus-visible:outline-none ${className}`}
    >
      <img src={img} alt="" loading="lazy" className="absolute inset-0 size-full object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.04]" />
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-4">
        <div className="flex items-end justify-between gap-2">
          <h3 className="whitespace-pre-line font-serif text-[26px] leading-[1.02] text-cream">{title}</h3>
          <span className="grid size-8 shrink-0 place-items-center rounded-full border border-[var(--cream-40)] text-cream transition-colors group-hover:border-ball group-hover:bg-ball group-hover:text-ink group-data-[active]:border-ball group-data-[active]:bg-ball group-data-[active]:text-ink"><Arrow /></span>
        </div>
        <p className="grid grid-rows-[0fr] text-[13px] leading-snug text-[var(--cream-64)] transition-[grid-template-rows,opacity,margin] duration-[220ms] ease-[var(--ease-out)] opacity-0 group-hover:mt-2 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-visible:mt-2 group-focus-visible:grid-rows-[1fr] group-focus-visible:opacity-100 group-data-[active]:mt-2 group-data-[active]:grid-rows-[1fr] group-data-[active]:opacity-100">
          <span className="overflow-hidden">{desc}</span>
        </p>
      </div>
    </Link>
  );
}
