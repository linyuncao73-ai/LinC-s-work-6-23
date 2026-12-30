/* 飞单：排线时先摘出来，整条线派完以后单独排、派给 Lin（90005）。npm run build && node e2e/stray.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T0 = Date.now(), log = m => console.log(`${((Date.now() - T0) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), usual = JSON.parse(read('src/data/defaults.json')), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [40, 40, 40], unscheduled: 999, test: true, far: true }, { no: '33018', counts: [30, 30], unscheduled: 999 }];
(async () => {
  await new Promise(r => server.listen(4199, r));
  const br = await chromium.launch(), errs = [];
  const room = async () => {
    const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') }); await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : /defaults/.test(r.request().url()) ? r.fulfill({ json: usual, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort()); return ctx;
  };
  const first = await room(), site = await first.newPage(); await site.goto('http://localhost:4199/'); await site.getByText('第一次用这台电脑').click(); const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); await first.close();
  const night = async name => {
    const ctx = await room(), nb = await ctx.newPage(); nb.setDefaultTimeout(4000); nb.on('pageerror', e => errs.push(`${name}: ${e.message}`));
    await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock });
    await nb.evaluate(([l, z]) => { localStorage.setItem('nbh_v1', JSON.stringify({ lang: 'zh', pos: [905, 12] })); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.whole = true; }, [LINES, zones.templates]);
    await nb.evaluate(c => { (0, eval)(c); }, decodeURIComponent(href.slice(11))); await ctx.clock.runFor(300);
    const inner = s => nb.evaluate(s => document.querySelector('#nb-helper').shadowRoot.querySelector(s)?.innerText || '', s);
    const x = {
      nb, ctx, run: ms => ctx.clock.runFor(ms), ui: (f, o) => nb.locator('#nb-helper').locator(f, o), panel: () => inner('.box'), here: () => inner('.here'), fly: () => inner('.fly'), card: () => inner('.card'), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `${name}-${n}.png`) }) : null),
      idle: async () => { for (let i = 0; i < 400; i++) { await ctx.clock.runFor(300); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(`${name} 做太久\n${await x.panel()}`); },
      press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await x.idle(); },
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); if (r.hidden) return ''; const q = r.getBoundingClientRect(); return document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2).innerText.trim(); }),
      follow: async (t, ms = 700) => { await x.run(500); A.equal(await x.ring(), t, `圈的不是「${t}」\n${await x.panel()}`); const q = await nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await nb.mouse.click(...q); await x.run(ms); },
      solve: async () => { await x.follow('排单'); await x.follow('开始排单', 1700); await x.follow('应用此结果', 1700); }, on: () => nb.evaluate(() => nb.s.checked.length), who: () => nb.evaluate(() => nb.all[0].list.filter(o => /TEST|Wrong/.test(o.address)).map(o => nb.real.get(o.id) || '')),
      /** 排好 33014 整条，存好 */
      line: async () => { await x.press('33014'); await x.solve(); await x.press('圈好 3 个区'); await x.follow('确认并入库'); await x.follow('确认并入库', 0); await x.run(5000); },
      assignAll: async (last = true) => { const c = await nb.evaluate(() => __nbHelper.views().find(l => l.no === '33014').rows.map(r => [r.from, r.to])); A.equal(c.length, 3); await nb.evaluate(([c, last]) => c.forEach(([a, b], i) => { if (i < 2 || last) nb.assign('33014', a, b, ['90008', '90011', '90020'][i]); }), [c, last]); await x.run(3000); return c; },
    }; return x;
  };

  const all = [
    // ---- 从头到尾：先摘出来 → 起点终点是真的头一单、最后一单 → 存 → 派完整条 → 排飞单 → 派给 Lin
    async () => {
      const x = await night('flow'); await x.press('33014'); A.match(await x.card(), /有 2 单先没勾/); A.equal(await x.on(), 118); let h = await x.here(); A.match(h, /2 单像飞单，排不排点一下/); A.match(h, /位置像是错的，没勾 N\S+ \| 9 Wrong Pin Rd[^\n]*\s+照排/); A.match(h, /在「飞单」里排给 Lin/); await x.shot('1-left');
      const from = await x.nb.evaluate(() => nb.s.from.map(t => t.split(',').map(Number))); await x.solve();
      const ends = await x.nb.evaluate(() => { const m = nb.map(), l = nb.all[0].list, at = i => l.find(o => o.id === i).coord; return [m[0], m[m.length - 1]].map(i => [at(i).y, at(i).x]); }); from.forEach((p, i) => p.forEach((v, j) => A.ok(Math.abs(v - ends[i][j]) < 1e-5, `起点终点和头尾两单对不上 ${from} ${ends}`)));
      h = await x.here(); A.match(h, /2 单飞单没排进去/); A.doesNotMatch(h, /照排|不排/); await x.press('圈好 3 个区'); await x.follow('确认并入库'); await x.follow('确认并入库', 0); await x.run(5000); A.match(await x.fly(), /还有 2 单，都给 Lin 90005\s+33014 2 单\s*先派完这条线，还有 118 单/); A.equal(await x.ui('.fly button').count(), 0); await x.shot('2-wait');
      const cuts = await x.assignAll(); let f = await x.fly(); A.match(f, /33014 2 单\s*排这几单/); A.match(f, /测试单 \| N/); A.match(f, /位置像是错的 \| N\S+ \| 9 Wrong Pin Rd/); await x.shot('3-ready');
      await x.press('排这几单'); A.equal(await x.on(), 2); A.match(await x.here(), /正在排 33014 的飞单\s*2 单，不圈区/); await x.shot('4-ticked'); await x.solve(); A.match(await x.here(), /3\s+点「应用路径」/); await x.follow('应用路径', 4000); A.equal(await x.here(), '');
      f = await x.fly(); A.match(f, /派给 Lin/); A.deepEqual(await x.who(), ['', '']); const line = await x.nb.evaluate(() => __nbHelper.views().find(l => l.no === '33014').rows.map(r => [r.from, r.to])); A.deepEqual(line, cuts); // 整条线的号段没被飞单冲掉
      await x.press('派给 Lin'); A.match(await x.fly(), /勾好了 2 单，号已复制。点 NB 最下面的「分配司机」/); await x.shot('5-give'); await x.follow('分配司机', 3000); A.match(await x.fly(), /✓ 填好了：90005/); await x.shot('6-dialog'); await x.follow('确认派单', 5000); A.deepEqual(await x.who(), ['90005', '90005']); A.match(await x.fly(), /都派给 Lin 了\s+✓ 33014 2 单 → Lin 90005/); await x.shot('7-done');
      A.equal(await x.nb.evaluate(() => [...nb.real.values()].filter(v => v === '90005').length), 2); log('从摘出来到派给 Lin');
    },
    // ---- 派完整条线以后刷新过：列表里只剩这两单，还认得；点线号也是去排飞单；排好没派的时候读号段，不会说号对不上
    async () => {
      const x = await night('fresh'); await x.line(); await x.assignAll(); await x.nb.evaluate(() => nb.reopen()); await x.run(3000); let f = await x.fly(); A.match(f, /33014 2 单\s*排这几单/); A.match(f, /位置像是错的 \| N/); A.doesNotMatch(f, /不像飞单/); A.doesNotMatch(await x.panel(), /还没排的?[^\n]*\s+33014/);
      await x.press('排这几单'); await x.solve(); await x.follow('应用路径', 4000); await x.press('读号段'); A.doesNotMatch(await x.panel(), /对不上|重排过|不连续/); const n = await x.nb.evaluate(() => __nbHelper.views().find(l => l.no === '33014').rows.map(r => r.to)); A.equal(n.at(-1), 118);
      await x.press('派给 Lin'); await x.follow('分配司机', 3000); await x.follow('确认派单', 5000); A.deepEqual(await x.who(), ['90005', '90005']); await x.press('读派单结果'); const b = await x.nb.evaluate(() => __nbHelper.state.board); A.equal(b.done, 120); log('刷新以后也接得上');
    },
    // ---- 还没派完不给排；后进来的单不当成飞单；人点了「照排」就照排
    async () => {
      const x = await night('more'); await x.press('33014'); await x.ui('.here .out', { hasText: 'Wrong Pin' }).locator('button').click(); await x.run(500); A.equal(await x.on(), 119); await x.solve(); await x.press('圈好 3 个区'); await x.follow('确认并入库'); await x.follow('确认并入库', 0); await x.run(5000); A.match(await x.fly(), /33014 1 单/);
      await x.assignAll(false); A.match(await x.fly(), /先派完这条线，还有 \d+ 单/); A.equal(await x.ui('.fly button').count(), 0); await x.nb.evaluate(() => { nb.grow('33014', 1); }); await x.run(3000); await x.nb.evaluate(() => { const l = nb.all[0].list; l.forEach(o => { if (!nb.real.has(o.id) && nb.map().includes(o.id)) nb.assign('33014', o.stop + 1, o.stop + 1, '90020'); }); }); await x.run(3000); const f = await x.fly(); A.match(f, /33014 2 单/); A.match(f, /不像飞单，可能是排完才进来的，先问 Lin \| N/); log('没派完不排，后进来的单说清楚');
    },
  ];
  const got = await Promise.allSettled(all.map(f => f())); for (const g of got) if (g.status === 'rejected') { console.error(g.reason); process.exitCode = 1; }
  A.deepEqual(errs, []); if (!process.exitCode) log('全过'); await br.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
