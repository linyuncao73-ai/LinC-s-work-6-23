/* 试用书签「自动排线」：npm run build && node e2e/auto.cjs [截图目录]。真 NB 测不到，仿造页面照 /yow-nb-dispatch 的脚本写 */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`);
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87], unscheduled: 999, test: true, far: true }, { no: '33025', counts: [80, 41], unscheduled: 999, virtual: 2 }, { no: '33030', counts: [35, 33, 30], unscheduled: 999 }];
(async () => {
  await new Promise(r => server.listen(4182, r));
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
  await ctx.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } })); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(), errs = []; site.on('pageerror', e => errs.push(e.message)); const shot = (g, n) => (shots ? g.screenshot({ path: path.join(shots, `${n}.png`) }) : null);
  // 试用书签和普通书签各一个按钮
  await site.goto('http://localhost:4182/?auto');
  const link = site.locator('a', { hasText: 'NB 自动排线（试用）' }); await link.scrollIntoViewIfNeeded(); await shot(site, 'a0-site'); const href = await link.getAttribute('href'), normal = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href');

  const nb = await ctx.newPage(); nb.on('pageerror', e => errs.push(e.message)); let yes = true; const asked = []; nb.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
  await nb.route('http://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' }));
  const run = h => nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, h.slice(11));
  const open = async () => { await nb.goto('http://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { localStorage.clear(); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); }, [LINES, zones.templates]); await nb.evaluate(() => { nb.s.tab = '区域'; window.got = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.got = t; } } }); }); await ctx.clock.runFor(300); await run(href); await ctx.clock.runFor(300); };
  const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
  const until = async (f, m, n = 400) => { for (let i = 0; i < n; i++) { await ctx.clock.runFor(500); if (await f()) return; } console.log(await panel()); throw new Error(m); }, busy = () => nb.evaluate(() => __nbHelper.state.busy), idle = async () => !(await busy());
  const row = no => ui('.auto', { has: nb.locator(`:text-is("${no}")`) }), hit = no => row(no).locator('> button:not(.link)').click(), asking = async () => /等你看/.test(await busy()), save = () => ui('button:text-is("圈对了，存进 NB")').click();
  /** 排一条到底：第一条会停下来等人看 */
  const go = async no => { await hit(no); await until(async () => (await asking()) || idle(), `${no} 太久`); if (await asking()) { await save(); await until(idle, `${no} 存太久`); } };
  const look = async () => { await ui('button:text-is("先看会怎么圈（不动 NB）")').click(); await until(idle, '看太久'); };
  const state = () => nb.evaluate(() => ({ n: nb.s.checked.length, session: nb.s.session, draw: !!nb.s.draw })), CLEAN = { n: 0, session: false, draw: false }, applied = () => nb.evaluate(() => window.applied || []), did = () => nb.evaluate(() => [...new Set(clicks)]);
  const ink = () => nb.evaluate(() => { const c = document.querySelector('#nb-helper').shadowRoot.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, n = {}; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { const k = `${d[i]},${d[i + 1]},${d[i + 2]}`; n[k] = (n[k] || 0) + 1; } return { w: c.clientWidth, blue: n['37,99,235'] || 0, red: n['220,38,38'] || 0, green: n['22,163,74'] || 0 }; });

  // ---- 先看：不点 NB 里会改东西的按钮，单数、可疑的单、排过没有都写出来
  await open(); let p = await panel(); A.match(p, /先看会怎么圈（不动 NB）/); A.doesNotMatch(p, /排这条/); await shot(nb, 'a1-panel');
  await look(); p = await panel(); A.deepEqual(await did(), []); A.deepEqual(await state(), CLEAN); A.equal(await nb.title(), 'NB');
  A.match(p, /33014\s+349 单\s*116\s*117\s*116/); A.match(p, /已经排过 302 单，「排剩下的」不会动它/); A.match(p, /有 2 条虚拟路线，「排剩下的」不会动它/); A.match(p, /先不排 2 单/); A.match(p, /位置像是错的 \| N2633019\d+ \| 9 Wrong Pin Rd/); A.match(p, /每段才 25 单，可以少分一段/); A.match(p, /先排 33030/); /* 最少的那条 */ A.doesNotMatch(p, /排剩下的 \d/);
  let i = await ink(); A.ok(i.blue > 200 && i.red > 200 && i.green > 50, JSON.stringify(i)); await shot(nb, 'a2-preview');
  // 改分几段马上重算，不用再动 NB；点线号看单独一条，能放大
  await row('33014').locator('select').selectOption('2'); A.match(await row('33014').innerText(), /349 单\s*1\d\d\s*1\d\d\s*分/); await row('33014').locator('select').selectOption('3'); await row('33014').getByRole('button', { name: '33014' }).click(); A.match(await panel(), /33014。灰圈是先不排的/); await ui('button:text-is("放大")').click(); i = await ink(); A.ok(i.w > 800 && i.blue > 500, JSON.stringify(i)); await shot(nb, 'a3-preview-line'); A.equal(await nb.evaluate(() => { const c = document.querySelector('#nb-helper').shadowRoot.querySelector('canvas').getBoundingClientRect(); return c.top >= 0 && c.bottom <= innerHeight; }), true); await ui('button:text-is("缩小")').click(); await ui('button:text-is("全城")').click();
  log('先看');

  // ---- 先排一条：圈好停下来等人看，没点「存」就没存
  await row('33019').getByRole('button', { name: '没错，照排' }).click(); A.match(await row('33019').innerText(), /先不排 1 单/); // 有一单人看过说没错
  await hit('33019'); await until(() => nb.evaluate(() => nb.s.draw?.zones.length === 2), '没圈区'); A.match(await busy(), /正在排 33019（1\/1）：圈第 2 区（共 2 区）。别动 NB/); A.equal(await nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden), false); await shot(nb, 'a4-drawing');
  await until(asking, '没停下来'); p = await panel(); A.match(p, /33019 圈好了，还没存/); A.doesNotMatch(p, /读号段/); A.deepEqual(await applied(), []); A.equal(await nb.title(), '等你看 33019'); A.equal(await nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden), true); await shot(nb, 'a5-ask');
  // 人在 NB 里改了圈：区名不对不给存，改好了，单数和算的不一样也照存
  await nb.evaluate(() => { const z = nb.s.draw.zones; z[0].name = '区域 1'; const ids = [...z[0].ids]; ids.slice(0, 30).forEach(x => { z[0].ids.delete(x); z[1].ids.add(x); }); }); await save(); await until(asking, '没再问'); A.match(await panel(), /还不能存：区名不对：区域 1、33019-2NB/);
  await nb.evaluate(() => { nb.s.draw.zones[0].name = '33019-1NB'; }); await save(); await until(idle, '存太久'); p = await panel(); const first = (await applied())[0];
  A.equal(first[0], '33019'); A.equal(first[1] + first[2], 172); A.match(p, new RegExp(`33019[\\s\\S]*✓ 排好了[\\s\\S]*1-${first[1]} \\| ${first[1] + 1}-172　[\\d.]+ km　1 单没排，在下面`)); A.match(p, /排剩下的 2 条，约 2 分钟/); A.match(await nb.evaluate(() => used), /^深度优先 [\d.]+$/); /* 固定深度优先，不是里程最短的那个 */ await shot(nb, 'a6-first-line');
  log('先排一条');

  // ---- 排剩下的：不再停；排过的、有虚拟路线的不动；别人刚在别的电脑上派了 33030 的司机，也不动
  await nb.evaluate(() => { nb.all.find(a => a.no === '33030').list.slice(0, 20).forEach(o => nb.real.set(o.id, '90008')); clicks.length = 0; });
  await ui('button:has-text("排剩下的 2 条")').click(); await until(idle, '太久', 900); p = await panel(); await shot(nb, 'a7-rest');
  A.match(p, /33014[\s\S]*✓ 排好了/); A.match(p, /33030[\s\S]*已经有司机了，没动/); A.match(p, /排好 1 条，349 单，没排成：33030。点上面的「复制号段表」/); A.deepEqual((await applied()).map(a => a[0]), ['33019', '33014']); A.doesNotMatch(p, /复制问题/);
  for (const c of ['清除排单', '确定撤销', '分配司机', '确认派单', '重置']) A.ok(!(await did()).some(t => t.startsWith(c)), c);
  A.deepEqual((await applied())[1].slice(1).map((n, j) => Math.abs(n - [116, 117, 116][j]) < 8), [true, true, true]); // 圈出来的就是分区图的三块
  await ui('button:text-is("复制号段表")').click(); const table = await nb.evaluate(() => got); A.match(table, /33014\t33014-1NB\t1-1\d\d\t/); A.match(table, /33019-2NB\t/); // 不用再读一遍
  log('排剩下的');

  // ---- 要清掉重排：先问，说不就不动
  yes = false; await hit('33018'); await ctx.clock.runFor(1000); A.match(asked.pop(), /33018 已经排过 302 单。清掉重排/); A.equal((await applied()).length, 2); yes = true;
  await go('33018'); A.match(await panel(), /33018[\s\S]*✓ 排好了/); await go('33025'); A.deepEqual((await applied()).map(a => a[0]).slice(2), ['33018', '33025']); A.equal(await nb.evaluate(() => nb.all.find(a => a.no === '33025').virtual), 0);
  // 留在地图上的那条，点「读号段」时书签自己收
  A.equal((await state()).n, 121); await ui('button:text-is("读号段")').click(); await until(idle, '读太久', 900); p = await panel(); A.doesNotMatch(p, /NB 里勾着/); A.match(p, /读好 \d 条/); A.deepEqual(await state(), CLEAN);
  log('清掉重排');

  // ---- 停下来的时候，人直接点了 NB 自己的「确认并入库」：也算存了，不再存第二遍。人把框选关掉了：说清楚存不了
  await open(); await look(); await hit('33030'); await until(asking, '没停下来'); await nb.getByRole('button', { name: '确认并入库' }).click(); await nb.evaluate(() => [...document.querySelectorAll('.el-message-box button')].find(b => b.innerText === '确认并入库').click()); await until(idle, '没接着走'); p = await panel(); A.match(p, /33030[\s\S]*✓ 排好了/); A.equal((await applied()).length, 1); A.match(p, new RegExp(`1-${(await applied())[0][1]} \\|[^\n]*-98　[\\d.]+ km`)); A.doesNotMatch(p, /复制问题/);
  await open(); await look(); await hit('33030'); await until(asking, '没停下来'); await nb.getByRole('button', { name: '退出框选' }).click(); await save(); await until(asking, '没再问'); A.match(await panel(), /还不能存：NB 的框选面板关掉了/); await ui('button:text-is("不对，不存")').click(); await until(idle, '收太久'); A.deepEqual(await applied(), []); A.deepEqual(await state(), CLEAN);
  log('人自己点了应用');

  // ---- 人说不对：不存，收干净。圈歪：自己再试一次，还歪就不存，问题能复制，里面没有地址和单号
  await open(); await look(); await hit('33014'); await until(asking, '没停下来'); await ui('button:text-is("不对，不存")').click(); await until(idle, '收太久'); A.match(await panel(), /你看了说不对，没存/); A.deepEqual(await applied(), []); A.deepEqual(await state(), CLEAN);
  await nb.evaluate(() => { nb.s.skew = 60; }); await hit('33014'); await until(idle, '太久'); p = await panel(); A.match(p, /圈第 1 区（共 3 区）时停下：圈歪了：1 区应该圈到 1\d\d 单，NB 里是 \d+ 单。没存/); A.deepEqual(await applied(), []); A.deepEqual(await state(), CLEAN); A.equal((await nb.evaluate(() => clicks)).filter(c => c === '排单').length, 3);
  await ui('button:text-is("复制问题，发给 Claude")').click(); const bug = await nb.evaluate(() => got); A.match(await panel(), /已复制，贴到和 Claude 的对话里/); for (const re of [/33014 分 3 段：圈歪了/, /步骤：.*先刷新 NB.*里程 .*1 区 \d+ 框，要 1\d\d，圈到 \d+/, /算出来 116\/117\/116/, /框选面板：.*区域顺序.*未分组/, /地图：900x640 级别 1\d/, /按钮：.*排单.*确认并入库\(灰\)/, /组件：.*OrderPanel/]) A.match(bug, re); A.doesNotMatch(bug, /N26\d|Main St|K2J|Wrong Pin/); if (shots) fs.writeFileSync(path.join(shots, 'bug.txt'), bug);
  await nb.evaluate(() => { nb.s.skew = 0; nb.s.flaky = 1; nb.s.slow = 2; }); await go('33014'); A.equal((await applied()).length, 1); A.match(await panel(), /33014[\s\S]*✓ 排好了/); // 圈歪一次、路网忙两次，再试就好
  log('圈歪');

  // ---- 没看到「已入库」：刷新看。真没存上就再排一次；存上了就算好
  await nb.evaluate(() => { nb.s.mute = 'quiet'; }); await go('33030'); A.match(await panel(), /33030[\s\S]*✓ 排好了/); A.equal((await applied()).length, 2);
  await nb.evaluate(() => { nb.s.mute = 'lost'; }); await go('33019'); A.match(await panel(), /刷新后 NB 里只存了 0 单，应该是 171 单/); A.equal((await applied()).length, 2); A.deepEqual(await state(), CLEAN); await nb.evaluate(() => { nb.s.mute = ''; });
  await hit('33019'); await until(() => nb.evaluate(() => nb.s.draw?.zones.length === 1), '没圈区'); await ui('button:text-is("停")').first().click(); await until(idle, '停不下来'); A.match(await panel(), /停了/); A.equal((await applied()).length, 2); A.deepEqual(await state(), CLEAN);
  // 圈到一半、等人看的时候，侧边栏的 Claude 开始动 NB：马上停手，不收尾（会点掉它正在做的），也不出报错
  for (const when of [() => nb.evaluate(() => nb.s.draw?.zones.length === 1), async () => /算路线/.test(await busy()), () => nb.evaluate(() => !!nb.s.cards)]) {
    await hit('33019'); await until(when, '没到那一步'); await nb.evaluate(() => { window.NB = { job: { log: [], done: false } }; clicks.length = 0; }); await until(idle, '没停手'); await ctx.clock.runFor(2500); p = await panel();
    A.match(p, /等它停了再点$/); A.doesNotMatch(p, /复制问题，发给 Claude/); A.deepEqual(await did(), []); A.equal((await applied()).length, 2);
    await nb.evaluate(() => { NB.job.done = true; nb.s.session = false; nb.s.checked = []; nb.s.draw = nb.s.cards = null; nb.s.mode = false; }); await ctx.clock.runFor(1500); A.doesNotMatch(await panel(), /等它停了再点$/);
  }
  await nb.evaluate(() => { delete window.NB; });
  // 清掉旧的以后才出错：说清楚旧的没了
  await nb.evaluate(() => { nb.s.skew = 60; }); await go('33018'); A.match(await panel(), /没存。旧的排单已经清掉了，这条要重新排/); await nb.evaluate(() => { nb.s.skew = 0; });
  // 整条给一个人；不排的不在「剩下的」里
  await row('33025').locator('select').selectOption('1'); await go('33025'); A.deepEqual((await applied()).at(-1), ['33025', 121]);
  // 派司机的窗口、疑似飞单的窗口开着：不碰，也不抄窗口里的人名、地址、单号
  for (const win of ['派单', '飞单']) {
    await ctx.clock.runFor(2000); await nb.evaluate(w => { const os = nb.all.find(l => l.no === '33019').list.slice(0, 2).map(o => o.id); clicks.length = 0; if (w === '派单') Object.assign(nb.s, { dialog: w, give: os, rows: ['90019'], names: { 90019: '某人' } }); else nb.s.flying = os; }, win); await go('33019'); A.match(await panel(), /NB 里有弹窗开着/, win);
    A.match(await nb.evaluate(() => document.querySelector('#app').innerText), win === '派单' ? /某人 \(90019\)/ : /Main St/); await ui('button:text-is("复制问题，发给 Claude")').click(); const told = await nb.evaluate(() => got); A.doesNotMatch(told, /某人|Main St|N26|本次分配/); if (win === '飞单') A.match(told, /检测到疑似飞单/); A.deepEqual(await did(), []); await nb.evaluate(() => { nb.s.dialog = ''; nb.s.flying = null; nb.s.names = {}; });
  }
  // 人正排到一半：不碰
  await nb.evaluate(() => { __nbHelper.state.job = null; nb.s.checked = ['a', 'b']; clicks.length = 0; }); await go('33019'); A.match(await panel(), /NB 里勾着 2 单/); A.deepEqual(await nb.evaluate(() => clicks), []);
  log('没存上、停、整条一个人');

  // ---- 先点了普通书签再点试用的：要先刷新 NB
  await open(); await run(normal); await run(href); await ctx.clock.runFor(300); await look(); A.match(await panel(), /先刷新 NB 页面/); A.deepEqual(await did(), []); A.doesNotMatch(decodeURIComponent(normal), /自动排线|NBSide/);
  // 英文面板没有漏翻的（「」里是 NB 自己的按钮）
  await open(); await ui('button:text-is("EN")').click(); await ui('button:has-text("Show me the zones first")').click(); await until(idle, '看太久'); const zh = async () => (await panel()).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? []; A.deepEqual(await zh(), []); await shot(nb, 'a8-en');
  await hit('33030'); await until(async () => /Waiting for you/.test(await busy()), '没停下来'); A.deepEqual(await zh(), []); await ui('button:text-is("Wrong, do not save")').click(); await until(idle, '收太久'); A.deepEqual(await zh(), []);
  // 试用书签复制的单量表，网站照收，不说书签旧
  await site.goto('http://localhost:4182/'); await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').fill(table.split('\n')[0].replace('NB号段', 'NB单量') + '\n33014\t349'); A.match(await site.innerText('body'), /1 条线，共 349 单/); A.doesNotMatch(await site.innerText('body'), /书签是旧的/);
  // 试用书签在网站上点一下也认得；旧的试用书签，「去重装」直接到试用那一块
  await site.goto('http://localhost:4182/'); const tap = c => site.evaluate(x => { (0, eval)(x); }, c), trial = decodeURIComponent(href.slice(11)); await tap(trial); A.match(await site.getByRole('status', { name: '书签装对没有' }).innerText(), /✓ 试用书签装好了[\s\S]*先刷新页面/);
  await tap(trial.replace(/VER="[^"]+"/, 'VER="12-24b-auto1"')); A.match(await site.getByRole('alert').innerText(), /这个书签是旧的[\s\S]*12-24b-auto1，最新的是 \S+-auto\d/); await site.getByRole('button', { name: '去重装' }).click(); A.equal(await site.locator('a', { hasText: 'NB 自动排线（试用）' }).count(), 1); A.equal(await site.locator('#nb-helper').count(), 0);
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('自动排线跑通');
})().catch(e => { console.error(e); process.exit(1); });
