import { Link } from './SiteLink';
import { Arrow } from './Button';

/** A photo with its title under it, on the sheet. */
export function DiscoveryCard({ to, img, title, desc, onFocus }: { to: string; img: string; title: string; desc: string; onFocus?: () => void }) {
  return (
    <Link to={to} onFocus={onFocus} className="group block rounded-[20px]">
      <span className="block aspect-[4/3] overflow-hidden rounded-[20px]"><img src={img} alt="" className="size-full object-cover transition-transform duration-[600ms] ease-[var(--ease-out)] group-hover:scale-[1.04]" /></span>
      <span className="mt-4 flex items-start justify-between gap-3">
        <span><h2 className="t-h3">{title}</h2><span className="mt-1 block text-[15px] text-[var(--cream-64)]">{desc}</span></span>
        <span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-white/80 transition-colors group-hover:bg-brand group-hover:text-white"><Arrow /></span>
      </span>
    </Link>
  );
}
