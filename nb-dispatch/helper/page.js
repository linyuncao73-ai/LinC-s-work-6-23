/*
 * 书签「NB 排线助手」：在 NB「路径规划」页面里读每条线的单量、号段、已派司机，复制去排线网站；
 * 派司机时照网站的派单表把一段单勾好，「分配司机」和「确认派单」由人点。
 * 不排单、不派单、不点「刷新」「重置」「清除排单」。会点的只有：切到「区域」、展开线路、「查看路线」、勾单，
 * 以及看完一条后收尾的「结束排单并清空」「清空」——开始前先确认 NB 里没有没做完的东西，有就不动。
 */
(() => {
  const VER = __VERSION__, K_DEFAULT = __K__, ZONES_URL = __ZONES_URL__, C = NBCore, KEY = 'nbh_v1';
  if (window.__nbHelper && window.__nbHelper.version === VER) { window.__nbHelper.toggle(); return; }
  document.querySelector('#nb-helper')?.remove();
  const store = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch { return {}; } };
  let en = store().lang === 'en';
  const T = (zh, e) => (en ? e : zh);
  const S = ms => new Promise(r => setTimeout(r, ms)), vis = e => !!e && e.getClientRects().length > 0;
  const need = (v, m) => { if (!v) throw new Error(m); return v; };
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await S(250); } return null; };
  const btn = (t, root = document) => [...root.querySelectorAll('button')].find(b => b.innerText.trim() === t && vis(b) && !b.disabled);
  const get = (m, k) => (m instanceof Map ? m.get(k) : (m || {})[k]), has = (m, k) => (m instanceof Map || m instanceof Set ? m.has(k) : k in (m || {}));

  /* ---- NB 页面 ---- */
  const orderPanel = () => {
    const app = document.querySelector('#app')?.__vue_app__; if (!app) return null;
    const seen = new Set(); let hit = null;
    const walk = (v, d) => {
      if (hit || !v || typeof v !== 'object' || d > 400 || seen.has(v)) return; seen.add(v);
      if (v.component) { if ((v.component.type.__name || v.component.type.name) === 'OrderPanel') { hit = v.component; return; } walk(v.component.subTree, d + 1); }
      if (Array.isArray(v.children)) v.children.forEach(x => walk(x, d + 1));
      if (v.suspense) walk(v.suspense.activeBranch, d + 1);
    };
    walk(app._container._vnode, 0); return hit;
  };
  const NO_PANEL = () => T('没看到「区域」面板。先打开 NB 的「路径规划」，选好批次，右边切到「区域」', 'The 「区域」 (zone) panel is not open. In NB open 「路径规划」, pick the batch, then switch the right side to 「区域」');
  const props = () => need(orderPanel(), NO_PANEL()).props;
  const sub = () => need(props().subBatchList.find(b => /^YOWSBT/.test(b.subBatchNo)), T('没找到 YOW 的子批次，批次选对了吗', 'No YOW sub-batch here. Is this the right batch?'));
  const route = no => need(sub().routes.find(r => String(r.routeNo) === no), T('找不到 ', 'Cannot find ') + no);
  const heads = () => [...document.querySelectorAll('.el-collapse-item__header')], head = no => heads().find(h => h.innerText.trim().startsWith(no));
  const opened = h => h.classList.contains('is-active');
  const picked = () => { const m = document.querySelector('main')?.innerText.match(/已选[:：]\s*([\d,]+)/); return m ? +m[1].replace(/,/g, '') : 0; };
  const batchNo = () => (document.body.textContent.match(/(?:FIRST|SECOND|THIRD|FOURTH|FIFTH)20\d{10}(?!\d)/) || [''])[0];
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
      [...document.querySelectorAll('main *')].filter(e => /^区\s*域$/.test((e.innerText || '').trim()) && vis(e) && e.getBoundingClientRect().x > innerWidth * 0.6).pop()?.click();
      need(await until(orderPanel, 6000), NO_PANEL()); await S(1200);
    }
    for (const h of heads()) if (/^\s*(?!YOW)[A-Za-z]+\d{6,}/.test(h.innerText) && opened(h)) { h.click(); await S(400); }
    const y = need(heads().find(h => /^\s*YOWSBT/.test(h.innerText)), T('没找到 YOW 的子批次', 'No YOW sub-batch')); if (!opened(y)) { y.click(); await S(1200); }
  };
  /** 有没做完的东西就不碰 */
  const guard = () => {
    if ([...document.querySelectorAll('.el-dialog,.el-message-box')].some(vis)) throw new Error(T('NB 里有弹窗开着，处理完再读', 'NB has a dialog open. Finish it first'));
    if (btn('结束排单并清空') || btn('退出框选')) throw new Error(T('NB 还在排单状态。确认这条线已经点过「应用区域排单」，再点 NB 的「结束排单并清空」→「确定清空」，回来再读。已入库的不会丢', 'NB is still in scheduling mode. Make sure you pressed 「应用区域排单」 for this line, then press 「结束排单并清空」 → 「确定清空」 in NB and read again. Saved results stay'));
    if (picked()) throw new Error(T(`NB 里勾着 ${picked()} 单，做完或点 NB 的「清空」再读`, `${picked()} orders are ticked in NB. Finish, or press 「清空」 in NB, then read again`));
  };
  /** 看完一条线，把「查看路线」带出来的状态收掉 */
  const settle = async () => {
    const f = btn('结束排单并清空'); if (f) { f.click(); (await until(() => btn('确定清空'), 4000))?.click(); await S(1500); }
    if (picked()) { btn('清空')?.click(); await S(800); }
  };

  /* ---- 区域名一刷新就没了，所以面板开着时随时记下来 ---- */
  const zonesOnScreen = () => {
    const b = [...document.querySelectorAll('button')].find(x => x.innerText.trim() === '应用区域排单' && vis(x)); if (!b) return null;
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
    if (JSON.stringify((st.cuts[sb] || {})[z.no]) !== JSON.stringify(z.cuts)) { (st.cuts[sb] ??= {})[z.no] = z.cuts; save(); st.saw = z.no; draw(); }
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
    const q = route(no), L = { no, total: q.orderCount || 0, scheduled: 0, items: [], xy: [], warn: [], suspects: [], bad: false }, { h, os } = await openLine(no);
    if (!os) { L.warn.push(T('单子没加载出来，再读一次这条线', 'Orders did not load. Read this line again')); return L; }
    L.suspects = suspects(os);
    if ((q.virtualRoutes || []).length) L.warn.push(T(`有 ${q.virtualRoutes.length} 条虚拟路线，先在 NB 撤掉`, `${q.virtualRoutes.length} virtual routes. Revoke them in NB first`));
    if (os.length !== L.total) L.warn.push(T(`总数 ${L.total}，能看到 ${os.length} 单`, `Total ${L.total}, but only ${os.length} orders are visible`));
    const mine = os.filter(o => has(props().storedOrders, o.id)); L.scheduled = mine.length;
    if (!mine.length) { L.warn.push(T('还没排', 'Not scheduled yet')); return L; }
    const stops = await stopsOf(no, h, os, mine.length);
    if (!stops) { L.warn.push(T('排单号没读出来，再读一次这条线', 'Could not read the stop numbers. Read this line again')); return L; }
    const d = props().orderDriverMap, list = mine.map(o => ({ n: stops.get(o.id), driver: driverId(get(d, o.id)), fsa: fsa(o), coord: o.coord })).sort((a, b) => a.n - b.n);
    L.items = list.map(({ n, driver, fsa: f }) => ({ n, driver, fsa: f })); L.xy = list;
    const c = C.checkNumbers(list.map(i => i.n));
    if (!c.ok) { L.bad = true; L.warn.push([T('号码不连续', 'Numbers are not continuous'), c.miss.length && T('缺 ', 'missing ') + c.miss.slice(0, 8).join(', '), c.dup.length && T('重复 ', 'repeated ') + c.dup.slice(0, 8).join(', ')].filter(Boolean).join(T('，', ', '))); }
    if (mine.length < os.length) L.warn.push(T(`还有 ${os.length - mine.length} 单没排`, `${os.length - mine.length} orders not scheduled`));
    return L;
  };

  /** 切点从哪来：nb 记下的或手填的；driver 每段都派了人；map 按位置推的；even 均分的；'' 不知道 */
  const cutsOf = L => {
    const n = L.items.length, k = st.k[L.no] || K_DEFAULT[L.no] || 1, saved = (st.cuts[st.sub] || {})[L.no];
    if (!n || L.bad) return { cuts: null, how: '' };
    if (C.cutsFit(saved, n)) return { cuts: saved, how: 'nb' };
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
  const lineView = L => {
    const { cuts, how } = cutsOf(L), rows = cuts ? C.rowsOf(L.no, L.items, cuts) : [], notes = [...L.warn];
    if (how === 'map') notes.push(T('切点是按位置推的，看一眼 NB 地图', 'Cut points are worked out from the map. Check them in NB'));
    if (how === 'even') notes.push(T('切点是均分的', 'Cut points are an even split'));
    if (!cuts && L.items.length && !L.bad) notes.push(T('不知道从哪切，在下面填切点', 'Cut points unknown. Type them below'));
    const w = wrongPlace(L, cuts); if (w) notes.push(w);
    return { ...L, rows, how, notes, note: notes.join(T('；', '; ')) };
  };

  /* ---- 状态：本机只存号段切点，不存地址、单号、司机 ---- */
  const st = { cuts: store().cuts || {}, k: {}, lines: {}, sub: '', batch: '', totals: [], note: '', busy: '', stop: false, saw: '', jobs: [], jobBatch: '', job: null };
  const save = () => {
    for (const old of Object.keys(st.cuts).sort().slice(0, -4)) delete st.cuts[old];
    try { localStorage.setItem(KEY, JSON.stringify({ ...store(), cuts: st.cuts, lang: en ? 'en' : 'zh' })); } catch { /* 存不了就只在本页有效 */ }
  };
  const look = () => { try { const s = sub(); if (s.subBatchNo !== st.sub) { st.lines = {}; st.sub = s.subBatchNo; } st.batch = batchNo() || s.subBatchNo; st.totals = s.routes.filter(r => r.orderCount).map(r => ({ no: String(r.routeNo), total: r.orderCount })).sort((a, b) => a.no - b.no); return true; } catch (e) { st.totals = []; st.note = e.message; return false; } };
  /** NB 里勾着的正好是书签刚勾的那一段，可以放心收掉 */
  const mine = () => { if (!st.job) return false; const ids = new Set(st.job.ids); try { return [...props().checkedOrderIds].every(i => ids.has(i)); } catch { return false; } };
  const release = async () => { if (mine() && ![...document.querySelectorAll('.el-dialog,.el-message-box')].some(vis)) await settle(); st.job = null; };

  /* ---- 派司机：照派单表勾好一段，剩下的人点 ---- */
  const pick = async job => {
    if (st.busy) return;
    st.note = ''; st.busy = T(`正在勾 ${job.no} 的 ${job.from}-${job.to}，先别动 NB`, `Ticking ${job.no} ${job.from}-${job.to}. Do not touch NB`); draw();
    let opening = false;
    try {
      await navigator.clipboard?.writeText(job.id).catch(() => {});
      await release(); guard(); await showArea(); look();
      need(!st.jobBatch || !st.batch || st.jobBatch === st.batch, T(`派单表是 ${st.jobBatch} 的，NB 现在开着 ${st.batch}`, `The list is for ${st.jobBatch}, but NB shows ${st.batch}`));
      opening = true; const { h, os } = await openLine(job.no); need(os, T('单子没加载出来，再点一次', 'Orders did not load. Try again'));
      const count = os.filter(o => has(props().storedOrders, o.id)).length, stops = need(await stopsOf(job.no, h, os, count), T('排单号没读出来，再点一次', 'Could not read the stop numbers. Try again'));
      const want = os.filter(o => stops.get(o.id) >= job.from && stops.get(o.id) <= job.to), ids = new Set(want.map(o => o.id)), d = props().orderDriverMap;
      need(ids.size === job.to - job.from + 1, T(`NB 里 ${job.from}-${job.to} 只有 ${ids.size} 单，号段变过。先「读号段」，贴回网站，再复制派单表`, `NB has only ${ids.size} orders in ${job.from}-${job.to}. The ranges changed. Read the ranges again, paste them on the site, then copy the list again`));
      const taken = want.filter(o => get(d, o.id));
      need(!taken.length, T(`这段有 ${taken.length} 单已经派给 ${[...new Set(taken.map(o => driverId(get(d, o.id))))].join('、')}。要换人先问 Lin`, `${taken.length} of these orders are already assigned to ${[...new Set(taken.map(o => driverId(get(d, o.id))))].join(', ')}. Ask Lin before changing`));
      const checked = () => new Set(props().checkedOrderIds), before = checked();
      for (const o of os) if (before.has(o.id) !== ids.has(o.id)) need(orderPanel().vnode.props.onToggleOrder, T('NB 页面改版了，勾不了单', 'NB has changed. Cannot tick orders'))(o.id, o.coord);
      const right = await until(() => { const c = checked(); return c.size === ids.size && [...ids].every(i => c.has(i)) && picked() === ids.size; }, 6000);
      st.job = { ...job, ids: [...ids] };
      if (!right) throw new Error(T('没勾对，已经清掉了。再点一次', 'The ticks were not right, so they were cleared. Try again'));
      st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); job.state = 'picked';
    } catch (e) {
      st.note = e.message;
      // 自己打开的自己收掉，不然下一段会以为有人正在排单
      if (opening) { st.job = null; await settle().catch(() => {}); }
    }
    st.busy = ''; draw();
  };
  /** 人点完「确认派单」，这里自己看结果 */
  const watch = () => {
    if (st.busy || !st.job) return;
    const j = st.jobs.find(x => x.state === 'picked'); if (!j) return;
    const d = props().orderDriverMap, got = [...new Set(st.job.ids.map(i => driverId(get(d, i))))];
    if (got.length === 1 && got[0]) { j.state = got[0] === j.id || got[0].startsWith('?') ? 'ok' : 'bad'; j.got = got[0]; draw(); }
  };

  const read = async only => {
    if (st.busy) return; st.note = ''; st.stop = false; st.busy = T('准备…', 'Starting…'); draw();
    let touched = false;
    try {
      await release(); guard(); await showArea(); guard(); if (!look()) throw new Error(st.note);
      const [list] = await Promise.all([only ? [only] : st.totals.map(l => l.no), loadZones()]);
      for (const [i, no] of list.entries()) {
        if (st.stop) { st.note = T('停了。没读到的线点「读号段」再读', 'Stopped. Press "Read ranges" for the rest'); break; }
        st.busy = T(`正在读 ${no}（${i + 1}/${list.length}），先别动 NB`, `Reading ${no} (${i + 1}/${list.length}). Do not touch NB`); draw();
        if (touched) await settle(); touched = true;
        try { st.lines[no] = await readLine(no); } catch (e) { st.lines[no] = { no, total: route(no).orderCount || 0, scheduled: 0, items: [], xy: [], suspects: [], warn: [e.message] }; }
      }
    } catch (e) { st.note = e.message; }
    if (touched) { await settle().catch(() => {}); if (picked()) st.note = T(`NB 里还勾着 ${picked()} 单，派单前先点 NB 的「清空」`, `${picked()} orders are still ticked in NB. Press 「清空」 in NB before assigning`); }
    st.busy = ''; draw();
  };

  /* ---- 面板 ---- */
  const host = document.createElement('div'); host.id = 'nb-helper'; document.body.append(host);
  const root = host.attachShadow({ mode: 'open' }), box = document.createElement('div'); box.className = 'box'; root.append(box);
  const sheet = new CSSStyleSheet(); sheet.replaceSync(__CSS__); root.adoptedStyleSheets = [sheet];
  // 面板里的操作不传给 NB 地图
  for (const t of ['keydown', 'keyup', 'wheel', 'mousedown', 'pointerdown', 'paste']) box.addEventListener(t, e => e.stopPropagation());
  const el = (tag, o = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e) e[k] = v; else e.setAttribute(k, v);
    e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false && x !== '')); return e;
  };
  const copy = async (text, b) => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch { const t = el('textarea', { value: text }); box.append(t); t.select(); ok = document.execCommand('copy'); t.remove(); }
    st.note = ok ? T('已复制，去排线网站粘贴', 'Copied. Paste it on the dispatch site') : T('没复制上，再点一次', 'Copy failed. Try again'); b.blur(); foot(ok);
  };
  const views = () => Object.values(st.lines).sort((a, b) => a.no - b.no).map(lineView);
  const setCuts = (no, cuts) => { (st.cuts[st.sub] ??= {})[no] = cuts; st.note = ''; save(); draw(); };
  const lineBox = L => {
    const n = L.items.length, done = L.rows.filter(r => r.driver && !r.driver.startsWith('?')).length;
    const cut = n && !L.bad ? el('input', { value: L.rows.length ? (cutsOf(L).cuts || []).map(c => c.join('-')).join(', ') : '', placeholder: T(`例如 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`, `e.g. 1-${Math.ceil(n / 2)}, ${Math.ceil(n / 2) + 1}-${n}`), 'aria-label': `${L.no} ${T('切点', 'cut points')}`,
      onchange: e => { const c = C.parseCuts(e.target.value, n); if (c) setCuts(L.no, c); else { e.target.classList.add('bad'); st.note = T(`${L.no} 的切点要从 1 接到 ${n}，中间不能断`, `${L.no}: ranges must run from 1 to ${n} with no gap`); foot(); } } }) : null;
    return el('section', {}, el('h3', {}, L.no, el('span', { className: 'dim' }, T(`${L.total} 单`, `${L.total} orders`) + (n ? T(`，${L.rows.length} 段，已派 ${done}`, `, ${L.rows.length} ranges, ${done} assigned`) : '')), el('button', { className: 'link', onclick: () => read(L.no) }, T('重读', 'Read again'))),
      L.notes.map(w => el('p', { className: 'warn' }, w)),
      L.rows.length > 0 && el('p', { className: 'rows' }, L.rows.map(r => el('span', { title: r.fsa.join(' ') }, el('b', {}, `${r.from}-${r.to}`), r.driver ? ` ${r.driver}` : ''))),
      cut && (L.how !== 'nb' || st.open === L.no) ? el('div', { className: 'cuts' }, T('切点', 'Cuts'), cut, [1, 2, 3, 4, 5].map(k => el('button', { className: 'mini', title: T(`分 ${k} 段`, `${k} zones`), onclick: () => { st.k[L.no] = k; delete (st.cuts[st.sub] || {})[L.no]; if (!cutsOf(L).cuts) setCuts(L.no, C.evenCuts(n, k)); else { save(); draw(); } } }, String(k))))
        : cut && el('button', { className: 'link', onclick: () => { st.open = L.no; draw(); } }, T('改切点', 'Change cuts')),
      L.suspects.length > 0 && el('details', {}, el('summary', {}, T(`${L.suspects.length} 单地址可疑，核对一下`, `${L.suspects.length} addresses look wrong. Check them`)), L.suspects.map(x => el('p', { className: 'dim' }, x))));
  };
  const jobBox = () => {
    const go = st.jobs.filter(j => j.state !== 'ok').length;
    return el('section', {}, el('h3', {}, T('派司机', 'Assign drivers'), st.jobs.length > 0 && el('span', { className: 'dim' }, go ? T(`还有 ${go} 段`, `${go} left`) : T('都派完了，再「读号段」核对一遍', 'All done. Read the ranges once more to check'))),
      el('input', { className: 'wide', value: '', placeholder: T('网站上点「复制派单表」，点这里 Ctrl + V', 'Press "Copy assign list" on the site, click here, Ctrl + V'), 'aria-label': T('粘贴派单表', 'Paste the assign list'),
        onpaste: e => { e.preventDefault(); const p = C.parseJobs(e.clipboardData.getData('text')); st.note = p && p.jobs.length ? '' : T('这不是派单表。在网站「2 NB 排单」点「复制派单表」', 'This is not the assign list. Press "Copy assign list" on the site'); if (p && p.jobs.length) { st.jobs = p.jobs; st.jobBatch = p.batch; } draw(); } }),
      st.jobs.map(j => el('div', { className: `job ${j.state}` }, el('span', {}, el('b', {}, `${j.no} ${j.from}-${j.to}`), ` ${j.to - j.from + 1}`), el('span', {}, el('b', {}, j.id), ` ${j.name}`),
        j.state === 'ok' ? el('span', { className: 'good' }, T('✓ 派好了', '✓ Done')) : el('button', { className: j.state === 'picked' ? '' : 'main', disabled: !!st.busy, onclick: () => pick(j) }, j.state === 'picked' ? T('重新勾', 'Tick again') : T('选中', 'Tick')),
        j.state === 'picked' && el('p', { className: 'tip' }, T(`勾好了 ${j.to - j.from + 1} 单，号已复制。点 NB 最下面的「分配司机」，粘贴，${j.name ? `名字是 ${j.name} ` : '名字和中介报的一样'}才点「确认派单」。子批次号空着。`, `${j.to - j.from + 1} orders ticked and the ID is copied. Press 「分配司机」 at the bottom of NB, paste, and press 「确认派单」 only if the name ${j.name ? `is ${j.name}` : 'matches what the broker sent'}. Leave the sub-batch empty.`)),
        j.state === 'bad' && el('p', { className: 'warn' }, T(`派成了 ${j.got}，应该是 ${j.id}。告诉 Lin`, `Assigned to ${j.got} instead of ${j.id}. Tell Lin`)))));
  };
  const footEl = el('footer');
  const foot = good => { footEl.textContent = st.busy || st.note; footEl.className = st.busy || good ? 'busy' : st.note ? 'warn' : ''; };
  let mini = false;
  function draw() {
    const y = box.querySelector('.body')?.scrollTop || 0, v = views(), sum = st.totals.reduce((a, l) => a + l.total, 0), bad = v.filter(l => !l.rows.length).length;
    box.classList.toggle('mini-box', mini);
    box.replaceChildren(el('header', {}, el('b', {}, T('NB 排线助手', 'NB helper')), el('span', { className: 'dim' }, VER),
      el('button', { onclick: () => { en = !en; save(); draw(); } }, en ? '中文' : 'EN'), el('button', { onclick: () => { mini = !mini; draw(); } }, mini ? T('展开', 'Open') : T('收起', 'Hide'))),
      ...(mini ? [] : [el('div', { className: 'body' },
        el('div', { className: 'bar' }, el('button', { className: 'main', disabled: !st.totals.length, onclick: e => copy(C.totalsText(st.batch, st.totals), e.currentTarget) }, T('复制单量', 'Copy volumes')),
          el('span', { className: 'dim' }, st.totals.length ? T(`${st.totals.length} 条线，${sum} 单，${st.batch}`, `${st.totals.length} lines, ${sum} orders, ${st.batch}`) : ''), !st.totals.length && el('button', { onclick: async () => { st.note = ''; try { await showArea(); } catch (e) { st.note = e.message; } look(); draw(); } }, T('再找一次', 'Look again'))),
        el('div', { className: 'bar' }, st.busy ? el('button', { onclick: () => { st.stop = true; } }, T('停', 'Stop')) : el('button', { className: v.length ? '' : 'main', onclick: () => read() }, T('读号段', 'Read ranges')),
          v.length > 0 && !st.busy && el('button', { className: 'main', onclick: e => copy(C.rangesText(st.batch, v), e.currentTarget) }, T('复制号段表', 'Copy ranges')),
          el('span', { className: 'dim' }, v.length ? T(`读好 ${v.length - bad} 条`, `${v.length - bad} lines ready`) + (bad ? T(`，${bad} 条有问题`, `, ${bad} with problems`) : '') : T('排完、圈完区再读，一两分钟', 'After zones are done. Takes a minute or two'))),
        st.saw && !v.length ? el('p', { className: 'dim' }, T(`已记下 ${Object.keys(st.cuts[st.sub] || {}).join('、')} 的分区`, `Zones saved for ${Object.keys(st.cuts[st.sub] || {}).join(', ')}`)) : null,
        !v.length && !st.busy ? el('p', { className: 'hint' }, T('圈区、改名时让这个面板一直开着，它会记下每个区的号段。别刷新 NB。', 'Keep this panel open while you draw and rename zones. It saves each range. Do not refresh NB.')) : null,
        jobBox(), v.map(lineBox))]), footEl);
    foot(); const b = box.querySelector('.body'); if (b) b.scrollTop = y;
  }
  setInterval(() => { try { capture(); watch(); } catch { /* 页面还在加载 */ } }, 2500);
  // 点「应用区域排单」的那一刻是最终的号段，抢在页面处理之前记下
  document.addEventListener('click', e => { try { if (e.target.closest?.('button')?.innerText.trim() === '应用区域排单') capture(); } catch { /* 下一轮再记 */ } }, true);
  look(); st.note = st.totals.length ? '' : st.note; draw();
  window.__nbHelper = { version: VER, toggle: () => { mini = !mini; look(); draw(); }, state: st, read, views };
})();
