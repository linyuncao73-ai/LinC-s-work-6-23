import { useEffect, useState } from 'react';
import { BOOKMARK_NEWS, BOOKMARK_VERSION, TRIAL_VERSION, whichBookmark } from '../bookmarklet';
import { showNb } from '../link';
import { t } from '../i18n';

declare global { interface Window { __nbHelper?: { version: string } } }
const KEY = 'nb_bookmark_tried';
const HAVE = 'nb_bookmark_ok';
/** 这台电脑装好过书签没有：在网站上点过、连上过 NB、贴过书签复制的表，都算 */
export const hasBookmark = () => { try { return !!localStorage.getItem(HAVE) || !!localStorage.getItem('nb_link_totals'); } catch { return true; } };
export const gotBookmark = () => { try { localStorage.setItem(HAVE, '1'); } catch { /* 下次还排在最前面 */ } };
/** 拖过、复制过书签，记下时间 */
export const markTried = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* 记不下来就不提醒 */ } };
const forget = () => { try { localStorage.removeItem(KEY); } catch { /* 同上 */ } };
/** 一天内装过书签、还没用成过，网站又被打开一遍：可能是书签存成了网页。点网页书签和直接打开网站，浏览器给的信号一样，所以只能问 */
const jumpedHere = () => {
  try { const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined; return Date.now() - Number(localStorage.getItem(KEY) || 0) < 24 * 3600000 && nav?.type === 'navigate' && !document.referrer; } catch { return false; }
};

/** 装完书签，在网站上点一下就知道装对没有：书签的面板一出现就收掉，换成一句话 */
export default function BookmarkCheck({ linked, onReady, onInstall }: { /** 和 NB 连上过，书签就是好的 */ linked: boolean; /** 书签能用 */ onReady: () => void; onInstall: (trial: boolean) => void }) {
  const [version, setVersion] = useState(''), [jumped, setJumped] = useState(jumpedHere);
  useEffect(() => {
    const look = () => { const h = window.__nbHelper; if (!h) return; document.querySelector('#nb-helper')?.remove(); delete window.__nbHelper; forget(); setJumped(false); setVersion(h.version); if (!whichBookmark(h.version).old) onReady(); };
    // 贴得进书签复制的表，说明书签是好的，不用再问
    const used = (e: ClipboardEvent) => { if (/^NB(?:单量|号段)\t/.test(e.clipboardData?.getData('text') ?? '')) { forget(); setJumped(false); onReady(); } };
    const o = new MutationObserver(look); o.observe(document.body, { childList: true }); document.addEventListener('paste', used); return () => { o.disconnect(); document.removeEventListener('paste', used); };
  }, []);
  useEffect(() => { if (linked) { forget(); setJumped(false); setVersion(v => (v && whichBookmark(v).old ? v : '')); onReady(); } }, [linked]);
  if (!version && !jumped) return null;
  const { trial, old, behind } = whichBookmark(version), good = !!version && !old && !behind, latest = trial ? TRIAL_VERSION : BOOKMARK_VERSION, close = () => { forget(); setJumped(false); setVersion(''); };
  const box = `fixed top-20 left-1/2 z-[1095] w-[min(92vw,32rem)] -translate-x-1/2 rounded-2xl border p-5 text-sm shadow-xl ${good ? 'border-emerald-300 bg-emerald-50 text-emerald-950' : behind ? 'border-sky-300 bg-sky-50 text-sky-950' : 'border-amber-300 bg-amber-50 text-amber-950'}`;
  return (
    <div role={good || behind ? 'status' : 'alert'} aria-label={t('书签装对没有', 'Bookmark check')} className={box}>
      <p className="text-base font-bold">{good ? (trial ? t('✓ 试用书签装好了', '✓ The trial bookmark works') : t('✓ 书签装好了', '✓ The bookmark works')) : behind ? t('这个书签还能用，有新版了', 'This bookmark still works, but there is a newer one') : version ? t('这个书签是旧的', 'This bookmark is old') : t('刚才点的是书签吗？', 'Did you just click the bookmark?')}</p>
      <p className="mt-1">{good ? t(`版本 ${version}，是最新的。去 NB「路径规划」${trial ? '，先刷新页面，再' : ''}点它，面板就出来了，和这个网站也连上了。`, `Version ${version}, the latest. ${trial ? 'Reload 「路径规划」 in NB, then click it there' : 'Click it in NB 「路径规划」'} to open the panel and link it to this site.`)
        : behind ? t(`它是 ${version}，最新的是 ${latest}：${BOOKMARK_NEWS.zh}。想用新的，在书签上点右键，删掉，再装一次。`, `It is ${version}. The latest is ${latest}: ${BOOKMARK_NEWS.en}. To get it, right-click the bookmark, delete it, then add the new one.`)
        : version ? t(`它是 ${version}，最新的是 ${latest}。在书签上点右键，删掉，再装新的。`, `It is ${version}. The latest is ${latest}. Right-click the bookmark, delete it, then add the new one.`)
          : t('是的话，它存成了网页，所以跳到这里来了。在书签上点右键，删掉，用「复制书签代码」的办法重装。', 'If so, it was saved as a web page, so it opened this site. Right-click it, delete it, then add it again with "Copy bookmark code".')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {good ? <button onClick={showNb} className="rounded-lg bg-teal-700 px-4 py-2 font-bold text-white hover:bg-teal-800">{t('打开 NB「路径规划」', 'Open 「路径规划」 in NB')}</button>
          : <button onClick={() => { close(); onInstall(trial); }} className={`rounded-lg px-4 py-2 font-bold text-white ${behind ? 'bg-sky-900 hover:bg-sky-950' : 'bg-amber-900 hover:bg-amber-950'}`}>{behind ? t('去换新的', 'Get the new one') : t('去重装', 'Add it again')}</button>}
        <button onClick={close} className="rounded-lg border border-current px-4 py-2 font-bold">{behind ? t('先用着', 'Keep using it') : good || version ? t('关掉', 'Close') : t('不是，关掉', 'No, close')}</button>
      </div>
    </div>
  );
}
