export const CLUB = {
  id: 'las-palmas',
  name: 'Las Palmas Club de Pádel',
  address: 'Gral. Agustín Sanginés 206, Carlos Pacheco, Ensenada, B.C.',
  mapsUrl: 'https://maps.google.com/?q=Club+de+Padel+Las+Palmas+Ensenada',
  mapEmbedUrl: 'https://www.google.com/maps?q=Club+de+Padel+Las+Palmas+Ensenada&ll=31.8492439,-116.6119897&z=16&output=embed',
  wazeUrl: 'https://waze.com/ul?q=Club%20de%20Padel%20Las%20Palmas%20Ensenada',
  instagram: 'https://www.instagram.com/padelpalmas',
  instagramBolea: 'https://www.instagram.com/labolearestaurante',
  /** PLACEHOLDER from the owner (December 29, 2026), to be replaced later: 646 273 0294. This is the only place
      the site keeps it. Country code first, digits only. Empty = Instagram instead. */
  whatsapp: '526462730294',
  /** Slot grid. TODO(club): confirm slot length and hours. */
  slotMinutes: 90,
  slotStarts: ['07:00', '08:30', '10:00', '11:30', '13:00', '14:30', '16:00', '17:30', '19:00', '20:30'],
  daysAhead: 7,
  timezone: 'America/Tijuana',
} as const;

export const MEMBERSHIP = {
  name: { es: 'Membresía Pádel Sin Límite', en: 'Unlimited Padel Membership' },
  price: '$1,400',
  period: { es: 'al mes', en: 'per month' },
  perks: [
    { es: 'Juego ilimitado', en: 'Unlimited play' },
    { es: 'Clase personalizada incluida', en: 'Personal lesson included' },
  ],
  hours: [
    { es: 'Lunes a viernes', en: 'Monday to Friday', t: '6:00 – 18:00' },
    { es: 'Sábado y domingo', en: 'Saturday and Sunday', t: '8:00 – 20:00' },
  ],
  note: { es: 'Sujeto a disponibilidad de canchas.', en: 'Subject to court availability.' },
} as const;
