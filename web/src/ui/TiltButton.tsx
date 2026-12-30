import { useTranslation } from 'react-i18next';
import { askForTilt, useMustAsk } from '../app/tilt';

/** iPhone only: Safari gives the motion sensor after a tap. Gone once it is answered. */
export function TiltButton({ className = '' }: { className?: string }) {
  const { t } = useTranslation();
  if (!useMustAsk()) return null;
  return (
    <button onClick={() => void askForTilt()} className={`anim-fade h-11 whitespace-nowrap px-4 text-[15px] text-cream/90 underline decoration-cream/40 underline-offset-[6px] ${className}`}>
      {t('home.tilt')}
    </button>
  );
}
