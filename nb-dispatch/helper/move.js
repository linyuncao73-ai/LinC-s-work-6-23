  /* ---- 「司机」面板里的转单。拼进 page.js 的闭包，用它的函数和 st ----
   * 书签只勾，「转单」「确定」由人点。两处用：派单表里挂在中介大号上的一段，转给他家报的司机；
   * 「转几单给别人」，一个司机把自己的 30-50 给另一个人，或者整条转走。
   * 勾完一定对一遍：NB 里勾着的要正好是这几单，多一单少一单都不算勾好。转完再看这几单到了谁名下。
   * 真 NB 上点过的只有「全选」一整段（2026-12-27）。单独勾一单、只转一部分，照 NB 的程序对过（2026-12-29），没在真 NB 上点过。 ---- */
  const panelList = () => findPart('DriverPanel')?.props.driversBySubBatch || [];
  const nameOf = id => String(panelList().find(d => String(d.driverNum) === id)?.name || '').replace(/[\u200b-\u2060]/g, '').trim();
  /** NB「分配司机」窗口手里的整张名单，窗口没开也在。找不到就过 10 秒再找，不老翻 NB 的页面 */
  let crew = { from: null, list: [], at: 0 }; const staff = () => {
    if (!crew.from && Date.now() - crew.at < 10000) return []; const from = findPart('AssignDriverDialog')?.props.drivers || null;
    if (from !== crew.from || (from && from.length !== crew.n) || !from) crew = { from: from?.length ? from : null, n: from?.length, list: C.peopleOf(from), at: Date.now() }; return crew.list;
  };
  const fullName = id => nameOf(id) || staff().find(d => d.id === id)?.name || '';
  /** 页面和想的不一样，不是人填错了：面板上多一个「复制出错细节」 */
  const strange = (zh, e) => Object.assign(new Error(T(zh, e)), { strange: true });
  /** 一块东西长什么样：只有标签和样式名，没有字 */
  const shape = (e, d = 0) => `${e.tagName.toLowerCase()}${[...e.classList].slice(0, 3).map(c => `.${c}`).join('')}${e.children.length && d < 4 ? `(${[...e.children].slice(0, 5).map(c => shape(c, d + 1)).join(' ')})` : ''}`;
  const MISS = () => strange('NB 的「司机」面板没读懂，自己去转', 'Could not read the 「司机」 panel in NB. Transfer it by hand');
  /** 打开「司机」面板，等人都加载出来。NB 上的数是 5 分钟以前的，先点一次「刷新」：白天单子一直在送，别人也可能正在转 */
  const openPanel = async (id, force) => {
    const say = st.busy, age = Math.floor((Date.now() - st.fresh) / 60000);
    if (force || age >= 5) { if (!force) { st.busy = T(`NB 上的数是 ${age} 分钟前的，先刷新，别动 NB`, `NB data is ${age} minutes old. Refreshing first. Do not touch NB`); foot(); } await showArea(); look(); await freshen(); st.busy = say; foot(); }
    if (!shows('DriverPanel')) { sideTab(/^司\s*机$/)?.click(); await until(() => shows('DriverPanel'), 5000); await S(500); }
    need(await until(() => panelList().length, 15000), T('「司机」面板没读到。过一会儿再点一次', 'Could not read the 「司机」 (drivers) panel. Try again in a moment'));
    // NB 没说加载完，人就可能是分批来的：单数连着几次不变才算全了，要找的人还没出来就多等一会儿
    const all = () => panelList().reduce((n, d) => n + C.plansOf(d).reduce((a, p) => a + (p.customerOrders || []).length, 0), 0);
    for (let i = 0, was = -1, same = 0; i < 40; i++) { const n = all(); same = n === was ? same + 1 : 0; was = n; if (loading() === false || same >= (nameOf(id) ? 3 : 8)) break; await S(500); }
  };
  /** 在「司机」面板里找。没找到，而上次刷新过了半分钟，就刷新一次再找：刚派的、刚转的，不刷新看不到 */
  const seek = async (id, find) => { await openPanel(id); let r = find(); if (!r && Date.now() - st.fresh > 30000) { await openPanel(id, true); r = find(); } return r; };
  /** 展开到一个规划号，返回它的那一块。NB 一次只列 20 个人，后面的点「加载更多」才出来 */
  const openPlan = async (id, plan) => {
    const by = [...document.querySelectorAll('label')].find(e => /按子批次/.test(e.innerText) && vis(e) && !e.classList.contains('is-checked')); if (by) { by.click(); await S(800); }
    const sifted = [...document.querySelectorAll('input')].some(i => /过滤司机号/.test(i.placeholder) && i.value.trim() && vis(i));
    let h; for (const re of [/^\s*YOWSBT/, new RegExp(`\\(${id}\\)`), new RegExp(plan)]) {
      const up = h?.closest('.el-collapse-item'), find = () => heads().find(x => vis(x) && re.test(x.innerText)), more = () => { if (up) btn('加载更多', up)?.click(); };
      h = need(await until(() => find() || more(), sifted ? 1500 : 6000), sifted ? T('「司机」上面的「过滤司机号/姓名」里有字，找不到他。清掉再点一次', 'The driver is hidden: 「过滤司机号/姓名」 (the driver filter) in NB has text in it. Clear it and try again') : MISS());
      if (!opened(h)) { h.click(); await S(900); }
    }
    h.scrollIntoView({ block: 'start' }); return h.closest('.el-collapse-item');
  };

  /* ---- 勾 ---- */
  const keyOf = o => String(o.entrustedOrderNumber), ticks = () => [...(findPart('DriverPanel')?.props.checkedOrderIds || [])].map(String), isOn = (on, o) => on.includes(keyOf(o)) || on.includes(String(o.id));
  /**
   * 整段用「全选」。只要几单就一张一张卡片勾：卡片上有系统单号，前面有勾选框。单子多时 NB 可能只画看得见的，边滚边勾。
   * 照 NB 的程序，点勾选框就算数。没反应再点里面的小方块、整张卡片：头一单试出来，后面照着点。
   */
  const tickIn = async (box, all, want) => {
    const byId = new Map(all.map(o => [keyOf(o), o])), wish = new Set(want.map(keyOf)), seen = new Set(); let how = 0, done = 0, first = null;
    const right = () => { const on = ticks(); return on.length === want.length && want.every(o => isOn(on, o)); };
    if (want.length === all.length) {
      need(btn('全选', box) || btn('取消全选', box), MISS()); btn('全选', box)?.click();
      return need(await until(right, 5000), strange(`点了「全选」，NB 里勾着 ${ticks().length} 单，应该是 ${want.length} 单，取消了。再点一次`, `Pressed 「全选」 but NB has ${ticks().length} orders ticked instead of ${want.length}, so they were cleared. Try again`));
    }
    const cardOf = c => { for (let e = c.parentElement; e && e !== box; e = e.parentElement) { const hit = [...byId.keys()].filter(i => e.textContent.includes(i)); if (hit.length) return hit.length === 1 ? [hit[0], e] : []; } return []; };
    const marks = () => { const a = [...box.querySelectorAll('.el-checkbox')].filter(vis); return a.length ? a : [...box.querySelectorAll('input[type=checkbox]')]; };
    const fresh = () => marks().map(c => [c, ...cardOf(c)]).filter(([, id]) => id && !seen.has(id));
    const rolls = e => e.scrollHeight > e.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(e).overflowY), inner = [...box.querySelectorAll('*')].find(rolls);
    let roll = inner; for (let e = box.parentElement; e && !roll; e = e.parentElement) if (rolls(e)) roll = e;
    const lost = (zh, e) => { st.trace = `卡片 ${marks().length} 张，认出 ${seen.size} / ${all.length} 单，要勾 ${want.length}，勾着 ${ticks().length}，第 ${how + 1} 种点法。滚动 ${roll ? `${shape(roll, 9)} ${roll.clientHeight}/${roll.scrollHeight}` : '没有'}。${first ? `卡片长这样 ${shape(first)}` : `规划号里 ${shape(box)}`}`; return strange(zh, e); };
    const tap = async (c, card, o) => {
      const to = wish.has(keyOf(o));
      for (; how < 3; how++) { const e = [c, c.querySelector('input'), card][how]; if (!e) continue; e.click(); for (let t = 0; t < 1200; t += 40) { await S(40); if (isOn(ticks(), o) === to) return; } }
      how = 2; throw lost(`点了 ${o.deliveryOrderSortNo} 号前面的勾选框，NB 没反应。自己在 NB 里勾`, `Pressed the tick box of order ${o.deliveryOrderSortNo} but NB did not react. Tick it in NB by hand`);
    };
    if (inner) { inner.scrollTop = 0; await S(300); }
    for (let i = 0; i < 300 && !right(); i++) {
      for (const [c, id, card] of fresh()) {
        first ??= card; if (cardOf(c)[0] !== id) continue; seen.add(id); if (wish.has(id) === isOn(ticks(), byId.get(id))) continue;
        await tap(c, card, byId.get(id)); st.busy = T(`勾了 ${++done} / ${want.length}，先别动 NB`, `Ticked ${done} of ${want.length}. Do not touch NB`); foot();
      }
      if (right() || !roll || seen.size === all.length || roll.scrollTop + roll.clientHeight >= roll.scrollHeight - 2) break;
      roll.scrollTop += roll.clientHeight * 0.7; await S(200); await until(() => fresh().length, 1500);
    }
    if (await until(right, 3000)) { box.scrollIntoView({ block: 'start' }); return; }
    const saw = want.filter(o => seen.has(keyOf(o))).length;
    throw saw < want.length ? lost(`${want.length} 单里只找到 ${saw} 单的勾选框，没勾。自己在 NB 里勾`, `Found tick boxes for only ${saw} of ${want.length} orders, so nothing is ticked. Tick them in NB by hand`)
      : lost(`要勾 ${want.length} 单，NB 里成了 ${ticks().length} 单，取消了。再试一次，还不行就自己勾`, `Expected ${want.length} ticks but NB has ${ticks().length}, so they were cleared. Try again. If it still fails, tick by hand`);
  };
  /** 收掉书签勾的那几单。它们可能已经转到别人名下，先找现在在哪个规划号里。只勾了几单时没有「取消全选」，先全选再取消。有别的单勾着，就是人自己勾的，不动 */
  const unpick = async job => {
    const on = ticks(); if (!on.length || job.all.filter(o => isOn(on, o)).length !== on.length) return;
    for (const d of panelList()) for (const p of C.plansOf(d)) if ((p.customerOrders || []).filter(o => isOn(on, o)).length === on.length) { const box = await openPlan(String(d.driverNum), p.planName); for (const t of ['全选', '取消全选']) { btn(t, box)?.click(); await S(500); } return; }
  };
  /** 在 id 名下勾好 hit 里的单，记下勾的是谁的哪几单、要给谁 */
  const tickMove = async (id, to, hit, more) => {
    need(!ticks().length, T(`NB 的「司机」里已经勾着 ${ticks().length} 单，先取消掉再点`, `${ticks().length} orders are already ticked in the 「司机」 panel. Untick them first`));
    const job = { main: id, plan: hit.plan, all: hit.all, ids: [] };
    try { await tickIn(await openPlan(id, hit.plan), hit.all, hit.want); } catch (e) { await unpick(job).catch(() => {}); throw e; }
    st.sent = 0; st.job = { ...job, g: { id, to, no: hit.no, n: hit.want.length, w: range(hit) + (hit.nums.length > 4 ? T(' 里', ' (part)') : ''), name: fullName(to), ids: hit.want.map(keyOf), rest: hit.all.filter(o => !hit.want.includes(o)).map(keyOf), ...more } };
  };

  /** 点了转单窗口的「确定」，NB 会再问一遍「确认转单」：几单、从谁转给谁（2026-12-29 起）。在这个窗口里点「确定」才真的转 */
  const twice = () => wins().find(d => /确定转单/.test(d.innerText)) || null, twiceN = d => +(d.innerText.match(/(\d+)\s*单将从/) || [])[1] || 0;
  /** 人在转单的窗口里点了「确定」「取消」。没再问一遍的，点一次就算转了 */
  const tapped = (t, win) => {
    const q = st.job, yes = /^(确定|Confirm)$/.test(t), sure = /确定转单/.test(win.innerText); if (yes && sure) st.sent = Date.now();
    setTimeout(() => {
      const d = q === st.job && twice(), n = d ? twiceN(d) : 0; if (yes && !sure && !d) st.sent = Date.now();
      if (n && n !== q.g.n) Object.assign(q, { put: 'bad', why: T(`窗口里写的是 ${n} 单，应该是 ${q.g.n} 单。点「取消」，再勾一次`, `The window says ${n} orders, but it should be ${q.g.n}. Press 「取消」, then tick again`) }); if (!st.busy) draw();
    }, sure ? 0 : 600);
  };

  /* ---- 看结果 ---- */
  /** 勾的那几单现在在谁名下：'' 还没动，或者看不全；ok 都到了要给的人；bad 去了别处，或者没勾的也跟着去了 */
  const landed = g => {
    const who = C.holders(panelList(), g.ids); if (!who.length || (who.length === 1 && who[0] === g.id)) return '';
    g.over = C.under(panelList(), g.to, g.rest); g.who = who.join(T('、', ', ')); return who.length === 1 && who[0] === g.to && !g.over ? 'ok' : 'bad';
  };
  const moved = () => {
    const m = st.mv, s = m.state === 'picked' && st.job?.g ? landed(st.job.g) : ''; if (!s) return false;
    m.state = s; m.got = st.job.g; st.note = st.diag = ''; if (s === 'ok') { m.span = ''; m.log.push(`${m.got.no} ${m.got.w} → ${m.got.to}`); } return true;
  };
  /** 点过「确定」却没看到单子过去：让 NB 刷新，再看一眼 */
  const recheck = async () => {
    if (st.busy || !st.job?.g) return; const { g } = st.job; st.note = st.diag = ''; st.stop = false; st.busy = T('先让 NB 刷新，再看这几单在谁名下，别动 NB', 'NB refreshes first, then the bookmark checks who has these orders. Do not touch NB'); draw();
    try {
      need(!popup(), T('NB 里有弹窗开着，先处理完', 'NB has a dialog open. Finish it first')); await unpick(st.job); await openPanel(g.to, true);
      if (!result() && !moved()) { st.job = null; st.jobs.forEach(j => { if (j.state === 'picked') j.state = ''; }); st.mv.state = ''; throw new Error(T(`这几单还在 ${g.id} 名下，没转成。看看 NB 报了什么，再勾一次`, `These orders are still under ${g.id}. The transfer did not go through. See what NB says, then tick again`)); }
    } catch (e) { fail(e); }
    st.busy = ''; draw();
  };

  /* ---- 派单表里的转单 ---- */
  /** 挂在中介大号上的那段，转给他家报的司机。合在一起派的，只勾这一段 */
  const pickMove = async job => {
    st.note = st.diag = ''; st.stop = false; st.busy = T(`正在找 ${job.main} 名下 ${job.no} 的 ${job.from}-${job.to}，先别动 NB`, `Finding ${job.no} ${job.from}-${job.to} under ${job.main}. Do not touch NB`); draw();
    try {
      await putId(job.id); await calm(); await closeSaved(); await release(); guard();
      need(!st.jobBatch || !batchNo() || st.jobBatch === batchNo(), T(`派单表是 ${st.jobBatch} 的，NB 现在开着 ${batchNo()}`, `The list is for ${st.jobBatch}, but NB shows ${batchNo()}`));
      const n = job.to - job.from + 1, find = id => C.spanOf(panelList(), id, { no: job.no, spans: [[job.from, job.to]] }).filter(p => p.want.length === n && !p.dup.length), hit = await seek(job.main, () => { const full = find(job.main); return full.find(p => p.all.length === n) || (full.length === 1 && full[0]); });
      if (!hit) { if (find(job.id).length) { job.state = 'ok'; job.got = job.id; throw new Error(T('这段已经在他名下了', 'They already have these orders')); } throw new Error(T(`${job.main} 名下没有完整的 ${job.no} ${job.from}-${job.to}，可能已经转过。先「读派单结果」`, `${job.main} does not have all of ${job.no} ${job.from}-${job.to}. It may be transferred already. Read the assignments first`) + (linked() ? '' : T('，贴回网站', ' and paste them on the site'))); }
      await tickMove(job.main, job.id, hit); job.state = 'picked';
      if (job.late) { job.late = false; send(`given ${job.no} ${job.from}`, C.givenText(st.batch, [{ ...job, got: job.main }], VER)); } // 网站还不知道这段在大号上，告诉它一声
    } catch (e) { fail(e); }
    st.busy = ''; draw(true);
  };

  /* ---- 转几单给别人 ---- */
  /** 「司机」面板上有渥太华单的人 */
  const people = () => panelList().map(d => ({ id: String(d.driverNum), name: nameOf(String(d.driverNum)), parts: C.spanOf([d], String(d.driverNum)) })).filter(p => p.parts.length);
  const ownText = p => `${p.parts.slice(0, 4).map(q => `${q.no} ${q.lo}-${q.hi}`).join(T('、', ', '))}${p.parts.length > 4 ? '…' : ''}`, howMany = p => p.parts.reduce((a, q) => a + q.n, 0);
  /** 填的是 NB 号就用号；是名字，就在「司机」面板里找，转给谁还在整张名单里找（中介报的子账号多半还没有单）。只有一个人对得上才算 */
  const idOf = (text, all) => { const t = text.normalize('NFKC').trim(); if (/^\d{5}(\d{3})?$/.test(t)) return t; const hit = t.length > 1 ? (all && staff().length ? staff() : people()).filter(p => p.name.toLowerCase().includes(t.toLowerCase())) : []; return hit.length === 1 ? hit[0].id : ''; };
  const wantText = w => [w.no, w.all ? T('全部', 'all') : (w.spans || []).map(([a, b]) => (a === b ? a : `${a}-${b}`)).join(T('、', ', '))].filter(Boolean).join(' ');
  /** 断成好几截的，只写头尾 */
  const range = ({ nums }) => (nums.length > 4 ? `${nums[0].split('-')[0]}-${nums[nums.length - 1].split('-').pop()}` : nums.join(T('、', ', ')));
  /** opt：人在几个里面点了一个 */
  const tickSome = async opt => {
    if (st.busy) return; const m = st.mv; st.note = st.diag = '';
    for (const k of ['id', 'span', 'to']) { const p = C.parseMove(m[k]); if (p) { for (const q of ['id', 'span', 'to']) if (p[q] || q === k) m[q] = p[q]; break; } }
    try {
      need(!popup(), T('NB 里有弹窗开着，先处理完', 'NB has a dialog open. Finish it first'));
      const NAME = { id: T('从谁', 'From'), to: T('转给谁', 'To') }, who = k => (m[k] = need(idOf(m[k], k === 'to'), T(`「${NAME[k]}」写他的 NB 号，5 位或 8 位。名字要写到只剩一个人对得上`, `In "${NAME[k]}", enter the NB driver ID (5 or 8 digits), or enough of the name to match one driver`)));
      for (const k of ['id', 'to']) { need(m[k].trim(), T(`「${NAME[k]}」还没填`, `"${NAME[k]}" is empty`)); if (/^\d+$/.test(m[k].trim())) who(k); }
      const want = opt || need(C.parseWant(m.span), T('「哪几号」写成 30-50 这样，几段用逗号隔开。整条都转写「全部」', 'Write the numbers like 30-50. Use commas between ranges, or "all" for the whole route'));
      need(idOf(m.id) !== idOf(m.to, true) || !idOf(m.id), T('两个号一样', 'Both IDs are the same'));
      st.stop = false; st.busy = T('正在找这几单，先别动 NB', 'Finding these orders. Do not touch NB'); draw();
      const early = /^\d+$/.test(m.to.trim()) && m.to; if (early) await putId(early); await calm(); await closeSaved(); await release(); guard(); m.state = ''; m.ask = null; if (!opt) m.left = null;
      let r = null; await seek(idOf(m.id), () => { r = idOf(m.id) && C.chooseMove(panelList(), idOf(m.id), want); return r && r.ask !== 'none' && r.ask !== 'miss'; });
      const id = who('id'), to = who('to'); need(id !== to, T('两个号一样', 'Both IDs are the same')); if (!early) await putId(to);
      const w = wantText(want), own = (r.parts || []).slice(0, 6).map(p => `${p.no} ${p.lo}-${p.hi}`).join(T('、', ', ')), kin = r.kin?.length ? r.kin.map(k => `${k} ${nameOf(k)}`.trim()).join(T('、', ', ')) : '', near = kin && T(`。他家的 ${kin} 名下有`, `. ${kin} from the same broker has them`);
      need(r.ask !== 'none', T(`这个批次里 ${id} 名下没有渥太华的单`, `${id} has no Ottawa orders in this batch`) + (near || T('。看看号和批次对不对', '. Check the ID and the batch')));
      need(r.ask !== 'miss', T(`${id} 名下没有 ${w}。他有的是 ${own}`, `${id} has no ${w}. They have ${own}`) + near);
      need(r.ask !== 'dup', T(`${(r.nums || []).join('、')} 号上有两单，不知道是哪单，没勾。自己在 NB 里勾`, `Two orders share number ${(r.nums || []).join(', ')}. Not clear which one, so nothing is ticked. Tick it in NB by hand`));
      if (r.ask) m.ask = { ...r, id, w, own, near };
      else { await tickMove(id, to, r.hit, { miss: r.miss }); m.got = st.job.g; m.state = 'picked'; if (opt) m.left = (m.left || []).filter(o => o.plan !== opt.plan || o.no !== opt.no); }
    } catch (e) { fail(e); }
    st.busy = ''; draw(true);
  };
  /** 点进「从谁」「转给谁」就先把「司机」打开，名字才选得到。NB 里有没做完的事就不动 */
  const peek = async () => { if (st.busy || panelList().length) return fillWho(); try { guard(); } catch { return; } sideTab(/^司\s*机$/)?.click(); await until(() => panelList().length, 8000); await S(1500); fillWho(); };
  /** 填着的时候就写明：他有哪几号，转给的是谁 */
  const whoText = () => {
    const ps = people(), id = idOf(st.mv.id), to = idOf(st.mv.to, true), a = ps.find(p => p.id === id); if (!ps.length) return '';
    return [id && (a ? `${a.name} ${id}${T('：', ': ')}${ownText(a)}${T(`，共 ${howMany(a)} 单`, `, ${howMany(a)} orders`)}` : T(`${id} 名下没有渥太华的单`, `${id} has no Ottawa orders`)), to && (fullName(to) ? T(`转给 ${fullName(to)} ${to}`, `to ${fullName(to)} ${to}`) : T(`${to} 在这个批次里还没有单，转的时候看清名字`, `${to} has no orders in this batch yet. Check the name when you transfer`))].filter(Boolean).join(T('。', '. '));
  };
  const fillWho = () => {
    const l = root.querySelector('datalist'), h = root.querySelector('.who'); if (!l || !h) return; const ps = people(); h.textContent = whoText();
    const main = idOf(st.mv.id).slice(0, 5), list = [...ps.map(p => [p.id, `${p.name}${T('，', ', ')}${ownText(p)}`]), /* 从主账号转出去的，他家的子账号都列上 */ ...staff().filter(d => main && d.id.length === 8 && d.id.startsWith(main) && !ps.some(p => p.id === d.id)).map(d => [d.id, d.name])], key = list.join('|'); if (l.dataset.key !== key) { l.dataset.key = key; l.replaceChildren(...list.map(([value, label]) => el('option', { value, label }))); }
  };
  /** 勾好以后人要点的几步。派单表里的转单、转几单都用它 */
  const moveSteps = (g, name) => [
    twice() && putText() ? el('p', {}, putText()) : el('ol', {}, el('li', {}, T('点这个规划号上面的「转单」。旁边的「撤销」别点，点了这段就没人派了。', 'Press 「转单」 above this plan. Do not press 「撤销」 next to it: that takes the orders away from everyone.')),
      el('li', {}, putText() || T(`司机号自己填好，选的是 ${g.to}，${name}。`, `The driver fills in by itself: ${g.to}. ${name}.`)),
      el('li', {}, T(`人对才点「${nbWord('确定')}」。NB 再问一遍，写着 ${g.n} 单，就再点一次「确定」。写着别的单数，点「取消」。`, `Press 「${nbWord('确定')}」 only if it is the right person. NB asks again: if it says ${g.n} orders, press 「确定」${nbWord('确定') === '确定' ? ' once more' : ''}. If it shows another count, press 「取消」.`))),
    st.sent > 0 && el('p', {}, T('点过「确定」了，正在等 NB 更新。过几秒还没打勾，就点「核对」。', 'You pressed 「确定」. Waiting for NB to update. If there is no tick mark after a few seconds, press "Check".')),
    el('div', { className: 'bar' }, st.sent > 0 && el('button', { className: 'main', disabled: !!st.busy, onclick: recheck }, T('核对', 'Check')), el('button', { disabled: !!st.busy, onclick: untick }, T('取消勾选', 'Untick')))];
  const untick = async () => { if (st.busy) return; st.stop = false; st.busy = T('正在取消', 'Unticking'); draw(); try { await release(); } catch (e) { fail(e); } st.busy = ''; draw(); };
  const badMove = g => (g.over ? T(`没勾的也转过去了 ${g.over} 单，现在都在 ${g.to} 名下。告诉 Lin`, `${g.over} orders that were not ticked also moved to ${g.to}. Tell Lin`) : T(`${g.no} 的 ${g.w} 现在在 ${g.who} 名下，应该都在 ${g.to}。告诉 Lin`, `${g.no} ${g.w} is now under ${g.who}, but all of it should be under ${g.to}. Tell Lin`));
  const moveBox = () => {
    const m = st.mv, g = m.got, on = m.state === 'picked', past = m.state === 'ok' ? m.log.slice(0, -1) : m.log;
    const inp = (k, label, ph, list) => el('label', {}, label, el('input', { value: m[k], placeholder: ph, disabled: !!st.busy, 'aria-label': label, ...(list ? { list: 'nbh-who' } : {}), onfocus: e => { if (still) return; e.target.select(); if (list) peek(); }, oninput: e => { m[k] = e.target.value; if (k !== 'to' && m.ask) { m.ask = null; root.querySelector('.ask')?.remove(); } fillWho(); }, title: k === 'span' ? T('NB 里单子右边的那个号', 'The number on the right side of each order in NB') : '', onkeydown: e => { if (e.key === 'Enter') tickSome(); },
      onpaste: e => { const p = C.parseMove(e.clipboardData.getData('text')); if (!p) return; e.preventDefault(); for (const q of ['id', 'span', 'to']) if (p[q]) m[q] = p[q]; draw(); peek(); } }));
    const pick1 = o => el('button', { disabled: !!st.busy, onclick: () => { if (/^(split|all)$/.test(m.ask?.ask)) m.left = m.ask.opts; tickSome(o); } }, `${T(`${o.no} 的 `, `${o.no} `)}${range(o)}${T(`，${o.n} 单`, `, ${o.n} orders`)}`);
    const why = m.ask && { whole: T(`${m.ask.id} 名下有这些。整段转走就点它，只转几单就填「哪几号」`, `${m.ask.id} has these. Press one to move all of it, or fill in "Numbers" to move a few`), all: T(`${m.ask.id} 名下一共有这 ${m.ask.opts.length} 段，要一段一段转。先转哪段？`, `${m.ask.id} has these ${m.ask.opts.length} parts. They have to be moved one by one. Which one first?`), lines: T(`${m.ask.id} 有几条线都有 ${m.ask.w}，转哪条？`, `${m.ask.id} has ${m.ask.w} on more than one line. Which one?`),
      split: T(`${m.ask.w} 分在 ${m.ask.opts.length} 个规划号里，要分开转。先转哪段？`, `${m.ask.w} is split over ${m.ask.opts.length} plans and has to be moved one by one. Which one first?`), count: T(`${m.ask.id} 有的是 ${m.ask.own}。司机说的 ${m.ask.w} 要是他自己的第几单，换算过来是 ${range(m.ask.opts[0])}${m.ask.near}。问清楚再点`, `${m.ask.id} has ${m.ask.own}. If the driver counted ${m.ask.w} on their own list, that is ${range(m.ask.opts[0])}${m.ask.near}. Ask before you press`) }[m.ask.ask];
    const short = on && g.miss.length > 0 && T(`少 ${g.miss.length} 单：${C.runs(g.miss).slice(0, 8).join('、')} 不在他名下，可能送掉了，也可能本来就不是他的`, `${g.miss.length} missing: ${C.runs(g.miss).slice(0, 8).join(', ')} are not under this driver. Delivered already, or never theirs`);
    // 晚上排线用不着，收着；整批都派完了（白天送货时）、正在转的，才打开
    const show = st.mvOpen ?? !!(st.gone || on || m.ask || m.state || m.id || m.span || m.to || past.length);
    return el('details', { className: 'mv-box', open: show }, el('summary', { onclick: () => { st.mvOpen = !show; } }, el('b', {}, T('转几单给别人', 'Move some orders')), el('span', { className: 'dim' }, T('　白天司机要换单时用', ' For drivers swapping orders during the day'))), el('p', { className: 'dim' }, T('只帮你勾，「转单」自己点', 'Ticks only. You press 「转单」')),
      el('div', { className: 'mv' }, inp('id', T('从谁', 'From'), T('NB 号或名字', 'NB ID or name'), true), inp('span', T('哪几号', 'Numbers'), '30-50'), inp('to', T('转给谁', 'To'), T('NB 号或名字', 'NB ID or name'), true), el('button', { className: on ? '' : 'main', disabled: !!st.busy, onclick: () => tickSome() }, T('勾上', 'Tick'))),
      el('datalist', { id: 'nbh-who' }), el('p', { className: 'dim who' }),
      why && el('div', { className: 'ask' }, el('p', {}, why), m.ask.opts.map(pick1)),
      on && el('div', { className: 'tip on' }, T(`勾好了 ${g.id} 名下 ${g.no} 的 ${g.w}，${g.n} 单，${gotId(g.to)}。`, `Ticked ${g.no} ${g.w} under ${g.id}: ${g.n} orders, and ${gotId(g.to)}.`), short && el('p', { className: 'warn' }, short), moveSteps(g, g.name ? T(`名字是 ${g.name}`, `The name is ${g.name}`) : T('看清名字', 'Check the name'))),
      m.state === 'ok' && el('p', { className: 'good' }, T(`✓ ${g.no} 的 ${g.w}，${g.n} 单，已经在 ${g.to} 名下`, `✓ ${g.no} ${g.w}, ${g.n} orders, now under ${g.to}`)), m.state === 'bad' && el('p', { className: 'warn' }, badMove(g)),
      !on && !m.ask && m.left?.length > 0 && el('div', { className: 'ask' }, el('p', {}, T('还有没转的：', 'Still to move:')), m.left.map(pick1)),
      past.length > 0 && el('p', { className: 'dim' }, T('前面转好的：', 'Moved earlier: ') + past.slice(-6).join(T('，', '; '))));
  };
