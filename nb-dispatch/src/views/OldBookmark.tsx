import { BOOKMARK_VERSION } from '../bookmarklet';
import { t } from '../i18n';

/** 贴进来的表是另一版书签复制的。旧书签派完司机后读不了，要换 */
export default function OldBookmark({ className = '' }: { className?: string }) {
  return (
    <p role="alert" className={`${className} border-amber-300 bg-amber-50 text-amber-950`}>
      {t(`这台电脑的书签是旧的，派完司机后核对不了。去「书签和链接」：先删掉书签栏上的旧书签，再把新的「NB 排线助手」拖上去，然后刷新 NB 页面。新的面板上写着 ${BOOKMARK_VERSION}。`,
        `The bookmark on this computer is old and cannot check NB after drivers are assigned. Go to "Bookmark, links": delete the old bookmark from the bar, drag the new "NB helper" up, then reload the NB page. The new panel says ${BOOKMARK_VERSION}.`)}
    </p>
  );
}
