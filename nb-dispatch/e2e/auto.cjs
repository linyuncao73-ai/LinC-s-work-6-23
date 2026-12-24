/* 试用书签「自动排线」：npm run build && node e2e/auto.cjs [截图目录]。真 NB 测不到，仿造页面照 /yow-nb-dispatch 的脚本写 */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`);
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87], unscheduled: 999, test: true }, { no: '33025', counts: [80, 41], unscheduled: 999, virtual: 2 }, { no: '33030', counts: [35, 33, 30], unscheduled: 999 }];
(async () => {
  await new Promise(r => server.listen(4182, r));
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
  await ctx.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } })); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(), errs = []; site.on('pageerror', e => errs.push(e.message)); const shot = (g, n) => (shots ? g.screenshot({ path: path.join(shots, `${n}.png`) }) : null);
  // 平时看不到试用书签，网址带 ?auto 才有
  await site.goto('http://localhost:4182/'); A.equal(await site.locator('a', { hasText: '自动排线' }).count(), 0); await site.goto('http://localhost:4182/?auto');
  const link = site.locator('a', { hasText: 'NB 自动排线（试用）' }); await link.scrollIntoViewIfNeeded(); await shot(site, 'a0-site'); const href = await link.getAttribute('href'), normal = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href');

  const nb = await ctx.newPage(); nb.on('pageerror', e => errs.push(e.message)); let yes = true; const asked = []; nb.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
  await nb.route('http://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' }));
  const run = h => nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, h.slice(11));
  const open = async () => { await nb.goto('http://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { localStorage.clear(); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); }, [LINES, zones.templates]); await nb.evaluate(() => { nb.s.tab = '区域'; }); await ctx.clock.runFor(300); await run(href); await ctx.clock.runFor(300); };
  const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
  const until = async (f, m, n = 400) => { for (let i = 0; i < n; i++) { await ctx.clock.runFor(500); if (await f()) return; } console.log(await panel()); throw new Error(m); }, idle = () => nb.evaluate(() => !__nbHelper.state.busy);
  const row = no => ui('.auto', { hasText: no }), go = async no => { await row(no).getByRole('button').click(); await until(idle, `${no} 太久`); }, state = () => nb.evaluate(() => ({ n: nb.s.checked.length, session: nb.s.session, draw: !!nb.s.draw }));
  const applied = () => nb.evaluate(() => window.applied || []);

  // ---- 先排一条：测试单不排，圈出来的区照分区图
  await open(); A.doesNotMatch(await panel(), /排剩下的 \d/); await shot(nb, 'a1-panel');
  await row('33019').getByRole('button').click(); await until(() => nb.evaluate(() => nb.s.draw?.zones.length === 2), '没圈区'); A.match(await panel(), /正在排 33019（1\/1）：圈 2 区。别动 NB/); await shot(nb, 'a2-drawing'); await until(idle, '太久');
  let p = await panel(); A.match(p, /33019[\s\S]*✓ 排好了[\s\S]*1-\d+ \| \d+-172　71 km　1 单测试单或没坐标的没排/); A.match(p, /地图没问题，排剩下的 4 条/); A.equal((await applied())[0].slice(1).reduce((a, b) => a + b), 172); await shot(nb, 'a3-first-line');
  A.equal((await nb.evaluate(() => used)), '71.0'); // 选了里程最短的那个
  A.deepEqual(await nb.evaluate(() => { const l = nb.all.find(a => a.no === '33019').list, v = l.filter(o => !/TEST/.test(o.address)); const m = v.filter(o => o.drawn !== o.zone).length; return m < v.length * 0.12 || m; }), true);
  log('先排一条');

  // ---- 排剩下的：排过的 33018 不动，虚拟路线先问；别人在别的电脑上刚派了 33030 的司机，也不动
  await nb.evaluate(() => { nb.all.find(a => a.no === '33030').list.slice(0, 20).forEach(o => nb.real.set(o.id, '90008')); clicks.length = 0; });
  await ui('button:has-text("地图没问题")').click(); await until(idle, '太久', 900); p = await panel(); await shot(nb, 'a4-rest');
  A.match(p, /33014[\s\S]*✓ 排好了/); A.match(p, /已经排过 302 单，没动/); A.match(p, /有 2 条虚拟路线，没动/); A.match(p, /33030[\s\S]*已经有司机了，没动/); A.deepEqual((await applied()).map(a => a[0]), ['33019', '33014']);
  const did = await nb.evaluate(() => [...new Set(clicks)]); for (const c of ['清除排单', '确定撤销', '分配司机', '确认派单', '重置']) A.ok(!did.includes(c), c);
  A.deepEqual((await applied())[1].slice(1).map((n, i) => Math.abs(n - [116, 117, 116][i]) < 8), [true, true, true]); // 圈出来的就是分区图的三块
  log('排剩下的');

  // ---- 复制号段表不用再读；网站收，不说书签旧
  await nb.evaluate(() => { window.got = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.got = t; } } }); }); await ui('button:text-is("复制号段表")').click(); const table = await nb.evaluate(() => got); A.match(table, /33014\t33014-1NB\t1-1\d\d\t/); A.match(table, /33019-2NB\t/);
  // ---- 要清掉重排：先问，说不就不动
  yes = false; await row('33018').getByRole('button').click(); await ctx.clock.runFor(1000); A.match(asked.pop(), /33018 已经排过 302 单。清掉重排/); A.equal((await applied()).length, 2); yes = true;
  await go('33018'); p = await panel(); A.match(p, /33018[\s\S]*✓ 排好了/); await go('33025'); A.deepEqual((await applied()).map(a => a[0]).slice(2), ['33018', '33025']); A.equal(await nb.evaluate(() => nb.all.find(a => a.no === '33025').virtual), 0);
  // 留在地图上的那条，点「读号段」时书签自己收
  A.equal((await state()).session, true); await ui('button:text-is("读号段")').click(); await until(idle, '读太久', 900); p = await panel(); A.doesNotMatch(p, /NB 还在排单状态/); A.match(p, /读好 \d 条/); A.deepEqual(await state(), { n: 0, session: false, draw: false });
  log('清掉重排');

  // ---- 出错：不存，收干净，说得出停在哪一步
  await open(); await nb.evaluate(() => { nb.s.skew = 60; }); await go('33014'); A.match(await panel(), /核对时停下：圈.*没存/); A.deepEqual(await applied(), []); A.deepEqual(await state(), { n: 0, session: false, draw: false });
  await nb.evaluate(() => { nb.s.skew = 0; nb.s.mute = true; }); await go('33014'); A.match(await panel(), /没看到「已入库」。去 NB 看这条线存上了没有/); A.deepEqual(await state(), { n: 0, session: false, draw: false });
  await nb.evaluate(() => { nb.s.mute = false; nb.s.slow = 2; }); await go('33014'); A.equal((await applied()).length, 1); // 路网忙，等一下再试就好
  await row('33019').getByRole('button').click(); await until(() => nb.evaluate(() => nb.s.draw?.zones.length === 1), '没圈区'); await ui('button:text-is("停")').click(); await until(idle, '停不下来'); A.match(await panel(), /停了/); A.equal((await applied()).length, 1); A.deepEqual(await state(), { n: 0, session: false, draw: false });
  // 清掉旧的以后才出错：说清楚旧的没了
  await go('33018'); await nb.evaluate(() => { nb.s.skew = 60; }); await go('33018'); A.match(await panel(), /没存。旧的排单已经清掉了，这条要重新排/); await nb.evaluate(() => { nb.s.skew = 0; });
  // 整条给一个人；不排的不在「剩下的」里
  await row('33025').locator('select').selectOption('1'); await row('33030').locator('select').selectOption('0'); await row('33025').getByRole('button').click(); await until(idle, '太久'); await row('33025').getByRole('button').click(); await until(idle, '太久'); A.deepEqual((await applied()).at(-1), ['33025', 121]); A.doesNotMatch(await panel(), /排剩下的 [3-9]/);
  // 人正排到一半：不碰
  await nb.evaluate(() => { __nbHelper.state.job = null; nb.s.session = true; nb.s.checked = ['a', 'b']; clicks.length = 0; }); await go('33019'); A.match(await panel(), /NB 还在排单状态/); A.deepEqual(await nb.evaluate(() => clicks), []);
  log('出错和停');

  // ---- 先点了普通书签再点试用的：要先刷新 NB
  await open(); await run(normal); await run(href); await ctx.clock.runFor(300); await go('33014'); A.match(await panel(), /先刷新 NB 页面/); A.deepEqual(await applied(), []);
  A.doesNotMatch(decodeURIComponent(normal), /自动排线|应用此结果/);
  // 英文面板没有漏翻的（「」里是 NB 自己的按钮）
  await open(); await ui('button:text-is("EN")').click(); await go('33018'); A.deepEqual((await panel()).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? [], []); await shot(nb, 'a5-en');
  // 试用书签复制的单量表，网站照收，不说书签旧
  await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').fill(table.split('\n')[0].replace('NB号段', 'NB单量') + '\n33014\t349'); A.match(await site.innerText('body'), /1 条线，共 349 单/); A.doesNotMatch(await site.innerText('body'), /书签是旧的/);
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('自动排线跑通');
})().catch(e => { console.error(e); process.exit(1); });
