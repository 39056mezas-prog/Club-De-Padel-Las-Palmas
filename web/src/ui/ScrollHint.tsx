import { useTranslation } from 'react-i18next';
import { prefersReducedMotion } from './motion';

/** "Baja y conoce el club": says that the page goes on, and scrolls to its first section. */
export function ScrollHint({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <a href="#canchas" onClick={(e) => { e.preventDefault(); document.getElementById('canchas')?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth' }); }}
      className={`flex h-12 w-fit items-center gap-3 px-4 text-[13px] text-cream/90 transition-opacity hover:text-cream ${className}`}>
      {t('home.scroll')}<svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2.5v11M3.5 9 8 13.5 12.5 9" /></svg>
    </a>
  );
}
