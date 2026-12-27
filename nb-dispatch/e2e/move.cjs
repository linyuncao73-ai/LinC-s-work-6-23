/* 转几单给别人：在一个司机名下把 30-50 勾好，「转单」「确定」由人点。npm run build && node e2e/move.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2]; if (shots) fs.mkdirSync(shots, { recursive: true });
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), zones = JSON.parse(read('src/data/zones.json'));
(async () => {
  const { createServer } = await import('vite'), v = await createServer({ root, server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' }), { bookmarkCode } = await v.ssrLoadModule('/src/bookmarklet.ts');
  const br = await chromium.launch(), errs = [];
  for (const [trial, long] of [[false, false], [false, true], [true, true]]) {
    const ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }), nb = await ctx.newPage(), code = bookmarkCode(trial); nb.on('pageerror', e => errs.push(e.message));
    await ctx.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' })); await nb.goto('https://nb.test/');
    await nb.clock.install({ time: new Date('2026-12-27T15:00:00Z') });
    await nb.addScriptTag({ content: read('node_modules/vue/dist/vue.global.prod.js') }); await nb.addScriptTag({ content: read('e2e/mock-nb.js') });
    await nb.evaluate(([z, l]) => { startMock({ lines: [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }], zones: z, driverFormat: 'number' }); nb.s.whole = true; nb.s.long = l; nb.s.tab = '区域';
      nb.assign('33014', 1, 116, '90005'); nb.assign('33014', 117, 233, '90003'); nb.assign('33018', 1, 40, '90002'); nb.assign('33018', 41, 143, '90002'); nb.assign('33014', 234, 349, '90007'); nb.assign('33018', 200, 302, '90007'); nb.reopen(); }, [zones.templates, long]);
    await nb.evaluate(c => { (0, eval)(c); }, code); await nb.clock.runFor(3000);
    const ui = f => nb.locator('#nb-helper').locator(f), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
    const wait = async () => { for (let i = 0; i < 800; i++) { await nb.clock.runFor(250); await new Promise(r => setTimeout(r, 25)); // 滚动要真的画一下
      if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('太久'); };
    const go = async (id, span, to) => { await ui('.mv input').nth(0).fill(id); await ui('.mv input').nth(1).fill(span); await ui('.mv input').nth(2).fill(to); await ui('.mv button').click(); await wait(); };
    const picks = () => nb.evaluate(() => [...nb.s.picks].sort()), ids = (no, a, b) => nb.evaluate(([n, p, q]) => nb.all.find(l => l.no === n).list.filter(o => o.stop + 1 >= p && o.stop + 1 <= q).map(o => o.id).sort(), [no, a, b]);
    const shot = n => (shots ? nb.screenshot({ path: path.join(shots, `${trial ? 't' : 'm'}${long ? 'L' : ''}-${n}.png`) }) : null);
    // 写错的先挡住，一单不勾
    for (const [a, re] of [[['9000', '30-50', '90003'], /5 位或 8 位/], [['90005', '50-30', '90003'], /写成 30-50 这样/], [['90005', '30-50', ''], /转给谁/], [['90005', '30-50', '90005'], /两个号一样/], [['90005', '130-150', '90003'], /没有 130-150。他有的是 33014 的 1-116/], [['90009', '30-50', '90003'], /90009 名下没有渥太华的单/], [['90002', '30-50', '90003'], /不在同一个规划号里，要分开转：30-40 和 41-50/], [['90007', '230-250', '90003'], /几条线都有 230-250/]]) { await go(...a); A.match(await panel(), re); A.deepEqual(await picks(), []); }
    // 90005 的 30-50 → 90003
    await go('90005', '30-50', '90003'); A.deepEqual(await picks(), await ids('33014', 30, 50)); A.match(await panel(), /勾好了 90005 名下 33014 的 30-50，21 单，号已复制/); A.equal(await nb.evaluate(() => navigator.clipboard.readText()), '90003'); await shot('1-ticked');
    // 改主意，换成 60-62，前面勾的要收掉
    await go('90005', '60到62', '90003'); A.deepEqual(await picks(), await ids('33014', 60, 62));
    await ui('button:text-is("取消勾选")').click(); await wait(); A.deepEqual(await picks(), []); A.doesNotMatch(await panel(), /勾好了/);
    // 人自己勾了别的：不动，说清楚
    await nb.evaluate(() => { nb.s.picks = [nb.all[0].list.find(o => o.stop === 4).id]; }); await go('90005', '30-50', '90003'); A.match(await panel(), /已经勾着 1 单/); A.equal((await picks()).length, 1); await nb.evaluate(() => { nb.s.picks = []; });
    // NB 点了没反应：不说勾好了
    await nb.evaluate(() => { nb.s.deaf = true; }); await go('90005', '30-50', '90003'); A.match(await panel(), /要勾 21 单，NB 里成了 0 单/); A.doesNotMatch(await panel(), /勾好了/); await nb.evaluate(() => { nb.s.deaf = false; });
    // 有几单送掉了：剩下的勾上，少哪几单写出来
    await nb.evaluate(() => { nb.deliver('33014', 31, 32); nb.deliver('33014', 40, 40); nb.s.tab = '区域'; }); await go('90005', '30-50', '90003'); A.equal((await picks()).length, 18); A.match(await panel(), /少 3 单：31-32、40 不在他名下/); await shot('2-short');
    A.deepEqual((await nb.evaluate(() => clicks)).filter(c => /转单|确定|撤销|重置|派单/.test(c)), []);
    // 人点「转单」「确定」，书签自己看到结果
    const want = await picks(); await nb.locator('#app').getByRole('button', { name: '转单' }).click(); await nb.getByPlaceholder('请选择司机号').fill('90003'); await nb.locator('.el-dialog').getByRole('button', { name: '确定' }).click(); await nb.clock.runFor(8000);
    A.match(await panel(), /✓ 33014 的 30-50，18 单，已经在 90003 名下/); A.ok(await nb.evaluate(w => w.every(i => nb.real.get(i) === '90003'), want)); A.equal(await nb.evaluate(() => [...nb.real.values()].filter(x => x === '90005').length), 116 - 18); await shot('3-done');
    // NB 要是把没勾的也转走了，不能写「✓」
    await go('90003', '200-205', '90007'); A.equal((await picks()).length, 6); await nb.evaluate(() => { nb.assign('33014', 117, 233, '90007'); nb.reopen(); nb.s.picks = []; }); await nb.evaluate(() => { nb.s.tab = '区域'; }); await nb.locator('#app').getByText('司机', { exact: true }).click(); await nb.clock.runFor(8000);
    A.match(await panel(), /没勾的也转过去了 111 单/); A.doesNotMatch(await panel(), /✓ 33014 的 200/); await shot('4-over');
    await ctx.close();
  }
  A.deepEqual(errs, []); await br.close(); await v.close(); console.log('转几单跑通');
})().catch(e => { console.error(e); process.exit(1); });
