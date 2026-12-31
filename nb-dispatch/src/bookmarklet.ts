import { normal, trial as trialCode } from 'virtual:nb-bookmark';
import news from './data/bookmark.json';

/**
 * 版本写在 data/bookmark.json，和书签内容一起改：v 给人看，n 每次加 1，zh、en 一句话说这版多了什么，auto 是试用书签的第几版。
 * 已经装着的书签打开时会去 GitHub 读这个文件，n 比自己的大，就在面板上说有新版；自己的 n 比 min 还小，就说太旧了先别用。只读这几个字，不拿代码。
 * NB 改了版、旧书签会读错的时候，才把 min 提上来。
 */
export const BOOKMARK_VERSION: string = news.v, BOOKMARK_NEWS: { zh: string; en: string } = news;
/** 试用书签：多一块「自动排线」，还接得上侧边栏的 Claude 排好的线，别的都一样。在「书签和链接」里单独一个按钮 */
export const TRIAL_VERSION = `${BOOKMARK_VERSION}-auto${news.auto}`;
/** 这几版旧的还能用：复制出来的表和现在一样，只是少几个功能，网站不催着换。表的写法、核对的办法一变，就从这里拿掉。NB 12/29 改版，以前的都圈不了区、认不出派给了谁，全拿掉了 */
const STILL_FINE: string[] = ['12-30f', '12-30g', '12-30h', '12-30i', '12-31'];
/** 侧边栏的 Claude 搬过来的表，写的是 Claude-几。不是书签，不催着换 */
const fromClaude = (version: string) => version.startsWith('Claude-');
const works = (version: string) => fromClaude(version) || [BOOKMARK_VERSION, ...STILL_FINE].includes(version.replace(/-auto\d*$/, ''));

/** 贴进来的单量表、号段表，是不是用不了的旧书签复制的。那种派完司机后核对不了，要提醒换 */
export const otherBookmark = (text: string): boolean => {
  const m = text.match(/^NB(?:单量|号段|派线)\t[^\t\r\n]*(?:\t书签 (\S+))?/m);
  return !!m && !works(m[1] ?? '');
};

/** 点出来的是哪个书签。old：用不了了，要换；behind：还能用，不过有新版 */
export const whichBookmark = (version: string) => ({ trial: version.includes('-auto'), old: !works(version), behind: works(version) && !fromClaude(version) && version !== BOOKMARK_VERSION && version !== TRIAL_VERSION });

/** 整段程序，打包时由 helper/compose.ts 拼好 */
export const bookmarkCode = (trial = false): string => (trial ? trialCode : normal);
export const bookmarkHref = (trial = false): string => 'javascript:' + encodeURIComponent(bookmarkCode(trial)).replace(/'/g, '%27');
