/*
 * 书签「NB 排线助手」：在 NB「路径规划」页面里读每条线的单量、号段、已派司机，复制去排线网站；
 * 派司机、转单时照网站的派单表把一段单勾好，「分配司机」「确认派单」「转单」「确定」由人点。
 * 「复制派单结果」只看「司机」面板，把谁拿了哪段、多少单带去网站。
 * 「转几单给别人」：在一个司机名下把 30-50 这样的几单勾好，转也由人点（helper/move.js）。
 * 不排单、不派单、不点「重置」「清除排单」。会点的只有：切「区域」「司机」、展开线路、「查看路线」、勾单，
 * 看完一条后收尾的「结束排单并清空」「清空」，还有派过司机以后再读时先点一次「刷新」。
 * 开始前先确认 NB 里没有没做完的东西，有就不动。
 */
(() => {
  const VER = __VERSION__, BUILD = __BUILD__, K_DEFAULT = __K__, ZONES_URL = __ZONES_URL__, NEWS_URL = __NEWS_URL__, SITE_URL = __SITE_URL__, C = NBCore, KEY = 'nbh_v1';
  if (window.__nbHelper && window.__nbHelper.version === VER) { window.__nbHelper.toggle(); return; }
  document.querySelector('#nb-helper')?.remove();
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  let en = store().lang === 'en';
  const T = (zh, e) => (en ? e : zh);
  const S = ms => new Promise(r => setTimeout(r, ms))/*SIDE_STEP*/, vis = e => !!e && e.getClientRects().length > 0;
  const need = (v, m) => { if (!v) throw m instanceof Error ? m : new Error(m); return v; };
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await S(250); } return null; };
  const btn = (t, root = document) => [...root.querySelectorAll('button')].find(b => b.innerText.trim() === t && vis(b) && !b.disabled);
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
  const NO_PANEL = () => T('没看到「区域」面板。先打开 NB 的「路径规划」，选好批次，右边切到「区域」', 'The 「区域」 (zone) panel is not open. In NB open 「路径规划」, pick the batch, then switch the right side to 「区域」');
  const NO_YOW = () => T('这个批次里没有渥太华（YOW）的单。看看批次选对了没有，或者等单进来，点 NB 的「刷新」', 'This batch has no Ottawa (YOW) orders. Check the batch, or wait for the orders and press 「刷新」 (refresh) in NB');
  const props = () => need(orderPanel(), NO_PANEL()).props;
  const sub = () => need(props().subBatchList.find(b => /^YOWSBT/.test(b.subBatchNo)), NO_YOW());
  const route = no => need(sub().routes.find(r => String(r.routeNo) === no), T('找不到 ', 'Cannot find ') + no);
  const heads = () => [...document.querySelectorAll('.el-collapse-item__header')], head = no => heads().find(h => h.innerText.trim().startsWith(no));
  const opened = h => h.classList.contains('is-active');
  /** 线头写着「总 / 没派 / 已派」，整条派完写「已全部规划」 */
  const counts = h => (h.innerText.match(/(\d+)\s*\/\s*(\d+)\s*\/\s*(\d+)/) || []).slice(1).map(Number), allGone = h => /已全部规划/.test(h.innerText);
  /** 右边的「区域」「司机」页签 */
  const sideTab = re => [...document.querySelectorAll('main *')].filter(e => e.textContent.length < 12 && re.test(e.textContent.trim()) && vis(e) && e.getBoundingClientRect().x > innerWidth * 0.6).pop();
  const picked = () => { const m = document.querySelector('main')?.innerText.match(/已选[:：]\s*([\d,]+)/); return m ? +m[1].replace(/,/g, '') : 0; };
  /** 先看页面主体：选批次的窗口关掉后可能还藏在页面里，里面列着别的批次 */
  const batchNo = () => { const re = /(?:FIRST|SECOND|THIRD|FOURTH|FIFTH)20\d{10}(?!\d)/; return ((document.querySelector('main')?.innerText || '').match(re) || document.body.textContent.match(re) || [''])[0]; };
  const fsa = o => (o.postalCode || '').replace(/\s/g, '').slice(0, 3).toUpperCase();
  const dist = (a, b) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
  const suspects = os => os.filter(o => {
    if (/\btest\b/i.test(o.address || '') || !o.coord) return true;
    const same = os.filter(q => q !== o && q.coord && fsa(q) === fsa(o));
    return same.length >= 4 && Math.min(...same.map(q => dist(q.coord, o.coord))) > 3;
  }).map(o => [o.id, o.address, o.postalCode].filter(Boolean).join(' | '));
  /** 司机那一项是什么格式 NB 没说明：不管是数字、文字还是对象，找得到 YOW 的 NB 号就用号，找不到写 ? */
  const driverId = v => {
    if (v === null || v === undefined || v === '') return '';
    let s = ''; try { s = typeof v === 'object' ? JSON.stringify(v) : String(v); } catch { /* 循环引用 */ }
    return (s.match(/(?<!\d)(900\d{2}(?:\d{3})?|30880)(?!\d)/) || [])[1] || '?' + (typeof v === 'object' ? '' : s.slice(0, 20));
  };
  const showArea = async () => {
    if (!orderPanel()) {
      sideTab(/^区\s*域$/)?.click();
      need(await until(orderPanel, 6000), NO_PANEL()); await S(1200);
    }
    for (const h of heads()) if (/^\s*(?!YOW)[A-Za-z]+\d{6,}/.test(h.innerText) && opened(h)) { h.click(); await S(400); }
    const y = need(heads().find(h => /^\s*YOWSBT/.test(h.innerText)), NO_YOW()); if (!opened(y)) { y.click(); await S(1200); }
  };
  const popup = () => [...document.querySelectorAll('.el-dialog,.el-message-box')].some(vis);
  /** 有没做完的东西就不碰 */
  const guard = () => {
    if (popup()) throw new Error(T('NB 里有弹窗开着，处理完再读', 'NB has a dialog open. Finish it first'));
    if (btn('结束排单并清空') || btn('退出框选')) throw new Error(T('NB 还在排单状态。确认这条线已经点过「确认并入库」，再点 NB 的「结束排单并清空」→「确定清空」，回来再读。已入库的不会丢', 'NB is still in scheduling mode. Make sure you pressed 「确认并入库」 for this line, then press 「结束排单并清空」 → 「确定清空」 in NB and read again. Saved results stay'));
    if (picked()) throw new Error(T(`NB 里勾着 ${picked()} 单，做完或点 NB 的「清空」再读`, `${picked()} orders are ticked in NB. Finish, or press 「清空」 in NB, then read again`));
  };
  /** 看完一条线，把「查看路线」带出来的状态收掉 */
  const settle = async () => {
    /*SIDE_HOLD*/const f = btn('结束排单并清空'); if (f) { f.click(); (await until(() => btn('确定清空'), 4000))?.click(); await S(1500); }
    if (picked()) { btn('清空')?.click(); await S(800); }
  };

  /* ---- 派过司机以后：派掉的单不在「区域」里了，只有「司机」面板看得到 ---- */
  const started = () => st.jobs.length > 0 || heads().some(h => /^\s*33\d{3}/.test(h.innerText) && (allGone(h) || counts(h).slice(1).filter(Boolean).length === 2)) || sub().routes.some(r => (r.orders || []).some(o => get(props().orderDriverMap, o.id)));
  /** 点 NB 的「刷新」，等线头的数字回来。刚刷新时会先写 0 / 0 / 0 */
  const freshen = async () => {
    const ready = no => { const h = head(no); if (!h) return false; const [t, a, b] = counts(h); return opened(h) || allGone(h) || (t > 0 && t === a + b); }, nos = st.totals.map(l => l.no);
    need(btn('刷新'), T('没看到 NB 的「刷新」', 'Cannot find 「刷新」 (refresh) in NB')).click();
    await S(5000); await until(() => !orderPanel() || heads().some(h => /^\s*YOWSBT/.test(h.innerText)), 10000); await showArea();
    await until(() => nos.every(ready), 15000); await S(500);
  };
  /** 每条线谁拿了几单。人是分批加载的，读到够数为止；面板打不开返回 null */
  const readDrivers = async enough => {
    sideTab(/^司\s*机$/)?.click();
    const list = () => findPart('DriverPanel')?.props.driversBySubBatch || [];
    if (!(await until(() => list().length, 15000))) return null;
    let got = []; for (let i = 0; i < 10; i++) { got = C.tallyDrivers(list()); if (enough(got)) break; await S(1500); }
    return got;
  };

  /* ---- 区域名一刷新就没了，所以面板开着时随时记下来 ---- */
  /** 存分区的按钮。NB 在 12/25 把「应用区域排单」改名成「确认并入库」，两个都认 */
  const isSave = b => /^(应用区域排单|确认并入库)$/.test(b?.innerText.trim() || '');
  const zonesOnScreen = () => {
    const b = [...document.querySelectorAll('button')].find(x => isSave(x) && vis(x) && !x.closest('.el-message-box,.el-dialog')); if (!b) return null;
    let p = b; while (p && !/区域顺序/.test(p.innerText)) p = p.parentElement; if (!p) return null;
    const z = [...p.innerText.replace(/\s+/g, ' ').matchAll(/(区域 \d+|330\d\d-\d ?NB|未分组)\s*(?:改名)?\s*(\d+) 单\s*(?:号段|序号)?\s*(\d+)\s*[–\-—]\s*(\d+)/g)].filter(m => m[1] !== '未分组' && +m[2]).map(m => ({ name: m[1], from: +m[3], to: +m[4] }));
    const named = [...new Set(z.map(m => (m.name.match(/^330\d\d/) || [])[0]).filter(Boolean))], act = heads().filter(h => /^\s*330\d\d/.test(h.innerText) && opened(h));
    const no = named.length === 1 ? named[0] : !named.length && act.length === 1 ? act[0].innerText.trim().slice(0, 5) : '';
    if (!no || !z.length) return null;
    z.sort((a, c) => a.from - c.from); const cuts = z.map(m => [m.from, m.to]);
    return C.cutsFit(cuts, cuts[cuts.length - 1][1]) ? { no, cuts } : null;
  };
  const capture = () => {
    if (st.busy) return;
    const z = zonesOnScreen(), sb = z && (orderPanel() ? sub().subBatchNo : st.sub); if (!z || !sb) return;
    st.sub = st.sub || sb;
    if (JSON.stringify((st.cuts[sb] || {})[z.no]) !== JSON.stringify(z.cuts)) { (st.cuts[sb] ??= {})[z.no] = z.cuts; st.even[z.no] = false; save();/*SIDE_SAW*/ st.saw = z.no; draw(); }
  };

  /* ---- 分区图：和排线网站用同一份 ---- */
  let zoneMap = null;
  const loadZones = async () => { if (zoneMap) return; try { const c = new AbortController(); setTimeout(() => c.abort(), 8000); zoneMap = (await (await fetch(ZONES_URL, { signal: c.signal })).json()).templates; } catch { /* 没有图就不推、不核对位置 */ } };
  const labelsOf = (no, k, os) => { const t = zoneMap?.[`${no}-${k}`]; return t ? os.map(o => (o.coord ? t.findIndex(s => s.rings.some(r => C.inRing(o.coord.x, o.coord.y, r))) + 1 : 0)) : null; };

  /** 展开一条线，等它的单子加载出来 */
  const openLine = async no => {
    for (const h of heads()) if (/^\s*33\d{3}/.test(h.innerText) && !h.innerText.trim().startsWith(no) && opened(h)) { h.click(); await S(150); }
    const h = need(head(no), T(no + ' 不在列表里', no + ' is not in the list')); if (!opened(h)) h.click();
    const os = await until(() => { const o = route(no).orders; return o && o.length ? o : null; }, 8000);
    if (os) { h.scrollIntoView({ block: 'start' }); await S(400); }
    return { h, os };
  };
  /** 点「查看路线」拿排单号。页面会先留着上一条线的号，等到这条线自己的单都有号了才算数 */
  const stopsOf = async (no, h, os, count) => {
    for (let i = 0; i < 2; i++) {
      need(btn('查看路线', h.closest('.el-collapse-item')), T(no + ' 没有「查看路线」', no + ' has no 「查看路线」')).click();
      if (await until(() => { const m = props().sortedCoordsMap; return os.filter(o => has(m, o.id)).length === count; }, 9000)) { await S(500); const m = props().sortedCoordsMap; return new Map(os.filter(o => has(m, o.id)).map(o => [o.id, get(m, o.id) + 1])); }
    }
    return null;
  };

  const readLine = async no => {
    const q = route(no), L = { no, total: q.orderCount || 0, scheduled: 0, gone: 0, items: [], xy: [], num: null, drivers: [], warn: [], suspects: [], bad: false, todo: false };
    const keep = list => { L.xy = list; L.items = list.map(({ coord, ...i }) => i); return L; }, jobs = st.jobs.filter(j => j.no === no && j.got && st.jobBatch === st.batch);
    // 整条派完的，NB 不再给号，也没有「查看路线」
    if (allGone(need(head(no), T(no + ' 不在列表里', no + ' is not in the list')))) { L.gone = L.scheduled = L.total; return keep(C.withGone([], L.total, jobs)); }
    const { h, os } = await openLine(no);
    if (!os) { L.warn.push(T('单子没加载出来，再读一次这条线', 'Orders did not load. Read this line again')); return L; }
    L.suspects = suspects(os);
    if ((q.virtualRoutes || []).length) L.warn.push(T(`有 ${q.virtualRoutes.length} 条虚拟路线，先在 NB 撤掉`, `${q.virtualRoutes.length} virtual routes. Revoke them in NB first`));
    if (os.length > L.total) L.warn.push(T(`总数 ${L.total}，却看到 ${os.length} 单`, `Total ${L.total}, but ${os.length} orders are visible`));
    // 派掉的单刷新后不在列表里，少的就是它们
    const mine = os.filter(o => has(props().storedOrders, o.id)), rest = os.length - mine.length; L.gone = Math.max(0, L.total - os.length); L.scheduled = mine.length + L.gone; L.todo = rest > L.scheduled; // 大半还没排，就算没排
    if (rest) L.warn.push(L.scheduled ? T(`还有 ${rest} 单没排`, `${rest} orders not scheduled`) : T('还没排', 'Not scheduled yet'));
    if (!mine.length) return L.gone ? keep(C.withGone([], L.gone, jobs)) : L;
    const stops = await stopsOf(no, h, os, mine.length);
    if (!stops) { L.warn.push(T('排单号没读出来，再读一次这条线', 'Could not read the stop numbers. Read this line again')); return L; }
    const d = props().orderDriverMap, list = mine.map(o => ({ n: stops.get(o.id), driver: driverId(get(d, o.id)), fsa: fsa(o), coord: o.coord })).sort((a, b) => a.n - b.n);
    const c = C.checkNumbers(list.map(i => i.n), L.scheduled, L.gone); L.num = stops;
    if (c.ok) return keep(C.withGone(list, L.scheduled, jobs));
    L.bad = true; L.warn.push([L.gone && c.miss.length !== L.gone ? T(`号码对不上，派掉 ${L.gone} 单，却空了 ${c.miss.length} 个号`, `Numbers do not add up. ${L.gone} orders are assigned but ${c.miss.length} numbers are missing`) : T('号码不连续', 'Numbers are not continuous'),
      !L.gone && c.miss.length && T('缺 ', 'missing ') + c.miss.slice(0, 8).join(', '), c.dup.length && T('重复 ', 'repeated ') + c.dup.slice(0, 8).join(', ')].filter(Boolean).join(T('，', ', ')));
    return keep(list);
  };

  /** 切点从哪来：nb 记下的或手填的；even 没有图、先均分的；driver 每段都派了人；map 按位置推的；'' 不知道 */
  const cutsOf = L => {
    const n = L.items.length, k = st.k[L.no] || K_DEFAULT[L.no] || 1, saved = (st.cuts[st.sub] || {})[L.no];
    if (!n || L.bad) return { cuts: null, how: '' };
    if (C.cutsFit(saved, n) && !L.clash) return { cuts: saved, how: st.even[L.no] ? 'even' : 'nb' };
    // 派掉的单没有位置，按规划号推。clash：圈完又重排过，记下的切点是旧的；都派完了，就照真派的分
    if (L.gone || L.clash) { const p = L.plan, c = p && (L.clash && p.every(r => r.id) ? p.map(r => [r.from, r.to]) : C.planCuts(p, k, labelsOf(L.no, k, L.xy))); return { cuts: c || null, how: !c ? '' : L.clash ? 'driver' : 'plan' }; }
    if (k === 1) return { cuts: [[1, n]], how: 'nb' };
    const runs = []; L.items.forEach((x, i) => { if (!i || x.driver !== L.items[i - 1].driver) runs.push([i + 1, i + 1]); else runs[runs.length - 1][1] = i + 1; });
    if (runs.length === k && L.items.every(x => x.driver)) return { cuts: runs, how: 'driver' };
    const lab = labelsOf(L.no, k, L.xy), g = lab && C.inferCuts(lab, k);
    return g && g.match >= 0.8 ? { cuts: g.cuts, how: 'map' } : { cuts: null, how: '' };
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
    const { cuts, how } = cutsOf(L), soft = how === 'plan', rows = cuts || (L.gone && L.items.length && !L.bad) ? C.rowsOf(L.no, L.items, cuts || [], cuts && !soft ? [] : (L.plan || []).map(r => r.from), soft) : [], notes = [...L.warn], guess = T('切点是按位置推的，看一眼 NB 地图', 'Cut points are worked out from the map. Check them in NB');
    if (how === 'map' || (soft && cuts.length > L.plan.length)) notes.push(guess);
    if (how === 'even') notes.push(T('切点是均分的，不是 NB 里圈的。对着 NB 地图改成真的', 'Cut points are an even split, not the zones drawn in NB. Check the NB map and fix them'));
    if (!cuts && L.items.length && !L.bad && !L.gone) notes.push(T('不知道从哪切，在下面填切点', 'Cut points unknown. Type them below'));
    const w = wrongPlace(L, cuts); if (w) notes.push(w);
    return { ...L, rows, how, notes, note: notes.filter(x => !soft || x !== guess).join(T('；', '; ')) };
  };

  /* ---- 状态：本机只存号段切点，不存地址、单号、司机 ---- */
  const st = { cuts: store().cuts || {}, even: {}, k: {}, lines: {}, sub: '', batch: '', totals: [], note: '', busy: '', stop: false, saw: '', jobs: [], jobBatch: '', job: null, board: null, mv: { id: '', span: '', to: '', state: '', ask: null, left: null, got: null, log: [] }, fresh: performance.timeOrigin, sent: 0, owe: '', diag: '', trace: '', news: null, flow: !!store().flow };
  const save = () => {
    for (const old of Object.keys(st.cuts).sort().slice(0, -4)) delete st.cuts[old];
    try { localStorage.setItem(KEY, JSON.stringify({ ...store(), cuts: st.cuts, lang: en ? 'en' : 'zh' })); } catch { /* 存不了就只在本页有效 */ }
  };
  /** 人在 NB 换了批次，面板跟着换。不然「复制单量」带走的是上一批的数 */
  const follow = () => {
    if (st.busy) return; const b = batchNo(), key = () => JSON.stringify([st.batch, st.totals, st.note, orderPanel() && goneLines().size]), was = st.key ?? key();
    if (b && st.batch && b !== st.batch) {
      if (st.sub) st.old = { batch: st.batch, sub: st.sub }; st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); Object.assign(st.mv, { state: '', ask: null, left: null, log: [] });
      Object.assign(st, { fresh: Date.now(), gone: false, batch: b, sub: '', totals: [], lines: {}, board: null, saw: '', job: null }); st.sys = st.note = orderPanel() ? T('换了批次，等 NB 加载完', 'Batch changed. Waiting for NB to load') : T('换了批次。点「再找一次」看新批次的单量', 'Batch changed. Press "Look again" for the new volumes');
    }
    const y = orderPanel()?.props.subBatchList.find(x => /^YOWSBT/.test(x.subBatchNo));
    // NB 先换批次号，单子晚几秒才换；这时看到的还是上一批的
    if (orderPanel() && !(st.old && b !== st.old.batch && y?.subBatchNo === st.old.sub)) {
      const had = st.totals, keep = st.note === st.sys ? '' : st.note; if (!look() && !keep) st.sys = st.note; else st.note = keep;
      if (!st.totals.length && had.length) { st.totals = had; st.note = keep; } // NB 正在刷新，数字一会儿就回来
    }
    st.key = key(); if (st.key !== was) draw();
  };
  const look = () => { try { const s = sub(); if (s.subBatchNo !== st.sub) { st.lines = {}; st.board = null; st.sub = s.subBatchNo; } st.batch = batchNo() || s.subBatchNo; st.totals = s.routes.filter(r => r.orderCount).map(r => ({ no: String(r.routeNo), total: r.orderCount })).sort((a, b) => a.no - b.no); return true; } catch (e) { st.totals = []; st.note = e.message; return false; } };
  /** NB 里勾着的正好是书签刚勾的那一段，可以放心收掉 */
  const mine = () => { if (!st.job) return false; const ids = new Set(st.job.ids); try { return [...props().checkedOrderIds].every(i => ids.has(i)); } catch { return false; } };
  /** 人点完「确认派单」的结果，看 NB 给这几单记的是谁 */
  const result = () => {
    const j = st.job && st.jobs.find(x => x.state === 'picked'); if (!j) return false;
    if (j.main) { const s = st.job.g && landed(st.job.g); if (!s) return false; j.state = s; j.got = st.job.g.who; return true; }
    const d = props().orderDriverMap, got = [...new Set(st.job.ids.map(i => driverId(get(d, i))))]; if (got.length !== 1 || !got[0]) return false;
    j.state = got[0] === j.id || got[0].startsWith('?') ? 'ok' : 'bad'; j.got = got[0].startsWith('?') ? '' : got[0]; return true;
  };
  /** 收掉书签自己勾的。面板也不能再写「勾好了」：一单没勾时点「分配司机」，NB 会选中全部 */
  const release = async () => {
    /*SIDE_WAIT*/try { result(); moved(); } catch { /* 面板没开着，看不了 */ }
    if (popup()) return; // 窗口还开着，人正在派这一段，等派完
    if (st.job?.plan) await unpick(st.job); else if (mine()) await settle();
    st.job = null; st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); if (st.mv.state === 'picked') st.mv.state = '';
  };

  /*MOVE*/
  /* ---- 派司机：照派单表勾好一段，剩下的人点 ---- */
  const pick = async job => {
    if (st.busy) return; if (job.main) return pickMove(job);
    st.note = st.diag = ''; st.busy = T(`正在勾 ${job.no} 的 ${job.from}-${job.to}，先别动 NB`, `Ticking ${job.no} ${job.from}-${job.to}. Do not touch NB`); draw();
    let opening = false;
    try {
      await putId(job.id); await release(); guard(); await showArea(); look();
      need(!st.jobBatch || !st.batch || st.jobBatch === st.batch, T(`派单表是 ${st.jobBatch} 的，NB 现在开着 ${st.batch}`, `The list is for ${st.jobBatch}, but NB shows ${st.batch}`));
      need(!allGone(need(head(job.no), T(job.no + ' 不在列表里', job.no + ' is not in the list'))), T(`${job.no} 整条都派完了。点「读号段」核对一遍`, `All of ${job.no} is assigned. Press "Read ranges" to check`));
      opening = true; const { h, os } = await openLine(job.no); need(os, T('单子没加载出来，再点一次', 'Orders did not load. Try again'));
      const count = os.filter(o => has(props().storedOrders, o.id)).length, stops = need(await stopsOf(job.no, h, os, count), T('排单号没读出来，再点一次', 'Could not read the stop numbers. Try again'));
      const want = os.filter(o => stops.get(o.id) >= job.from && stops.get(o.id) <= job.to), ids = new Set(want.map(o => o.id)), d = props().orderDriverMap;
      need(ids.size === job.to - job.from + 1, T(`NB 里 ${job.from}-${job.to} 只剩 ${ids.size} 单，派掉了或者号段变过。先「读号段」，贴回网站，再复制派单表`, `NB has only ${ids.size} orders left in ${job.from}-${job.to}. They were assigned, or the ranges changed. Read the ranges again, paste them on the site, then copy the list again`));
      // 单数一样，号也可能换过：有人重排过这条线，照旧号段勾会勾到别的区
      const was = st.lines[job.no]?.num, moved = was ? want.filter(o => was.has(o.id) && was.get(o.id) !== stops.get(o.id)).length : 0;
      need(!moved, T(`这段有 ${moved} 单的号和「读号段」时不一样，这条线重排过。先「读号段」，贴回网站，再复制派单表`, `${moved} orders here have a different number than when the ranges were read, so the line was scheduled again. Read the ranges again, paste them on the site, then copy the list again`));
      const taken = want.filter(o => get(d, o.id));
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
    }
    st.busy = ''; draw(true);
  };
  /** 人点完「确认派单」「转单」，这里自己看结果 */
  const watch = () => {
    if (st.busy) return; const j = st.jobs.find(x => x.state === 'picked');
    if (result()) { st.note = st.diag = ''; draw(); if (st.flow && j.state === 'ok') goNext(j); } else if (moved()) draw();
  };
  /** 勾了「派好一段，自动勾下一段」：等 NB 的窗口都关了，接着勾表里下一段还没派的。出了错就停在那里 */
  const goNext = async j => {
    const i = st.jobs.indexOf(j), n = [...st.jobs.slice(i + 1), ...st.jobs.slice(0, i)].find(x => !x.state); if (!n) return;
    await until(() => !popup(), 20000); await S(1000); if (st.flow && !st.busy && !popup() && st.jobs.includes(n) && !st.jobs.some(x => x.state === 'picked')) pick(n);
  };

  const read = async only => {
    if (st.busy) return; st.note = st.diag = ''; st.stop = false; st.busy = T('准备…', 'Starting…'); draw();
    let touched = false;
    try {
      await release(); guard(); await showArea(); guard(); if (!look()) throw new Error(st.note);
      if (started()) { st.busy = T('派过司机了，先让 NB 刷新一下，别动 NB', 'Drivers were assigned, so NB refreshes first. Do not touch NB'); draw(); await freshen(); if (!look()) throw new Error(st.note); }
      if (!only && st.totals.length && goneLines().size === st.totals.length) { st.lines = {}; await board(); st.busy = ''; draw(); return; } // 整批都派完了，切点没用了，直接看谁拿了哪段
      const [list] = await Promise.all([only ? [only] : st.totals.map(l => l.no), loadZones()]);
      for (const [i, no] of list.entries()) {
        if (st.stop) { st.note = T('停了。没读到的线点「读号段」再读', 'Stopped. Press "Read ranges" for the rest'); break; }
        st.busy = T(`正在读 ${no}（${i + 1}/${list.length}），先别动 NB`, `Reading ${no} (${i + 1}/${list.length}). Do not touch NB`); draw();
        if (touched) await settle(); touched = true;
        try { st.lines[no] = await readLine(no);/*SIDE_LINE*/ } catch (e) {/*SIDE_STOP*/ st.lines[no] = { no, total: route(no).orderCount || 0, scheduled: 0, gone: 0, items: [], xy: [], drivers: [], suspects: [], warn: [e.message] }; }
      }
      // 有单派掉了：谁拿了几单，去「司机」面板看
      const out = list.map(no => st.lines[no]).filter(L => L && L.items.some(i => i.gone || i.driver.startsWith('?'))), due = L => L.items.filter(i => i.driver).length;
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
      if (list.length && list.every(no => st.lines[no]?.todo)) st.note = T(`${only ? only + ' ' : '这个批次'}在 NB 里还没排，没有号段可读。圈好区、点「确认并入库」，看到「已入库」再读。已经排过的，看看批次选对没有`, `${only || 'This batch'} is not scheduled in NB yet, so there is nothing to read. Draw the zones, press 「确认并入库」 (save) and wait for 「已入库」 (saved). If you did schedule it, check the batch`);
    } catch (e) { st.note = e.message; }
    if (touched/*SIDE_LEFT*/) { await settle().catch(() => {}); if (picked()) st.note = T(`NB 里还勾着 ${picked()} 单，派单前先点 NB 的「清空」`, `${picked()} orders are still ticked in NB. Press 「清空」 in NB before assigning`); }
    st.busy = ''; draw();
  };

  /** 写着「已全部规划」的线 */
  const goneLines = () => new Map(st.totals.filter(l => head(l.no) && allGone(head(l.no))).map(l => [l.no, l.total]));
  /** NB 给每单都留着整条线的号，所以派掉的是谁、从哪号到哪号，能直接写上，不用按单数猜。对不上就返回 false，走老办法 */
  const byNumber = (L, b) => {
    if (!b || b.loose || L.bad) return false;
    // 号还在「区域」里没派的，不会又在谁名下：那是先单独派掉的几单飞单，号自己从 1 起。整条线只排到总数减去它们
    const free = L.items.filter(i => !i.gone && !i.driver), off = b.rows.filter(r => r.id && free.some(i => i.n >= r.from && i.n <= r.to)), extra = [...b.extra, ...off], stray = extra.reduce((a, r) => a + r.n, 0);
    if (off.some(r => r.n > 40)) { L.bad = true; L.warn.push(T('派掉一部分以后又重排过，剩下的号从 1 另起，和派掉的撞了，号段不能用。这条线直接在 NB 里派，派完点「读派单结果」', 'This line was scheduled again after part of it was assigned, so the numbers start from 1 again and overlap. Do not use the ranges. Assign it in NB, then press "Read assignments"')); return true; }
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
    if (st.busy) return; st.note = ''; st.board = null; st.busy = T('正在看「司机」面板，先别动 NB', 'Reading the 「司机」 (drivers) panel. Do not touch NB'); draw();
    try {
      await release(); guard(); await showArea(); if (!look()) throw new Error(st.note);
      await freshen(); if (!look()) throw new Error(st.note); // 不刷新，「司机」面板可能还是派单以前的
      await board();
    } catch (e) { st.note = e.message; }
    st.busy = ''; draw();
  };
  const board = async () => {
      st.busy = T('正在看「司机」面板，先别动 NB', 'Reading the 「司机」 (drivers) panel. Do not touch NB'); draw();
      const full = goneLines(), all = st.totals.reduce((a, l) => a + l.total, 0), sum = b => b.reduce((a, l) => a + [...l.rows, ...l.extra].reduce((s, r) => s + (r.id ? r.n : 0), 0), 0);
      sideTab(/^司\s*机$/)?.click();
      need(await until(() => panelList().length, 15000), T('「司机」面板没读到。过一会儿再点一次', 'Could not read the 「司机」 (drivers) panel. Try again in a moment'));
      // 人是分批加载的：读到够数，或者连着几次不再变多
      let n = -1, same = 0; for (let i = 0; i < 12; i++) { const m = sum(C.boardOf(panelList())); if (m === all) { n = m; break; } same = m === n ? same + 1 : 0; n = m; if (same >= 3) break; await S(1500); }
      need(n > 0, T('NB 里还没有派给任何人', 'Nothing is assigned in NB yet'));
      const b = C.boardOf(panelList(), full), whole = st.totals.filter(l => full.has(l.no)), open = b.filter(l => !full.has(l.no)), totals = st.totals.map(l => ({ ...l, full: full.has(l.no) }));
      // 整条派完的线按总数算；送掉的单已经不在谁名下了
      st.board = { lines: b, totals, all, done: whole.reduce((a, l) => a + l.total, 0) + sum(open), sent: whole.reduce((a, l) => a + l.total, 0) - sum(C.boardOf(panelList()).filter(l => full.has(l.no))) };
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
    e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e;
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
  const SENT = () => T('已复制，发给 Lin', 'Copied. Send it to Lin'), detail = msg => {
    const keys = (o, re) => Object.keys(o || {}).filter(k => re.test(k)).join(' '), of = c => (c ? `有，${keys(c.props, /./)} | ${keys(c.vnode.props, /^on[A-Z]/)}` : '没开');
    const saved = orderPanel()?.props.storedOrders, hs = heads().filter(h => /^\s*33\d{3}/.test(h.innerText)), on = hs.find(opened)?.closest('.el-collapse-item');
    return [`NB 排线助手 ${VER} 出错细节`, msg, `批次 ${batchNo()}，窗口 ${innerWidth}x${innerHeight}，${(navigator.userAgent.match(/Chrome\/\d+/) || [''])[0]}`, `司机面板：${of(findPart('DriverPanel'))}`, `区域面板：${of(orderPanel())}`,
      hs.length && `线头：${hs.map(h => (h.innerText.match(/33\d{3}|\d+\s*\/\s*\d+\s*\/\s*\d+|已全部规划/g) || []).join(' ')).join('，')}`, saved && `存过的单：${Object.prototype.toString.call(saved).slice(8, -1)} ${saved?.size ?? Object.keys(saved || {}).length}`, on && `开着的线有按钮：${[...new Set([...on.querySelectorAll('button')].map(b => b.innerText.trim()).filter(x => /^[\u4e00-\u9fff]{2,6}$/.test(x)))].join(' ')}`, st.trace].filter(Boolean).join('\n');
  };
  const fail = e => { st.note = e.message; if (e.strange) { st.diag = detail(e.message); st.trace = ''; } };
  const views = () => Object.values(st.lines).sort((a, b) => a.no - b.no).map(lineView);
  const setCuts = (no, cuts, even = false) => { (st.cuts[st.sub] ??= {})[no] = cuts; st.even[no] = even; st.note = ''; save(); draw(); };
  const lineBox = L => {
    const n = L.items.length, done = L.rows.filter(r => r.driver && !r.driver.startsWith('?')).length, out = L.items.filter(i => i.gone).length;
    const cut = n && !L.bad && !L.gone ? el('input', { value: L.rows.length ? (cutsOf(L).cuts || []).map(c => c.join('-')).join(', ') : '', placeholder: T(`例如 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`, `e.g. 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`), 'aria-label': `${L.no} ${T('切点', 'cut points')}`,
      onchange: e => { const c = C.parseCuts(e.target.value, n); if (c) setCuts(L.no, c); else { e.target.classList.add('bad'); st.note = T(`${L.no} 的切点要从 1 接到 ${n}，中间不能断`, `${L.no}: ranges must run from 1 to ${n} with no gap`); foot(); } } }) : null;
    return el('section', {}, el('h3', {}, L.no, el('span', { className: 'dim' }, T(`${L.total} 单`, `${L.total} orders`) + (out ? T(`，已派 ${out} 单`, `, ${out} assigned`) : n ? T(`，${L.rows.length} 段，已派 ${done}`, `, ${L.rows.length} ranges, ${done} assigned`) : '')), el('button', { className: 'link', onclick: () => read(L.no) }, T('重读', 'Read again'))),
      L.notes.map(w => el('p', { className: 'warn' }, w)),
      L.rows.length > 0 && el('p', { className: 'rows' }, L.rows.map(r => el('span', { title: r.fsa.join(' ') }, el('b', {}, `${r.from}-${r.to}`), r.driver === '?' ? T(' 已派', ' assigned') : r.driver ? ` ${r.driver}` : ''))),
      L.drivers.length > 0 && el('p', { className: 'rows' }, T('已派给', 'Assigned to'), L.drivers.map(d => el('span', {}, el('b', {}, d.id), ` ${d.n}`))),
      cut && (L.how !== 'nb' || st.open === L.no) ? el('div', { className: 'cuts' }, T('切点', 'Cuts'), cut, [1, 2, 3, 4, 5].map(k => el('button', { className: 'mini', title: T(`分 ${k} 段`, `${k} zones`), onclick: () => { st.k[L.no] = k; delete (st.cuts[st.sub] || {})[L.no]; if (!cutsOf(L).cuts) setCuts(L.no, C.evenCuts(n, k), true); else { save(); draw(); } } }, String(k))))
        : cut && el('button', { className: 'link', onclick: () => { st.open = L.no; draw(); } }, T('改切点', 'Change cuts')),
      L.suspects.length > 0 && el('details', {}, el('summary', {}, T(`${L.suspects.length} 单地址可疑，核对一下`, `${L.suspects.length} addresses look wrong. Check them`)), L.suspects.map(x => el('p', { className: 'dim' }, x))));
  };
  /** 还没排的线不一条一条列，并成一块。排好一条，点它的号单独读 */
  const todoBox = ls => el('section', {}, el('h3', {}, T(`还没排的 ${ls.length} 条`, `${ls.length} not scheduled yet`)), el('div', { className: 'bar' }, ls.map(l => el('button', { className: 'mini', disabled: !!st.busy, onclick: () => read(l.no) }, l.no))),
    el('p', { className: 'dim' }, T('圈好区、点过「确认并入库」，点线号只读那一条。', 'After 「确认并入库」 (save), press a number to read just that line. '), el('button', { className: 'link', onclick: e => copy(detail('线排过了，还说没排'), e.currentTarget, SENT()) }, T('排过了还在这里？复制细节发给 Lin', 'Already scheduled? Copy details for Lin'))));
  const jobBox = () => {
    const go = st.jobs.filter(j => j.state !== 'ok'), done = st.jobs.filter(j => j.state === 'ok'), n = j => j.to - j.from + 1;
    return el('section', {}, el('h3', {}, T('派司机', 'Assign drivers'), st.jobs.length > 0 && el('span', { className: 'dim' }, go.length ? T(`还有 ${go.length} 段`, `${go.length} left`) : T('都派完了，再「读派单结果」核对一遍', 'All done. Read the assignments to check'))),
      el('input', { className: 'wide', value: '', placeholder: T('网站上点「复制派单表」，点这里 Ctrl + V', 'Press "Copy assign list" on the site, click here, Ctrl + V'), 'aria-label': T('粘贴派单表', 'Paste the assign list'),
        onpaste: e => { e.preventDefault(); const p = C.parseJobs(e.clipboardData.getData('text')); st.note = p && p.jobs.length ? '' : T('这不是派单表。在网站「2 NB 排单」点「复制派单表」', 'This is not the assign list. Press "Copy assign list" on the site'); if (p && p.jobs.length) { st.jobs = p.jobs; st.jobBatch = p.batch; } draw(); } }),
      go.length > 1 && el('label', { className: 'dim' }, el('input', { type: 'checkbox', checked: st.flow, onchange: e => { st.flow = e.target.checked; try { localStorage.setItem(KEY, JSON.stringify({ ...store(), flow: st.flow })); } catch { /* 下次再勾 */ } } }), T(' 派好一段，自动勾下一段', ' After each one, tick the next by itself')),
      go.map(j => el('div', { className: `job ${j.state}` }, el('span', {}, el('b', {}, `${j.no} ${j.from}-${j.to}`), ` ${n(j)}`), el('span', {}, j.main ? T('转单 → ', 'transfer → ') : '', el('b', {}, j.id), ` ${j.name}`),
        el('button', { className: j.state === 'picked' ? '' : 'main', disabled: !!st.busy, onclick: () => pick(j) }, j.state === 'picked' ? T('重新勾', 'Tick again') : T('选中', 'Tick')),
        j.state === 'picked' && j.main && st.job?.g && el('div', { className: 'tip' }, T(`选好了 ${n(j)} 单，${gotId(j.id)}。`, `${n(j)} orders selected and ${gotId(j.id)}.`), moveSteps(st.job.g, j.name ? T(`名字是 ${j.name}`, `The name is ${j.name}`) : T('名字和中介报的一样', 'The name is the one the broker sent'))),
        j.state === 'picked' && !j.main && /大号$/.test(j.name) && el('p', { className: 'tip' }, T(`勾好了 ${n(j)} 单，${gotId(j.id)}。点 NB 最下面的「分配司机」，粘贴。写着 ${n(j)} 单、号是 ${j.id}（${j.name}），就点「确认派单」。提示他已有规划号、要新建，点「确定」。`, `${n(j)} orders ticked and ${gotId(j.id)}. Press 「分配司机」 at the bottom of NB and paste. If it says ${n(j)} orders and ID ${j.id} (broker main ID), press 「确认派单」. If NB says they already have a plan and a new one will be made, press 「确定」.`)),
        j.state === 'picked' && !j.main && !/大号$/.test(j.name) && el('p', { className: 'tip' }, T(`勾好了 ${n(j)} 单，${gotId(j.id)}。点 NB 最下面的「分配司机」，粘贴。窗口里写着 ${n(j)} 单、${j.name ? `名字是 ${j.name} ` : '名字和中介报的一样'}才点「确认派单」。提示他已有规划号、要新建，点「确定」。子批次号空着。`, `${n(j)} orders ticked and ${gotId(j.id)}. Press 「分配司机」 at the bottom of NB and paste. Press 「确认派单」 only if the window says ${n(j)} orders and the name ${j.name ? `is ${j.name}` : 'matches what the broker sent'}. If NB says they already have a plan and a new one will be made, press 「确定」. Leave the sub-batch empty.`)),
        j.state === 'bad' && el('p', { className: 'warn' }, j.main && st.job?.g?.over ? badMove(st.job.g) : T(`派成了 ${j.got}，应该是 ${j.id}。告诉 Lin`, `Assigned to ${j.got} instead of ${j.id}. Tell Lin`)))),
      done.length > 0 && el('details', { open: !!st.showDone, ontoggle: e => { st.showDone = e.target.open; } }, el('summary', { className: 'good' }, T(`✓ 派好了 ${done.length} 段`, `✓ ${done.length} done`)), el('p', { className: 'rows' }, done.map(j => el('span', {}, `${j.no} ${j.from}-${j.to} → ${j.id}`)))));
  };
  const footEl = el('footer');
  const foot = good => {
    footEl.replaceChildren(st.busy || st.note, ...(st.diag && st.note && !st.busy ? [el('button', { onclick: e => copy(st.diag, e.currentTarget, SENT()) }, T('复制出错细节', 'Copy details'))] : []));
    footEl.className = st.busy || good ? 'busy' : st.note ? 'warn' : '';
  };
  let mini = false, still = false;
  /** 按住标题能拖开：笔记本屏幕小，面板会挡住 NB 左边的「排单」。位置记在本机 */
  const place = p => { box.style.left = `${Math.max(0, Math.min(p[0], innerWidth - 120))}px`; box.style.bottom = `${Math.max(0, Math.min(p[1], innerHeight - 60))}px`; };
  const drag = e => {
    if (e.button || e.target.closest('button')) return; const r = box.getBoundingClientRect(), x = e.clientX - r.left, y = r.bottom - e.clientY; let at = null; e.preventDefault();
    const move = m => { at = [m.clientX - x, innerHeight - m.clientY - y]; place(at); };
    const up = () => { removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); if (at) try { localStorage.setItem(KEY, JSON.stringify({ ...store(), pos: at })); } catch { /* 下次回原位 */ } };
    addEventListener('pointermove', move, true); addEventListener('pointerup', up, true);
  };
  if (Array.isArray(store().pos)) place(store().pos);
  /** show：刚勾好、刚要人挑，把那一块滚到看得见的地方 */
  function draw(show) {
    const old = root.activeElement, at = old?.matches('input:not([type=checkbox])') && [old.getAttribute('aria-label'), old.value, old.selectionStart, old.selectionEnd];
    const y = box.querySelector('.body')?.scrollTop || 0, v = views(), sum = st.totals.reduce((a, l) => a + l.total, 0), wait = v.filter(l => l.todo), good = v.filter(l => !l.todo && l.rows.length).length, bad = v.length - wait.length - good, plain = wait.filter(l => !l.scheduled && l.notes.length < 2 && !l.suspects.length), over = st.totals.length > 0 && !st.busy && (orderPanel() ? (st.gone = goneLines().size === st.totals.length) : st.gone || (!!st.board && st.board.lines.length > 0 && st.board.done === st.board.all));
    box.classList.toggle('mini-box', mini);
    box.replaceChildren(el('header', { title: T('按住能拖开', 'Drag to move'), onpointerdown: drag }, el('b', {}, T('NB 排线助手', 'NB helper')), el('span', { className: 'dim' }, VER),
      el('button', { onclick: () => { en = !en; save(); draw(); } }, en ? '中文' : 'EN'), el('button', { onclick: () => { mini = !mini; draw(); } }, mini ? T('展开', 'Open') : T('收起', 'Hide'))),
      ...(mini ? [] : [el('div', { className: 'body' },
        st.news && el('p', { className: st.news.old ? 'warn' : 'tip' }, st.news.old ? T(`这个书签太旧了，读出来的可能不对，先别用。去`, 'This bookmark is too old and may read NB wrongly. Stop using it and get the new one from the ') : T(`有新书签 ${st.news.v}：${st.news.zh}。这个还能用，有空去`, `New bookmark ${st.news.v}: ${st.news.en}. This one still works. When you have time, get it from the `),
          el('a', { href: SITE_URL, target: '_blank', rel: 'noopener' }, T('排线网站', 'dispatch site')), T('「书签和链接」换', ', "Bookmark, links"')),
        el('div', { className: 'bar' }, el('button', { className: 'main', disabled: !st.totals.length, onclick: e => copy(C.totalsText(st.batch, st.totals, VER), e.currentTarget) }, T('复制单量', 'Copy volumes')),
          el('span', { className: 'dim' }, st.totals.length ? T(`${st.totals.length} 条线，${sum} 单，${st.batch}`, `${st.totals.length} lines, ${sum} orders, ${st.batch}`) : ''), !st.totals.length && el('button', { onclick: async () => { st.note = ''; try { await showArea(); } catch (e) { st.note = e.message; } look(); draw(); } }, T('再找一次', 'Look again'))),
        el('div', { className: 'bar' }, st.busy ? el('button', { onclick: () => { st.stop = true; } }, T('停', 'Stop')) : el('button', { className: good || over ? '' : 'main', onclick: () => read() }, T('读号段', 'Read ranges')),
          good > 0 && !st.busy && el('button', { className: 'main', onclick: e => copy(C.rangesText(st.batch, v, VER)/*SIDE_PLAN*/, e.currentTarget) }, T('复制号段表', 'Copy ranges')),
          el('span', { className: 'dim' }, v.length ? [(good > 0 || !wait.length) && T(`读好 ${good} 条`, `${good} line${good === 1 ? '' : 's'} ready`), wait.length > 0 && T(`${wait.length} 条还没排`, `${wait.length} not scheduled yet`), bad > 0 && T(`${bad} 条有问题`, `${bad} with problems`)].filter(Boolean).join(T('，', ', ')) : over ? T('都派完了，用下面的「读派单结果」', 'Everything is assigned. Use "Read assignments" below') : T('排完、圈完区再读，一两分钟', 'After zones are done. Takes a minute or two'))),
        el('div', { className: 'bar' }, st.board && !st.busy ? el('button', { className: 'main', onclick: e => copy(C.boardText(st.batch, st.board.lines, st.board.totals, VER), e.currentTarget) }, T('复制派单结果', 'Copy assignments')) : null,
          el('button', { className: over && !st.board ? 'main' : '', disabled: !!st.busy || !st.totals.length, onclick: () => readBoard() }, st.board ? T('重读', 'Read again') : T('读派单结果', 'Read assignments')),
          el('span', { className: 'dim' }, st.board ? T(`${st.board.lines.length} 条线，已派 ${st.board.done} / ${st.board.all} 单${st.board.sent ? `，其中 ${st.board.sent} 单已经不在司机名下，多半送掉了` : ''}`, `${st.board.lines.length} lines, ${st.board.done} of ${st.board.all} orders assigned${st.board.sent ? `. ${st.board.sent} are no longer on any driver, probably delivered` : ''}`) : T('派完再读，谁跑哪段、多少单一次带走', 'After assigning. Takes every driver, range and count'))),
        st.saw && !v.length ? el('p', { className: 'dim' }, T(`已记下 ${Object.keys(st.cuts[st.sub] || {}).join('、')} 的分区`, `Zones saved for ${Object.keys(st.cuts[st.sub] || {}).join(', ')}`)) : null,
        !v.length && !st.busy && !over && !st.board && orderPanel() ? el('p', { className: 'hint' }, T('圈区、改名时让这个面板一直开着，它会记下每个区的号段。别刷新 NB。', 'Keep this panel open while you draw and rename zones. It saves each range. Do not refresh NB.')) : null,
        /*AUTO_BOX*/jobBox(), moveBox(), v.filter(l => !plain.includes(l)).map(lineBox), plain.length > 0 && todoBox(plain))]), footEl);
    foot(); const b = box.querySelector('.body'); if (b) b.scrollTop = y; fillWho();
    // 正在打字时面板重画了：光标留着。切点那一格打到一半还没记下，字也留着；别的格子以记下的为准
    const n = at && [...box.querySelectorAll('input')].find(i => i.getAttribute('aria-label') === at[0]); if (n && !n.disabled) { if (n.closest('.cuts') && n.value !== at[1]) n.value = at[1]; still = true; n.focus({ preventScroll: true }); still = false; n.setSelectionRange(at[2], at[3]); }
    if (show === true) box.querySelector('.job.picked, .on, .ask')?.scrollIntoView({ block: 'nearest' });
  }
  /*AUTO*/
  setInterval(() => { try { follow(); } catch { /* NB 正在换页面 */ } try { capture(); watch(); fillWho(); } catch { /* 页面还在加载 */ } }, 2500);
  document.addEventListener('click', e => {
    const b = e.target.closest?.('button'), t = b?.innerText.trim(); if (!b) return;
    // 点「确认并入库」的那一刻是最终的号段，抢在页面处理之前记下
    try { if (isSave(b)) capture(); } catch { /* 下一轮再记 */ }
    if (t === '刷新') st.fresh = Date.now();
    if (t === '确定' && st.job?.g && /转单/.test(b.closest('.el-dialog,.el-message-box')?.innerText || '')) { st.sent = Date.now(); setTimeout(() => { if (!st.busy) draw(); }, 0); }
  }, true);
  document.addEventListener('pointerdown', e => { if (st.owe && !e.composedPath().includes(host)) navigator.clipboard?.writeText(st.owe).then(() => { st.owe = ''; st.copied = true; if (!st.busy) draw(); }, () => { /* 提示里写着让人自己打 */ }); }, true);
  // 看看有没有新版。只读两个数和一句话，不拿代码
  fetch(NEWS_URL).then(r => r.json()).then(j => { if (j.n > BUILD) { st.news = { old: j.min > BUILD, v: String(j.v).slice(0, 12), zh: String(j.zh).slice(0, 60), en: String(j.en).slice(0, 120) }; draw(); } }).catch(() => { /* 看不到就算了 */ });
  look(); st.note = st.totals.length ? '' : st.note; draw();
  window.__nbHelper = { version: VER, toggle: () => { mini = !mini; look(); draw(); }, state: st, read, readBoard, views };
})();
