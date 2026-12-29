import { useEffect, useState } from 'react';
import * as api from './api';
import { ON_PLAYTOMIC } from './bookOn';

/** Today's opening hours, "6:00 – 23:00". Empty when closed, and while the club has not confirmed them. */
export function useTodayHours() {
  const [h, setH] = useState('');
  useEffect(() => {
    if (ON_PLAYTOMIC) return;
    void api.hours().then((rows) => {
      const r = rows.find((x) => x.weekday === new Date().getDay());
      const f = (s: string) => s.slice(0, 5).replace(/^0/, '');
      setH(r ? `${f(r.opens)} – ${f(r.closes)}` : '');
    }).catch(() => {});
  }, []);
  return h;
}
