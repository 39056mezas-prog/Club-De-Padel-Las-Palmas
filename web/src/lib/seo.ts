import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useTranslation } from 'react-i18next';

export const SITE_URL = 'https://padelpalmas.vercel.app'; // ./set-domain.sh rewrites this

function setMeta(sel: string, attr: 'content' | 'href', value: string) {
  const el = document.head.querySelector(sel);
  if (el) el.setAttribute(attr, value);
}

/** Per-route title, description, canonical and Open Graph (plan Phase 2 · SEO layer). */
export function useMeta(key: 'home' | 'club' | 'book' | 'done' | 'events' | 'league' | 'shop' | 'bolea' | 'gallery' | 'payExample') {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  useEffect(() => {
    const title = t(`meta.${key}.title`);
    const desc = t(`meta.${key}.desc`);
    document.title = title;
    setMeta('meta[name="description"]', 'content', desc);
    setMeta('meta[property="og:title"]', 'content', title);
    setMeta('meta[property="og:description"]', 'content', desc);
    setMeta('meta[property="og:url"]', 'content', `${SITE_URL}${pathname}`);
    setMeta('link[rel="canonical"]', 'href', `${SITE_URL}${pathname}`);
  }, [key, t, i18n.language, pathname]);
}
