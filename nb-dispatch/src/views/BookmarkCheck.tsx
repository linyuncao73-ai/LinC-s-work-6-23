import { useEffect, useState } from 'react';
import { BOOKMARK_VERSION, TRIAL_VERSION, whichBookmark } from '../bookmarklet';
import { t } from '../i18n';

declare global { interface Window { __nbHelper?: { version: string } } }
const KEY = 'nb_bookmark_tried', NB = 'https://manage.neighbourexpress.com/#/m-basic/planning/index';
/** 拖过、复制过书签，记下时间 */
export const markTried = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* 记不下来就不提醒 */ } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* 同上 */ } };
/** 一天内装过书签、还没用成过，网站又被打开一遍：可能是书签存成了网页。点网页书签和直接打开网站，浏览器给的信号一样，所以只能问 */
const jumpedHere = () => {
  try { const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined; return Date.now() - Number(localStorage.getItem(KEY) || 0) < 24 * 3600000 && nav?.type === 'navigate' && !document.referrer; } catch { return false; }
};

/** 装完书签，在网站上点一下就知道装对没有：书签的面板一出现就收掉，换成一句话 */
export default function BookmarkCheck({ onInstall }: { onInstall: (trial: boolean) => void }) {
  const [version, setVersion] = useState(''), [jumped, setJumped] = useState(jumpedHere);
  useEffect(() => {
    const look = () => { const h = window.__nbHelper; if (!h) return; document.querySelector('#nb-helper')?.remove(); delete window.__nbHelper; forget(); setJumped(false); setVersion(h.version); };
    // 贴得进书签复制的表，说明书签是好的，不用再问
    const used = (e: ClipboardEvent) => { if (/^NB(?:单量|号段)\t/.test(e.clipboardData?.getData('text') ?? '')) { forget(); setJumped(false); } };
    const o = new MutationObserver(look); o.observe(document.body, { childList: true }); document.addEventListener('paste', used); return () => { o.disconnect(); document.removeEventListener('paste', used); };
  }, []);
  if (!version && !jumped) return null;
  const { trial, old } = whichBookmark(version), good = !!version && !old, close = () => { forget(); setJumped(false); setVersion(''); };
  const box = `fixed top-20 left-1/2 z-[1095] w-[min(92vw,32rem)] -translate-x-1/2 rounded-2xl border p-5 text-sm shadow-xl ${good ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`;
  return (
    <div role={good ? 'status' : 'alert'} className={box}>
      <p className="text-base font-bold">{good ? (trial ? t('✓ 试用书签装好了', '✓ The trial bookmark works') : t('✓ 书签装好了', '✓ The bookmark works')) : version ? t('这个书签是旧的', 'This bookmark is old') : t('刚才点的是书签吗？', 'Did you just click the bookmark?')}</p>
      <p className="mt-1">{good ? t(`版本 ${version}，是最新的。去 NB「路径规划」${trial ? '，先刷新页面，再' : ''}点它，面板就出来了。`, `Version ${version}, the latest. ${trial ? 'Reload 「路径规划」 in NB, then click it there' : 'Click it in NB 「路径规划」'} to open the panel.`)
        : version ? t(`它是 ${version}，最新的是 ${trial ? TRIAL_VERSION : BOOKMARK_VERSION}。在书签上点右键，删掉，再装新的。`, `It is ${version}. The latest is ${trial ? TRIAL_VERSION : BOOKMARK_VERSION}. Right-click the bookmark, delete it, then add the new one.`)
          : t('是的话，它存成了网页，所以跳到这里来了。在书签上点右键，删掉，用「复制书签代码」的办法重装。', 'If so, it was saved as a web page, so it opened this site. Right-click it, delete it, then add it again with "Copy bookmark code".')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {good ? <a href={NB} target="_blank" rel="noopener noreferrer" className="rounded-lg bg-teal-700 px-4 py-2 font-bold text-white hover:bg-teal-800">{t('打开 NB「路径规划」', 'Open 「路径规划」 in NB')}</a>
          : <button onClick={() => { close(); onInstall(trial); }} className="rounded-lg bg-amber-900 px-4 py-2 font-bold text-white hover:bg-amber-950">{t('去重装', 'Add it again')}</button>}
        <button onClick={close} className="rounded-lg border border-current px-4 py-2 font-bold">{good || version ? t('关掉', 'Close') : t('不是，关掉', 'No, close')}</button>
      </div>
    </div>
  );
}
