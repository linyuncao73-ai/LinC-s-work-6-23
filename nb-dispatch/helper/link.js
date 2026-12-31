  /* ---- 和排线网站直接连着，不用来回复制。拼进 page.js 的闭包，用它的函数和 st ----
   * 只认 SITE_URL 那个网站：收的时候看来源，发的时候写死收件人。来回的都是和复制粘贴一样的表，没有代码；收到的只当文字用。
   * 从网站点「打开 NB」，或者在面板上点「连上排线网站」，都连得上。两边每 2.5 秒打一次招呼，哪边刷新了都能再接上。
   * NB 要是不让别的页面和它连着，就连不上，复制粘贴照旧。 ---- */
  if (!window.name) window.name = 'yow-nb'; // 网站的「去 NB」认这个名字，不会再打开第二个
  const HOME = new URL(SITE_URL).origin, link = { peer: null, win: null, miss: 9, shown: false, tried: 0, out: new Map(), n: 0, sum: '', was: '', list: '', batch: '', ask: '', said: '', now: '', did: '' };
  const alive = w => { try { return !!w && !w.closed; } catch { return false; } }, linked = () => alive(link.peer) && link.miss < 4;
  const post = (w, m) => { try { if (alive(w)) w.postMessage({ nb: 1, v: VER, ...m }, HOME); } catch { /* 那边刚关 */ } };
  /** 打招呼时带上哪个批次、每条线几单 */
  const hello = t => ({ t, batch: st.batch, totals: st.batch && link.sum.includes(st.batch) ? link.sum : '', now: { no: here.no, at: here.at, busy: st.busy, i: st.step?.i || 0, n: st.step?.n || 0, lines: part(progress, {}) } });
  /** 每条线到哪了：派掉几单、排好还没派的几单、一共几单。NB 手里的东西没换过就不重算 */
  let told = [], far = {}; const progress = () => {
    const p = orderPanel()?.props; if (!p || !st.totals.length) return {}; const now = [p.subBatchList, p.storedOrders, p.orderDriverMap, st.totals]; if (now.every((x, i) => x === told[i])) return far; told = now;
    return (far = Object.fromEntries(st.totals.map(({ no, total }) => { if (lineGone(no)) return [no, [total, 0, total]]; const os = partOf(no)?.orders || [], given = os.filter(o => has(p.orderDriverMap, o.id)).length; return [no, [Math.max(0, total - os.length) + given, os.filter(o => has(p.storedOrders, o.id) && !has(p.orderDriverMap, o.id)).length, total]]; })));
  };
  /** 换了条线、开始做、做完了：马上告诉网站，不等下一次招呼 */
  const tellNow = () => { const key = [st.busy, st.step?.i, here.no, here.at].join('|'); if (key !== link.now) { link.now = key; if (linked()) post(link.peer, hello('me')); } };
  /** 人在网站上点了「去 NB 排」「去 NB 选中」：等于在这个面板上点了那条线、那一段。只有这三样，排单、存、派还是人在 NB 里点 */
  const obey = m => {
    if (!m.id || m.id === link.did) return; link.did = m.id; const no = String(m.no || ''), sorry = t => { st.note = t; foot(); };
    if (st.busy) return sorry(T('书签正在做别的，做完再点一次', 'The bookmark is busy. Try again when it is done')); if (m.batch !== st.batch) return sorry(T(`网站上那张表是 ${m.batch}，NB 开着的是 ${st.batch}`, `The board on the site is ${m.batch}, but NB shows ${st.batch}`));
    if (m.act === 'read') return read(); if (!st.totals.some(l => l.no === no)) return; if (m.act === 'line') return start(no); if (m.act !== 'tick') return;
    const j = st.jobs.find(x => x.no === no && x.from === +m.from && x.to === +m.to && x.state !== 'ok'); st.run = !!m.run && !!j?.main; return j ? pick(j) : sorry(T(`「派司机」里没有 ${no} ${+m.from}-${+m.to}。先点「读号段」`, `${no} ${+m.from}-${+m.to} is not under "Assign drivers". Press "Read ranges" first`));
  };
  /** 还没说收到的表，再送一遍。先存先送 */
  const flush = () => { for (const m of link.out.values()) post(link.peer, m); };
  /** key 一样的，新的顶掉旧的。没连上也先放着，连上就送 */
  const send = (key, text) => { link.out.delete(key); link.out.set(key, { t: 'table', id: `${Date.now()}-${++link.n}`, text }); if (linked()) flush(); };
  const rangesOf = v => C.rangesText(st.batch, v, VER)/*SIDE_PLAN*/;
  /** 这几条线的号段送过去。all：整批读过一遍，前面一条一条送的都不算了 */
  const sendLines = (nos, all) => {
    const v = views().filter(l => nos.includes(l.no)); if (all) for (const k of [...link.out.keys()]) if (k.startsWith('ranges')) link.out.delete(k);
    if (all ? v.length : v.some(l => l.rows.length || l.drivers.length)) send(all ? 'ranges' : `ranges ${nos}`, rangesOf(v));
  };
  const sendBoard = () => send('board', C.boardText(st.batch, st.board.lines, st.board.totals, VER));
  /** 派好的、派错的，马上告诉网站，不用等「读派单结果」 */
  const sendGiven = () => { const l = st.jobs.filter(j => /ok|bad/.test(j.state)); if (l.length && st.jobBatch === st.batch) send('given', C.givenText(st.batch, l, VER)); };

  /** 网站上的派单表变了：和手里的并起来。勾着的那段要是换了人，收掉重来 */
  const takeJobs = text => {
    if (st.busy || text === link.list) return; const p = C.parseJobs(text); if (!p || !st.batch || (p.batch && p.batch !== st.batch)) return;
    const { jobs, gone, now } = C.mergeJobs(st.jobs, p.jobs); link.list = text; st.jobs = jobs; st.jobBatch = st.batch; st.src = 'list'; draw(); if (!gone) return;
    const what = `${gone.no} ${gone.from}-${gone.to}`, say = now ? T(`网站上 ${what} 换成了 ${now.id}`, `${what} is now for ${now.id} on the site`) : T(`网站上 ${what} 不用派了`, `${what} no longer needs assigning on the site`);
    if (popup()) { st.note = say + T('。NB 的窗口里还是原来的人，点「取消」，再点它的「选中」', '. The NB window still has the old driver. Cancel it, then press "Tick" again'); return foot(); }
    act(say + T('，正在收掉刚才勾的', '. Clearing the old ticks'), async () => { await release(); st.note = say + T('，刚才勾的收掉了', '. The old ticks are cleared'); });
  };
  const fromSite = m => {
    const was = JSON.stringify([link.batch, link.ask]); link.batch = String(m.batch || ''); link.ask = String(m.ask || '').slice(0, 200);
    // 分几段听网站的。已经读出号段的线，照 NB 里真的
    if (m.k && link.batch === st.batch) for (const no of Object.keys(m.k)) { const k = +m.k[no]; if (/^33\d{3}$/.test(no) && k >= 1 && k <= 6 && !st.lines[no]?.items.length) st.k[no] = k; }
    if (typeof m.jobs === 'string') takeJobs(m.jobs); if (was !== JSON.stringify([link.batch, link.ask])) draw();
  };
  addEventListener('message', e => {
    const m = e.data; if (e.origin !== HOME || !m || m.yow !== 1 || !e.source || !host.isConnected) return;
    const on = linked(); link.peer = e.source; link.miss = 0; if (m.t === 'hi') post(e.source, hello('me'));
    if (m.t === 'got') { for (const [k, q] of link.out) if (q.id === m.id && !m.wait) { link.out.delete(k); link.said = String(m.say || '').slice(0, 200); draw(); } } else if (m.t === 'do') obey(m); else fromSite(m);
    if (!on) { flush(); draw(); }
  });
  /** 每 2.5 秒：打个招呼，没送到的再送。单量连着两次一样才带：NB 刚刷新时会先冒出半截的数 */
  /** 司机名单：NB 打开时自己读好的，拿来给网站，不用翻 Excel。只经过这里，不存；换过才再送 */
  let named = ''; const sendPeople = () => { const l = staff(); if (!l.length) return; const text = C.peopleText(l, VER); if (text !== named) { named = text; send('people', text); } };
  const beat = () => {
    const on = linked(), sum = st.totals.length && !st.busy ? C.totalsText(st.batch, st.totals, VER) : ''; if (sum) { if (sum === link.was) link.sum = sum; link.was = sum; }
    link.miss++; for (const w of new Set(on ? [link.peer] : [link.peer, link.win, window.opener])) if (w !== window) post(w, hello('hi')); if (on) { if (!st.busy) sendPeople(); flush(); } if (link.shown !== linked()) draw();
  };
  /** 开着就切过去，没开就打开。认名字：浏览器只让这样切到别的标签页。再点一次还没连上，就让它重新打开网站 */
  const showSite = () => {
    const again = !linked() && Date.now() - link.tried < 120000, w = link.win = window.open(again ? SITE_URL : '', 'yow-nb-site'); link.tried = Date.now();
    if (!w) { st.note = T('浏览器拦住了新标签页。点地址栏右边的小图标，选「始终允许」，再点一次', 'The browser blocked the new tab. Click the small icon at the right of the address bar, allow it, then press again'); return foot(); }
    try { if (w.location.href === 'about:blank') w.location.href = SITE_URL; } catch { /* 网站已经开着，读不到它的地址 */ } w.focus(); setTimeout(draw, 15000);
  };
  const linkBox = () => {
    const on = linked(), other = on && link.batch && st.batch && link.batch !== st.batch;
    return el('div', { className: 'link-box' }, el('div', { className: 'bar' }, on ? el('b', { className: 'good' }, T('✓ 连着排线网站', '✓ Linked to the dispatch site')) : el('button', { className: 'main', onclick: showSite }, T('连上排线网站', 'Link the dispatch site')),
      on ? el('button', { className: 'mini', onclick: showSite }, T('看网站', 'Show it')) : el('span', { className: 'dim' }, link.tried && Date.now() - link.tried > 12000 ? T('没连上。再点一次，还不行就用「复制」来回贴', 'Not linked. Press again. If it still fails, copy and paste') : T('连上以后，单量、号段、派单表自己过去，不用复制', 'Then volumes, ranges and the assign list go over by themselves')),
      on && link.said && !link.ask && el('span', { className: 'dim' }, T('网站：', 'Site: '), link.said)),
      on && link.ask ? el('p', { className: 'warn' }, T('网站上要你点一下：', 'The site needs an answer: '), link.ask) : other ? el('p', { className: 'dim' }, T(`网站上那张表是 ${link.batch}，和 NB 开着的不是一批`, `The board on the site is ${link.batch}, not the batch open in NB`)) : null);
  };
