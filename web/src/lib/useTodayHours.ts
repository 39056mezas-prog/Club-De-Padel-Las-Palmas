import { useEffect, useState } from 'react';
import * as api from './api';
import { clubDay, weekday } from './clubTime';

/** Today's opening hours, "6:00 – 23:00". Empty when closed. */
export function useTodayHours() {
  const [h, setH] = useState('');
  useEffect(() => {
    void api.hours().then((rows) => {
      const r = rows.find((x) => x.weekday === weekday(clubDay()));
      const f = (s: string) => s.slice(0, 5).replace(/^0/, '');
      setH(r ? `${f(r.opens)} – ${f(r.closes)}` : '');
    }).catch(() => {});
  }, []);
  return h;
}
