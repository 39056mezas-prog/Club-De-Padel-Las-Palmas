import { useTranslation } from 'react-i18next';

/** The quiet line at the bottom of the full-screen pages: where you are, and that the club turns. */
export function StatusLine({ here, drag }: { here: string; drag?: boolean }) {
  const { t } = useTranslation();
  return (
    <div className="t-tag pointer-events-none fixed inset-x-0 bottom-0 z-10 hidden items-center justify-between px-10 pb-8 text-[9px] md:flex">
      <span className="flex items-center gap-2"><i className="size-1.5 rounded-full bg-ball shadow-[0_0_0_3px_rgba(247,97,20,.25)]" />{t('status.here')} <b className="font-semibold text-cream">{here}</b></span>
      {drag && <span>{t('status.drag')}</span>}
    </div>
  );
}
