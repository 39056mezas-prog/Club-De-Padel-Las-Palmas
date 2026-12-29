import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useBackdrop } from '../app/backdrop';
import { PHOTO_POS } from '../three/shots';
import { CLUB } from '../content/club';
import { Footer } from './Footer';
import { BottomBar } from './BottomBar';

/** Every page but the home: the layout the owner approved on /reservar. One crisp photo (a strip on a computer,
    a band on a phone) and one calm white sheet with the content; the same photo shows softly through the sheet. */
export function Page({ photo, title, sub, caption, children }: { photo: string; title: ReactNode; sub?: ReactNode; caption?: ReactNode; children: ReactNode }) {
  useBackdrop(photo, { dim: 0 });
  const img = <><img src={photo} alt="" style={{ objectPosition: PHOTO_POS[photo] }} className="anim-fade size-full object-cover" /><span className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/15" /></>;
  const onPhoto = 'text-white [text-shadow:0_1px_14px_rgb(0_0_0/.55)]';
  return (
    <div className="desk relative isolate">
      <div aria-hidden className="desk-sheet fixed inset-y-0 right-0 left-0 -z-10 lg:left-[23vw]" />
      <div className="fixed inset-y-0 left-0 w-[23vw] overflow-hidden max-lg:hidden">{img}<div className={`absolute inset-x-[2vw] bottom-7 ${onPhoto}`}>{caption}</div></div>
      <div className="relative h-[230px] overflow-hidden lg:hidden">{img}<div className={`absolute inset-x-5 bottom-5 ${onPhoto}`}>{caption}</div></div>
      <div className="lg:ml-[23vw]">
        <div className="mx-auto w-full max-w-[1240px] px-5 pt-9 lg:min-h-dvh lg:px-[clamp(30px,4.4vw,84px)] lg:pt-[128px]">
          <h1 className="t-h1 anim-rise text-balance">{title}</h1>
          {sub && <p className="anim-rise mt-4 max-w-[56ch] text-[17px] leading-[1.55] text-[var(--cream-64)]">{sub}</p>}
          {children}
          <Footer />
        </div>
      </div>
      <BottomBar />
    </div>
  );
}

const line = 'inline-flex h-11 items-center underline decoration-white/50 underline-offset-[6px] hover:decoration-white';
/** What sits on the photo: a name and one useful link. */
export function Caption({ name, href, link }: { name: ReactNode; href: string; link: string }) {
  return <><span className="block font-title text-[26px] leading-tight xl:text-[32px]">{name}</span><a href={href} target="_blank" rel="noreferrer" className={`${line} text-[15px] font-medium`}>{link}</a></>;
}
export function Where() {
  const { t } = useTranslation();
  return <Caption name="Gral. Agustín Sanginés 206" href={CLUB.mapsUrl} link={t('events.howTo')} />;
}
