  /* ---- 自动排线（试用）。只在试用书签里，拼进 page.js 的闭包，用它的函数和 st ----
   * 先看：每条线展开，算好分区，画一张图。不改 NB 里的东西。
   * 再排：排单（起终点自己定，固定用深度优先，Lin 2026-12-25 定）→ 照算好的圈区 → 改名 → 确认并入库 → 读回来核对。第一条圈好先停住，人看过地图才存。
   * 不碰已经有司机的线。已经排过的线先问，人点了才清掉重排。不派司机。
   * 存之前单数、号段、区名有一样对不上就不存。单子的位置和地址只留在内存里，关掉页面就没了。 */
  const A = NBPlan, COLOR = ['#2563eb', '#dc2626', '#16a34a', '#c026d3', '#d97706', '#0891b2'], FAR = /^330(45|50|55)$/;
  const au = { sub: '', view: {}, rows: {}, keep: new Set(), show: '', big: false, ok: false, ask: null, sum: '', log: [], report: '', map: null, wiped: false, other: !!window.__nbHelper };
  /** off：灰着点不了的也算 */
  const btns = (t, r = document, off = false) => [...r.querySelectorAll('button')].filter(b => b.innerText.trim() === t && vis(b) && (off || !b.disabled));
  /** 等一下。人切到别的标签页时 Chrome 会放慢页面，停住等切回来；点了「停」就在这里停 */
  const Z = async ms => {
    await S(ms);
    if (document.hidden && !st.stop) { const t = document.title; document.title = T('⏸ 切回 NB 才接着排', '⏸ Come back to NB to go on'); while (document.hidden && !st.stop) await S(500); document.title = t; }
    if (st.stop) throw new Error(T('停了', 'Stopped'));
  };
  const till = async (f, ms, m) => { for (let t = 0; t < ms; t += 250) { const v = f(); if (v) return v; await Z(250); } if (m) throw new Error(m); return null; };
  const says = () => [...document.querySelectorAll('.el-message-box,.el-dialog,.el-message,.el-notification')].filter(vis).map(e => e.innerText.replace(/\s+/g, ' ')).join('|');
  /** 点 NB 的按钮。还灰着就等一会儿 */
  const press = async (t, root) => {
    const b = await till(() => btns(t, root)[0], 6000); if (b) return b.click();
    throw new Error(btns(t, root, true).length ? T(`NB 的「${t}」一直是灰的，点不了`, `「${t}」 stays greyed out in NB`) : T(`NB 里没看到「${t}」`, `Cannot find 「${t}」 in NB`));
  };
  const orders = no => route(no).orders || [], sorted = no => orders(no).filter(o => has(props().storedOrders, o.id)).length, virtual = no => (route(no).virtualRoutes || []).length;
  const stopLine = (m, o) => { throw Object.assign(new Error(m), o); };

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
  const theMap = () => { if (!gmap || !document.contains(gmap.getDiv()) || !sizeOf(gmap)) gmap = maps()[0]; return need(gmap, T('没找到 NB 的地图', 'Cannot find the NB map')); };
  const screen = p => { const m = theMap(), c = m.getCenter(), r = m.getDiv().getBoundingClientRect(); return A.pixel(p, { zoom: m.getZoom(), lat: c.lat(), lng: c.lng(), left: r.x, top: r.y, width: r.width, height: r.height }); };
  const lasso = async b => {
    const at = need(theMap().getDiv().querySelector('.gm-style > div') || document.querySelector('.gm-style div'), T('没找到 NB 的地图', 'Cannot find the NB map')), pts = A.path(b);
    const fire = (t, p, buttons) => { const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: p[0], clientY: p[1], button: t === 'move' ? -1 : 0, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true }; at.dispatchEvent(new PointerEvent('pointer' + t, o)); at.dispatchEvent(new MouseEvent('mouse' + t, { ...o, button: 0 })); };
    fire('down', pts[0], 1); for (const p of pts.slice(1)) fire('move', p, 1); await S(60); fire('up', pts[pts.length - 1], 0); await S(900);
  };
  /** 框选面板上的字。还有单没分进区时，「确认并入库」可能是灰的，也要认得。存完面板还在，写着「已锁定」 */
  const saveBtn = off => [...document.querySelectorAll('button')].find(b => isSave(b) && vis(b) && (off || !b.disabled) && !b.closest('.el-message-box,.el-dialog')), locked = () => /已锁定/.test(zoneText());
  const zoneText = () => { let p = saveBtn(true); while (p && !/区域顺序/.test(p.innerText)) p = p.parentElement; return p ? p.innerText.replace(/\s+/g, ' ') : ''; };
  /** 圈好的区：[{ name, n, from, to }]，「未分组」也在里面 */
  const drawn = () => regions().filter(r => r.name !== '未分组');
  const regions = () => [...zoneText().matchAll(/(区域 \d+|33\d{3}-\d ?NB|未分组)\s*(?:改名)?\s*(\d+) 单(?:\s*(?:号段|序号)?\s*(\d+)\s*[–\-—]\s*(\d+))?/g)].map(m => ({ name: m[1], n: +m[2], from: +m[3], to: +m[4] }));
  /** 自己打开的都收掉：算法结果、框选、排单状态、勾着的单 */
  const tidy = async () => {
    await S(0); if (btns('应用此结果').length) { btns('关闭')[0]?.click(); await S(500); }
    await settle(); btns('退出框选')[0]?.click(); await S(300); await settle();
  };

  /* ---- 接上侧边栏的 Claude（计算在 side.js）。它排过的线，切点、派了谁照它存的；它正在跑就不碰 NB。
   * 它是一段一段跑的，中间会停下来想。书签做到一半它又开始了，下一步（S）就停手，连收尾也不做，让它接着弄 ---- */
  const claude = () => NBSide.linesOf(localStorage.getItem('yowT'), st.batch, C.cutsFit), running = () => window.NB?.job?.done === false, WAITS = ['侧边栏的 Claude 正在用 NB，等它停了再点', 'Claude in the side panel is using NB. Wait until it stops'], WAIT = () => WAITS[+en], cutText = c => c.map(r => r.join('-')).join(' | ');
  /** 看过它的哪一版切点。书签后来自己记的、人手改的更新；它又重排过，切点变了，才再用它的 */
  const seen = () => store().side?.[st.sub] || {};
  const noted = no => { const l = claude()[no]; if (l) try { localStorage.setItem(KEY, JSON.stringify({ ...store(), side: { [st.sub]: { ...seen(), [no]: cutText(l.map(r => r.cut)) } } })); } catch { /* 存不了，下次再用一遍它的 */ } };
  /** 动 NB 之前。它排完，最后一条线会留在排单状态：确定都存好了就替它收掉，不确定就问，有没存的不碰 */
  const afterClaude = async () => {
    if (running()) throw new Error(WAIT());
    if (!window.NB || st.job || popup() || !orderPanel() || !(picked() || btn('结束排单并清空') || btn('退出框选'))) return;
    const on = [...props().checkedOrderIds], z = zonesOnScreen(), open = zoneText(); if (!on.every(i => has(props().storedOrders, i))) return;
    const same = open ? !!z && cutText(z.cuts) === cutText((claude()[z.no] || []).map(r => r.cut)) : !on.length;
    if (!same && (open || !confirm(T(`NB 还停在排单状态。勾着的 ${on.length} 单都存好了，看着是 Claude 排完留下的。\n点「确定」，书签替你收掉，接着往下做。自己正在改这条线，就点「取消」。`, `NB is still in scheduling mode. All ${on.length} ticked orders are saved, so this looks left over from Claude.\nPress OK to let the bookmark close it and go on. If you are changing this line yourself, press Cancel.`)))) return;
    await tidy();
  };
  /** 它自动圈完以后，有没有人在 NB 里改过圈：照同一套算法再分一次，看现在的号是不是还按那几区排。圈边上差几单不算 */
  const redrawn = (L, l) => {
    const k = l.length; if (k < 2 || L.gone || !zoneMap || !l.every(r => r.auto) || !L.xy.every(o => o.coord)) return false;
    const g = C.inferCuts(A.split(L.xy.map(o => o.coord), k, zoneMap[`${L.no}-${k}`], C.inRing).zone, k), slack = Math.max(5, Math.round(L.items.length * 0.05));
    return g.match < 0.9 || l.some((r, i) => Math.abs(r.cut[1] - g.cuts[i][1]) > slack);
  };
  /** 读完一条线，看它存过没有 */
  const fromClaude = L => {
    const l = claude()[L.no], n = L.items.length; if (!l || !n || L.bad) return;
    const cuts = l.map(r => r.cut), key = cutText(cuts), end = cuts[cuts.length - 1][1], mine = st.cuts[st.sub] ??= {}, own = mine[L.no];
    if (end > n || L.items.slice(end).some(i => !i.gone)) { L.warn.push(T(`Claude 存的号段到 ${end}，NB 里排到 ${n}，没用它的`, `Claude saved ranges up to ${end}, but NB goes up to ${n}, so they were not used`)); return; }
    if (seen()[L.no] !== key) {
      if (C.cutsFit(own, n) && cutText(own) !== key) L.warn.push(T(`书签以前记的是 ${cutText(own)}，Claude 存的是 ${key}，用了 Claude 的。看一眼 NB 地图，不对就改切点`, `The bookmark had ${cutText(own)}, Claude saved ${key}. Claude's ranges are used. Check the NB map and fix the cuts if they are wrong`));
      mine[L.no] = cuts; st.even[L.no] = false; save(); noted(L.no);
    }
    if (!mine[L.no] || cutText(mine[L.no]) !== key) return; // 人改过切点，照人的
    L.side = l; L.items = L.items.map(i => (i.gone && i.driver === '?' ? { ...i, driver: l.find(r => i.n <= r.cut[1])?.got || '?' } : i));
    if (redrawn(L, l)) L.warn.push(T('Claude 排完以后，这条线好像又改过圈。看一眼 NB 地图，不对就改切点', 'The zones of this line seem to have changed after Claude drew them. Check the NB map and fix the cuts if they are wrong'));
  };
  const sideNote = () => {
    const all = Object.keys(claude()), used = all.filter(no => st.lines[no]?.side); if (!running() && !all.length) return null;
    return el('p', { className: 'side' }, running() ? WAIT()
      : used.length ? T(`${used.join('、')} 的切点用的是侧边栏 Claude 存的。后来在 NB 里自己改过圈的，点「改切点」改过来`, `The cuts for ${used.join(', ')} come from Claude in the side panel. If you changed the zones in NB later, press "Change cuts"`)
        : T(`侧边栏的 Claude 排过 ${all.join('、')}。等它都做完，点上面的「读号段」，切点、派了谁都照它存的来`, `Claude in the side panel scheduled ${all.join(', ')}. When it is finished, press "Read ranges" above to get its cuts and drivers`));
  };
  /** 它开始、停下，面板跟着换。它一开始，之前的提示就不算了：照着去点 NB 的「清空」会弄坏它正在做的。人正在填切点就先不重画 */
  let ran = running(); setInterval(() => {
    const on = running(), old = st.note, wait = WAITS.includes(old); if (st.busy || root.activeElement?.tagName === 'INPUT') return;
    if (on ? wait || (!ran && old) : wait) st.note = on ? WAIT() : '';
    if (on !== ran || st.note !== old) { ran = on; draw(); }
  }, 1000);

  /* ---- 算分区。先看和真排用同一套 ---- */
  const kOf = no => st.k[no] ?? K_DEFAULT[no] ?? 1;
  const loadMap = async () => {
    for (let i = 0; i < 2 && !au.map; i++) { try { const j = await (await fetch(ZONES_URL, { signal: AbortSignal.timeout(8000) })).json(); if (j.templates && j.routes) au.map = j; } catch { await S(1200); } }
    need(au.map, T('分区图没下载下来，再点一次', 'The zone map did not load. Try again')); zoneMap = au.map.templates;
  };
  const openAll = async no => { const { os } = await openLine(no); need(os, T('单子没加载出来，再试一次', 'Orders did not load. Try again')); await till(() => orders(no).length >= route(no).orderCount, 4000); await S(400); };
  /** 一条线现在的样子 */
  const snap = no => {
    const os = orders(no).map(o => ({ id: o.id, coord: o.coord, address: o.address, postalCode: o.postalCode }));
    return (au.view[no] = { os, why: A.odd(os, au.map.routes[no], C.inRing), old: sorted(no), virtual: virtual(no), given: os.length < route(no).orderCount || orders(no).some(o => get(props().orderDriverMap, o.id)) });
  };
  /** 照现在选的段数分。换了段数、点了「照排」才重算 */
  const planOf = no => {
    const v = au.view[no], k = kOf(no), on = v.os.map((o, i) => !v.why[i] || (v.why[i] === 'far' && au.keep.has(o.id))), key = k + on.map(Number).join('');
    if (v.key !== key) { const use = v.os.filter((o, i) => on[i]), ok = k > 0 && use.length >= k; v.key = key; v.plan = { k, use, out: v.os.flatMap((o, i) => (on[i] ? [] : [{ ...o, why: v.why[i] }])), ...(ok ? A.split(use.map(o => o.coord), k, au.map.templates[`${no}-${k}`], C.inRing) : { zone: use.map(() => 1), counts: [], mode: 'map' }) }; }
    return v.plan;
  };

  /* ---- 出错时复制给 Claude 看的。不带地址、单号、人名 ---- */
  const note = s => { au.log.push(`${Math.round((Date.now() - au.t0) / 1000)}s ${s}`); if (au.log.length > 60) au.log.splice(0, 10); };
  const report = (m, no) => { try { return tellAll(m, no); } catch (e) { return `NB 自动排线的问题　书签 ${VER}\n${no || ''} ${m}\n报告没写全：${e.message}`; } };
  const tellAll = (m, no) => {
    const talk = [...document.querySelectorAll('.el-message-box,.el-dialog,.el-message,.el-notification')].filter(e => vis(e) && (!e.matches('.el-dialog') || /总里程|清除|撤销|区域/.test(e.innerText))).map(e => e.innerText.replace(/\s+/g, ' ')).join('|');
    const mask = s => s.replace(/\S*\d{6,}\S*/g, '#'), cut = (s, n) => (s.length > n ? s.slice(0, n) + '…' : s), get1 = f => { try { return f(); } catch (e) { return `读不了：${e.message}`; } }, names = new Set();
    eachPart(c => { const n = c.type.__name || c.type.name; if (n && !/^El[A-Z]|Transition|^Base|^Router/.test(n)) names.add(n); });
    const v = no && au.view[no], shown = [...document.querySelectorAll('button')].filter(vis).map(b => b.innerText.trim().replace(/\s+/g, ' ') + (b.disabled ? '(灰)' : '')).filter(t => /[\u4e00-\u9fff]/.test(t) && t.length < 18);
    return mask([`NB 自动排线的问题　书签 ${VER}`, `${no ? `${no} 分 ${kOf(no)} 段` : '还没到哪条线'}：${m}`, `步骤：${au.log.slice(-30).join(' | ')}`,
      `单子：${v ? `${v.os.length} 单，先不排 ${v.why.filter(Boolean).length}，排过 ${v.old}，虚拟 ${v.virtual}，算出来 ${get1(() => planOf(no).counts.join('/'))}` : '没读到'}，勾着 ${get1(picked)}`,
      `框选面板：${cut(zoneText(), 500) || '没有'}`, `NB 提示：${cut(talk, 300) || '没有'}`,
      `地图：${get1(() => maps().map(x => `${x.getDiv().clientWidth}x${x.getDiv().clientHeight} 级别 ${x.getZoom()}`).join('，')) || '没找到'}`,
      `按钮：${cut([...new Set(shown)].join('、'), 700)}`, `输入框：${cut([...new Set([...document.querySelectorAll('input')].filter(vis).map(i => i.placeholder).filter(Boolean))].join('、'), 200)}`,
      `组件：${cut([...names].join('、'), 700)}`, `窗口 ${innerWidth}x${innerHeight}，缩放 ${devicePixelRatio}，${document.hidden ? '在后台' : '在前台'}，${(navigator.userAgent.match(/(?:Edg|Chrome)\/[\d.]+/g) || []).pop() || ''}`].join('\n'));
  };

  /* ---- 排一条线 ---- */
  /** 第一条圈好先停，人看过 NB 地图才存。人可以自己改圈，改完再点存。check 返回哪里不对。人直接点了 NB 自己的「确认并入库」也算存了，返回最后看到的区 */
  const askMan = async (no, n, check) => {
    let bad = '', last = [];
    for (;;) {
      au.ask = { no, bad, say: '' }; mini = false; veil.hidden = true; st.busy = T(`${no} 圈好了，还没存，等你看`, `${no} is drawn but not saved. Waiting for you`); document.title = T(`等你看 ${no}`, `Check ${no}`); note('等人看'); draw();
      while (!au.ask.say && !st.stop) {
        const now = drawn(); if (now.length) last = now; if (last.length && (locked() || (!now.length && sorted(no) === n))) { au.ask = null; veil.hidden = false; note('人自己点了应用'); return last; }
        await S(200);
      }
      const say = au.ask.say; au.ask = null; veil.hidden = false; if (st.stop) throw new Error('');
      if (say === 'no') stopLine(T('你看了说不对，没存。改个段数再试，或者在 NB 里自己圈', 'You said it was wrong, so nothing was saved. Try another number of zones, or draw it yourself in NB'), { skip: true, no: true });
      bad = check(); if (!bad) return null;
    }
  };

  const autoLine = async (no, redo, step) => {
    step(T('打开', 'opening'));
    if (allGone(need(head(no), T(no + ' 不在列表里', no + ' is not in the list')))) stopLine(T('整条都派完了，没动', 'Every order is assigned. Not touched'), { skip: true });
    await openAll(no); let v = snap(no); const boxOf = () => head(no).closest('.el-collapse-item');
    if (v.given) stopLine(T('已经有司机了，没动', 'Drivers are already assigned. Not touched'), { skip: true });
    if ((v.old || v.virtual) && !redo) stopLine(v.old ? T(`已经排过 ${v.old} 单，没动`, `${v.old} orders are already scheduled. Not touched`) : T(`有 ${v.virtual} 条虚拟路线，没动`, `${v.virtual} virtual routes. Not touched`), { skip: true, redo: true });
    if (v.old) {
      step(T('清掉旧的排单', 'clearing the old schedule')); await press('清除排单', boxOf());
      const ask = await till(() => [...document.querySelectorAll('.el-message-box,.el-dialog')].find(e => vis(e) && /确定清除该路线的/.test(e.innerText)), 5000, T('清除排单的窗口没出来', 'The clear window did not open'));
      await press('确定', ask); await till(() => !sorted(no), 15000, T('旧的排单没清掉', 'The old schedule was not cleared')); au.wiped = true; await S(900); await tidy(); await openAll(no);
    }
    for (let i = 0; i < 8 && virtual(no); i++) {
      step(T('撤掉虚拟路线', 'revoking virtual routes')); const n = virtual(no), list = boxOf().querySelector('.virtual-scroller'); if (list) { list.scrollTop = 0; await S(300); }
      need([...boxOf().querySelectorAll('*')].find(e => !e.children.length && e.textContent.trim() === '撤销'), T('NB 里没看到「撤销」', 'Cannot find 「撤销」 in NB')).click();
      (await till(() => btns('确定撤销')[0], 4000, T('撤销的窗口没出来', 'The revoke window did not open'))).click();
      await until(() => /已撤销虚拟路线/.test(says()), 6000); await S(1000); await freshen(); await openAll(no); need(virtual(no) < n, T('虚拟路线没撤掉', 'The virtual route was not revoked'));
    }

    // 勾上整条线，先不排的去掉，定起点终点
    step(T('勾单，定起点终点', 'ticking orders, setting start and end')); v = snap(no); const p = planOf(no), k = p.k, os = p.use, pts = os.map(o => o.coord), ids = new Set(os.map(o => o.id));
    if (!k || os.length < k || p.counts.some(n => !n)) stopLine(T('单子太少，分不了这么多段。少分一段再排', 'Too few orders for this many zones. Use fewer zones'), { skip: true });
    need(head(no).querySelector('.el-checkbox'), T('线路前面没有勾选框', 'No tick box on the line')).click(); await till(() => picked() === orders(no).length, 8000); need(picked(), T('没勾上整条线', 'Could not tick the whole line'));
    const isOn = id => [...props().checkedOrderIds].includes(id);
    for (const o of orders(no)) if (isOn(o.id) !== ids.has(o.id)) { orderPanel().vnode.props.onToggleOrder(o.id, o.coord); await Z(700); }
    await till(() => picked() === os.length, 3000); need(picked() === os.length, T(`应该勾 ${os.length} 单，NB 里是 ${picked()} 单`, `Expected ${os.length} ticked orders, NB shows ${picked()}`)); await Z(600);
    const E = A.ends(pts), g = window.google.maps, spot = btns('地图选点'); need(spot.length >= 2, T('NB 里没看到「地图选点」', 'Cannot find 「地图选点」 in NB'));
    for (const i of [0, 1]) { spot[i].click(); await Z(400); g.event.trigger(theMap(), 'click', { latLng: new g.LatLng(E[i][0], E[i][1]), stop() {} }); await Z(600); }
    const typed = [...document.querySelectorAll('input')].filter(i => /经纬度/.test(i.placeholder)).map(i => i.value.split(',').map(Number)); need(E.every(e => typed.some(t => Math.hypot(t[0] - e[0], t[1] - e[1]) < 0.0005)), T('起点终点没填上', 'Start and end were not set'));

    let far = 0;
    for (let i = 0; !far; i++) {
      step(T('NB 在算路线', 'NB is working out the route')); await press('排单');
      const mode = await till(() => [...document.querySelectorAll('.el-dialog')].find(e => vis(e) && /选择排单模式|总里程/.test(e.innerText)), 15000, T('排单的窗口没出来', 'The schedule window did not open')); if (/选择排单模式/.test(mode.innerText)) { await Z(500); await press('开始排单', mode); }
      await till(() => btns('应用此结果').length >= 5, 60000, T('NB 没算出路线', 'NB gave no route')); await Z(1200);
      const cards = btns('应用此结果').map(b => { let q = b; while (q && !/总里程/.test(q.innerText)) q = q.parentElement; return q ? q.innerText.replace(/\s+/g, ' ') : ''; }), kms = cards.map(c => +(c.match(/总里程 ([\d.]+) km/) || [])[1] || Infinity); note(`里程 ${kms.join('/')}`);
      const best = cards.findIndex(c => /^\s*深度优先/.test(c)); need(best >= 0, T('结果里没有「深度优先」', 'No 「深度优先」 in the results'));
      if (!/直线估算|不可用/.test(cards[best])) { need(kms[best] < Infinity, T('没读到里程', 'Could not read the distance')); btns('应用此结果')[best].click(); far = kms[best]; await Z(2000); break; }
      if (i === 3) stopLine(T('NB 的路网现在用不了，过一会儿再排', 'The NB road network is down. Try again later'), { last: true });
      step(T('NB 路网忙，等 20 秒再试', 'NB road network is busy, trying again in 20 seconds')); btns('关闭')[0]?.click(); await Z(20000);
    }

    step(T('打开框选', 'opening the zone tool')); for (let i = 0; i < 12 && !btns('新建').length; i++) { btns('区域框选')[0]?.click(); await till(() => btns('新建').length, 3000); } need(btns('新建').length, T('「区域框选」没打开', '「区域框选」 did not open')); await Z(600);
    const b = new g.LatLngBounds(); pts.forEach(q => b.extend({ lat: q.y, lng: q.x })); theMap().fitBounds(b, 15); await Z(1500); const slack = Math.max(5, Math.round(os.length * 0.05));
    for (let z = 1; z <= k; z++) {
      step(T(`圈 ${z} 区`, `drawing zone ${z}`)); const xy = pts.map(screen), c = A.cover(xy.filter((q, i) => p.zone[i] === z), xy.filter((q, i) => p.zone[i] !== z)); need(c.boxes.length, T(`${z} 区和别的区叠在一起，圈不出来`, `Zone ${z} overlaps the others`));
      for (const [i, r] of c.boxes.entries()) { await press(i ? '加选' : '新建'); await Z(300); await lasso(r); }
      // 圈一个看一个，圈歪了早点停
      const want = p.counts[z - 1] - c.miss, got = () => drawn()[z - 1]?.n; await till(() => Math.abs(got() - want) <= slack, 3000); note(`${z} 区 ${c.boxes.length} 框，要 ${want}，圈到 ${got() ?? '读不到'}`);
      need(Math.abs(got() - want) <= slack, got() === undefined ? T('NB 的框选面板没读懂', 'Could not read the zone panel in NB') : T(`圈歪了：${z} 区应该圈到 ${want} 单，NB 里是 ${got()} 单。没存`, `Zone ${z} was drawn wrong: expected ${want} orders, NB shows ${got()}. Nothing was saved`));
    }
    await Z(800);
    if (regions().some(r => r.name === '未分组' && r.n)) { await press('自动分配未分组'); await Z(2500); btns('知道了')[0]?.click(); await Z(1200); }
    for (let z = 1; z <= k; z++) {
      step(T(`${z} 区改名`, `naming zone ${z}`)); const e = need([...document.querySelectorAll('button')].filter(x => x.innerText.trim() === '改名' && vis(x)).find(x => { let q = x; while (q && !/区域 \d+|\dNB/.test(q.innerText)) q = q.parentElement; return q && new RegExp(`区域 ${z}(?!\\d)`).test(q.innerText); }), T(`没找到 ${z} 区的「改名」`, `Cannot find 「改名」 for zone ${z}`));
      e.scrollIntoView({ block: 'center' }); e.click(); const i = await till(() => [...document.querySelectorAll('input')].find(x => vis(x) && /^区域 \d+$/.test(x.value)), 3000, T('改名的框没出来', 'The name box did not open'));
      i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, `${no}-${z}NB`); i.dispatchEvent(new Event('input', { bubbles: true })); await Z(200); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, bubbles: true })); await Z(250); if (document.contains(i)) i.blur(); await Z(500);
    }

    // 存之前核对：一单不多一单不少，号从 1 接到底，区名对，每区单数和算的差不多（人改过圈就不比这一项）
    const check = man => {
      if (man && !zoneText()) return T('NB 的框选面板关掉了。点「不对，不存」，再排一次', 'The zone panel in NB is closed. Press "Wrong, do not save", then schedule again');
      const rs = drawn(), loose = regions().find(r => r.name === '未分组')?.n || 0, n = rs.reduce((a, r) => a + r.n, 0);
      if (rs.length !== k) return T(`应该是 ${k} 个区，NB 里有 ${rs.length} 个`, `Expected ${k} zones, NB has ${rs.length}`);
      if (loose) return T(`还有 ${loose} 单没分进区`, `${loose} orders are not in any zone`);
      if (n !== os.length || !C.cutsFit(rs.map(r => [r.from, r.to]), n)) return T(`应该一共 ${os.length} 单，号从 1 接到底，NB 里是 ${rs.map(r => `${r.from}-${r.to}`).join('、')}`, `Expected ${os.length} orders numbered from 1 with no gap, NB shows ${rs.map(r => `${r.from}-${r.to}`).join(', ')}`);
      if (rs.some((r, i) => r.name.replace(' ', '') !== `${no}-${i + 1}NB`)) return T(`区名不对：${rs.map(r => r.name).join('、')}`, `Zone names are wrong: ${rs.map(r => r.name).join(', ')}`);
      return !man && rs.some((r, i) => Math.abs(r.n - p.counts[i]) > slack) ? T(`圈歪了：应该是 ${p.counts.join('/')} 单，圈到 ${rs.map(r => r.n).join('/')} 单`, `Drawn wrong: expected ${p.counts.join('/')}, got ${rs.map(r => r.n).join('/')}`) : '';
    };
    step(T('核对', 'checking')); const bad = check(); need(!bad, bad + T('。没存', '. Nothing was saved'));
    const byHand = au.ok ? null : await askMan(no, os.length, () => check(true)), cuts = (byHand || drawn()).map(r => [r.from, r.to]);
    if (!byHand) { await Z(0); step(T('存进 NB', 'saving in NB')); need(await till(() => saveBtn(), 6000), T('NB 的「确认并入库」点不了', '「确认并入库」 cannot be pressed in NB')).click();
      const ask = await till(() => [...document.querySelectorAll('.el-message-box')].find(e => vis(e) && /确认并入库/.test(e.innerText)), 6000, T('确认的窗口没出来，没存', 'The confirm window did not open. Nothing was saved'));
      if (!new RegExp(`共 ${os.length} 单`).test(ask.innerText.replace(/\s+/g, ' '))) { btns('再检查一下', ask)[0]?.click(); stopLine(T('NB 要存的单数和勾的不一样，没存', 'NB wants to save a different number of orders. Nothing was saved')); }
      await S(300); await press('确认并入库', ask); }
    // 点了应用就不能半路停。没看到「已入库」，刷新看看到底存上没有
    if (!byHand && !(await until(() => /已入库/.test(says()) || locked(), 20000))) {
      step(T('没看到「已入库」，刷新看存上没有', 'NB did not confirm, checking after a refresh')); await tidy(); await freshen(); await openLine(no); await until(() => sorted(no) === os.length, 4000);
      if (sorted(no) !== os.length) stopLine(T(`点了「确认并入库」，刷新后 NB 里只存了 ${sorted(no)} 单，应该是 ${os.length} 单`, `After 「确认并入库」 and a refresh, NB has ${sorted(no)} orders saved instead of ${os.length}`), { last: sorted(no) > 0 });
    }
    await S(1000); (st.cuts[st.sub] ??= {})[no] = cuts; st.even[no] = false; st.k[no] = cuts.length; save(); noted(no);
    return { cuts, far, left: p.out.length, even: p.mode === 'even' };
  };

  /* ---- 先看、再排 ---- */
  /** 能接着排的：看过、要排、没排过、没派过 */
  const free = no => { const v = au.view[no]; return !!v?.os && kOf(no) > 0 && !v.given && !v.old && !v.virtual; };
  const todo = () => st.totals.map(l => l.no).filter(no => free(no) && !au.rows[no]);
  /** 动手前后一样的部分：NB 里有没做完的就不开始，页面缺东西就一步都不动 */
  const work = async f => {
    if (st.busy) return; Object.assign(st, { note: '', stop: false, busy: T('准备…', 'Starting…') }); Object.assign(au, { log: [], report: '', sum: '', t0: Date.now() }); draw();
    const title = document.title; let lock = null;
    try {
      need(!au.other, T('这个页面还开着另一个书签。先刷新 NB 页面，再点这个试用书签', 'Another bookmark is open on this page. Reload the NB page, then click this trial bookmark')); veil.hidden = false;
      await release(); guard(); await showArea(); guard(); if (!look()) throw new Error(st.note);
      if (au.sub !== st.sub) Object.assign(au, { sub: st.sub, view: {}, rows: {}, keep: new Set(), show: '', ok: false }); // 换批次了
      await loadMap(); lock = await navigator.wakeLock?.request('screen').catch(() => null); await f();
    } catch (e) { st.note = e.message; if (!st.stop && !running()) au.report = report(e.message); }
    lock?.release?.(); document.title = title; st.busy = ''; veil.hidden = true; draw();
  };
  const tell = (no, i, n, zh, e) => { document.title = `${i + 1}/${n} ${no} · NB`; st.busy = T(`${zh}。别动 NB`, `${e}. Do not touch NB`); draw(); };

  const preview = nos => work(async () => {
    for (const [i, no] of nos.entries()) {
      tell(no, i, nos.length, `正在看 ${no}（${i + 1}/${nos.length}）`, `Looking at ${no} (${i + 1}/${nos.length})`); note(no);
      try { if (allGone(need(head(no), T(no + ' 不在列表里', no + ' is not in the list')))) au.view[no] = { done: true }; else { await openAll(no); snap(no); } } catch (e) { if (st.stop) break; if (running()) throw e; au.view[no] = { err: e.message }; au.report = report(e.message, no); }
    }
    const h = heads().find(x => /^\s*33\d{3}/.test(x.innerText) && opened(x)); if (h) h.click();
    if (st.stop) st.note = T('停了', 'Stopped');
    // 趁没动手，先看要用的东西 NB 里有没有
    theMap(); need(window.google?.maps?.event && window.google.maps.LatLngBounds, T('NB 的地图还没好', 'The NB map is not ready'));
  });

  const auto = (nos, redo = false) => work(async () => {
    theMap(); need(window.google?.maps?.event && window.google.maps.LatLngBounds, T('NB 的地图还没好', 'The NB map is not ready')); let bad = 0; const good = [];
    for (const [i, no] of nos.entries()) {
      let at = '', done = null; const step = s => { at = s; note(`${no} ${s}`); tell(no, i, nos.length, `正在排 ${no}（${i + 1}/${nos.length}）：${s}`, `Scheduling ${no} (${i + 1}/${nos.length}): ${s}`); };
      au.wiped = false; au.show = no; const was = au.report;
      for (let t = 0; t < 2 && !done; t++) {
        delete au.rows[no]; try { step(T('先刷新 NB', 'refreshing NB')); await freshen(); if (!look()) throw new Error(st.note); done = await autoLine(no, redo || au.wiped, step); } // 每条都刷：别人可能刚在别的电脑上排了、派了
        catch (e) {
          const lost = au.wiped ? T('。旧的排单已经清掉了，这条要重新排', '. The old schedule is already cleared, so this line must be scheduled again') : '';
          au.rows[no] = { ok: false, redo: !!e.redo, text: (e.skip ? e.message : st.stop ? T('停了，没存', 'Stopped. Nothing was saved') : T(`${at}时停下：${e.message}`, `Stopped while ${at}: ${e.message}`)) + lost };
          if (!e.skip || e.no) { if (!st.stop && !running()) { note(`出错 ${e.message}`); au.report = report(e.message, no); } } await tidy(); if (e.skip || e.last || st.stop) { if (!e.skip) bad++; break; } if (t) bad++;
        }
      }
      if (done) {
        au.rows[no] = { ok: true, ...done }; au.ok = true; au.report = was; bad = 0; good.push(no); await tidy(); step(T('读回来核对', 'reading it back')); st.lines[no] = await readLine(no); au.view[no].old = sorted(no);
        if (i < nos.length - 1) await settle(); else if (!st.stop) st.job = { ids: orders(no).map(o => o.id) }; // 最后一条留在地图上给人看，下一步操作时书签自己收
      }
      if (st.stop) { st.note = T('停了', 'Stopped'); break; }
      if (bad === 2) { st.note = T('连着两条没排成，先停下', 'Two lines failed in a row, so it stopped'); break; }
    }
    const not = nos.filter(no => !good.includes(no) && au.rows[no]), n = good.reduce((a, no) => a + au.rows[no].cuts.at(-1)[1], 0);
    if (nos.length > 1) { au.show = ''; au.sum = T(`排好 ${good.length} 条，${n} 单`, `${good.length} lines scheduled, ${n} orders`) + (not.length ? T(`，没排成：${not.join('、')}`, `. Not scheduled: ${not.join(', ')}`) : '') + T('。点上面的「复制号段表」，贴回网站', '. Press "Copy ranges" above and paste it on the site'); }
  });

  /* ---- 面板 ---- */
  const showPic = o => { Object.assign(au, o); draw(); box.querySelector('.pic')?.scrollIntoView({ block: 'nearest' }); };
  /** 把算好的分区画出来。不画街道，看每一区是不是连成一片 */
  const picture = () => {
    const seen = Object.keys(au.view).filter(no => au.view[no].os?.length && kOf(no)), one = seen.includes(au.show) ? au.show : '', nos = one ? [one] : seen.filter(no => !FAR.test(no)); if (!nos.length) return null;
    const W = au.big ? 866 : 434, H = au.big ? Math.max(300, Math.min(540, Math.round(innerHeight * 0.78) - 130)) : 230, q = window.devicePixelRatio || 1, c = el('canvas', { width: W * q, height: H * q, role: 'img', 'aria-label': one ? T(`${one} 分 ${kOf(one)} 段：${planOf(one).counts.join('、')} 单`, `${one} in ${kOf(one)} zones: ${planOf(one).counts.join(', ')} orders`) : T(`全城 ${nos.length} 条线的分区`, `Zones for ${nos.length} lines`) }), g = c.getContext('2d'); c.style.cssText = `width:${W}px;height:${H}px`; g.scale(q, q);
    const X = p => p.x * 78.3, Y = p => -p.y * 111.2, all = nos.flatMap(no => planOf(no).use.map(o => o.coord)); if (!all.length) return null;
    const x0 = Math.min(...all.map(X)), x1 = Math.max(...all.map(X)), y0 = Math.min(...all.map(Y)), y1 = Math.max(...all.map(Y)), s = Math.min((W - 44) / (x1 - x0 || 1), (H - 44) / (y1 - y0 || 1)), at = p => [W / 2 + (X(p) - (x0 + x1) / 2) * s, H / 2 + (Y(p) - (y0 + y1) / 2) * s];
    const ring = (r, fill, line) => { g.beginPath(); r.forEach((a, i) => { const [x, y] = at({ x: a[0], y: a[1] }); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); if (fill) { g.globalAlpha = 0.1; g.fillStyle = fill; g.fill(); g.globalAlpha = 1; } g.strokeStyle = line; g.lineWidth = 1; g.stroke(); };
    const text = (t, p, color) => { const [x, y] = at(p); g.font = '700 13px "Microsoft YaHei","PingFang SC",sans-serif'; g.textAlign = 'center'; g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#fff'; g.strokeText(t, x, y + 5); g.fillStyle = color; g.fillText(t, x, y + 5); }, mid = a => ({ x: a.reduce((t, p) => t + p.x, 0) / a.length, y: a.reduce((t, p) => t + p.y, 0) / a.length });
    for (const no of nos) { const tpl = one && kOf(no) > 1 && au.map.templates[`${no}-${kOf(no)}`]; if (tpl) tpl.forEach((z, i) => z.rings.forEach(r => ring(r, COLOR[i], '#c5ccd4'))); else (au.map.routes[no] || []).forEach(r => ring(r, '', '#c5ccd4')); }
    const R = one ? (au.big ? 4 : 3) : au.big ? 2.4 : 1.7;
    for (const no of nos) { const p = planOf(no); p.use.forEach((o, i) => { const [x, y] = at(o.coord); g.beginPath(); g.arc(x, y, R, 0, 7); g.fillStyle = COLOR[p.zone[i] - 1]; g.fill(); }); g.strokeStyle = '#586473'; g.lineWidth = 1.5; p.out.forEach(o => { if (!o.coord) return; const [x, y] = at(o.coord); g.beginPath(); g.arc(x, y, R + 1.5, 0, 7); g.stroke(); }); }
    for (const no of nos) { const p = planOf(no); if (!p.use.length) continue; if (one) p.counts.forEach((n, z) => { const m = p.use.filter((o, i) => p.zone[i] === z + 1).map(o => o.coord); if (m.length) text(p.counts.length > 1 ? T(`${z + 1} 区 ${n}`, `Zone ${z + 1}: ${n}`) : String(n), mid(m), COLOR[z]); }); else text(no.slice(3), mid(p.use.map(o => o.coord)), '#1b2430'); }
    return el('div', { className: 'pic' }, c, el('div', { className: 'bar' }, el('span', { className: 'dim' }, one ? T(`${one}。灰圈是先不排的`, `${one}. Grey rings are left out`) : T('全城。蓝 1 区、红 2 区、绿 3 区、紫 4 区。', 'Whole city. Blue is zone 1, red 2, green 3, purple 4. ') + (seen.length > nos.length ? T('远郊的没画。', 'The far lines are not shown. ') : '') + T('点线号看单独一条', 'Click a line number to see it alone')), one && el('button', { onclick: () => showPic({ show: '' }) }, T('全城', 'Whole city')), el('button', { onclick: () => showPic({ big: !au.big }) }, au.big ? T('缩小', 'Smaller') : T('放大', 'Larger'))));
  };
  const outList = (no, p, r) => p.out.length > 0 && el('details', { open: !r?.ok && p.out.some(o => o.why === 'far') }, el('summary', {}, T(`先不排 ${p.out.length} 单`, `${p.out.length} orders left out`)), p.out.map(o => el('p', { className: 'out' }, el('span', {}, [o.why === 'test' ? T('测试单', 'test order') : o.why === 'none' ? T('没有坐标', 'no location') : T('位置像是错的', 'location looks wrong'), o.id, o.address, o.postalCode].filter(Boolean).join(' | ')), o.why === 'far' && !r?.ok && el('button', { className: 'mini', disabled: !!st.busy, onclick: () => { au.keep.add(o.id); draw(); } }, T('没错，照排', 'It is right, include')))));
  const autoRow = (l, ready) => {
    const no = l.no, r = au.rows[no], v = au.view[no], k = kOf(no), p = v?.os ? planOf(no) : null, small = p && k > 1 && p.counts.length && p.use.length / k < 40;
    const go = (t, f) => el('button', { disabled: !ready || !k, onclick: f }, t);
    return el('div', { className: 'auto' }, v?.os ? el('button', { className: 'link', 'aria-pressed': String(au.show === no), title: T('在图上看这条线', 'Show this line on the map'), onclick: () => showPic({ show: au.show === no ? '' : no }) }, no) : el('b', {}, no),
      el('span', {}, T(`${l.total} 单`, `${l.total} orders`), p && k > 1 && p.counts.length > 0 && el('b', { className: 'cnt' }, p.counts.map((n, i) => { const e = el('i', {}, String(n)); e.style.color = COLOR[i]; return e; }))),
      v?.done || v?.given ? el('span') : el('select', { 'aria-label': `${no} ${T('分几段', 'zones')}`, disabled: !ready, onchange: e => { st.k[no] = +e.target.value; draw(); } }, [1, 2, 3, 4, 5, 0].map(n => el('option', { value: n, selected: n === k }, n ? T(`分 ${n} 段`, `${n} zones`) : T('不排', 'Skip')))),
      r?.ok ? el('span', { className: 'good' }, T('✓ 排好了', '✓ Done')) : v?.done ? el('span', { className: 'dim' }, T('派完了', 'assigned')) : v?.given ? el('span', { className: 'dim' }, T('有司机了', 'has drivers')) : !v?.os ? go(T('再看', 'Look again'), () => preview([no]))
        : v.old || v.virtual || r?.redo ? go(T('清掉重排', 'Clear and redo'), () => { if (confirm(T(`${no} ${v.old ? `已经排过 ${v.old} 单` : `有 ${v.virtual} 条虚拟路线`}。清掉重排？原来圈的区就没了`, `${no} ${v.old ? `already has ${v.old} scheduled orders` : `has ${v.virtual} virtual routes`}. Clear it and schedule again? The zones drawn before will be lost`))) auto([no], true); })
          : go(r ? T('再试', 'Try again') : T('排这条', 'Schedule'), () => auto([no])),
      r?.ok && el('p', { className: 'tip' }, `${r.cuts.map(c => c.join('-')).join(' | ')}　${r.far} km`, r.left ? T(`　${r.left} 单没排，在下面`, `  ${r.left} orders left out, listed below`) : ''),
      r && !r.ok && el('p', { className: 'warn' }, r.text), v?.err && el('p', { className: 'warn' }, v.err),
      p && !r?.ok && (v.old || v.virtual) > 0 && !r && el('p', { className: 'dim' }, v.old ? T(`已经排过 ${v.old} 单，「排剩下的」不会动它`, `${v.old} orders are already scheduled. "Schedule the rest" leaves it alone`) : T(`有 ${v.virtual} 条虚拟路线，「排剩下的」不会动它`, `${v.virtual} virtual routes. "Schedule the rest" leaves it alone`)),
      p && !r?.ok && k > 1 && p.mode === 'even' && el('p', { className: 'dim' }, T('照分区图太不匀，调匀过，看一眼图', 'The zone map was too uneven, so it was balanced. Check the picture')),
      small && !r?.ok && el('p', { className: 'dim' }, T(`每段才 ${Math.round(p.use.length / k)} 单，可以少分一段`, `Only ${Math.round(p.use.length / k)} orders per zone. One zone fewer may be enough`)),
      p && outList(no, p, r));
  };
  const autoBox = () => {
    box.classList.toggle('asking', !!au.ask); box.classList.toggle('looked', Object.keys(au.view).length > 0); box.classList.toggle('big', au.big && !au.ask && !mini);
    if (au.ask) return el('section', { className: 'ask' }, el('h3', {}, T(`${au.ask.no} 圈好了，还没存`, `${au.ask.no} is drawn, not saved yet`)), el('p', {}, T('拖一拖 NB 的地图看：每一区是不是连成一片，1、2、3 的位置对不对。不满意可以在 NB 里自己改圈，改好再点「存」。', 'Move the NB map around. Is each zone one piece, and are 1, 2, 3 in the right places? You can change the zones in NB yourself, then save.')),
      au.ask.bad && el('p', { className: 'warn' }, T(`还不能存：${au.ask.bad}`, `Cannot save yet: ${au.ask.bad}`)), el('div', { className: 'bar' }, el('button', { className: 'main', onclick: () => { au.ask.say = 'yes'; } }, T('圈对了，存进 NB', 'Looks right, save')), el('button', { onclick: () => { au.ask.say = 'no'; } }, T('不对，不存', 'Wrong, do not save'))));
    const n = Object.keys(au.view).length, ready = !st.busy && st.totals.length > 0, rest = todo(), small = st.totals.filter(l => rest.includes(l.no) && kOf(l.no) > 1).sort((a, b) => a.total - b.total)[0]?.no || rest[0];
    return [sideNote(), el('section', {}, el('h3', {}, T('自动排线', 'Auto schedule'), el('span', { className: 'dim' }, T('试用，不派司机', 'trial, never assigns drivers'))),
      !n && el('p', { className: 'dim' }, T('先看一遍：把每条线打开，算好怎么圈，画给你看，不到一分钟。看过没问题再排。', 'Look first: it opens each line, works out the zones and draws them for you. Under a minute. Schedule only after you have checked.')),
      n > 0 && !au.ok && rest.length > 0 && el('p', { className: 'dim' }, T('先排一条单少的。圈好会停下来等你看，你点了「存」才存。想先排别的，点那一行的「排这条」。', 'Start with one small line. It stops after drawing and saves only when you say so. To start with another line, press "Schedule" on that row.')),
      el('div', { className: 'bar' }, el('button', { className: n ? '' : 'main', disabled: !ready, onclick: () => preview(st.totals.map(l => l.no)) }, n ? T('重新看一遍', 'Look again') : T('先看会怎么圈（不动 NB）', 'Show me the zones first (changes nothing)')),
        n > 0 && !au.ok && small && el('button', { className: 'main', disabled: !ready, onclick: () => auto([small]) }, T(`先排 ${small}`, `Schedule ${small} first`)),
        au.ok && rest.length > 0 && el('button', { className: 'main', disabled: !ready, onclick: () => auto(rest) }, T(`排剩下的 ${rest.length} 条，约 ${rest.length} 分钟`, `Schedule the other ${rest.length}, about ${rest.length} min`))),
      au.sum && el('p', { className: 'tip good' }, au.sum),
      au.report && el('div', { className: 'bar' }, el('button', { onclick: async e => { await copy(au.report, e.currentTarget); if (/^(已复制|Copied)/.test(st.note)) { st.note = T('已复制，贴到和 Claude 的对话里', 'Copied. Paste it into the chat with Claude'); foot(true); } } }, T('复制问题，发给 Claude', 'Copy the problem for Claude')), el('span', { className: 'dim' }, T('里面没有地址、单号、人名', 'No addresses, order numbers or names in it'))),
      n > 0 && picture(), n > 0 && st.totals.map(l => autoRow(l, ready)))];
  };
  /** 做事的时候盖住 NB，免得鼠标碰到地图。书签自己的点击不受影响 */
  const veil = el('div', { className: 'veil', hidden: true }); for (const t of ['wheel', 'pointerdown', 'mousedown', 'pointermove', 'mousemove']) veil.addEventListener(t, e => { e.stopPropagation(); if (t === 'wheel') e.preventDefault(); }, { passive: false });
  root.prepend(veil);
