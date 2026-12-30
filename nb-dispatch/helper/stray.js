  /* ---- 飞单：排线时没勾的那几单（位置不对、测试单、人点了「不排」的），整条线派完以后单独排一次，派给 Lin。拼进 page.js 的闭包 ----
   * 一定等整条线派完才排：飞单的号自己从 1 起，先排会和没派的撞。起点、终点随便两处，和 /yow-nb-dispatch 技能一样。
   * 书签只勾单、填起点终点、填司机号。「排单」「应用此结果」「应用路径」「分配司机」「确认派单」由人点，该点哪个画着圈。
   * no 正在排哪条线的飞单；ids 书签当飞单勾过的单；why 存一条线的时候没勾的单，和没勾的原因；sent 派好的，[线号, 几单]。都只记在这一页里。
   * Lin 的号和默认司机写在同一份表里（defaults.json 的 stray），书签里不写死 ---- */
  const FLY_ENDS = [[45.3845, -75.60588], [45.4215, -75.6972]], fly = { no: '', ids: new Set(), why: new Map(), sent: [] };
  /** 这条线剩下的几单飞单。整条线还没排、没加载出来、剩得太多（多半是新进来的单），都不算。wait：正常的单还有几单没派；put：排过了，等着派 */
  const strays = no => {
    if (!loaded(no) || st.lines[no]?.bad) return null; const { storedOrders: s, orderDriverMap: d } = props(), all = route(no).orders, free = all.filter(o => !get(d, o.id)), os = free.filter(o => !has(s, o.id) || fly.ids.has(o.id));
    return os.length && os.length <= 12 && os.length * 2 < (route(no).orderCount || 0) ? { os: os.filter(o => o.coord), lost: os.filter(o => !o.coord), wait: free.length - os.length, put: os.some(o => has(s, o.id)) } : null;
  };
  const LIN = () => usual?.stray || '';
  /** 存这条线的时候记下哪几单没勾、为什么：刷新以后列表里只剩这几单，再看就看不出来了 */
  const noteLeft = no => { const on = new Set(props().checkedOrderIds), odd = oddNow(no); for (const o of [...odd, ...leftNow(no, on, odd)]) if (!on.has(o.id)) fly.why.set(o.id, o.why || 'left'); };
  /** 为什么算飞单。都不沾的返回空的：多半是排完以后才进来的单，不是飞单 */
  const flyWhy = (no, o) => { const R = lineMap?.[no], w = fly.why.get(o.id) || A.odd([o], R, C.inRing)[0] || (R && o.coord && !R.some(r => C.inRing(o.coord.x, o.coord.y, r)) ? 'far' : ''); return w === 'left' ? T('排的时候没勾', 'Left out when scheduling') : w && WHY(w); };
  const flying = no => !!fly.no && fly.no === no;
  /** 变了就重画面板 */
  let flyWas = ''; const flyKey = () => { try { flyWas = st.totals.map(l => { const f = strays(l.no); return f ? `${f.os.length} ${f.wait} ${f.put}` : ''; }).join(); } catch { /* NB 正在换批次 */ } return flyWas; };
  /** 只勾这几单，勾完对一遍 */
  const tickOnly = async (no, ids) => {
    const { os } = await openLine(no), on = () => new Set(props().checkedOrderIds), was = on(); need(os, T('单子没加载出来，再点一次', 'Orders did not load. Try again'));
    for (const o of os) if (was.has(o.id) !== ids.has(o.id)) need(orderPanel().vnode.props.onToggleOrder, strange('NB 页面改版了，勾不了单', 'NB has changed. Cannot tick orders'))(o.id, o.coord);
    if (!(await until(() => { const c = on(); return c.size === ids.size && [...ids].every(i => c.has(i)) && picked() === ids.size; }, 6000))) { await settle(); throw strange('没勾对，已经清掉了。再点一次', 'The ticks were not right, so they were cleared. Try again'); }
  };
  const flySolve = no => act(T(`正在勾 ${no} 的飞单，先别动 NB`, `Ticking the stray orders of ${no}. Do not touch NB`), async () => {
    await ready(); const f = need(strays(no), T(`${no} 没有剩下的飞单了`, `${no} has no stray orders left`)), ids = new Set(f.os.map(o => o.id));
    need(!f.wait, T(`${no} 还有 ${f.wait} 单没派。先派完，再排飞单`, `${f.wait} orders of ${no} are not assigned yet. Assign them first`)); need(ids.size && !f.put, T('这几单排不了，告诉 Lin', 'These cannot be scheduled. Tell Lin'));
    await tickOnly(no, ids); ids.forEach(i => fly.ids.add(i)); fly.no = no; Object.assign(here, { no, ids, saved: '', step: 0, hush: 0, own: '', sure: '' });
    try { fit(f.os.map(o => o.coord)); } catch { /* 地图没移过去，不要紧 */ } await S(600); await spots(FLY_ENDS);
    done(T(`✓ ${no} 的 ${ids.size} 单飞单勾好了`, `✓ ${ids.size} stray order${ids.size === 1 ? '' : 's'} of ${no} ticked`), T('接着点 NB 的「排单」，就是画了圈的那个。', 'Now press 「排单」 in NB, the button with the ring around it.'));
  });
  const flyGive = no => act(T(`正在勾 ${no} 的飞单，先别动 NB`, `Ticking the stray orders of ${no}. Do not touch NB`), async () => {
    const id = need(LIN(), T('没下载到 Lin 的司机号，刷新 NB 页面再点一次', 'The driver ID for Lin did not load. Reload the NB page and try again')); await putId(id); await ready(); const s = props().storedOrders, os = (strays(no)?.os || []).filter(o => has(s, o.id)), ids = new Set(os.map(o => o.id)); need(ids.size, T('这几单不在了，看看是不是派过了', 'These orders are gone. They may be assigned already'));
    await tickOnly(no, ids); fly.no = ''; st.job = { no, from: 1, to: ids.size, id, name: '', main: '', ids: [...ids], fly: true, state: 'picked' };
  });
  /** 正在排飞单：三步，不圈区 */
  const flySteps = no => {
    const { at } = stage(), n = [...props().checkedOrderIds].length, now = here.step = { ends: 1, solve: 2, fly: 2, calc: 2, poor: 2, path: 3 }[at] || here.step || 1, li = (i, ...kids) => el('li', { className: i < now ? 'ok' : i === now ? 'now' : '' }, el('b', {}, i < now ? '✓' : String(i)), el('div', {}, ...kids));
    return el('section', { className: 'here' }, el('h3', {}, T(`正在排 ${no} 的飞单`, `Scheduling the stray orders of ${no}`), el('span', { className: 'dim' }, T(`${n} 单，不圈区`, `${n} order${n === 1 ? '' : 's'}, no zones`))), el('ol', { className: 'steps' },
      li(1, now > 1 ? T('勾好了，起点终点填好了', 'Ticked, start and end are set') : el('button', { className: 'main', disabled: !!st.busy, onclick: () => act(T('正在填起点终点，先别动 NB', 'Setting start and end. Do not touch NB'), () => spots(FLY_ENDS)) }, T('填好起点终点', 'Set start and end'))),
      li(2, at === 'calc' ? T('NB 正在算路线，等一会儿', 'NB is working out the route. Wait a moment') : at === 'fly' ? T('点「保留全部并继续排单」', 'Press 「保留全部并继续排单」 (keep all)') : T('点「排单」→「单区域排单」→「开始排单」，再点「深度优先」那张的「应用此结果」', 'Press 「排单」 → 「单区域排单」 → 「开始排单」, then 「应用此结果」 on the 「深度优先」 card')),
      li(3, T('点「应用路径」。存好了，在下面「飞单」里点「派给 Lin」', 'Press 「应用路径」. When it is saved, press "Give to Lin" under "Stray orders"'))));
  };
  /** 还剩飞单的线，一条一行，写着现在该做什么 */
  const strayBox = () => {
    const all = st.totals.flatMap(({ no }) => { const f = strays(no); return f ? [{ no, ...f }] : []; }), held = st.job?.fly && st.job.state === 'picked' ? st.job : null; if (!all.length && !fly.sent.length) return null;
    const bt = (t, f) => el('button', { className: 'main', disabled: !!st.busy, onclick: f }, t);
    return el('section', { className: 'fly' }, el('h3', {}, T('飞单', 'Stray orders'), el('span', { className: 'dim' }, all.length ? T(`还有 ${all.reduce((t, f) => t + f.os.length + f.lost.length, 0)} 单，都给 Lin ${LIN()}`, `${all.reduce((t, f) => t + f.os.length + f.lost.length, 0)} left, all go to Lin ${LIN()}`) : T('都派给 Lin 了', 'All given to Lin'))),
      all.map(f => el('div', { className: `job ${held?.no === f.no ? 'picked' : ''}` }, el('span', {}, el('b', {}, f.no), T(` ${f.os.length + f.lost.length} 单`, ` ${f.os.length + f.lost.length}`)), el('span', { className: 'dim' }, f.wait ? T(`先派完这条线，还有 ${f.wait} 单`, `Assign the line first, ${f.wait} to go`) : ''),
        !f.wait && f.os.length > 0 && (f.put ? bt(held?.no === f.no ? T('重新勾', 'Tick again') : T('派给 Lin', 'Give to Lin'), () => flyGive(f.no)) : bt(T('排这几单', 'Schedule'), () => flySolve(f.no))),
        held?.no === f.no && el('p', { className: 'tip' }, putText() || T(`勾好了 ${held.to} 单，${gotId(held.id)}。点 NB 最下面的「分配司机」，司机号自己填好。`, `${held.to} ticked and ${gotId(held.id)}. Press 「分配司机」 at the bottom of NB. The driver ID fills in by itself.`), T('提示他已有规划号、要新建，点「确定」。', ' If NB says they already have a plan and a new one will be made, press 「确定」.')),
        ...f.os.map(o => { const w = flyWhy(f.no, o); return el('p', { className: w ? 'dim' : 'warn' }, [w || T('不像飞单，可能是排完才进来的，先问 Lin', 'Does not look stray. It may have come in later, so ask Lin first'), o.id, o.address, o.postalCode, elsewhere(f.no, o)].filter(Boolean).join(' | ')); }), ...f.lost.map(o => el('p', { className: 'warn' }, `${o.id} ${T('没有坐标，NB 排不了，告诉 Lin', 'has no location, so NB cannot schedule it. Tell Lin')}`)))),
      fly.sent.length > 0 && el('p', { className: 'good' }, `✓ ${fly.sent.map(([no, n]) => T(`${no} ${n} 单`, `${no}: ${n}`)).join(T('，', ', '))} → Lin ${LIN()}`), st.job?.fly && st.job.state === 'bad' && el('p', { className: 'warn' }, T(`派成了 ${st.job.got}，应该是 ${st.job.id}。告诉 Lin`, `Assigned to ${st.job.got} instead of ${st.job.id}. Tell Lin`)));
  };
