/*
 * 把 helper/ 里几个文件拼成书签的整段程序。打包时在 Node 里跑（vite.config.ts 的 nb-bookmark），网站拿到的是拼好、去掉空格的成品。
 * 整段程序都在书签里，不从网上加载代码：NB 页面登录着后台，只跑这里看得见的这些。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import news from '../src/data/bookmark.json';
import { DEFAULT_SPLIT_COUNTS } from '../src/types';

const FILES = ['core.js', 'page.js', 'move.js', 'style.css', 'plan.js', 'side.js', 'auto.js', 'auto.css'], at = (f: string) => fileURLToPath(new URL(f, import.meta.url));
/** 改了这些文件，本地预览要重新拼 */
export const BOOKMARK_FILES = [...FILES.map(f => at(`./${f}`)), at('../src/data/bookmark.json')];

const DATA = 'https://raw.githubusercontent.com/linyuncao73-ai/LinC-s-work-6-23/nb-dispatch/nb-dispatch/src/data', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/';

/** 还没去空格的整段程序，单测拿它查规矩、算指纹 */
export function bookmarkSource(trial = false): string {
  const [core, page, move, css, plan, side, auto, autoCss] = FILES.map(f => readFileSync(at(`./${f}`), 'utf8').replace(/\r/g, '')), min = (t: string) => t.replace(/\s*\n\s*/g, '');
  /** page.js 里留给试用书签的位置。普通书签里全是空的，一个字都不多 */
  const only: Record<string, string> = {
    '  /*AUTO*/\n': `${auto}\n`, '/*AUTO_BOX*/': 'autoBox(), ',
    '/*SIDE_STEP*/': '.then(() => { if (st.busy && running()) throw new Error(WAIT()); })', '/*SIDE_HOLD*/': 'await S(0); ', '/*SIDE_SAW*/': ' noted(z.no);', '/*SIDE_WAIT*/': 'await afterClaude(); ', '/*SIDE_LINE*/': ' fromClaude(st.lines[no]);', '/*SIDE_STOP*/': ' if (running()) throw e;', '/*SIDE_LEFT*/': ' && !running()', '/*SIDE_PLAN*/': ' + NBSide.planText(v)',
  };
  const fill: Record<string, string> = {
    '  /*MOVE*/\n': move, ...(trial ? only : Object.fromEntries(Object.keys(only).map(k => [k, '']))),
    __VERSION__: JSON.stringify(trial ? `${news.v}-auto${news.auto}` : news.v), __BUILD__: String(news.n), __K__: JSON.stringify(DEFAULT_SPLIT_COUNTS), __ZONES_URL__: JSON.stringify(`${DATA}/zones.json`), __NEWS_URL__: JSON.stringify(`${DATA}/bookmark.json`), __SITE_URL__: JSON.stringify(SITE), __CSS__: JSON.stringify(min(trial ? css + autoCss : css)),
  };
  const body = Object.entries(fill).reduce((s, [k, v]) => s.split(k).join(v), [core, ...(trial ? [plan, side] : []), page].join('\n'));
  // 整行的注释和缩进不算内容：只改注释不用换版本
  return `(()=>{${body}\n})();`.replace(/^[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*$/gm, '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
}
