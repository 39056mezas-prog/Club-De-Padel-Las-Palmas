import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import type { Product, ProductCategory } from '../content/products';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { useStore } from '../app/store';
import { Badge, LiveDot } from '../ui/Badge';
import { ButtonLink } from '../ui/Button';
import { PromoTile, useGapFill } from '../ui/PromoTile';
import { useColumns } from '../ui/useColumns';
import { Caption, Page } from '../ui/Page';

type Lang = 'es' | 'en';
const CATS: (ProductCategory | 'todo')[] = ['todo', 'playeras', 'sudaderas', 'gorras', 'accesorios'];

/** Shop: a catalog, not a store. Browse here, buy in person by the entrance. No cart, no checkout. */
export default function Shop() {
  useMeta('shop');
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === 'en' ? 'en' : 'es') as Lang;
  const setStop = useStore((s) => s.setStop);
  const [items, setItems] = useState<Product[]>([]);
  const [cat, setCat] = useState<ProductCategory | 'todo'>('todo');
  const [open, setOpen] = useState<Product | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => setStop('map'), [setStop]);
  useEffect(() => { void api.products().then(setItems); }, []);
  useEffect(() => { if (open) dlg.current?.showModal(); else dlg.current?.close(); }, [open]);

  const shown = items.filter((p) => cat === 'todo' || p.category === cat);
  const cols = useColumns({ base: 2, md: 3, lg: 3 });
  const gap = useGapFill(shown.length, cols);
  const price = (p: Product) => (p.price ? `$${p.price.toLocaleString('es-MX')}` : t('shop.priceInStore'));

  return (
    <>
      <Page photo="/poster/ch2b-shop.webp" title={t('shop.title')} sub={t('shop.sub')} caption={<Caption name={t('shop.chipWhere')} href={CLUB.mapsUrl} link={t('shop.directions')} />}>
          <p className="mt-2 max-w-[56ch] text-[15px] text-[var(--cream-64)]">{t('shop.chipBuy')}. {t('shop.chipHours', { hours: t('shop.hoursTbd') })}.</p>
          <div id="catalogo" className="mt-12 flex scroll-mt-28 flex-wrap items-center justify-between gap-4 lg:mt-16">
            <h2 className="t-h2">{t('shop.catalogTitle')}</h2>
            <div className="no-scrollbar -m-1 flex gap-2 overflow-x-auto p-1 max-md:w-full" role="group">
              {CATS.map((c) => (
                <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}
                  className="desk-opt h-11 shrink-0 px-5 text-[15px]">{t(`shop.cats.${c}`)}</button>
              ))}
            </div>
          </div>

          <ul className="mt-6 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-6 md:gap-y-12">
            {shown.map((p) => (
              <li key={p.id}>
                <button onClick={() => setOpen(p)} className="group block w-full text-left">
                  <div className="relative aspect-square overflow-hidden rounded-[20px]">
                    <img src={p.photo} alt={p.name} loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.05]" />
                    {p.in_store && <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-white/90 px-2.5 py-1 text-[12px]"><LiveDot />{t('shop.inStore')}</span>}
                  </div>
                  <h3 className="mt-4 text-[16px] font-medium leading-snug">{p.name}</h3>
                  <p className="mt-0.5 text-[13px] text-[var(--cream-64)]">{p.kind[lang]} · {p.colors.map((c) => c[lang]).join(', ')}{p.sizes.length ? ` · ${p.sizes.join(' ')}` : ''}</p>
                  <p className="mt-1 text-[14px]">{price(p)}</p>
                </button>
              </li>
            ))}
            {gap.span > 0 && shown.length > 0 && <PromoTile span={gap.span} square={gap.square} />}
          </ul>

          <div className="mt-14 flex flex-col gap-4 border-t border-[var(--cream-16)] pt-7 md:flex-row md:items-center md:justify-between">
            <p className="text-[15px] text-[var(--cream-64)]">{t('shop.note')}</p>
            <a href={contactLink('Hola, tengo una pregunta del Shop')} target="_blank" rel="noreferrer" className="btn-line shrink-0">{t('shop.ask')}</a>
          </div>
      </Page>

      <dialog ref={dlg} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === dlg.current) setOpen(null); }}
        className="m-auto w-[min(92vw,880px)] desk rounded-[30px] bg-ink p-0 text-cream backdrop:bg-black/40 backdrop:backdrop-blur-sm">
        {open && (
          <div className="grid md:grid-cols-2">
            <img src={open.photo} alt={open.name} className="aspect-[4/3] w-full object-cover md:aspect-auto md:h-full" />
            <div className="flex flex-col p-6 md:p-8">
              <div className="flex items-start justify-between gap-3">
                {open.in_store && <Badge t="free">{t('shop.inStore')}</Badge>}
                <button onClick={() => setOpen(null)} aria-label={t('shop.close')} className="ml-auto grid size-11 place-items-center rounded-full bg-white">✕</button>
              </div>
              <h2 className="t-h2 mt-4">{open.name}</h2>
              <p className="t-data mt-2 text-[18px]">{price(open)}</p>
              <dl className="mt-5 grid gap-3 text-[15px]">
                <div><dt className="t-label">{t('shop.colors')}</dt><dd>{open.colors.map((c) => c[lang]).join(', ')}</dd></div>
                {open.sizes.length > 0 && <div><dt className="t-label">{t('shop.sizes')}</dt><dd className="mt-1 flex gap-1.5">{open.sizes.map((s) => <span key={s} className="t-data grid h-9 min-w-9 place-items-center rounded-[10px] border border-[var(--cream-16)] px-2">{s}</span>)}</dd></div>}
              </dl>
              <p className="mt-6 text-[14px] text-[var(--cream-64)]">{t('shop.noBuy')}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                <a href={contactLink(t('shop.askMsg', { name: open.name }))} target="_blank" rel="noreferrer" className="desk-cta">{t('shop.ask')}</a>
                <ButtonLink to="/club" variant="tertiary" size="lg" onClick={() => setOpen(null)}>{t('bolea.back')}</ButtonLink>
              </div>
            </div>
          </div>
        )}
      </dialog>
    </>
  );
}
