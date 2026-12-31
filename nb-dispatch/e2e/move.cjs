/* 「司机」面板里的转单，只在仿造的 NB 页面上走：转几单给别人、整条转走、派单表里的转单、派好自动勾下一段。
   书签只勾，「转单」「确定」由这里的「人」点。node e2e/move.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), zones = JSON.parse(read('src/data/zones.json')), t0 = Date.now(), log = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`);
const LINES = [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33020', counts: [70, 66] }], NAMES = { 90005: 'Test One', 90003: 'Test Xpress Inc', 90002: 'Demo Two', 90007: 'Demo Seven', 90021: 'Extra Test' };
(async () => {
  const { createServer } = await import('vite'), v = await createServer({ root, server: { middlewareMode: true, watch: null }, optimizeDeps: { noDiscovery: true }, appType: 'custom', logLevel: 'error' }), { bookmarkCode } = await v.ssrLoadModule('/src/bookmarklet.ts');
  const code = { false: bookmarkCode(false), true: bookmarkCode(true) }; await v.close();
  const errs = [], all = [];

  /** 开一个仿造的 NB。派好的：[线, 从, 到, 谁]。各开各的浏览器：剪贴板是整个浏览器共用的，几样一起跑会互相盖掉 */
  const open = async (given, { trial = false, long = false, news = null, tab = '区域', format = 'number' } = {}) => {
    const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), nb = await ctx.newPage(); ctx.once('close', () => br.close()); nb.on('pageerror', e => errs.push(e.message));
    await ctx.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' }));
    await ctx.route(/raw\.githubusercontent\.com/, r => (/bookmark\.json/.test(r.request().url()) && news ? r.fulfill({ json: news, headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } })));
    await nb.clock.install({ time: new Date('2026-12-28T15:00:00Z') }); await nb.goto('https://nb.test/');
    await nb.addScriptTag({ content: read('node_modules/vue/dist/vue.global.prod.js') }); await nb.addScriptTag({ content: read('e2e/mock-nb.js') });
    await nb.evaluate(([l, z, g, long, names, tab, f]) => { startMock({ lines: l, zones: z, driverFormat: f }); Object.assign(nb.s, { whole: true, long, tab, names }); g.forEach(a => nb.assign(...a)); if (g.length) nb.reopen(); }, [LINES, zones.templates, given, long, NAMES, tab, format]);
    await nb.evaluate(c => { (0, eval)(c); }, code[trial]);
    const x = {
      nb, ctx, ui: f => nb.locator('#nb-helper').locator(f), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText),
      /** 假时钟走一点、真的画一下：滚动要等浏览器画过才算 */
      run: async ms => { for (let t = 0; t < ms; t += 250) { await nb.clock.runFor(250); await new Promise(r => setTimeout(r, 20)); } },
      wait: async () => { for (let i = 0; i < 900; i++) { await x.run(250); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('太久'); },
      fill: async (...a) => { if (!(await x.ui('.mv-box').getAttribute('open')) && !(await x.ui('.mv').isVisible())) await x.ui('.mv-box summary').click(); for (const [i, t] of a.entries()) if (t !== null) await x.ui('.mv input').nth(i).fill(t); },
      go: async (...a) => { await x.fill(...a); await x.ui('.mv button').click(); await x.wait(); },
      press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await x.wait(); },
      picks: () => nb.evaluate(() => [...nb.s.picks].sort()), ids: (no, a, b) => nb.evaluate(([n, p, q]) => nb.all.find(l => l.no === n).list.filter(o => o.stop + 1 >= p && o.stop + 1 <= q).map(o => o.id).sort(), [no, a, b]),
      did: () => nb.evaluate(() => clicks.filter(c => !/^勾 /.test(c))), clip: () => nb.evaluate(() => navigator.clipboard.readText()), st: f => nb.evaluate(f), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `${n}.png`) }) : null),
      /** 人点「转单」、填号、点「确定」；NB 再问一遍，再点一次 */
      tap: (win, name) => nb.locator('.el-dialog', { hasText: win }).getByRole('button', { name }).click(),
      human: async (to, ms = 6000) => { await nb.locator('#app').getByRole('button', { name: '转单' }).first().click(); await nb.getByPlaceholder('请选择司机号').fill(to); await x.tap('快速转单', '确定'); await x.run(1000); await x.tap('确认转单', '确定'); await x.run(ms); },
      /** 圈套着哪个窗口的哪个按钮，没画就是空 */
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); if (r.hidden) return ''; const q = r.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2); return `${e.closest('.el-dialog')?.innerText.trim().slice(0, 4) ?? ''} ${e.innerText.trim()}`; }),
      owns: (no, a, b) => nb.evaluate(([n, p, q]) => [...new Set(nb.all.find(l => l.no === n).list.filter(o => o.stop + 1 >= p && o.stop + 1 <= q).map(o => nb.real.get(o.id)))], [no, a, b]),
    };
    await x.run(3000); return x;
  };
  const NEVER = /转单|确定|撤销|重置|派单|清除/;

  // ---- 一条线：填三格、勾、人转、看结果。单子少的、多到只画看得见的、试用书签，都走一遍
  for (const [trial, long] of [[false, false], [false, true], [true, true]]) all.push(async () => {
    const x = await open([['33014', 1, 116, '90005'], ['33014', 117, 233, '90003'], ['33014', 234, 349, '90007']], { trial, long });
    for (const [a, re] of [[['', '30-50', '90003'], /「从谁」还没填/], [['90005', '30-50', ''], /「转给谁」还没填/], [['9000', '30-50', '90003'], /「从谁」写他的 NB 号/], [['90005', '50-30', '90003'], /写成 30-50 这样/], [['90005', '30-50', '90005'], /两个号一样/], [['90005', '130-150', '90003'], /90005 名下没有 130-150。他有的是 33014 1-116/], [['90009', '30-50', '90003'], /90009 名下没有渥太华的单/]]) { await x.go(...a); A.match(await x.panel(), re); A.deepEqual(await x.picks(), []); A.doesNotMatch(await x.panel(), /复制出错细节/); }
    await x.go('90005', '30-50', '90003'); A.deepEqual(await x.picks(), await x.ids('33014', 30, 50)); let p = await x.panel(); A.match(p, /勾好了 90005 名下 33014 的 30-50，21 单，号已复制/); A.match(p, /司机号自己填好，选的是 90003，名字是 Test Xpress Inc/); A.match(p, /NB 再问一遍，写着 21 单，就再点一次「确定」。写着别的单数，点「取消」/); A.equal(await x.clip(), '90003'); await x.shot(`1-ticked${trial ? 't' : ''}${long ? 'L' : ''}`);
    // 改主意：换成别的号，前面勾的收掉；「取消勾选」全收
    await x.go('90005', '60到62，70', '90003'); A.deepEqual(await x.picks(), [...await x.ids('33014', 60, 62), ...await x.ids('33014', 70, 70)]); A.match(await x.panel(), /60-62、70，4 单/); await x.press('取消勾选'); A.deepEqual(await x.picks(), []); A.doesNotMatch(await x.panel(), /勾好了/);
    // 人自己勾了别的：不动
    await x.st(() => { nb.s.picks = [nb.all[0].list.find(o => o.stop === 4).id]; }); await x.go('90005', '30-50', '90003'); A.match(await x.panel(), /已经勾着 1 单/); A.equal((await x.picks()).length, 1); await x.st(() => { nb.s.picks = []; });
    // 送掉几单：剩下的勾上，少哪几号写出来
    await x.st(() => { nb.deliver('33014', 31, 32); nb.deliver('33014', 40, 40); nb.s.tab = '区域'; }); await x.go('90005', '30-50', '90003'); A.equal((await x.picks()).length, 18); A.match(await x.panel(), /少 3 单：31-32、40 不在他名下/); await x.shot(`2-short${trial ? 't' : ''}${long ? 'L' : ''}`);
    A.deepEqual((await x.did()).filter(c => NEVER.test(c)), []);
    // 转单的窗口开着时又点「勾上」：说一声，前面勾好的还记着
    await x.nb.locator('#app').getByRole('button', { name: '转单' }).click(); await x.go(null, null, null); p = await x.panel(); A.match(p, /有弹窗开着/); A.match(p, /勾好了 90005/); await x.nb.locator('.el-dialog').getByRole('button', { name: '取消' }).click();
    await x.human('90003'); p = await x.panel(); A.match(p, /✓ 33014 的 30、33-39、41-50，18 单，已经在 90003 名下/); A.doesNotMatch(p, /有弹窗开着/); A.deepEqual(await x.owns('33014', 33, 39), ['90003']); A.deepEqual(await x.owns('33014', 51, 116), ['90005']); A.equal(await x.ui('.mv input').nth(1).inputValue(), ''); await x.shot(`3-done${trial ? 't' : ''}${long ? 'L' : ''}`);
    await x.ctx.close(); log(`转几单${trial ? '，试用书签' : ''}${long ? '，单子多' : ''}`);
  });

  // ---- 几条线都有、分在两个规划号里、什么都不写、他自己的第几单
  all.push(async () => {
    const x = await open([['33014', 1, 60, '90005'], ['33018', 1, 40, '90005'], ['33018', 41, 143, '90005'], ['33014', 61, 116, '90002'], ['33014', 117, 233, '90021']]); let p;
    await x.go('90005', '20-30', '90003'); p = await x.panel(); A.match(p, /90005 有几条线都有 20-30，转哪条？/); A.deepEqual(await x.picks(), []); await x.shot('4-lines'); await x.press('33018 的 20-30，11 单'); A.deepEqual(await x.picks(), await x.ids('33018', 20, 30)); A.doesNotMatch(await x.panel(), /转哪条/);
    await x.go('90005', '33014 20-30', '90003'); A.deepEqual(await x.picks(), await x.ids('33014', 20, 30)); await x.press('取消勾选');
    // 分两段：转完一段，另一段还在下面
    await x.go('90005', '33018 35-45', '90003'); A.match(await x.panel(), /分在 2 个规划号里，要分开转/); await x.press('33018 的 41-45，5 单'); A.deepEqual(await x.picks(), await x.ids('33018', 41, 45)); A.doesNotMatch(await x.panel(), /少 \d+ 单/); await x.human('90003'); p = await x.panel(); A.match(p, /✓ 33018 的 41-45/); A.match(p, /还有没转的：[\s\S]*33018 的 35-40，6 单/); await x.shot('5-split');
    await x.press('33018 的 35-40，6 单'); A.deepEqual(await x.picks(), await x.ids('33018', 35, 40)); await x.human('90003'); p = await x.panel(); A.match(p, /✓ 33018 的 35-40/); A.doesNotMatch(p, /还有没转的/); A.match(p, /前面转好的：33018 41-45 → 90003/);
    // 不写号：列出他有什么；点一个就是整段，用「全选」
    await x.go('90002', '', '90003'); A.match(await x.panel(), /90002 名下有这些[\s\S]*33014 的 61-116，56 单/); await x.st(() => { clicks.length = 0; }); await x.press('33014 的 61-116，56 单'); A.equal((await x.picks()).length, 56); A.ok((await x.did()).includes('全选')); await x.press('取消勾选'); A.deepEqual(await x.picks(), []);
    await x.go('90002', '全部', '90003'); A.equal((await x.picks()).length, 56); await x.human('90003'); A.deepEqual(await x.owns('33014', 61, 116), ['90003']); A.match(await x.panel(), /✓ 33014 的 61-116，56 单/);
    // 有好几段，全部转走：一段一段来，剩下的一直列着。改了司机号，问的那句就收掉
    await x.go('90005', '全部', '90002'); A.match(await x.panel(), /90005 名下一共有这 3 段，要一段一段转/); await x.fill('9000', null, null); A.doesNotMatch(await x.panel(), /一段一段转/); await x.go('90005', '全部', '90002'); await x.press('33014 的 1-60，60 单'); await x.human('90002'); A.match(await x.panel(), /✓ 33014 的 1-60，60 单[\s\S]*还有没转的：[\s\S]*33018 的 1-34，34 单[\s\S]*33018 的 46-143，98 单/);
    // 他有的是 117-233，说 30-50
    await x.go('90021', '30-50', '90007'); p = await x.panel(); A.match(p, /90021 有的是 33014 117-233。司机说的 30-50 要是他自己的第几单，换算过来是 146-166/); await x.shot('6-count'); await x.press('33014 的 146-166，21 单'); A.deepEqual(await x.picks(), await x.ids('33014', 146, 166)); A.equal(await x.clip(), '90007'); await x.press('取消勾选');
    A.deepEqual((await x.did()).filter(c => NEVER.test(c) && !/^(转单|确定)$/.test(c)), []); await x.ctx.close();
    log('挑哪条、哪段');
  });

  // ---- 少打字：一句话贴进来、写名字、从名单里选、面板重画时字和光标都在
  all.push(async () => {
    const x = await open([['33014', 1, 116, '90005'], ['33018', 1, 143, '90002'], ['33020', 1, 70, '90007']]);
    const paste = (i, t) => x.nb.evaluate(([i, t]) => { const d = new DataTransfer(); d.setData('text/plain', t); document.querySelector('#nb-helper').shadowRoot.querySelectorAll('.mv input')[i].dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, [i, t]), boxes = () => x.nb.evaluate(() => [...document.querySelector('#nb-helper').shadowRoot.querySelectorAll('.mv input')].map(i => i.value));
    A.equal(await x.st(() => nb.s.tab), '区域'); await paste(1, '33014 的 30-50，从 90005 给 90003'); await x.run(4000); A.deepEqual(await boxes(), ['90005', '33014 30-50', '90003']);
    // 点进格子，名单里就有人，不用切到「司机」；下面写明他有哪几号
    A.equal(await x.st(() => nb.s.tab), '区域'); A.deepEqual(await x.nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot, i = r.querySelector('.mv input'); return [i.list?.id, [...r.querySelectorAll('datalist option')].map(o => `${o.value} ${o.label}`)]; }), ['nbh-who', ['90005 Test One，33014 1-116', '90002 Demo Two，33018 1-143', '90007 Demo Seven，33020 1-70']]);
    A.match(await x.panel(), /Test One 90005：33014 1-116，共 116 单。转给 Test Xpress I[^ ]* 90003/); await x.shot('7-paste'); await x.ui('.mv input').nth(1).press('Enter'); await x.wait(); A.deepEqual(await x.picks(), await x.ids('33014', 30, 50)); await x.press('取消勾选');
    // 光标在格子里，真的按 Ctrl + V
    await x.nb.evaluate(() => navigator.clipboard.writeText('90002 7-8 90007')); await x.ui('.mv input').nth(1).click(); await x.nb.keyboard.press('Control+V'); await x.run(1500); A.deepEqual(await boxes(), ['90002', '7-8', '90007']); await x.nb.keyboard.press('Enter'); await x.wait(); A.deepEqual(await x.picks(), await x.ids('33018', 7, 8)); await x.press('取消勾选');
    // 名字只对上一个人才算；两个 Demo 就让他写清楚
    await x.go('test one', '5', 'seven'); A.deepEqual([await boxes(), await x.picks(), await x.clip()], [['90005', '5', '90007'], await x.ids('33014', 5, 5), '90007']); await x.press('取消勾选'); await x.go('demo', '5', '90003'); A.match(await x.panel(), /名字要写到只剩一个人对得上/);
    // 一句话直接打在一格里
    await x.go('90005 7-9 90007', '', ''); A.deepEqual([await boxes(), await x.picks()], [['90005', '7-9', '90007'], await x.ids('33014', 7, 9)]); await x.press('取消勾选');
    // 打到一半，面板自己重画了
    await x.ui('.mv input').nth(1).fill('12-1'); await x.nb.evaluate(() => { const i = document.querySelector('#nb-helper').shadowRoot.querySelectorAll('.mv input')[1]; i.focus(); i.setSelectionRange(2, 2); }); await x.st(() => { nb.s.tab = '区域'; nb.swap('THIRD202612231200', 'YOWSBT20261223009', '33020'); }); await x.run(6000);
    A.match(await x.panel(), /2 条线/); A.deepEqual(await x.nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot, a = r.activeElement; return [a?.value, a?.selectionStart]; }), ['12-1', 2]); A.equal(await x.st(() => nb.s.tab), '区域'); // 重画不会自己去切「司机」
    await x.ctx.close();
    log('少打字');
  });

  // ---- NB 上的数是旧的：先刷新再勾。转完 NB 不更新：点「核对」。没转成、没勾的也转走了，都看得出来
  all.push(async () => {
    const x = await open([['33014', 1, 116, '90005'], ['33014', 117, 233, '90002']]); let p;
    await x.go('90005', '30-50', '90003'); A.ok(!(await x.did()).includes('刷新')); await x.press('取消勾选');
    await x.st(() => { nb.deliver('33014', 1, 34); }); await x.nb.clock.fastForward(20 * 60000); await x.st(() => { clicks.length = 0; }); await x.fill('90005', '30-50', '90003'); await x.ui('.mv button').click(); await x.run(1000); A.match(await x.panel(), /NB 上的数是 2\d 分钟前的，先刷新/); await x.wait(); A.ok((await x.did()).includes('刷新')); A.equal((await x.picks()).length, 16); A.match(await x.panel(), /少 5 单：30-34/);
    await x.st(() => { nb.s.lazy = true; }); await x.human('90003', 5000); p = await x.panel(); A.match(p, /点过「确定」了，正在等 NB 更新/); A.doesNotMatch(p, /✓ 33014/); await x.shot('8-check'); await x.press('核对'); A.match(await x.panel(), /✓ 33014 的 35-50，16 单，已经在 90003 名下/);
    await x.st(() => { nb.s.refuse = true; }); await x.go('90005', '60-61', '90003'); await x.human('90003', 3000); await x.press('核对'); p = await x.panel(); A.match(p, /这几单还在 90005 名下，没转成/); A.doesNotMatch(p, /勾好了/); await x.st(() => { nb.s.refuse = false; nb.s.lazy = false; });
    // 转完勾还留着：下一次照样能勾
    await x.st(() => { nb.s.stay = true; }); await x.go('90005', '60-61', '90003'); await x.human('90003'); A.match(await x.panel(), /✓ 33014 的 60-61/); A.equal((await x.picks()).length, 2); await x.go('90005', '70-71', '90003'); A.deepEqual(await x.picks(), await x.ids('33014', 70, 71)); await x.st(() => { nb.s.stay = false; });
    await x.st(() => { nb.s.all = true; }); await x.human('90003'); p = await x.panel(); A.match(p, /没勾的也转过去了 \d+ 单，现在都在 90003 名下。告诉 Lin/); A.doesNotMatch(p, /✓ 33014 的 70/); await x.shot('9-over'); await x.ctx.close();
    log('刷新和核对');
  });

  // ---- 别的电脑上刚派的，这一页还没刷新：先刷新再说「没有」。在他家别人名下的，说在谁那里
  all.push(async () => {
    const x = await open([['33014', 1, 116, '90005'], ['33018', 1, 143, '90002001']]); await x.go('90005', '5', '90003'); await x.press('取消勾选');
    await x.st(() => nb.assign('33020', 1, 70, '90021', false)); await x.nb.clock.fastForward(60000); await x.st(() => { clicks.length = 0; }); await x.go('90021', '30-50', '90003'); A.ok((await x.did()).includes('刷新')); A.deepEqual(await x.picks(), await x.ids('33020', 30, 50)); await x.press('取消勾选');
    await x.go('90002', '30-50', '90003'); A.match(await x.panel(), /90002 名下没有渥太华的单。他家的 90002001 司机 90002001 名下有/); await x.ctx.close();
    log('没刷新的、在他家别人名下的');
  });

  // ---- NB 的「司机」一次只列 20 个人：排在后面的，自己点「加载更多」找出来。上面的过滤框里有字、把人藏起来了，就说清楚
  all.push(async () => {
    const x = await open(Array.from({ length: 45 }, (_, i) => ['33014', i * 5 + 1, i * 5 + 5, String(90101 + i)])), more = async () => (await x.did()).filter(c => c === '加载更多').length;
    await x.go('90143', '212-214', '90003'); A.deepEqual(await x.picks(), await x.ids('33014', 212, 214)); A.equal(await more(), 2); await x.shot('6-more'); await x.human('90003'); A.match(await x.panel(), /✓ 33014 的 212-214，3 单，已经在 90003 名下/); await x.go('90102', '6-7', '90003'); A.equal(await more(), 2); await x.press('取消勾选');
    await x.st(() => { nb.s.sift = '90101'; }); await x.go('90143', '211', '90003'); let p = await x.panel(); A.match(p, /「过滤司机号\/姓名」里有字，找不到他。清掉再点一次/); A.doesNotMatch(p, /复制出错细节/); A.deepEqual(await x.picks(), []); await x.st(() => { nb.s.sift = ''; }); await x.go('90143', '211', '90003'); A.deepEqual(await x.picks(), await x.ids('33014', 211, 211)); await x.ctx.close();
    log('人多，要「加载更多」');
  });

  // ---- 点「确定」以后 NB 再问一遍「确认转单」：单数对，圈挪过去；不对，两个窗口都指「取消」
  all.push(async () => {
    const x = await open([['33014', 1, 116, '90005']]), up = async () => { await x.nb.locator('#app').getByRole('button', { name: '转单' }).click(); await x.run(3500); A.equal(await x.ring(), '快速转单 确定'); A.match(await x.panel(), /✓ 填好了：90003 Test Xpress Inc。\s*人对就点「确定」，NB 会再问一遍/); await x.tap('快速转单', '确定'); await x.run(1200); };
    await x.go('90005', '30-50', '90003'); await x.st(() => { nb.s.odd = 2; }); await up(); A.match(await x.panel(), /窗口里写的是 23 单，应该是 21 单。点「取消」，再勾一次/); A.equal(await x.ring(), '确认转单 取消'); await x.shot('13-odd'); await x.tap('确认转单', '取消'); await x.run(1200); A.equal(await x.ring(), '快速转单 取消'); await x.tap('快速转单', '取消');
    await x.st(() => { nb.s.odd = 0; }); await x.press('取消勾选'); await x.go('90005', '30-50', '90003'); await up(); let p = await x.panel(); A.match(p, /NB 再问一遍，写着 21 单，对的。点「确定」/); A.doesNotMatch(p, /正在等 NB 更新/); A.equal(await x.ring(), '确认转单 确定'); await x.shot('14-again');
    await x.tap('确认转单', '取消'); await x.run(1200); A.match(await x.panel(), /人对就点「确定」/); A.equal(await x.ring(), '快速转单 确定'); await x.tap('快速转单', '确定'); await x.run(1200); await x.tap('确认转单', '确定'); await x.run(200); A.match(await x.panel(), /点过「确定」了，正在等 NB 更新/); await x.run(5000); p = await x.panel(); A.match(p, /✓ 33014 的 30-50，21 单，已经在 90003 名下/); A.equal(await x.ring(), ''); A.deepEqual(await x.owns('33014', 30, 50), ['90003']);
    // NB 切成英文：头一个窗口的标题和按钮变成英文，再问一遍的那个还是中文
    await x.st(() => { nb.s.en = true; }); await x.go('90005', '60-62', '90003'); await x.nb.locator('#app').getByRole('button', { name: '转单' }).first().click(); await x.run(3500); A.equal(await x.ring(), 'Quic Confirm'); p = await x.panel(); A.match(p, /✓ 填好了：90003 Test Xpress Inc。\s*人对就点「Confirm」，NB 会再问一遍/); A.match(p, /人对才点「Confirm」。NB 再问一遍，写着 3 单，就再点一次「确定」/); await x.shot('15-nb-english');
    await x.tap('Quick Transfer', 'Confirm'); await x.run(1200); A.match(await x.panel(), /NB 再问一遍，写着 3 单，对的。点「确定」/); A.equal(await x.ring(), '确认转单 确定'); await x.tap('确认转单', '确定'); await x.run(5200); A.match(await x.panel(), /✓ 33014 的 60-62，3 单，已经在 90003 名下/); A.deepEqual(await x.owns('33014', 60, 62), ['90003']); await x.ctx.close();
    log('NB 再问一遍，NB 是英文的也认得');
  });

  // ---- 勾选框点哪里才算，几种都试得出来；都不行就停下，给一份没有单号、人名的细节
  for (const tap of ['input', 'card', 'none']) all.push(async () => {
    const x = await open([['33014', 1, 116, '90005']], { long: tap === 'card' }); await x.nb.evaluate(t => { nb.s.tap = t; }, tap); await x.go('90005', '30-50', '90003');
    if (tap !== 'none') { A.deepEqual(await x.picks(), await x.ids('33014', 30, 50), tap); await x.ctx.close(); return log(`勾选框：${tap}`); }
    const p = await x.panel(); A.match(p, /点了 \d+ 号前面的勾选框，NB 没反应/); A.doesNotMatch(p, /勾好了/); await x.shot('10-details'); await x.ui('button:text-is("复制出错细节")').click(); await x.run(500); const d = await x.clip();
    A.match(d, /出错细节/); A.match(d, /checkedOrderIds/); A.match(d, /label\.el-checkbox/); A.doesNotMatch(d, /N26|JY26|Test|Main St/); console.log(d.split('\n').map(l => `   | ${l.slice(0, 200)}`).join('\n')); await x.ctx.close();
    log(`勾选框：${tap}`);
  });
  all.push(async () => { // 多带了一单：不算勾好，全收掉
    const x = await open([['33014', 1, 116, '90005']]); await x.st(() => { nb.s.tap = 'pair'; }); await x.go('90005', '30-50', '90003'); const p = await x.panel(); A.match(p, /要勾 21 单，NB 里成了 \d+ 单，取消了/); A.doesNotMatch(p, /勾好了/); A.deepEqual(await x.picks(), []); await x.ctx.close();
    log('多带了一单');
  });

  // ---- 派单表：合在一起派的只勾这一段；派好自动勾下一段；浏览器不让复制时，等人点 NB 再补上
  all.push(async () => {
    const x = await open([['33018', 1, 302, '90002']], { tab: '区域' }), paste = t => x.nb.evaluate(v => { const d = new DataTransfer(); d.setData('text/plain', v); document.querySelector('#nb-helper').shadowRoot.querySelector('[aria-label="粘贴派单表"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, t), jobs = () => x.nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from} ${j.state}`));
    const confirm = async id => { await x.nb.locator('.bottom-bar__assign-btn').click(); await x.nb.getByPlaceholder('搜索司机姓名或完整司机号').fill(id); await x.nb.getByRole('button', { name: '确认派单' }).click(); };
    await paste('NB派单\tTHIRD202612231200\n33014\t1-116\t90008\tBen\n33014\t117-233\t90010\tCo\n33018\t1-143\t90002001\t\t90002\n33018\t144-302\t90002002\t\t90002');
    { const p0 = await x.panel(); A.ok(p0.indexOf('转给子账号') < p0.indexOf('派司机')); A.match(p0, /转给子账号\s*还有 2 段/); } await x.ui('[title="33014 1-116"] button').click(); await x.wait(); await confirm('90008'); await x.run(6000); A.deepEqual(await jobs(), ['33014 1 ok', '33014 117 ', '33018 1 ', '33018 144 ']); await x.ui('summary.good').click(); await x.run(3000); let p = await x.panel(); A.match(p, /✓ 派好了 1 段[\s\S]*33014 1-116 → 90008/); A.doesNotMatch(p, /勾好了/); // 没勾上开关，就不自己往下走
    await x.ui('.body input[type=checkbox]').first().check(); await x.ui('[title="33014 117-233"] button').click(); await x.wait(); A.match(await x.panel(), /勾好了 117 单/); await x.shot('11-flow'); await x.st(() => { navigator.clipboard.writeText = t => (window.gesture ? (window.copied = t, Promise.resolve()) : Promise.reject(new Error('no'))); document.execCommand = () => false; }); await confirm('90010'); await x.run(9000); await x.wait();
    A.deepEqual(await jobs(), ['33014 1 ok', '33014 117 ok', '33018 1 picked', '33018 144 ']); A.deepEqual(await x.picks(), await x.ids('33018', 1, 143)); p = await x.panel(); A.match(p, /选好了 143 单，号没复制上，自己打 90002001/);
    await x.st(() => { window.gesture = true; }); await x.nb.locator('#app').getByRole('button', { name: '转单' }).click(); await x.run(500); A.equal(await x.st(() => window.copied), '90002001'); A.match(await x.panel(), /选好了 143 单，号已复制/); await x.nb.locator('.el-dialog').getByRole('button', { name: '取消' }).click();
    await x.human('90002001', 9000); await x.wait(); A.deepEqual(await jobs(), ['33014 1 ok', '33014 117 ok', '33018 1 ok', '33018 144 picked']); A.deepEqual(await x.picks(), await x.ids('33018', 144, 302)); await x.human('90002002', 9000); p = await x.panel(); A.match(p, /都派完了/); A.match(p, /✓ 派好了 4 段/); await x.shot('12-all'); A.equal(await x.nb.evaluate(() => JSON.parse(localStorage.getItem('nbh_v1')).flow), true);
    A.deepEqual((await x.did()).filter(c => /撤销|重置|清除/.test(c)), []); await x.ctx.close();
    log('派单表、自动勾下一段');
  });

  // ---- 有新版时说一句；英文界面没有漏翻的
  all.push(async () => {
    const x = await open([['33014', 1, 60, '90005'], ['33018', 1, 143, '90005'], ['33014', 61, 116, '90002'], ['33014', 117, 233, '90021']], { news: { n: 999, v: '01-05', zh: '试一句', en: 'a test line' } }), left = async () => (await x.panel()).replace(/「[^」]*」/g, '').replace(/^中文$/m, '').match(/[\u4e00-\u9fff，。：；！？、（）]+/g) ?? [];
    A.match(await x.panel(), /有新书签 01-05：试一句。这个还能用，有空去排线网站「书签和链接」换/); await x.ui('button:text-is("EN")').click(); A.match(await x.panel(), /New bookmark 01-05: a test line\. This one still works/); await x.shot('13-news');
    for (const a of [['90005', '20-30', '90003'], ['90005', '', '90003'], ['90021', '30-50', '90003'], ['90021', '300-310', '90003'], ['', '', ''], ['90005', 'x', '90003'], ['90005', '33014 20-30', '90003']]) { await x.go(...a); A.deepEqual(await left(), [], a.join(' ')); } await x.shot('14-english');
    await x.st(() => { nb.s.lazy = true; }); await x.human('90003', 3000); A.deepEqual(await left(), []); await x.press('Check'); A.match(await x.panel(), /✓ 33014 20-30, 11 orders, now under 90003/); A.deepEqual(await left(), []);
    const dead = await open([], { news: { n: 999, min: 998, v: '01-05', zh: 'x', en: 'x' } }); A.match(await dead.panel(), /这个书签太旧了，读出来的可能不对，先别用。去排线网站「书签和链接」换/); await dead.ctx.close();
    const old = await open([], { news: JSON.parse(read('src/data/bookmark.json')) }); A.doesNotMatch(await old.panel(), /有新书签/); await old.ctx.close(); await x.ctx.close();
    log('新版提示、英文');
  });

  const work = async () => { while (all.length) await all.shift()(); }; await Promise.all([work(), work(), work(), work()]);
  A.deepEqual(errs, []); console.log('转单跑通');
})().catch(e => { console.error(e); process.exit(1); });
