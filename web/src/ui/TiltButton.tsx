import { useTranslation } from 'react-i18next';
import { askForTilt, useMustAsk } from '../app/tilt';

/** iPhone only: Safari gives the motion sensor after a tap. Gone once it is answered. */
export function TiltButton({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  if (!useMustAsk()) return null;
  return (
    <button onClick={() => void askForTilt()} className={`anim-fade inline-flex h-11 items-center gap-2.5 whitespace-nowrap px-4 text-[15px] text-cream/90 ${className}`}>
      <svg aria-hidden width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="6.5" y="3" width="7" height="14" rx="1.8" transform="rotate(14 10 10)" /><path d="M2.5 7.5v5M17.5 7.5v5" /></svg>
      {t('home.tilt')}
    </button>
  );
}
