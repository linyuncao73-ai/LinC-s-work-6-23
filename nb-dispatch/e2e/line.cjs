/* 一条一条排：在书签面板上点线号，勾线、起点终点、分区图、改区名都在 NB 里弄好；存好的线号段自己记下，直接点下一条。npm run build && node e2e/line.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), ends = JSON.parse(read('src/data/lines.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999, test: true, far: true }, { no: '33025', counts: [121], unscheduled: 999 }, { no: '33026', counts: [60, 72, 71] }];
(async () => {
  await new Promise(r => server.listen(4187, r));
  const br = await chromium.launch(), errs = [], ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
  await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') }); await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(); await site.goto('http://localhost:4187/'); await site.getByText('第一次用这台电脑').click(); const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); await site.close();

  const night = async (name, { english = false, lines = LINES, set = () => {} } = {}) => {
    const nb = await ctx.newPage(); nb.setDefaultTimeout(4000); nb.on('pageerror', e => errs.push(`${name}: ${e.message}`)); nb.on('dialog', d => { errs.push(`${name}: 不该问 ${d.message()}`); d.dismiss(); });
    await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/');
    await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z, e]) => { localStorage.clear(); localStorage.setItem('nbh_v1', JSON.stringify({ lang: e ? 'en' : 'zh', pos: [905, 12] })); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; }, [lines, zones.templates, english]);
    await nb.evaluate(set); await nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href.slice(11)); await ctx.clock.runFor(300);
    const x = {
      nb, ui: (f, o) => nb.locator('#nb-helper').locator(f, o), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), here: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.here')?.innerText || ''),
      card: () => nb.evaluate(() => { const c = document.querySelector('#nb-helper').shadowRoot.querySelector('.card'); return c.hidden ? '' : c.innerText; }), veil: () => nb.evaluate(() => !document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `${name}-${n}.png`) }) : null),
      idle: async () => { for (let i = 0; i < 200; i++) { await ctx.clock.runFor(300); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(`${name} 做太久\n${await x.panel()}`); },
      press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await x.idle(); }, run: ms => ctx.clock.runFor(ms), 
      /** 人点 NB 的按钮。窗口里有同名的，点窗口里的（仿页的地图会挡住窗口，所以不走鼠标） */
      tap: async (t, ms = 700) => { await nb.evaluate(t => { const all = [...document.querySelectorAll('button')].filter(b => b.innerText.trim() === t && !b.disabled && b.getClientRects().length); const b = all.find(b => b.closest('.el-message-box')) || all[0]; if (!b) throw new Error('没有 ' + t); b.click(); }, t); await ctx.clock.runFor(ms); },
      st: () => nb.evaluate(() => ({ n: nb.s.checked.length, session: nb.s.session, draw: nb.s.draw && nb.s.draw.zones.map(z => z.name), from: [...nb.s.from], polys: polys.length })), did: () => nb.evaluate(() => [...new Set(clicks)].filter(c => !c.startsWith('勾 '))), lines: () => nb.evaluate(() => Object.fromEntries(__nbHelper.views().map(l => [l.no, l.rows.map(r => `${r.from}-${r.to}`).join(' ') + (l.notes.length ? ' !' + l.notes.join() : '')]))),
      /** 人在 NB 里点：排单 → 单区域 → 应用「深度优先」 */
      solve: async () => { await x.tap('排单'); await x.tap('开始排单'); await ctx.clock.runFor(900); await nb.evaluate(() => [...document.querySelectorAll('div')].find(d => /^深度优先/.test(d.innerText) && d.querySelector('button')).querySelector('button').click()); await ctx.clock.runFor(1700); },
      /** 人在 NB 里圈区：照仿页自己的分法，圈里漏一单，靠「自动分配未分组」补上 */
      zone: async no => { await x.tap('区域框选'); const k = LINES.find(l => l.no === no).counts.length; for (let z = 1; z <= k; z++) { await x.tap('新建'); await nb.evaluate(([no, z]) => { const l = nb.all.find(a => a.no === no); nb.s.draw.zones.push({ name: `区域 ${z}`, ids: new Set(l.list.filter(o => o.zone === z && nb.s.checked.includes(o.id)).map(o => o.id).slice(z === 1 ? 1 : 0)), edit: null }); }, [no, z]); await ctx.clock.runFor(2600); } },
      store: async () => { await x.tap('确认并入库'); await x.tap('确认并入库', 0); },
    }; return x;
  };
  const near = (v, no, k) => { const e = ends[`${no}-${k}`], [a, b] = v.map(t => t.split(',').map(Number)); A.ok(Math.hypot(a[0] - e.start[0], a[1] - e.start[1]) < 1e-4 && Math.hypot(b[0] - e.end[0], b[1] - e.end[1]) < 1e-4, `${no} 起终点 ${v}`); };

  const all = [
    // ---- 平常的一条：点线号 → 人排、人圈 → 点一下改名 → 人存 → 号段自己记下 → 直接点下一条
    async () => {
      const x = await night('flow'); let p = await x.panel(); A.match(p, /排线：点一条开始\s+33014\s+33018\s+33019\s+33025\s+33026/); await x.shot('1-open');
      await x.ui('button:text-is("33014")').click(); await x.run(1500); A.equal(await x.veil(), true); A.match(await x.card(), /正在准备 33014，先别动 NB/); await x.shot('2-busy'); await x.idle();
      A.equal(await x.veil(), false); A.match(await x.card(), /✓ 33014 勾好了，起点终点也填好了[^]*在 NB 选「深度优先」，点「排单」/); let s = await x.st(); A.equal(s.n, 349); near(s.from, '33014', 3); A.ok(s.polys >= 3, '分区图没画上'); A.match(await x.here(), /正在排 33014\s*349 单[^]*✓ 起点终点填好了[^]*再点「深度优先」那个的「应用此结果」。然后点「区域框选」，圈 3 个区/); await x.shot('3-ready');
      A.deepEqual(await x.did(), ['地图选点']); await x.run(7000); A.equal(await x.card(), ''); // 说完自己收掉
      await x.solve(); await x.tap('区域框选'); await x.run(2600); A.match(await x.here(), /点「新建」，圈第 1 区/); await x.nb.evaluate(() => { nb.s.draw = null; }); await x.zone('33014'); A.match(await x.here(), /还有 1 单没分进区，点「自动分配未分组」/); await x.tap('自动分配未分组'); await x.run(2600);
      A.match(await x.here(), /圈好了 3 个区，点下面改名/); await x.shot('4-zones'); await x.press('改好 3 个区的名字'); A.deepEqual((await x.st()).draw, ['33014-1NB', '33014-2NB', '33014-3NB']); A.match(await x.here(), /✓ 区名改好了。点「确认并入库」，弹窗里再点一次/); await x.shot('5-named');
      await x.nb.evaluate(() => { clicks.length = 0; }); await x.store(); await x.run(1500); A.deepEqual(await x.lines(), {}); await x.run(3000); A.deepEqual(await x.lines(), { 33014: '1-116 117-233 234-349' }); A.match(await x.card(), /✓ 33014 存好了，3 段/); p = await x.panel(); A.match(p, /33014\s*349 单，3 段/); A.equal(await x.here(), ''); A.equal((await x.st()).polys, 0); await x.shot('6-saved');
      A.deepEqual(await x.did(), ['确认并入库']); // 存是人点的，书签一下都没点
      A.deepEqual(await x.nb.evaluate(() => { const l = nb.all.find(a => a.no === '33014'), st = __nbHelper.state; return l.list.filter(o => st.lines['33014'].num.get(o.id) !== o.stop + 1).length; }), 0);
      // 不用自己收，直接点下一条：上一条替人收掉
      await x.press('33018'); s = await x.st(); A.deepEqual([s.n, s.session, s.draw], [302, false, null]); near(s.from, '33018', 2); A.match(await x.here(), /正在排 33018/); await x.shot('7-next');
      // 圈好刚点完存，马上就点下一条：等它一下，号段照样记得住
      await x.solve(); await x.zone('33018'); await x.tap('自动分配未分组'); await x.press('改好 2 个区的名字'); await x.store(); await x.run(300); await x.press('33025'); A.equal((await x.lines())['33018'], '1-143 144-302'); s = await x.st(); A.equal(s.n, 121); near(s.from, '33025', 2);
      // 一个人跑整条线的：不圈区，点「应用路径」就是存
      await x.ui('.here select').selectOption('1'); await x.run(300); A.match(await x.here(), /✓ 起点终点填好了[^]*然后点「应用路径」，看到「已入库」就好了/); await x.solve(); await x.tap('应用路径'); await x.run(4000); A.equal((await x.lines())['33025'], '1-121'); A.match(await x.panel(), /读好 3 条/);
      // 早就排好的：点了直接读号段
      await x.press('33026'); A.equal((await x.lines())['33026'], '1-60 61-132 133-203 !切点是按位置推的，看一眼 NB 地图'); s = await x.st(); A.deepEqual([s.n, s.session], [0, false]); A.match(await x.panel(), /排线：点一条开始\s+33019\s/); await x.nb.close(); log('一条接一条');
    },
    // ---- 地址可疑的：点「不排」就不勾；勾回来也行。人自己把「结束排单并清空」点了，照样记得住
    async () => {
      const x = await night('odd'); await x.press('33019'); A.match(await x.here(), /2 单地址可疑，不该排的点「不排」[^]*TEST ORDER[^]*9 Wrong Pin Rd/); await x.shot('1');
      for (let i = 0; i < 2; i++) { await x.ui('.here .out').nth(i).getByRole('button', { name: '不排' }).click(); await x.run(400); } A.equal((await x.st()).n, 171); await x.ui('.here .out').first().getByRole('button', { name: '照排' }).click(); await x.run(400); A.equal((await x.st()).n, 172); await x.shot('2');
      await x.solve(); await x.zone('33019'); await x.tap('自动分配未分组'); await x.press('改好 2 个区的名字'); await x.store(); await x.run(1200); await x.tap('结束排单并清空'); await x.tap('确定清空'); await x.run(3000); A.match((await x.lines())['33019'], /^1-8\d \d+-172 !还有 1 单没排$/); A.match(await x.panel(), /33019\s*173 单，2 段/); await x.nb.close(); log('可疑地址');
    },
    // ---- 没存就点下一条：不动它，说清楚。书签勾了、人什么都没排，点别的线就换过去
    async () => {
      const x = await night('unsaved'); await x.press('33014'); A.doesNotMatch(await x.panel(), /派司机|读号段/); await x.press('别的功能'); A.match(await x.panel(), /派司机/); await x.press('33018'); let s = await x.st(); A.equal(s.n, 302); near(s.from, '33018', 2);
      await x.solve(); await x.nb.evaluate(() => { clicks.length = 0; }); await x.press('别的功能'); await x.press('33014'); A.match(await x.panel(), /NB 还在排单状态/); s = await x.st(); A.deepEqual([s.n, s.session], [302, true]); A.deepEqual(await x.did(), []);
      await x.zone('33018'); await x.tap('自动分配未分组'); await x.press('33014'); s = await x.st(); A.equal(s.draw.length, 2); A.match(await x.panel(), /NB 还在排单状态/); // 圈了没存，也不动
      // 点了存，又在窗口里点了「再检查一下」：不算存
      await x.tap('确认并入库'); await x.tap('再检查一下'); await x.run(20000); A.deepEqual(await x.lines(), {}); await x.nb.close(); log('没存的不动');
    },
    // ---- NB 存完一直不换号：等不到就只记切点，不拿旧的号去对
    async () => {
      const x = await night('late', { set: () => { nb.s.late = true; } }); await x.press('33014'); await x.solve(); await x.zone('33014'); await x.tap('自动分配未分组'); await x.press('改好 3 个区的名字'); await x.store(); await x.run(17000); const l = await x.lines(); A.match(l['33014'], /^1-116 117-233 234-349/); await x.nb.close(); log('号一直没换');
    },
    // ---- 改分几段：起点终点、分区图跟着换
    async () => {
      const x = await night('k'); await x.press('33014'); await x.ui('.here select').selectOption('4'); await x.run(300); A.match(await x.here(), /点了没填上？/); A.doesNotMatch(await x.here(), /起点终点填好了/); await x.shot('1'); await x.press('填好起点终点'); near((await x.st()).from, '33014', 4); A.match(await x.here(), /✓ 起点终点填好了[^]*圈 4 个区/);
      const n = (await x.st()).polys; await x.ui('.here input[type=checkbox]').click(); await x.run(300); A.ok(n > 0); A.equal((await x.st()).polys, 0); await x.nb.close(); log('改段数');
    },
    // ---- 英文没有漏翻的
    async () => {
      const x = await night('en', { english: true }), zh = async () => ((await x.panel()) + (await x.card())).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? []; A.deepEqual(await zh(), []); await x.press('33014'); A.deepEqual(await zh(), []); await x.shot('1');
      await x.solve(); await x.zone('33014'); A.deepEqual(await zh(), []); await x.tap('自动分配未分组'); await x.run(2600); await x.shot('2'); await x.press('Name the 3 zones'); await x.store(); await x.run(5000); A.match(await x.card(), /✓ 33014 is saved, 3 ranges/); A.deepEqual(await zh(), []); await x.shot('3'); await x.nb.close(); log('英文');
    },
  ];
  const work = async () => { while (all.length) await all.shift()(); }; await Promise.all([work()]);
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('一条一条排跑通');
})().catch(e => { console.error(e); process.exit(1); });
