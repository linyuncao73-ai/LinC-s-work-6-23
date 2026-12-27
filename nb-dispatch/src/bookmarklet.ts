import core from '../helper/core.js?raw';
import page from '../helper/page.js?raw';
import css from '../helper/style.css?raw';
import plan from '../helper/plan.js?raw';
import side from '../helper/side.js?raw';
import auto from '../helper/auto.js?raw';
import autoCss from '../helper/auto.css?raw';
import { DEFAULT_SPLIT_COUNTS } from './types';

/** 和书签内容一起改。面板上会显示，用来看员工装的是不是新的 */
export const BOOKMARK_VERSION = '12-27b';
/** 试用书签：多一块「自动排线」，还接得上侧边栏的 Claude 排好的线，别的都一样。在「书签和链接」里单独一个按钮 */
export const TRIAL_VERSION = `${BOOKMARK_VERSION}-auto5`;
const ZONES_URL = 'https://raw.githubusercontent.com/linyuncao73-ai/LinC-s-work-6-23/nb-dispatch/nb-dispatch/src/data/zones.json';

/** 贴进来的单量表、号段表，是不是另一版书签复制的。旧书签派完司机后核对不了，要提醒换 */
export const otherBookmark = (text: string): boolean => {
  const m = text.match(/^NB(?:单量|号段|派线)\t[^\t\r\n]*(?:\t书签 (\S+))?/m);
  return !!m && m[1] !== BOOKMARK_VERSION && m[1] !== TRIAL_VERSION;
};

/** 点出来的是哪个书签、是不是旧的 */
export const whichBookmark = (version: string) => ({ trial: version.includes('-auto'), old: version !== BOOKMARK_VERSION && version !== TRIAL_VERSION });

/** page.js 里留给试用书签的位置。普通书签里全是空的，一个字都不多 */
const TRIAL_ONLY: Record<string, string> = {
  '  /*AUTO*/\n': `${auto}\n`, '/*AUTO_BOX*/': 'autoBox(), ',
  '/*SIDE_STEP*/': '.then(() => { if (st.busy && running()) throw new Error(WAIT()); })', '/*SIDE_HOLD*/': 'await S(0); ', '/*SIDE_SAW*/': ' noted(z.no);', '/*SIDE_WAIT*/': 'await afterClaude(); ', '/*SIDE_LINE*/': ' fromClaude(st.lines[no]);', '/*SIDE_STOP*/': ' if (running()) throw e;', '/*SIDE_LEFT*/': ' && !running()', '/*SIDE_PLAN*/': ' + NBSide.planText(v)',
};

/** 整段程序都在书签里，不从网上加载代码：NB 页面登录着后台，只跑这里看得见的这些 */
export function bookmarkCode(trial = false): string {
  const min = (t: string) => t.replace(/\s*\n\s*/g, '');
  const fill: Record<string, string> = { ...(trial ? TRIAL_ONLY : Object.fromEntries(Object.keys(TRIAL_ONLY).map(k => [k, '']))), __VERSION__: JSON.stringify(trial ? TRIAL_VERSION : BOOKMARK_VERSION), __K__: JSON.stringify(DEFAULT_SPLIT_COUNTS), __ZONES_URL__: JSON.stringify(ZONES_URL), __CSS__: JSON.stringify(min(trial ? css + autoCss : css)) };
  const body = Object.entries(fill).reduce((s, [k, v]) => s.split(k).join(v), [core, ...(trial ? [plan, side] : []), page].join('\n'));
  // 整行的注释和缩进不带进书签：中文注释进了链接一个字占 9 格
  return `(()=>{${body}\n})();`.replace(/^[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*$/gm, '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
}
export const bookmarkHref = (trial = false): string => 'javascript:' + encodeURIComponent(bookmarkCode(trial)).replace(/'/g, '%27');
