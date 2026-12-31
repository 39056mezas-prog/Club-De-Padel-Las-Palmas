import { useEffect } from 'react';
import { useMeta } from '../lib/seo';
import { useStore } from '../app/store';
import { useBackdrop } from '../app/backdrop';
import { courtPhoto, photoPos } from '../content/courtPhotos';
import { useBooking } from './reservar/useBooking';
import { Details } from './reservar/parts';
import { Desk } from './reservar/Desk';

/** 02 · Reservar: choose a court, a day and an hour in any order; a second sheet takes the name and confirms. */
export default function Reservar() {
  useMeta('book');
  const b = useBooking();
  const setStop = useStore((s) => s.setStop);
  useEffect(() => { setStop('map'); }, [setStop]);
  useBackdrop(courtPhoto(b.court?.n).src, { dim: 0, pos: photoPos(b.court?.n) });
  return <section className="relative min-h-dvh"><Desk b={b} /><Details b={b} /></section>;
}
