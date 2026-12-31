/*
 * 书签「NB 排线助手」：在 NB「路径规划」页面里读每条线的单量、号段、已派司机，直接送去排线网站（helper/link.js），连不上就复制；
 * 点线号，替人勾上整条线、填好起点终点，圈完改好区名（helper/line.js）；
 * 派司机、转单时照网站的派单表把一段单勾好，人点开窗口以后填好司机号（helper/who.js）。
 * 「读派单结果」只看「司机」面板，把谁拿了哪段、多少单带去网站。
 * 「转几单给别人」：在一个司机名下把 30-50 这样的几单勾好（helper/move.js）。
 * 排单、存、派、转都由人点：「排单」「应用此结果」「应用路径」「确认并入库」「分配司机」「确认派单」「转单」「确定」。不点「重置」「清除排单」「撤销」。
 * 该点哪个，在 NB 的那个按钮上画个圈指给人看（helper/point.js，只画不点）。
 * 会点的只有：切「区域」「司机」、展开线路和司机、「加载更多」「查看路线」、勾单、线路前面的勾选框、「地图选点」「改名」、窗口里选司机，
 * 人点了「圈好 n 个区」以后的「区域框选」「新建」「加选」「各区域连续」「自动分配未分组」「退出框选」（helper/zone.js），
 * 收尾的「关闭」「结束排单并清空」「清空」，还有派过司机以后再读时先点一次「刷新」。
 * 开始前先确认 NB 里没有没做完的东西，有就不动。
 */
(() => {
  const VER = __VERSION__, BUILD = __BUILD__, K_DEFAULT = __K__, ZONES_URL = __ZONES_URL__, LINES_URL = __LINES_URL__, NEWS_URL = __NEWS_URL__, WHO_URL = __WHO_URL__, SITE_URL = __SITE_URL__, C = NBCore, KEY = 'nbh_v1';
  if (window.__nbHelper && window.__nbHelper.version === VER) { window.__nbHelper.toggle(); return; }
  document.querySelector('#nb-helper')?.remove();
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  let en = store().lang === 'en';
  const T = (zh, e) => (en ? e : zh);
  /** 等一会儿。看门的（mind）要它放手时，从这里抛出去；后面还要收拾，10 秒内不再抛 */
  const S = ms => new Promise((r, x) => setTimeout(() => { if (!st.kill || !st.busy) return r(); st.kill = false; pace.stop = -7000; pace.idle = 110000; x(new Error(st.stop ? T('停了', 'Stopped') : T('NB 太久没反应，先放手了。再点一次；还是这样，就刷新 NB 页面，存过的都在', 'NB did not respond for too long, so the bookmark let go. Try again. If it happens again, reload the NB page. Saved work stays'))); }, ms))/*SIDE_STEP*/, vis = e => !!e && e.getClientRects().length > 0;
  const need = (v, m) => { if (!v) throw m instanceof Error ? m : new Error(m); return v; };
  /** 等到 f 有结果，最多 ms。照真的过了多久算：NB 忙的时候，一圈不止 120 毫秒；人切去别的标签页时一圈最多算 1 秒，回来还接着等 */
  const until = async (f, ms, wait = S) => { for (let t = 0, at = Date.now(); t < ms;) { const v = f(); if (v) return v; await wait(120); const now = Date.now(); t += Math.min(1000, Math.max(120, now - at)); at = now; } return f() || null; };
  /** off：灰着点不了的也算 */
  const btns = (t, r = document, off = false) => [...r.querySelectorAll('button')].filter(b => b.textContent.includes(t) && b.innerText.trim() === t && vis(b) && (off || !b.disabled)), btn = (t, r) => btns(t, r)[0];
  /** NB 的窗口。「检测到疑似飞单」那个是 12/29 新加的，样子和别的不一样，不挡后面的页面 */
  const WIN = '.el-dialog,.el-message-box,.flying-order-dialog';
  /** NB 弹出来的字：窗口、提示 */
  const says = () => [...document.querySelectorAll(`${WIN},.el-message,.el-notification`)].filter(vis).map(e => e.innerText.replace(/\s+/g, ' ')).join('|');
  const get = (m, k) => (m instanceof Map ? m.get(k) : (m || {})[k]), has = (m, k) => (m instanceof Map || m instanceof Set ? m.has(k) : k in (m || {}));

  /* ---- NB 页面 ---- */
  const parts = {}; // 找过的组件记着，还在页面上就不用再翻一遍
  const findPart = name => {
    const old = parts[name]; if (old && !old.isUnmounted && old.subTree?.el?.isConnected) return old;
    const app = document.querySelector('#app')?.__vue_app__; if (!app) return null;
    const seen = new Set(); let hit = null;
    const walk = (v, d) => {
      if (hit || !v || typeof v !== 'object' || d > 400 || seen.has(v)) return; seen.add(v);
      if (v.component) { if ((v.component.type.__name || v.component.type.name) === name) { hit = v.component; return; } walk(v.component.subTree, d + 1); }
      if (Array.isArray(v.children)) v.children.forEach(x => walk(x, d + 1));
      if (v.suspense) walk(v.suspense.activeBranch, d + 1);
    };
    walk(app._container._vnode, 0); return (parts[name] = hit);
  };
  const orderPanel = () => findPart('OrderPanel');
  /** 那一块现在看得见没有。NB 切到「司机」时，「区域」还留在页面里，只是藏起来，按钮都点不了；反过来也一样 */
  const shows = name => { let e = findPart(name)?.subTree?.el; while (e && e.nodeType !== 1) e = e.nextSibling; return vis(e); };
  /** NB 正在加载这个批次。12/29 起面板自己说得出；以前的版本没有这一项，是 undefined */
  const loading = () => orderPanel()?.props.batchLoading;
  const NO_PANEL = () => (!document.querySelector('#app') && !/neighbourexpress/.test(location.hostname) ? T('这一页不是 NB。先打开 NB 的「路径规划」，在那里点书签', 'This page is not NB. Open 「路径规划」 in NB and click the bookmark there') : T('没看到「区域」面板。打开 NB 的「路径规划」，点「选择批次」，双击当天的 THIRD 那一行，右边切到「区域」', 'The 「区域」 (zone) panel is not open. In NB open 「路径规划」, press 「选择批次」 and double-click the THIRD row for the day, then switch the right side to 「区域」'));
  const NO_YOW = () => T('这个批次里没有渥太华（YOW）的单。看看批次选对了没有，或者等单进来，点 NB 的「刷新」', 'This batch has no Ottawa (YOW) orders. Check the batch, or wait for the orders and press 「刷新」 (refresh) in NB');
  const props = () => need(orderPanel(), NO_PANEL()).props;
  const sub = () => need(props().subBatchList.find(b => /^YOWSBT/.test(b.subBatchNo)), NO_YOW());
  const noOf = r => C.lineNo(r.routeNo) || String(r.routeNo), route = no => need(sub().routes.find(r => noOf(r) === no), T('找不到 ', 'Cannot find ') + no);
  const heads = () => [...document.querySelectorAll('.el-collapse-item__header')], lineAt = h => C.lineNo(h.innerText), head = no => heads().find(h => lineAt(h) === no || h.innerText.trim().startsWith(no));
  const opened = h => h.classList.contains('is-active'), lineHead = no => need(head(no), T(`${no} 不在列表里。NB 上面的「过滤路线号」里有字，就清掉再来`, `${no} is not in the list. If 「过滤路线号」 (the route filter) in NB has text in it, clear it and try again`));
  /** 线头写着「总 / 没派 / 已派」。点过「查看路线」，NB 会把它换成「没排 / 排好 / 已派」，所以先看 NB 手里的数（partOf），没有才看线头 */
  const counts = h => (h?.innerText.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/) || []).slice(1).map(Number), partOf = no => orderPanel()?.props.subBatchList.find(b => /^YOWSBT/.test(b.subBatchNo))?.routes.find(r => noOf(r) === no);
  /** 整条派完了：线头写着「已全部规划」。勾了「隐藏已全部规划路线」就没有线头了，照 NB 手里的数算 */
  const lineGone = no => {
    const h = head(no); if (h) return /已全部规划/.test(h.innerText); const r = partOf(no), n = r?.orderCount || 0, os = r?.orders || [], d = orderPanel()?.props.orderDriverMap;
    return n > 0 && (os.length >= n ? os.every(o => has(d, o.id)) : r.unRoutedOrderCount === 0);
  };
  /** 右边的「区域」「司机」页签 */
  const sideTab = re => [...document.querySelectorAll('main *')].filter(e => e.textContent.length < 12 && re.test(e.textContent.trim()) && vis(e) && e.getBoundingClientRect().x > innerWidth * 0.6).pop();
  /** 页面上写着某句话的那一小块。找过的记着，下次只看它：每次都读整页的字，NB 就得把整页重新排一遍，单子多时会卡 */
  const notes = {}, textAt = (key, re) => {
    const ok = n => !!n?.isConnected && re.test(n.data) && vis(n.parentElement); if (ok(notes[key])) return notes[key].parentElement.textContent;
    const main = document.querySelector('main'), w = main && document.createTreeWalker(main, NodeFilter.SHOW_TEXT); for (let n; (n = w?.nextNode());) if (ok(n)) return (notes[key] = n).parentElement.textContent; return '';
  };
  const picked = () => { const m = textAt('picked', /已选[:：]/).match(/已选[:：]\s*([\d,]+)/); return m ? +m[1].replace(/,/g, '') : 0; };
  /** 先看页面主体：选批次的窗口关掉后可能还藏在页面里，里面列着别的批次 */
  const batchNo = () => { const re = /(?:FIRST|SECOND|THIRD|FOURTH|FIFTH)20\d{10}(?!\d)/; return (textAt('batch', re).match(re) || document.body.textContent.match(re) || [''])[0]; };
  const fsa = o => (o.postalCode || '').replace(/\s/g, '').slice(0, 3).toUpperCase();
  /** NB 按邮编分线。邮编写错的单，进的线和位置对不上：说出位置在哪条线那边 */
  const elsewhere = (no, o) => { const at = o.coord && Object.keys(lineMap || {}).find(k => k !== no && lineMap[k].some(r => C.inRing(o.coord.x, o.coord.y, r))); return at ? T(`位置在 ${at} 那边，多半是邮编写错了`, `the pin is in ${at}, so the postal code is probably wrong`) : ''; };
  /** 地址可疑的单，why 是为什么（zone.js 的 oddOf）。派过人的不用再管 */
  const suspects = (no, os) => { const w = oddOf(no, os), d = orderPanel()?.props.orderDriverMap; return os.flatMap((o, i) => (w[i] && !has(d, o.id) ? [{ id: o.id, why: w[i], text: [o.id, o.address, o.postalCode, w[i] === 'far' && elsewhere(no, o)].filter(Boolean).join(' | ') }] : [])); };
  /** 这单派给了谁。NB 记的是内部编号，不是 900 开头的司机号；「司机」名单里两个都有，对得上就换成司机号。以前的版本格式不一定：数字、文字、对象里找得到 YOW 的号也算，找不到写 ? */
  const driverId = v => {
    if (v === null || v === undefined || v === '') return '';
    let s = ''; try { s = typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { /* 循环引用 */ }
    const who = panelList().find(d => d.id && String(d.id) === s)?.driverNum; if (who) return String(who);
    return (s.match(/(?<!\d)(900\d{2}(?:\d{3})?|30880)(?!\d)/) || [])[1] || '?' + (typeof v === 'object' ? '' : s.slice(0, 20));
  };
  const showArea = async () => {
    if (!shows('OrderPanel')) {
      sideTab(/^区\s*域$/)?.click();
      need(await until(() => shows('OrderPanel'), 6000), NO_PANEL()); await S(600);
    }
    for (const h of heads().filter(vis)) if (/^\s*(?!YOW)[A-Za-z]+\d{6,}/.test(h.innerText) && opened(h)) { h.click(); await S(400); }
    const y = need(heads().find(h => vis(h) && /^\s*YOWSBT/.test(h.innerText)), NO_YOW()); if (!opened(y)) { y.click(); await S(1200); }
  };
  const popup = () => [...document.querySelectorAll(WIN)].some(vis);
  /** NB 上面那一条：先给人看存着的旧数据，同步好了才换成新的（syncing）。换之前要是已经勾了单，它就留着旧的，写「后台数据有更新」（conflict）；error 是没同步上 */
  const banner = k => vis(document.querySelector(`.batch-sync-banner--${k}`)), stale = () => banner('conflict') || banner('error');
  /** NB 自己正忙：整页盖着「正在加载路线…」，在同步，或者在加载这个批次 */
  const churning = () => vis(document.querySelector('.fullscreen-loading')) || banner('syncing') || loading() === true;
  /** 等 NB 忙完再动手。抢在它前面勾单，它就一直留着旧数据，要刷新才换 */
  const calm = async () => {
    if (!churning()) return; const say = st.busy; st.busy = T('NB 还在加载，等它一下', 'NB is still loading. Waiting for it'); foot(); await until(() => !churning(), 30000);
    need(!churning(), T('NB 一直在加载。等它好了再点；一直不好，就刷新 NB 页面', 'NB keeps loading. Try again when it is done. If it never finishes, reload the NB page')); st.busy = say; foot();
  };
  /** 有没做完的东西就不碰 */
  const guard = () => {
    if (popup()) throw new Error(T('NB 里有弹窗开着，处理完再读', 'NB has a dialog open. Finish it first'));
    if (applied()) throw new Error(T(`${lineNow() || '有一条线'}用了排单结果，还没存。圈好区，点「确认并入库」；一个人跑整条线，点「应用路径」。不要了，就点 NB 的「清空」再来`, `${lineNow() || 'A line'} has a route applied but not saved. Draw the zones and press 「确认并入库」, or press 「应用路径」 if one driver runs the whole line. If you do not want it, press 「清空」 in NB and try again`));
    if (btn('退出框选') && !locked()) throw new Error(T('NB 的「区域框选」还开着。不要了，就点「退出框选」再来', 'The zone tool in NB is still open. If you do not need it, press 「退出框选」 and try again'));
    if (btn('结束排单并清空')) throw new Error(T('NB 还在排单状态。确认这条线已经点过「确认并入库」，再点 NB 的「结束排单并清空」→「确定清空」，回来再读。已入库的不会丢', 'NB is still in scheduling mode. Make sure you pressed 「确认并入库」 for this line, then press 「结束排单并清空」 → 「确定清空」 in NB and read again. Saved results stay'));
    if (picked()) throw new Error(T(`NB 里勾着 ${picked()} 单，做完或点 NB 的「清空」再读`, `${picked()} orders are ticked in NB. Finish, or press 「清空」 in NB, then read again`));
  };
  /** 看完一条线，把「查看路线」勾上的单收掉；存好的线，点「结束排单并清空」 */
  const settle = async () => {
    /*SIDE_HOLD*/const f = btn('结束排单并清空'); if (f) { f.click(); (await until(() => btn('确定清空'), 4000))?.click(); await until(() => !btn('结束排单并清空') && !popup(), 4000); await S(300); }
    if (picked()) { btn('清空')?.click(); await until(() => !picked(), 3000); await S(200); }
  };

  /* ---- 派过司机以后。12/30 以前，刷新一下派掉的单就不在「区域」里了，只有「司机」面板看得到；12/31 起 NB 又把它们放回来，带着号和司机，可是没有地址、邮编。两种都认 ---- */
  const started = () => st.jobs.length > 0 || sub().routes.some(r => r.routedOrderCount > 0) || heads().some(h => lineAt(h) && (/已全部规划/.test(h.innerText) || counts(h).slice(1).filter(Boolean).length === 2)) || sub().routes.some(r => (r.orders || []).some(o => get(props().orderDriverMap, o.id)));
  /** 页面上的单子、号是不是三分钟里刚加载的 */
  const recent = () => { const t = Date.now() - st.fresh; return t >= 0 && t < 180000; };
  /** 页面上谁拿了哪单还新不新。派过、转过以后没刷新，或者刷新过去三分钟了，就算旧的。刚刷过的不再等一遍。NB 自己放回来的（没有地址）、上次刷新完就有司机的（known），是新的；别的有司机的单，是刷新以后才派的 */
  let known = new Set(); const taken = () => { const d = props().orderDriverMap; return sub().routes.flatMap(r => (r.orders || []).filter(o => get(d, o.id))); }, aged = () => !recent() || st.given > st.fresh || taken().some(o => (o.address || o.postalCode) && !known.has(o.id));
  /** 点 NB 的「刷新」，等它加载完：单子、存过的号、「司机」面板一起换成新的。用了结果还没存的，刷新就没了，所以先看一眼。NB 说得出在不在加载，加载完马上接着做；说不出的旧版本，等单数从 0 回来 */
  const freshen = async () => {
    if (applied()) guard(); const nos = st.totals.map(l => l.no); need(btn('刷新'), T('没看到 NB 的「刷新」', 'Cannot find 「刷新」 (refresh) in NB')).click();
    if (await until(loading, 1500)) need(await until(() => !loading(), 40000), T('NB 刷新了很久还没好。等它好了再点一次', 'NB is taking very long to refresh. Try again when it is done')); else { await S(5000); await until(() => !orderPanel() || heads().some(h => /^\s*YOWSBT/.test(h.innerText)), 10000); }
    await showArea(); await until(() => nos.every(no => partOf(no)?.orderCount > 0), loading() === false ? 1500 : 15000); await S(300); known = new Set(part(taken, []).map(o => o.id));
  };
  /** 「司机」面板里的人。它藏着的时候名单也在，不用切过去；还没有，才点开等一等 */
  const driversIn = async () => { if (!panelList().length) sideTab(/^司\s*机$/)?.click(); return until(() => panelList().length || (loading() === false && findPart('DriverPanel')), 15000); };
  /** 每条线谁拿了几单。NB 没说加载完，人就可能是分批来的，读到够数为止；面板打不开返回 null */
  const readDrivers = async enough => {
    if (!(await driversIn())) return null;
    let got = []; for (let i = 0; i < 10; i++) { got = C.tallyDrivers(panelList()); if (enough(got) || loading() === false) break; await S(1500); }
    return got;
  };

  /* ---- 区域名一刷新就没了，所以面板开着时随时记下来 ---- */
  /** 存分区的按钮。NB 在 12/25 把「应用区域排单」改名成「确认并入库」，两个都认 */
  const isSave = b => /^(应用区域排单|确认并入库)$/.test(b?.innerText.trim() || '');
  /** 框选面板上的字。还有单没分进区时，「确认并入库」可能是灰的，也要认得。locked 存好了：12/29 起 NB 自己说得出，框选面板上也写「区域顺序（已锁定）」。from1 编号选成了「每区从 1 起」，这时没存也会写「顺序已锁定」 */
  const saveBtn = off => [...document.querySelectorAll('button')].find(b => /入库|排单/.test(b.textContent) && isSave(b) && vis(b) && (off || !b.disabled) && !b.closest(WIN)), locked = () => orderPanel()?.props.scheduleLocked === true || /（已锁定）/.test(zoneText()), from1 = () => /编号方式：每区/.test(zoneText());
  /** 一口气里会问好多遍，只真的读一次 */
  let zoneSaid = null; const readZone = () => { let p = saveBtn(true); while (p && !/区域顺序|编号方式：每区/.test(p.innerText)) p = p.parentElement; return p ? p.innerText.replace(/\s+/g, ' ') : ''; };
  const zoneText = () => { if (zoneSaid === null) { zoneSaid = readZone(); queueMicrotask(() => { zoneSaid = null; }); } return zoneSaid; };
  /** 圈好的区：[{ name, n, from, to }]，「未分组」也在里面 */
  const regions = () => [...zoneText().matchAll(/(区域 \d+|33\d{3}-\d ?NB|(?<!退回)未分组)\s*(?:改名)?\s*(\d+) 单(?:\s*(?:号段|序号)?\s*(\d+)\s*[–\-—]\s*(\d+))?/g)].map(m => ({ name: m[1], n: +m[2], from: +m[3], to: +m[4] })), drawn = () => regions().filter(r => r.name !== '未分组');
  /** 勾着的单都是哪条线的；几条线都有就是空的。右边切走了，框选面板还开着，就还是刚才那条 */
  const lineNow = () => {
    const p = orderPanel()?.props, on = new Set(p?.checkedOrderIds); if (!on.size) return zoneText() ? here.no : '';
    const by = sub().routes.filter(r => (r.orders || []).some(o => on.has(o.id))); return by.length === 1 ? noOf(by[0]) : '';
  };
  const zonesOnScreen = () => {
    const z = drawn().filter(r => r.n && r.to).sort((a, c) => a.from - c.from), cuts = z.map(m => [m.from, m.to]); if (!z.length) return null;
    const named = [...new Set(z.map(m => (m.name.match(/^33\d{3}/) || [])[0]).filter(Boolean))], act = heads().filter(h => lineAt(h) && opened(h));
    const no = lineNow() || (named.length === 1 ? named[0] : !named.length && act.length === 1 ? lineAt(act[0]) : '');
    return no && C.cutsFit(cuts, cuts[cuts.length - 1][1]) ? { no, cuts } : null;
  };
  const capture = () => {
    if (st.busy) return;
    const z = zonesOnScreen(), sb = z && (orderPanel() ? sub().subBatchNo : st.sub); if (!z || !sb) return;
    st.sub = st.sub || sb;
    if (JSON.stringify((st.cuts[sb] || {})[z.no]) !== JSON.stringify(z.cuts)) { (st.cuts[sb] ??= {})[z.no] = z.cuts; st.even[z.no] = false; save();/*SIDE_SAW*/ st.saw = z.no; draw(); }
  };

  /* ---- 分区图：和排线网站用同一份 ---- */
  /** zoneMap 每条线每种分法的几个区；lineMap 每条线的范围 */
  let zoneMap = null, lineMap = null;
  const loadZones = async () => { if (zoneMap) return; try { const c = new AbortController(); setTimeout(() => c.abort(), 8000); const j = await (await fetch(ZONES_URL, { signal: c.signal })).json(); lineMap = j.routes; zoneMap = j.templates; } catch { /* 没有图就不推、不核对位置 */ }
    // 起点终点也用网站上最新的：分区改了，不用重装书签
    try { const j = await (await fetch(LINES_URL, { signal: AbortSignal.timeout(6000) })).json(); for (const [k, v] of Object.entries(j)) if (Array.isArray(v.start) && Array.isArray(v.end)) ENDS[k] = [...v.start, ...v.end].map(Number); } catch { /* 用书签里带着的 */ } };
  const labelsOf = (no, k, os) => { const t = zoneMap?.[`${no}-${k}`]; return t ? os.map(o => (o.coord ? t.findIndex(s => s.rings.some(r => C.inRing(o.coord.x, o.coord.y, r))) + 1 : 0)) : null; };

  /** 存过号的单有几单 */
  const storedIn = no => (route(no).orders || []).filter(o => has(props().storedOrders, o.id)).length;
  /** 还没派的单，和这些单是不是大半存过了 */
  const undone = no => (route(no).orders || []).filter(o => !get(props().orderDriverMap, o.id)), saved = no => { const os = undone(no); return os.filter(o => has(props().storedOrders, o.id)).length * 2 >= os.length; };
  /** 单子都加载出来没有：NB 知道还有几单没派。加载过的线 NB 会留着，不用展开 */
  const loaded = no => { const r = route(no), n = (r.orders || []).length; return n > 0 && n >= (r.unRoutedOrderCount ?? counts(head(no))[1] ?? r.orderCount); };
  /** 展开一条线，等它的单子加载出来 */
  const openLine = async no => {
    for (const h of heads()) if (lineAt(h) && lineAt(h) !== no && opened(h)) { h.click(); await S(60); }
    const h = lineHead(no); if (!opened(h)) h.click();
    if (!(await until(() => (route(no).orders || []).length, 8000))) return { h, os: null };
    await until(() => loaded(no), 600); h.scrollIntoView({ block: 'start' });
    return { h, os: route(no).orders };
  };
  /** 这几单在 NB 里都有号，就抄一份。count 该有几单 */
  const numbers = (os, count) => { const m = props().sortedCoordsMap, on = os.filter(o => has(m, o.id)); return on.length === count ? new Map(on.map(o => [o.id, get(m, o.id) + 1])) : null; };
  /** 点「查看路线」拿排单号。点之前旧的号可能也对得上，NB 去问完才换成新的、把整条线勾上，所以一定等它换过；等不到又对得上，就当没变 */
  const stopsOf = async (no, h, os, count) => {
    for (let i = 0; i < 2; i++) {
      const b = need(await until(() => btn('查看路线', h.closest('.el-collapse-item')), 3000), T(no + ' 没有「查看路线」', no + ' has no 「查看路线」')), old = props().sortedCoordsMap; b.click();
      await until(() => props().sortedCoordsMap !== old, 9000); const m = await until(() => numbers(os, count), 3000); if (m) return m;
    }
    return null;
  };
  /** NB 刚打开的时候，每条线的号都已经在它手里，不用一条一条点「查看路线」。排过线、看过一条线以后就只剩那一条的了，所以先抄下来。开了一阵子的不算，别人可能重排过。有结果用了还没存时号不作数，那种在 ready 里就停下了 */
  const inHand = (nos, any) => {
    const out = new Map(); if (!any && !recent()) return out;
    for (const no of nos) { const mine = (partOf(no)?.orders || []).filter(o => has(props().storedOrders, o.id)), m = mine.length && loaded(no) && numbers(mine, mine.length); if (m) out.set(no, m); }
    return out;
  };

  /** 一条线，还没读的样子 */
  const blank = (no, warn = []) => ({ no, total: route(no).orderCount || 0, scheduled: 0, gone: 0, items: [], xy: [], num: null, drivers: [], warn, suspects: [], bad: false, todo: false });
  const keep = (L, list) => { L.xy = list; L.items = list.map(({ coord, ...i }) => i); return L; }, jobsOf = no => st.jobs.filter(j => j.no === no && j.got && st.jobBatch === st.batch);
  const unsorted = n => T(`还有 ${n} 单没排`, `${n} orders not scheduled`);
  /** 单子都在手里了：几单排过、几单派掉了。返回排过、还没派的 */
  const weigh = (L, os) => {
    const q = route(L.no); L.suspects = suspects(L.no, os);
    if ((q.virtualRoutes || []).length) L.warn.push(T(`有 ${q.virtualRoutes.length} 条虚拟路线，先在 NB 撤掉`, `${q.virtualRoutes.length} virtual routes. Revoke them in NB first`));
    if (os.length > L.total) L.warn.push(T(`总数 ${L.total}，却看到 ${os.length} 单`, `Total ${L.total}, but ${os.length} orders are visible`));
    // 12/30 以前，派掉的单刷新后不在列表里，少的就是它们
    const mine = os.filter(o => has(props().storedOrders, o.id) && !fly.ids.has(o.id)), rest = os.length - mine.length; L.gone = Math.max(0, L.total - os.length); L.scheduled = mine.length + L.gone; L.todo = rest > L.scheduled; // 大半还没排，就算没排
    if (rest) L.warn.push(L.scheduled ? unsorted(rest) : T('还没排', 'Not scheduled yet'));
    return mine;
  };
  /** 这几单的号连不连得上。派掉一部分以后又排过一次，后排的也从 1 起，和派掉的重号：那就只看没派的，派掉的当作不在 */
  const tryNumbers = (L, mine, stops) => {
    const d = props().orderDriverMap, test = (os, gone) => ({ os, gone, ...C.checkNumbers(os.map(o => stops.get(o.id)), L.scheduled, gone) }), a = test(mine, L.gone); if (a.ok || !a.dup.length) return a;
    const os = mine.filter(o => !get(d, o.id)), b = os.length < mine.length && test(os, L.gone + mine.length - os.length); return b && b.ok ? b : a;
  };
  /** 有了排单号，从 1 往下排好，断了、重了都写上 */
  const number = (L, mine, stops) => {
    const d = props().orderDriverMap, c = tryNumbers(L, mine, stops), list = c.os.map(o => ({ n: stops.get(o.id), driver: driverId(get(d, o.id)), fsa: fsa(o), coord: o.coord })).sort((a, b) => a.n - b.n); L.gone = c.gone; L.num = stops;
    if (c.ok) return keep(L, C.withGone(list, L.scheduled, jobsOf(L.no)));
    L.bad = true; L.warn.push([L.gone && c.miss.length !== L.gone ? T(`号码对不上，派掉 ${L.gone} 单，却空了 ${c.miss.length} 个号`, `Numbers do not add up. ${L.gone} orders are assigned but ${c.miss.length} numbers are missing`) : T('号码不连续', 'Numbers are not continuous'),
      !L.gone && c.miss.length && T('缺 ', 'missing ') + c.miss.slice(0, 8).join(', '), c.dup.length && T('重复 ', 'repeated ') + c.dup.slice(0, 8).join(', ')].filter(Boolean).join(T('，', ', ')));
    return keep(L, list);
  };
  /** known：NB 手里本来就有的号（inHand）。对不上就照老办法点「查看路线」 */
  const readLine = async (no, known) => {
    const L = blank(no);
    // 整条派完的，NB 不再给号，也没有「查看路线」
    if (lineGone(no)) { L.gone = L.scheduled = L.total; return keep(L, C.withGone([], L.total, jobsOf(no))); }
    let os = loaded(no) ? route(no).orders : (await openLine(no)).os;
    if (!os) { L.warn.push(T('单子没加载出来，再读一次这条线', 'Orders did not load. Read this line again')); return L; }
    const mine = weigh(L, os); if (!mine.length) return L.gone ? keep(L, C.withGone([], L.gone, jobsOf(no))) : L;
    if (known && tryNumbers(L, mine, known).ok) return number(L, mine, known);
    const o = await openLine(no); os = o.os || os; const stops = await stopsOf(no, o.h, mine, mine.length);
    if (!stops) { L.warn.push(T('排单号没读出来，再读一次这条线', 'Could not read the stop numbers. Read this line again')); return L; }
    return number(L, mine, stops);
  };

  /* ---- 不点 NB，只看它手里已经有的。整批的单子、每条线的号、派给了谁，NB 打开批次时一次就都给了页面。排好的线、已派的司机，和单量一起带去网站 ---- */
  /** 一条已经派了人的线。要点「查看路线」才知道的、还没排的、看不出派给谁的，返回 null，留给「读号段」 */
  const glanceLine = (no, hand, real) => {
    const L = blank(no), had = st.lines[no]?.num;
    if (lineGone(no)) { L.gone = L.scheduled = L.total; keep(L, C.withGone([], L.total, jobsOf(no))); }
    else {
      if (!loaded(no)) return null; const mine = weigh(L, route(no).orders); if (L.todo || !L.scheduled) return null;
      if (!mine.length) keep(L, C.withGone([], L.gone, jobsOf(no)));
      else { const m = [hand, had].find(m => m && mine.every(o => m.has(o.id)) && tryNumbers(L, mine, m).ok); if (!m) return null; number(L, mine, m); }
    }
    if (!L.items.some(i => i.gone || i.driver)) return null; // 一单都没派：没有司机可带，切点也多半要猜，等人点「读号段」
    const sure = byNumber(L, real.find(b => b.no === no)); return !L.bad && !sure && L.items.some(i => i.gone || i.driver.startsWith('?')) ? null : L;
  };
  /** NB 手里的东西换过才看。正在排的那条不看，有结果用了没存、有窗口开着，也先不看 */
  let eyed = []; const lineText = L => C.rangesText('', [lineView(L)], '');
  const glance = () => {
    if (st.busy || !orderPanel() || !st.totals.length || churning() || stale() || popup() || saving || st.jobs.some(j => j.state === 'picked') || zoneText() || applied()) return;
    const p = props(), now = [p.subBatchList, p.storedOrders, p.orderDriverMap, p.sortedCoordsMap, findPart('DriverPanel')?.props.driversBySubBatch, zoneMap, st.totals.length]; if (now.every((x, i) => x === eyed[i])) return;
    if (!zoneMap && Date.now() - (here.asked || 0) > 30000) { here.asked = Date.now(); loadZones().then(() => part(glance)); return; } eyed = now;
    const nos = st.totals.map(l => l.no).filter(no => no !== here.no), hand = inHand(st.tried > st.fresh ? [] : nos, true), real = C.boardOf(panelList(), goneLines()), got = [];
    for (const no of nos) { const L = part(() => glanceLine(no, hand.get(no), real)); if (L && !(st.lines[no] && lineText(st.lines[no]) === lineText(L))) { st.lines[no] = L; got.push(no); } }
    if (got.length) { recount(got); sendLines(got); draw(); }
  };

  /** 这条线分几段：面板上选过的，网站上排的，平常的 */
  const kUsual = no => usual?.k?.[no] ?? K_DEFAULT[no], kOf = no => st.k[no] ?? kUsual(no) ?? 1;
  /** 切点从哪来：nb 记下的或手填的；even 没有图、先均分的；driver 每段都派了人；map 按位置推的；'' 不知道 */
  const cutsOf = L => {
    const n = L.items.length, k = kOf(L.no) || kUsual(L.no) || 1, saved = (st.cuts[st.sub] || {})[L.no];
    if (!n || L.bad) return { cuts: null, how: '' };
    if (C.cutsFit(saved, n) && !L.clash) return { cuts: saved, how: st.even[L.no] ? 'even' : 'nb' };
    // 派掉的单没有位置，按规划号推。clash：圈完又重排过，记下的切点是旧的；都派完了，就照真派的分
    if (L.gone || L.clash) { const p = L.plan, c = p && (L.clash && p.every(r => r.id) ? p.map(r => [r.from, r.to]) : C.planCuts(p, k, labelsOf(L.no, k, L.xy))); return { cuts: c || null, how: !c ? '' : L.clash ? 'driver' : 'plan' }; }
    if (k === 1) return { cuts: [[1, n]], how: 'nb' };
    const runs = []; L.items.forEach((x, i) => { if (!i || x.driver !== L.items[i - 1].driver) runs.push([i + 1, i + 1]); else runs[runs.length - 1][1] = i + 1; });
    if (runs.length === k && L.items.every(x => x.driver)) return { cuts: runs, how: 'driver' };
    const lab = labelsOf(L.no, k, L.xy), g = lab && C.inferCuts(lab, k), map = g && g.match >= 0.8 && C.snapCuts(g.cuts, n, [...runs.map(r => r[0]), ...(L.plan || []).map(r => r.from)].filter(a => a > 1));
    if (L.plan?.some(r => r.id)) { const c = C.planCuts(L.plan, k, lab) || map; return { cuts: c || null, how: c ? 'plan' : '' }; } // 派了一部分，单子都还在
    return map ? { cuts: map, how: 'map' } : { cuts: null, how: '' };
  };
  /** 圈区的次序和分区图对不上：第 1 段其实落在 2 区，照着派会派错人 */
  const wrongPlace = (L, cuts) => {
    const lab = cuts && cuts.length > 1 && labelsOf(L.no, cuts.length, L.xy); if (!lab) return '';
    const bad = cuts.map((c, i) => {
      const f = {}; lab.slice(c[0] - 1, c[1]).forEach(z => { if (z) f[z] = (f[z] || 0) + 1; });
      const [z, m] = Object.entries(f).sort((a, b) => b[1] - a[1])[0] || [0, 0], all = Object.values(f).reduce((a, b) => a + b, 0);
      return +z !== i + 1 && m > all * 0.6 ? T(`${c[0]}-${c[1]} 大多在 ${z} 区`, `${c[0]}-${c[1]} is mostly in zone ${z}`) : '';
    }).filter(Boolean);
    return bad.length ? T(`圈的次序和分区图不一样：${bad.join('，')}。照现在的号段派会派错人，先看 NB 地图`, `Zones were drawn in a different order than the map: ${bad.join(', ')}. Check the NB map before assigning`) : '';
  };
  /** how 是 plan 的，切点是推的，网站自己照 NB 核对过的更准，所以只当参考带过去（rowsOf 的 soft） */
  const lineView = L => {
    const { cuts, how } = cutsOf(L), soft = how === 'plan', rows = cuts || ((L.gone || L.plan?.some(r => r.id)) && L.items.length && !L.bad) ? C.rowsOf(L.no, L.items, cuts || [], cuts && !soft ? [] : (L.plan || []).map(r => r.from), soft) : [], notes = [...L.warn], guess = T('切点是按位置推的，看一眼 NB 地图', 'Cut points are worked out from the map. Check them in NB');
    if (how === 'map' || (soft && cuts.some(c => !L.plan.some(r => r.from === c[0])))) notes.push(guess);
    if (how === 'even') notes.push(T('切点是均分的，不是 NB 里圈的。对着 NB 地图改成真的', 'Cut points are an even split, not the zones drawn in NB. Check the NB map and fix them'));
    if (!rows.length && L.items.length && !L.bad && !L.gone) notes.push(T('不知道从哪切，在下面填切点', 'Cut points unknown. Type them below'));
    const w = wrongPlace(L, cuts); if (w) notes.push(w);
    return { ...L, rows, how, notes, note: notes.filter(x => !soft || x !== guess).join(T('；', '; ')) };
  };

  /* ---- 状态：本机只存号段切点，不存地址、单号、司机 ---- */
  const st = { cuts: store().cuts || {}, even: {}, k: {}, lines: {}, sub: '', batch: '', totals: [], note: '', busy: '', stop: false, saw: '', jobs: [], jobBatch: '', job: null, board: null, mv: { id: '', span: '', to: '', state: '', ask: null, left: null, got: null, log: [] }, fresh: performance.timeOrigin, sent: 0, owe: '', diag: '', trace: '', news: null, flow: !!store().flow, given: 0, step: null, over: null, title: '', hands: false, fine: '', kill: false, slow: false, tried: 0, src: '', who: {} };
  const save = () => {
    for (const old of Object.keys(st.cuts).sort().slice(0, -4)) delete st.cuts[old];
    try { localStorage.setItem(KEY, JSON.stringify({ ...store(), cuts: st.cuts })); } catch { /* 存不了就只在本页有效 */ }
  };
  /** 上次画面板时是什么样，变了才重画 */
  const keyNow = () => JSON.stringify([st.batch, st.totals, st.note, orderPanel() && goneLines().size, stale(), flyKey()]);
  /** 人在 NB 换了批次，面板跟着换。不然「复制单量」带走的是上一批的数 */
  const follow = () => {
    if (st.busy) return; const b = batchNo();
    if (b && st.batch && b !== st.batch) {
      if (st.sub) st.old = { batch: st.batch, sub: st.sub }; st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); Object.assign(st.mv, { state: '', ask: null, left: null, log: [] }); link.out.clear(); link.list = ''; saving = null; Object.assign(here, { no: '', ids: null, saved: '', own: '', sure: '', hush: 0, kept: '' });
      Object.assign(st, { fresh: Date.now(), gone: false, src: '', who: {}, batch: b, sub: '', totals: [], lines: {}, board: null, saw: '', job: null }); st.sys = st.note = orderPanel() ? T('换了批次，等 NB 加载完', 'Batch changed. Waiting for NB to load') : T('换了批次。点「再找一次」看新批次的单量', 'Batch changed. Press "Look again" for the new volumes');
    }
    const y = orderPanel()?.props.subBatchList.find(x => /^YOWSBT/.test(x.subBatchNo));
    // NB 先换批次号，单子晚几秒才换；这时看到的还是上一批的
    if (orderPanel() && !(st.old && b !== st.old.batch && y?.subBatchNo === st.old.sub)) {
      const had = st.totals, keep = st.note === st.sys ? '' : st.note; if (!look() && !keep) st.sys = st.note; else st.note = keep;
      if (!st.totals.length && had.length) { st.totals = had; st.note = keep; } // NB 正在刷新，数字一会儿就回来
    }
    if (keyNow() !== st.key) draw();
  };
  const look = () => { try { const s = sub(); if (s.subBatchNo !== st.sub) { st.lines = {}; st.board = null; st.sub = s.subBatchNo; } st.batch = batchNo() || s.subBatchNo; st.totals = s.routes.filter(r => r.orderCount).map(r => ({ no: noOf(r), total: r.orderCount })).sort((a, b) => a.no - b.no); return true; } catch (e) { st.totals = []; st.note = e.message; return false; } };
  /** NB 里勾着的正好是书签刚勾的那一段，可以放心收掉 */
  const mine = () => { if (!st.job) return false; const ids = new Set(st.job.ids); try { return [...props().checkedOrderIds].every(i => ids.has(i)); } catch { return false; } };
  /** 人点完「确认派单」的结果，看 NB 给这几单记的是谁。刚派出去，NB 的司机名单晚一下才换成新的，等几秒再说看不出是谁；now：要收掉了，不等 */
  const result = now => {
    const j = st.job?.fly ? (st.job.state === 'picked' ? st.job : null) : st.job && st.jobs.find(x => x.state === 'picked'); if (!j) return false;
    const mark = id => j.fly || st.lines[j.no]?.items.slice(j.from - 1, j.to).forEach(i => { i.driver = id; }); // 下面那条线跟着写「已派」，不用重读
    if (j.main) { const s = st.job.g && landed(st.job.g); if (!s) return false; j.state = s; j.got = st.job.g.who; if (s === 'ok') mark(j.id); sendGiven(); return true; }
    const d = props().orderDriverMap, got = [...new Set(st.job.ids.map(i => driverId(get(d, i))))]; if (got.length !== 1 || !got[0]) return false;
    if (!now && got[0].startsWith('?') && Date.now() - (st.job.since ??= Date.now()) < 8000) return false;
    j.state = got[0] === j.id || got[0].startsWith('?') ? 'ok' : 'bad'; j.got = got[0].startsWith('?') ? '' : got[0]; mark(got[0]); if (j.fly) { if (j.state === 'ok') fly.sent.push([j.no, j.to]); } else sendGiven(); return true;
  };
  /** 收掉书签自己勾的。面板也不能再写「勾好了」：一单没勾时点「分配司机」，NB 会选中全部 */
  const release = async () => {
    /*SIDE_WAIT*/try { result(true); moved(); } catch { /* 面板没开着，看不了 */ }
    if (popup()) return; // 窗口还开着，人正在派这一段，等派完
    if (st.job?.plan) await unpick(st.job); else if (mine()) await settle();
    st.job = null; st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); if (st.mv.state === 'picked') st.mv.state = '';
  };

  /** 动「区域」之前先收拾好：切回「区域」（停在「司机」那边时，「区域」勾着什么看不到），上一条存好的替人收掉，书签自己勾的也收掉。还有没做完的，就停下来说清楚 */
  const ready = async () => { if (popup()) guard(); await calm(); if (st.job?.plan) await release(); await showArea(); await closeSaved(); await release(); guard(); if (stale()) { const say = st.busy; st.busy = T('NB 上的是旧数据，先刷新，别动 NB', 'NB shows old data. Refreshing first. Do not touch NB'); foot(); await freshen(); st.busy = say; foot(); } if (!look()) throw new Error(st.note); };

  /*MOVE*/
  /*LINE*/
  /*ZONE*/
  /*ORDER*/
  /*LINK*/
  /*WHO*/
  /*STRAY*/
  /* ---- 派司机：照派单表勾好一段，剩下的人点 ---- */
  const reread = () => (linked() ? T('点「读号段」，读完这里的派单表自己换成新的', 'Press "Read ranges". This list then updates by itself') : T('先「读号段」，贴回网站，再复制派单表', 'Read the ranges again, paste them on the site, then copy the list again'));
  /** only：只派没派过的。不然中介的子账号，这段要是已经有人派到他家大号上了，就改成从大号转给他 */
  const pick = async (job, only) => {
    if (st.busy) return; if (job.main) return pickMove(job); const kin = !only && job.id.length === 8 ? job.id.slice(0, 5) : '', later = () => { Object.assign(job, { main: kin, late: true }); return pickMove(job); };
    st.note = st.diag = ''; st.stop = false; st.busy = T(`正在勾 ${job.no} 的 ${job.from}-${job.to}，先别动 NB`, `Ticking ${job.no} ${job.from}-${job.to}. Do not touch NB`); draw();
    let opening = false, park = false;
    try {
      await putId(job.id); await ready();
      need(!st.jobBatch || !st.batch || st.jobBatch === st.batch, T(`派单表是 ${st.jobBatch} 的，NB 现在开着 ${st.batch}`, `The list is for ${st.jobBatch}, but NB shows ${st.batch}`));
      if (kin && lineGone(job.no)) { st.busy = ''; return later(); }
      need(!lineGone(job.no), T(`${job.no} 整条都派完了。点「读号段」核对一遍`, `All of ${job.no} is assigned. Press "Read ranges" to check`));
      opening = true; const { h, os } = await openLine(job.no); need(os, T('单子没加载出来，再点一次', 'Orders did not load. Try again'));
      const count = os.filter(o => has(props().storedOrders, o.id)).length, stops = need(await stopsOf(job.no, h, os, count), T('排单号没读出来，再点一次', 'Could not read the stop numbers. Try again'));
      const d = props().orderDriverMap, mineNo = new Set(os.filter(o => !get(d, o.id)).map(o => stops.get(o.id))), want = os.filter(o => stops.get(o.id) >= job.from && stops.get(o.id) <= job.to && !(get(d, o.id) && mineNo.has(stops.get(o.id)))), ids = new Set(want.map(o => o.id)); // 先派掉的飞单号也从 1 起，和这一段撞着的不算
      need(ids.size === job.to - job.from + 1, T(`NB 里 ${job.from}-${job.to} 只剩 ${ids.size} 单，派掉了或者号段变过。`, `NB has only ${ids.size} orders left in ${job.from}-${job.to}. They were assigned, or the ranges changed. `) + reread());
      // 单数一样，号也可能换过：有人重排过这条线，照旧号段勾会勾到别的区
      const was = st.lines[job.no]?.num, moved = was ? want.filter(o => was.has(o.id) && was.get(o.id) !== stops.get(o.id)).length : 0;
      need(!moved, T(`这段有 ${moved} 单的号和「读号段」时不一样，这条线重排过。`, `${moved} orders here have a different number than when the ranges were read, so the line was scheduled again. `) + reread());
      const taken = want.filter(o => get(d, o.id)); park = !!kin && taken.length === want.length && taken.every(o => driverId(get(d, o.id)) === kin); if (park) throw new Error('');
      need(!taken.length, T(`这段有 ${taken.length} 单已经派给 ${[...new Set(taken.map(o => driverId(get(d, o.id))))].join('、')}。要换人先问 Lin`, `${taken.length} of these orders are already assigned to ${[...new Set(taken.map(o => driverId(get(d, o.id))))].join(', ')}. Ask Lin before changing`));
      const checked = () => new Set(props().checkedOrderIds), before = checked();
      for (const o of os) if (before.has(o.id) !== ids.has(o.id)) need(orderPanel().vnode.props.onToggleOrder, strange('NB 页面改版了，勾不了单', 'NB has changed. Cannot tick orders'))(o.id, o.coord);
      const right = await until(() => { const c = checked(); return c.size === ids.size && [...ids].every(i => c.has(i)) && picked() === ids.size; }, 6000);
      st.job = { ...job, ids: [...ids] };
      if (!right) throw strange('没勾对，已经清掉了。再点一次', 'The ticks were not right, so they were cleared. Try again');
      job.state = 'picked';
    } catch (e) {
      fail(e);
      // 自己打开的自己收掉，不然下一段会以为有人正在排单
      if (opening) { st.job = null; await settle().catch(() => {}); }
      if (park) { st.note = st.diag = ''; st.busy = ''; return later(); }
    }
    st.busy = ''; draw(true);
  };
  /* ---- 默认司机：没连着网站、也没贴派单表的时候，照「哪条线分几段、第几段平常是谁」先列出来，人可以换 ---- */
  /** lines：{ '33014-3': [NB 号…] }，没有 NB 号的写名字，空着是每次现定；who：NB 号 → 名字；team：中介大号。和网站用同一份，书签里不写死，改了不用重装 */
  let usual = null; const nameIn = id => (usual?.who[id] ? `${usual.who[id]}${usual.team.includes(id) ? ' 大号' : ''}` : '');
  const suggest = v => {
    if (!usual || st.busy || st.src === 'list' || (linked() && link.batch === st.batch)) return;
    const fresh = v.flatMap(L => { const k = !L.todo && !L.bad && L.how !== 'even' ? cutsOf(L).cuts?.length : 0; return !k ? [] : L.rows.flatMap(r => {
      const z = r.guess || +(r.zone.match(/-(\d)NB$/) || [])[1]; if (!z || r.driver) return []; const key = `${L.no}-${k}-${z}`, own = usual.lines[`${L.no}-${k}`]?.[z - 1] || '', id = st.who[key] ?? (/^\d/.test(own) ? own : '');
      return [{ no: L.no, from: r.from, to: r.to, id, name: nameIn(id), main: '', state: '', key, own }];
    }); });
    if (!fresh.length && st.src !== 'usual') return; st.jobs = C.mergeJobs(st.src === 'usual' ? st.jobs : st.jobs.filter(j => /ok|bad/.test(j.state) && st.jobBatch === st.batch), fresh).jobs; st.jobBatch = st.batch; st.src = 'usual';
  };
  /** 换这一段的人。勾着的先收掉，免得派成上一个人 */
  const swap = (j, id) => {
    if (id === '?') { id = (prompt(T('NB 司机号，5 位或 8 位', 'NB driver ID, 5 or 8 digits')) || '').replace(/\D/g, ''); if (!/^\d{5}(\d{3})?$/.test(id)) return draw(); }
    st.who[j.key] = id; if (j.state === 'picked') act(T('正在收掉刚才勾的', 'Clearing the old ticks'), release); else draw();
  };
  const whoPick = j => el('select', { 'aria-label': T(`${j.no} ${j.from}-${j.to} 谁跑`, `Driver for ${j.no} ${j.from}-${j.to}`), disabled: !!st.busy, onchange: e => swap(j, e.target.value) },
    [['', j.own && !/^\d/.test(j.own) ? T(`平常是 ${j.own}，没有 NB 号`, `Usually ${j.own}, no NB ID`) : T('还没定', 'Not set')], ...[...new Set([/^\d/.test(j.own) ? j.own : '', j.id, ...Object.keys(usual.who)])].filter(Boolean).map(id => [id, `${nameIn(id).replace(/大号$/, T('大号', 'main ID'))} ${id}${id === j.own ? T('（默认）', ' (usual)') : ''}`.trim()]), ['?', T('别的号…', 'Another ID…')]].map(([value, t]) => el('option', { value, selected: value === j.id }, t)));
  /** 人自己在 NB 里勾好了一段，就点「分配司机」：正好是表里的一段，就当是在面板上点了「选中」，司机号一样替他填 */
  const adopt = () => {
    if (st.busy || goal() || popup()) return; const no = lineNow(), m = st.lines[no]?.num, on = [...props().checkedOrderIds], ns = m ? on.map(i => m.get(i)) : []; if (!ns.length || ns.some(n => !n)) return;
    const lo = Math.min(...ns), hi = Math.max(...ns), j = hi - lo + 1 === ns.length && st.jobs.find(x => !x.state && !x.main && x.id && x.no === no && x.from === lo && x.to === hi); if (!j || (st.jobBatch && st.jobBatch !== st.batch)) return;
    st.job = { ...j, ids: on }; j.state = 'picked'; putId(j.id); draw();
  };
  /** 人点完「确认派单」「转单」，这里自己看结果 */
  const watch = () => {
    if (st.busy) return; const j = st.jobs.find(x => x.state === 'picked');
    if (result()) { st.note = st.diag = ''; draw(); if ((st.flow || st.run) && j?.state === 'ok') goNext(j); } else if (moved()) draw();
  };
  /** 勾了「派好一段，自动勾下一段」：等 NB 的窗口都关了，接着勾表里下一段还没派的。出了错就停在那里。转单的先接着转单；st.run：网站上点了「一段一段转」，转完就停 */
  /** 手上有一段勾着、还没派完：别的按钮先不涂颜色，免得跟着蓝的又点去下一段 */
  const atWork = () => st.jobs.some(j => j.state === 'picked');
  const isBig = j => !j.main && /大号$/.test(j.name || ''), goNext = async j => {
    const i = st.jobs.indexOf(j), rest = [...st.jobs.slice(i + 1), ...st.jobs.slice(0, i)].filter(x => !x.state && x.id), n = rest.find(x => !x.main === !j.main && isBig(x) === isBig(j)) || (st.flow && rest.find(x => !isBig(x))); if (!n) { st.run = false; return; }
    await until(() => !popup(), 20000); await S(1000); if ((st.flow || st.run) && !st.busy && !popup() && st.jobs.includes(n) && !st.jobs.some(x => x.state === 'picked')) pick(n);
  };

  /** some：只读这几条，网站上缺的 */
  const read = async (only, some) => {
    if (st.busy) return; st.note = st.diag = ''; st.stop = false; st.step = null; st.busy = T('准备…', 'Starting…'); draw();
    let touched = false, err = false; const t0 = Date.now();
    try {
      await ready();
      if (started() && aged() && !(some && some.every(no => !part(progress, {})[no]?.[0]))) { // 只补几条、这几条又没派过人的，不用刷新
        st.busy = T('派过司机了，先让 NB 刷新一下，别动 NB', 'Drivers were assigned, so NB refreshes first. Do not touch NB'); draw(); await freshen(); if (!look()) throw new Error(st.note); }
      if (!only && !some && st.totals.length && goneLines().size === st.totals.length) { st.lines = {}; await board(); st.busy = ''; finish(t0, '', true); draw(); return; } // 整批都派完了，切点没用了，直接看谁拿了哪段
      const [list] = await Promise.all([only ? [only] : some || st.totals.map(l => l.no), loadZones()]), from = Date.now(), known = only ? new Map() : inHand(list); // 重读一条线，就是要新的
      const one = async no => {
        if (touched) await settle(); touched = true;
        try { st.lines[no] = await readLine(no, known.get(no));/*SIDE_LINE*/ } catch (e) {/*SIDE_STOP*/ st.lines[no] = blank(no, [e.message]); }
      };
      for (const [i, no] of list.entries()) {
        if (st.stop) { st.note = T('停了。没读到的线点「读号段」再读', 'Stopped. Press "Read ranges" for the rest'); break; }
        st.step = { i: i + 1, n: list.length, no, from }; st.busy = T(`正在读 ${no}（${i + 1}/${list.length}），先别动 NB`, `Reading ${no} (${i + 1}/${list.length}). Do not touch NB`); draw(); await one(no);
      }
      // 没排的不多等。读完回头看一眼：NB 晚一步才标上「存过」的，补读
      const late = () => list.filter(no => { const L = st.lines[no]; return L?.todo && storedIn(no) > L.scheduled - L.gone; });
      if (!st.stop && list.some(no => st.lines[no]?.todo) && (await until(() => late().length, only ? 1200 : 500))) for (const no of late()) await one(no);
      st.step = null;
      // 有单派掉了：谁拿了几单，去「司机」面板看
      const out = list.map(no => st.lines[no]).filter(L => L && L.items.some(i => i.gone || i.driver)), due = L => L.items.filter(i => i.driver).length;
      if (st.stop) for (const L of out) L.warn.push(T('停了，没看「司机」面板，不知道派给了谁。点「重读」', 'Stopped before reading the 「司机」 (drivers) panel, so it is not known who has these orders. Press "Read again"'));
      else if (out.length) {
        st.busy = T('正在看「司机」面板，先别动 NB', 'Reading the 「司机」 (drivers) panel. Do not touch NB'); draw(); if (touched) await settle();
        const of = (got, L) => got.filter(x => x.no === L.no), sum = xs => xs.reduce((a, x) => a + x.n, 0), full = goneLines(), got = await readDrivers(g => out.every(L => sum(of(g, L)) === due(L)));
        const real = got ? C.boardOf(panelList(), full) : [];
        for (const L of out) {
          L.drivers = of(got || [], L).map(({ id, n }) => ({ id, n })); if (got) L.items = C.dropStale(L.items, L.drivers);
          if (byNumber(L, real.find(b => b.no === L.no))) continue;
          if (!got) L.warn.push(T('「司机」面板没读到，派给了谁要自己去 NB 右边「司机」里看', 'Could not read the 「司机」 (drivers) panel. Look there in NB to see who has these orders'));
          else if (!L.bad && sum(L.drivers) !== due(L)) L.warn.push(T(`派掉 ${due(L)} 单，「司机」面板上是 ${sum(L.drivers)} 单。等一会儿点「重读」`, `${due(L)} orders are assigned, but the 「司机」 (drivers) panel shows ${sum(L.drivers)}. Wait a moment and press "Read again"`));
        }
        await showArea();
      }
      recount(list); if (!st.stop) sendLines(list, !only && !some);
      if (list.length && list.every(no => st.lines[no]?.todo)) st.fine = st.note = T(`${only ? only + ' ' : '这个批次'}在 NB 里还没排，没有号段可读。圈好区、点「确认并入库」，看到「已入库」再读。已经排过的，看看批次选对没有`, `${only || 'This batch'} is not scheduled in NB yet, so there is nothing to read. Draw the zones, press 「确认并入库」 (save) and wait for 「已入库」 (saved). If you did schedule it, check the batch`);
    } catch (e) { st.note = e.message; err = true; }
    st.step = null; if (touched/*SIDE_LEFT*/) { await settle().catch(() => {}); if (picked()) st.note = T(`NB 里还勾着 ${picked()} 单，派单前先点 NB 的「清空」`, `${picked()} orders are still ticked in NB. Press 「清空」 in NB before assigning`); }
    st.busy = ''; if (!err && !st.stop) finish(t0, only); draw();
  };
  /** 读过以后，NB 里又没人的那几段，不再算派好 */
  const recount = nos => st.jobs.forEach(j => { const L = st.lines[j.no]; if (j.state === 'ok' && nos.includes(j.no) && L?.items.length && !L.bad && L.items.slice(j.from - 1, j.to).every(i => !i.driver)) j.state = ''; });
  /** 读完了：说一声，写上读到什么、接下来做什么 */
  const finish = (t0, only, whole) => {
    const s = Math.max(1, Math.round((Date.now() - t0) / 1000)), v = views(), L = only && v.find(l => l.no === only), ok = v.some(l => !l.todo && l.rows.length);
    const next = (zh, e) => (linked() ? T('。已经送去排线网站', '. Sent to the dispatch site') : T(`。点「${zh}」，去网站粘贴`, `. Press "${e}" and paste it on the site`));
    done(T(`✓ 读完了，用了 ${s} 秒`, `✓ Finished reading in ${s} seconds`), whole ? T(`已派 ${st.board.done} / ${st.board.all} 单`, `${st.board.done} of ${st.board.all} orders assigned`) + next('复制派单结果', 'Copy assignments')
      : (L ? (L.todo ? T(`${only} 还没排`, `${only} is not scheduled yet`) : L.rows.length ? T(`${only} 有 ${L.rows.length} 段`, `${only} has ${L.rows.length} ranges`) : T(`${only} 有问题，看面板`, `${only} has a problem. See the panel`)) : tally(v)) + (ok ? next('复制号段表', 'Copy ranges') : ''));
  };

  /** 写着「已全部规划」的线 */
  const goneLines = () => new Map(st.totals.filter(l => lineGone(l.no)).map(l => [l.no, l.total]));
  /** NB 给每单都留着整条线的号，所以派掉的是谁、从哪号到哪号，能直接写上，不用按单数猜。对不上就返回 false，走老办法 */
  const AGAIN = () => T('派掉一部分以后又重排过，剩下的号从 1 另起，和派掉的撞了，号段不能用。这条线直接在 NB 里派，派完点「读派单结果」', 'This line was scheduled again after part of it was assigned, so the numbers start from 1 again and overlap. Do not use the ranges. Assign it in NB, then press "Read assignments"');
  const byNumber = (L, b) => {
    if (!b || b.loose || L.bad) return false;
    // 单子都还在、谁的也都看得到，「司机」面板的号却对不上（那边每人从 1 起）：信单子自己的
    if (!L.items.some(i => i.gone || i.driver.startsWith('?')) && b.rows.some(r => r.id && L.items.some(i => i.n >= r.from && i.n <= r.to && i.driver !== r.id))) return false;
    // 号还在「区域」里没派的，不会又在谁名下：那是先单独派掉的几单飞单，号自己从 1 起。整条线只排到总数减去它们
    const free = L.items.filter(i => !i.gone && !i.driver), off = b.rows.filter(r => r.id && free.some(i => i.n >= r.from && i.n <= r.to)), extra = [...b.extra, ...off], stray = extra.reduce((a, r) => a + r.n, 0);
    if (off.some(r => r.n > 40)) { L.bad = true; L.warn.push(AGAIN()); return true; }
    const rows = b.rows.filter(r => r.id && !off.includes(r)), last = rows[rows.length - 1]?.to || 0, n = L.gone === L.total ? last : L.items.length - stray;
    if (n < 1 || last > n || L.items.slice(n).some(i => !i.gone)) return false;
    const items = L.items.slice(0, n).map(i => (i.gone || i.driver.startsWith('?') ? { ...i, driver: rows.find(r => i.n >= r.from && i.n <= r.to)?.id || '?' } : i));
    if (items.some(i => i.driver === '?' && !rows.some(r => r.id === '?'))) return false;
    L.items = items; L.xy = L.xy.slice(0, n); L.gone = items.filter(i => i.gone).length; L.drivers = []; L.plan = C.withGaps(rows, n);
    if (stray) L.warn.push(T(`另有 ${stray} 单飞单，在 ${[...new Set(extra.map(r => r.id))].join('、')} 名下，不算在号段里`, `${stray} stray orders are with ${[...new Set(extra.map(r => r.id))].join(', ')} and are not part of the ranges`));
    const old = (st.cuts[st.sub] || {})[L.no]; L.clash = C.cutsFit(old, n) && C.cutsClash(old, L.plan);
    return true;
  };

  /** 派完以后：从「司机」面板读出每条线谁拿了哪段，不用展开线路，也不看「查看路线」 */
  const readBoard = async () => {
    if (st.busy) return; st.note = ''; st.board = null; st.stop = false; st.busy = T('正在看「司机」面板，先别动 NB', 'Reading the 「司机」 (drivers) panel. Do not touch NB'); draw(); const t0 = Date.now();
    try {
      await ready(); await freshen(); if (!look()) throw new Error(st.note); // 不刷新，「司机」面板可能还是派单以前的
      await board(); finish(t0, '', true);
    } catch (e) { st.note = e.message; }
    st.busy = ''; draw();
  };
  const board = async () => {
      st.busy = T('正在看「司机」面板，先别动 NB', 'Reading the 「司机」 (drivers) panel. Do not touch NB'); draw();
      const full = goneLines(), all = st.totals.reduce((a, l) => a + l.total, 0), sum = b => b.reduce((a, l) => a + [...l.rows, ...l.extra].reduce((s, r) => s + (r.id ? r.n : 0), 0), 0);
      need(await driversIn(), T('「司机」面板没读到。过一会儿再点一次', 'Could not read the 「司机」 (drivers) panel. Try again in a moment'));
      // NB 没说加载完，人就可能是分批来的：读到够数，或者连着几次不再变多
      let n = -1, same = 0; for (let i = 0; i < 12; i++) { const m = sum(C.boardOf(panelList())); if (m === all || loading() === false) { n = m; break; } same = m === n ? same + 1 : 0; n = m; if (same >= 3) break; await S(1500); }
      need(n > 0, T('NB 里还没有派给任何人', 'Nothing is assigned in NB yet'));
      const b = C.boardOf(panelList(), full), whole = st.totals.filter(l => full.has(l.no)), open = b.filter(l => !full.has(l.no)), totals = st.totals.map(l => ({ ...l, full: full.has(l.no) }));
      // 整条派完的线按总数算；送掉的单已经不在谁名下了
      st.board = { lines: b, totals, all, done: whole.reduce((a, l) => a + l.total, 0) + sum(open), sent: whole.reduce((a, l) => a + l.total, 0) - sum(C.boardOf(panelList()).filter(l => full.has(l.no))) };
      sendBoard();
  };

  /* ---- 面板 ---- */
  const host = document.createElement('div'); host.id = 'nb-helper'; document.body.append(host);
  const root = host.attachShadow({ mode: 'open' }), box = document.createElement('div'); box.className = 'box'; root.append(box);
  const sheet = new CSSStyleSheet(); sheet.replaceSync(__CSS__); root.adoptedStyleSheets = [sheet];
  // 面板里的操作不传给 NB 地图
  for (const t of ['keydown', 'keyup', 'wheel', 'mousedown', 'pointerdown', 'paste']) box.addEventListener(t, e => e.stopPropagation());
  const el = (tag, o = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
    e.append(...kids.flat(9).filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e;
  };
  /** 复制。浏览器有时一直不回话（2026-12-27 在真 NB 上碰到），等 1.5 秒就换老办法，不能卡在「先别动 NB」 */
  const put = async text => {
    try { if (await Promise.race([navigator.clipboard.writeText(text).then(() => true), new Promise(f => setTimeout(() => f(false), 1500))])) return true; } catch { /* 换老办法 */ }
    const t = el('textarea', { value: text }); box.append(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok;
  };
  const copy = async (text, b, done = T('已复制，去排线网站粘贴', 'Copied. Paste it on the dispatch site')) => {
    const ok = await put(text);
    st.note = ok ? done : T('没复制上，再点一次', 'Copy failed. Try again'); b.blur(); foot(ok);
  };
  /** 把司机号放进剪贴板。浏览器只在人刚点过东西时才让复制；没复制上就记着，等人下一次点 NB 时补上 */
  const putId = async id => { st.copied = await put(id); st.owe = st.copied ? '' : id; };
  const gotId = id => (st.copied ? T('号已复制', 'the ID is copied') : T(`号没复制上，自己打 ${id}`, `the ID could not be copied, type ${id}`));
  /** 出了错。页面和书签想的不一样时，另外备一份细节给人复制：只有结构和按钮的名字，没有地址、单号、人名 */
  const labels = r => [...new Set([...r.querySelectorAll('button,[class*=-btn]')].filter(vis).map(b => b.innerText.trim()).filter(x => /^[\u4e00-\u9fff]{2,8}$/.test(x)))].slice(0, 40).join(' ');
  const SENT = () => T('已复制，发给 Lin', 'Copied. Send it to Lin'), detail = msg => {
    const keys = (o, re) => Object.keys(o || {}).filter(k => re.test(k)).join(' '), of = c => (c ? `有，${keys(c.props, /./)} | ${keys(c.vnode.props, /^on[A-Z]/)}` : '没开');
    const saved = orderPanel()?.props.storedOrders, hs = heads().filter(lineAt), on = hs.find(opened)?.closest('.el-collapse-item');
    return [`NB 排线助手 ${VER} 出错细节`, msg, `批次 ${batchNo()}，窗口 ${innerWidth}x${innerHeight}，${(navigator.userAgent.match(/Chrome\/\d+/) || [''])[0]}`, `司机面板：${of(findPart('DriverPanel'))}`, `区域面板：${of(orderPanel())}`,
      hs.length && `线头：${hs.map(h => (h.innerText.match(/33\d{3}|YOW-[A-Z\d-]+|\d+\s*\/\s*\d+\s*\/\s*\d+|已全部规划/g) || []).join(' ')).join('，')}`, saved && `存过的单：${Object.prototype.toString.call(saved).slice(8, -1)} ${saved?.size ?? Object.keys(saved || {}).length}`, on && `开着的线有按钮：${labels(on)}`, `看得见的按钮：${labels(document)}`, `输入框：${[...document.querySelectorAll('input')].filter(i => vis(i) && i.placeholder).map(i => i.placeholder).slice(0, 12).join(' ')}`, st.trace].filter(Boolean).join('\n');
  };
  const fail = e => { st.note = e.message; if (e.strange) { st.diag = detail(e.message); st.trace = ''; } };
  const views = () => Object.values(st.lines).sort((a, b) => a.no - b.no).map(lineView);
  const setCuts = (no, cuts, even = false) => { (st.cuts[st.sub] ??= {})[no] = cuts; st.even[no] = even; st.note = ''; save(); sendLines([no]); draw(); };
  const lineBox = L => {
    const n = L.items.length, out = L.items.filter(i => i.gone || i.driver).length;
    const cut = n && !L.bad && !L.gone ? el('input', { value: L.rows.length ? (cutsOf(L).cuts || []).map(c => c.join('-')).join(', ') : '', placeholder: T(`例如 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`, `e.g. 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`), 'aria-label': `${L.no} ${T('切点', 'cut points')}`,
      onchange: e => { const c = C.parseCuts(e.target.value, n); if (c) setCuts(L.no, c); else { e.target.classList.add('bad'); st.note = T(`${L.no} 的切点要从 1 接到 ${n}，中间不能断`, `${L.no}: ranges must run from 1 to ${n} with no gap`); foot(); } } }) : null;
    return el('section', {}, el('h3', {}, L.no, el('span', { className: 'dim' }, T(`${L.total} 单`, `${L.total} orders`) + (out ? T(`，已派 ${out} 单`, `, ${out} assigned`) : n && L.rows.length ? T(`，${L.rows.length} 段`, `, ${L.rows.length} range${L.rows.length === 1 ? '' : 's'}`) : '')), el('button', { className: 'link', onclick: () => read(L.no) }, T('重读', 'Read again'))),
      L.notes.map(w => el('p', { className: 'warn' }, w)),
      L.rows.length > 0 && el('p', { className: 'rows' }, L.rows.map(r => el('span', { title: r.fsa.join(' ') }, el('b', {}, `${r.from}-${r.to}`), r.driver === '?' ? T(' 已派', ' assigned') : r.driver ? ` ${r.driver}` : ''))),
      L.drivers.length > 0 && el('p', { className: 'rows' }, T('已派给', 'Assigned to'), L.drivers.map(d => el('span', {}, el('b', {}, d.id), ` ${d.n}`))),
      cut && (L.how !== 'nb' || st.open === L.no) ? el('div', { className: 'cuts' }, T('切点', 'Cuts'), cut, [1, 2, 3, 4, 5].map(k => el('button', { className: 'mini', title: T(`分 ${k} 段`, `${k} zones`), onclick: () => { st.k[L.no] = k; delete (st.cuts[st.sub] || {})[L.no]; if (!cutsOf(L).cuts) setCuts(L.no, C.evenCuts(n, k), true); else { save(); sendLines([L.no]); draw(); } } }, String(k))))
        : cut && el('button', { className: 'link', onclick: () => { st.open = L.no; draw(); } }, T('改切点', 'Change cuts')),
      L.suspects.length > 0 && el('details', {}, el('summary', {}, T(`${L.suspects.length} 单地址可疑，核对一下`, `${L.suspects.length} addresses look wrong. Check them`)), L.suspects.map(x => el('p', { className: 'dim' }, `${WHY(x.why)}${T('：', ': ')}${x.text}`))));
  };
  const pasteJobs = () => el('input', { className: 'wide', value: '', placeholder: T('网站上点「复制派单表」，点这里 Ctrl + V', 'Press "Copy assign list" on the site, click here, Ctrl + V'), 'aria-label': T('粘贴派单表', 'Paste the assign list'),
    onpaste: e => { e.preventDefault(); const p = C.parseJobs(e.clipboardData.getData('text')); st.note = p && p.jobs.length ? '' : T('这不是派单表。在网站「2 NB 排单」点「复制派单表」', 'This is not the assign list. Press "Copy assign list" on the site'); if (p && p.jobs.length) { st.jobs = p.jobs; st.jobBatch = p.batch; st.src = 'list'; } draw(); } });
  /** 派司机的一行。z：放在「建议派给」里，写第几区，线号标题上有了 */
  const jobRow = (j, z) => { const n = j => j.to - j.from + 1; return el('div', { className: `job ${j.state}`, title: `${j.no} ${j.from}-${j.to}` }, el('span', {}, z ? T(`${z} 区 `, `Zone ${z} `) : '', el('b', {}, z ? `${j.from}-${j.to}` : `${j.no} ${j.from}-${j.to}`), ` ${n(j)}`), j.key ? whoPick(j) : el('span', {}, j.main ? `${j.main} → ` : '', el('b', {}, j.id), ` ${j.name.replace(/大号$/, T('大号', 'main ID'))}`),
        el('button', { className: atWork() || isBig(j) ? '' : 'main', disabled: !!st.busy || !j.id, onclick: () => pick(j) }, j.state === 'picked' ? T('重新勾', 'Tick again') : T('选中', 'Tick')),
        j.state === 'picked' && j.main && st.job?.g && el('div', { className: 'tip' }, T(`选好了 ${n(j)} 单，${gotId(j.id)}。`, `${n(j)} orders selected and ${gotId(j.id)}.`), moveSteps(st.job.g, j.name ? T(`名字是 ${j.name}`, `The name is ${j.name}`) : T('名字和中介报的一样', 'The name is the one the broker sent'))),
        j.state === 'picked' && !j.main && el('p', { className: 'tip' }, putText() || T(`勾好了 ${n(j)} 单，${gotId(j.id)}。点 NB 最下面的「分配司机」，司机号自己填好。`, `${n(j)} orders ticked and ${gotId(j.id)}. Press 「分配司机」 at the bottom of NB. The driver ID fills in by itself.`), T('提示他已有规划号、要新建，点「确定」。', ' If NB says they already have a plan and a new one will be made, press 「确定」.')),
        j.state === 'bad' && el('p', { className: 'warn' }, j.main && st.job?.g?.over ? badMove(st.job.g) : T(`派成了 ${j.got}，应该是 ${j.id}。告诉 Lin`, `Assigned to ${j.got} instead of ${j.id}. Tell Lin`))); };
  /** 刚存好的那条线，每一段建议给谁。表里有的（网站送来的，或者照默认列的）照表；没有的写平常是谁，不替人定 */
  const tipRows = no => {
    const L = st.lines[no], rows = L ? lineView(L).rows : [], own = usual?.lines[`${no}-${rows.length}`];
    return rows.map((r, i) => { const w = own?.[i] || ''; return { r, z: i + 1, j: st.jobs.find(j => j.no === no && !j.main && j.from === r.from && j.to === r.to), usual: /^\d/.test(w) ? `${nameIn(w).replace(/大号$/, T('大号', 'main ID'))} ${w}`.trim() : w && T(`${w}，没有 NB 号`, `${w}, no NB ID`) }; });
  };
  const tipOpen = () => (st.tip && !here.no && st.lines[st.tip] ? tipRows(st.tip).filter(x => !x.r.driver && x.j?.state !== 'ok') : []), inTip = j => tipOpen().some(x => x.j === j);
  /** 平常不是分这么多段：说说平常谁跑这条线 */
  const regulars = no => [...new Set(Object.entries(usual?.lines || {}).filter(([k]) => k.startsWith(`${no}-`)).flatMap(([, l]) => l).filter(Boolean).map(w => nameIn(w).replace(/ ?大号$/, '') || w))].join(T('、', ', '));
  /** 自己的司机一晚上一般只跑一段。别处也写着他，就提醒一句；中介大号本来就有好几段 */
  const twiceOn = j => {
    if (!j.id || !usual || usual.team.includes(j.id) || j.id.length > 5) return ''; const at = (no, r) => `${no} ${r.from}-${r.to}`, me = at(j.no, j);
    return [...new Set([...st.jobs.filter(x => x.id === j.id).map(x => at(x.no, x)), ...Object.values(st.lines).flatMap(L => lineView(L).rows.filter(r => r.driver === j.id).map(r => at(L.no, r)))])].filter(x => x !== me).join(T('、', ', '));
  };
  const tipName = x => (x.j?.id ? `${x.j.name.replace(/大号$/, T('大号', 'main ID'))} ${x.j.id}`.trim() : x.usual || T('还没定', 'not set'));
  const tipLines = no => { const l = tipRows(no); return l.length ? [T('建议派给：', 'Suggested drivers:'), ...l.map(x => el('b', { className: 'give1' }, `${T(`${x.z} 区`, `Zone ${x.z}`)}  ${x.r.from}-${x.r.to} → ${tipName(x)}`))] : ''; };
  const tipBox = () => {
    const open = tipOpen(), no = st.tip; if (!open.length) return null; const none = !usual?.lines[`${no}-${lineView(st.lines[no]).rows.length}`], who = none && regulars(no);
    return el('section', { className: 'advice' }, el('h3', {}, T(`${no} 建议派给`, `Suggested drivers for ${no}`), el('button', { className: 'link', onclick: () => { st.tip = ''; draw(); } }, T('收起', 'Hide'))),
      who && el('p', { className: 'dim' }, T(`平常不这样分段。平常跑这条线的：${who}`, `This split is unusual. Drivers who usually run this line: ${who}`)),
      open.map(x => { const also = x.j && twiceOn(x.j); return x.j ? [jobRow(x.j, x.z), also && el('p', { className: 'warn' }, T(`${tipName(x)} 今晚还有 ${also}，看看是不是重了`, `${tipName(x)} also has ${also} tonight. Check it is not a mistake`))]
        : el('div', { className: 'job' }, el('span', {}, T(`${x.z} 区 `, `Zone ${x.z} `), el('b', {}, `${x.r.from}-${x.r.to}`), ` ${x.r.n}`), el('span', {}, x.usual ? T(`平常是 ${x.usual}`, `Usually ${x.usual}`) : T('还没定，问 Lin', 'Not set. Ask Lin')), linked() && el('p', { className: 'dim' }, T('网站上定了这一段给谁，这里就能点「选中」', 'Once the site has a driver for this range, you can press "Tick" here'))); }), open.some(x => x.j && isBig(x.j)) && bigNote());
  };
  /** 中介还没报司机的，写着大号：先不急着派，回了直接派给他报的人，少转一次 */
  const bigNote = () => el('p', { className: 'dim' }, T('写着「大号」的是中介，先留着，等他们报了司机再派。太晚了才先派到大号，回了再转单。', '"Main ID" means a broker. Leave it until they name a driver. Only when it gets late, assign it to the main ID and transfer after the reply.'));
  const flowBox = (zh, e) => el('label', { className: 'dim' }, el('input', { type: 'checkbox', checked: st.flow || st.run, onchange: e => { st.flow = e.target.checked; st.run = false; try { localStorage.setItem(KEY, JSON.stringify({ ...store(), flow: st.flow })); } catch { /* 下次再勾 */ } draw(); } }), T(zh, e));
  /** 中介报了司机，还在他家大号上的（或者换了人的），单独放在「派司机」上面：点的是另外几个按钮，混在一起容易看错 */
  const moveJobs = () => {
    const go = st.jobs.filter(j => j.main && j.state !== 'ok'); if (!go.length) return null;
    return el('section', { className: 'advice moves' }, el('h3', {}, T('转给子账号', 'Transfer to sub-accounts'), el('span', { className: 'dim' }, T(`还有 ${go.length} 段`, `${go.length} left`))),
      el('p', { className: 'dim' }, T('中介报了司机。点「选中」，再点 NB 的「转单」，看清名字，点两次「确定」。', 'The broker named the drivers. Press "Tick", then 「转单」 in NB, check the name and press 「确定」 twice.')),
      go.length > 1 && flowBox(' 转好一段，自动勾下一段', ' After each one, tick the next by itself'), go.map(j => jobRow(j)));
  };
  const jobBox = () => {
    const moves = st.jobs.some(j => j.main && j.state !== 'ok'), go = st.jobs.filter(j => !j.main && j.state !== 'ok'), big = go.filter(j => !inTip(j) && isBig(j)), done = st.jobs.filter(j => j.state === 'ok');
    return el('section', {}, el('h3', {}, T('2 派司机', '2 Assign drivers'), st.jobs.length > 0 && el('span', { className: 'dim' }, go.length ? T(`还有 ${go.length} 段`, `${go.length} left`) : moves ? T('先把上面的转完', 'Finish the transfers above') : T('都派完了，再「读派单结果」核对一遍', 'All done. Read the assignments to check'))),
      linked() ? !st.jobs.length && el('p', { className: 'dim' }, T('网站上号段填好、司机定了，要派的就自己出现在这里。', 'When the ranges and drivers are set on the site, the list shows up here by itself.')) : [st.src === 'usual' && go.length > 0 && el('p', { className: 'dim' }, T('照默认司机列的。今天谁休息、换了谁，就在这里换。网站上排过的，连上网站，或者把派单表贴在下面。', 'These are the usual drivers. If someone is off today, change it here. If you planned on the site, link it or paste the list below.')), pasteJobs()],
      go.length > 1 && flowBox(' 派好一段，自动勾下一段', ' After each one, tick the next by itself'),
      go.filter(j => !inTip(j) && !isBig(j)).map(j => jobRow(j)), big.length > 0 && bigNote(), big.map(j => jobRow(j)),
      done.length > 0 && el('details', { open: !!st.showDone, ontoggle: e => { st.showDone = e.target.open; } }, el('summary', { className: 'good' }, T(`✓ 派好了 ${done.length} 段`, `✓ ${done.length} done`)), el('p', { className: 'rows' }, done.map(j => el('span', {}, `${j.no} ${j.from}-${j.to} → ${j.id}`)))));
  };
  /** 标签页的标题：做事的时候写做到哪了，人在别的标签页也看得见。空着就换回 NB 自己的 */
  let ours = '', theirs = ''; const tab = t => { if (document.title !== ours) theirs = document.title; if (t || ours) document.title = t || theirs; ours = t; };
  /** 做事的时候盖住 NB，免得鼠标碰到，中间写做到哪了。书签自己的点击不受影响。hands：停下来等人在 NB 里看，就不盖 */
  const veil = el('div', { className: 'veil', hidden: true }), card = el('div', { className: 'card', role: 'status', hidden: true }); root.prepend(veil, card);
  for (const t of ['wheel', 'pointerdown', 'mousedown', 'pointermove', 'mousemove']) veil.addEventListener(t, e => { e.stopPropagation(); if (t === 'wheel') e.preventDefault(); }, { passive: false });
  /** 每次盖住 NB 都给一个「停」。点了以后手上这一步做完就停；3 秒还没停下来，mind 就让它放手 */
  const stopBtn = () => el('button', { disabled: st.stop, onclick: () => { st.stop = true; cover(); } }, st.stop ? T('正在停…', 'Stopping…') : T('停', 'Stop'));
  /** 看门的，每 0.4 秒一次。没在做事，那一层就收掉；做事做了太久没动静，就放手。不管哪里出错，NB 都不会一直被盖着，点得动 */
  const pace = { at: 0 }, calmDown = () => { Object.assign(pace, { text: '', idle: 0, stop: 0, over: 0 }); st.kill = st.slow = false; }; calmDown(); const mind = () => {
    const now = Date.now(), dt = Math.max(0, Math.min(1000, now - pace.at)); pace.at = now; if (!st.busy) { if (!veil.hidden) cover(); return; }
    if (st.hands || document.hidden) return; const text = `${st.busy}${st.step?.i || ''}`; if (text !== pace.text) { pace.text = text; pace.idle = 0; if (st.slow) { st.slow = false; cover(); } } else pace.idle += dt;
    if (st.stop) pace.stop += dt; if (pace.idle > 20000 && !st.slow) { st.slow = true; cover(); } if (pace.stop > 3000 || pace.idle > 120000) { st.kill = true; pace.over += dt; }
    if (pace.over > 20000) { st.busy = st.title = ''; st.step = null; st.kill = false; st.note = T('NB 没反应，先放手了。刷新 NB 页面再来，存过的都在', 'NB did not respond, so the bookmark let go. Reload the NB page. Saved work stays'); draw(); }
  };
  const cover = () => {
    const on = !!st.busy && !st.hands, p = on && st.step, left = p && p.i > 2 ? Math.ceil((Date.now() - p.from) / (p.i - 1) * (p.n - p.i + 1) / 5000) * 5 : 0; veil.hidden = !on; if (st.busy) st.over = null; else calmDown();
    card.hidden = !on && !st.over; card.classList.toggle('over', !on); if (on || !st.over) card.classList.remove('low'); tab(st.busy ? st.title || (p ? `${p.i}/${p.n} ${p.no} · NB` : T('正在做… · NB', 'Working… · NB')) : st.over ? st.over.title : '');
    if (p) card.replaceChildren(el('h2', {}, T('正在读号段', 'Reading ranges')), el('p', { className: 'big' }, el('b', {}, `${p.i} / ${p.n}`), ` ${p.no}`), el('div', { className: 'track' }, el('i', { style: `width:${Math.round((p.i - 0.5) / p.n * 100)}%` })),
      el('p', {}, left ? T(`还剩约 ${left} 秒。`, `About ${left} seconds left. `) : '', T('留在这一页，先别点 NB。', 'Stay on this page and leave NB alone.')), stopBtn());
    else if (on) card.replaceChildren(el('h2', {}, st.busy), el('div', { className: 'track run' }, el('i')), ...(st.slow ? [el('p', {}, T('NB 有点慢。再等等，或者点「停」，过一会儿再来。', 'NB is slow. Wait a little longer, or press "Stop" and try again later.'))] : []), stopBtn());
    else if (st.over) card.replaceChildren(el('h2', {}, st.over.title), el('p', {}, typeof st.over.text === 'function' ? part(st.over.text, '') : st.over.text));
  };
  /** 做完了，中间写一句，过几秒自己收掉。人在别的标签页，就等他切回来再收 */
  const done = (title, text, ms = 6000) => {
    const o = st.over = { title, text }, shut = () => setTimeout(() => { if (st.over === o) { st.over = null; cover(); } }, ms);
    if (document.hidden) document.addEventListener('visibilitychange', shut, { once: true }); else shut();
  };
  const footEl = el('footer');
  /** st.fine：只是说一声，不是出错，不用提醒的颜色 */
  const foot = good => {
    footEl.replaceChildren(st.busy || st.note, ...(st.diag && st.note && !st.busy ? [el('button', { onclick: e => copy(st.diag, e.currentTarget, SENT()) }, T('复制出错细节', 'Copy details'))] : []));
    footEl.className = st.busy || good ? 'busy' : !st.note ? '' : st.note === st.fine ? 'calm' : 'warn'; cover();
  };
  /** 读好几条、几条没排、几条有问题 */
  const tally = v => { const wait = v.filter(l => l.todo).length, good = v.filter(l => !l.todo && l.rows.length).length, bad = v.length - wait - good;
    return [(good > 0 || !wait) && T(`读好 ${good} 条`, `${good} line${good === 1 ? '' : 's'} ready`), wait > 0 && T(`${wait} 条还没排`, `${wait} not scheduled yet`), bad > 0 && T(`${bad} 条有问题`, `${bad} with problems`)].filter(Boolean).join(T('，', ', ')); };
  /** 三种表自己复制。连着网站时收在最下面，没送到才用 */
  const copyBtn = (zh, e, text, main) => el('button', { className: main ? 'main' : '', disabled: !st.totals.length || !!st.busy, onclick: ev => copy(text(), ev.currentTarget) }, T(zh, e));
  const copyTotals = () => copyBtn('复制单量', 'Copy volumes', () => { const v = views().filter(l => l.rows.length || l.drivers.length); return [C.totalsText(st.batch, st.totals, VER), ...(v.length ? [rangesOf(v)] : [])].join('\n'); }), copyRanges = () => copyBtn('复制号段表', 'Copy ranges', () => rangesOf(views()), true), copyBoard = () => copyBtn('复制派单结果', 'Copy assignments', () => C.boardText(st.batch, st.board.lines, st.board.totals, VER), true);
  const byHand = good => el('details', { open: !!st.hand, ontoggle: e => { st.hand = e.target.open; } }, el('summary', {}, T('网站没收到？自己复制', 'Nothing on the site? Copy it yourself')), el('div', { className: 'bar' }, copyTotals(), good > 0 && copyRanges(), !!st.board && copyBoard()), pasteJobs());
  let mini = false, still = false;
  /** 按住标题能拖开：笔记本屏幕小，面板会挡住 NB 左边的「排单」。位置记在本机。面板往上长，标题顶出屏幕就往下挪，不然拖不回来 */
  const inside = () => { const b = box.getBoundingClientRect(); if (b.top < 0) box.style.bottom = `${Math.max(0, innerHeight - b.height - 8)}px`; };
  const place = p => { box.style.left = `${Math.max(0, Math.min(p[0], innerWidth - 120))}px`; box.style.bottom = `${Math.max(0, Math.min(p[1], innerHeight - 60))}px`; };
  const drag = e => {
    if (e.button || e.target.closest('button')) return; const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = r.bottom - e.clientY; let at = null; e.preventDefault();
    st.drag = true; const move = m => { at = [m.clientX - x, innerHeight - m.clientY - y]; place(at); };
    const up = () => { st.drag = false; removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); if (at) try { localStorage.setItem(KEY, JSON.stringify({ ...store(), pos: at })); } catch { /* 下次回原位 */ } };
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
  };
  if (Array.isArray(store().pos)) place(store().pos);
  /** 画面板的一块。NB 正在换页面时读不到东西，那一块先空着，别的照画；torn 记着有没画出来的，过一会儿再画 */
  let torn = false; const part = (f, or = null) => { try { return f(); } catch { torn = true; return or; } };
  /** 面板重画。画不出来也要走到 foot：盖着 NB 的那层是它收的。2026-12-30 前这里一出错，那层就一直盖着，要刷新整页 */
  function draw(show) { try { torn = false; paint(show); st.key = torn ? '' : keyNow(); } catch { st.key = ''; try { foot(); } catch { /* 下一次再画 */ } } }
  /** 还没读出号段、也没派完的线 */
  const waiting = v => st.totals.map(l => l.no).filter(no => no !== here.no && no !== saving?.no && !lineGone(no) && !v.some(l => l.no === no && !l.todo) && !part(() => strays(no)));
  /** show：刚勾好、刚要人挑，把那一块滚到看得见的地方 */
  function paint(show) {
    const old = root.activeElement, at = old?.matches('input:not([type=checkbox])') && [old.getAttribute('aria-label'), old.value, old.selectionStart, old.selectionEnd];
    const y = box.querySelector('.body')?.scrollTop || 0, v = views(), sum = st.totals.reduce((a, l) => a + l.total, 0), wait = v.filter(l => l.todo), good = v.filter(l => !l.todo && l.rows.length).length, plain = wait.filter(l => !l.scheduled && l.notes.length < 2 && !l.suspects.length), over = st.totals.length > 0 && !st.busy && (orderPanel() ? (st.gone = goneLines().size === st.totals.length) : st.gone || (!!st.board && st.board.lines.length > 0 && st.board.done === st.board.all));
    // 正在排一条线：只留这一条的，面板小一点，少挡 NB。别的点一下再展开
    const on = link.shown = linked(), solo = !!here.no && here.more !== here.no, rest = (suggest(v), over) || !orderPanel() ? [] : waiting(v);
    box.classList.toggle('mini-box', mini);
    box.replaceChildren(el('header', { title: T('按住能拖开', 'Drag to move'), onpointerdown: drag }, el('b', {}, T('NB 排线助手', 'NB helper')), el('span', { className: 'dim' }, VER),
      el('button', { onclick: () => { en = !en; try { localStorage.setItem(KEY, JSON.stringify({ ...store(), lang: en ? 'en' : 'zh' })); } catch { /* 存不了就只在本页有效 */ } draw(); } }, en ? '中文' : 'EN'), el('button', { onclick: () => { mini = !mini; draw(); } }, mini ? T('展开', 'Open') : T('收起', 'Hide'))),
      ...(mini ? [] : [el('div', { className: 'body' },
        st.news && el('p', { className: st.news.old ? 'warn' : 'tip' }, st.news.old ? T(`这个书签太旧了，读出来的可能不对，先别用。去`, 'This bookmark is too old and may read NB wrongly. Stop using it and get the new one from the ') : T(`有新书签 ${st.news.v}：${st.news.zh}。这个还能用，有空去`, `New bookmark ${st.news.v}: ${st.news.en}. This one still works. When you have time, get it from the `),
          el('a', { href: SITE_URL, target: '_blank', rel: 'noopener' }, T('排线网站', 'dispatch site')), T('「书签和链接」换', ', "Bookmark, links"')),
        linkBox(),
        solo ? null : el('div', { className: 'bar' }, !on && copyTotals(), el('span', { className: 'dim' }, st.totals.length ? T(`${st.totals.length} 条线，${sum} 单，${st.batch}`, `${st.totals.length} lines, ${sum} orders, ${st.batch}`) : ''), !st.totals.length && el('button', { onclick: async () => { st.note = ''; try { await showArea(); } catch (e) { st.note = e.message; } look(); draw(); } }, T('再找一次', 'Look again'))),
        stale() && el('p', { className: 'warn' }, here.no ? T('NB 说后台数据有更新。先把这条做完、存好，再点下一条时书签会替你刷新', 'NB says there is newer data. Finish and save this line first. The bookmark refreshes NB when you go on to the next one') : T('NB 上的是旧数据。点下面任何一个按钮，书签会先替你刷新', 'NB shows old data. Press any button below and the bookmark refreshes it first')),
        part(hereBox, el('p', { className: 'dim' }, T('等 NB 加载完…', 'Waiting for NB to load…'))), solo ? null : [part(tipBox), part(moveJobs), rest.length > 0 && todoBox(rest, rest.every(no => wait.some(l => l.no === no))),
        el('div', { className: 'bar' }, st.busy ? stopBtn() : el('button', { onclick: () => read() }, T('读号段', 'Read ranges')),
          !on && good > 0 && !st.busy && copyRanges(),
          el('span', { className: 'dim' }, v.length ? tally(v) : over ? T('都派完了，用下面的「读派单结果」', 'Everything is assigned. Use "Read assignments" below') : T('存好的线会自己记下。NB 刷新过，再点一次书签就补上', 'Saved lines are read by themselves. After a reload of NB, click the bookmark again'))),
        st.saw && !v.length ? el('p', { className: 'dim' }, T(`已记下 ${Object.keys(st.cuts[st.sub] || {}).join('、')} 的分区`, `Zones saved for ${Object.keys(st.cuts[st.sub] || {}).join(', ')}`)) : null,
        /*AUTO_BOX*/part(jobBox), part(strayBox), el('section', {}, el('h3', {}, T('3 核对', '3 Final check')), el('div', { className: 'bar' }, !on && st.board && !st.busy ? copyBoard() : null,
          el('button', { className: over && !st.board ? 'main' : '', disabled: !!st.busy || !st.totals.length, onclick: () => readBoard() }, st.board ? T('重读', 'Read again') : T('读派单结果', 'Read assignments')),
          el('span', { className: 'dim' }, st.board ? T(`${st.board.lines.length} 条线，已派 ${st.board.done} / ${st.board.all} 单${st.board.sent ? `，其中 ${st.board.sent} 单已经不在司机名下，多半送掉了` : ''}`, `${st.board.lines.length} lines, ${st.board.done} of ${st.board.all} orders assigned${st.board.sent ? `. ${st.board.sent} are no longer on any driver, probably delivered` : ''}`) : T('全部派完再点：谁跑哪段、多少单，对一遍', 'Press this when everything is assigned. It checks every driver, range and count')))),
        part(moveBox), v.filter(l => !plain.includes(l)).map(l => part(() => lineBox(l))), on && byHand(good)])]), footEl);
    foot(); inside(); const b = box.querySelector('.body'); if (b) b.scrollTop = y; fillWho();
    // 正在打字时面板重画了：光标留着。切点那一格打到一半还没记下，字也留着；别的格子以记下的为准
    const n = at && [...box.querySelectorAll('input')].find(i => i.getAttribute('aria-label') === at[0]); if (n && !n.disabled) { if (n.closest('.cuts') && n.value !== at[1]) n.value = at[1]; still = true; n.focus({ preventScroll: true }); still = false; n.setSelectionRange(at[2], at[3]); }
    if (show === true) box.querySelector('.job.picked, .on, .ask, .here')?.scrollIntoView({ block: 'nearest' });
  }
  /*POINT*/
  /*AUTO*/
  // 又点了新版书签，这一份就不再管事，画在地图上的也收掉
  const turn = () => {
    if (!host.isConnected) { clearInterval(tick); try { outline(''); } catch { /* 地图没了 */ } return; } link.at = Date.now();
    try { follow(); } catch { /* NB 正在换页面 */ } try { capture(); watch(); fillWho(); savedLine(); seeLine(); } catch { /* 页面还在加载 */ } part(glance); beat();
  }, tick = setInterval(turn, 2500);
  document.addEventListener('click', e => {
    if (!host.isConnected) return; if (!e.composedPath().includes(host)) { if (/^\s*分配司机\s*$/.test(e.target.closest?.('button,[class*=assign-btn]')?.textContent || e.target.textContent)) part(adopt); soon(); }
    const b = e.target.closest?.('button'), t = b?.innerText.trim(); if (!b) return;
    // 点「确认并入库」的那一刻是最终的号段，抢在页面处理之前记下
    try { if (isSave(b)) capture(); if (isSave(b) || t === '应用路径') onSave(); else if (t === '结束排单并清空') savedLine(true); else if (/^(排单|应用此结果|区域框选|新建|加选)$/.test(t)) here.saved = ''; if (/^(开始排单|应用此结果|关闭)$/.test(t)) here.hush = t === '关闭' ? 0 : Date.now() + (t === '开始排单' ? 60000 : 5000); } catch { /* 下一轮再记 */ }
    if (!e.composedPath().includes(host)) for (const ms of [400, 1500]) setTimeout(() => { try { seeLine(); } catch { /* NB 正在换页面 */ } }, ms);
    if (/^(开始排单|应用此结果)$/.test(t)) st.tried = Date.now();
    if (t === '刷新') st.fresh = Date.now(); else if (/^(确认派单|确定|确定撤销)$/.test(t)) { st.given = Date.now(); if (st.job) st.job.sent = st.given; }
    if (/^(确定|取消|Confirm|Cancel)$/.test(t) && st.job?.g && /转单|Quick Transfer/.test(b.closest(WIN)?.innerText || '')) tapped(t, b.closest(WIN));
  }, true);
  document.addEventListener('pointerdown', e => { if (st.owe && !e.composedPath().includes(host)) navigator.clipboard?.writeText(st.owe).then(() => { st.owe = ''; st.copied = true; if (!st.busy) draw(); }, () => { /* 提示里写着让人自己打 */ }); }, true);
  // 看看有没有新版。只读两个数和一句话，不拿代码
  fetch(NEWS_URL).then(r => r.json()).then(j => { if (j.n > BUILD) { st.news = { old: j.min > BUILD, v: String(j.v).slice(0, 12), zh: String(j.zh).slice(0, 60), en: String(j.en).slice(0, 120) }; draw(); } }).catch(() => { /* 看不到就算了 */ });
  fetch(WHO_URL).then(r => r.json()).then(j => { if (j.lines && j.who && Array.isArray(j.team)) { usual = j; draw(); } }).catch(() => { /* 没有默认的，就等网站的派单表 */ });
  look(); st.note = st.totals.length ? '' : st.note; draw(); beat(); setTimeout(() => { part(glance); beat(); }, 600); setTimeout(reach, 3500);
  watchOrder();
  window.__nbHelper = { version: VER, toggle: () => { mini = false; look(); part(again); draw(); }, state: st, read, readBoard, views };
})();
