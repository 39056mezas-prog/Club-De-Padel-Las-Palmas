import { CLUB } from '../content/club';
/** WhatsApp to the club when the number is configured, otherwise Instagram DMs. */
export const contactLink = (text: string) =>
  CLUB.whatsapp ? `https://wa.me/${CLUB.whatsapp}?text=${encodeURIComponent(text)}` : CLUB.instagram;
