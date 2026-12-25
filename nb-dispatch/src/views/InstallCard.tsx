import { useEffect, useRef, useState } from 'react';
import { BOOKMARK_VERSION, TRIAL_VERSION, bookmarkHref } from '../bookmarklet';
import { markTried } from './BookmarkCheck';
import { t } from '../i18n';

/** 不用拖的装法：复制代码，自己新建书签 */
function ByHand({ trial = false }: { trial?: boolean }) {
  const [state, setState] = useState<'' | 'ok' | 'bad'>('');
  const copy = async () => { try { await navigator.clipboard.writeText(bookmarkHref(trial)); setState('ok'); markTried(); } catch { setState('bad'); } };
  return (
    <div className="mt-4 rounded-lg bg-slate-50 p-4 text-sm text-slate-700">
      <p className="font-bold text-slate-900">{t('拖不上去，或者点了书签会跳到网页，就这样装：', 'If dragging fails, or the bookmark opens a web page, do this:')}</p>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        <li><button onClick={copy} className="rounded border border-slate-400 bg-white px-3 py-1 font-bold text-slate-900 hover:bg-slate-100">{state === 'ok' ? t('已复制 ✓', 'Copied ✓') : t('复制书签代码', 'Copy bookmark code')}</button>{state === 'bad' && <span className="ml-2 text-red-700">{t('没复制上，再点一次', 'Copy failed. Try again')}</span>}</li>
        <li>{t('在书签栏空白的地方点右键，选「添加网页」。', 'Right-click an empty spot on the bookmarks bar and choose "Add page".')}</li>
        <li>{t(`名称写「${trial ? 'NB 自动排线' : 'NB 排线助手'}」。把「网址」那格清空，按 Ctrl + V 粘贴，点「保存」。`, `Name it "${trial ? 'NB auto schedule' : 'NB helper'}". Clear the URL box, press Ctrl + V, then Save.`)}</li>
        <li>{t('回到这一页点一下它，一样要跳出「✓」。', 'Click it on this page. You should see "✓" here too.')}</li>
      </ol>
    </div>
  );
}

/** 把书签拖到书签栏。React 不让写 javascript: 链接，所以装好之后再挂上去 */
export default function InstallCard({ open = false }: { open?: boolean }) {
  const link = useRef<HTMLAnchorElement>(null), trialLink = useRef<HTMLAnchorElement>(null), trial = new URLSearchParams(window.location.search).has('auto');
  useEffect(() => { link.current?.setAttribute('href', bookmarkHref()); trialLink.current?.setAttribute('href', bookmarkHref(true)); }, []);
  const click = (e: React.MouseEvent) => { e.preventDefault(); window.alert(t('把这个按钮拖到书签栏，不是点它。', 'Drag this button to the bookmarks bar instead of clicking it.')); };
  return (
    <details open={open || trial} className="bg-white rounded-2xl border border-slate-200 p-5 text-left">
      <summary className="cursor-pointer font-bold text-slate-900">{t('第一次用这台电脑：装书签「NB 排线助手」', 'First time on this computer: add the "NB helper" bookmark')}<span className="mt-1 block pl-4 text-sm font-normal text-slate-600">{t('在 NB 里点书签，却跳到了这个网页？也看这里。', 'Clicked the bookmark in NB and landed on this site? Look here too.')}</span></summary>
      <ol className="mt-3 list-decimal pl-5 space-y-1.5 text-sm text-slate-700">
        <li>{t('用 Chrome 打开本页，按 Ctrl + Shift + B 显示书签栏（Mac 是 ⌘ + Shift + B）。旧书签先删掉。', 'Open this page in Chrome. Press Ctrl + Shift + B to show the bookmarks bar (⌘ + Shift + B on a Mac). Delete the old bookmark first.')}</li>
        <li>{t('按住下面的按钮，拖到书签栏再松手。别点地址栏的星星，那样存的是网页。', 'Hold the button below, drag it onto the bookmarks bar and let go. Do not use the star in the address bar. That saves the web page instead.')}</li>
        <li>{t('就在这一页点一下刚装的书签。跳出「✓ 书签装好了」才算对。', 'Click the new bookmark right here on this page. You should see "✓ The bookmark works".')}</li>
      </ol>
      <a ref={link} onClick={click} onDragStart={markTried}
        className="mt-4 inline-block cursor-grab rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-bold text-white hover:bg-teal-800">{t('NB 排线助手', 'NB helper')}</a>
      <p className="mt-3 text-xs text-slate-600">{t(`版本 ${BOOKMARK_VERSION}。它在 NB 页面里读单量和号段、帮忙勾单。排单和「确认派单」都是你自己点。`, `Version ${BOOKMARK_VERSION}. It reads volumes and ranges in NB and ticks orders for you. You press schedule and confirm yourself.`)}</p>
      <ByHand />
      {trial && (
        <div className="mt-5 border-t border-slate-200 pt-4">
          <p className="font-bold text-slate-900">{t('试用：能自动排线、能接上侧边栏 Claude 的书签', 'Trial: schedules lines, and works with Claude in the side panel')}</p>
          <div className="mt-1 space-y-2 text-sm text-slate-700">
            <p><b>{t('线是侧边栏的 Claude 排的：', 'Claude in the side panel scheduled the lines: ')}</b>{t('等它做完，在同一个 Chrome 里点书签 →「读号段」→「复制号段表」，贴回这个网站。切点、派了谁、打算给谁，都照它存的来。它正在动 NB 时，书签会等着。', 'when it is finished, click the bookmark in the same Chrome → "Read ranges" → "Copy ranges", and paste it on this site. The cuts, who was assigned and who is planned all come from what Claude saved. While Claude is using NB, the bookmark waits.')}</p>
            <p><b>{t('不用 Claude，让书签自己排：', 'Let the bookmark schedule, without Claude: ')}</b>{t('点「自动排线」。先画图给你看会怎么圈，这一步不动 NB；第一条圈好会停下，你点了「存」才存进去；不派司机。先拿一条单少的线试。', 'use "Auto schedule". First it draws the zones for you to see and changes nothing in NB. It stops after drawing the first line and saves only when you say so. It never assigns drivers. Start with one small line.')}</p>
            <p>{t('两样都还没在真的 NB 上跑过。装好后先刷新 NB 页面，再点它。', 'Neither has run on the real NB yet. After adding it, reload the NB page, then click it.')}</p>
          </div>
          <a ref={trialLink} onClick={click} onDragStart={markTried} className="mt-3 inline-block cursor-grab rounded-lg border border-teal-700 px-5 py-2.5 text-sm font-bold text-teal-800 hover:bg-teal-50">{t('NB 自动排线（试用）', 'NB auto schedule (trial)')}</a>
          <p className="mt-2 text-xs text-slate-600">{t(`版本 ${TRIAL_VERSION}`, `Version ${TRIAL_VERSION}`)}</p>
          <ByHand trial />
        </div>
      )}
    </details>
  );
}
