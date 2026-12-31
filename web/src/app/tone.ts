import { useLayoutEffect } from 'react';

/** The site is dark green; only the club's own front desk page (/recepcion) is white. styles.css reads data-tone, index.html sets it before the
    first paint, and this keeps it right while the visitor moves between pages. */
export function useTone(light: boolean) {
  useLayoutEffect(() => {
    if (light) document.documentElement.dataset.tone = 'light'; else delete document.documentElement.dataset.tone;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', light ? '#f5f2ea' : '#071410');
  }, [light]);
}
