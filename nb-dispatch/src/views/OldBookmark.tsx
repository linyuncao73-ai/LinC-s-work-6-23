import { BOOKMARK_VERSION } from '../bookmarklet';
import { t } from '../i18n';

/** 贴进来的表是旧书签复制的。NB 改版以后旧书签跟不上，要换 */
export default function OldBookmark({ className = '' }: { className?: string }) {
  return (
    <p role="alert" className={`${className} border-amber-300 bg-amber-50 text-amber-950`}>
      {t(`这台电脑的书签是旧的。NB 12/29 改版了，旧书签圈不了区，会指错按钮。去「书签和链接」：先删掉书签栏上的旧书签，再把新的「NB 排线助手」拖上去，然后刷新 NB 页面。新的面板上写着 ${BOOKMARK_VERSION}。`,
        `The bookmark on this computer is old. NB changed on 12/29, and the old bookmark cannot draw zones and points at the wrong button. Go to "Bookmark, links": delete the old bookmark from the bar, drag the new "NB helper" up, then reload the NB page. The new panel says ${BOOKMARK_VERSION}.`)}
    </p>
  );
}
