/*
 * 把 helper/ 里几个文件拼成书签的整段程序。打包时在 Node 里跑（vite.config.ts 的 nb-bookmark），网站拿到的是拼好、去掉空格的成品。
 * 整段程序都在书签里，不从网上加载代码：NB 页面登录着后台，只跑这里看得见的这些。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import news from '../src/data/bookmark.json';
import lines from '../src/data/lines.json';
import { DEFAULT_SPLIT_COUNTS } from '../src/types';

const FILES = ['core.js', 'plan.js', 'tour.js', 'page.js', 'move.js', 'line.js', 'zone.js', 'order.js', 'link.js', 'who.js', 'stray.js', 'point.js', 'style.css', 'side.js', 'auto.js', 'give.js', 'auto.css'], at = (f: string) => fileURLToPath(new URL(f, import.meta.url));
/** 改了这些文件，本地预览要重新拼 */
export const BOOKMARK_FILES = [...FILES.map(f => at(`./${f}`)), at('../src/data/bookmark.json'), at('../src/data/lines.json')];

const DATA = 'https://raw.githubusercontent.com/linyuncao73-ai/LinC-s-work-6-23/nb-dispatch/nb-dispatch/src/data', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/';

/** 每条线每种分法的起点、终点，写短一点：{ '33014-3': [起纬, 起经, 终纬, 终经] } */
const ENDS = Object.fromEntries(Object.entries(lines).map(([k, v]) => [k, [...v.start, ...v.end]]));

/** 还没去空格的整段程序，单测拿它查规矩、算指纹 */
export function bookmarkSource(trial = false): string {
  const [core, plan, tour, page, move, line, zone, order, link, who, stray, point, css, side, auto, give, autoCss] = FILES.map(f => readFileSync(at(`./${f}`), 'utf8').replace(/\r/g, '')), min = (t: string) => t.replace(/\s*\n\s*/g, '');
  /** page.js 里留给试用书签的位置。普通书签里全是空的，一个字都不多 */
  const only: Record<string, string> = {
    '  /*AUTO*/\n': `${auto}\n${give}\n`, '/*AUTO_BOX*/': 'part(autoBox), part(giveBox), ', '/*GIVE*/': '!gv.on && ',
    '/*SIDE_STEP*/': '.then(() => { if (st.busy && running()) throw new Error(WAIT()); })', '/*SIDE_HOLD*/': 'await S(0); ', '/*SIDE_SAW*/': ' noted(z.no);', '/*SIDE_WAIT*/': 'await afterClaude(); ', '/*SIDE_LINE*/': ' fromClaude(st.lines[no]);', '/*SIDE_STOP*/': ' if (running()) throw e;', '/*SIDE_LEFT*/': ' && !running()', '/*SIDE_PLAN*/': ' + NBSide.planText(v)',
  };
  const fill: Record<string, string> = {
    '  /*MOVE*/\n': move, '  /*LINE*/\n': line, '  /*ZONE*/\n': zone, '  /*ORDER*/\n': order, '  /*LINK*/\n': link, '  /*WHO*/\n': who, '  /*STRAY*/\n': stray, '  /*POINT*/\n': point, ...(trial ? only : Object.fromEntries(Object.keys(only).map(k => [k, '']))),
    __VERSION__: JSON.stringify(trial ? `${news.v}-auto${news.auto}` : news.v), __BUILD__: String(news.n), __K__: JSON.stringify(DEFAULT_SPLIT_COUNTS), __ENDS__: JSON.stringify(ENDS), __ZONES_URL__: JSON.stringify(`${DATA}/zones.json`), __LINES_URL__: JSON.stringify(`${DATA}/lines.json`), __NEWS_URL__: JSON.stringify(`${DATA}/bookmark.json`), __WHO_URL__: JSON.stringify(`${DATA}/defaults.json`), __SITE_URL__: JSON.stringify(SITE), __CSS__: JSON.stringify(min(trial ? css + autoCss : css)),
  };
  const body = Object.entries(fill).reduce((s, [k, v]) => s.split(k).join(v), [core, plan, tour, ...(trial ? [side] : []), page].join('\n'));
  // 整行的注释和缩进不算内容：只改注释不用换版本
  return `(()=>{${body}\n})();`.replace(/^[ \t]*\/\*(?:(?!\*\/)[\s\S])*\*\/[ \t]*$/gm, '').replace(/^[ \t]*\/\/.*$/gm, '').replace(/^[ \t]+/gm, '').replace(/\n{2,}/g, '\n');
}
