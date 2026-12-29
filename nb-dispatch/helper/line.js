  /* ---- 一条一条排。拼进 page.js 的闭包，用它的函数和 st ----
   * 点线号：书签替人勾上整条线、填好起点终点，把分区图描在 NB 的地图上。人排完，点一下「圈好 n 个区」（zone.js），看一眼再存。不用回网站一个一个复制。
   * 会点的：线路前面的勾选框、「地图选点」、每个区的「改名」，上一条存好以后的「结束排单并清空」。「排单」「应用此结果」「确认并入库」由人点。
   * 怎么点照 /yow-nb-dispatch 技能的脚本，2026-12-25 在真 NB 上排过 11 条线。填不上就停，下面还能自己复制。 ---- */
  const ENDS = __ENDS__, COLOR = ['#2563eb', '#dc2626', '#16a34a', '#c026d3', '#d97706', '#0891b2'];
  /**
   * no 正在排哪条；ids 书签替人勾的那些单；saved 刚存好的线；more 排这条的时候别的功能也展开；map 要不要在 NB 地图上描分区图；
   * at 做到哪一步（point.js 的 stage），step 是面板上的第几步；hush 到什么时候以前 NB 在算路线；own 书签圈不准、要人自己圈的线；sure 说过「没看到用上的路线」的线
   */
  const here = { no: '', ids: null, saved: '', more: '', map: true, on: [], key: '', was: '', at: '', step: 0, hush: 0, own: '', sure: '' };
  /** 结果用上了没有：用上以后 NB 停在排单状态 */
  const applied = () => !!btn('结束排单并清空'), looseNow = () => regions().find(r => r.name === '未分组')?.n || 0;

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
  const boxesOf = () => [...document.querySelectorAll('input')].filter(i => /经纬度/.test(i.placeholder)), spotted = E => { const v = boxesOf().map(i => i.value.split(',').map(Number)); return E.every((e, i) => (v.length === 2 ? [v[i]] : v).some(t => Math.hypot(t[0] - e[0], t[1] - e[1]) < 0.0005)); };
  /** 填起点终点：点「地图选点」，再当作在地图上点了那个位置，填完看一眼对不对。wait：怎么等，自动排线要能半路停 */
  const spots = async (E, wait = S) => {
    const g = need(window.google?.maps, strange('NB 的地图还没好', 'The NB map is not ready')), b = btns('地图选点'); need(b.length >= 2, strange('NB 里没看到「地图选点」', 'Cannot find 「地图选点」 in NB'));
    for (const i of [0, 1]) { b[i].click(); await wait(400); g.event.trigger(theMap(), 'click', { latLng: new g.LatLng(E[i][0], E[i][1]), stop() {} }); await wait(600); }
    if (!spotted(E)) { st.trace = `经纬度框：${boxesOf().map(i => i.value || '空').join(' ')}，地图 ${maps().length} 个`; throw strange('起点终点没填上', 'Start and end were not set'); }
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
    if (st.busy) return; st.note = st.diag = ''; st.stop = false; st.busy = text; draw();
    try { await f(); } catch (e) { fail(e); }
    st.busy = ''; st.halt = false; try { seeLine(); } catch { /* NB 正在换页面 */ } draw(true);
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
      Object.assign(here, { no, ids: new Set(os.map(o => o.id)), saved: '', step: 0, hush: 0, own: '', sure: '' }); await loadZones();
      // 测试单、没有坐标的、定位到外省外国的，先去掉勾，不然会把整条线拉歪。面板上写着，点「照排」能勾回来
      const odd = oddNow(no), out = odd.filter(o => o.why !== 'far'), good = os.filter(o => !odd.some(x => x.id === o.id)); for (const o of out) orderPanel().vnode.props.onToggleOrder?.(o.id, os.find(x => x.id === o.id).coord);
      if (out.length) await until(() => picked() === os.length - out.length, 3000); try { if (good.length) fit(good.map(o => o.coord)); } catch { /* 地图没移过去，不要紧 */ }
      await S(600); await spots(need(endsOf(no), T('这条线没有现成的起点终点，自己定', 'No saved start and end for this line. Set them yourself')));
      done(T(`✓ ${no} 勾好了，起点终点也填好了`, `✓ ${no} is ticked, start and end are set`), T('接着点 NB 的「排单」，就是画了圈的那个。', 'Now press 「排单」 in NB, the button with the ring around it.') + (out.length ? T(`有 ${out.length} 单先没勾，写在面板上。`, ` ${out.length} ${out.length === 1 ? 'order was' : 'orders were'} left out. See the panel.`) : ''));
    });
    if (old) await read(no); // 排过了，直接读号段
  };
  /** 人自己圈的：照次序改名 */
  const nameAll = no => act(T(`正在改 ${no} 的区名，先别动 NB`, `Naming the zones of ${no}. Do not touch NB`), () => nameZones(no, () => { /* 就几秒，不用说改到哪个 */ }));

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
    if (st.busy) return; const no = lineNow(), was = here.no; here.no = no && lineDue(no) ? no : ''; if (here.no !== was) here.step = 0; if (here.no && !zoneMap && Date.now() - (here.asked || 0) > 30000) { here.asked = Date.now(); loadZones().then(seeLine); } // 没下载下来，过半分钟再试
    try { outline(here.no); } catch { here.on = []; here.key = ''; here.map = false; }
    here.at = stage().at; const E = here.no && endsOf(here.no), key = here.no && JSON.stringify([here.no, here.at, here.map, kOf(here.no), regions(), E && spotted(E), [...(orderPanel()?.props.checkedOrderIds || [])].length]); if (key !== here.was) { here.was = key; draw(); }
  };
  /** 这条线上要看一眼的单 */
  const oddNow = no => suspects(no, route(no).orders || []);
  const WHY = w => ({ test: T('测试单', 'Test order'), none: T('没有坐标', 'No location'), away: T('定位到外地去了', 'Located in another city'), far: T('位置像是错的', 'Location looks wrong') })[w];
  /** 正在排的这条：一共几步，做到第几步。该点 NB 的哪个按钮，point.js 在那个按钮上画圈 */
  const hereBox = () => {
    const { no } = here; if (!no) return null;
    const { at } = stage(), k = kOf(no), E = endsOf(no), rs = drawn(), zoning = !!zoneText(), map = zoneMap?.[`${no}-${k}`], total = st.totals.find(x => x.no === no)?.total ?? '', p = orderPanel()?.props, on = new Set(p?.checkedOrderIds), odd = zoning || !p ? [] : oddNow(no);
    const now = here.step = { ends: 1, solve: 2, calc: 2, poor: 2, zone: 3, path: 3, save: 4 }[at] || here.step || 1, btn1 = (t, f, main = true) => el('button', { className: main ? 'main' : '', disabled: !!st.busy, onclick: f }, t), byHand = T(`点 NB 的「区域框选」，照地图上画的线，按 1、2、3 的次序圈 ${k} 个区`, `Press 「区域框选」 in NB and draw ${k} zones along the lines on the map, in the order 1, 2, 3`);
    const li = (i, ...kids) => el('li', { className: i < now ? 'ok' : i === now ? 'now' : '' }, el('b', {}, i < now ? '✓' : String(i)), el('div', {}, ...kids));
    const cp = (t, text) => el('button', { className: 'mini', title: text, onclick: e => copy(text, e.currentTarget, T(`${t}已复制，去 NB 粘贴`, `${t} copied. Paste it in NB`)) }, t);
    const draw3 = () => {
      if (now > 3) return T(`圈好了：${rs.map((r, i) => `${i + 1} 区 ${r.n}`).join('，')}`, `Drawn: ${rs.map((r, i) => `zone ${i + 1} ${r.n}`).join(', ')}`); if (!rs.length) return !map ? byHand : here.own === no ? [byHand, ' ', btn1(T('让书签再圈一次', 'Let the bookmark try again'), () => zoneAll(no), false)] : [btn1(T(`圈好 ${k} 个区`, `Draw the ${k} zones`), () => zoneAll(no), now === 3), now === 3 && el('p', { className: 'dim' }, T('书签替你圈、替你改名，不会存。想自己圈，点 NB 的「区域框选」', 'The bookmark draws and names them, and does not save. To draw them yourself, press 「区域框选」 in NB'))];
      if (rs.length < k) return T(`点「新建」，圈第 ${rs.length + 1} 区。照 1、2、3 的次序圈，号码跟着它编`, `Press 「新建」 and draw zone ${rs.length + 1}. Keep the order 1, 2, 3. The numbers follow it`);
      return looseNow() ? T(`还有 ${looseNow()} 单没分进区，点「自动分配未分组」`, `${looseNow()} orders are in no zone. Press 「自动分配未分组」`) : [T(`圈了 ${rs.length} 个区。`, `${rs.length} zones drawn. `), btn1(T(`改好 ${rs.length} 个区的名字`, `Name the ${rs.length} zones`), () => nameAll(no))];
    };
    return el('section', { className: 'here' }, el('h3', {}, T(`正在排 ${no}`, `Scheduling ${no}`), el('span', { className: 'dim' }, T(`${total} 单`, `${total} orders`)), linked() && link.batch === st.batch ? el('span', { className: 'dim' }, T(`分 ${k} 段`, k === 1 ? '1 zone' : `${k} zones`)) : el('select', { 'aria-label': T(`${no} 分几段`, `Zones for ${no}`), onchange: e => { st.k[no] = +e.target.value; seeLine(); } }, [1, 2, 3, 4, 5].map(n => el('option', { value: n, selected: n === k }, T(`分 ${n} 段`, n === 1 ? '1 zone' : `${n} zones`)))),
        el('button', { className: 'link', onclick: () => { here.more = here.more === no ? '' : no; draw(); } }, here.more === no ? T('收起别的', 'Hide the rest') : T('别的功能', 'Everything else'))),
      odd.length > 0 && now < 3 && el('details', { open: !here.fold, ontoggle: e => { here.fold = !e.target.open; } }, el('summary', {}, T(`${odd.length} 单要看一眼，排不排点一下`, `${odd.length} ${odd.length === 1 ? 'order' : 'orders'} to check. Include or leave out`)), odd.map(o => el('p', { className: 'out' }, el('span', {}, el('b', {}, WHY(o.why) + (on.has(o.id) ? '' : T('，没勾', ', left out'))), ` ${o.text}`), el('button', { className: 'mini', onclick: () => { orderPanel()?.vnode.props.onToggleOrder?.(o.id, route(no).orders.find(x => x.id === o.id)?.coord); setTimeout(seeLine, 300); } }, on.has(o.id) ? T('不排', 'Leave out') : T('照排', 'Include')))), odd.some(o => !on.has(o.id)) && el('p', { className: 'dim' }, T('没勾的不会排进去。最后告诉 Lin 是哪几单', 'Orders left out are not scheduled. Tell Lin which ones at the end'))),
      el('ol', { className: 'steps' },
        li(1, now === 1 && E ? btn1(T('填好起点终点', 'Set start and end'), () => act(T('正在填起点终点，先别动 NB', 'Setting start and end. Do not touch NB'), () => spots(E))) : now === 1 ? T('在 NB 里定起点、终点', 'Set the start and end in NB') : T(`勾了 ${on.size} 单，起点终点填好了`, `${on.size} orders ticked, start and end are set`)),
        li(2, now > 2 ? T('路线排好了', 'The route is applied') : at === 'calc' ? T('NB 正在算路线，等一会儿', 'NB is working out the route. Wait a moment') : at === 'poor' ? el('span', { className: 'warn' }, T('写着「直线估算」：NB 的路网正忙，这次的不能用。点「关闭」，等 20 秒再点「排单」', 'It says 「直线估算」 (straight-line estimate): the NB road network is busy, so do not use this result. Press 「关闭」, wait 20 seconds, then press 「排单」 again'))
          : T('点「排单」→「单区域排单」→「开始排单」，再点「深度优先」那张的「应用此结果」', 'Press 「排单」 → 「单区域排单」 → 「开始排单」, then 「应用此结果」 on the 「深度优先」 card')),
        k > 1 ? li(3, draw3()) : li(3, T('点「应用路径」，看到「已入库」就存好了', 'Press 「应用路径」. It is saved when NB says 「已入库」')),
        k > 1 && li(4, T('看一眼 NB 地图，点「确认并入库」，弹窗里再点一次', 'Look at the NB map, press 「确认并入库」, then again in the pop-up'))),
      k > 1 && map && el('label', { className: 'dim' }, el('input', { type: 'checkbox', checked: here.map, onchange: e => { here.map = e.target.checked; seeLine(); } }), T(' 在 NB 地图上画出分区：', ' Show the zones on the NB map: '), Array.from({ length: k }, (_, i) => { const b = el('b', {}, T(`${i + 1} 区 `, `${i + 1} `)); b.style.color = COLOR[i]; return b; })),
      E && el('details', { open: !!here.hand, ontoggle: e => { here.hand = e.target.open; } }, el('summary', {}, T('没填上？自己复制', 'Not filled in? Copy them yourself')), el('div', { className: 'bar' }, cp(T('起点', 'Start'), E[0].join(', ')), cp(T('终点', 'End'), E[1].join(', ')), k > 1 && Array.from({ length: Math.max(k, rs.length) }, (_, i) => cp(`${no}-${i + 1}NB`, `${no}-${i + 1}NB`)))));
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
