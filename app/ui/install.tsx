/* Putting the page on the Home Screen. Shown only in a browser on an iPhone or iPad: the installed copy has a storage of its own,
   so what is added in the browser would stay behind. The words in quotes are the ones the phone itself shows, in its language. */
import { Btn, Icon } from './kit.tsx';

const N: any = typeof navigator === 'undefined' ? {} : navigator;
export const inBrowser = () => document.documentElement.dataset.app === 'pwa' && !N.standalone && !matchMedia('(display-mode: standalone)').matches && (/iPhone|iPad|iPod/.test(N.userAgent) || (N.platform === 'MacIntel' && N.maxTouchPoints > 1));
const WORDS: Record<string, [share: string, home: string, add: string]> = { ar: ['مشاركة', 'إضافة إلى الشاشة الرئيسية', 'إضافة'], fr: ['Partager', 'Sur l’écran d’accueil', 'Ajouter'], en: ['Share', 'Add to Home Screen', 'Add'] };
/** From Safari 26 on, the share button is behind the three dots beside the address. */
const behindDots = () => +(/Version\/(\d+)/.exec(N.userAgent)?.[1] || 0) >= 26;
const Said = ({ children }: { children: string }) => <bdi class="said">«{children}»</bdi>;

export function InstallSteps() {
  const [share, home, add] = WORDS[String(N.language || '').slice(0, 2)] || WORDS.en, dots = behindDots();
  return <ol class="howto">
    <li><span class="ico"><Icon n={dots ? 'more' : 'share'} s={24} w={dots ? 3 : undefined} /></span><p>{dots ? <>اضغط النقاط الثلاث بجانب العنوان، ثم <Said>{share}</Said></> : <>اضغط زر المشاركة <Said>{share}</Said></>}</p></li>
    <li><span class="ico"><Icon n="addbox" s={24} /></span><p>ارفع القائمة واختر <Said>{home}</Said>، ثم <Said>{add}</Said></p></li>
    <li><span class="ico app"><img src="icons/icon-180.png" width="46" height="46" alt="" /></span><p>افتح ميزان من أيقونته وابدأ من هناك</p></li>
  </ol>;
}
/** The first thing on the first page while Mizan is still inside the browser. */
export const InstallCard = ({ onSkip }: { onSkip: () => void }) => <div class="lead1"><h2>ثبّت ميزان أولاً</h2><p>ما تضيفه داخل المتصفح لا ينتقل إلى النسخة المثبتة.</p><InstallSteps /><div class="btns"><Btn kind="quiet" onClick={onSkip}>أكمل داخل المتصفح</Btn></div></div>;
