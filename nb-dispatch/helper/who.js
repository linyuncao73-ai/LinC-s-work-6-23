  /* ---- 人点开 NB 的「分配司机」「转单」窗口以后，替他把司机号填好、选上那个人，不用贴。拼进 page.js 的闭包 ----
   * 只填、只选，「确认派单」「确定」由人点。照侧边栏 Claude 的脚本写，它在真 NB 上这样填过。
   * 单数不对、找不到人，就什么都不选，写明白。号也在剪贴板里，自己贴一样行。 ---- */
  const setVal = (i, v) => { i.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, v); i.dispatchEvent(new Event('input', { bubbles: true })); };
  /** 勾着、还没派出去的那一段要给谁：派单表里的，或者「转几单给别人」。做完了的不算，免得人再去转别的单时又填上一次的人 */
  const goal = () => {
    const j = st.job?.fly ? (st.job.state === 'picked' ? st.job : null) : st.jobs.find(x => x.state === 'picked'), g = st.job?.g; if (!st.job || !(j || (g && st.mv.state === 'picked'))) return null;
    return j ? { id: j.id, name: /大号$/.test(j.name) ? '' : j.name, n: j.to - j.from + 1, move: !!j.main } : { id: g.to, name: g.name, n: g.n, move: true };
  };
  /** NB 里现在勾着的，正好是书签勾的那几单 */
  const same = g => {
    if (!g.move) return mine() && [...props().checkedOrderIds].length === st.job.ids.length;
    const on = ticks(), want = st.job.all.filter(o => st.job.g.ids.includes(keyOf(o))); return on.length === want.length && want.every(o => isOn(on, o));
  };
  /** NB 切成英文以后，只有转单这个窗口的标题和两个按钮跟着变成英文，别的还是中文。shown 把按钮的字写成窗口里现在的样子 */
  const QUICK = /快速转单|Quick Transfer/, EN = { 确定: 'Confirm', 取消: 'Cancel' }, isTo = d => QUICK.test(d.innerText), nbWord = t => (wins().some(d => isTo(d) && btns(EN[t], d).length) ? EN[t] : t);
  const plainName = s => s.replace(/[\u200b-\u2060]/g, '').replace(/\s+/g, ' ').trim();
  /** 人点了 NB 的什么，可能就是开窗口的那一下：找 3 秒。窗口已经开着时不管，免得把人改过的又填回去 */
  const soon = () => {
    if (popup()) return; const q = st.job; if (!goal()) { const was = picked(); for (const ms of [500, 1500]) setTimeout(() => bare(was), ms); return; }
    q.till = Date.now() + 3000; if (q.put !== 'look') { q.put = ''; setTimeout(putDriver, 250); }
  };
  const countIn = d => +(d?.innerText.match(/本次分配\s*(\d+)\s*单/) || [])[1] || 0;
  /** 没点「选中」就点了「分配司机」。was 是点之前勾着几单：一单没勾，NB 会把没派的全选上；刚存好一条线，整条都还勾着。看见了马上说。人自己勾的几单不管 */
  const bare = was => {
    const d = [...document.querySelectorAll('.el-dialog')].find(d => vis(d) && /确认派单/.test(d.innerText)), n = countIn(d); if (!n || st.busy || goal()) return;
    const no = was && lineNow(), L = no && st.lines[no], k = L ? lineView(L).rows.length : 0; if (was && !(k > 1 && n >= L.items.length)) return; st.bare = d; // 圈着「取消」，见 point.js
    st.note = was ? T(`勾着的是 ${no} 整条 ${n} 单，要分 ${k} 段派。点「取消」，在「派司机」里一段一段点「选中」`, `All ${n} orders of ${no} are ticked, but it is split into ${k} ranges. Press 「取消」, then press "Tick" under "Assign drivers", one range at a time`)
      : T(`刚才一单都没勾，NB 把 ${n} 单全选上了。点「取消」，先在「派司机」里点「选中」`, `Nothing was ticked, so NB selected all ${n} orders. Press 「取消」, then press "Tick" under "Assign drivers" first`); foot();
  };
  /** q.put：'' 窗口还没开，look 正在填，ok 填好了，no 没填上、自己填，bad 勾着的单不对、别派。q.why 写着为什么 */
  const putDriver = async () => {
    const q = st.job, g = goal(); if (!g || /*GIVE*/st.busy || q.put) return; q.put = 'look';
    const win = () => [...document.querySelectorAll('.el-dialog')].find(d => vis(d) && (g.move ? isTo(d) : /确认派单/.test(d.innerText))), here = () => q === st.job && win();
    const end = (put, why = '') => { Object.assign(q, { put, why }); if (q === st.job && !st.busy) draw(); };
    let d; while (!(d = win()) && Date.now() < q.till && q === st.job) await S(120); if (!d || q !== st.job) { q.put = ''; return; }
    // 窗口和想的不一样：除了请人自己填，备一份窗口长什么样。字都换成 x、0，看不出是谁
    const items = () => [...(g.move ? document : d).querySelectorAll(g.move ? '.el-select-dropdown__item' : '.el-table-v2__row')].filter(vis);
    const lost = why => {
      const one = items()[0]; st.trace = `窗口：${shape(d)}。里面的输入框：${[...d.querySelectorAll('input')].map(i => i.placeholder || i.type).join(' ')}。名单 ${items().length} 行${one ? `，头一行 ${plainName(one.innerText).replace(/\d/g, '0').replace(/[^\s0()（）]/g, 'x').slice(0, 60)}，${shape(one)}` : ''}`;
      fail(strange('司机号没填上，自己填就行', 'The driver was not filled in. Do it by hand')); end('no', why);
    };
    try {
      const n = await until(() => countIn(d), g.move ? 0 : 600);
      if (n && n !== g.n) return end('bad', T(`窗口里写的是 ${n} 单，应该是 ${g.n} 单。点「取消」，再勾一次`, `The window says ${n} orders, but it should be ${g.n}. Press 「取消」, then tick again`));
      if (!same(g)) return end('bad', T(`NB 里勾着的变过了，不是书签勾的那几单。点「${nbWord('取消')}」，再勾一次`, `The ticks in NB have changed since the bookmark set them. Press 「${nbWord('取消')}」, then tick again`));
      const input = [...d.querySelectorAll('input')].find(i => vis(i) && (g.move || /司机号/.test(i.placeholder))); if (!input) return lost();
      if (g.move) { (d.querySelector('.el-select__wrapper') || input).click(); await S(500); } setVal(input, g.id);
      const mine = new RegExp(g.move ? `^${g.id}\\s*[（(]` : `[（(]${g.id}[)）]`), hit = () => { const all = items().filter(x => mine.test(plainName(x.innerText))); return all.length === 1 ? all[0] : null; };
      await until(() => !here() || hit(), 6000); await S(300); const row = here() && hit(); if (!here()) return end(''); if (!row) return lost(T(`NB 里没查到 ${g.id}`, `NB did not find ${g.id}`));
      // 名单里写「名字 (号)」，转单的下拉里写「号（名字）」；行里别的字不要
      q.who = ((plainName(row.innerText).match(new RegExp(g.move ? `${g.id}\\s*[（(]([^（()）]*)` : `([^（()）]*)[（(]${g.id}[)）]`)) || [])[1] || '').trim().slice(0, 40); q.odd = !!g.name && !q.who.toLowerCase().includes(g.name.toLowerCase()); (row.querySelector('.el-radio') || row).click();
      const on = await until(() => (g.move ? d.innerText.includes(g.id) : hit()?.querySelector('.is-checked')), 3000); q.tag = !g.move && !!d.querySelector('.el-tag'); if (!on) return lost(); st.note = st.diag = ''; end('ok');
    } catch { lost(); }
  };
  /** 窗口开了以后写给人看的。名字对不上：中介的司机（号有 8 位）可能是报错了号，要提醒；自己的司机号是固定的，只是平时叫的和 NB 登记的不一样 */
  const putText = () => {
    const q = st.job, g = goal(), last = g?.move ? nbWord('确定') : '确认派单'; if (!g || !q.put) return null;
    if (q.put === 'look') return T('正在填司机号…', 'Filling in the driver…'); if (q.put === 'bad') return el('b', { className: 'bad' }, q.why + T('。', '. '));
    const d = g.move && twice(); if (d && twiceN(d) === g.n) return el('b', {}, T(`NB 再问一遍，写着 ${g.n} 单，对的。点「确定」。`, `NB asks again and says ${g.n} orders, which is right. Press 「确定」.`));
    if (q.put === 'ok') return [el('b', {}, T(`✓ 填好了：${g.id} ${q.who}。`, `✓ Filled in: ${g.id} ${q.who}. `)), q.odd && (g.id.length > 5 ? el('b', { className: 'bad' }, T(`表上写的是 ${g.name}，不是同一个人就点「${nbWord('取消')}」。`, `The list says ${g.name}. If it is not the same person, press 「${nbWord('取消')}」. `)) : T(`表上叫 ${g.name}。`, `The list calls them ${g.name}. `)), q.tag && el('b', { className: 'bad' }, T('「子批次号」要空着，先清掉。', 'Clear 「子批次号」 first. It must be empty. ')),
      g.move ? T(`人对就点「${last}」，NB 会再问一遍。`, `If it is the right person, press 「${last}」. NB will ask once more.`) : T(`窗口里写着 ${g.n} 单，就点「${last}」。`, `If the window says ${g.n} orders, press 「${last}」.`)];
    return [el('b', {}, T('没填上，自己填。', 'Not filled in. Do it by hand. ')), q.why && q.why + T('。', '. '), T(`在「司机号」里粘贴（${gotId(g.id)}），选 ${g.id}${g.name && `，名字是 ${g.name}`}，写着 ${g.n} 单才点「${last}」。`, `Paste into 「司机号」 (${gotId(g.id)}) and pick ${g.id}${g.name && `, name ${g.name}`}. Press 「${last}」 only if it says ${g.n} orders.`)];
  };
