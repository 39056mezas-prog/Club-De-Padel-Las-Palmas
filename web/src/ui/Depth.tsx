import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { addLayer, type Layer } from '../app/tilt';

interface Props extends Partial<Layer> { children: ReactNode; className?: string }

/** A layer that moves with the tilt of the phone, the mouse and the scroll (app/tilt.ts).
    'frame' and 'backdrop' fill a parent that is positioned and clips; the picture is cut a little larger so its edge never shows. */
export function Depth({ tilt = 8, scroll = 18, mode = 'frame', className = '', children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => addLayer(ref.current!, { tilt, scroll, mode }), [tilt, scroll, mode]);
  const fill = mode !== 'page';
  const x = Math.abs(tilt), y = x + scroll;
  return <div ref={ref} className={`depth ${fill ? 'absolute' : ''} ${className}`} style={fill ? { inset: `${-y}px ${-x}px` } : undefined}>{children}</div>;
}
