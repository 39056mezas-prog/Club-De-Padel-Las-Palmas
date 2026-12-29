import { Link as RouterLink, type LinkProps } from 'react-router';
import { toPlaytomic } from '../lib/bookOn';

/** The site's link. Links to /reservar open Playtomic while bookings are taken there (see lib/bookOn). */
export function Link({ to, state, ...rest }: LinkProps) {
  const out = toPlaytomic(to);
  return out ? <a {...rest} href={out} target="_blank" rel="noreferrer" /> : <RouterLink {...rest} to={to} state={state} />;
}
