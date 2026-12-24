import { useEffect, useRef } from 'react';
import { BOOKMARK_VERSION, TRIAL_VERSION, bookmarkHref } from '../bookmarklet';
import { t } from '../i18n';

/** 把书签拖到书签栏。React 不让写 javascript: 链接，所以装好之后再挂上去 */
export default function InstallCard({ open = false }: { open?: boolean }) {
  const link = useRef<HTMLAnchorElement>(null), trialLink = useRef<HTMLAnchorElement>(null), trial = new URLSearchParams(window.location.search).has('auto');
  useEffect(() => { link.current?.setAttribute('href', bookmarkHref()); trialLink.current?.setAttribute('href', bookmarkHref(true)); }, []);
  const drag = (e: React.MouseEvent) => { e.preventDefault(); window.alert(t('把这个按钮拖到书签栏，不是点它。装好后去 NB 页面点。', 'Drag this button to the bookmarks bar instead of clicking it. Then click it on the NB page.')); };
  return (
    <details open={open || trial} className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('第一次用这台电脑：装书签「NB 排线助手」', 'First time on this computer: add the "NB helper" bookmark')}</summary>
      <ol className="mt-3 list-decimal pl-5 space-y-1.5 text-sm text-slate-700">
        <li>{t('用 Chrome 打开本页，按 Ctrl + Shift + B 显示书签栏（Mac 是 ⌘ + Shift + B）。', 'Open this page in Chrome. Press Ctrl + Shift + B to show the bookmarks bar (⌘ + Shift + B on a Mac).')}</li>
        <li>{t('把下面的按钮拖到书签栏。', 'Drag the button below onto the bookmarks bar.')}</li>
        <li>{t('以前拖过的旧书签先删掉。', 'Delete the old bookmark first if there is one.')}</li>
      </ol>
      <a ref={link} onClick={drag}
        className="mt-4 inline-block cursor-grab rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800">{t('NB 排线助手', 'NB helper')}</a>
      <p className="mt-3 text-xs text-slate-600">{t(`版本 ${BOOKMARK_VERSION}。它在 NB 页面里读单量和号段、帮忙勾单。排单和「确认派单」都是你自己点。`, `Version ${BOOKMARK_VERSION}. It reads volumes and ranges in NB and ticks orders for you. You press schedule and confirm yourself.`)}</p>
      {trial && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <p className="font-bold text-slate-900">{t('试用：能自动排线的书签', 'Trial: the bookmark that schedules lines')}</p>
          <p className="mt-1 text-sm text-slate-700">{t('多一块「自动排线」：排单、圈区、改名、应用，不派司机。还没在真的 NB 上跑过，先排一条单少的线，对着地图看。拖上去以后，先刷新 NB 页面再点它。', 'It adds "Auto schedule": it schedules, draws and names zones, and applies. It never assigns drivers. It has not run on the real NB yet, so try one small line and check the map. After dragging it, reload the NB page before clicking it.')}</p>
          <a ref={trialLink} onClick={drag} className="mt-3 inline-block cursor-grab rounded-lg border border-teal-700 px-5 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50">{t('NB 自动排线（试用）', 'NB auto schedule (trial)')}</a>
          <p className="mt-2 text-xs text-slate-600">{t(`版本 ${TRIAL_VERSION}`, `Version ${TRIAL_VERSION}`)}</p>
        </div>
      )}
    </details>
  );
}
