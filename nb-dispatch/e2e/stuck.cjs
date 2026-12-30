/* 不会卡住：NB 正在换批次、一直加载、同步不上的时候点书签，都要放得了手，不用刷新整页。npm run build && node e2e/stuck.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159] }];
(async () => {
  const br = await chromium.launch(), errs = [];
  const site = await br.newPage(); await site.route('**/*', r => { const u = new URL(r.request().url()), f = path.join(root, 'dist', u.pathname === '/' ? 'index.html' : u.pathname.slice(1)); return u.host === 'site.test' && fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.abort(); });
  await site.goto('https://site.test/'); await site.getByText('第一次用这台电脑').click(); const code = decodeURIComponent((await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href')).slice(11)); await site.close();
  const open = async (name, set = () => {}) => {
    const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') }); await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
    const nb = await ctx.newPage(); nb.setDefaultTimeout(4000); nb.on('pageerror', e => errs.push(`${name}: ${e.message}`)); await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' })); await nb.goto('https://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock });
    await nb.evaluate(([l, z]) => { startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.whole = true; }, [LINES, zones.templates]); await nb.evaluate(set); await nb.evaluate(c => { (0, eval)(c); }, code); await ctx.clock.runFor(600);
    const root = f => nb.evaluate(f), x = {
      nb, run: ms => ctx.clock.runFor(ms), set: f => nb.evaluate(f), clicks: t => nb.evaluate(t => clicks.filter(c => c === t).length, t), panel: () => root(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), card: () => root(() => { const c = document.querySelector('#nb-helper').shadowRoot.querySelector('.card'); return c.hidden ? '' : c.innerText; }),
      /** 忙不忙、NB 有没有被盖着 */
      st: () => root(() => [!!__nbHelper.state.busy, !document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden]),
      press: t => nb.locator('#nb-helper').locator(`.box button:text-is("${t}")`).first().click(), stop: () => nb.locator('#nb-helper').locator('.card button:text-is("停")').click(), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `stuck-${name}-${n}.png`) }) : null),
      /** 几秒以后不忙了 */
      free: async max => { for (let t = 0; t <= max; t += 1000) { const [b, v] = await x.st(); if (!b && !v) return t; await x.run(1000); } throw new Error(`${name}：${max / 1000} 秒还没放手\n${await x.card()}\n${await x.panel()}`); },
      /** 放手以后照样能用 */
      works: async () => { await x.press('33014'); A.ok(await x.free(40000) > 0); A.match(await x.panel(), /勾了 349 单，起点终点填好了/); },
    }; return x;
  };
  const all = [
    // 点的那一下，NB 正好在换批次：以前「先别动 NB」一直盖着，只能刷新整页
    async () => { const x = await open('switch'); await x.press('33014'); await x.free(30000); await x.set(() => { window.was = nb.s.sub; nb.s.sub = ''; }); await x.run(100); await x.press('圈好 3 个区'); await x.run(500); await x.set(() => { nb.s.sub = was; }); await x.free(20000); await x.run(3000); A.match(await x.panel(), /正在排 33014/); await x.press('圈好 3 个区'); await x.free(20000); A.match(await x.panel(), /没看到用上的路线/); log('换批次'); },
    // 批次里没有渥太华的单：放手，说清楚
    async () => { const x = await open('none'); await x.press('33014'); await x.free(30000); await x.set(() => { nb.s.sub = ''; }); await x.run(100); await x.press('圈好 3 个区'); await x.free(30000); A.match(await x.panel(), /没有渥太华（YOW）的单/); log('没有渥太华'); },
    // NB 一直在加载：说在等它；20 秒还没好，教人点「停」；点了马上放手
    async () => { const x = await open('stop', () => { nb.s.sync = 'syncing'; }); await x.press('33014'); await x.run(1500); A.match(await x.card(), /NB 还在加载，等它一下\s*停/); A.equal(await x.clicks('刷新'), 0); await x.run(21000); A.match(await x.card(), /NB 有点慢。再等等，或者点「停」/); await x.shot('1'); await x.stop(); A.ok(await x.free(5000) <= 4000); A.match(await x.panel(), /停了/); await x.set(() => { nb.s.sync = ''; }); await x.works(); log('点停'); },
    // 不点「停」，半分钟也自己放手。整页盖着「正在加载路线…」也算在加载
    async () => { const x = await open('cover', () => { nb.s.cover = true; }); await x.press('33014'); const t = await x.free(40000); A.ok(t >= 28000 && t <= 34000, `${t}`); A.match(await x.panel(), /NB 一直在加载。等它好了再点/); await x.set(() => { nb.s.cover = false; }); await x.works(); log('一直加载'); },
    // NB 写着「后台数据有更新」「同步失败」：手上没活，替人刷新再做，不用刷新整页
    async () => { for (const how of ['conflict', 'error']) { const x = await open(how, how === 'conflict' ? () => { nb.s.sync = 'conflict'; } : () => { nb.s.sync = 'error'; }); await x.run(2600); A.match(await x.panel(), /NB 上的是旧数据。点下面任何一个按钮，书签会先替你刷新/); await x.works(); A.equal(await x.clicks('刷新'), 1); A.doesNotMatch(await x.panel(), /旧数据/); if (how === 'error') continue;
      await x.set(() => { nb.s.sync = 'conflict'; }); await x.run(3000); A.match(await x.panel(), /NB 说后台数据有更新。先把这条做完、存好/); A.equal(await x.clicks('刷新'), 1); } log('旧数据'); },
    // 不管什么原因，忙着的字一直不动，两分多钟也一定放手
    async () => { const x = await open('watch'); await x.set(() => { __nbHelper.state.busy = '假装卡住了'; }); await x.press('EN'); await x.press('中文'); A.deepEqual(await x.st(), [true, true]); const t = await x.free(170000); A.ok(t > 100000, `${t}`); A.match(await x.panel(), /NB 没反应，先放手了/); await x.works(); log('看门的'); },
  ];
  await Promise.all([0, 1, 2].map(async () => { while (all.length) await all.shift()(); })); A.deepEqual(errs, []); console.log('不会卡住跑通'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
