/* 一条一条排：在书签面板上点线号，勾线、起点终点、圈区、改区名都由书签在 NB 里弄好，该点 NB 的哪个按钮画着圈；存好的线号段自己记下，直接点下一条。npm run build && node e2e/line.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const zones = JSON.parse(read('src/data/zones.json')), ends = JSON.parse(read('src/data/lines.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js'), TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999, test: true, far: true, away: true }, { no: '33025', counts: [121], unscheduled: 999 }, { no: '33026', counts: [60, 72, 71] }];
(async () => {
  await new Promise(r => server.listen(4187, r));
  const br = await chromium.launch(), errs = [], SAVE = '确认并入库';
  // 每一组自己一个窗口：时钟是整个窗口一起拨的，分开才能同时跑
  const room = async () => {
    const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') }); await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort()); return ctx;
  };
  const first = await room(), site = await first.newPage(); await site.goto('http://localhost:4187/'); await site.getByText('第一次用这台电脑').click(); const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); await first.close();

  const night = async (ctx, name, { english = false, lines = LINES, set = () => {}, pos = [905, 12], code = c => c, lost = 0 } = {}) => {
    const nb = await ctx.newPage(); nb.setDefaultTimeout(4000); nb.on('pageerror', e => errs.push(`${name}: ${e.message}`)); nb.on('dialog', d => { errs.push(`${name}: 不该问 ${d.message()}`); d.dismiss(); });
    if (lost) await nb.route(/raw\.githubusercontent\.com.*zones/, r => (lost-- > 0 ? r.abort() : r.fallback())); // 分区图头几次下载不下来
    await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/');
    await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z, e, pos]) => { localStorage.clear(); localStorage.setItem('nbh_v1', JSON.stringify({ lang: e ? 'en' : 'zh', pos })); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; }, [lines, zones.templates, english, pos]);
    await nb.evaluate(set); await nb.evaluate(c => { (0, eval)(c); }, code(decodeURIComponent(href.slice(11)))); await ctx.clock.runFor(300);
    const x = {
      nb, ui: (f, o) => nb.locator('#nb-helper').locator(f, o), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), here: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.here')?.innerText || ''), set: f => nb.evaluate(f),
      card: () => nb.evaluate(() => { const c = document.querySelector('#nb-helper').shadowRoot.querySelector('.card'); return c.hidden ? '' : c.innerText; }), veil: () => nb.evaluate(() => !document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `${name}-${n}.png`) }) : null),
      idle: async () => { for (let i = 0; i < 400; i++) { await ctx.clock.runFor(300); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(`${name} 做太久\n${await x.panel()}`); },
      press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await x.idle(); }, run: ms => ctx.clock.runFor(ms),
      /** 画着圈的是哪个按钮，圈有没有套住它。没画圈就是空的 */
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); if (r.hidden) return ''; const q = r.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2), p = e.getBoundingClientRect(); return p.x >= q.x && p.right <= q.right && p.y >= q.y && p.bottom <= q.bottom ? e.innerText.trim() : `没套住 ${e.tagName} ${e.innerText?.slice(0, 20)}`; }),
      /** 照着圈点：真的用鼠标点圈的中间，点到的要是 t */
      follow: async (t, ms = 700) => { await ctx.clock.runFor(500); (t instanceof RegExp ? A.match : A.equal)(await x.ring(), t, `圈的不是「${t}」\n${await x.here()}`); const q = await nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }); await nb.mouse.click(...q); await ctx.clock.runFor(ms); },
      /** 人自己点 NB 的按钮，不管有没有圈 */
      tap: async (t, ms = 700) => { await nb.evaluate(t => { const all = [...document.querySelectorAll('button')].filter(b => b.innerText.trim() === t && !b.disabled && b.getClientRects().length); const b = all.find(b => b.closest('.el-message-box')) || all[0]; if (!b) throw new Error('没有 ' + t); b.click(); }, t); await ctx.clock.runFor(ms); },
      /** session：用了结果、还没存，或者存好锁着，都算还在排 */
      st: () => nb.evaluate(() => ({ n: nb.s.checked.length, session: nb.s.session || nb.s.route, draw: nb.s.draw && nb.s.draw.zones.map(z => z.name), from: [...nb.s.from], polys: polys.length })), did: () => nb.evaluate(() => [...new Set(clicks)].filter(c => !c.startsWith('勾 '))), clear: () => nb.evaluate(() => { clicks.length = 0; }), lines: () => nb.evaluate(() => Object.fromEntries(__nbHelper.views().map(l => [l.no, l.rows.map(r => `${r.from}-${r.to}`).join(' ') + (l.notes.length ? ' !' + l.notes.join() : '')]))),
      /** NB 里现在圈着几个区。不对就把面板上写的一起打出来 */
      zones: async n => A.equal((await x.st()).draw?.length ?? 0, n, `圈的区数不对\n${await x.panel()}\n${await nb.evaluate(() => __nbHelper.state.diag)}`),
      /** 圈出来的每一区，和照分区图该有的差几单 */
      off: no => nb.evaluate(no => { const l = nb.all.find(a => a.no === no); return nb.s.draw.zones.map((z, i) => l.list.filter(o => (o.zone === i + 1) !== z.ids.has(o.id)).length); }, no),
      /** 人在 NB 里点：排单 → 单区域 → 应用「深度优先」 */
      solve: async () => { await x.follow('排单'); await x.follow('开始排单', 1700); await x.follow('应用此结果', 1700); A.match(await nb.evaluate(() => used), /^深度优先/); },
      /** 人在 NB 里自己圈区：照仿页自己的分法，圈里漏一单，靠「自动分配未分组」补上 */
      zone: async no => { await x.tap('区域框选'); const k = LINES.find(l => l.no === no).counts.length; for (let z = 1; z <= k; z++) { await x.tap('新建'); await nb.evaluate(([no, z]) => { const l = nb.all.find(a => a.no === no); nb.s.draw.zones.push({ name: `区域 ${z}`, ids: new Set(l.list.filter(o => o.zone === z && nb.s.checked.includes(o.id)).map(o => o.id).slice(z === 1 ? 1 : 0)), edit: null }); }, [no, z]); await ctx.clock.runFor(2600); } },
      store: async () => { await x.follow(SAVE); await x.follow(SAVE, 0); },
    }; return x;
  };
  /** 起点终点和存着的平常那两点差不多：同一头，差不到 4 公里。和真的头尾两单对不对得上，在 stray.cjs */
  const near = (v, no, k) => { const e = ends[`${no}-${k}`], [a, b] = v.map(t => t.split(',').map(Number)), km = (p, q) => Math.hypot((p[0] - q[0]) * 111.2, (p[1] - q[1]) * 78.3); A.ok(km(a, e.start) < 4 && km(b, e.end) < 4, `${no} 起终点 ${v}，平常 ${e.start} ${e.end}`); };
  /** 书签自己会点的。「排单」「应用此结果」「应用路径」「确认并入库」不在里面 */
  const OWN = ['区域框选', '新建', '加选', '自动分配未分组'];

  const all = [
    // ---- 平常的一条：点线号 → 照着圈点「排单」「开始排单」「应用此结果」→ 点一下圈好区 → 照着圈点两次存 → 号段自己记下 → 直接点下一条
    async ctx => {
      const x = await night(ctx, 'flow'); let p = await x.panel(); A.match(p, /排线：点一条开始\s+33014\s+33018\s+33019\s+33025\s+33026/); A.equal(await x.ring(), ''); await x.shot('1-open');
      await x.ui('button:text-is("33014")').click(); await x.run(1500); A.equal(await x.veil(), true); A.equal(await x.ring(), ''); A.match(await x.card(), /正在准备 33014，先别动 NB/); await x.shot('2-busy'); await x.idle();
      A.equal(await x.veil(), false); A.match(await x.card(), /✓ 33014 勾好了，起点终点也填好了[^]*接着点 NB 的「排单」，就是画了圈的那个/); let s = await x.st(); A.equal(s.n, 349); near(s.from, '33014', 3); A.ok(s.polys >= 3, '分区图没画上');
      A.match(await x.here(), /正在排 33014\s*349 单[^]*✓\s+勾了 349 单，起点终点填好了\s+2\s+点「排单」→「单区域排单」→「开始排单」，再点「深度优先」那张的「应用此结果」[^]*3\s+圈好 3 个区\s+4\s+看一眼 NB 地图，点「确认并入库」/); A.doesNotMatch(await x.here(), /像飞单/);
      A.deepEqual(await x.did(), ['地图选点']); await x.run(500); A.equal(await x.ring(), '排单'); await x.shot('3-ready'); await x.run(7000); A.equal(await x.card(), ''); // 说完自己收掉
      await x.follow('排单'); await x.run(500); await x.shot('4-mode'); await x.follow('开始排单', 500); A.match(await x.here(), /NB 正在算路线，等一会儿/); A.equal(await x.ring(), ''); await x.run(1200); await x.shot('5-result'); await x.follow('应用此结果', 1700); A.match(await x.nb.evaluate(() => used), /^深度优先/);
      A.equal(await x.ring(), ''); A.match(await x.here(), /✓\s+路线排好了\s+次序是书签排的[^]*3\s+圈好 3 个区\s+书签替你圈、替你改名，不会存/); await x.shot('6-applied'); await x.clear();
      await x.ui('button:text-is("圈好 3 个区")').click(); await x.run(9000); A.equal(await x.veil(), true); A.match(await x.card(), /正在圈 33014：圈第 \d 区（共 3 区）\s+停/); await x.shot('7-drawing'); await x.idle();
      A.deepEqual((await x.st()).draw, ['33014-1NB', '33014-2NB', '33014-3NB']); for (const n of await x.off('33014')) A.ok(n <= 6, `圈错了 ${n} 单`); A.deepEqual((await x.did()).filter(t => !OWN.includes(t)), []); A.match(await x.card(), /✓ 33014 圈好了 3 个区，名字也改好了\s+1 区 1\d\d 单，2 区 1\d\d 单，3 区 1\d\d 单。看一眼 NB 地图，对了就点「确认并入库」，弹窗里再点一次/);
      A.match(await x.here(), /✓\s+圈好了：1 区 1\d\d，2 区 1\d\d，3 区 1\d\d\s+4\s+看一眼 NB 地图/); A.deepEqual(await x.lines(), {}); await x.run(500); await x.shot('8-drawn'); const cut = await x.nb.evaluate(() => { let n = 0; return nb.s.draw.zones.map(z => `${n + 1}-${(n += z.ids.size)}`).join(' '); });
      await x.clear(); await x.follow(SAVE); await x.run(500); await x.shot('9-confirm'); await x.follow(SAVE, 0); await x.run(1500); A.deepEqual(await x.lines(), {}); await x.run(3000); A.deepEqual(await x.lines(), { 33014: cut }); A.match(await x.card(), /✓ 33014 存好了，3 段/); p = await x.panel(); A.match(p, /33014\s*349 单，3 段/); A.equal(await x.here(), ''); A.equal((await x.st()).polys, 0); A.equal(await x.ring(), ''); await x.shot('10-saved');
      A.deepEqual(await x.did(), [SAVE]); // 存是人点的，书签一下都没点
      A.deepEqual(await x.nb.evaluate(() => { const l = nb.all.find(a => a.no === '33014'), st = __nbHelper.state; return l.list.filter(o => st.lines['33014'].num.get(o.id) !== o.stop + 1).length; }), 0);
      // 不用自己收，也不用回面板找：卡片上就有下一条
      A.match(await x.card(), /接着排 33018/); await x.ui('.card button:text-is("接着排 33018")').click(); await x.idle(); s = await x.st(); A.deepEqual([s.n, s.session, s.draw], [302, false, null]); near(s.from, '33018', 2); A.match(await x.here(), /正在排 33018/); await x.shot('11-next'); await x.nb.close(); log('照着圈点，一条接一条');
    },
    // ---- 人自己圈：提示跟着走，名字点一下改好。圈好刚点完存，马上点下一条，号段照样记得住
    async ctx => {
      const x = await night(ctx, 'hand'); await x.press('33014'); await x.solve(); await x.tap('区域框选'); await x.run(2600); A.match(await x.here(), /圈好 3 个区/); await x.set(() => { nb.s.draw = null; }); await x.zone('33014'); A.match(await x.here(), /还有 1 单没分进区，点「自动分配未分组」/); await x.follow('自动分配未分组'); await x.run(2600);
      A.match(await x.here(), /圈了 3 个区。\s*改好 3 个区的名字/); await x.shot('1-zones'); await x.press('改好 3 个区的名字'); A.deepEqual((await x.st()).draw, ['33014-1NB', '33014-2NB', '33014-3NB']); A.match(await x.here(), /4\s+看一眼 NB 地图/); await x.store(); await x.run(4500); A.deepEqual(await x.lines(), { 33014: '1-116 117-233 234-349' });
      await x.press('33018'); await x.solve(); await x.zone('33018'); await x.tap('自动分配未分组'); await x.press('改好 2 个区的名字'); await x.store(); await x.run(300); await x.press('33025'); A.equal((await x.lines())['33018'], '1-143 144-302'); let s = await x.st(); A.equal(s.n, 121); near(s.from, '33025', 2);
      // 一个人跑整条线的：不圈区，点「应用路径」就是存
      await x.ui('.here select').selectOption('1'); await x.run(300); A.match(await x.here(), /3\s+点「应用路径」，看到「已入库」就存好了/); A.doesNotMatch(await x.here(), /圈好/); await x.solve(); await x.follow('应用路径'); await x.run(4000); A.equal((await x.lines())['33025'], '1-121'); A.match(await x.panel(), /读好 3 条/);
      // 早就排好的：点了直接读号段
      await x.press('33026'); A.equal((await x.lines())['33026'], '1-60 61-132 133-203 !切点是按位置推的，看一眼 NB 地图'); s = await x.st(); A.deepEqual([s.n, s.session], [0, false]); A.match(await x.panel(), /排线：点一条开始\s+33019\s/); await x.nb.close(); log('自己圈、整条一个人、早排好的');
    },
    // ---- 测试单、定位到法国的先去掉勾；位置像是错的留着，让人看。勾回来、去掉都行。没勾的不圈进区，存完说还有几单没排
    async ctx => {
      const x = await night(ctx, 'odd'); await x.press('33019'); A.match(await x.card(), /有 3 单先没勾，写在面板上/); A.equal((await x.st()).n, 170); let h = await x.here(); A.match(h, /3 单像飞单，排不排点一下/); for (const w of [/测试单，没勾 N\S+ \| TEST ORDER[^\n]*\s+照排/, /定位到外地去了，没勾 N\S+ \| 7 Rue de Paris[^\n]*\s+照排/, /位置像是错的，没勾 N\S+ \| 9 Wrong Pin Rd[^\n]*\s+照排/]) A.match(h, w); A.match(h, /没勾的不会排进去。这条线派完以后，在「飞单」里排给 Lin/); await x.shot('1');
      const row = t => x.ui('.here .out', { hasText: t }).locator('button'); await row('Wrong Pin').click(); await x.run(400); A.equal((await x.st()).n, 171); await row('TEST').click(); await x.run(400); A.equal((await x.st()).n, 172); h = await x.here(); A.match(h, /测试单 N/); A.match(h, /位置像是错的 N/); await row('TEST').click(); await x.run(400); await x.shot('2');
      await x.solve(); await x.press('圈好 2 个区'); A.match(await x.card(), /圈好了 2 个区/); await x.store(); await x.run(1200); await x.tap('结束排单并清空'); await x.tap('确定清空'); await x.run(3000); A.match((await x.lines())['33019'], /^1-\d\d \d+-171 !还有 2 单没排$/); A.match(await x.panel(), /33019\s*173 单，2 段/); await x.nb.close(); log('可疑地址');
    },
    // ---- 圈歪一次：收掉再来，成了。一直歪：收掉，说清楚，照图自己圈，也能让书签再试
    async ctx => {
      let x = await night(ctx, 'flaky', { set: () => { nb.s.flaky = 1; } }); await x.press('33014'); await x.solve(); await x.clear(); await x.press('圈好 3 个区'); await x.zones(3); for (const n of await x.off('33014')) A.ok(n <= 6); A.deepEqual((await x.did()).filter(t => ![...OWN, '退出框选'].includes(t)), []); A.match(await x.card(), /圈好了 3 个区/); await x.nb.close();
      x = await night(ctx, 'skew', { set: () => { nb.s.skew = 60; } }); await x.press('33014'); await x.solve(); await x.press('圈好 3 个区'); let s = await x.st(); A.deepEqual([s.n, s.session, s.draw], [349, true, null]); A.match(await x.panel(), /圈歪了：1 区应该圈到 \d+ 单，NB 里是 \d+ 单。圈的收掉了，没存。点 NB 的「区域框选」，照地图上画的线自己圈\s*复制出错细节/); A.match(await x.here(), /3\s+点 NB 的「区域框选」，照地图上画的线，按 1、2、3 的次序圈 3 个区\s*让书签再圈一次/); await x.shot('1');
      A.match(await x.nb.evaluate(() => __nbHelper.state.diag), /圈区：1 区 \d+ 框，要 \d+，圈到 \d+；1 区/); await x.follow('区域框选'); await x.run(500); A.equal(await x.ring(), ''); await x.tap('退出框选'); await x.set(() => { nb.s.skew = 0; }); await x.press('让书签再圈一次'); await x.zones(3); await x.nb.close(); log('圈歪了');
    },
    // ---- 名字没改上：圈是对的，留着。半路点「停」：收掉，没存。没用上路线就点：先提醒一次
    async ctx => {
      let x = await night(ctx, 'deaf', { set: () => { nb.s.deaf = true; } }); await x.press('33014'); await x.press('圈好 3 个区'); A.match(await x.panel(), /没看到用上的路线。先点「深度优先」那张的「应用此结果」/); A.equal((await x.st()).draw, null); await x.solve(); await x.press('圈好 3 个区'); await x.zones(3); A.match(await x.panel(), /圈好了，区名没改上。在 NB 里照 1、2、3 的次序改成 33014-1NB 这样/); A.doesNotMatch(await x.panel(), /收掉了/); await x.set(() => { nb.s.deaf = false; nb.s.draw.zones.forEach(z => { z.edit = null; }); }); await x.run(2600); await x.press('改好 3 个区的名字'); A.deepEqual((await x.st()).draw, ['33014-1NB', '33014-2NB', '33014-3NB']); A.match(await x.here(), /4\s+看一眼 NB 地图/); await x.shot('1'); await x.nb.close();
      x = await night(ctx, 'stop'); await x.press('33014'); await x.solve(); await x.clear(); await x.ui('button:text-is("圈好 3 个区")').click(); await x.run(6000); await x.ui('.card button').click(); await x.idle(); let s = await x.st(); A.deepEqual([s.n, s.session, s.draw], [349, true, null]); A.match(await x.panel(), /停了，圈到一半的收掉了，没存/); A.ok(!(await x.did()).includes(SAVE)); A.match(await x.here(), /3\s+圈好 3 个区/); await x.press('圈好 3 个区'); await x.zones(3); await x.nb.close(); log('停、名字没改上');
    },
    // ---- 路网忙：写着「直线估算」，指着「关闭」，不让用。面板挡住要点的按钮，自己让开，记下的位置不变。收起来就不画圈
    async ctx => {
      const x = await night(ctx, 'poor', { set: () => { nb.s.slow = 1; nb.s.geo = true; }, pos: [330, 560] }), at = () => x.nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.box').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }), before = await at();
      const hit = await x.nb.evaluate(() => { const r = [...document.querySelectorAll('button')].find(b => b.innerText === '排单').getBoundingClientRect(); return [r.x, r.y, r.right, r.bottom]; }), over = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]; A.ok(over(before, hit), `这个位置没挡住「排单」 ${before} ${hit}`);
      await x.press('33014'); await x.run(500); A.equal(over(await at(), hit), false); A.equal(await x.ring(), '排单'); await x.shot('1-dodge'); A.deepEqual(await x.nb.evaluate(() => JSON.parse(localStorage.nbh_v1).pos), [330, 560]);
      await x.follow('排单'); await x.follow('开始排单', 1700); await x.run(500); A.equal(await x.ring(), '关闭'); A.match(await x.here(), /写着「直线估算」：NB 的路网正忙，这次的不能用。点「关闭」，等 20 秒再点「排单」/); await x.shot('2-poor'); await x.follow('关闭'); A.deepEqual(await x.nb.evaluate(() => [nb.s.cards, nb.s.geo]), [null, true]); /* 页面上另一个提示也有「关闭」，指的不是它 */ await x.solve(); A.match(await x.here(), /✓\s+路线排好了/);
      await x.press('圈好 3 个区'); await x.run(500); A.equal(await x.ring(), SAVE); await x.press('收起'); await x.run(500); A.equal(await x.ring(), ''); await x.press('展开'); await x.run(500); A.equal(await x.ring(), SAVE); await x.follow(SAVE); await x.follow('再检查一下').catch(() => {}); A.equal(await x.ring(), SAVE); await x.nb.close(); log('路网忙、让开');
    },
    // ---- 没存就点下一条：不动它，说清楚。书签勾了、人什么都没排，点别的线就换过去
    async ctx => {
      const x = await night(ctx, 'unsaved'); await x.press('33014'); A.doesNotMatch(await x.panel(), /派司机|读号段/); await x.press('别的功能'); A.match(await x.panel(), /派司机/); await x.press('33018'); let s = await x.st(); A.equal(s.n, 302); near(s.from, '33018', 2);
      await x.solve(); await x.clear(); await x.press('别的功能'); await x.press('33014'); A.match(await x.panel(), /33018用了排单结果，还没存。圈好区，点「确认并入库」/); s = await x.st(); A.deepEqual([s.n, s.session], [302, true]); A.deepEqual(await x.did(), []);
      await x.zone('33018'); await x.tap('自动分配未分组'); await x.press('33014'); s = await x.st(); A.equal(s.draw.length, 2); A.match(await x.panel(), /33018用了排单结果，还没存/); // 圈了没存，也不动
      // 点了存，又在窗口里点了「再检查一下」：不算存
      await x.tap(SAVE); await x.tap('再检查一下'); await x.run(20000); A.deepEqual(await x.lines(), {}); await x.nb.close(); log('没存的不动');
    },
    // ---- 12/29 起 NB 自己会问「疑似飞单」：圈着「保留全部并继续排单」。停在「多区域独立排单」上，先圈「单区域排单」那张。编号停在「每区从 1 起」，换回「各区域连续」
    async ctx => {
      let x = await night(ctx, 'fly', { set: () => { nb.s.fly = 3; nb.s.multi = true; nb.s.from1 = true; } }); await x.press('33014'); await x.follow('排单'); await x.run(500); A.match(await x.here(), /2\s+NB 觉得有几单离得远，乡下的单常这样。点「保留全部并继续排单」。别点蓝色的「排除」：排除了就不会排进去/); A.equal(await x.card(), ''); /* 人已经点下去了，中间那句「接着点排单」跟着收掉，不盖着 NB 的窗口 */ await x.shot('1'); await x.follow('保留全部并继续排单');
      await x.follow(/单区域排单|现有流程/); await x.shot('2-mode'); await x.follow('开始排单', 1700); A.equal(await x.nb.evaluate(() => !!window.wrong), false); await x.follow('应用此结果', 1700); A.equal((await x.st()).n, 349);
      await x.zone('33014'); A.match(await x.here(), /编号选成了「每区从 1 起」，号段会对不上。点「各区域连续」/); await x.shot('3-numbers'); await x.follow('各区域连续'); await x.follow('自动分配未分组'); await x.run(2600); await x.tap('退出框选'); await x.set(() => { nb.s.from1 = true; });
      await x.press('圈好 3 个区'); await x.zones(3); A.equal(await x.nb.evaluate(() => nb.s.from1), false); await x.store(); await x.run(4500); A.match((await x.lines())['33014'], /^1-1\d\d 1\d\d-2\d\d 2\d\d-349$/); await x.nb.close();
      // 人点了蓝色的「排除」：哪几单没排列出来，能勾回来。排完才勾回来的，说还没排进去；存完也说
      x = await night(ctx, 'out', { set: () => { nb.s.fly = 3; } }); await x.press('33014'); await x.follow('排单'); await x.tap('排除 3 单并继续排单'); await x.tap('取消'); A.equal((await x.st()).n, 346); let h = await x.here(); A.match(h, /3 单像飞单，排不排点一下/); A.equal(h.match(/没勾 N26\S+ \| \d+ Main St/g).length, 3); await x.shot('4-out');
      await x.ui('.here .out button').first().click(); await x.run(400); A.equal((await x.st()).n, 347); A.match(await x.here(), /2 单像飞单/); await x.set(() => { nb.s.fly = 0; }); await x.solve(); for (let i = 0; i < 2; i++) await x.nb.evaluate(() => { const l = nb.all.find(a => a.no === '33014').list; nb.s.checked = [...nb.s.checked, l.find(o => !nb.s.checked.includes(o.id)).id]; });
      await x.run(2600); A.match(await x.here(), /有 2 单勾着，没排进这条路线。要排进去，就再点一次「排单」/); await x.press('圈好 3 个区'); await x.zones(3); await x.store(); await x.run(4500); A.match((await x.lines())['33014'], /-347 !还有 2 单没排$/); await x.nb.close(); log('疑似飞单、多区域、每区从 1 起');
    },
    // ---- 存好以后在 NB 里派了一区：NB 自己解锁，勾和区都还留着。不能又叫人去存，点下一条就替人收掉。人又改了圈，就是还没存，不动它。人停在「司机」那边点线号：先切回来再看
    async ctx => {
      const x = await night(ctx, 'given'), give = async i => { await x.set(new Function(`nb.s.give = [...nb.s.draw.zones[${i}].ids]; nb.s.sel = '9000${i}'; nb.s.dialog = '派单';`)); await x.tap('确认派单'); await x.run(3500); };
      await x.press('33014'); await x.solve(); await x.press('圈好 3 个区'); await x.store(); await x.run(4500); await give(0); let s = await x.st(); A.deepEqual([s.n, s.session, s.draw?.length], [349, false, 3]); A.equal(await x.here(), ''); A.equal(await x.ring(), ''); await x.shot('1');
      await x.press('33018'); s = await x.st(); A.deepEqual([s.n, s.session, s.draw], [302, false, null]); await x.solve(); await x.press('别的功能'); await x.set(() => { nb.s.tab = '司机'; }); await x.run(3000); await x.press('33019'); A.match(await x.panel(), /33018用了排单结果，还没存/); s = await x.st(); A.deepEqual([s.n, s.session], [302, true]); A.equal(await x.nb.evaluate(() => nb.s.tab), '区域');
      await x.press('圈好 2 个区'); await x.store(); await x.run(4500); await give(1); await x.set(() => { nb.s.draw.zones.pop(); }); await x.run(3000); A.match(await x.here(), /正在排 33018/); await x.press('33025'); A.match(await x.panel(), /「区域框选」还开着/); A.equal((await x.st()).draw.length, 1);
      // 整条一个人：存好就在 NB 里派掉，没圈区。勾着的都派完了，照样替人收掉
      await x.tap('退出框选'); await x.tap('清空'); await x.press('33025'); await x.ui('.here select').selectOption('1'); await x.run(300); await x.solve(); await x.follow('应用路径'); await x.run(4000); await x.nb.locator('.bottom-bar__assign-btn').click(); await x.run(300); await x.set(() => { nb.s.sel = '90008'; __nbHelper.state.lines = {}; }); await x.tap('确认派单'); await x.run(3000); A.equal((await x.st()).n, 121); await x.press('33019'); A.match(await x.here(), /正在排 33019/); await x.nb.close(); log('存好又派了、停在「司机」');
    },
    // ---- NB 存完一直不换号：等不到就只记切点，不拿旧的号去对
    async ctx => {
      const x = await night(ctx, 'late', { set: () => { nb.s.late = true; } }); await x.press('33014'); await x.solve(); await x.zone('33014'); await x.tap('自动分配未分组'); await x.press('改好 3 个区的名字'); await x.store(); await x.run(17000); const l = await x.lines(); A.match(l['33014'], /^1-116 117-233 234-349/); await x.nb.close(); log('号一直没换');
    },
    // ---- 改分几段：起点终点、分区图跟着换
    async ctx => {
      const x = await night(ctx, 'k'); await x.press('33014'); await x.ui('.here select').selectOption('4'); await x.run(700); A.match(await x.here(), /1\s+填好起点终点\s+2\s+点「排单」[^]*圈好 4 个区/); A.equal(await x.ring(), ''); await x.shot('1'); await x.press('填好起点终点'); near((await x.st()).from, '33014', 4); A.match(await x.here(), /✓\s+勾了 349 单，起点终点填好了/); await x.run(500); A.equal(await x.ring(), '排单');
      const n = (await x.st()).polys; await x.ui('.here label input[type=checkbox]').last().click(); await x.run(300); A.ok(n > 0); A.equal((await x.st()).polys, 0); await x.solve(); await x.press('圈好 4 个区'); A.deepEqual((await x.st()).draw, [1, 2, 3, 4].map(z => `33014-${z}NB`)); await x.nb.close(); log('改段数');
    },
    // ---- 新加的线没有现成的起点终点：叫人自己定，定了才算填好。分区图没下载下来：过半分钟自己再试
    async ctx => {
      const x = await night(ctx, 'new', { lost: 3, code: c => { const t = c.replace(/"33025-\d":\[[^\]]*\],?/g, ''); A.notEqual(t, c); return t; } }); await x.press('33025'); A.match(await x.panel(), /这条线没有现成的起点终点，自己定/); await x.run(500); A.match(await x.here(), /1\s+在 NB 里定起点、终点/); A.equal(await x.ring(), ''); await x.shot('1');
      await x.set(() => { nb.s.from = ['45.3, -75.7', '45.4, -75.6']; }); await x.run(3000); A.match(await x.here(), /✓\s+勾了 121 单，起点终点填好了/); A.equal(await x.ring(), '排单'); await x.press('别的功能'); await x.press('33014'); A.match(await x.here(), /3\s+点 NB 的「区域框选」/); await x.run(33000); await x.solve(); await x.press('圈好 3 个区'); await x.zones(3); await x.nb.close(); log('新的线、分区图晚到');
    },
    // ---- 英文没有漏翻的
    async ctx => {
      const x = await night(ctx, 'en', { english: true }), zh = async () => ((await x.panel()) + (await x.card()) + (await x.nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.ring').innerText))).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? []; A.deepEqual(await zh(), []); await x.press('33019'); A.deepEqual(await zh(), []); await x.run(500); A.deepEqual(await zh(), []); await x.shot('1');
      await x.solve(); await x.ui('button:text-is("Draw the 2 zones")').click(); await x.run(9000); A.deepEqual(await zh(), []); await x.shot('2'); await x.idle(); A.deepEqual(await zh(), []); await x.shot('3'); A.match(await x.card(), /✓ 2 zones drawn and named for 33019/); await x.store(); await x.run(5000); A.match(await x.card(), /✓ 33019 is saved, 2 ranges/); A.deepEqual(await zh(), []);
      await x.press('33014'); await x.solve(); await x.zone('33014'); A.deepEqual(await zh(), []); await x.follow('自动分配未分组'); await x.run(2600); A.deepEqual(await zh(), []); await x.press('Name the 3 zones'); A.deepEqual(await zh(), []); await x.nb.close(); log('英文');
    },
    // ---- 最后一条存好了：说都排好了，不再指下一条
    async ctx => {
      const x = await night(ctx, 'last', { lines: LINES.slice(1, 2) }); await x.press('33018'); await x.solve(); await x.ui('button:text-is("圈好 2 个区")').click(); await x.idle(); await x.store(); await x.run(5000); A.match(await x.card(), /✓ 33018 存好了，2 段[^]*这批都排好了，可以派司机了/); A.doesNotMatch(await x.card(), /接着排/); await x.shot('1'); await x.nb.close(); log('排完最后一条');
    },
    // ---- 派过一段、又进来 40 单：NB 勾整条线会带上派掉的（12/31 起），书签只留新单。读过一遍，马上再读，不会又刷新一次 NB
    async ctx => {
      const x = await night(ctx, 'more', { lines: [{ no: '33014', counts: [116, 117, 116], far: true }, { no: '33026', counts: [60, 72, 71] }], set: () => { nb.assign('33014', 1, 349, '90008'); nb.grow('33014', 40); nb.assign('33026', 1, 60, '90001'); nb.reopen(); } });
      const count = t => x.nb.evaluate(t => clicks.filter(c => c === t).length, t), press = async no => { await x.nb.evaluate(no => { __nbHelper.read(no); }, no); await x.idle(); };
      await press('33026'); const n = await count('刷新'); await press('33026'); await press('33026'); A.equal(await count('刷新'), n, '刚读过又去刷新'); let p = await x.panel(); await x.shot('0'); A.match(p, /33026\s*203 单，已派 60 单[^]*1-60 90001\s*61-132\s*133-203/); A.doesNotMatch(p, /地址可疑/); // 派掉的单不再说地址可疑
      await x.press('33014'); let s = await x.st(); await x.shot('1'); A.equal(s.n, 40, await x.panel()); A.ok(await x.nb.evaluate(() => nb.s.checked.every(i => !nb.real.has(i)))); A.match(await x.here(), /勾了 40 单/);
      await x.follow('排单'); await x.follow('开始排单', 1700); await x.follow('应用此结果', 1700); A.equal(await x.nb.evaluate(() => nb.s.ids.length), 40); await x.ui('button:text-is("圈好 3 个区")').click(); await x.idle(); await x.store(); await x.run(9000); await x.shot('2'); A.match(await x.card(), /✓ 33014 新排的 40 单存好了[^]*直接在 NB 里派/); for (const i of [0, 1]) { if (i) await press('33014'); p = await x.panel(); await x.shot(`3-${i}`); A.match(p, /33014[^]*派掉一部分以后又重排过/); } log('派过以后又进来新单');
    },
  ];
  const only = process.env.ONLY; if (only) all.splice(0, all.length, ...only.split(',').map(i => all[+i]));
  const work = async () => { const ctx = await room(); while (all.length) await all.shift()(ctx); await ctx.close(); }; await Promise.all([work(), work()]);
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('一条一条排跑通');
})().catch(e => { console.error(e); process.exit(1); });
