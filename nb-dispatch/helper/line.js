  /* ---- 一条一条排。拼进 page.js 的闭包，用它的函数和 st ----
   * 点线号：书签替人勾上整条线、填好起点终点，把分区图描在 NB 的地图上。人排完，点一下「圈好 n 个区」（zone.js），看一眼再存。不用回网站一个一个复制。
   * 会点的：线路前面的勾选框、「地图选点」、每个区的「改名」，上一条存好以后的「结束排单并清空」。「排单」「应用此结果」「确认并入库」由人点。
   * 怎么点照 /yow-nb-dispatch 技能的脚本，2026-12-25 在真 NB 上排过 11 条线。填不上就停，下面写着自己怎么填。 ---- */
  const ENDS = __ENDS__, COLOR = ['#2563eb', '#dc2626', '#16a34a', '#c026d3', '#d97706', '#0891b2'];
  /**
   * no 正在排哪条；ids 书签替人勾的那些单；saved 刚存好的线；more 排这条的时候别的功能也展开；map 要不要在 NB 地图上描分区图；
   * at 做到哪一步（point.js 的 stage），step 是面板上的第几步；hush 到什么时候以前 NB 在算路线；own 书签圈不准、要人自己圈的线；sure 说过「没看到用上的路线」的线；kept 存好时圈着哪几个区
   */
  const here = { no: '', ids: null, saved: '', more: '', map: true, on: [], key: '', was: '', at: '', step: 0, hush: 0, own: '', sure: '', kept: '' };
  /**
   * 「应用此结果」只是预览，还没存：排进去的单在页面里有了号，但没存过。真存了（「应用路径」「确认并入库」），NB 才锁定，才有「结束排单并清空」。
   * unsaved 勾着、没存过的单；applied 它们排进预览了没有；planned 这条线排进预览的单，圈区、存的都是它们；missed 后来才勾上、没排进去的几单
   */
  const unsaved = () => { const p = orderPanel()?.props; return p ? [...(p.checkedOrderIds || [])].filter(i => !has(p.storedOrders, i)) : []; }, missed = () => { const m = orderPanel()?.props.sortedCoordsMap; return unsaved().filter(i => !has(m, i)).length; };
  const applied = () => { const n = unsaved().length; return n > 0 && missed() <= n * 0.1; }, planned = no => { const { sortedCoordsMap: m, storedOrders: s } = props(); return (route(no).orders || []).filter(o => has(m, o.id) && !has(s, o.id)); };
  const looseNow = () => regions().find(r => r.name === '未分组')?.n || 0;
  /** 存好以后在 NB 里派了司机，NB 自己解了锁，圈的区和勾都还留着，看上去像还没存。区和存好时一样，就是存过的 */
  const zoneKey = () => drawn().map(r => `${r.name} ${r.n}`).join(), kept = () => !!here.kept && here.kept === zoneKey();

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
    await S(0); const r = btn('应用此结果'); if (r) { btn('关闭', r.closest(WIN) || document)?.click(); await S(500); }
    await settle(); btns('退出框选')[0]?.click(); await S(300); await settle();
  };
  /** 起点、终点：今天这条线真的头一单和最后一单（1 区离仓库最近的、最后一区离它最远的），和书签排的次序对得上。分区图没下载到，用平常那种分法存着的；飞单随便两处 */
  let endsAt = ['', null]; const endsOf = no => {
    if (flying(no)) return FLY_ENDS; const k = kOf(no), key = [st.sub, no].join(); if (endsAt[0] === key && (endsAt[2] === k || (k === 1 && spotted(endsAt[1])))) return endsAt[1]; // 算好了就不再变。改成一个人跑整条，填过的照用
    const map = zoneMap?.[`${no}-${k}`], all = partOf(no)?.orders || [], why = oddOf(no, all), pts = all.filter((o, i) => !why[i]).map(o => o.coord), p = pts.length > k * 3 && (map || k === 1) && NBPlan.split(pts, k, map, C.inRing);
    const e = ENDS[`${no}-${k}`] || ENDS[`${no}-${kUsual(no)}`], old = e && [e.slice(0, 2), e.slice(2)], E = p && p.counts.every(Boolean) ? NBTour.ends(pts, p.zone, k) : old; if (E && (E !== old || spotted(E))) endsAt = [key, E, k]; return E;
  };
  /** 动一下 NB：写着在做什么，出了错说清楚 */
  const act = async (text, f) => {
    if (st.busy) return; st.note = st.diag = ''; st.stop = false; st.busy = text; draw();
    try { await f(); } catch (e) { fail(e); }
    st.busy = ''; try { seeLine(); } catch { /* NB 正在换页面 */ } draw(true);
  };
  /** 上一条存好了，NB 还停在排单状态：先把号记下，再替人收掉。还没存的不碰，guard 会说。书签替人勾了、人还没排的，勾着的都派完了的，也收掉 */
  const closeSaved = async () => {
    if (!orderPanel() || popup() || !(picked() || btn('结束排单并清空') || btn('退出框选'))) return;
    if (saving) { await until(() => { savedLine(); return !saving; }, 4000); savedLine(true); saving = null; }
    const on = [...props().checkedOrderIds], idle = !btn('结束排单并清空') && !btn('退出框选') && !applied();
    if (idle ? on.length && (on.every(i => here.ids?.has(i)) || on.every(i => get(props().orderDriverMap, i))) : on.every(i => has(props().storedOrders, i)) && (locked() || kept() || (on.length && !!here.saved && !zoneText() && here.saved === lineNow()))) await tidy();
  };
  /** 开始排一条线 */
  const start = async no => {
    if (st.busy) return; let old = false; const f = part(() => strays(no)); if (f && !f.wait) return f.put ? flyGive(no) : flySolve(no); // 整条派完了，剩下的是飞单
    await act(T(`正在准备 ${no}，先别动 NB`, `Getting ${no} ready. Do not touch NB`), async () => {
      await ready();
      need(!lineGone(no), T(`${no} 整条都派完了`, `All of ${no} is assigned`));
      need((await openLine(no)).os, T('单子没加载出来，再点一次', 'Orders did not load. Try again')); await until(() => loaded(no), 4000);
      const os = route(no).orders; if ((old = saved(no))) return;
      need(head(no).querySelector('.el-checkbox'), strange('线路前面没有勾选框，自己勾', 'No tick box on the line. Tick it yourself')).click();
      const n = undone(no).length; await until(() => picked() >= n, 8000); need(picked(), strange('没勾上整条线，自己勾', 'Could not tick the whole line. Tick it yourself')); // 有司机的，12/30 以前 NB 不勾，现在会一起勾上，下面去掉
      Object.assign(here, { no, ids: new Set(undone(no).map(o => o.id)), saved: '', step: 0, hush: 0, own: '', sure: '' }); fly.no = ''; endsAt = ['', null]; await loadZones();
      // 测试单、没有坐标的、定位到外省外国的、位置像是错的，先去掉勾，不然会把整条线拉歪。面板上写着，点「照排」能勾回来。一下子挑出好几单位置不对，多半是范围没下载到、或者分区改过，就只列出来
      const on = new Set(props().checkedOrderIds), odd = oddNow(no), pull = !!lineMap?.[no] && odd.filter(o => o.why === 'far').length <= 8, out = odd.filter(o => (o.why !== 'far' || pull) && on.has(o.id)), given = os.filter(o => on.has(o.id) && !here.ids.has(o.id)), good = undone(no).filter(o => !odd.some(x => x.id === o.id)); for (const o of [...given, ...out]) orderPanel().vnode.props.onToggleOrder?.(o.id, os.find(x => x.id === o.id).coord);
      const left = on.size - out.length - given.length; if (out.length + given.length) await until(() => picked() === left, 3000); if (given.length) need(picked() === left, strange(`有 ${given.length} 单已经派过人，没去掉勾。点 NB 的「清空」再来`, `${given.length} assigned orders could not be unticked. Press 「清空」 in NB and try again`)); try { if (good.length) fit(good.map(o => o.coord)); } catch { /* 地图没移过去，不要紧 */ }
      await S(600); await spots(need(endsOf(no), T('这条线没有现成的起点终点，自己定', 'No saved start and end for this line. Set them yourself')));
      done(T(`✓ ${no} 勾好了，起点终点也填好了`, `✓ ${no} is ticked, start and end are set`), T('接着点 NB 的「排单」，就是画了圈的那个。', 'Now press 「排单」 in NB, the button with the ring around it.') + (out.length ? T(`有 ${out.length} 单先没勾，写在面板上。`, ` ${out.length} ${out.length === 1 ? 'order was' : 'orders were'} left out. See the panel.`) : ''));
    });
    if (old) await read(no); // 排过了，直接读号段
  };
  /** 人自己圈的：照次序改名 */
  const nameAll = no => act(T(`正在改 ${no} 的区名，先别动 NB`, `Naming the zones of ${no}. Do not touch NB`), () => nameZones(no, () => { /* 就几秒，不用说改到哪个 */ }));

  /* ---- 正在排哪条，下一步做什么 ---- */
  /** 这条线还要不要弄：框选面板开着、还没存，或者大半没存过 */
  const lineDue = no => { if (flying(no)) return unsaved().length > 0; if (zoneText()) return !locked() && !kept(); const r = orderPanel() && st.totals.some(l => l.no === no) && route(no); return !!r && !!r.orders?.length && !lineGone(no) && !saved(no); };
  /** 分区图描在 NB 的地图上，照着圈。只是画上去的线，鼠标点得穿，圈区不受影响。no 空着就收掉 */
  const outline = no => {
    const k = no && here.map ? `${no}-${kOf(no)}` : '', t = zoneMap?.[k], key = t ? k : ''; if (key === here.key) return;
    here.on.forEach(s => s.setMap(null)); here.on = []; here.key = key; if (!t) return;
    const g = window.google.maps, map = theMap();
    t.forEach((z, i) => { for (const r of z.rings) here.on.push(new g.Polygon({ map, paths: r.map(([lng, lat]) => ({ lat, lng })), clickable: false, strokeColor: COLOR[i], strokeWeight: 3, strokeOpacity: 0.9, fillColor: COLOR[i], fillOpacity: 0.06, zIndex: 1 })); });
  };
  /** 每 2.5 秒、每次点过 NB 之后看一眼：换了条线、圈了个区、填上了起点终点，面板跟着换 */
  const seeLine = () => {
    if (st.busy) return; if (locked()) here.kept = zoneKey(); else if (!kept()) here.kept = '';
    const no = lineNow(), was = here.no; here.no = no && lineDue(no) ? no : ''; if (here.no !== was) here.step = 0; if (here.no && !zoneMap && Date.now() - (here.asked || 0) > 30000) { here.asked = Date.now(); loadZones().then(seeLine); } // 没下载下来，过半分钟再试
    try { outline(flying(here.no) ? '' : here.no); } catch { here.on = []; here.key = ''; here.map = false; }
    here.at = stage().at; const E = here.no && endsOf(here.no), key = here.no && JSON.stringify([here.no, here.at, here.map, kOf(here.no), regions(), E && spotted(E), missed(), [...(orderPanel()?.props.checkedOrderIds || [])].length]); if (key !== here.was) { here.was = key; draw(); }
  };
  /** 这条线上要看一眼的单 */
  const oddNow = no => suspects(no, route(no).orders || []);
  /** 没勾、没存过、也没派的：人去掉的，或者在 NB 的「疑似飞单」窗口里排除的。不列出来，就没人记得还有这几单 */
  const leftNow = (no, on, odd) => { const { storedOrders: s, orderDriverMap: d } = props(); return (route(no).orders || []).filter(o => !on.has(o.id) && !has(s, o.id) && !has(d, o.id) && !odd.some(x => x.id === o.id)).map(o => ({ id: o.id, why: '', text: [o.id, o.address, o.postalCode].filter(Boolean).join(' | ') })); };
  const WHY = w => ({ test: T('测试单', 'Test order'), none: T('没有坐标', 'No location'), away: T('定位到外地去了', 'Located in another city'), far: T('位置像是错的', 'Location looks wrong') })[w];
  /** 正在排的这条：一共几步，做到第几步。该点 NB 的哪个按钮，point.js 在那个按钮上画圈 */
  const hereBox = () => {
    const { no } = here; if (!no) return null; if (flying(no)) return flySteps(no);
    const { at } = stage(), k = kOf(no), E = endsOf(no), rs = drawn(), zoning = !!zoneText(), map = zoneMap?.[`${no}-${k}`], total = st.totals.find(x => x.no === no)?.total ?? '', p = orderPanel()?.props, on = new Set(p?.checkedOrderIds), sus = !p ? [] : oddNow(no), left = !p ? [] : leftNow(no, on, sus), late = missed();
    const now = here.step = { ends: 1, solve: 2, fly: 2, calc: 2, poor: 2, zone: 3, path: 3, save: 4 }[at] || here.step || 1, btn1 = (t, f, main = true) => el('button', { className: main ? 'main' : '', disabled: !!st.busy, onclick: f }, t), odd = (left.length > 12 ? sus : [...sus, ...left]).filter(o => now < 3 || !on.has(o.id)), byHand = T(`点 NB 的「区域框选」，照地图上画的线，按 1、2、3 的次序圈 ${k} 个区`, `Press 「区域框选」 in NB and draw ${k} zones along the lines on the map, in the order 1, 2, 3`);
    const li = (i, ...kids) => el('li', { className: i < now ? 'ok' : i === now ? 'now' : '' }, el('b', {}, i < now ? '✓' : String(i)), el('div', {}, ...kids));
    const miss = late > 0 && el('p', { className: 'warn' }, T(`有 ${late} 单勾着，没排进这条路线。要排进去，就再点一次「排单」`, `${late} ticked ${late === 1 ? 'order is' : 'orders are'} not in this route. To include ${late === 1 ? 'it' : 'them'}, press 「排单」 again`));
    const cp = (t, text) => el('button', { className: 'mini', title: text, onclick: e => copy(text, e.currentTarget, T(`${t}已复制，去 NB 粘贴`, `${t} copied. Paste it in NB`)) }, t);
    const draw3 = () => {
      if (zoning && from1()) return T('编号选成了「每区从 1 起」，号段会对不上。点「各区域连续」', 'The numbering is set to 「每区从 1 起」 (restart in every zone), so the ranges would be wrong. Press 「各区域连续」');
      if (now > 3) return T(`圈好了：${rs.map((r, i) => `${i + 1} 区 ${r.n}`).join('，')}`, `Drawn: ${rs.map((r, i) => `zone ${i + 1} ${r.n}`).join(', ')}`); if (!rs.length) return !map ? byHand : here.own === no ? [byHand, ' ', btn1(T('让书签再圈一次', 'Let the bookmark try again'), () => zoneAll(no), false)] : [btn1(T(`圈好 ${k} 个区`, `Draw the ${k} zones`), () => zoneAll(no), now === 3), now === 3 && el('p', { className: 'dim' }, T('书签替你圈、替你改名，不会存。想自己圈，点 NB 的「区域框选」', 'The bookmark draws and names them, and does not save. To draw them yourself, press 「区域框选」 in NB'), ownCuts(no) && T(`。不圈也行：直接点「应用路径」，书签照自己排的 ${k} 段记号段`, `. You can also skip the zones: press 「应用路径」 and the bookmark records its own ${k} ranges`))];
      if (rs.length < k) return T(`点「新建」，圈第 ${rs.length + 1} 区。照 1、2、3 的次序圈，号码跟着它编`, `Press 「新建」 and draw zone ${rs.length + 1}. Keep the order 1, 2, 3. The numbers follow it`);
      return looseNow() ? T(`还有 ${looseNow()} 单没分进区，点「自动分配未分组」`, `${looseNow()} orders are in no zone. Press 「自动分配未分组」`) : [T(`圈了 ${rs.length} 个区。`, `${rs.length} zones drawn. `), btn1(T(`改好 ${rs.length} 个区的名字`, `Name the ${rs.length} zones`), () => nameAll(no))];
    };
    return el('section', { className: 'here' }, el('h3', {}, T(`正在排 ${no}`, `Scheduling ${no}`), el('span', { className: 'dim', title: T(`NB 上叫 ${route(no).routeNo}`, `${route(no).routeNo} in NB`) }, T(`${total} 单`, `${total} orders`)), linked() && link.batch === st.batch ? el('span', { className: 'dim' }, T(`分 ${k} 段`, k === 1 ? '1 zone' : `${k} zones`)) : el('select', { 'aria-label': T(`${no} 分几段`, `Zones for ${no}`), onchange: e => { st.k[no] = +e.target.value; seeLine(); } }, [1, 2, 3, 4, 5].map(n => el('option', { value: n, selected: n === k }, T(`分 ${n} 段`, n === 1 ? '1 zone' : `${n} zones`)))),
        el('button', { className: 'link', onclick: () => { here.more = here.more === no ? '' : no; draw(); } }, here.more === no ? T('收起别的', 'Hide the rest') : T('别的功能', 'Everything else'))),
      odd.length > 0 && el('details', { open: !here.fold, ontoggle: e => { here.fold = !e.target.open; } }, el('summary', {}, now < 3 ? T(`${odd.length} 单像飞单，排不排点一下`, `${odd.length} ${odd.length === 1 ? 'order looks' : 'orders look'} stray. Include or leave out`) : T(`${odd.length} 单飞单没排进去`, `${odd.length} stray ${odd.length === 1 ? 'order' : 'orders'} left out`)), odd.map(o => el('p', { className: 'out' }, el('span', {}, el('b', {}, [WHY(o.why), !on.has(o.id) && T('没勾', 'left out')].filter(Boolean).join(T('，', ', '))), ` ${o.text}`), now < 3 && el('button', { className: 'mini', onclick: () => { orderPanel()?.vnode.props.onToggleOrder?.(o.id, route(no).orders.find(x => x.id === o.id)?.coord); setTimeout(seeLine, 300); } }, on.has(o.id) ? T('不排', 'Leave out') : T('照排', 'Include')))), odd.some(o => !on.has(o.id)) && el('p', { className: 'dim' }, T(`没勾的不会排进去。这条线派完以后，在「飞单」里排给 Lin`, `Orders left out are not scheduled. When the line is assigned, give them to Lin under "Stray orders"`))),
      left.length > 12 && now < 3 && el('p', { className: 'dim' }, T(`这条线还有 ${left.length} 单没勾，不会排进去`, `${left.length} orders of this line are not ticked and will not be scheduled`)),
      el('ol', { className: 'steps' },
        li(1, now === 1 && E ? btn1(T('填好起点终点', 'Set start and end'), () => act(T('正在填起点终点，先别动 NB', 'Setting start and end. Do not touch NB'), () => spots(E))) : now === 1 ? T('在 NB 里定起点、终点', 'Set the start and end in NB') : T(`勾了 ${on.size} 单，起点终点填好了`, `${on.size} orders ticked, start and end are set`)),
        li(2, now > 2 ? T('路线排好了', 'The route is applied') : at === 'fly' ? T('NB 觉得有几单离得远，乡下的单常这样。点「保留全部并继续排单」。别点蓝色的「排除」：排除了就不会排进去', 'NB thinks some orders are too far away. Country orders often are. Press 「保留全部并继续排单」 (keep all). Do not press the blue 「排除」 (exclude): those orders would not be scheduled')
          : at === 'calc' ? T('NB 正在算路线，等一会儿', 'NB is working out the route. Wait a moment') : at === 'poor' ? el('span', { className: 'warn' }, T('写着「直线估算」：NB 的路网正忙，这次的不能用。点「关闭」，等 20 秒再点「排单」', 'It says 「直线估算」 (straight-line estimate): the NB road network is busy, so do not use this result. Press 「关闭」, wait 20 seconds, then press 「排单」 again'))
          : T('点「排单」→「单区域排单」→「开始排单」，再点「深度优先」那张的「应用此结果」', 'Press 「排单」 → 「单区域排单」 → 「开始排单」, then 「应用此结果」 on the 「深度优先」 card'), orderNote(no, now)),
        k > 1 ? li(3, draw3(), now > 2 && miss) : li(3, T('点「应用路径」，看到「已入库」就存好了', 'Press 「应用路径」. It is saved when NB says 「已入库」'), now > 2 && miss),
        k > 1 && li(4, T('看一眼 NB 地图，点「确认并入库」，弹窗里再点一次', 'Look at the NB map, press 「确认并入库」, then again in the pop-up'))),
      k > 1 && map && el('label', { className: 'dim' }, el('input', { type: 'checkbox', checked: here.map, onchange: e => { here.map = e.target.checked; seeLine(); } }), T(' 在 NB 地图上画出分区：', ' Show the zones on the NB map: '), Array.from({ length: k }, (_, i) => { const b = el('b', {}, T(`${i + 1} 区 `, `${i + 1} `)); b.style.color = COLOR[i]; return b; })),
      E && el('details', { open: !!here.hand, ontoggle: e => { here.hand = e.target.open; } }, el('summary', {}, T('没填上？自己来', 'Not filled in? Do it by hand')), el('p', { className: 'dim' }, T('起点终点那两格不能粘贴。点格子旁边的「地图选点」，再点一下 NB 地图：', 'You cannot paste into the start and end boxes. Press 「地图选点」 next to the box, then click the NB map: ') + (k > 1 ? T(`起点在 1 区靠外的一头，终点在 ${k} 区靠外的一头，差一点没关系。`, `the start is at the outer end of zone 1, the end at the outer end of zone ${k}. It need not be exact.`) : T('起点、终点在这条线的两头，差一点没关系。', 'the start and the end are at the two ends of the line. It need not be exact.'))),
        k > 1 && el('div', { className: 'bar' }, el('span', { className: 'dim' }, T('区名点一下就复制：', 'Press a zone name to copy it:')), Array.from({ length: Math.max(k, rs.length) }, (_, i) => cp(`${no}-${i + 1}NB`, `${no}-${i + 1}NB`)))));
  };
  /** 还没排的线：点线号就开始排。said：读过，NB 说没排的，才给「复制细节」 */
  const todoBox = (nos, said) => el('section', {}, el('h3', {}, said ? T(`1 排线：还没排的 ${nos.length} 条`, `1 Schedule: ${nos.length} to go`) : T('1 排线：点一条开始', '1 Schedule: pick a line')), el('div', { className: 'bar' }, nos.map((no, i) => el('button', { className: i || here.no || atWork() ? 'mini' : 'mini main', disabled: !!st.busy, onclick: () => start(no) }, no))),
    el('p', { className: 'dim' }, T('点线号，替你勾上整条线、填好起点终点。已经排过的，直接读号段。', 'Press a number to tick the line and set its start and end. If it is already scheduled, its ranges are read instead. '), said && el('button', { className: 'link', onclick: e => copy(detail('线排过了，还说没排'), e.currentTarget, SENT()) }, T('排过了还在这里？复制细节发给 Lin', 'Already scheduled? Copy details for Lin'))));

  /* ---- 人在 NB 里存好一条线：切点在框选面板上，号在页面里，直接记下来，不用再点「读号段」 ---- */
  /** 接着该排哪条：照面板上的次序，头一条没存过的。单子还没加载的，看 NB 写的排了几单 */
  const nextUp = () => waiting(views()).find(no => { const r = partOf(no); return r?.orders?.length ? !saved(no) : !(r?.routedOrderCount >= r?.orderCount); });
  /** 人刚点过存的那条线。n 勾着几单；cuts 点的时候面板上的号段；old 点之前存过几单；skip 点之前已经派掉的，它们的号是上一次的，不算；first 点之前的号；ok 看到 NB 说「已入库」了 */
  let saving = null;
  const numbersOf = os => { const m = props().sortedCoordsMap; return os.length && os.every(o => has(m, o.id)) ? JSON.stringify(os.map(o => get(m, o.id))) : ''; };
  const onSave = () => {
    if (st.busy) return; const no = lineNow(), z = zonesOnScreen(); if (!no || flying(no)) return; part(() => noteLeft(no)); /* 飞单不算号段 */ const skip = new Set(part(taken, []).map(o => o.id)), os = (route(no).orders || []).filter(o => !skip.has(o.id)), now = Date.now();
    const on = new Set(props().checkedOrderIds), plan = planned(no), mine = plan.length ? plan : os.filter(o => on.has(o.id));
    saving = { no, n: mine.length, cuts: z?.no === no ? z.cuts : null, old: os.filter(o => has(props().storedOrders, o.id)).length, skip, first: numbersOf(mine), ok: false, key: '', at: now, from: now }; here.saved = '';
    for (let t = 500; t <= 15000; t += 500) setTimeout(savedLine, t);
  };
  /**
   * 存上了没有，两样都看：NB 说了「已入库」或「已锁定」，或者单子从没存过变成全存了；存着的单数要和切点对得上。
   * 存完大约 1 秒，NB 才换成照区编的号，所以等号变过、又停住了才算。书签排的次序本来就按区连着，存完号可能一个都不变，等 3 秒就算。这条线要收掉、已经被人收掉（号也跟着没了）、或者等太久了，就只记切点。
   */
  const savedLine = closing => {
    const w = saving; if (!w) return;
    try {
      if (Date.now() - w.from > 40000) { saving = null; return; }
      if (locked() || /已入库/.test(says())) w.ok = true; if (popup() || !orderPanel() || (zoneText() && !locked())) return;
      const { no } = w, os = (route(no).orders || []).filter(o => !w.skip.has(o.id)), L = blank(no), mine = weigh(L, os), given = L.gone, own = !w.cuts && kOf(no) > 1 ? ownCuts(no) : null, cuts = w.cuts || own || (kOf(no) === 1 && (mine.length || w.n) ? [[1, mine.length || w.n]] : null), end = cuts ? cuts[cuts.length - 1][1] : 0, now = Date.now(), late = closing === true || now - w.from > 15000 || (w.ok && !locked() && !picked());
      if (w.ok && !cuts && swapped?.no === no && now - w.from < 5000) return; if (w.ok && !cuts) { saving = null; st.note = T(`${no} 存好了，可是没圈区。一个人跑整条线，先把它改成分 1 段，再点它的号读一遍`, `${no} is saved without zones. If one driver runs the whole line, change it to 1 zone, then press its number to read it`); return draw(); }
      const stored = !!end && mine.length === end; if (!(stored ? w.ok || w.old < end : w.ok && late && os.length >= end)) return;
      const key = stored ? numbersOf(mine) : ''; if (key !== w.key) { w.key = key; w.at = now; }
      const still = now - w.at, settled = !!key && still >= (cuts.length > 1 && key === w.first ? (swapped?.no === no ? 3000 : 6000) : 1400); if (!settled && !late) return;
      if (settled) { const m = props().sortedCoordsMap; L.gone = 0; L.scheduled = end; number(L, mine, new Map(mine.map(o => [o.id, get(m, o.id) + 1]))); if (!late && (L.bad || wrongPlace(L, cuts))) return; } // 可能还是照区编号之前的，再等等
      else { Object.assign(L, { scheduled: end, todo: false, warn: os.length > end ? [unsorted(os.length - end)] : [] }); keep(L, Array.from({ length: end }, (_, i) => ({ n: i + 1, driver: '', fsa: '' }))); }
      if (given > 40) { // 大半派掉以后又排了一次：号和派掉的撞着，不能送去网站，也不照着派
        saving = null; here.saved = no; here.no = ''; st.lines[no] = { ...blank(no, [AGAIN()]), scheduled: end, bad: true }; st.fine = st.note = T(`✓ ${no} 新排的 ${end} 单存好了`, `✓ The ${end} new orders of ${no} are saved`); if (!closing) done(st.note, AGAIN()); try { outline(''); } catch { here.on = []; here.key = ''; } return draw();
      }
      saving = null; here.saved = st.tip = no; here.no = ''; (st.cuts[st.sub] ??= {})[no] = cuts; st.even[no] = false; save(); st.lines[no] = L; sendLines([no]); const v = lineView(L), n = v.rows.length;
      st.fine = st.note = T(`✓ ${no} 存好了，${n} 段${linked() ? '，送去网站了' : ''}`, `✓ ${no} is saved, ${n} range${n === 1 ? '' : 's'}${linked() ? ', sent to the site' : ''}`);
      if (!closing) done(st.note, v.notes.length ? T('有要看的，写在面板上。', 'There is something to check in the panel.') : () => { const next = nextUp(); return [tipLines(no), el('div', { className: 'bar' }, next ? el('button', { className: 'main', onclick: () => start(next) }, T(`接着排 ${next}`, `Go on with ${next}`)) : [T('这批都排好了，可以派司机了。', 'Every line is scheduled. Now assign the drivers.'), linked() && el('button', { onclick: showSite }, T('看网站', 'Show the site'))])]; }, 20000);
      try { outline(''); } catch { here.on = []; here.key = ''; } draw();
    } catch { /* NB 正在换页面，下一次再看 */ }
  };
