  /* ---- 圈区：把分好的每一区在 NB 的地图上圈出来，剩下的点「自动分配未分组」，再改好区名。拼进 page.js 的闭包，用它的函数和 st ----
   * 一条一条排时的「圈好 n 个区」用它，自动排线（试用）也用它。只圈、只改名，「确认并入库」由人点。
   * 圈法照 /yow-nb-dispatch 技能的脚本，2026-12-25 在真 NB 上圈过 11 条线；算位置的部分（plan.js）在真的 Google 地图上对过。 ---- */
  const A = NBPlan;
  /** 哪些单不对劲，为什么。和自动排线用同一套（plan.js 的 odd）。线的范围没下载下来时，只看离同邮编的单多远 */
  const oddOf = (no, os) => A.odd(os, lineMap?.[no], C.inRing);
  /** 等一下。人切到别的标签页时 Chrome 会放慢页面，停住等切回来；点了「停」就在这里停 */
  const Z = async ms => {
    await S(ms);
    if (document.hidden && !st.stop) { const t = st.title; st.title = T('⏸ 切回 NB 才接着排', '⏸ Come back to NB to go on'); cover(); while (document.hidden && !st.stop) await S(500); st.title = t; cover(); }
    if (st.stop) throw new Error(T('停了', 'Stopped'));
  };
  /** 点 NB 的按钮。还灰着就等一会儿 */
  const press = async (t, root) => {
    const b = await until(() => btn(t, root), 6000, Z); if (b) return b.click();
    throw btns(t, root, true).length ? strange(`NB 的「${t}」一直是灰的，点不了`, `「${t}」 stays greyed out in NB`) : strange(`NB 里没看到「${t}」`, `Cannot find 「${t}」 in NB`);
  };

  /* ---- 在地图上圈一块 ---- */
  const screen = p => { const m = theMap(), c = m.getCenter(), r = m.getDiv().getBoundingClientRect(); return A.pixel(p, { zoom: m.getZoom(), lat: c.lat(), lng: c.lng(), left: r.x, top: r.y, width: r.width, height: r.height }); };
  const lasso = async b => {
    const at = need(theMap().getDiv().querySelector('.gm-style > div') || document.querySelector('.gm-style div'), strange('没找到 NB 的地图', 'Cannot find the NB map')), pts = A.path(b);
    const fire = (t, p, buttons) => { const o = { bubbles: true, cancelable: true, composed: true, view: window, clientX: p[0], clientY: p[1], button: t === 'move' ? -1 : 0, buttons, pointerId: 1, pointerType: 'mouse', isPrimary: true }; at.dispatchEvent(new PointerEvent('pointer' + t, o)); at.dispatchEvent(new MouseEvent('mouse' + t, { ...o, button: 0 })); };
    fire('down', pts[0], 1); for (const p of pts.slice(1)) fire('move', p, 1); await S(60); fire('up', pts[pts.length - 1], 0); await S(900);
  };
  /** 圈出来的单数差几单算对：圈边上的单，NB 可能算给隔壁 */
  const slackOf = n => Math.max(5, Math.round(n * 0.05));
  /** 圈一条线。p 是分好的区（plan.js 的 split，加上 k），os 是要圈的单，和 p.zone 一一对上。圈一个数一个，歪了马上停 */
  const encircle = async (no, p, os, step, log) => {
    const pts = os.map(o => o.coord), slack = slackOf(os.length);
    step(T('打开框选', 'opening the zone tool')); for (let i = 0; i < 12 && !btn('新建'); i++) { btn('区域框选')?.click(); await until(() => btn('新建'), 3000, Z); }
    need(btn('新建'), strange('「区域框选」没打开', '「区域框选」 did not open')); await Z(600); need(!drawn().length, strange('NB 里还留着上次圈的区', 'The old zones are still in NB')); fit(pts); await Z(1500);
    for (let z = 1; z <= p.k; z++) {
      step(T(`圈第 ${z} 区（共 ${p.k} 区）`, `drawing zone ${z} of ${p.k}`)); const xy = pts.map(screen), c = A.cover(xy.filter((q, i) => p.zone[i] === z), xy.filter((q, i) => p.zone[i] !== z)); need(c.boxes.length, T(`${z} 区和别的区叠在一起，圈不出来`, `Zone ${z} overlaps the others`));
      for (const [i, r] of c.boxes.entries()) { await press(i ? '加选' : '新建'); await Z(300); await lasso(r); }
      const want = p.counts[z - 1] - c.miss, got = () => drawn()[z - 1]?.n; await until(() => Math.abs(got() - want) <= slack, 3000, Z); log(`${z} 区 ${c.boxes.length} 框，要 ${want}，圈到 ${got() ?? '读不到'}`);
      need(Math.abs(got() - want) <= slack, got() === undefined ? strange('NB 的框选面板没读懂', 'Could not read the zone panel in NB') : strange(`圈歪了：${z} 区应该圈到 ${want} 单，NB 里是 ${got()} 单`, `Zone ${z} was drawn wrong: expected ${want} orders, NB shows ${got()}`));
    }
    await Z(800); if (from1()) { await press('各区域连续'); await until(() => !from1(), 3000, Z); } if (looseNow()) { await press('自动分配未分组'); await Z(2500); btn('知道了')?.click(); await Z(1200); }
  };
  /** 圈好的区照次序改名，改过的不动。改名的框要是卡着，面板上就读不到那个区，所以个数也要对 */
  const nameZones = async (no, step, wait = S) => {
    const k = drawn().length; for (const [i, r] of drawn().entries()) { const n = (r.name.match(/^区域 (\d+)$/) || [])[1]; if (n) { step(T(`${i + 1} 区改名`, `naming zone ${i + 1}`)); await rename(n, `${no}-${i + 1}NB`, wait); } }
    const rs = drawn(); need(rs.length === k && rs.every((r, i) => r.name.replace(' ', '') === `${no}-${i + 1}NB`), strange(`圈好了，区名没改上。在 NB 里照 1、2、3 的次序改成 ${no}-1NB 这样`, `The zones are fine, but their names were not changed. Rename them in NB in the order 1, 2, 3, like ${no}-1NB`));
  };
  /** 框选面板上哪里不对：一单不多一单不少，号从 1 接到底，区名对。want 是每区该有几单，人改过圈就不比这一项；raw：还没改名 */
  const zoneFault = (no, k, n, want, raw) => {
    const rs = drawn(), loose = looseNow(), sum = rs.reduce((a, r) => a + r.n, 0);
    if (rs.length !== k) return T(`应该是 ${k} 个区，NB 里有 ${rs.length} 个`, `Expected ${k} zones, NB has ${rs.length}`);
    if (loose) return T(`还有 ${loose} 单没分进区`, `${loose} orders are not in any zone`);
    if (sum !== n || !C.cutsFit(rs.map(r => [r.from, r.to]), sum)) return T(`应该一共 ${n} 单，号从 1 接到底，NB 里是 ${rs.map(r => `${r.from}-${r.to}`).join('、')}`, `Expected ${n} orders numbered from 1 with no gap, NB shows ${rs.map(r => `${r.from}-${r.to}`).join(', ')}`);
    if (!raw && rs.some((r, i) => r.name.replace(' ', '') !== `${no}-${i + 1}NB`)) return T(`区名不对：${rs.map(r => r.name).join('、')}`, `Zone names are wrong: ${rs.map(r => r.name).join(', ')}`);
    return want && rs.some((r, i) => Math.abs(r.n - want[i]) > slackOf(n)) ? T(`圈歪了：应该是 ${want.join('/')} 单，圈到 ${rs.map(r => r.n).join('/')} 单`, `Drawn wrong: expected ${want.join('/')}, got ${rs.map(r => r.n).join('/')}`) : '';
  };

  /* ---- 点「圈好 n 个区」 ---- */
  /** 照分区图替人圈、替人改名，存由人点。没圈准就收掉再来一次，还不行就收掉，人照着图圈。圈准了、只是名字没改上，圈留着 */
  const zoneAll = no => act(T(`正在圈 ${no}，先别动 NB`, `Drawing the zones of ${no}. Do not touch NB`), async () => {
    // 圈的、存的都是排进这条路线的单，后来才勾上的不算
    const k = kOf(no), on = new Set(props().checkedOrderIds), plan = planned(no), all = plan.length ? plan : (route(no).orders || []).filter(o => on.has(o.id)), why = oddOf(no, all), os = all.filter((o, i) => !why[i]);
    if (!applied() && !drawn().length && here.sure !== no) { here.sure = no; throw new Error(T('没看到用上的路线。先点「深度优先」那张的「应用此结果」。点过了，就再点一次这个按钮', 'No route has been applied yet. Press 「应用此结果」 on the 「深度优先」 card first. If you already did, press this button again')); }
    need(!drawn().length, T('NB 里已经圈了区。接着圈完，或者点 NB 的「退出框选」再来', 'There are zones in NB already. Finish them, or press 「退出框选」 in NB and try again'));
    const few = T('单子太少，分不了这么多段。上面改少一段', 'Too few orders for this many zones. Choose fewer above'); need(os.length >= k, few);
    const p = { k, ...A.split(os.map(o => o.coord), k, need(zoneMap?.[`${no}-${k}`], T('分区图没下载下来，过一会儿再点', 'The zone map did not load. Try again in a moment')), C.inRing) }; need(p.counts.every(Boolean), few);
    const seen = [], step = s => { st.busy = T(`正在圈 ${no}：${s}`, `${no}: ${s}`); foot(); }; st.halt = true;
    for (let i = 0; ; i++) {
      try { await encircle(no, p, os, step, s => seen.push(s)); const bad = zoneFault(no, k, all.length, p.counts, true); need(!bad, strange(bad, bad)); break; }
      catch (e) {
        btn('退出框选')?.click(); await until(() => !zoneText(), 3000); await S(600); if (st.stop) throw new Error(T('停了，圈到一半的收掉了，没存', 'Stopped. The unfinished zones were removed and nothing was saved')); if (!i) continue;
        st.trace = `圈区：${seen.join('；')}。地图 ${maps().map(m => `${m.getDiv().clientWidth}x${m.getDiv().clientHeight} 级别 ${m.getZoom()}`).join('，')}，缩放 ${devicePixelRatio}`;
        const tail = T('。圈的收掉了，没存。点 NB 的「区域框选」，照地图上画的线自己圈', '. The zones were removed and nothing was saved. Press 「区域框选」 in NB and follow the lines on the map'); here.own = no; throw Object.assign(new Error(e.message + tail), { strange: e.strange });
      }
    }
    await nameZones(no, step, Z);
    done(T(`✓ ${no} 圈好了 ${k} 个区，名字也改好了`, `✓ ${k} zones drawn and named for ${no}`), drawn().map((r, i) => T(`${i + 1} 区 ${r.n} 单`, `Zone ${i + 1}: ${r.n}`)).join(T('，', ', ')) + (p.mode === 'even' ? T('。照分区图分太不匀，调匀过，和地图上画的线不完全一样', '. The map split was too uneven, so it was balanced and differs a little from the lines on the map') : '') + T('。看一眼 NB 地图，对了就点「确认并入库」，弹窗里再点一次。', '. Look at the NB map. If it is right, press 「确认并入库」, then again in the pop-up.'));
  });
