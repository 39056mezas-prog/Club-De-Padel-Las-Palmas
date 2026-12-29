import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Photo } from '../content/photos';

/** Full-size photo viewer. ← → move, Esc or a click outside closes. */
export function Lightbox({ set, at, onAt }: { set: Photo[]; at: number | null; onAt: (i: number | null) => void }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'en' ? 'en' : 'es';
  const dlg = useRef<HTMLDialogElement>(null);
  const open = at !== null;
  useEffect(() => { if (open) dlg.current?.showModal(); else dlg.current?.close(); }, [open]);
  const go = (d: number) => at !== null && onAt((at + d + set.length) % set.length);
  const ph = at !== null ? set[at] : null;
  const round = 'grid size-11 shrink-0 place-items-center rounded-full bg-white/90 text-[20px] text-cream hover:bg-white';
  return (
    <dialog ref={dlg} aria-label={ph?.[lang]} onClose={() => onAt(null)} onClick={(e) => { if (e.target === dlg.current) onAt(null); }}
      onKeyDown={(e) => { if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }}
      className="pointer-events-auto m-auto max-w-[94vw] bg-transparent p-0 text-white backdrop:bg-black/80 backdrop:backdrop-blur-md">
      {ph && (
        <figure>
          <img src={`/photo/${ph.id}.webp`} alt={ph[lang]} className="mx-auto max-h-[78dvh] max-w-[94vw] rounded-[20px] object-contain" />
          <figcaption className="mt-3 flex items-center justify-between gap-4">
            <button className={round} aria-label={t('events.prev')} onClick={() => go(-1)}>‹</button>
            <span className="text-center text-[14px]">{ph[lang]}</span>
            <span className="flex gap-2"><button className={round} aria-label={t('events.next')} onClick={() => go(1)}>›</button><button className={round} aria-label={t('nav.close')} onClick={() => onAt(null)}>×</button></span>
          </figcaption>
        </figure>
      )}
    </dialog>
  );
}
