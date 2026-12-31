/** 界面语言。每天要用的页面中英文都有，右上角切换 */
const KEY = 'nb_lang';
export type Lang = 'zh' | 'en';
const read = (): Lang => { try { return localStorage.getItem(KEY) === 'en' ? 'en' : 'zh'; } catch { return 'zh'; } };
export const lang: Lang = read();
export const t = (zh: string, en: string) => (lang === 'en' ? en : zh);
/** 这台电脑没选过语言，浏览器也不是中文的：最上面问一句，不用自己去右上角找 */
export const askLang = (() => { try { return !localStorage.getItem(KEY) && !/^zh/i.test(navigator.language); } catch { return false; } })();
/** 选中文：记下来，不用重新打开 */
export const keepZh = () => { try { localStorage.setItem(KEY, 'zh'); } catch { /* 下次再问 */ } };
/** 表都存在本机，重新打开页面不会丢东西 */
export function setLang(l: Lang) { try { localStorage.setItem(KEY, l); } catch { /* 存不了就只能用中文 */ } location.reload(); }
