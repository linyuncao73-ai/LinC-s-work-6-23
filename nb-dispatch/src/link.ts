import { useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { t } from './i18n';
import { readLive, type Live } from './core/nbLink';

/**
 * 和 NB 页面里的书签直接说话，不用来回复制。书签那半边是 helper/link.js，两边的写法要一起改。
 * 只认 NB 那个网址：收的时候看来源，发的时候写死收件人。来回的都是和复制粘贴一样的表，没有代码，收到的只当文字用。
 * 从这里打开 NB，或者在书签面板上点「连上排线网站」，都连得上。每 2.5 秒打一次招呼，哪边刷新了都能再接上。
 */
export const NB_URL = 'https://manage.neighbourexpress.com/#/m-basic/planning/index';
const NB_HOME = new URL(NB_URL).origin, BEAT = 2500, ME = 'yow-nb-site', PAGE = String(Date.now()); // PAGE：这一页每次打开都不一样

/** 告诉书签的：这张表是哪个批次、每条线分几段、能派的派单表（没有表就不带）、网站上有没有要人点一下的 */
export interface Card { batch: string; k: Record<string, number>; jobs?: string; /** NB 里排好了、这里还没有号段的线 */ need?: string[]; /** 一条号段都没有：多半是一张新表 */ bare?: boolean; ask: string; /** 网站用的语言，面板跟着换 */ lang?: string }
/** 收到一张表怎么回。wait：先放在书签那边，过一会儿再送；say：写在书签面板上的一句话 */
export interface Reply { wait?: boolean; say: string }
interface Heard { /** NB 开着的批次和每条线的单量，2.5 秒一次 */ onHello: (batch: string, totals: string, live: Live | null, /** 连着的是另一页，表由那页改，这里只看 */ look: boolean) => void; onTable: (text: string, id: string) => Reply }
/** 请书签做的事，等于人在书签面板上点一下：line 开始排这条，tick 勾好这一段，read 读号段。排单、存、派司机不在里面，都是人在 NB 里点 */
export type Ask = { act: 'line'; no: string } | { act: 'tick'; no: string; from: number; to: number; /** 转单：转好一段接着勾下一段 */ run?: boolean } | { act: 'read'; /** 只读这几条 */ nos?: string[] };
/** on 连着；lost 连过，断了；other 网站开了两页，连着的是另一页；off 没连过 */
export type LinkState = 'on' | 'lost' | 'other' | 'off';

/** 浏览器把后台标签页的计时拖慢，放久了一分钟才走一次。放在 Worker 里的不受影响 */
function ticker(f: () => void): (() => void) | null {
  try { const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${BEAT})`], { type: 'text/javascript' })), w = new Worker(url); w.onmessage = f; return () => { w.terminate(); URL.revokeObjectURL(url); }; } catch { return null; }
}
const alive = (w: Window | null): w is Window => { try { return !!w && !w.closed; } catch { return false; } };
let nbWindow: Window | null = null;
/** NB 开着就切过去，没开就打开。认名字，不会打开第二个，也不会让开着的 NB 重新加载。不能加 noopener，加了书签就找不到这一页 */
export function showNb(): void {
  const w = window.open('', 'yow-nb');
  if (!w) return window.alert(t('浏览器拦住了新标签页。点地址栏右边的小图标，选「始终允许」，再点一次。', 'The browser blocked the new tab. Click the small icon at the right of the address bar, allow it, then press again.'));
  try { if (w.location.href === 'about:blank') w.location.href = NB_URL; } catch { /* 已经开着，读不到它的地址 */ }
  nbWindow = w; w.focus();
}

/** 返回连上没有、那边的书签是哪一版、请它做一件事 */
export function useNbLink(card: Card, heard: Heard): [LinkState, string, (a: Ask) => void] {
  const [state, setState] = useState<LinkState>('off'), [version, setVersion] = useState(''), peer = useRef<Window | null>(null), channel = useRef<BroadcastChannel | null>(null), linked = useRef(state), now = useRef({ card, heard }), key = JSON.stringify(card);
  now.current = { card, heard }; linked.current = state;
  const post = useCallback((w: Window | null, m: object) => { try { if (alive(w)) w.postMessage({ yow: 1, page: PAGE, ...m }, NB_HOME); } catch { /* 那边刚关 */ } }, []);

  useEffect(() => {
    let missed = 9, elsewhere = 0; const done = new Map<string, Reply>(), pages = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('nb-link');
    const see = () => setState(was => (alive(peer.current) && missed < 4 ? 'on' : Date.now() - elsewhere < 15000 ? 'other' : was === 'on' || was === 'lost' ? 'lost' : 'off'));
    const hear = (e: MessageEvent) => {
      const m = e.data; if (e.origin !== NB_HOME || m?.nb !== 1 || !e.source) return;
      peer.current = e.source as Window; missed = 0; pages?.postMessage(m.t === 'table' ? {} : { v: m.v, batch: m.batch, totals: m.totals, now: m.now });
      // 一张一张来：上一张换好了表再收下一张，不然两张都照旧的表改，会丢一张
      flushSync(() => {
        see(); setVersion(String(m.v || '')); if (m.t !== 'table') return now.current.heard.onHello(String(m.batch || ''), String(m.totals || ''), readLive(m.now), false);
        const id = String(m.id), old = done.get(id), r = old ?? now.current.heard.onTable(String(m.text || ''), id); if (!old && !r.wait) done.set(id, r); post(peer.current, { t: 'got', id, ...r });
      });
      if (m.t === 'hi') post(peer.current, { t: 'me', ...now.current.card });
    };
    const beat = () => { missed++; for (const w of new Set([peer.current, nbWindow, window.opener as Window | null])) if (w !== window) post(w, { t: 'hi', ...now.current.card }); see(); };
    // 网站开了两页：连着的那页把 NB 说的转过来，这一页点的也由它转给 NB，两页都能用
    if (pages) pages.onmessage = e => {
      const m = e.data ?? {}; if (m.ask) { if (alive(peer.current) && missed < 4) setTimeout(() => post(peer.current, m.ask), 300); return; } // 等这一页先跟上那页刚改的表
      elsewhere = Date.now(); see(); if ('batch' in m && !(alive(peer.current) && missed < 4)) { setVersion(String(m.v || '')); now.current.heard.onHello(String(m.batch || ''), String(m.totals || ''), readLive(m.now), true); }
    };
    channel.current = pages; const steady = ticker(() => { if (document.hidden) beat(); });
    window.name = ME; window.addEventListener('message', hear); beat(); const timer = setInterval(() => { if (!steady || !document.hidden) beat(); }, BEAT);
    return () => { window.removeEventListener('message', hear); clearInterval(timer); steady?.(); pages?.close(); };
  }, [post]);
  // 派单表、分几段、要人点的，一变就告诉书签，不等下一次招呼
  useEffect(() => { if (state === 'on') post(peer.current, { t: 'me', ...now.current.card }); }, [key, state, post]);
  const asked = useRef(0), ask = useCallback((a: Ask) => { const m = { t: 'do', id: `${Date.now()}-${++asked.current}`, batch: now.current.card.batch, ...a }; if (linked.current === 'other') channel.current?.postMessage({ ask: m }); else post(peer.current, m); }, [post]);
  return [state, version, ask];
}

/** 网站开了两页时，一页改了，另一页跟着换，不会拿旧的盖掉新的。take 按本机存储的名字分 */
export function useSameBoard(take: Record<string, (saved: string) => void>): void {
  const now = useRef(take); now.current = take;
  useEffect(() => {
    // 晚到的旧消息不跟：两页差不多同时改，会你盖我、我盖你，停不下来
    const on = (e: StorageEvent) => { if (e.storageArea === localStorage && e.key && e.newValue !== null && localStorage.getItem(e.key) === e.newValue) try { now.current[e.key]?.(e.newValue); } catch { /* 读不懂就不跟 */ } };
    window.addEventListener('storage', on); return () => window.removeEventListener('storage', on);
  }, []);
}
