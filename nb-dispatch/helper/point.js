  /* ---- 下一步点哪里：在 NB 的按钮上画个圈，写着「点这里」。拼进 page.js 的闭包，用它的函数和 st ----
   * 这个文件只看、只画，一下都不点。找按钮用 see，会点的那些才用 btn、press。面板收起来就不画。 ---- */
  const see = (t, r) => btns(t, r)[0] || null, wins = () => [...document.querySelectorAll('.el-dialog,.el-message-box')].filter(vis);
  /** 结果里「深度优先」那一张。bad：写着直线估算、不可用，是 NB 的路网正忙，这次的不能用 */
  const best = () => { for (const b of btns('应用此结果')) { let q = b; while (q && !/总里程/.test(q.innerText)) q = q.parentElement; if (q && /^\s*深度优先/.test(q.innerText)) return { b, bad: /直线估算|不可用/.test(q.innerText) }; } return null; };
  /**
   * 正在排的这条线做到哪一步（at），该点 NB 的哪个按钮（to）。
   * ends 起点终点没填；solve 排单、用上结果；calc NB 正在算；poor 结果不能用；zone 圈区、改名；path 一个人跑，不圈区；save 存。'' 说不准，NB 开着别的窗口
   */
  const stage = () => {
    const { no } = here, at = (at, to = null) => ({ at, to }); if (!no || !orderPanel()) return at('');
    const k = kOf(no), win = wins(), find = re => win.find(d => re.test(d.innerText)), sure = find(/确认并入库/), mode = find(/选择排单模式/), r = best();
    if (sure) return at('save', see('确认并入库', sure)); if (mode) return at('solve', see('开始排单', mode));
    if (r) { here.hush = 0; return r.bad ? at('poor', see('关闭')) : at('solve', r.b); } if (win.length) return at('');
    if (zoneText()) { const rs = drawn(); return rs.length < k ? at('zone') : looseNow() ? at('zone', see('自动分配未分组')) : rs.some(x => !/NB$/.test(x.name)) ? at('zone') : at('save', saveBtn()); }
    if (applied()) return k > 1 ? at('zone', here.own === no ? see('区域框选') : null) : at('path', see('应用路径')); if (Date.now() < here.hush) return at('calc');
    const E = endsOf(no); return (E ? spotted(E) : boxesOf().every(i => i.value.trim())) ? at('solve', see('排单')) : at('ends'); // 没有现成起点终点的线，人填了什么都算
  };
  /** 「分配司机」在 NB 里不一定是 button，按字找；屏幕最下面那个才是。找过的记着，不每次翻一遍页面；字要再对一遍：NB 会把旧按钮改个字接着用，记着的可能已经变成「重置」 */
  let bar = null, sought = 0; const BAR = '分配司机', assignBar = () => {
    if (bar) { if (bar.isConnected && vis(bar) && bar.textContent.trim() === BAR) return bar; bar = null; sought = 0; } if (Date.now() - sought < 2000) return null; sought = Date.now();
    const top = e => e.getBoundingClientRect().top, all = [...btns(BAR), ...[...document.querySelectorAll('main *')].filter(e => !e.children.length && e.textContent.trim() === BAR && vis(e)).map(e => e.closest('button') || e)]; return (bar = all.sort((a, b) => top(b) - top(a))[0] || null);
  };
  /** 现在该点 NB 的哪里。没有就不画。名字对不上的（中介可能报错了号）、子批次号没空着的不指，让人自己看清楚 */
  const target = to => {
    if (st.bare && !(st.bare.isConnected && vis(st.bare))) st.bare = null; if (st.busy || mini) return null; const g = goal(); if (!g) return (st.bare && see('取消', st.bare)) || to || (!orderPanel() && !batchNo() ? see('选择批次') : null);
    const q = st.job, win = wins(), more = win.find(d => /已有规划号/.test(d.innerText)), d = win.find(d => (g.move ? /快速转单/ : /确认派单/).test(d.innerText)); if (more) return see('确定', more);
    if (d) return q.put === 'bad' ? see('取消', d) : q.put === 'ok' && !q.tag && !(q.odd && g.id.length > 5) ? see(g.move ? '确定' : '确认派单', d) : null;
    if (win.length) return null; if (!g.move) return assignBar(); const h = heads().find(x => vis(x) && x.innerText.includes(q.plan)); return h ? see('转单', h.closest('.el-collapse-item')) : null;
  };

  const ring = el('div', { className: 'ring', hidden: true, ariaHidden: 'true' }, el('b')); root.prepend(ring); let aim = null, shown = null, words = '';
  const cross = (a, b) => b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
  /** 面板挡住了要点的按钮，就往旁边让：上下左右里挑挪得最少、又放得下的。按钮在窗口里，尽量把整个窗口都让出来。只让这一次，记下的位置不变 */
  const dodge = () => {
    const b = box.getBoundingClientRect(), q = aim.getBoundingClientRect(), r = { left: q.left - 10, right: q.right + 10, top: q.top - 10, bottom: q.bottom + 36 }, win = aim.closest('.el-dialog,.el-message-box')?.getBoundingClientRect(); // 下面多留一点，写着「点这里」
    if (!card.hidden && cross(r, card.getBoundingClientRect())) card.classList.add('low'); // 做完时中间那句话也不能盖着
    if (st.drag || !(cross(r, b) || (win && shown !== aim && cross(win, b)))) return;
    const far = ([x, y]) => Math.hypot(x - b.left, y - b.top), beside = a => [[a.right + 8, b.top], [a.left - 8 - b.width, b.top], [b.left, a.top - 8 - b.height], [b.left, a.bottom + 8]].filter(([x, y]) => x >= 8 && y >= 8 && x + b.width <= innerWidth - 8 && y + b.height <= innerHeight - 8).sort((p, n) => far(p) - far(n))[0];
    const to = (win && beside(win)) || (cross(r, b) && beside(r)); if (to) place([to[0], innerHeight - to[1] - b.height]);
  };
  /** 圈套住按钮，字写在按钮下面：上面常常是人要看的单数、算法名。按钮滚出去了，头一次替人滚回来；还是被别的东西盖着、按钮上的字变了，就不画 */
  const stick = () => {
    const r = aim?.isConnected && aim.textContent === words && aim.getBoundingClientRect(); if (!r || !r.width) { ring.hidden = true; return; }
    dodge(); const up = () => { const q = aim.getBoundingClientRect(), t = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return !!t && (t === host || t === aim || aim.contains(t)); };
    if (!up() && shown !== aim) aim.scrollIntoView({ block: 'nearest', inline: 'nearest' }); shown = aim; if ((ring.hidden = !up())) return;
    const q = aim.getBoundingClientRect(); Object.assign(ring.style, { left: `${q.left - 6}px`, top: `${q.top - 6}px`, width: `${q.width + 12}px`, height: `${q.height + 12}px` }); ring.classList.toggle('up', q.bottom > innerHeight - 40); ring.firstChild.textContent = T('点这里', 'Click here');
  };
  /** 每画一帧看一眼按钮挪了没有。NB 多出一个按钮，后面的整排往后挪，圈留在原地就套到别的按钮上了 */
  let going = false, spot = ''; const track = () => {
    if (!aim || !host.isConnected) { going = false; return; } const q = aim.getBoundingClientRect(), now = [q.x, q.y, q.width, q.height, aim.textContent === words].join(); if (now !== spot) { spot = now; stick(); } requestAnimationFrame(track);
  };
  const point = () => {
    try { const s = stage(); if (!st.busy && s.at !== here.at) seeLine(); aim = target(s.to); } catch { aim = null; /* NB 正在换页面 */ }
    words = aim ? aim.textContent : ''; stick(); if (aim && !going) { going = true; requestAnimationFrame(track); }
  };
  const eye = setInterval(() => { if (host.isConnected) point(); else clearInterval(eye); }, 400);
