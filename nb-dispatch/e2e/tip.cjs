/* 存好一条线，马上写出每一段建议派给谁：圈了区的、没圈区直接点「应用路径」的都要有，分不出来就不猜。npm run build && node e2e/tip.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), usual = JSON.parse(read('src/data/defaults.json')), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [150, 149, 148], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999 }, { no: '33025', counts: [121], unscheduled: 999 }], HUB = { x: -75.60588, y: 45.3845 }, km = (a, b) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
(async () => {
  await new Promise(r => server.listen(4196, r)); const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.route(/raw\.githubusercontent\.com/, r => { const u = r.request().url(), json = /zones/.test(u) ? zones : /defaults/.test(u) ? usual : null; return json ? r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); }); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(); await site.goto('http://localhost:4196/'); await site.getByText('第一次用这台电脑').click(); const code = decodeURIComponent((await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href')).slice(11)); await site.close();
  const night = async () => {
    const nb = await ctx.newPage(); nb.setDefaultTimeout(9000); nb.on('pageerror', e => errs.push(e.message)); await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/');
    await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { localStorage.clear(); localStorage.setItem('nbh_v1', JSON.stringify({ pos: [905, 12] })); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true, thread: true }); nb.s.tab = '区域'; }, [LINES, zones.templates]);
    const put = () => nb.evaluate(c => { (0, eval)(c); }, code); await put(); const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), here = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.here')?.innerText || ''), idle = () => nb.waitForFunction(() => !__nbHelper.state.busy, null, { timeout: 30000 });
    const x = { nb, put, ui, here, idle, press: async t => { await ui(`button:text-is("${t}")`).first().click(); await nb.waitForTimeout(100); await idle(); }, tap: t => nb.locator('#app button').filter({ hasText: new RegExp(`^${t}$`) }).last().click(),
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); return r.hidden ? '' : r.innerText; }),
      /** 排一次，停在五张卡片上。回来的是交给页面的五份结果，和当时的距离表 */
      solve: async () => { await x.tap('排单'); await x.tap('开始排单'); await nb.getByText('排单结果对比').waitFor(); return nb.evaluate(() => ({ rs: nb.solved().map(r => ({ alg: r.algorithm, ids: r.sortedOrderIds, xy: [...new Float64Array(r.coordsBuffer)], km: r.metrics.totalDistance, sec: r.metrics.totalDurationSeconds })), roads: roads && { ids: roads.ids, P: roads.P, dis: [...roads.dis], dur: [...roads.dur] } })); },
      use: () => nb.locator('#app div', { hasText: /^深度优先 总里程/ }).last().getByRole('button', { name: '应用此结果' }).click(), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `tip-${n}.png`) }) : null) }; return x;
  };
  const more = x => Object.assign(x, { text: q => x.nb.evaluate(q => document.querySelector('#nb-helper').shadowRoot.querySelector(q)?.innerText || '', q), jobs: () => x.nb.evaluate(() => __nbHelper.state.jobs.map(j => [j.no, `${j.from}-${j.to}`, j.id, j.state].join(' ').trim())), rows: no => x.nb.evaluate(no => __nbHelper.views().find(l => l.no === no)?.rows.map(r => `${r.from}-${r.to}`) || [], no),
    path: async (alg = '深度优先') => { await x.nb.locator('#app div', { hasText: new RegExp(`^${alg} 总里程`) }).last().getByRole('button', { name: '应用此结果' }).click(); await x.nb.waitForTimeout(400); await x.tap('应用路径'); } });
  const saved = (x, no) => x.nb.waitForFunction(no => __nbHelper.state.note.includes(`${no} 存好了`), no, { timeout: 15000 });

  // 没圈区，点了「应用路径」：号段就是书签排的那三段，建议的人写在中间和面板最上面，点「选中」就勾好那一段
  const plain = async () => {
    const x = more(await night()), { nb } = x; await x.press('33014'); const r = (await x.solve()).rs.find(r => r.algorithm === 'dfs' || r.alg === 'dfs'); await nb.locator('#app div', { hasText: /^深度优先 总里程/ }).last().getByRole('button', { name: '应用此结果' }).click(); await nb.waitForTimeout(700); A.match(await x.here(), /不圈也行：直接点「应用路径」，书签照自己排的 3 段记号段/); await x.shot('1-skip');
    await x.tap('应用路径'); await saved(x, '33014'); const rows = await x.rows('33014'); A.equal(rows.length, 3); A.equal(rows[2].split('-')[1], '447'); await nb.waitForTimeout(300); await x.shot('2-card'); const card = await x.text('.card'), tip = await x.text('.advice');
    A.match(card, /33014 存好了，3 段/); for (const [i, who] of ['Ben 90008', 'Alain 大号 90004', 'Hamal 90020'].entries()) { A.ok(card.replace(/ +/g, ' ').includes(`${i + 1} 区 ${rows[i]} → ${who}`), card); A.ok(tip.includes(`${i + 1} 区 ${rows[i]}`), tip); }
    A.match(tip, /33014 建议派给/); A.deepEqual(await x.jobs(), rows.map((r, i) => `33014 ${r} ${['90008', '90004', '90020'][i]}`)); A.equal(await x.ui('.job').count(), 3, '同一段不列两遍');
    // 三段的号正好是三个区：每一段里的单连着、和次序一样
    await x.ui('.advice .job').nth(1).getByRole('button', { name: '选中' }).click(); await nb.waitForTimeout(100); await x.idle(); const [a, b] = rows[1].split('-').map(Number); A.deepEqual(await nb.evaluate(() => [...nb.s.checked].sort()), r.ids.slice(a - 1, b).sort()); await x.shot('3-tick');
    await nb.locator('.bottom-bar__assign-btn').click(); await nb.waitForFunction(() => nb.s.sel === '90004'); await x.tap('确认派单'); await nb.waitForFunction(() => __nbHelper.state.jobs[1]?.state === 'ok', null, { timeout: 15000 }); A.equal(await x.ui('.advice .job').count(), 2); A.match(await x.text('.box'), /✓ 派好了 1 段/); await x.nb.close(); log('不圈区也有建议，照着就能派');
  };
  // 用了别的卡片又没圈区：不知道从哪切，说清楚，不给建议。改了段数也一样
  const other = async () => {
    const x = more(await night()); await x.press('33014'); await x.solve(); await x.path('走廊扫描').catch(async () => { throw new Error(await x.nb.evaluate(() => document.querySelector('#app').innerText.slice(0, 900))); }); await saved(x, '33014'); A.match(await x.nb.evaluate(() => __nbHelper.state.note), /33014 存好了，可是没圈区/); A.equal(await x.text('.advice'), ''); A.deepEqual(await x.jobs(), []); await x.nb.close();
    const y = more(await night()); await y.press('33019'); await y.solve(); await y.use(); await y.nb.waitForTimeout(500); await y.ui('.here select').selectOption('3'); await y.nb.waitForTimeout(400); A.doesNotMatch(await y.here(), /不圈也行/); await y.tap('应用路径'); await saved(y, '33019'); A.match(await y.nb.evaluate(() => __nbHelper.state.note), /没圈区/); await y.nb.close(); log('分不出来就不猜');
  };
  // 圈了区的一样写。平常不这样分的，说平常谁跑；同一个人两条线都有，提醒
  const drawn = async () => {
    const x = more(await night()), { nb } = x; await x.press('33019'); await x.solve(); await x.use(); await nb.waitForTimeout(400); await x.press('圈好 2 个区'); await x.tap('确认并入库'); await x.tap('确认并入库'); await saved(x, '33019'); A.match(await x.text('.advice'), /33019 建议派给[^]*1 区 [\d-]+[^]*2 区/); A.deepEqual((await x.jobs()).map(j => j.split(' ')[2]), ['90019', '90023']);
    await x.press('33025'); A.equal(await x.text('.advice'), '', '排下一条时先收起来'); await x.ui('.here select').selectOption('1'); await x.solve(); await x.path(); await saved(x, '33025'); let t = await x.text('.advice'); A.match(t, /33025 建议派给[^]*平常不这样分段。平常跑这条线的：Chong、Parfait/); A.match(await x.text('.card'), /1 区 +1-121 → 还没定/); await x.shot('4-unusual');
    await x.ui('.advice select').selectOption('90019'); await nb.waitForTimeout(300); A.match(await x.text('.advice'), /Julio 90019 今晚还有 33019 1-\d+，看看是不是重了/); await x.shot('5-twice'); await x.ui('.advice button:text-is("收起")').click(); await nb.waitForTimeout(200); A.equal(await x.text('.advice'), ''); A.equal(await x.ui('.job').count(), 3); await x.nb.close(); log('圈了区的、分法少见的、重了的');
  };
  await Promise.all([plain(), other(), drawn()]); A.deepEqual(errs, []); console.log('全过'); await br.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
