  /* ---- 照表把司机派完（试用）。只在试用书签里，拼在 auto.js 后面 ----
   * 人看过「派司机」那张表、点一次才开始。第一段填好先停住，人看过名字和单数才点「确认派单」；后面的自己点。
   * 勾单用 pick，填号用 putDriver，派给了谁看 result，和人一段一段派走的是同一套核对。
   * 只派表上还没派的：不转单，不换已经派好的人，不点「重置」。点「确认派单」以前有一样不对，这一段就跳过，连着两段不成就停；点了以后看不到结果，马上停，不重点。 */
  const gv = { on: false, ok: '', ask: null, sum: '', miss: [] };
  const ordersOf = j => j.to - j.from + 1, isMain = j => /大号$/.test(j.name), todoJobs = () => st.jobs.filter(j => !/ok|bad/.test(j.state) && !j.main && j.id), sameJob = j => st.jobs.find(x => x.no === j.no && x.from === j.from && x.to === j.to && x.id === j.id && !x.main);
  const giveWin = () => [...document.querySelectorAll('.el-dialog')].find(d => vis(d) && /确认派单/.test(d.innerText) && countIn(d)), twinWin = () => [...document.querySelectorAll(WIN)].find(d => vis(d) && /已有规划号/.test(d.innerText) && /新建规划号，原任务不变/.test(d.innerText));
  /** 只关还没点「确认派单」的窗口 */
  const shut = async () => { for (const d of [twinWin(), giveWin()]) if (d) { btns('取消', d)[0]?.click(); await S(400); } };
  const sure = m => Object.assign(new Error(m), { sure: true });
  const giveOne = async (job, i, n, sent) => {
    const at = `${job.no} ${job.from}-${job.to}`, size = ordersOf(job), who = `${job.name.replace(/大号$/, T('大号', 'main ID'))} ${job.id}`.trim();
    const step = (zh, e) => { note(`${at} ${zh}`); st.title = `${i + 1}/${n} ${at} · NB`; st.busy = T(`正在派 ${at} → ${who}（${i + 1}/${n}）：${zh}。别动 NB`, `Assigning ${at} → ${who} (${i + 1}/${n}): ${e}. Do not touch NB`); draw(); };
    for (let t = 1; ; t++) {
      if (st.stop) return false; const now = sameJob(job); need(now, T('表变过了，这一段没派', 'The list changed, so this one was skipped')); if (now.state === 'ok') return true;
      note(`${at} 勾单`); st.busy = ''; await pick(now, true); const j = sameJob(job), q = st.job; if (j?.state !== 'picked') { const m = st.note; st.note = ''; step('没勾上', 'not ticked'); throw new Error(m || T('没勾上', 'Not ticked')); }
      const back = async m => { await shut(); throw new Error(m); };
      step('填司机号', 'filling in the driver'); await until(() => !/派单失败|已分配给/.test(says()), 6000);
      need(picked() === size, T(`NB 里勾着 ${picked()} 单，应该是 ${size} 单`, `NB has ${picked()} orders ticked instead of ${size}`)); const bar = () => { const b = assignBar(); return b && b.getBoundingClientRect().top > innerHeight * 0.8 && b; }; need(await until(bar, 6000), T('没看到 NB 最下面的「分配司机」', '「分配司机」 at the bottom of NB is not there')).click();
      Object.assign(q, { put: '', till: Date.now() + 8000 }); await putDriver();
      if (q.put !== 'ok') await back(q.why || T('司机号没填上', 'The driver was not filled in')); if (q.tag) await back(T('「子批次号」不是空的', '「子批次号」 is not empty')); if (q.odd && j.id.length > 5) await back(T(`NB 里 ${j.id} 叫 ${q.who}，表上是 ${j.name}`, `In NB ${j.id} is ${q.who}, but the list says ${j.name}`));
      let mine = false; const gone = () => !giveWin() || !!twinWin() || !!driverId(get(props().orderDriverMap, q.ids[0]));
      if (gv.ok !== st.sub) {
        gv.ask = { at, id: j.id, who: q.who, name: j.name, size, say: '' }; mini = false; st.hands = true; st.busy = T(`${at} 填好了，还没派，等你看`, `${at} is filled in but not assigned. Waiting for you`); st.title = T(`等你看 ${at}`, `Check ${at}`); note('等人看'); draw(true);
        while (!gv.ask.say && !st.stop && !gone()) await S(200); const say = gv.ask.say; gv.ask = null; st.hands = false; mine = !say && !st.stop && gone(); // 人也可能直接点了 NB 自己的「确认派单」
        if (st.stop || say === 'no') { await shut(); st.stop = true; return false; }
        if (mine && !twinWin() && !(await until(() => /已分配给/.test(says()) || driverId(get(props().orderDriverMap, q.ids[0])), 5000))) { st.stop = true; return false; } // 人点了「取消」
      }
      if (st.stop) { await shut(); return false; }
      step('派出去，看 NB 记的是谁', 'assigning and checking'); sent.now = true;
      if (!mine) { const d = giveWin(), b = d && btns('确认派单', d)[0], on = d && [...d.querySelectorAll('.el-table-v2__row')].filter(r => r.querySelector('.is-checked')); if (!d || on.length !== 1 || !new RegExp(`[（(]${j.id}[)）]`).test(plainName(on[0].innerText)) || countIn(d) !== size || !same(goal() || {}) || !b || b.disabled) { sent.now = false; await back(T('窗口变过了，没派', 'The window changed, so nothing was assigned')); } b.click(); }
      let asked = false, bad = ''; await until(() => { const w = twinWin(); if (w && !asked) { asked = true; btns('确定', w)[0]?.click(); } bad = (says().match(/派单失败|派单请求失败|操作失败/) || [])[0] || ''; return bad || result(); }, 40000);
      const end = sameJob(job)?.state;
      if (end === 'ok') { sent.now = false; gv.ok = st.sub; await until(() => !popup(), 20000); await S(500); return true; }
      if (end === 'bad') throw sure(T(`派成了 ${j.got || '别人'}，应该是 ${j.id}。先别往下派，告诉 Lin`, `Assigned to ${j.got || 'someone else'} instead of ${j.id}. Stop here and tell Lin`));
      if (!bad) throw sure(T('点了「确认派单」，没看到结果。看一眼 NB，再点「读派单结果」', 'No result after 「确认派单」. Check NB, then press "Read assignments"'));
      const dup = /Duplicate/i.test(says()); await shut(); sent.now = false; if (!dup || t > 2) throw new Error(T('NB 说派单失败，这一段没派', 'NB says it failed. This one is not assigned'));
      step('NB 撞号，刷新再来一次', 'number clash in NB, refreshing and trying again'); await freshen(); // 技能在真 NB 上碰到过，刷新以后再派就行。已经派上的，pick 会看出来
    }
  };
  const giveAll = async () => {
    const list = todoJobs(), n = list.length, sum = a => a.reduce((t, j) => t + ordersOf(j), 0), big = list.filter(isMain), none = st.jobs.filter(j => !/ok|bad/.test(j.state) && !j.main && !j.id), own = list.filter(j => !isMain(j) && j.id.length === 5), twice = [...new Set(own.filter(j => own.some(x => x !== j && x.id === j.id)).map(j => `${j.name || j.id} ${sum(own.filter(x => x.id === j.id))}`))];
    if (!n || !confirm([T(`照表派 ${n} 段，${sum(list)} 单？`, `Assign ${n} ranges, ${sum(list)} orders?`), big.length && T(`中介 ${big.length} 段先派到大号上，报了司机再转单。`, `${big.length} go to the broker main IDs first. Transfer them when the broker names the driver.`), twice.length && T(`一个人跑两段以上：${twice.join('、')} 单。`, `More than one range: ${twice.join(', ')} orders.`), none.length && T(`${none.map(j => `${j.no} ${j.from}-${j.to}`).join('、')} 还没定司机，先不派。`, `No driver yet, skipped: ${none.map(j => `${j.no} ${j.from}-${j.to}`).join(', ')}.`), T('第一段填好会停下来等你看。', 'It stops at the first one for you to check.')].filter(Boolean).join('\n'))) return;
    await work(async () => {
      Object.assign(gv, { on: true, sum: '', miss: [] }); if (gv.ok !== st.sub) gv.ok = ''; let bad = 0, good = 0, orders = 0; const sent = { now: false };
      try {
        for (const [i, j] of list.entries()) {
          if (running()) throw new Error(WAIT());
          try { if (!(await giveOne(j, i, n, sent))) { st.note = T('停了', 'Stopped'); break; } good++; orders += ordersOf(j); bad = 0; } catch (e) {
            note(`出错 ${j.no} ${j.from}-${j.to}`); gv.miss.push(`${j.no} ${j.from}-${j.to}${T('：', ': ')}${e.message}`); if (e.sure || sent.now || st.stop) { if (sent.now && !e.sure) gv.miss.push(T('这一段可能已经派出去了，看一眼 NB', 'This one may already be assigned. Check NB')); break; } if (++bad === 2) { st.note = T('连着两段没派成，先停下', 'Two in a row failed, so it stopped'); break; }
          }
        }
      } finally { gv.on = false; gv.ask = null; st.hands = false; st.owe = ''; const rest = todoJobs().length; gv.sum = T(`派好 ${good} 段，${orders} 单`, `${good} assigned, ${orders} orders`) + (rest ? T(`，还有 ${rest} 段没派`, `, ${rest} left`) : good && !none.length ? T('。点「读派单结果」再对一遍', '. Press "Read assignments" to check once more') : '') + (none.length ? T(`，${none.length} 段还没定司机，在下面选`, `, ${none.length} with no driver yet, pick one below`) : ''); }
    });
  };
  const giveAsk = () => { const a = gv.ask, odd = a.name && !isMain(a) && !a.who.toLowerCase().includes(a.name.toLowerCase());
    return el('section', { className: 'ask' }, el('h3', {}, T(`${a.at} 填好了，还没派`, `${a.at} is filled in, not assigned yet`)), el('p', {}, T('看 NB 的窗口：人是不是 ', 'Look at the NB window. Is the driver '), el('b', {}, `${a.who} ${a.id}`), T('，是不是 ', ', and does it say '), el('b', {}, T(`${a.size} 单`, `${a.size} orders`)), T('？对的话，后面的不再停。', '? If so, it will not stop for the others.')),
      odd && el('p', { className: 'warn' }, T(`表上叫 ${a.name}，NB 里叫 ${a.who}`, `The list calls them ${a.name}, NB calls them ${a.who}`)), el('div', { className: 'bar' }, el('button', { className: 'main', onclick: () => { a.say = 'yes'; } }, T('对，派', 'Right, assign')), el('button', { onclick: () => { a.say = 'no'; } }, T('不对，不派', 'Wrong, do not assign')))); };
  const giveBox = () => {
    if (au.ask) return null; if (gv.ask) { box.classList.add('asking'); return giveAsk(); } const list = todoJobs(), n = list.length; if (!n && !gv.sum) return null;
    return el('section', {}, el('h3', {}, T('照表派司机', 'Assign the whole list'), el('span', { className: 'dim' }, T('试用', 'trial'))),
      n > 0 && el('p', { className: 'dim' }, T('先看下面「派司机」的人对不对，要换先换好。点一次，一段一段替你派完；第一段填好会停下来等你看。', 'Check the drivers under "Assign drivers" below and change them first. Press once and it assigns them one by one. It stops at the first one for you to check.')),
      n > 0 && el('button', { className: 'main', disabled: !!st.busy, onclick: giveAll }, T(`派这 ${n} 段，${list.reduce((t, j) => t + ordersOf(j), 0)} 单`, `Assign these ${n}, ${list.reduce((t, j) => t + ordersOf(j), 0)} orders`)),
      gv.sum && el('p', { className: `tip${gv.miss.length ? '' : ' good'}` }, gv.sum), gv.miss.map(m => el('p', { className: 'warn' }, m)));
  };
