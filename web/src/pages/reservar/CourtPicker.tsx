import { useEffect, useId, useRef, useState } from 'react';
import { COURTS, courtKind } from '../../content/courts';
import type { Booking } from './useBooking';

const ROOM = 420; // px the open list would like

/** The court by name: for the keyboard, for devices without 3D, and for whoever prefers a list to the map.
    A select-only combobox (WAI-ARIA), because the browser's own list can't carry the site's type or colors. */
export function CourtPicker({ b, title }: { b: Booking; /** on a phone the court's big name on the photo is the selector */ title?: boolean }) {
  const { t, lang, n, court } = b;
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const [place, setPlace] = useState({ up: true, max: ROOM });

  const show = () => {
    const r = box.current!.getBoundingClientRect(), above = r.top - 84, below = innerHeight - r.bottom - 20;
    setPlace({ up: above > below, max: Math.min(ROOM, Math.max(above, below)) });
    setAt(Math.max(0, COURTS.findIndex((c) => c.n === n)));
    setOpen(true);
  };
  const choose = (i: number) => { b.setN(COURTS[i].n); setOpen(false); };
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener('pointerdown', away);
    return () => removeEventListener('pointerdown', away);
  }, [open]);
  useEffect(() => { if (open) list.current?.children[at]?.scrollIntoView({ block: 'nearest' }); }, [open, at]);

  const onKey = (e: React.KeyboardEvent) => {
    const last = COURTS.length - 1;
    if (/^[1-9]$/.test(e.key)) { const i = COURTS.findIndex((c) => c.n === Number(e.key)); if (open) setAt(i); else choose(i); return; }
    if (!open) { if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) { e.preventDefault(); show(); } return; }
    if (e.key === 'Tab') { setOpen(false); return; }
    const to = { ArrowDown: Math.min(at + 1, last), ArrowUp: Math.max(at - 1, 0), Home: 0, End: last }[e.key];
    if (to !== undefined) setAt(to);
    else if (e.key === 'Enter' || e.key === ' ') choose(at);
    else if (e.key === 'Escape') setOpen(false);
    else return;
    e.preventDefault();
  };

  return (
    <div ref={box} className={"court-picker relative"}>
      <button type="button" role="combobox" aria-label={t('book.court')} aria-haspopup="listbox" aria-expanded={open} aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${at}` : undefined} data-court={n ?? ''} onClick={() => (open ? setOpen(false) : show())} onKeyDown={onKey}
        className={title ? 'on-photo flex items-center gap-3.5 text-left' : 'field-pill flex h-[58px] w-full items-center gap-2 pl-6 pr-5 text-left short:h-11'}>
        <span className={title ? '' : 'min-w-0 flex-1'}>
          <span className={`block font-title ${title ? 'court-title text-[44px] leading-none' : 'truncate text-[21px] leading-6 short:text-[18px] short:leading-5'}`}>{court ? court.name[lang] : t(b.poster ? 'book.pick' : 'desk.onMap')}</span>
          {!title && <span className="absolute right-6 top-2 text-[14px] font-medium underline underline-offset-4 short:top-1">{t('court.change')}</span>}
          {!title && <span className="block truncate text-[13px] leading-4 tabular-nums">{b.shortDay(b.day)}{b.ok && b.slot && ` · ${b.slot.start} – ${b.end}`}</span>}
        </span>
        {title && <span className="glass-pill flex h-9 items-center px-4 text-[14px] font-medium">{t('court.change')}</span>}
      </button>
      {open && (
        <ul ref={list} id={`${id}-list`} role="listbox" aria-label={t('book.pick')} style={{ maxHeight: place.max }}
          className={`court-list absolute z-40 overflow-y-auto overscroll-contain p-1.5 ${title ? 'left-0 w-[min(340px,calc(100vw-40px))]' : 'right-0 w-[max(100%,340px)]'} ${place.up ? 'bottom-[calc(100%+8px)]' : 'top-[calc(100%+8px)]'}`}>
          {COURTS.map((c, i) => {
            const on = c.n === n, busy = !!b.free && !b.free.includes(c.n);
            return (
              <li key={c.n} id={`${id}-${i}`} role="option" aria-selected={on} data-at={i === at || undefined} onPointerMove={() => setAt(i)} onClick={() => choose(i)}
                className="flex h-11 cursor-pointer items-center gap-3 rounded-[9px] px-3">
                <span className={`font-title text-[20px] leading-none ${busy && !on ? 'text-[var(--cream-64)]' : ''}`}>{c.name[lang]}</span>
                <span className="text-[14px] text-[var(--cream-64)]">{courtKind(c, lang)}{c.singles && ` · ${c.meta[lang].toLowerCase()}`}</span>
                <span className="ml-auto flex items-center gap-2 text-[14px]">
                  {b.free && <span className="text-[var(--cream-64)]">{t(busy ? 'desk.taken' : 'desk.free')}</span>}
                  {on && <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="text-[var(--color-ball-text)]"><path d="m3 8.5 3.2 3.2L13 4.8" /></svg>}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
