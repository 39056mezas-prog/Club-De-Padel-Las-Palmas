import { Link } from './SiteLink';
import { Depth } from './Depth';
import { Arrow } from './Button';

interface Props { to: string; img: string; title: string; desc: string; active?: boolean; onFocus?: () => void }

/** Photo card. The chosen one has the orange outline and says what it opens. */
export function DiscoveryCard({ to, img, title, desc, active, onFocus }: Props) {
  return (
    <Link to={to} onMouseEnter={onFocus} onFocus={onFocus} data-active={active || undefined}
      className="group relative block h-[230px] overflow-hidden rounded-[14px] border border-[var(--cream-40)] bg-panel outline-none transition-[box-shadow,border-color] duration-[220ms] focus-visible:outline-none data-[active]:border-transparent data-[active]:shadow-[0_0_0_2px_var(--color-ball),0_0_34px_-4px_rgba(247,97,20,.55)] md:h-[clamp(190px,27dvh,280px)]">
      <Depth scroll={12}><img src={img} alt="" className="size-full object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.04]" /></Depth>
      <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/25 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 md:max-xl:p-3">
        <div>
          <h2 className="whitespace-pre-line font-title text-[19px] md:text-[clamp(15px,1.3vw,19px)] leading-[1.02] text-cream">{title}</h2>
          <p className="mt-1.5 hidden text-[12px] leading-snug text-[var(--cream-64)] group-data-[active]:block">{desc}</p>
        </div>
        <span className="grid size-6 shrink-0 place-items-center rounded-full border border-cream/80 transition-colors group-hover:border-ball group-data-[active]:border-ball group-data-[active]:text-[var(--color-ball-text)]"><Arrow /></span>
      </div>
    </Link>
  );
}
