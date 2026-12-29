/* Events, shaped like the Supabase `events` table. In mock mode the sample week is generated
   around today so the page is never empty; the page shows "Datos de muestra" while it is. */
export type EventType = 'liga' | 'americano' | 'torneo' | 'clinica' | 'social';
export interface ClubEvent {
  id: string; type: EventType; title: string; subtitle: string;
  starts_at: string; ends_at: string | null; spots: number | null; spots_left: number | null;
  price: string | null; level: 'todos' | 'principiante' | 'intermedio' | 'avanzado';
  /** `hero` is an optional wide photo for the carousel. */
  poster: string; hero?: string; status: 'en_curso' | 'abierto' | 'lleno' | 'proximo'; featured: boolean;
  action: 'encuentros' | 'inscribirme' | 'detalles';
}

/** Next time that weekday comes round (0 = Monday); 7 or more = the week after. */
const at = (weekday: number, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(); d.setHours(h, m, 0, 0);
  d.setDate(d.getDate() + ((weekday % 7) - ((d.getDay() + 6) % 7) + 7) % 7);
  if (d.getTime() < Date.now()) d.setDate(d.getDate() + 7);
  d.setDate(d.getDate() + 7 * Math.floor(weekday / 7));
  return d.toISOString();
};

const until = (startISO: string, hhmm: string) => { const [h, m] = hhmm.split(':').map(Number); const d = new Date(startISO); d.setHours(h, m, 0, 0); return d.toISOString(); };

export function sampleEvents(): ClubEvent[] {
  return [
    { id: 'e1', type: 'liga', title: 'Palmas Padel League 2026', subtitle: 'Jornada 5 · Grupo A · Canchas 1–4', starts_at: at(5, '16:00'), ends_at: until(at(5, '16:00'), '21:00'), spots: null, spots_left: null, price: null, level: 'todos', poster: '/photo/court-night.webp', hero: '/photo/women-night.webp', status: 'en_curso', featured: true, action: 'encuentros' },
    { id: 'e2', type: 'americano', title: 'Americano de viernes', subtitle: 'Parejas rotativas · 2 horas', starts_at: at(4, '19:00'), ends_at: until(at(4, '19:00'), '21:00'), spots: 16, spots_left: 6, price: '$350', level: 'intermedio', poster: '/photo/highfive.webp', status: 'abierto', featured: true, action: 'inscribirme' },
    { id: 'e3', type: 'clinica', title: 'Clínica de bandeja y víbora', subtitle: 'Con el coach del club', starts_at: at(2, '18:00'), ends_at: until(at(2, '18:00'), '19:30'), spots: 8, spots_left: 3, price: '$300', level: 'principiante', poster: '/photo/kid.webp', status: 'abierto', featured: true, action: 'inscribirme' },
    { id: 'e4', type: 'social', title: 'Noche en La Bolea', subtitle: 'Música, micheladas y la terraza encendida', starts_at: at(3, '20:00'), ends_at: null, spots: null, spots_left: null, price: null, level: 'todos', poster: '/photo/toast.webp', status: 'abierto', featured: true, action: 'detalles' },
    { id: 'e5', type: 'torneo', title: 'Torneo relámpago mixto', subtitle: 'Eliminación directa · premios en La Bolea', starts_at: at(13, '10:00'), ends_at: until(at(13, '10:00'), '15:00'), spots: 24, spots_left: 10, price: '$450', level: 'avanzado', poster: '/photo/night-serve.webp', status: 'abierto', featured: false, action: 'inscribirme' },
    { id: 'e6', type: 'americano', title: 'Americano principiantes', subtitle: 'Para empezar a competir', starts_at: at(8, '18:30'), ends_at: until(at(8, '18:30'), '20:30'), spots: 12, spots_left: 12, price: '$300', level: 'principiante', poster: '/photo/women-night.webp', status: 'proximo', featured: false, action: 'inscribirme' },
  ];
}
