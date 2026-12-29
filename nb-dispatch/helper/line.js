  /* ---- 一条一条排。拼进 page.js 的闭包，用它的函数和 st ----
   * 点线号：书签替人勾上整条线、填好起点终点，把分区图描在 NB 的地图上。圈完区，点一下改好区名。不用回网站一个一个复制。
   * 会点的：线路前面的勾选框、「地图选点」、每个区的「改名」，上一条存好以后的「结束排单并清空」。「排单」「应用此结果」「确认并入库」由人点。
   * 怎么点照 /yow-nb-dispatch 技能的脚本，2026-12-25 在真 NB 上排过 11 条线。填不上就停，下面还能自己复制。 ---- */
  const ENDS = __ENDS__, COLOR = ['#2563eb', '#dc2626', '#16a34a', '#c026d3', '#d97706', '#0891b2'];
  /** no 正在排哪条；ids 书签替人勾的那些单；saved 刚存好的线；more 排这条的时候别的功能也展开；map 要不要在 NB 地图上描分区图 */
  const here = { no: '', ids: null, saved: '', more: '', map: true, on: [], key: '', was: '' };

  /* ---- NB 的地图 ---- */
  /** 翻一遍页面组件 */
  const eachPart = f => {
    const seen = new Set(), walk = (v, d) => {
      if (!v || typeof v !== 'object' || d > 400 || seen.has(v)) return; seen.add(v);
      if (v.component) { f(v.component); walk(v.component.subTree, d + 1); }
      if (Array.isArray(v.children)) v.children.forEach(x => walk(x, d + 1)); if (v.suspense) walk(v.suspense.activeBranch, d + 1);
    };
    walk(document.querySelector('#app')?.__vue_app__?._container?._vnode, 0);
  };
  const sizeOf = m => { const r = m.getDiv().getBoundingClientRect(); return r.width * r.height; };
  /** NB 没把地图对象放在全局，从页面组件里找。可能不止一个，要最大的那个 */
  const maps = () => {
    const all = new Map();
    eachPart(c => { for (const o of [c.props, c.setupState, c.exposed, c.ctx, c.provides]) for (const k of Reflect.ownKeys(o || {})) { try { let x = o[k]; if (x && x.__v_isRef) x = x.value; if (x && typeof x === 'object' && typeof x.fitBounds === 'function' && typeof x.getZoom === 'function' && typeof x.getDiv === 'function' && document.contains(x.getDiv())) all.set(x.getDiv(), x); } catch { /* 读不了的跳过 */ } } });
    return [...all.values()].sort((a, b) => sizeOf(b) - sizeOf(a));
  };
  let gmap = null;
  const theMap = () => { if (!gmap || !document.contains(gmap.getDiv()) || !sizeOf(gmap)) gmap = maps()[0]; return need(gmap, strange('没找到 NB 的地图', 'Cannot find the NB map')); };
  const fit = pts => { const b = new window.google.maps.LatLngBounds(); pts.forEach(q => b.extend({ lat: q.y, lng: q.x })); theMap().fitBounds(b, 15); };

  /* ---- 填 ---- */
  /** 起点终点那两格里，填着的正好是这两个点 */
  const spotted = E => { const v = [...document.querySelectorAll('input')].filter(i => /经纬度/.test(i.placeholder)).map(i => i.value.split(',').map(Number)); return E.every((e, i) => (v.length === 2 ? [v[i]] : v).some(t => Math.hypot(t[0] - e[0], t[1] - e[1]) < 0.0005)); };
  /** 填起点终点：点「地图选点」，再当作在地图上点了那个位置，填完看一眼对不对。wait：怎么等，自动排线要能半路停 */
  const spots = async (E, wait = S) => {
    const g = need(window.google?.maps, strange('NB 的地图还没好', 'The NB map is not ready')), b = btns('地图选点'); need(b.length >= 2, strange('NB 里没看到「地图选点」', 'Cannot find 「地图选点」 in NB'));
    for (const i of [0, 1]) { b[i].click(); await wait(400); g.event.trigger(theMap(), 'click', { latLng: new g.LatLng(E[i][0], E[i][1]), stop() {} }); await wait(600); }
    if (!spotted(E)) { st.trace = `经纬度框：${[...document.querySelectorAll('input')].filter(i => /经纬度/.test(i.placeholder)).map(i => i.value || '空').join(' ')}，地图 ${maps().length} 个`; throw strange('起点终点没填上', 'Start and end were not set'); }
  };
  /** 叫「区域 n」的那个区，改名成 name */
  const rename = async (n, name, wait = S) => {
    const e = need(btns('改名').find(x => { let q = x; while (q && !/区域 \d+|\dNB/.test(q.innerText)) q = q.parentElement; return q && new RegExp(`区域 ${n}(?!\\d)`).test(q.innerText); }), strange(`没找到 ${n} 区的「改名」`, `Cannot find 「改名」 for zone ${n}`));
    e.scrollIntoView({ block: 'center' }); e.click(); const i = need(await until(() => [...document.querySelectorAll('input')].find(x => vis(x) && /^区域 \d+$/.test(x.value)), 3000, wait), strange('改名的框没出来', 'The name box did not open'));
    setVal(i, name); await wait(200); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })); await wait(250); if (document.contains(i)) i.blur(); await wait(500);
  };
  /** 自己打开的都收掉：算法结果、框选、排单状态、勾着的单 */
  const tidy = async () => {
    await S(0); if (btns('应用此结果').length) { btns('关闭')[0]?.click(); await S(500); }
    await settle(); btns('退出框选')[0]?.click(); await S(300); await settle();
  };
  /** 起点、终点。分成一段的没有单独的，用平常那种分法的 */
  const endsOf = no => { const e = ENDS[`${no}-${kOf(no)}`] || ENDS[`${no}-${K_DEFAULT[no]}`]; return e && [e.slice(0, 2), e.slice(2)]; };
  /** 动一下 NB：写着在做什么，出了错说清楚 */
  const act = async (text, f) => {
    if (st.busy) return; st.note = st.diag = ''; st.busy = text; draw();
    try { await f(); } catch (e) { fail(e); }
    st.busy = ''; try { seeLine(); } catch { /* NB 正在换页面 */ } draw(true);
  };
  /** 上一条存好了，NB 还停在排单状态：先把号记下，再替人收掉。还没存的不碰，guard 会说。书签替人勾了、人还没排的，也收掉 */
  const closeSaved = async () => {
    if (!orderPanel() || popup() || !(picked() || btn('结束排单并清空') || btn('退出框选'))) return;
    if (saving) { await until(() => { savedLine(); return !saving; }, 4000); savedLine(true); saving = null; }
    const on = [...props().checkedOrderIds], idle = !btn('结束排单并清空') && !btn('退出框选'); if (!on.length) return;
    if (idle ? here.ids && on.every(i => here.ids.has(i)) : on.every(i => has(props().storedOrders, i)) && (locked() || (!!here.saved && !zoneText() && here.saved === lineNow()))) await tidy();
  };
  /** 开始排一条线 */
  const start = async no => {
    if (st.busy) return; let old = false;
    await act(T(`正在准备 ${no}，先别动 NB`, `Getting ${no} ready. Do not touch NB`), async () => {
      await closeSaved(); await release(); guard(); await showArea(); guard(); if (!look()) throw new Error(st.note);
      need(!allGone(need(head(no), T(no + ' 不在列表里', no + ' is not in the list'))), T(`${no} 整条都派完了`, `All of ${no} is assigned`));
      need((await openLine(no)).os, T('单子没加载出来，再点一次', 'Orders did not load. Try again')); await until(() => loaded(no), 4000);
      const os = route(no).orders; if ((old = storedIn(no) * 2 >= os.length)) return;
      need(head(no).querySelector('.el-checkbox'), strange('线路前面没有勾选框，自己勾', 'No tick box on the line. Tick it yourself')).click(); await until(() => picked() === os.length, 8000); need(picked(), strange('没勾上整条线，自己勾', 'Could not tick the whole line. Tick it yourself'));
      here.no = no; here.ids = new Set(os.map(o => o.id)); here.saved = ''; await loadZones(); try { fit(os.map(o => o.coord).filter(Boolean)); } catch { /* 地图没移过去，不要紧 */ }
      await S(600); await spots(need(endsOf(no), T('这条线没有现成的起点终点，自己定', 'No saved start and end for this line. Set them yourself')));
      done(T(`✓ ${no} 勾好了，起点终点也填好了`, `✓ ${no} is ticked, start and end are set`), T('在 NB 选「深度优先」，点「排单」。后面几步写在面板上。', 'In NB pick 「深度优先」 and press 「排单」. The next steps are in the panel.'));
    });
    if (old) await read(no); // 排过了，直接读号段
  };
  /** 圈好的区照次序改名 */
  const nameAll = no => act(T(`正在改 ${no} 的区名，先别动 NB`, `Naming the zones of ${no}. Do not touch NB`), async () => {
    for (const [i, r] of drawn().entries()) { const n = (r.name.match(/^区域 (\d+)$/) || [])[1]; if (n) await rename(n, `${no}-${i + 1}NB`); }
    need(drawn().every((r, i) => r.name.replace(' ', '') === `${no}-${i + 1}NB`), strange('有的区名没改上，自己在 NB 里改', 'Some zones were not renamed. Rename them in NB'));
  });

  /* ---- 正在排哪条，下一步做什么 ---- */
  /** 这条线还要不要弄：框选面板开着、还没存，或者大半没存过 */
  const lineDue = no => { if (zoneText()) return !locked(); const r = orderPanel() && st.totals.some(l => l.no === no) && route(no); return !!r && !!r.orders?.length && !allGone(head(no)) && storedIn(no) * 2 < r.orders.length; };
  /** 分区图描在 NB 的地图上，照着圈。只是画上去的线，鼠标点得穿，圈区不受影响。no 空着就收掉 */
  const outline = no => {
    const k = no && here.map ? `${no}-${kOf(no)}` : '', t = zoneMap?.[k], key = t ? k : ''; if (key === here.key) return;
    here.on.forEach(s => s.setMap(null)); here.on = []; here.key = key; if (!t) return;
    const g = window.google.maps, map = theMap();
    t.forEach((z, i) => { for (const r of z.rings) here.on.push(new g.Polygon({ map, paths: r.map(([lng, lat]) => ({ lat, lng })), clickable: false, strokeColor: COLOR[i], strokeWeight: 3, strokeOpacity: 0.9, fillColor: COLOR[i], fillOpacity: 0.06, zIndex: 1 })); });
  };
  /** 每 2.5 秒、每次点过 NB 之后看一眼：换了条线、圈了个区、填上了起点终点，面板跟着换 */
  const seeLine = () => {
    if (st.busy) return; const no = lineNow(); here.no = no && lineDue(no) ? no : ''; if (here.no && !zoneMap && !here.asked) { here.asked = true; loadZones().then(seeLine); }
    try { outline(here.no); } catch { here.on = []; here.key = ''; here.map = false; }
    const E = here.no && endsOf(here.no), key = here.no && JSON.stringify([here.no, here.map, kOf(here.no), regions(), E && spotted(E), [...(orderPanel()?.props.checkedOrderIds || [])].length]); if (key !== here.was) { here.was = key; draw(); }
  };
  const hereBox = () => {
    const { no } = here; if (!no) return null;
    const k = kOf(no), E = endsOf(no), rs = drawn(), zoning = !!zoneText(), set = E && spotted(E), raw = rs.some(r => !/NB$/.test(r.name)), loose = regions().find(r => r.name === '未分组')?.n || 0, total = st.totals.find(x => x.no === no)?.total ?? '', p = orderPanel()?.props, odd = zoning || !p ? [] : suspects(route(no).orders || []), on = new Set(p?.checkedOrderIds);
    const cp = (t, text) => el('button', { className: 'mini', title: text, onclick: e => copy(text, e.currentTarget, T(`${t}已复制，去 NB 粘贴`, `${t} copied. Paste it in NB`)) }, t);
    return el('section', { className: 'here' }, el('h3', {}, T(`正在排 ${no}`, `Scheduling ${no}`), el('span', { className: 'dim' }, T(`${total} 单`, `${total} orders`)), linked() && link.batch === st.batch ? el('span', { className: 'dim' }, T(`分 ${k} 段`, k === 1 ? '1 zone' : `${k} zones`)) : el('select', { 'aria-label': T(`${no} 分几段`, `Zones for ${no}`), onchange: e => { st.k[no] = +e.target.value; seeLine(); } }, [1, 2, 3, 4, 5].map(n => el('option', { value: n, selected: n === k }, T(`分 ${n} 段`, n === 1 ? '1 zone' : `${n} zones`)))),
        el('button', { className: 'link', onclick: () => { here.more = here.more === no ? '' : no; draw(); } }, here.more === no ? T('收起别的', 'Hide the rest') : T('别的功能', 'Everything else'))),
      odd.length > 0 && el('details', { open: true }, el('summary', {}, T(`${odd.length} 单地址可疑，不该排的点「不排」`, `${odd.length} addresses look wrong. Press "Leave out" for the ones that do not belong`)), odd.map(o => el('p', { className: 'out' }, el('span', {}, o.text), el('button', { className: 'mini', onclick: () => { orderPanel()?.vnode.props.onToggleOrder?.(o.id, o.coord); setTimeout(seeLine, 300); } }, on.has(o.id) ? T('不排', 'Leave out') : T('照排', 'Include'))))),
      !zoning && (set ? el('p', { className: 'good' }, T('✓ 起点终点填好了', '✓ Start and end are set')) : E && el('div', { className: 'bar' }, el('button', { className: 'main', onclick: () => act(T('正在填起点终点，先别动 NB', 'Setting start and end. Do not touch NB'), () => spots(E)) }, T('填好起点终点', 'Set start and end')))),
      !zoning && set && el('p', { className: 'tip' }, T('在 NB 选「深度优先」，点「排单」→「单区域排单」→「开始排单」，再点「深度优先」那个的「应用此结果」。', 'In NB pick 「深度优先」, press 「排单」 → 「单区域排单」 → 「开始排单」, then 「应用此结果」 on the 「深度优先」 one. ') + (k > 1 ? T(`然后点「区域框选」，圈 ${k} 个区。`, `Then press 「区域框选」 and draw ${k} zones.`) : T('然后点「应用路径」，看到「已入库」就好了。', 'Then press 「应用路径」. It is saved when NB says 「已入库」.'))),
      zoning && el('p', { className: 'tip' }, rs.length < k ? T(`点「新建」，圈第 ${rs.length + 1} 区。照 1、2、3 的次序圈，号码跟着它编。`, `Press 「新建」 and draw zone ${rs.length + 1}. Keep the order 1, 2, 3. The numbers follow it.`) : loose ? T(`还有 ${loose} 单没分进区，点「自动分配未分组」。`, `${loose} orders are in no zone. Press 「自动分配未分组」.`) : raw ? T(`圈好了 ${rs.length} 个区，点下面改名。`, `${rs.length} zones drawn. Name them below.`) : T('✓ 区名改好了。点「确认并入库」，弹窗里再点一次。存好了，号段自己记下。', '✓ Zones are named. Press 「确认并入库」, then again in the pop-up. The ranges are saved here by themselves.')),
      zoning && raw && rs.length >= k && el('div', { className: 'bar' }, el('button', { className: 'main', onclick: () => nameAll(no) }, T(`改好 ${rs.length} 个区的名字`, `Name the ${rs.length} zones`))),
      k > 1 && zoneMap?.[`${no}-${k}`] && el('label', { className: 'dim' }, el('input', { type: 'checkbox', checked: here.map, onchange: e => { here.map = e.target.checked; seeLine(); } }), T(' 在 NB 地图上画出分区：', ' Draw the zones on the NB map: '), Array.from({ length: k }, (_, i) => { const b = el('b', {}, T(`${i + 1} 区 `, `${i + 1} `)); b.style.color = COLOR[i]; return b; })),
      E && el('details', { open: !!here.hand, ontoggle: e => { here.hand = e.target.open; } }, el('summary', {}, T('点了没填上？自己复制', 'Not filled in? Copy them yourself')), el('div', { className: 'bar' }, cp(T('起点', 'Start'), E[0].join(', ')), cp(T('终点', 'End'), E[1].join(', ')), k > 1 && Array.from({ length: Math.max(k, rs.length) }, (_, i) => cp(`${no}-${i + 1}NB`, `${no}-${i + 1}NB`)))));
  };
  /** 还没排的线：点线号就开始排。said：读过，NB 说没排的，才给「复制细节」 */
  const todoBox = (nos, said) => el('section', {}, el('h3', {}, said ? T(`还没排的 ${nos.length} 条`, `${nos.length} not scheduled yet`) : T('排线：点一条开始', 'Schedule: pick a line')), el('div', { className: 'bar' }, nos.map((no, i) => el('button', { className: i || here.no ? 'mini' : 'mini main', disabled: !!st.busy, onclick: () => start(no) }, no))),
    el('p', { className: 'dim' }, T('点线号，替你勾上整条线、填好起点终点。已经排过的，直接读号段。', 'Press a number to tick the line and set its start and end. If it is already scheduled, its ranges are read instead. '), said && el('button', { className: 'link', onclick: e => copy(detail('线排过了，还说没排'), e.currentTarget, SENT()) }, T('排过了还在这里？复制细节发给 Lin', 'Already scheduled? Copy details for Lin'))));

  /* ---- 人在 NB 里存好一条线：切点在框选面板上，号在页面里，直接记下来，不用再点「读号段」 ---- */
  /** 人刚点过存的那条线。n 勾着几单；cuts 点的时候面板上的号段；old 点之前存过几单；first 点之前的号；ok 看到 NB 说「已入库」了 */
  let saving = null;
  const numbersOf = os => { const m = props().sortedCoordsMap; return os.length && os.every(o => has(m, o.id)) ? JSON.stringify(os.map(o => get(m, o.id))) : ''; };
  const onSave = () => {
    if (st.busy) return; const no = lineNow(), z = zonesOnScreen(); if (!no) return; const os = route(no).orders || [], now = Date.now();
    const on = new Set(props().checkedOrderIds), mine = os.filter(o => on.has(o.id));
    saving = { no, n: mine.length, cuts: z?.no === no ? z.cuts : null, old: storedIn(no), first: numbersOf(mine), ok: false, key: '', at: now, from: now }; here.saved = '';
    for (let t = 500; t <= 15000; t += 500) setTimeout(savedLine, t);
  };
  /**
   * 存上了没有，两样都看：NB 说了「已入库」或「已锁定」，或者单子从没存过变成全存了；存着的单数要和切点对得上。
   * 存完大约 1 秒，NB 才换成照区编的号，所以等号变过、又停住了才算。人已经要收掉这条线（closing）、或者等太久了，就只记切点。
   */
  const savedLine = closing => {
    const w = saving; if (!w) return;
    try {
      if (Date.now() - w.from > 40000) { saving = null; return; }
      if (locked() || /已入库/.test(says())) w.ok = true; if (popup() || !orderPanel() || (zoneText() && !locked())) return;
      const { no } = w, os = route(no).orders || [], L = blank(no), mine = weigh(L, os), cuts = w.cuts || (kOf(no) === 1 && (mine.length || w.n) ? [[1, mine.length || w.n]] : null), end = cuts ? cuts[cuts.length - 1][1] : 0, now = Date.now(), late = closing === true || now - w.from > 15000;
      if (w.ok && !cuts) { saving = null; st.note = T(`${no} 存好了，可是没圈区。一个人跑整条线，先把它改成分 1 段，再点它的号读一遍`, `${no} is saved without zones. If one driver runs the whole line, change it to 1 zone, then press its number to read it`); return draw(); }
      const stored = !!end && mine.length === end && !L.gone; if (!(stored ? w.ok || w.old < end : w.ok && late && os.length >= end)) return;
      const key = stored ? numbersOf(mine) : ''; if (key !== w.key) { w.key = key; w.at = now; }
      const still = now - w.at, settled = !!key && still >= (cuts.length > 1 && key === w.first ? 6000 : 1400); if (!settled && !late) return;
      if (settled) { const m = props().sortedCoordsMap; number(L, mine, new Map(mine.map(o => [o.id, get(m, o.id) + 1]))); if (!late && (L.bad || wrongPlace(L, cuts))) return; } // 可能还是照区编号之前的，再等等
      else { Object.assign(L, { scheduled: end, todo: false, warn: os.length > end ? [unsorted(os.length - end)] : [] }); keep(L, Array.from({ length: end }, (_, i) => ({ n: i + 1, driver: '', fsa: '' }))); }
      saving = null; here.saved = no; here.no = ''; (st.cuts[st.sub] ??= {})[no] = cuts; st.even[no] = false; save(); st.lines[no] = L; sendLines([no]); const v = lineView(L), n = v.rows.length;
      st.fine = st.note = T(`✓ ${no} 存好了，${n} 段${linked() ? '，送去网站了' : ''}`, `✓ ${no} is saved, ${n} range${n === 1 ? '' : 's'}${linked() ? ', sent to the site' : ''}`);
      if (!closing) done(st.note, v.notes.length ? T('有要看的，写在面板上。', 'There is something to check in the panel.') : T('点下一条线的号，接着排。这一条不用自己收。', 'Press the next line number to go on. No need to clear this one.'));
      try { outline(''); } catch { here.on = []; here.key = ''; } draw();
    } catch { /* NB 正在换页面，下一次再看 */ }
  };
