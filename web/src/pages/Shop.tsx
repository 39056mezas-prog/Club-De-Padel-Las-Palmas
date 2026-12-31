import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMeta } from '../lib/seo';
import * as api from '../lib/api';
import type { Product, ProductCategory } from '../content/products';
import { CLUB } from '../content/club';
import { contactLink } from '../lib/contact';
import { useBackdrop } from '../app/backdrop';
import { useStore } from '../app/store';
import { Badge, LiveDot } from '../ui/Badge';
import { ButtonLink } from '../ui/Button';
import { PromoTile, useGapFill } from '../ui/PromoTile';
import { useColumns } from '../ui/useColumns';
import { ClubLinks } from '../ui/ClubLinks';
import { Footer } from '../ui/Footer';
import { BottomBar } from '../ui/BottomBar';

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
  useBackdrop('/video/loop-shop.webp', { dim: 0.55, video: '/video/loop-shop.mp4' });
  useEffect(() => setStop('map'), [setStop]);
  useEffect(() => { void api.products().then(setItems); }, []);
  useEffect(() => { if (open) dlg.current?.showModal(); else dlg.current?.close(); }, [open]);

  const shown = items.filter((p) => cat === 'todo' || p.category === cat);
  const cols = useColumns();
  const gap = useGapFill(shown.length, cols);
  const price = (p: Product) => (p.price ? `$${p.price.toLocaleString('es-MX')}` : t('shop.priceInStore'));
  const chipCls = 'glass inline-flex items-center gap-2 rounded-[12px] px-3 py-1.5 text-[12px]';

  return (
    <>
      <section className="relative flex min-h-[64vh] flex-col justify-end px-[var(--gutter)] pb-10 pt-28">
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink via-ink/30 to-transparent" />
        <div className="relative mx-auto w-full max-w-[1080px]">
          <p className="t-label anim-rise">{t('shop.kicker')}</p>
          <h1 className="t-display anim-rise mt-3">{t('shop.title')}</h1>
          <p className="anim-rise mt-3 text-[15px] text-[var(--cream-64)]">{t('shop.sub')}</p>
          <div className="anim-rise mt-8 flex flex-wrap gap-3">
            <a href={CLUB.mapsUrl} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-full bg-ball px-5 text-[13px] font-medium lg:h-10 text-ink hover:brightness-110">{t('shop.directions')} →</a>
            <a href="#catalogo" className="inline-flex h-11 items-center rounded-full border border-[var(--cream-40)] px-5 text-[13px] lg:h-10 hover:border-cream">{t('shop.catalog')}</a>
          </div>
        </div>
      </section>

      <div className="relative bg-ink px-[var(--gutter)]">
        <div className="mx-auto max-w-[1080px]">
          <div className="flex flex-wrap gap-2 pt-2">
            <span className={chipCls}><LiveDot />{t('shop.chipBuy')}</span>
            <span className={chipCls}>{t('shop.chipHours', { hours: t('shop.hoursTbd') })}</span>
            <span className={chipCls}>{t('shop.chipWhere')}</span>
          </div>

          <div id="catalogo" className="mt-20 md:mt-28 flex scroll-mt-28 flex-wrap items-end justify-between gap-4">
            <h2 className="t-h2">{t('shop.catalogTitle')}</h2>
            <div className="no-scrollbar flex gap-2 overflow-x-auto max-md:w-full" role="group">
              {CATS.map((c) => (
                <button key={c} aria-pressed={cat === c} onClick={() => setCat(c)}
                  className={`h-9 shrink-0 rounded-full px-4 text-[13px] lg:h-8 ${cat === c ? 'bg-cream text-ink' : 'border border-[var(--cream-16)] hover:border-cream'}`}>{t(`shop.cats.${c}`)}</button>
              ))}
            </div>
          </div>

          <ul className="mt-8 grid grid-cols-2 gap-x-4 gap-y-9 md:grid-cols-3 md:gap-x-8 md:gap-y-14 lg:grid-cols-4">
            {shown.map((p) => (
              <li key={p.id}>
                <button onClick={() => setOpen(p)} className="group block w-full text-left">
                  <div className="relative aspect-square overflow-hidden rounded-[18px] border border-[var(--cream-16)] bg-panel">
                    <img src={p.photo} alt={p.name} loading="lazy" className="size-full object-cover transition-transform duration-[600ms] group-hover:scale-[1.05]" />
                    {p.in_store && <span className="absolute left-3 top-3 inline-flex items-center gap-1.5 rounded-full bg-ink/80 px-2.5 py-1 text-[12px]"><LiveDot />{t('shop.inStore')}</span>}
                  </div>
                  <div className="mt-3 flex items-start justify-between gap-3">
                    <h3 className="text-[14px] font-semibold leading-snug">{p.name}</h3>
                    <span className="t-data shrink-0 text-[13px] font-semibold">{price(p)}</span>
                  </div>
                  <p className="mt-1 text-[12px] text-[var(--cream-64)]">{p.kind[lang]} · {p.colors.map((c) => c[lang]).join(', ')}{p.sizes.length ? ` · ${p.sizes.join(' ')}` : ''}</p>
                </button>
              </li>
            ))}
            {gap.span > 0 && shown.length > 0 && <PromoTile span={gap.span} square={gap.square} />}
          </ul>

          <div className="glass mt-20 flex flex-col gap-4 rounded-[18px] p-5 md:flex-row md:items-center md:justify-between">
            <p className="text-[14px] text-[var(--cream-64)]">{t('shop.note')}</p>
            <a href={contactLink('Hola, tengo una pregunta del Shop')} target="_blank" rel="noreferrer" className="inline-flex h-10 shrink-0 items-center justify-center rounded-full border border-[var(--cream-40)] px-5 text-[13px] hover:border-cream">{t('shop.ask')}</a>
          </div>
        </div>
      </div>

      <dialog ref={dlg} onClose={() => setOpen(null)} onClick={(e) => { if (e.target === dlg.current) setOpen(null); }}
        className="m-auto w-[min(92vw,880px)] rounded-[24px] border border-[var(--cream-16)] bg-panel p-0 text-cream backdrop:bg-ink/80 backdrop:backdrop-blur-sm">
        {open && (
          <div className="grid md:grid-cols-2">
            <img src={open.photo} alt={open.name} className="aspect-square w-full object-cover" />
            <div className="flex flex-col p-6 md:p-8">
              <div className="flex items-start justify-between gap-3">
                {open.in_store && <Badge t="free">{t('shop.inStore')}</Badge>}
                <button onClick={() => setOpen(null)} aria-label={t('shop.close')} className="ml-auto grid size-9 place-items-center rounded-full border border-[var(--cream-16)]">✕</button>
              </div>
              <h2 className="t-h2 mt-4">{open.name}</h2>
              <p className="t-data mt-2 text-[24px] font-semibold">{price(open)}</p>
              <dl className="mt-5 grid gap-3 text-[15px]">
                <div><dt className="t-label">{t('shop.colors')}</dt><dd>{open.colors.map((c) => c[lang]).join(', ')}</dd></div>
                {open.sizes.length > 0 && <div><dt className="t-label">{t('shop.sizes')}</dt><dd className="mt-1 flex gap-1.5">{open.sizes.map((s) => <span key={s} className="t-data grid h-9 min-w-9 place-items-center rounded-[10px] border border-[var(--cream-16)] px-2">{s}</span>)}</dd></div>}
              </dl>
              <p className="mt-6 text-[14px] text-[var(--cream-64)]">{t('shop.noBuy')}</p>
              <div className="mt-auto flex flex-wrap gap-2 pt-6">
                <a href={contactLink(t('shop.askMsg', { name: open.name }))} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center rounded-full bg-cream px-5 font-medium text-ink">{t('shop.ask')}</a>
                <ButtonLink to="/club" variant="tertiary" onClick={() => setOpen(null)}>{t('bolea.back')}</ButtonLink>
              </div>
            </div>
          </div>
        )}
      </dialog>
      <ClubLinks here="shop" />
      <Footer />
      <BottomBar />
    </>
  );
}
