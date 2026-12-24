import core from '../helper/core.js?raw';
import page from '../helper/page.js?raw';
import css from '../helper/style.css?raw';
import { DEFAULT_SPLIT_COUNTS } from './types';

/** 和书签内容一起改。面板上会显示，用来看员工装的是不是新的 */
export const BOOKMARK_VERSION = '12-24';
const ZONES_URL = 'https://raw.githubusercontent.com/linyuncao73-ai/LinC-s-work-6-23/nb-dispatch/nb-dispatch/src/data/zones.json';

/** 整段程序都在书签里，不从网上加载代码：NB 页面登录着后台，只跑这里看得见的这些 */
export function bookmarkCode(version = BOOKMARK_VERSION): string {
  const fill: Record<string, string> = { __VERSION__: JSON.stringify(version), __K__: JSON.stringify(DEFAULT_SPLIT_COUNTS), __ZONES_URL__: JSON.stringify(ZONES_URL), __CSS__: JSON.stringify(css.replace(/\s*\n\s*/g, '')) };
  const body = Object.entries(fill).reduce((s, [k, v]) => s.split(k).join(v), `${core}\n${page}`);
  return `(()=>{${body}\n})();`;
}
export const bookmarkHref = (): string => 'javascript:' + encodeURIComponent(bookmarkCode()).replace(/'/g, '%27');
