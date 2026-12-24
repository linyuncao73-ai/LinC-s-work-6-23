/* 读 NB 页面 + 面板。只点三种东西：展开线路、「查看路线」、读完后把自己勾出来的「清空」。 */
(() => {
  if (window.__nbHelper) { window.__nbHelper.toggle(); return; }
  const CFG = __CONFIG__, ROSTER = __ROSTER__, C = NBCore, KEY = 'nbh_v1';
  const S = ms => new Promise(r => setTimeout(r, ms)), vis = e => !!e && e.getClientRects().length > 0;
  const need = (v, m) => { if (!v) throw new Error(m); return v; };
  const until = async (f, ms) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await S(250); } return null; };
  const btn = (t, root = document) => [...root.querySelectorAll('button')].find(b => b.textContent.trim() === t && vis(b) && !b.disabled);
  const get = (m, k) => (m instanceof Map ? m.get(k) : (m || {})[k]), has = (m, k) => (m instanceof Map || m instanceof Set ? m.has(k) : k in (m || {}));

  /* ---- 读 NB ---- */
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
  const props = () => need(orderPanel(), '没看到「区域」面板。先打开「路径规划」，右边切到「区域」').props;
  const sub = () => need(props().subBatchList.find(b => /^YOWSBT/.test(b.subBatchNo)), '没找到 YOW 子批次');
  const route = no => need(sub().routes.find(r => String(r.routeNo) === no), '找不到 ' + no);
  const heads = () => [...document.querySelectorAll('.el-collapse-item__header')], head = no => heads().find(h => h.textContent.trim().startsWith(no));
  const open = h => h.classList.contains('is-active');
  const picked = () => { const m = document.querySelector('main')?.innerText.match(/已选[:：]\s*([\d,]+)/); return m ? +m[1].replace(/,/g, '') : 0; };
  const batchNo = () => (document.body.textContent.match(/\b(?:FIRST|SECOND|THIRD|FOURTH|FIFTH)20\d{10}\b/) || [''])[0];
  const fsa = o => (o.postalCode || '').slice(0, 3).toUpperCase();
  const dist = (a, b) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
  const suspects = os => os.filter(o => {
    if (/\btest\b/i.test(o.address || '')) return true;
    if (!o.coord) return true;
    const same = os.filter(q => q !== o && q.coord && fsa(q) === fsa(o));
    return same.length >= 4 && Math.min(...same.map(q => dist(q.coord, o.coord))) > 3;
  }).map(o => [o.id, o.address, o.postalCode].filter(Boolean).join(' | '));
  /** 司机字段的格式没有文档：数字、字符串或对象都接，认不出就原样显示 */
  const driverText = v => {
    if (!v) return '';
    if (typeof v !== 'object') return String(v);
    const vals = Object.values(v).filter(x => typeof x === 'string' || typeof x === 'number').map(String);
    return vals.find(x => ROSTER.some(r => r.id === x)) || String(v.driverNo ?? v.driverCode ?? v.driverId ?? v.id ?? v.name ?? '有司机');
  };

  /* 「区域顺序」面板开着时记下切点：NB 一刷新区域名就没了，这里还在 */
  const captureZones = () => {
    const b = [...document.querySelectorAll('button')].find(x => x.textContent.trim() === '应用区域排单' && vis(x)); if (!b) return;
    let p = b; while (p && !/区域顺序/.test(p.textContent)) p = p.parentElement; if (!p) return;
    const z = [...p.innerText.replace(/\s+/g, ' ').matchAll(/(330\d\d)-(\d)NB\s*(?:改名)?\s*(\d+) 单\s*(?:号段|序号)?\s*(\d+)\s*[–\-—]\s*(\d+)/g)];
    if (!z.length || new Set(z.map(m => m[1])).size !== 1) return;
    const cuts = z.map(m => [+m[4], +m[5]]).sort((a, c) => a[0] - c[0]);
    if (!C.cutsFit(cuts, cuts[cuts.length - 1][1])) return;
    const sb = orderPanel() ? sub().subBatchNo : st.sub; if (!sb) return;
    const all = st.cuts[sb] ??= {}, no = z[0][1];
    if (JSON.stringify(all[no]) !== JSON.stringify(cuts)) { all[no] = cuts; save(); draw(); }
  };

  const guard = () => {
    if ([...document.querySelectorAll('.el-dialog,.el-message-box')].some(vis)) throw new Error('NB 里有弹窗开着，先处理完再读');
    if (btn('结束排单并清空') || btn('退出框选')) throw new Error('NB 里有排到一半的线，先应用或退出，再读');
    if (picked()) throw new Error(`NB 里勾着 ${picked()} 单，先做完或点「清空」，再读`);
  };
  const readLine = async no => {
    const q = route(no);
    for (const h of heads()) if (/^\s*33\d{3}/.test(h.textContent) && !h.textContent.trim().startsWith(no) && open(h)) { h.click(); await S(150); }
    const h = need(head(no), no + ' 不在列表里'); if (!open(h)) h.click();
    const os = await until(() => { const o = route(no).orders; return o && o.length ? o : null; }, 8000);
    const base = { no, total: q.orderCount || 0, open: os?.length || 0, scheduled: 0, items: [], warn: [], suspects: [] };
    if (!os) { base.warn.push('单子没加载出来（可能全部已出库），再读一次'); return base; }
    base.suspects = suspects(os);
    const mine = os.filter(o => has(props().storedOrders, o.id)); base.scheduled = mine.length;
    if ((q.virtualRoutes || []).length) base.warn.push(`有 ${q.virtualRoutes.length} 条虚拟路线`);
    if (base.open !== base.total) base.warn.push(`总数 ${base.total}，能看到的只有 ${base.open} 单`);
    if (!mine.length) return base;
    need(btn('查看路线', h.closest('.el-collapse-item')), no + ' 没有「查看路线」').click();
    const ok = await until(() => { const m = props().sortedCoordsMap; return os.filter(o => has(m, o.id)).length === mine.length; }, 10000);
    if (!ok) { base.warn.push('排单号没读出来，再读一次这条线'); return base; }
    await S(500);
    const m = props().sortedCoordsMap, d = props().orderDriverMap;
    base.items = mine.map(o => ({ n: get(m, o.id) + 1, driver: driverText(get(d, o.id)), fsa: fsa(o) }));
    const c = C.checkNumbers(base.items.map(i => i.n));
    if (!c.ok) { base.warn.push(`号码不连续${c.miss.length ? '，缺 ' + c.miss.slice(0, 8).join('、') : ''}${c.dup.length ? '，重复 ' + c.dup.slice(0, 8).join('、') : ''}`); base.bad = true; }
    if (mine.length < os.length) base.warn.push(`还有 ${os.length - mine.length} 单没排`);
    return base;
  };
  const unpick = async () => { if (picked()) { btn('清空')?.click(); await S(700); } if (picked()) st.note = `注意：NB 里还勾着 ${picked()} 单，派单前先点「清空」`; };

  /* ---- 状态：只存号段和分给谁，不存地址和单号 ---- */
  const st = { cuts: {}, to: {}, lines: {}, sub: '', tab: 'seg', note: '', busy: '', stop: false, reply: '', batch: '', date: '', sent: {} };
  try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); st.cuts = o.cuts || {}; st.to = o.to || {}; } catch { /* 存档坏了就当没有 */ }
  const save = () => {
    for (const k of ['cuts', 'to']) for (const old of Object.keys(st[k]).sort().slice(0, -4)) delete st[k][old];
    try { localStorage.setItem(KEY, JSON.stringify({ cuts: st.cuts, to: st.to })); } catch { /* 存不了就只在本页有效 */ }
  };
  const read = async only => {
    if (st.busy) return; st.note = ''; st.stop = false; st.busy = '准备…'; draw();
    let touched = false;
    try {
      guard(); if (sub().subBatchNo !== st.sub) { st.lines = {}; st.sub = sub().subBatchNo; }
      const y = heads().find(h => /^\s*YOWSBT/.test(h.textContent)); if (y && !open(y)) { y.click(); await S(1200); }
      st.batch = batchNo() || st.batch; st.date = C.dateFrom(st.batch || st.sub);
      const list = only ? [only] : sub().routes.filter(r => r.orderCount).map(r => String(r.routeNo)).sort();
      for (const [i, no] of list.entries()) {
        if (st.stop) { st.note = '已停。没读到的线点「全部读取」再读'; break; }
        st.busy = `正在读 ${no}（${i + 1}/${list.length}），先别动 NB`; draw();
        touched = true;
        try { st.lines[no] = await readLine(no); } catch (e) { st.lines[no] = { no, total: route(no).orderCount || 0, open: 0, scheduled: 0, items: [], suspects: [], warn: [e.message] }; }
      }
    } catch (e) { st.note = e.message; }
    if (touched) await unpick().catch(() => {});
    st.busy = ''; draw();
  };

  const cutsOf = no => (st.cuts[st.sub] || {})[no];
  const segsOf = l => (l.items.length && !l.bad ? C.segmentsOf(l.no, l.items, cutsOf(l.no), CFG.lines[l.no]?.k || 1) : []);
  const allSegs = () => Object.values(st.lines).sort((a, b) => a.no - b.no).flatMap(segsOf);
  const assign = segs => {
    const mem = st.to[st.sub] || {}, zones = {}, out = {};
    segs.forEach(s => { zones[s.line] = Math.max(zones[s.line] || 0, s.zone); });
    segs.forEach(s => { out[s.key] = s.key in mem ? mem[s.key] : ROSTER.some(r => r.id === s.driver) ? s.driver : C.defaultTo(s, zones[s.line], CFG); });
    return out;
  };

  /* ---- 面板 ---- */
  const host = document.createElement('div'); host.id = 'nb-helper'; document.body.append(host);
  const root = host.attachShadow({ mode: 'open' });
  const css = document.createElement('style'); css.textContent = __CSS__;
  const box = document.createElement('div'); box.className = 'box'; root.append(css, box);
  // 面板里的键盘和鼠标不传给 NB 地图
  for (const t of ['keydown', 'keyup', 'wheel', 'mousedown', 'paste']) box.addEventListener(t, e => e.stopPropagation());
  const el = (tag, o = {}, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(o)) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && k !== 'list') e[k] = v; else e.setAttribute(k, v);
    e.append(...kids.flat().filter(x => x !== null && x !== undefined && x !== false)); return e;
  };
  const copy = async (text, b) => {
    let ok = true;
    try { await navigator.clipboard.writeText(text); } catch {
      const t = el('textarea', { value: text }); box.append(t); t.select(); ok = document.execCommand('copy'); t.remove();
    }
    const old = b.textContent; b.textContent = ok ? '已复制 ✓' : '没复制上，手动选中 Ctrl+C'; setTimeout(() => { b.textContent = old; }, 1300);
  };
  const cp = (label, text, cls = '') => el('button', { className: cls, onclick: e => copy(typeof text === 'function' ? text() : text, e.currentTarget) }, label);
  const people = () => [el('option', { value: '' }, '未定'),
    el('optgroup', { label: '中介' }, Object.entries(CFG.teams).map(([id, n]) => el('option', { value: id }, n))),
    el('optgroup', { label: '个人司机' }, ROSTER.filter(r => !C.teamOf(r.id, CFG)).map(r => el('option', { value: r.id }, `${r.short || r.name} ${r.id}`)))];
  const pick = (s, val) => {
    const e = el('select', { onchange: x => { (st.to[st.sub] ??= {})[s.key] = x.target.value; save(); draw(); } }, people());
    if (val && ![...e.querySelectorAll('option')].some(o => o.value === val)) e.append(el('option', { value: val }, `${ROSTER.find(r => r.id === val)?.name || ''} ${val}`));
    e.value = val; e.setAttribute('aria-label', `${s.name} 给谁`); return e;
  };
  const setCuts = (no, cuts) => { (st.cuts[st.sub] ??= {})[no] = cuts; st.note = ''; save(); draw(); };

  const viewSeg = (segs, to) => {
    const lines = Object.values(st.lines).sort((a, b) => a.no - b.no);
    if (!lines.length) return [el('p', { className: 'hint' }, '在 NB「路径规划」里选好当天批次，右边切到「区域」，然后点「全部读取」。它会一条条展开线路读号码，约 1 到 2 分钟，不会改任何排单。')];
    const tsv = () => [['线', '区', '号段', '单量', '给谁', '司机号', '邮编'], ...segs.map(s => { const id = to[s.key], t = C.teamOf(id, CFG); return [s.line, s.name, `${s.from}-${s.to}`, s.n, CFG.teams[t] || ROSTER.find(r => r.id === id)?.name || '', id, s.fsa.join(' ')]; })].map(r => r.join('\t')).join('\n');
    return [el('div', { className: 'bar' }, cp('复制号段表', tsv), cp('复制每条线单量', () => lines.map(l => `${l.no}\t${l.total}`).join('\n')), el('span', { className: 'dim' }, `${lines.length} 条线，${lines.reduce((a, l) => a + l.total, 0)} 单`)),
      ...lines.map(l => {
        const mine = segs.filter(s => s.line === l.no), n = l.items.length;
        const cut = el('input', { value: mine.map(s => `${s.from}-${s.to}`).join(', '), 'aria-label': `${l.no} 切点`, onchange: e => { const c = C.parseCuts(e.target.value, n); if (c) setCuts(l.no, c); else { e.target.classList.add('bad'); e.target.title = `要从 1 接到 ${n}，中间不能断`; st.note = `${l.no} 的号段要从 1 接到 ${n}，中间不能断、不能重`; foot(); } } });
        return el('section', {}, el('h3', {}, `${l.no} ${CFG.lines[l.no]?.place || ''}`, el('span', { className: 'dim' }, ` ${l.total} 单，已排 ${l.scheduled}`), el('button', { className: 'link', onclick: () => read(l.no) }, '重读')),
          l.warn.map(w => el('p', { className: 'warn' }, w)),
          mine.some(s => s.guess) && el('p', { className: 'warn' }, '没读到 NB 的区域，下面是按人数均分估的。先照 NB 改对再发。'),
          mine.length > 0 && el('table', {}, mine.map(s => el('tr', {},
            el('td', {}, cp(`${s.from}-${s.to}`, `${s.from}-${s.to}`, 'link mono')), el('td', { className: 'num' }, String(s.n)), el('td', { className: 'dim' }, s.fsa.join(' ')),
            el('td', {}, pick(s, to[s.key])), el('td', { className: 'dim' }, s.driver ? `NB 已派 ${ROSTER.find(r => r.id === s.driver)?.name || s.driver}` : '')))),
          mine.length > 0 && el('div', { className: 'cuts' }, '切点', cut, [1, 2, 3, 4].map(k => el('button', { className: 'mini', title: `均分 ${k} 段`, onclick: () => setCuts(l.no, C.evenCuts(n, k)) }, String(k)))),
          l.suspects.length > 0 && el('details', {}, el('summary', {}, `${l.suspects.length} 单地址可疑，核对一下`), l.suspects.map(x => el('p', { className: 'dim' }, x))));
      })];
  };
  const viewMsg = (segs, to) => {
    const none = segs.filter(s => !to[s.key]), guess = [...new Set(segs.filter(s => s.guess).map(s => s.line))];
    const unread = Object.values(st.lines).filter(l => l.scheduled < l.total || l.bad || !l.items.length).map(l => l.no);
    const list = C.messages(segs, to, CFG, ROSTER, st), sh = C.shares(segs, to, CFG);
    return [el('div', { className: 'bar' }, el('label', {}, '日期', el('input', { value: st.date, onchange: e => { st.date = e.target.value; draw(); } })), el('label', {}, '批次', el('input', { className: 'wide', value: st.batch, onchange: e => { st.batch = e.target.value; draw(); } }))),
      guess.length > 0 && el('p', { className: 'warn' }, `${guess.join('、')} 的号段是估的。回「1 号段」照 NB 改切点，刚好是均分就点一下 1 2 3 4，之后才能复制`),
      unread.length > 0 && el('p', { className: 'warn' }, `${unread.join('、')} 没排完或没读全`),
      none.length > 0 && el('p', { className: 'warn' }, `还没分给谁：${none.map(s => `${s.name} [${s.from}-${s.to}]`).join('、')}`),
      sh.length > 0 && el('p', { className: 'dim' }, '占比 ' + sh.map(x => `${x.team} ${x.pct}%${x.pct > CFG.maxShare ? '（超 ' + CFG.maxShare + '%）' : ''}`).join('，')),
      ...list.map(m => el('section', {}, el('h3', {}, m.title, el('span', { className: 'dim' }, ` ${m.count} 段，${m.n} 单`), m.lines.some(no => guess.includes(no)) ? el('button', { disabled: true }, '号段是估的，先核对') : cp('复制', m.text, 'main')), el('pre', {}, m.text)))];
  };
  const viewReply = (segs, to) => {
    const rows = C.checkReplies(st.reply, segs, to, CFG, ROSTER);
    const own = segs.filter(s => to[s.key] && !C.teamOf(to[s.key], CFG) && !s.driver).map(s => ({ tag: s.name, id: to[s.key], seg: s, name: ROSTER.find(r => r.id === to[s.key])?.name || '', ok: true, problems: [] }));
    const good = [...own, ...rows.filter(r => r.ok)].sort((a, b) => a.seg.line - b.seg.line || a.seg.from - b.seg.from), bad = rows.filter(r => !r.ok);
    const got = new Set(good.map(r => r.seg.key)), wait = segs.filter(s => !s.driver && !got.has(s.key));
    return [el('textarea', { value: st.reply, rows: 5, placeholder: '把中介在 WhatsApp 的回复粘进来，例如\n18-1 90002001 Hussein', 'aria-label': '中介回复', onchange: e => { st.reply = e.target.value; draw(); }, onpaste: e => setTimeout(() => { st.reply = e.target.value; draw(); }, 0) }),
      bad.length > 0 && el('section', {}, el('h3', {}, `先别派，${bad.length} 条要问`), bad.map(r => el('p', { className: 'warn' }, `${r.tag || '？'} ${r.id} ${r.name}：${r.problems.join('；')}`))),
      good.length > 0 && el('section', {}, el('h3', {}, `可以派，${good.length} 条`), el('p', { className: 'dim' }, '在 NB 按号段勾单，核对单数，再点「分配司机」，搜司机号。没勾单时 NB 会默认选中全部，要小心。'),
        el('table', {}, good.map(r => el('tr', {}, el('td', {}, r.tag), el('td', {}, cp(`${r.seg.from}-${r.seg.to}`, `${r.seg.from}-${r.seg.to}`, 'link mono')), el('td', { className: 'num' }, `${r.seg.n} 单`), el('td', {}, cp(r.id, r.id, 'link mono')), el('td', {}, r.name))))),
      wait.length > 0 && el('p', { className: 'dim' }, '还缺司机：' + wait.map(s => `${s.name}（${CFG.teams[C.teamOf(to[s.key], CFG)] || '未定'}）`).join('、'))];
  };
  const footEl = el('footer');
  const foot = () => { footEl.textContent = st.busy || st.note; footEl.className = st.busy ? 'busy' : st.note ? 'warn' : ''; };
  let mini = false;
  const draw = () => {
    const y = box.querySelector('.body')?.scrollTop || 0, segs = allSegs(), to = assign(segs);
    box.classList.toggle('mini-box', mini);
    const tab = (k, t) => el('button', { className: st.tab === k ? 'tab on' : 'tab', onclick: () => { st.tab = k; draw(); } }, t);
    const views = { seg: viewSeg, msg: viewMsg, reply: viewReply };
    box.replaceChildren(el('header', {}, el('b', {}, 'NB 排线助手'), el('span', { className: 'dim' }, '只读'),
      st.busy ? el('button', { onclick: () => { st.stop = true; } }, '停') : el('button', { className: 'main', onclick: () => read() }, '全部读取'),
      el('button', { onclick: () => { mini = !mini; draw(); } }, mini ? '展开' : '收起')),
      ...(mini ? [] : [el('nav', {}, tab('seg', '1 号段'), tab('msg', '2 发消息'), tab('reply', '3 核对回复')), el('div', { className: 'body' }, views[st.tab](segs, to).flat().filter(Boolean))]), footEl);
    foot(); const b = box.querySelector('.body'); if (b) b.scrollTop = y;
  };
  setInterval(() => { try { if (!st.busy) captureZones(); } catch { /* 页面还在加载 */ } }, 2500);
  try { st.sub = sub().subBatchNo; } catch { /* 读取时再报 */ }
  draw();
  window.__nbHelper = { toggle: () => { mini = !mini; draw(); }, state: st, read };
})();
