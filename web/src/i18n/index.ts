import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import es from './es.json';
import en from './en.json';

const saved = (() => { try { return localStorage.getItem('lp.lang'); } catch { return null; } })();
void i18n.use(initReactI18next).init({
  resources: { es: { translation: es }, en: { translation: en } },
  lng: saved === 'en' ? 'en' : 'es',
  fallbackLng: 'es',
  interpolation: { escapeValue: false },
});
i18n.on('languageChanged', (l) => { try { localStorage.setItem('lp.lang', l); } catch { /* private mode */ } document.documentElement.lang = l === 'en' ? 'en' : 'es-MX'; });
export default i18n;
export type Lang = 'es' | 'en';
