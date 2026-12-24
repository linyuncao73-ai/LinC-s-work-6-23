  /* ---- 自动排线（试用）。只在试用书签里，拼进 page.js 的闭包，用它的函数和 st ----
   * 一条线：排单（起终点自己定，选里程最短的）→ 照分区图圈区 → 改名 → 应用 → 读回来核对。
   * 不碰已经有司机的线。已经排过的线先问，人点了才清掉重排。不派司机。
   * 存之前单数、号段、区名有一样对不上就不存。 */
  const A = NBPlan, au = { rows: {}, ok: false, other: !!window.__nbHelper };
  const btns = (t, r = document) => [...r.querySelectorAll('button')].filter(b => b.innerText.trim() === t && vis(b) && !b.disabled);
  /** 等一下。人切到别的标签页时 Chrome 会放慢页面，停住等切回来；点了「停」就在这里停 */
  const Z = async ms => { await S(ms); while (document.hidden && !st.stop) await S(500); if (st.stop) throw new Error(T('停了', 'Stopped')); };
  const till = async (f, ms, m) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await Z(250); } if (m) throw new Error(m); return null; };
  const says = () => [...document.querySelectorAll('.el-message-box,.el-dialog,.el-message,.el-notification')].filter(vis).map(e => e.innerText.replace(/\s+/g, ' ')).join('|');
  const press = (t, root) => need(btns(t, root)[0], T(`NB 里没看到「${t}」`, `Cannot find 「${t}」 in NB`)).click();
  const orders = no => route(no).orders || [], sorted = no => orders(no).filter(o => has(props().storedOrders, o.id)).length, virtual = no => (route(no).virtualRoutes || []).length;
  const usable = o => o.coord && !/\btest\b/i.test(o.address || '');

  /** NB 没把地图对象放在全局，从页面组件里找 */
  let gmap = null;
  const theMap = () => {
    if (gmap && document.contains(gmap.getDiv())) return gmap; gmap = null;
    const seen = new Set(), check = o => { for (const k of Reflect.ownKeys(o || {})) { try { let x = o[k]; if (x && x.__v_isRef) x = x.value; if (x && typeof x === 'object' && typeof x.fitBounds === 'function' && typeof x.getZoom === 'function' && typeof x.getDiv === 'function') { gmap = x; return true; } } catch { /* 读不了的跳过 */ } } return false; };
    const walk = (v, d) => {
      if (gmap || !v || typeof v !== 'object' || d > 400 || seen.has(v)) return; seen.add(v);
      if (v.component) { const c = v.component; if ([c.props, c.setupState, c.exposed, c.ctx, c.provides].some(check)) return; walk(c.subTree, d + 1); }
      if (Array.isArray(v.children)) v.children.forEach(x => walk(x, d + 1)); if (v.suspense) walk(v.suspense.activeBranch, d + 1);
    };
    walk(document.querySelector('#app')?.__vue_app__?._container?._vnode, 0);
    return need(gmap, T('没找到 NB 的地图', 'Cannot find the NB map'));
  };
  const screen = p => { const m = theMap(), c = m.getCenter(), r = m.getDiv().getBoundingClientRect(); return A.pixel(p, { zoom: m.getZoom(), lat: c.lat(), lng: c.lng(), left: r.x, top: r.y, width: r.width, height: r.height }); };
  const lasso = async box => {
    const at = need(theMap().getDiv().querySelector('.gm-style > div') || document.querySelector('.gm-style div'), T('没找到 NB 的地图', 'Cannot find the NB map')), pts = A.path(box);
    const fire = (t, p, buttons) => { const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: p[0], clientY: p[1], button: t === 'move' ? -1 : 0, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true }; at.dispatchEvent(new PointerEvent('pointer' + t, o)); at.dispatchEvent(new MouseEvent('mouse' + t, { ...o, button: 0 })); };
    fire('down', pts[0], 1); for (const p of pts.slice(1)) fire('move', p, 1); await S(60); fire('up', pts[pts.length - 1], 0); await S(900);
  };
  /** 框选面板上的区：[{ name, n, from, to }]，「未分组」也在里面 */
  const regions = () => {
    let p = btns('应用区域排单')[0]; while (p && !/区域顺序/.test(p.innerText)) p = p.parentElement;
    return p ? [...p.innerText.replace(/\s+/g, ' ').matchAll(/(区域 \d+|33\d{3}-\d ?NB|未分组)\s*(?:改名)?\s*(\d+) 单(?:\s*(?:号段|序号)?\s*(\d+)\s*[–\-—]\s*(\d+))?/g)].map(m => ({ name: m[1], n: +m[2], from: +m[3], to: +m[4] })) : [];
  };
  /** 自己打开的都收掉：算法结果、框选、排单状态、勾着的单 */
  const tidy = async () => {
    if (btns('应用此结果').length) { btns('关闭')[0]?.click(); await S(500); }
    await settle(); btns('退出框选')[0]?.click(); await S(300); await settle();
  };

  const stopLine = (m, o) => { throw Object.assign(new Error(m), o); };
  const openAll = async no => { const { os } = await openLine(no); need(os, T('单子没加载出来，再试一次', 'Orders did not load. Try again')); await till(() => orders(no).length === route(no).orderCount, 4000); await S(400); };
  const boxOf = no => head(no).closest('.el-collapse-item');

  const autoLine = async (no, k, redo, step) => {
    step(T('打开', 'opening'));
    need(!allGone(need(head(no), T(no + ' 不在列表里', no + ' is not in the list'))), T('整条都派完了，没动', 'Every order is assigned. Not touched'));
    await openAll(no);
    if (orders(no).length !== route(no).orderCount || orders(no).some(o => get(props().orderDriverMap, o.id))) stopLine(T('已经有司机了，没动', 'Drivers are already assigned. Not touched'), { skip: true });
    const old = sorted(no), v = virtual(no);
    if ((old || v) && !redo) stopLine(old ? T(`已经排过 ${old} 单，没动`, `${old} orders are already scheduled. Not touched`) : T(`有 ${v} 条虚拟路线，没动`, `${v} virtual routes. Not touched`), { skip: true, redo: true });
    if (old) {
      step(T('清掉旧的排单', 'clearing the old schedule')); press('清除排单', boxOf(no));
      const ask = await till(() => [...document.querySelectorAll('.el-message-box,.el-dialog')].find(e => vis(e) && /确定清除该路线的/.test(e.innerText)), 5000, T('清除排单的窗口没出来', 'The clear window did not open'));
      press('确定', ask); await till(() => !sorted(no), 15000, T('旧的排单没清掉', 'The old schedule was not cleared')); au.wiped = true; await S(900); await tidy(); await openAll(no);
    }
    for (let i = 0; i < 8 && virtual(no); i++) {
      step(T('撤掉虚拟路线', 'revoking virtual routes')); const n = virtual(no), list = boxOf(no).querySelector('.virtual-scroller'); if (list) { list.scrollTop = 0; await S(300); }
      need([...boxOf(no).querySelectorAll('*')].find(e => !e.children.length && e.textContent.trim() === '撤销'), T('NB 里没看到「撤销」', 'Cannot find 「撤销」 in NB')).click();
      (await till(() => btns('确定撤销')[0], 4000, T('撤销的窗口没出来', 'The revoke window did not open'))).click();
      await until(() => /已撤销虚拟路线/.test(says()), 6000); await S(1000); await freshen(); await openAll(no); need(virtual(no) < n, T('虚拟路线没撤掉', 'The virtual route was not revoked'));
    }

    // 勾上整条线，测试单和没有坐标的去掉，定起点终点
    step(T('勾单，定起点终点', 'ticking orders, setting start and end'));
    const os = orders(no).filter(usable), left = orders(no).length - os.length; need(os.length >= k, T('单子太少，分不了这么多段', 'Too few orders for this many zones'));
    need(head(no).querySelector('.el-checkbox'), T('线路前面没有勾选框', 'No tick box on the line')).click(); await till(() => picked() === orders(no).length, 8000, T('没勾上整条线', 'Could not tick the whole line'));
    for (const o of orders(no).filter(x => !usable(x))) { orderPanel().vnode.props.onToggleOrder(o.id, o.coord); await Z(700); }
    need(picked() === os.length, T(`应该勾 ${os.length} 单，NB 里是 ${picked()} 单`, `Expected ${os.length} ticked orders, NB shows ${picked()}`)); await Z(600);
    const pts = os.map(o => o.coord), plan = A.split(pts, k, zoneMap[`${no}-${k}`], C.inRing), E = A.ends(pts), g = window.google.maps, spot = btns('地图选点'); need(spot.length >= 2, T('NB 里没看到「地图选点」', 'Cannot find 「地图选点」 in NB'));
    for (const i of [0, 1]) { spot[i].click(); await Z(400); g.event.trigger(theMap(), 'click', { latLng: new g.LatLng(E[i][0], E[i][1]), stop() {} }); await Z(600); }
    const typed = [...document.querySelectorAll('input')].filter(i => /经纬度/.test(i.placeholder)).map(i => i.value.split(',').map(Number)); need(typed.length >= 2 && [0, 1].every(i => Math.hypot(typed[i][0] - E[i][0], typed[i][1] - E[i][1]) < 0.0005), T('起点终点没填上', 'Start and end were not set'));

    let far = 0;
    for (let i = 0; !far; i++) {
      step(T('NB 在算路线', 'NB is working out the route')); press('排单'); await till(() => btns('应用此结果').length >= 5, 45000, T('NB 没算出路线', 'NB gave no route')); await Z(1200);
      const cards = btns('应用此结果').map(b => { let p = b; while (p && !/总里程/.test(p.innerText)) p = p.parentElement; return p ? p.innerText.replace(/\s+/g, ' ') : ''; }), kms = cards.map(c => +(c.match(/总里程 ([\d.]+) km/) || [])[1] || Infinity);
      if (!/直线估算|不可用/.test(says() + cards.join())) { const best = [0, 3, 4].sort((a, b) => kms[a] - kms[b])[0]; need(kms[best] < Infinity, T('没读到里程', 'Could not read the distance')); btns('应用此结果')[best].click(); far = kms[best]; await Z(2000); break; }
      if (i === 3) throw new Error(T('NB 的路网现在用不了，过一会儿再排', 'The NB road network is down. Try again later'));
      step(T('NB 路网忙，等 20 秒再试', 'NB road network is busy, trying again in 20 seconds')); btns('关闭')[0]?.click(); await Z(20000);
    }

    step(T('圈区', 'drawing zones')); await till(() => { if (btns('新建').length) return true; btns('区域框选')[0]?.click(); return false; }, 40000, T('「区域框选」没打开', '「区域框选」 did not open')); await Z(600);
    const b = new g.LatLngBounds(); pts.forEach(p => b.extend({ lat: p.y, lng: p.x })); theMap().fitBounds(b, 15); await Z(1500);
    for (let z = 1; z <= k; z++) {
      step(T(`圈 ${z} 区`, `drawing zone ${z}`)); const xy = pts.map(screen), c = A.cover(xy.filter((p, i) => plan.zone[i] === z), xy.filter((p, i) => plan.zone[i] !== z)); need(c.boxes.length, T(`${z} 区和别的区叠在一起，圈不出来`, `Zone ${z} overlaps the others`));
      for (const [i, r] of c.boxes.entries()) { press(i ? '加选' : '新建'); await Z(300); await lasso(r); }
    }
    await Z(1500);
    if (regions().some(r => r.name === '未分组' && r.n)) { press('自动分配未分组'); await Z(2500); btns('知道了')[0]?.click(); await Z(1200); }
    for (let z = 1; z <= k; z++) {
      step(T(`${z} 区改名`, `naming zone ${z}`)); const e = need([...document.querySelectorAll('button')].filter(x => x.innerText.trim() === '改名' && vis(x)).find(x => { let q = x; while (q && !/区域 \d+|\dNB/.test(q.innerText)) q = q.parentElement; return q && new RegExp(`区域 ${z}(?!\\d)`).test(q.innerText); }), T(`没找到 ${z} 区的「改名」`, `Cannot find 「改名」 for zone ${z}`));
      e.scrollIntoView({ block: 'center' }); e.click(); const i = await till(() => [...document.querySelectorAll('input')].find(x => vis(x) && /^区域 \d+$/.test(x.value)), 3000, T('改名的框没出来', 'The name box did not open'));
      i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, `${no}-${z}NB`); i.dispatchEvent(new Event('input', { bubbles: true })); await Z(200); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })); await Z(250); if (document.contains(i)) i.blur(); await Z(500);
    }

    // 存之前核对：一单不多一单不少，号从 1 接到底，区名对，每区单数和算的差不多
    step(T('核对', 'checking')); const all = regions(), rs = all.filter(r => r.name !== '未分组'), slack = Math.max(5, Math.round(os.length * 0.05));
    need(rs.length === k && !all.some(r => r.name === '未分组' && r.n) && rs.reduce((a, r) => a + r.n, 0) === os.length && C.cutsFit(rs.map(r => [r.from, r.to]), os.length) && rs.every((r, i) => r.name.replace(' ', '') === `${no}-${i + 1}NB`), T('圈出来的区对不上，没存', 'The zones do not add up. Nothing was saved'));
    need(rs.every((r, i) => Math.abs(r.n - plan.counts[i]) <= slack), T(`圈歪了：应该是 ${plan.counts.join('/')} 单，圈到 ${rs.map(r => r.n).join('/')} 单，没存`, `The zones were drawn wrong: expected ${plan.counts.join('/')}, got ${rs.map(r => r.n).join('/')}. Nothing was saved`));
    await Z(0); step(T('存进 NB', 'saving in NB')); press('应用区域排单');
    // 点了应用就不能半路停
    need(await until(() => /单已入库/.test(says()), 15000), T('点了「应用区域排单」，没看到「已入库」。去 NB 看这条线存上了没有', 'Pressed 「应用区域排单」 but NB did not confirm. Check this line in NB')); await S(1000);
    (st.cuts[st.sub] ??= {})[no] = rs.map(r => [r.from, r.to]); st.even[no] = false; st.k[no] = k; save();
    return { cuts: rs.map(r => [r.from, r.to]), far, left, even: plan.mode === 'even' };
  };

  const kOf = no => st.k[no] ?? K_DEFAULT[no] ?? 1;
  const todo = () => st.totals.map(l => l.no).filter(no => !au.rows[no] && kOf(no));
  const auto = async (nos, redo = false) => {
    if (st.busy) return; st.note = ''; st.stop = false; st.busy = T('准备…', 'Starting…'); draw(); let began = false, bad = 0;
    try {
      need(!au.other, T('这个页面还开着另一个书签。先刷新 NB 页面，再点这个试用书签', 'Another bookmark is open on this page. Reload the NB page, then click this trial bookmark')); veil.hidden = false;
      await release(); guard(); await showArea(); guard(); if (!look()) throw new Error(st.note);
      // 缺一样就一步都别动
      await loadZones(); need(zoneMap, T('分区图没下载下来，再点一次', 'The zone map did not load. Try again')); theMap(); need(window.google?.maps?.event && window.google.maps.LatLngBounds, T('NB 的地图还没好', 'The NB map is not ready'));
      for (const [i, no] of nos.entries()) {
        let at = ''; const step = s => { at = s; st.busy = T(`正在排 ${no}（${i + 1}/${nos.length}）：${s}。别动 NB`, `Scheduling ${no} (${i + 1}/${nos.length}): ${s}. Do not touch NB`); draw(); };
        began = true; au.wiped = false; let done = null; step(T('先刷新 NB', 'refreshing NB')); await freshen(); if (!look()) throw new Error(st.note); // 每条都刷：别人可能刚在别的电脑上排了、派了
        try { done = await autoLine(no, kOf(no), redo, step); au.rows[no] = { ok: true, ...done }; au.ok = true; bad = 0; } catch (e) { au.rows[no] = { ok: false, redo: !!e.redo, skip: !!e.skip, text: e.skip ? e.message : T(`${at}时停下：${e.message}`, `Stopped while ${at}: ${e.message}`) + (au.wiped ? T('。旧的排单已经清掉了，这条要重新排', '. The old schedule is already cleared, so this line must be scheduled again') : '') }; if (!e.skip) bad++; }
        await tidy();
        if (done) { step(T('读回来核对', 'reading it back')); st.lines[no] = await readLine(no); if (i < nos.length - 1) await settle(); else if (!st.stop) st.job = { ids: orders(no).map(o => o.id) }; } // 最后一条留在地图上给人看，下一步操作时书签自己收
        if (st.stop) { st.note = T('停了', 'Stopped'); break; }
        if (bad === 2) { st.note = T('连着两条没排成，先停下', 'Two lines failed in a row, so it stopped'); break; }
      }
    } catch (e) { st.note = e.message; }
    if (began && !st.job) await tidy().catch(() => {});
    st.busy = ''; veil.hidden = true; draw();
  };

  const autoBox = () => {
    const rest = todo(), ready = !st.busy && st.totals.length > 0;
    return el('section', {}, el('h3', {}, T('自动排线', 'Auto schedule'), el('span', { className: 'dim' }, T('试用', 'trial'))),
      el('p', { className: 'dim' }, T('排单、照分区图圈区、改名、应用，一条线做到底。不派司机。先挑单少的一条排，看过地图没问题，再排剩下的。', 'Schedules, draws the zones from the zone map, names them and applies. It never assigns drivers. Start with one small line and check the map before the rest.')),
      st.totals.map(l => { const r = au.rows[l.no]; return el('div', { className: 'auto' }, el('b', {}, l.no), el('span', { className: 'dim' }, T(`${l.total} 单`, `${l.total} orders`)),
        el('select', { 'aria-label': `${l.no} ${T('分几段', 'zones')}`, disabled: !ready, onchange: e => { st.k[l.no] = +e.target.value; draw(); } }, [1, 2, 3, 4, 5, 0].map(k => el('option', { value: k, selected: k === kOf(l.no) }, k ? T(`分 ${k} 段`, `${k} zones`) : T('不排', 'Skip')))),
        r?.redo ? el('button', { disabled: !ready || !kOf(l.no), onclick: () => { if (confirm(T(`${l.no} ${r.text.replace('，没动', '')}。清掉重排？原来圈的区就没了`, `${l.no}: clear it and schedule again? The zones drawn before will be lost`))) auto([l.no], true); } }, T('清掉重排', 'Clear and redo'))
          : r?.ok ? el('span', { className: 'good' }, T('✓ 排好了', '✓ Done')) : el('button', { disabled: !ready || !kOf(l.no), onclick: () => auto([l.no]) }, r ? T('再试', 'Try again') : T('排这条', 'Schedule')),
        r && (r.ok ? el('p', { className: 'tip' }, `${r.cuts.map(c => c.join('-')).join(' | ')}　${r.far} km`, r.even ? T('　照分区图太不匀，调匀过，看一眼地图', '  The zone map was too uneven, so it was balanced. Check the map') : '', r.left ? T(`　${r.left} 单测试单或没坐标的没排`, `  ${r.left} test orders or orders with no location were left out`) : '') : el('p', { className: 'warn' }, r.text))); }),
      au.ok && rest.length > 0 && el('button', { className: 'main', disabled: !ready, onclick: () => auto(rest) }, T(`地图没问题，排剩下的 ${rest.length} 条`, `Map looks right. Schedule the other ${rest.length}`)));
  };
  /** 排的时候盖住 NB，免得鼠标碰到地图。书签自己的点击不受影响 */
  const veil = el('div', { className: 'veil', hidden: true }); for (const t of ['wheel', 'pointerdown', 'mousedown', 'pointermove', 'mousemove']) veil.addEventListener(t, e => { e.stopPropagation(); if (t === 'wheel') e.preventDefault(); }, { passive: false });
  root.prepend(veil);
