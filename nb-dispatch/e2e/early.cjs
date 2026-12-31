/* 读早了：NB 里还没排、只派了一部分就点「读号段」，书签和网站都要说得清楚，不能只写「0 条线填好」。npm run build && node e2e/early.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], t0 = Date.now(), log = m => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${m}`); if (shots) fs.mkdirSync(shots, { recursive: true });
const zones = JSON.parse(fs.readFileSync(path.join(root, 'src/data/zones.json'), 'utf8')), vue = fs.readFileSync(path.join(root, 'node_modules/vue/dist/vue.global.prod.js'), 'utf8'), mock = fs.readFileSync(path.join(__dirname, 'mock-nb.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, 'dist', q.url.split('?')[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const N = { 33014: [116, 117, 116], 33017: [98, 101], 33018: [143, 159], 33019: [86, 87], 33025: [80, 41] }, NOS = Object.keys(N), sum = a => a.reduce((x, y) => x + y, 0), totals = batch => `NB单量\t${batch}\t书签 12-28\n${NOS.map(no => `${no}\t${sum(N[no])}`).join('\n')}`;
(async () => {
  await new Promise(r => server.listen(4186, r)); const errs = [];

  /** 网站上有一张表，NB 开着 12/27 的批次。off 是 NB 里没排的线，set 在 NB 页面里先做的事。board：网站上那张表的批次，空着就没有表。一个浏览器一种情况：剪贴板是整个浏览器共用的 */
  const night = async (name, { off = [], set = () => {}, board = 'THIRD202612271200', english = false } = {}) => {
    const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }), said = []; ctx.setDefaultTimeout(5000);
    await ctx.clock.install({ time: new Date('2026-12-28T03:00:00Z') }); // 渥太华 12/27 晚上 10 点
    await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    const site = await ctx.newPage(), nb = await ctx.newPage(); for (const g of [site, nb]) { g.on('pageerror', e => errs.push(`${name}: ${e.message}`)); g.on('dialog', d => { said.push(d.message()); d.accept(); }); }
    await site.goto('http://localhost:4186/'); const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); if (english) { await site.locator('header').getByRole('button', { name: 'English' }).click(); await site.waitForLoadState(); }
    const x = {
      site, nb, said, ctx, close: () => br.close(), text: async () => (await site.innerText('body')).replace(/[ \t]+/g, ' '), shot: (g, n) => (shots ? g.screenshot({ path: path.join(shots, `${name}-${n}.png`), fullPage: g === site }) : null),
      /** 在网站空白处按 Ctrl + V */
      drop: async t => { await site.bringToFront(); await site.evaluate(v => navigator.clipboard.writeText(v), t); await site.locator('body').click({ position: { x: 5, y: 5 } }); await site.keyboard.press('Control+V'); await site.waitForTimeout(150); },
      ui: f => nb.locator('#nb-helper').locator(f), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), clip: () => nb.evaluate(() => navigator.clipboard.readText()),
      idle: async () => { for (let i = 0; i < 400; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('读太久'); },
      press: async t => { await nb.bringToFront(); await x.ui(`button:text-is("${t}")`).click(); await x.idle(); },
      table: async (read = '读号段', copy = '复制号段表') => { if (read) await x.press(read); await x.press(copy); return x.clip(); },
      /** 说「还没排」的地方，有没有用红的、橙的字 */
      alarm: () => site.evaluate(() => [...document.querySelectorAll('p,span')].filter(e => /还没排，排好再读/.test(e.textContent) && !e.children.length).map(e => { for (let q = e; q; q = q.parentElement) { const m = getComputedStyle(q).color.match(/\d+/g).map(Number); return m[0] > m[2] + 40 ? `${e.textContent.slice(0, 12)} ${m}` : ''; } }).filter(Boolean)),
      report: () => site.getByRole('status', { name: /号段表的结果|What the ranges table did/ }).innerText(), bases: () => site.evaluate(() => JSON.parse(localStorage.nb_dispatch_routes || '[]').map(r => [r.routeNum, r.orderVolume, r.nbAssigned ?? null, r.nbRange ?? ''])),
    };
    if (board) { await x.drop(totals(board)); await site.getByRole('button', { name: english ? 'Create the board' : '生成排线' }).click(); }
    await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' })); await nb.goto('https://nb.test/'); if (english) await nb.evaluate(() => localStorage.setItem('nbh_v1', '{"lang":"en"}'));
    await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock });
    await nb.evaluate(([l, z]) => { startMock({ lines: l, zones: z, driverFormat: 'number' }); Object.assign(nb.s, { whole: true, tab: '区域', batch: 'THIRD202612271200', sub: 'YOWSBT20261227003' }); }, [NOS.map(no => ({ no, counts: N[no], unscheduled: off.includes(no) ? sum(N[no]) : 0 })), zones.templates]);
    await nb.evaluate(set); await nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href.slice(11)); return x;
  };
  const ONLY14 = NOS.filter(no => no !== '33014'), SAFE = /^(查看路线|清空|确定清空|结束排单并清空|刷新)$/, calm = async x => A.deepEqual((await x.nb.evaluate(() => [...new Set(clicks)])).filter(c => !SAFE.test(c)), []);

  const all = [
    // ---- 一条都没排就去读：说清楚，不给复制。排好一条，点线号只读那一条
    async () => {
      const x = await night('none', { off: NOS }); await x.press('读号段'); let p = await x.panel(); await x.shot(x.nb, 'panel');
      A.match(p, /5 条还没排\n/); A.match(p, /这个批次在 NB 里还没排，没有号段可读/); A.doesNotMatch(p, /读好|有问题/); A.equal(await x.ui('button:text-is("复制号段表")').count(), 0); await calm(x); A.deepEqual(await x.nb.evaluate(() => clicks), []);
      await x.press('排过了还在这里？复制细节发给 Lin'); const d = await x.clip(); A.match(d, /线头：YOW-OTT-014 349 \/ 349 \/ 0，YOW-OTT-017 199 \/ 199 \/ 0/); A.match(d, /存过的单：Set 0/); A.doesNotMatch(d, /N26|Main St|K2J|某人/);
      await x.nb.evaluate(() => { nb.schedule('33017'); nb.draw('33017'); }); await x.ctx.clock.runFor(2600); await x.nb.getByRole('button', { name: '确认并入库' }).click();
      await x.press('33017'); p = await x.panel(); A.match(p, /读好 1 条，4 条还没排/); A.match(p, /33017\s*199 单，2 段/); A.doesNotMatch(p, /这个批次在 NB 里还没排/); await x.nb.evaluate(() => { __nbHelper.read('33018'); }); await x.idle(); A.match(await x.panel(), /33018 在 NB 里还没排，没有号段可读/); await x.shot(x.nb, 'one'); // 读过的线，在 NB 里又清掉了
      const t = await x.table(''); A.match(t, /33017\t33017-1NB\t1-98\t/); A.match(t, /33014\t!\t还没排/); const before = await x.bases(); await x.drop(t); const r = await x.report(); await x.shot(x.site, 'site');
      A.match(r, /^1 条线的号段填好了。[^]*还有 4 条在 NB 里没排：33014、33018、33019、33025。\s+在 NB 一条一条排好、圈好区/); A.deepEqual((await x.bases()).filter(b => !b[0].startsWith('33017')), before.filter(b => !b[0].startsWith('33017'))); A.deepEqual(x.said, []);
      // 开着过夜：早上 6 点以后，昨晚的结果收掉，只剩「该排下一班了」
      await x.ctx.clock.setFixedTime(new Date('2026-12-28T17:50:00Z')); await x.ctx.clock.runFor(61000); await x.site.waitForTimeout(100); const later = await x.text(); A.match(later, /这张表是 12\/28\/2026 的班，现在该排 12\/29\/2026 的了/); A.doesNotMatch(later, /在 NB 里没排：|号段填好了/);
      // 中午又贴了一次，NB 里还选着昨晚那个批次：先叫人看批次
      await x.drop(t); A.match(await x.report(), /^1 条线的号段填好了。[^]*书签读的是 THIRD202612271200，12\/28\/2026 的班，现在该排的是 12\/29\/2026。回 NB 看看批次选对了没有。\s+还有 4 条在 NB 里没排：[^]*还在排这一班的话，在 NB 一条一条排好/); await x.shot(x.site, 'noon');
      // 放假顺延到 29 号的，还是这一班，不说批次选错
      await x.site.locator('header nav').getByRole('button', { name: '3 发群', exact: true }).click(); await x.site.getByLabel('哪天的班').fill('12/29/2026'); await x.site.locator('header nav').getByRole('button', { name: '2 NB 排单', exact: true }).click(); await x.drop(t); const kept = await x.report(); A.match(kept, /还有 4 条在 NB 里没排/); A.doesNotMatch(kept, /现在该排|批次选对/); A.doesNotMatch(await x.text(), /现在该排/); await x.close(); log('一条都没排');
    },
    // ---- 照片里的样子：33014 整条派完，别的都没排。中间、最后两段挂在同一个大号上
    async () => {
      const x = await night('whole', { off: ONLY14, english: true, set: () => { nb.assign('33014', 1, 116, '90026'); nb.assign('33014', 117, 233, '90004'); nb.assign('33014', 234, 349, '90004'); nb.reopen(); } });
      const t = await x.table('Read ranges', 'Copy ranges'), p = await x.panel(); await x.shot(x.nb, 'panel'); A.match(p, /1 line ready, 4 not scheduled yet/); A.match(p, /1-116 90026\s*117-233 90004\s*234-349 90004/); A.match(t, /33014\t-\t117-233\t117\t90004\t\t2\n33014\t-\t234-349\t116\t90004\t\t3/); await calm(x);
      await x.drop(t); const r = await x.report(); await x.shot(x.site, 'site'); A.match(r, /^Ranges filled in for 1 line\./); A.match(r, /4 lines are not scheduled in NB yet: 33017, 33018, 33019, 33025\.\s+Schedule each line in NB, draw its zones/);
      A.deepEqual((await x.bases()).filter(b => b[0].startsWith('33014')), [['33014-3-1', 116, '90026', '1-116'], ['33014-3-2', 117, '90004', '117-233'], ['33014-3-3', 116, '90004', '234-349']]); A.deepEqual((await x.text()).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? [], []); await x.close(); log('整条派完');
    },
    // ---- 只派了第一段：剩下两段按位置推，提醒看一眼。网站上已经照 NB 核对过的，不拿推的去换
    async () => {
      const x = await night('first', { off: ONLY14, set: () => { nb.assign('33014', 1, 116, '90026'); nb.reopen(); } }), t = await x.table(); let p = await x.panel(); A.match(p, /33014\s*349 单，已派 116 单[^]*切点是按位置推的[^]*1-116 90026/); await x.shot(x.nb, 'panel');
      const cut = +t.match(/33014\t-\t117-(\d+)\t\d+\t\tK2G\t2/)[1]; A.ok(Math.abs(cut - 233) <= 3, String(cut)); await x.drop(t); A.match(await x.report(), /^1 条线的号段填好了。[^]*33014 没派的几段，切点是书签按位置推的，看一眼 NB 地图/); await x.shot(x.site, 'site');
      A.deepEqual((await x.bases()).slice(0, 3), [['33014-3-1', 116, '90026', '1-116'], ['33014-3-2', cut - 116, '', `117-${cut}`], ['33014-3-3', 349 - cut, '', `${cut + 1}-349`]]);
      // 第二区只派了一半：派掉的单还看得到位置，剩下的照样分得出第二、第三区
      await x.nb.evaluate(() => { nb.assign('33014', 117, 160, '90020'); nb.reopen(); }); const half = await x.table(); A.match(half, /33014\t-\t117-160\t44\t90020\t\t2\n33014\t-\t161-23\d\t\d+\t\tK2G\t2\n33014\t-\t23\d-349\t|33014\t-\t161-349\t189\t\t/); await x.close(); log('只派了一段');
    },
    // ---- 先把 2 单飞单派给 Lin，再排整条线、圈区：整条线只到 347，圈的区照样读得出
    async () => {
      const x = await night('strays', { off: ONLY14, set: () => { nb.strays('33014', 2, '90005'); nb.reopen(); } });
      let t = await x.table(); A.match(await x.panel(), /另有 2 单飞单，在 90005 名下，不算在号段里[^]*切点是按位置推的/); A.match(t, /33014\t33014-3NB\t\d+-347\t/); // 圈的时候面板没开着：按位置推
      await x.nb.evaluate(() => { nb.s.on = { 33014: true }; nb.draw('33014'); }); await x.ctx.clock.runFor(2600); await x.nb.getByRole('button', { name: '确认并入库' }).click(); t = await x.table(); await x.shot(x.nb, 'panel');
      A.match(t, /33014\t33014-1NB\t1-116\t116\t[^]*33014\t33014-2NB\t117-233\t117\t[^]*33014\t33014-3NB\t234-347\t114\t/); A.match(t, /33014\t!\t另有 2 单飞单，在 90005 名下，不算在号段里\n/); await x.drop(t); A.match(await x.report(), /^1 条线的号段填好了/);
      await x.nb.bringToFront(); await x.nb.evaluate(() => navigator.clipboard.writeText('NB派单\tTHIRD202612271200\n33014\t1-116\t90026\tDev')); await x.ui('[aria-label="粘贴派单表"]').click(); await x.nb.keyboard.press('Control+V'); await x.ctx.clock.runFor(500); await x.ui('.job button:text-is("选中")').first().click(); await x.idle(); A.equal(await x.nb.evaluate(() => nb.s.checked.length), 116, await x.panel()); await x.nb.evaluate(() => { nb.s.checked = []; });
      // 再派掉第一段，飞单和它的号撞着，一样分得清
      await x.nb.evaluate(() => { nb.all.find(l => l.no === '33014').list.filter(o => nb.real.get(o.id) === '90005').forEach(o => { o.stop += 5000; }); nb.assign('33014', 1, 116, '90026'); nb.all.find(l => l.no === '33014').list.filter(o => o.stop >= 5000).forEach(o => { o.stop -= 5000; }); nb.reopen(); }); t = await x.table(); A.match(t, /33014-1NB\t1-116\t116\t90026[^]*33014-3NB\t234-347\t114\t\t/); await x.close(); log('先派飞单');
    },
    // ---- 派掉一段以后又把剩下的重排了：号撞了，不能照着派
    async () => {
      const x = await night('redo', { off: ONLY14, set: () => { nb.assign('33014', 1, 116, '90026'); nb.redo('33014'); nb.reopen(); } }); await x.press('读号段'); const p = await x.panel(); await x.shot(x.nb, 'panel'); A.match(p, /33014[^]*派掉一部分以后又重排过/); A.match(p, /4 条还没排，1 条有问题/); A.equal(await x.ui('button:text-is("复制号段表")').count(), 0); await x.close(); log('派过又重排');
    },
    // ---- 网站上是昨天的表，或者还没有表：贴了没排的号段表，表不动，不问要不要换，叫人先拿单量
    async () => {
      const x = await night('other', { off: NOS, board: 'THIRD202612261200' }), was = await x.bases(); await x.drop(`NB号段\tTHIRD202612271200\t书签 12-28\n${NOS.map(no => `${no}\t!\t还没排`).join('\n')}`); const r = await x.report(); await x.shot(x.site, 'site');
      A.match(r, /NB 里这批线还没排，排好再读就有号段了。\s*书签读的是 THIRD202612271200，12\/28\/2026 的班。\s+网站上这张 12\/27\/2026 的表没动。\s+先排司机：在书签点「复制单量」/); A.deepEqual(x.said, []); A.deepEqual(await x.bases(), was); A.deepEqual(await x.alarm(), []); await x.close();
      const y = await night('empty', { off: NOS, board: '' }); await y.drop(`NB号段\tTHIRD202612271200\t书签 12-28\n${NOS.map(no => `${no}\t!\t还没排`).join('\n')}`); A.match(await y.text(), /NB 里这批线还没排，排好再读就有号段了。书签读的是 THIRD202612271200，12\/28\/2026 的班。\s+先排司机：在书签点「复制单量」/); A.deepEqual(await y.bases(), []); A.deepEqual(await y.alarm(), []); await y.shot(y.site, 'site'); await y.close(); log('别的日子的表不动');
    },
  ];
  const work = async () => { while (all.length) await all.shift()(); }; await Promise.all([work(), work(), work()]);
  A.deepEqual(errs, []); server.close(); console.log('读早了也说得清楚');
})().catch(e => { console.error(e); process.exit(1); });
