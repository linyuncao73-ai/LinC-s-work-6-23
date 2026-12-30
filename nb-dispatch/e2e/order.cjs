/* 排单的次序：书签把「深度优先」那张换成按区排好的。仿页真的开一个计算线程，钟也是真的。npm run build && node e2e/order.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [150, 149, 148], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999, far: true }, { no: '33025', counts: [121], unscheduled: 999 }], HUB = { x: -75.60588, y: 45.3845 }, km = (a, b) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
(async () => {
  await new Promise(r => server.listen(4197, r)); const br = await chromium.launch(), errs = [];
  const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(); await site.goto('http://localhost:4197/'); await site.getByText('第一次用这台电脑').click(); const code = decodeURIComponent((await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href')).slice(11)); await site.close();
  const night = async () => {
    const nb = await ctx.newPage(); nb.setDefaultTimeout(9000); nb.on('pageerror', e => errs.push(e.message)); await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/');
    await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { localStorage.clear(); localStorage.setItem('nbh_v1', JSON.stringify({ pos: [905, 12] })); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true, thread: true }); nb.s.tab = '区域'; }, [LINES, zones.templates]);
    const put = () => nb.evaluate(c => { (0, eval)(c); }, code); await put(); const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), here = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.here')?.innerText || ''), idle = () => nb.waitForFunction(() => !__nbHelper.state.busy, null, { timeout: 30000 });
    const x = { nb, put, ui, here, idle, press: async t => { await ui(`button:text-is("${t}")`).first().click(); await nb.waitForTimeout(100); await idle(); }, tap: t => nb.locator('#app button').filter({ hasText: new RegExp(`^${t}$`) }).last().click(),
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); return r.hidden ? '' : r.innerText; }),
      /** 排一次，停在五张卡片上。回来的是交给页面的五份结果，和当时的距离表 */
      solve: async () => { await x.tap('排单'); await x.tap('开始排单'); await nb.getByText('排单结果对比').waitFor(); return nb.evaluate(() => ({ rs: nb.solved().map(r => ({ alg: r.algorithm, ids: r.sortedOrderIds, xy: [...new Float64Array(r.coordsBuffer)], km: r.metrics.totalDistance, sec: r.metrics.totalDurationSeconds })), roads: roads && { ids: roads.ids, P: roads.P, dis: [...roads.dis], dur: [...roads.dur] } })); },
      use: () => nb.locator('#app div', { hasText: /^深度优先 总里程/ }).last().getByRole('button', { name: '应用此结果' }).click(), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `order-${n}.png`) }) : null) }; return x;
  };
  const sum = (r, m, ids) => { const N = r.P.length, at = new Map(r.ids.map((i, k) => [i, k])), q = [N - 2, ...ids.map(i => at.get(i)), N - 1]; return q.slice(1).reduce((t, v, i) => t + m[q[i] * N + v], 0); }, dfs = o => o.rs.find(r => r.alg === 'dfs'), others = o => o.rs.filter(r => r.alg !== 'dfs').map(r => r.ids.join());

  // 三张页面同时跑
  const main = async () => {
    const x = await night(), { nb } = x; await x.press('33014'); A.match(await x.here(), /用书签排的次序（换到「深度优先」那张上）/);
    // 关掉：五张都是 NB 自己的
    const sw = x.ui('.here label', { hasText: '用书签排的次序' }).locator('input'); await sw.uncheck(); const was = await x.solve(); A.doesNotMatch(await x.ring(), /书签/); await x.tap('关闭');
    await sw.check(); const now = await x.solve(), a = dfs(was), b = dfs(now); await nb.waitForTimeout(700); A.match(await x.ring(), /点这里，书签排的次序/); await x.shot('cards');
    A.deepEqual(now.rs.map(r => r.alg), was.rs.map(r => r.alg)); A.deepEqual(others(now), others(was)); A.notDeepEqual(b.ids, a.ids); A.deepEqual([...b.ids].sort(), [...a.ids].sort());
    A.ok(Math.abs(b.km - sum(now.roads, now.roads.dis, b.ids)) < 2, '卡片上的里程不是照这个次序算的'); A.ok(Math.abs(b.sec - sum(now.roads, now.roads.dur, b.ids)) < 2); const spot = new Map(now.roads.ids.map((i, k) => [i, now.roads.P[k]])); b.ids.forEach((i, k) => A.deepEqual([b.xy[2 * k], b.xy[2 * k + 1]], [spot.get(i).x, spot.get(i).y]));
    A.equal(await nb.evaluate(() => 'own' in crew.onmessage), false, '用完要还给 NB'); log('只换了「深度优先」那张，单子、位置、里程都对得上');

    // 用上、圈区、存：每个区从离仓库近的一头开始，到最远的角
    await x.use(); await nb.waitForTimeout(600); A.match(await x.here(), /次序是书签排的：每个区从离仓库近的一头开始，到对角结束，路上比 NB 原来的少开 \d+%/); await x.shot('note'); A.deepEqual(await nb.evaluate(() => nb.map()), b.ids);
    await x.press('圈好 3 个区'); const zs = await nb.evaluate(() => nb.s.draw.zones.map(z => [...z.ids])); let at = 0; const cost = ids => ids.slice(1).reduce((t, v, i) => t + km(spot.get(ids[i]), spot.get(v)), 0); let mine = 0, theirs = 0;
    for (const z of zs) {
      const set = new Set(z), run = b.ids.filter(i => set.has(i)), old = a.ids.filter(i => set.has(i)); A.deepEqual(b.ids.slice(at, at += z.length), run, '一个区的号要连着'); mine += cost(run); theirs += cost(old);
      const p = run.map(i => spot.get(i)); A.equal(p[0], p.reduce((u, v) => (km(v, HUB) < km(u, HUB) ? v : u))); A.equal(p[p.length - 1], p.reduce((u, v) => (km(v, p[0]) > km(u, p[0]) ? v : u)));
    }
    A.ok(mine < theirs * 0.95, `没变短 ${mine} ${theirs}`); await x.tap('确认并入库'); await x.tap('确认并入库'); await nb.waitForTimeout(2500); A.deepEqual(await nb.evaluate(() => nb.map()), b.ids); log(`圈区、存完次序不变，三个区加起来 ${theirs.toFixed(0)} → ${mine.toFixed(0)} 公里`);

  }, late = async () => {
    // 排完才改分几段：提醒再排一次。路况缺得多：用 NB 自己的，标签也收掉
    const x = await night(); await x.press('33019'); await x.solve(); await x.use(); await x.nb.waitForTimeout(500); A.doesNotMatch(await x.here(), /段数改过了/); await x.ui('.here select').selectOption('3'); await x.nb.waitForTimeout(500); A.match(await x.here(), /次序是照分 2 段排的，段数改过了，再点一次 NB 的「排单」/);
    await x.solve(); await x.nb.waitForTimeout(500); A.match(await x.ring(), /书签排的次序/); await x.use(); await x.nb.waitForTimeout(500); A.doesNotMatch(await x.here(), /段数改过了/); A.match(await x.here(), /次序是书签排的/);
    await x.nb.evaluate(() => { const raw = crew.postMessage; crew.postMessage = function (m, t) { new Float32Array(m.payload.distancesBuffer).fill(NaN); return raw.call(this, m, t); }; }); const o = await x.solve(); A.equal(dfs(o).ids.length, 172); await x.nb.waitForTimeout(500); A.equal(await x.ring(), '点这里'); await x.nb.close(); log('改段数会提醒，路况缺得多就不换');
  }, odd1 = async () => {
    // 一单地址错的照样排进去，不当头尾；路网忙、多区域、混着两条线、只算一小块：都不动
    const y = await night(); await y.press('33019'); for (const t of ['TEST', 'Wrong Pin', 'Rue de Paris']) { const b = y.ui('.here .out', { hasText: t }).locator('button'); if (await b.count()) await b.click(); await y.nb.waitForTimeout(400); } const odd = dfs(await y.solve()); A.equal(odd.ids.length, 173); const wrong = await y.nb.evaluate(() => nb.all.find(l => l.no === '33019').list.find(o => /Wrong Pin/.test(o.address)).id); A.ok(odd.ids.includes(wrong) && odd.ids[0] !== wrong && odd.ids[172] !== wrong); A.match(await y.ring(), /书签排的次序/);
    await y.tap('关闭'); await y.nb.evaluate(() => { nb.s.slow = 1; }); const busy = await y.solve(); A.equal(busy.roads, null); await y.nb.waitForTimeout(500); A.doesNotMatch(await y.ring(), /书签/); await y.tap('关闭');
    const raw = async (ids, extra) => y.nb.evaluate(async ([ids, extra]) => { const box = document.querySelector('#nb-helper'); const mine = await nb.solve(ids, false, extra); const st = __nbHelper.state, o = st.totals; st.totals = []; const n = document.querySelector('#nb-helper'); n.remove(); const plain = await nb.solve(ids, false, extra); document.body.append(box); st.totals = o; const f = r => (Array.isArray(r) ? r.find(q => q.algorithm === 'dfs') : r).sortedOrderIds.join(); return f(mine) === f(plain); }, [ids, extra]);
    const L = await y.nb.evaluate(() => Object.fromEntries(nb.all.map(l => [l.no, l.list.map(o => o.id)])));
    A.equal(await raw(L[33019], { algorithm: 'dfs' }), false, '换起终点时 NB 自己重算，也要用书签的'); A.equal(await raw(L[33019], { algorithm: 'dfs', regionPlan: { mode: 'grid', blocks: [] } }), true); A.equal(await raw(L[33019], { algorithm: 'bfs' }), true); A.equal(await raw([...L[33019], ...L[33025]]), true); A.equal(await raw(L[33019].slice(0, 60)), true); log('对不上的都不动');
  }, again = async () => {
    // 再点一次书签不会包两层
    const z = await night(); await z.nb.evaluate(() => { __nbHelper.version = ''; }); await z.put(); await z.press('33025'); const one = dfs(await z.solve()); A.equal(new Set(one.ids).size, 121); A.equal(await z.nb.evaluate(() => !!Worker.prototype.postMessage.raw.raw), false); log('重装不包两层，一个人跑整条的也行');
  }; await Promise.all([main(), late(), odd1(), again()]);
  A.deepEqual(errs, []); await br.close(); server.close(); log('全过');
})().catch(e => { console.error(e); process.exit(1); });
