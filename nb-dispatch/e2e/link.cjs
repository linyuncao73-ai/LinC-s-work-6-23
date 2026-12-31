/* 网站和 NB 直接连着：两个标签页，真网址（请求都拦下来换成本机的）。npm run build && node e2e/link.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NB = 'https://manage.neighbourexpress.com', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999 }, { no: '33026', counts: [60, 72, 71], unscheduled: 999 }];
(async () => {
  const errs = [], names = { '90008': 'Ben', '90004': 'Alain', '90020': 'Hamal' };
  /** 一台电脑：网站和 NB 各开各的标签页，时钟是假的。一种情况一个浏览器：剪贴板是整个浏览器共用的 */
  const desk = async (name, { lines = LINES, english = false, coop = false, set = '' } = {}) => {
    const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    await ctx.route(`${SITE}**`, r => { const p = decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]), f = path.join(root, 'dist', p || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const boot = `startMock({ lines: ${JSON.stringify(lines)}, zones: ${JSON.stringify(zones.templates)}, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.names = ${JSON.stringify(names)}; ${set}`;
    await ctx.route(`${NB}/**`, r => { const u = new URL(r.request().url()); return u.pathname === '/' ? r.fulfill({ contentType: 'text/html', headers: coop ? { 'cross-origin-opener-policy': 'same-origin' } : {}, body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div><script src=/vue.js></script><script src=/mock.js></script><script src=/boot.js></script>' }) : u.pathname in { '/vue.js': 1, '/mock.js': 1, '/boot.js': 1 } ? r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: { '/vue.js': vue, '/mock.js': mock, '/boot.js': boot }[u.pathname] }) : r.fulfill({ status: 404, body: '' }); });
    ctx.on('page', g => { g.setDefaultTimeout(5000); g.on('pageerror', e => errs.push(`${name}: ${e.message}`)); g.on('dialog', d => { errs.push(`${name}: 不该问 ${d.message()}`); d.dismiss(); }); });
    if (english) await ctx.addInitScript(() => { if (location.protocol !== 'https:') return; if (location.host.includes('github')) localStorage.setItem('nb_lang', 'en'); else localStorage.setItem('nbh_v1', JSON.stringify({ lang: 'en', pos: [905, 12] })); }); else await ctx.addInitScript(() => { if (location.host.includes('neighbour')) localStorage.setItem('nbh_v1', localStorage.getItem('nbh_v1') || JSON.stringify({ lang: 'zh', pos: [905, 12] })); });
    const x = {
      ctx, close: () => br.close(), href: '', openSite: async () => { const g = await ctx.newPage(); await g.goto(SITE); return g; }, openNb: async () => { const g = await ctx.newPage(); await g.goto(`${NB}/#/m-basic/planning/index`); return g; },
      /** 时钟往前走。消息是真的在两页之间传，所以一小步一小步走，每步让两页都喘口气 */
      run: async (ms, step = 500) => { for (let n = 0; n < ms; n += step) { await ctx.clock.runFor(step); for (const g of ctx.pages()) await g.evaluate(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })).catch(() => {}); } },
      mark: async (g, code = x.href) => { await g.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, code.slice(11)); await x.run(3000); },
      /** 点了会开新标签页的按钮 */
      pop: async f => { const p = ctx.waitForEvent('page'); await f(); const g = await p; await g.waitForLoadState(); await g.waitForURL(/^https/); await g.waitForLoadState(); return g; },
      shot: (g, n, o = {}) => (shots ? g.screenshot({ path: path.join(shots, `${name}-${n}.png`), ...o }) : null),
    };
    return x;
  };
  const say = g => g.evaluate(() => document.querySelector('section[aria-label="和 NB 的连接"],section[aria-label="Link to NB"]')?.innerText.replace(/\s+/g, ' ') ?? ''), body = async g => (await g.innerText('body')).replace(/[ \t]+/g, ' ');
  const board = g => g.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_routes') || '[]').map(r => [r.routeNum, r.orderVolume, r.nbRange || '', r.nbAssigned || ''].join(' '))), nav = (g, n) => g.locator('header nav').getByRole('button', { name: n, exact: true }).click();
  /** NB 那一页上的动作，和 line.cjs 一样 */
  const hands = (x, nb) => {
    const h = {
      ui: (f, o) => nb.locator('#nb-helper').locator(f, o), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), here: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.here')?.innerText || ''),
      /** 圈套着哪个按钮，没画就是空 */
      ring: () => nb.evaluate(() => { const r = document.querySelector('#nb-helper').shadowRoot.querySelector('.ring'); if (r.hidden) return ''; const q = r.getBoundingClientRect(), e = document.elementFromPoint(q.x + q.width / 2, q.y + q.height / 2), p = e.getBoundingClientRect(); return p.x >= q.x && p.right <= q.right && p.y >= q.y && p.bottom <= q.bottom ? e.innerText.trim() : `没套住 ${e.tagName} ${e.innerText?.slice(0, 20)}`; }),
      idle: async () => { for (let i = 0; i < 200; i++) { await x.run(300, 300); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(`做太久\n${await h.panel()}`); },
      press: async t => { await h.ui(`button:text-is("${t}")`).first().click(); await h.idle(); },
      tap: async (t, ms = 700) => { await nb.evaluate(t => { const all = [...document.querySelectorAll('button,.bottom-bar__assign-btn')].filter(b => b.innerText.trim() === t && !b.disabled && b.getClientRects().length), b = all.find(b => b.closest('.el-message-box,.el-dialog')) || all[0]; if (!b) throw new Error('没有 ' + t); b.click(); }, t); if (ms) await x.run(ms, 350); },
      solve: async () => { await h.tap('排单'); await h.tap('开始排单'); await x.run(900, 300); await nb.evaluate(() => [...document.querySelectorAll('div')].find(d => /^深度优先/.test(d.innerText) && d.querySelector('button')).querySelector('button').click()); await x.run(1700); },
      zone: async no => { await h.tap('区域框选'); const k = LINES.find(l => l.no === no).counts.length; for (let z = 1; z <= k; z++) { await h.tap('新建'); await nb.evaluate(([no, z]) => { const l = nb.all.find(a => a.no === no); nb.s.draw.zones.push({ name: `区域 ${z}`, ids: new Set(l.list.filter(o => o.zone === z && nb.s.checked.includes(o.id)).map(o => o.id)), edit: null }); }, [no, z]); await x.run(350, 350); } await x.run(2600); },
      store: async () => { await h.tap('确认并入库'); await h.tap('确认并入库', 0); await x.run(4500); },
      line: async (no, k) => { await h.press(no); await h.solve(); await h.zone(no); await h.press(`改好 ${k} 个区的名字`); await h.store(); },
      /** 点「选中」以后照人的样子派出去：点「分配司机」，号和人自己填好，看一眼再点「确认派单」 */
      assign: async (id, k) => { await x.run(500); A.equal(await h.ring(), '分配司机'); await h.tap('分配司机', 0); await x.run(2500); A.equal(await nb.evaluate(() => nb.s.sel), id); A.match(await h.panel(), new RegExp(`✓ 填好了：${id} [^。]+。\\s*窗口里写着 ${k} 单，就点「确认派单」`)); A.equal(await h.ring(), '确认派单'); await h.tap('确认派单'); await x.run(4000); /* 2.5 秒看一次结果，0.4 秒换一次圈，再加 NB 自己的时间 */ A.equal(await h.ring(), ''); },
    }; return h;
  };

  /** 书签的链接，从网站上取 */
  const book = async x => { const g = await x.openSite(); await g.getByText('第一次用这台电脑').click(); const href = await g.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); await g.close(); return href; };

  const all = [
    // ---- 平常的一晚：从网站打开 NB → 点书签 → 单量自己过来 → 存一条、号段过来一条 → 派单表自己进面板 → 派好了网站也知道。一次都没复制
    async () => {
      const x = await desk('night'), site = await x.openSite(); A.match(await say(site), /在 NB 选好批次，点书签「NB 排线助手」[^]*打开 NB/); await x.shot(site, '01-home', { fullPage: true });
      x.href = await book(x);
      const nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); A.match(nb.url(), /^https:\/\/manage\.neighbourexpress\.com\/#\/m-basic\/planning\/index$/); A.match(await say(site), /NB 打开了。选好批次，点书签/);
      await site.evaluate(() => navigator.clipboard.writeText('没动过剪贴板'));
      await x.mark(nb); await x.run(6000); A.match(await h.panel(), /✓ 连着排线网站/); A.match(await say(site), /✓ 连着 NB 单量到了：4 条线，1027 单/); A.deepEqual((await board(site)).map(r => r.split(' ')[0]), ['33014-3-1', '33014-3-2', '33014-3-3', '33018-2-1', '33018-2-2', '33019-2-1', '33019-2-2', '33026-3-1', '33026-3-2', '33026-3-3']);
      await x.shot(site, '02-volumes'); await x.shot(nb, '03-linked'); log('单量自己过来');
      await h.line('33014', 3); A.match(await say(site), /33014 的号段填好了/); A.deepEqual((await board(site)).slice(0, 3), ['33014-3-1 116 1-116 ', '33014-3-2 117 117-233 ', '33014-3-3 116 234-349 ']); A.match(await h.panel(), /网站：33014 的号段填好了/);
      await h.line('33018', 2); A.deepEqual((await board(site)).slice(3, 5), ['33018-2-1 143 1-143 ', '33018-2-2 159 144-302 ']); await x.shot(site, '04-ranges'); await nav(site, '2 NB 排单'); await x.shot(site, '05-page2', { fullPage: true }); log('号段自己过来');
      A.match(await h.panel(), /派司机[^]*33014[^]*1-116/); await x.shot(nb, '06-jobs'); A.equal(await site.evaluate(() => navigator.clipboard.readText()), '没动过剪贴板');
      A.match(await h.panel(), /33018 建议派给[^]*1 区 1-143[^]*2 区 144-302[^]*派司机[^]*33014 1-116/); await h.ui('.job:has-text("33014 1-116") button').click(); await x.run(9000); A.equal(await nb.evaluate(() => nb.s.checked.length), 116); await h.assign('90008', 116); await x.shot(nb, '06b-assigned'); A.match((await board(site))[0], /^33014-3-1 116 1-116 90008$/); A.match(await say(site), /派好的几段记下了/); log('派好了网站也知道');
      A.equal(x.ctx.pages().length, 2);
      // 两边来回切，不会开出第三页
      await nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelectorAll('button').forEach(b => { if (b.innerText === '看网站') b.click(); })); await x.run(600); await site.getByRole('button', { name: '去 NB', exact: true }).click(); await x.run(600); A.equal(x.ctx.pages().length, 2); A.match(nb.url(), /planning\/index$/); A.match(await h.panel(), /✓ 连着排线网站/);
      // 网站上换了人：没派的那段跟着换；休息的收掉
      const jobs = () => nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.id} ${j.state || ''}`.trim())), had = await jobs(); A.equal(had.length, 5, had.join('\n'));
      // 网站刷新，自己接上；NB 刷新，要再点一下书签
      await site.reload(); await x.run(6000); A.match(await say(site), /✓ 连着 NB/); A.equal((await board(site)).length, 10); await nb.reload(); await x.run(12000); A.match(await say(site), /和 NB 断开了[^]*在? ?到? ?NB 再点一下书签/); await x.shot(site, '07-lost'); await x.mark(nb); await x.run(6000); A.match(await say(site), /✓ 连着 NB/); A.equal((await board(site))[0], '33014-3-1 116 1-116 90008'); log('刷新后接得上');
      await x.close();
    },
    // ---- NB 先开着：书签面板上点「连上排线网站」。早开着的那页网站写明连着的是另一页，表两页一样
    async () => {
      const x = await desk('from-nb'); x.href = await book(x); const old = await x.openSite(), nb = await x.openNb(), h = hands(x, nb); await x.mark(nb); await x.run(4000); A.match(await h.panel(), /连上排线网站\s*连上以后，单量、号段、派单表自己过去/); A.match(await say(old), /在 NB 选好批次/);
      const site = await x.pop(() => h.ui('button:text-is("连上排线网站")').click()); A.equal(site.url(), SITE); await x.run(6000); A.match(await h.panel(), /✓ 连着排线网站/); A.match(await say(site), /✓ 连着 NB 单量到了：4 条线，1027 单/); A.match(await say(old), /网站开了两页，连着的是另一页/); A.equal((await board(old)).length, 10); await x.shot(old, '1-other');
      A.match(await body(old), /1027 单/); await h.line('33014', 3); A.match(await body(old), /1-116/); A.equal(x.ctx.pages().length, 3);
      // 在没连着的那页改司机：连着的这页、NB 的派单表都跟着换
      await old.getByLabel('33014-1NB 谁跑', { exact: true }).selectOption({ label: 'Hamal 90020' }); await x.run(3000); A.equal(await site.getByLabel('33014-1NB 谁跑', { exact: true }).locator('option:checked').innerText(), 'Hamal 90020'); A.match(await h.panel(), /33014 建议派给[^]*1 区 1-116 116\s+90020 Hamal/); await site.getByLabel('33014-1NB 谁跑', { exact: true }).selectOption({ label: 'Ben 90008' }); await x.run(3000); A.equal(await old.getByLabel('33014-1NB 谁跑', { exact: true }).locator('option:checked').innerText(), 'Ben 90008');
      // 连着的是旧书签：照样连着，网站叫人换上新的。换好了就不说了
      const was = 'javascript:' + encodeURIComponent(decodeURIComponent(x.href.slice(11)).replace(/VER="[^"]+"/, 'VER="12-29b"')); await x.mark(nb, was); await x.run(4000); A.match(await say(site), /✓ 连着 NB 书签是旧的（12-29b）。NB 12\/29 改版了[^]*换上新书签\s*去 NB/); await x.shot(site, '2-old-bookmark'); await x.mark(nb); await x.run(4000); A.doesNotMatch(await say(site), /书签是旧的|换上新书签/);
      // 连着的那页关了，剩下这页接不上（浏览器不让），写清楚；面板上再点一次就好
      await site.close(); await x.run(20000); A.match(await say(old), /在 NB 选好批次/); A.match(await h.panel(), /连上排线网站/); await x.close(); log('从 NB 这边连');
    },
    // ---- 昨天的表还在：NB 换到今天的批次，自己换表，能换回来；NB 停在别的批次，什么都不动；在那边读了号段，问要不要换
    async () => {
      const x = await desk('days'); x.href = await book(x); const site = await x.openSite(); await site.evaluate(() => navigator.clipboard.writeText('NB单量\tTHIRD202612221200\t书签 12-27\n33014\t300\n33018\t200')); await site.bringToFront(); await site.locator('h1,h2').first().click(); await site.keyboard.press('Control+V'); await site.getByRole('button', { name: /生成排线|就用|Build|用这些/ }).first().click().catch(() => {});
      await x.run(1000); A.match(await body(site), /这张表是 12\/23\/2026 的班，现在该排 12\/24\/2026 的了/); const nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); await x.mark(nb); await x.run(6000);
      A.match(await say(site), /✓ 连着 NB 单量到了[^]*NB 换到了 12\/24\/2026 的班，这里也换好了。\s*换回 12\/23\/2026 的/); A.equal((await board(site)).length, 10); await x.shot(site, '1-switched'); await site.getByRole('button', { name: '换回 12/23/2026 的' }).click(); await x.run(3000); A.match((await board(site))[0], /^33014-3-1 93 /); await x.run(6000);
      // 换回去了就不再抢着换，写着能换过来
      A.match((await board(site))[0], /^33014-3-1 93 /); A.match(await say(site), /NB 开着的是 12\/24\/2026 的班，这张表是 12\/23\/2026 的。\s*开始排 12\/24\/2026/); A.match(await h.panel(), /网站上要你点一下：NB 开着的是 12\/24\/2026 的班/); await x.shot(site, '2-ask'); await site.getByRole('button', { name: '开始排 12/24/2026' }).last().click(); await x.run(3000); A.equal((await board(site)).length, 10);
      // NB 换去看昨天的批次：今天的表不动
      const same = await board(site); await nb.evaluate(() => nb.swap('THIRD202612221200', 'YOWSBT20261222003')); await x.run(12000); A.deepEqual(await board(site), same); A.match(await say(site), /NB 开着的是 12\/23\/2026 的班，和这张表不是一批，这张没动/); A.match(await h.panel(), /网站上那张表是 THIRD202612231200，和 NB 开着的不是一批/); A.doesNotMatch(await h.panel(), /网站上要你点一下/); await x.shot(site, '3-apart');
      await nb.evaluate(() => nb.schedule('33026')); await h.press('33026'); await x.run(6000); A.deepEqual(await board(site), same); A.match(await say(site), /NB 送来的是 12\/23\/2026 的班，这张表是 12\/24\/2026 的。要换过去吗？\s*换成 12\/23\/2026 的班\s*不换/); A.match(await h.panel(), /网站上要你点一下：NB 送来的是 12\/23\/2026 的班/); await x.shot(site, '4-held');
      await site.getByRole('button', { name: '不换' }).click(); await x.run(6000); A.deepEqual(await board(site), same); A.match(await h.panel(), /网站：没换，网站上还是原来那张表/); A.doesNotMatch(await say(site), /要换过去吗/);
      await h.ui('button:text-is("重读")').first().click(); await h.idle(); await x.run(6000); A.match(await say(site), /要换过去吗/); await site.getByRole('button', { name: '换成 12/23/2026 的班' }).click(); await x.run(6000); A.match((await board(site)).join('\n'), /33026-3-1 60 1-60/); A.match(await body(site), /12\/23\/2026 的班/); await x.close(); log('换批次');
    },
    // ---- NB 的单量变了：没读过号段的自己换；读过号段的要人点。读号段时没排的线，只平常说一声
    async () => {
      const x = await desk('volumes'); x.href = await book(x); const site = await x.openSite(), nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); await x.mark(nb); await x.run(6000); await h.line('33014', 3);
      const grow = (no, n) => nb.evaluate(([no, n]) => { nb.grow(no, n); }, [no, n]); await grow('33018', 6); await x.run(9000); A.match(await say(site), /单量变了：33018/); A.equal((await board(site)).filter(r => r.startsWith('33018')).reduce((a, r) => a + +r.split(' ')[1], 0), 308); A.match((await board(site))[0], /116 1-116/); A.doesNotMatch(await say(site), /换上/);
      await grow('33014', 3); await x.run(9000); A.match(await say(site), /NB 的单量变了：33014 349 → 352。换上的话，这几条的号段和剪过的单要重来。\s*换上\s*先不换/); A.match(await h.panel(), /网站上要你点一下：NB 的单量变了：33014 349 → 352/); A.match((await board(site))[0], /116 1-116/); await x.shot(site, '1-ask');
      await site.getByRole('button', { name: '先不换' }).click(); await x.run(6000); A.doesNotMatch(await say(site), /先不换/); A.match((await board(site))[0], /116 1-116/); await grow('33014', 2); await x.run(9000); A.match(await say(site), /33014 352 → 354/); await site.getByRole('button', { name: '换上', exact: true }).click(); await x.run(3000); A.equal((await board(site)).slice(0, 3).reduce((a, r) => a + +r.split(' ')[1], 0), 354); A.match((await board(site))[0], /^33014-3-1 \d+  $/); A.doesNotMatch(await say(site), /先不换/);
      // 没排的线点「读号段」：不是出错
      await h.press('读号段'); await x.run(4000); await nav(site, '2 NB 排单'); const t = await body(site); A.match(t, /1 条线的号段填好了。[^]*还有 3 条在 NB 里没排：33018、33019、33026。/); A.doesNotMatch(t, /没填上|再读一次/); await x.shot(site, '2-todo', { fullPage: true }); await x.close(); log('单量变了');
    },
    // ---- 派错、派给中介大号、中介回了司机号再转单，最后读派单结果：都不用复制，窗口里的司机号自己填
    async () => {
      const x = await desk('assign'); x.href = await book(x); const site = await x.openSite(), nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); await nb.evaluate(() => { nb.s.whole = true; }); await x.mark(nb); await x.run(6000); await h.line('33018', 2); await h.line('33019', 2);
      const pick = async t => { await nb.evaluate(t => { const r = [...document.querySelector('#nb-helper').shadowRoot.querySelectorAll('.job')].find(j => j.title === t || j.innerText.includes(t)); if (!r) throw new Error('没有 ' + t); r.querySelector('button').click(); }, t); await h.idle(); }, jobs = () => nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.main ? j.main + '→' : ''}${j.id} ${j.state || ''}`.trim()));
      A.equal(await nb.evaluate(() => clicks.filter(c => /分配司机|确认派单|转单/.test(c)).length), 0);
      // 刚存好就点「分配司机」，整条都还勾着；一单没勾就点，NB 全选上了：马上说
      await h.tap('分配司机', 0); await x.run(2500); A.match(await h.panel(), /勾着的是 33019 整条 173 单，要分 2 段派。点「取消」，在面板上一段一段点「选中」/); A.equal(await h.ring(), '取消'); await h.tap('取消'); await h.tap('清空');
      await h.tap('分配司机', 0); await x.run(2500); A.match(await h.panel(), /刚才一单都没勾，NB 把 475 单全选上了。点「取消」，先在面板上点「选中」/); A.equal(await h.ring(), '取消'); await x.shot(nb, '0-bare'); await h.tap('取消');
      // 勾好以后人又在 NB 里多勾少勾了：不填，叫人重来
      await pick('33018 1-143'); await nb.evaluate(() => { nb.s.checked = nb.s.checked.slice(1); }); await h.tap('分配司机', 0); await x.run(2500); A.match(await h.panel(), /窗口里写的是 142 单，应该是 143 单。点「取消」，再勾一次/); A.equal(await h.ring(), '取消'); A.doesNotMatch(await h.panel(), /自己填。/); A.equal(await nb.evaluate(() => nb.s.who + nb.s.sel), ''); await h.tap('取消');
      await pick('33018 1-143'); await h.assign('90002', 143); await pick('33018 144-302'); await h.assign('90017', 159); A.deepEqual((await board(site)).slice(3, 5), ['33018-2-1 143 1-143 90002', '33018-2-2 159 144-302 90017']); A.match(await h.panel(), /33018\n302 单，(2 段，已派 2|已派 302 单)/); await x.shot(nb, '1-parked');
      // NB 查不到这个人：什么都不选，写明白，号还能自己贴
      await pick('33019 1-86'); await nb.evaluate(() => { nb.s.nobody = true; }); await h.tap('分配司机', 0); await x.run(9000); A.match(await h.panel(), /没填上，自己填。\s*NB 里没查到 \d+。在「司机号」里粘贴（号已复制）[^]*司机号没填上，自己填就行/); A.equal(await nb.evaluate(() => nb.s.sel), ''); A.equal(await h.ring(), '');
      await nb.bringToFront(); await h.press('复制出错细节'); { const d = await nb.evaluate(() => navigator.clipboard.readText()); A.match(d, /窗口：div\.el-dialog\(.*里面的输入框：搜索司机姓名或完整司机号。名单 0 行/); A.match(d, /看得见的按钮：.*分配司机/); A.doesNotMatch(d, /N26|Main St|K2J|某人|Julio/); } await nb.evaluate(() => { nb.s.nobody = false; }); await h.tap('取消'); await h.tap('分配司机', 0); await x.run(2500); A.match(await h.panel(), /✓ 填好了：90019 司机 90019。\s*表上叫 Julio。\s*窗口里写着 86 单/); A.doesNotMatch(await h.panel(), /没填上|复制出错细节/); await x.shot(nb, '2-filled');
      // 人自己改成别人：派错了，两边都写明
      const want = (await jobs()).find(j => j.startsWith('33019 1-86')).split(' ')[2]; await nb.evaluate(() => { nb.s.sel = '90011'; }); await h.tap('确认派单'); await x.run(3500); A.match(await h.panel(), new RegExp(`派成了 90011，应该是 ${want}。告诉 Lin`)); A.match((await board(site)).find(r => r.startsWith('33019-2-1')), /1-86 90011$/); await nav(site, '2 NB 排单'); await site.getByRole('button', { name: /33019/ }).first().click(); A.match(await body(site), /90011/); await x.shot(site, '3-wrong', { fullPage: true });
      // 中介回了司机号：贴到网站，转单自己出现在 NB 的面板里
      await nav(site, '1 排司机'); await site.getByRole('button', { name: '粘贴中介回复' }).click(); await site.getByLabel('中介回复').last().fill('[9:33 p.m., 2026-12-23] Alawi: 18-1 90002001 Adam'); await site.getByRole('button', { name: '读一下' }).click(); await site.getByRole('button', { name: /^用这/ }).click(); await x.run(4000); A.ok((await jobs()).includes('33018 1-143 90002→90002001'), (await jobs()).join('\n')); A.match(await h.panel(), /转给子账号\s*还有 1 段[^]*33018 1-143 143\s*90002 → 90002001 Adam/);
      // 中介把号报错了，NB 里是别人：标红，叫人点「取消」
      await nb.evaluate(() => { nb.s.names['90002001'] = 'Zed Test'; }); await pick('90002 → 90002001'); await h.tap('转单', 0); await x.run(3500); A.match(await h.panel(), /✓ 填好了：90002001 Zed Test。\s*表上写的是 Adam，不是同一个人就点「取消」/); A.equal(await h.ring(), ''); await x.shot(nb, '4-odd'); await h.tap('取消');
      await nb.evaluate(() => { nb.s.names['90002001'] = 'Adam Test'; }); await pick('90002 → 90002001'); await x.run(500); A.equal(await h.ring(), '转单'); await x.shot(nb, '4-move'); await h.tap('转单', 0); await x.run(3500); A.equal(await nb.evaluate(() => nb.s.toSel), '90002001'); A.match(await h.panel(), /✓ 填好了：90002001 Adam Test。\s*人对就点「确定」/); A.equal(await h.ring(), '确定'); await x.shot(nb, '5-move-filled'); await h.tap('确定', 1300); A.match(await h.panel(), /NB 再问一遍，写着 143 单，对的。点「确定」/); A.equal(await h.ring(), '确定'); await nb.locator('.el-dialog', { hasText: '确认转单' }).getByRole('button', { name: '确定' }).click(); await x.run(9000); A.match((await board(site))[3], /^33018-2-1 143 1-143 90002001$/);
      // 做完以后人自己去转别的单：不替他填，免得填成上一次的人
      await nb.evaluate(() => { nb.s.picks = nb.all.find(l => l.no === '33018').list.slice(200, 203).map(o => o.id); document.querySelector('main').click(); Object.assign(nb.s, { dialog: '转单', to: '', toSel: '', drop: false }); }); await x.run(3500); A.equal(await nb.evaluate(() => nb.s.to + nb.s.toSel), ''); A.equal(await h.ring(), ''); await h.tap('取消'); await nb.evaluate(() => { nb.s.picks = []; }); log('派错、转单');
      // 读派单结果：自己送过去，没派完的线留着网站的，能换回来
      await h.press('读派单结果'); await x.run(4000); A.match(await say(site), /派单结果到了，1 条线[^]*照 NB 填好了：1 条线，302 单。没派完的线没动：33019 87 单没派。?\s*换回原来的/); A.equal((await board(site)).length, 10); await x.shot(site, '6-board'); await site.getByRole('button', { name: '换回原来的' }).click(); await x.run(1000); A.equal((await board(site)).length, 10); A.doesNotMatch(await say(site), /换回原来的/);
      // 全派完了，可是有一段派错过：别的照 NB 填，这一段留着表上的人、标红，列出来让人看。中介的消息不跟着变
      await nb.evaluate(() => { nb.s.names['90023'] = 'Ismail Test'; }); await pick('33019 87-173'); await h.assign((await jobs()).find(j => j.startsWith('33019 87-173')).split(' ')[2], 87); await h.press('重读'); await x.run(4000);
      A.match(await say(site), /派单结果到了，2 条线 [^]*NB 里派的人，有 1 处和这张表不一样：33019 的 1-86 表上是 Julio，NB 里是 90011 Chong。特意换的，点「照 NB 的改」。不是的话就是派错了，告诉 Lin。\s*照 NB 的改\s*先不改/); A.match(await h.panel(), /网站上要你点一下：NB 里派的人，有 1 处和这张表不一样/);
      A.match((await board(site)).find(r => r.startsWith('33019-2-1')), /86 1-86 90011$/); A.equal(await site.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_routes')).find(r => r.routeNum === '33019-2-1').driverName), 'Julio'); await nav(site, '2 NB 排单'); await site.getByRole('button', { name: /33019/ }).first().click(); await x.shot(site, '7-odd', { fullPage: true }); A.match(await body(site), /1-86 在 NB 里派的是 90011，这里是 90019 Julio/);
      await site.getByRole('button', { name: '先不改' }).click(); await x.run(3000); A.doesNotMatch(await say(site), /照 NB 的改/); A.doesNotMatch(await h.panel(), /网站上要你点一下/); A.match(await body(site), /1-86 在 NB 里派的是 90011，这里是 90019 Julio/);
      // 再读一次还会问；点了「照 NB 的改」就换成 NB 里的人，也能换回来
      await h.press('重读'); await x.run(4000); await site.getByRole('button', { name: '照 NB 的改' }).click(); await x.run(1000); A.equal(await site.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_routes')).find(r => r.routeNum === '33019-2-1').driverName), 'Chong'); A.match(await say(site), /照 NB 填好了：1 条线，173 单。\s*换回原来的/); A.doesNotMatch(await say(site), /照 NB 的改/);
      await h.press('重读'); await x.run(4000); A.match(await say(site), /派单结果到了，2 条线，人都对得上/); await x.close(); log('读派单结果');
    },
    // ---- NB 不让别的页面连：不报错，写清楚；复制粘贴照旧
    async () => {
      const x = await desk('blocked', { coop: true }); x.href = await book(x); const site = await x.openSite(), nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); await x.mark(nb); await x.run(20000); A.match(await h.panel(), /连上排线网站/); A.match(await say(site), /NB 打开了。选好批次，点书签/); await x.run(50000); A.match(await say(site), /还没连上？换上新书签/); await x.shot(site, '1');
      await nb.bringToFront(); await h.press('复制单量'); await site.bringToFront(); await site.locator('h1,h2').first().click(); await site.keyboard.press('Control+V'); A.match(await body(site), /33014/); await site.getByRole('button', { name: '生成排线' }).click(); A.match(await say(site), /没连上也能用，照旧复制、粘贴。想连上，在书签面板上点「连上排线网站」/); A.doesNotMatch(await say(site), /换上新书签/);
      // 旧书签复制的：叫人换上新的
      await site.evaluate(() => navigator.clipboard.writeText('NB号段\tTHIRD202612231200\t书签 12-28b\n33014\t!\t还没排')); await site.locator('h1,h2').first().click(); await site.keyboard.press('Control+V'); A.match(await say(site), /书签是旧的（12-28b）。NB 12\/29 改版了，旧书签圈不了区，会指错按钮。换上新的 \S+，再刷新 NB 页面。\s*换上新书签\s*打开 NB/); await x.shot(site, '1b-old'); await site.getByRole('button', { name: '换上新书签' }).click(); A.match(await body(site), /复制书签代码/); await nav(site, '1 排司机');
      const other = await x.pop(() => h.ui('button:text-is("连上排线网站")').click()); await x.run(16000); A.match(await h.panel(), /没连上。再点一次，还不行就用「复制」来回贴/); A.equal(other.url(), SITE); await x.shot(nb, '2'); await x.close(); log('NB 不让连');
    },
    // ---- 英文没有漏翻的
    async () => {
      const x = await desk('en', { english: true }); const g = await x.openSite(); await g.getByText('First time on this computer').click(); x.href = await g.locator('a', { hasText: 'NB' }).filter({ hasText: /helper|助手/ }).first().getAttribute('href'); await g.close();
      const site = await x.openSite(), nb = await x.pop(() => site.getByRole('button', { name: 'Open NB', exact: true }).click()), h = hands(x, nb), zh = t => t.replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? [], clean = async w => { A.deepEqual(zh(await say(site)), [], w); A.deepEqual(zh(await h.panel()), [], w); };
      await x.mark(nb); await x.run(6000); await clean('连上'); A.match(await say(site), /✓ Linked to NB Volumes are in: 4 lines, 1027 orders/); await h.press('33014'); await h.solve(); await h.zone('33014'); await h.press('Name the 3 zones'); await h.store(); await clean('存好'); await x.shot(site, '1'); await nav(site, '2 NB steps'); A.deepEqual(zh((await body(site)).replace(/OpenStreetMap|中文/g, '')), []); await x.shot(site, '2', { fullPage: true });
      await h.press('Tick'); await clean('勾好'); await h.tap('分配司机', 0); await x.run(2500); await clean('填好'); A.match(await h.panel(), /✓ Filled in: 90008 Ben/); await x.shot(nb, '3'); await h.tap('确认派单'); await x.run(3500); await clean('派好'); await nb.evaluate(() => nb.swap('THIRD202612221200', 'YOWSBT20261222003')); await x.run(12000); await clean('别的批次'); await x.shot(site, '4'); await x.close(); log('英文');
    },
  ];
  const only = process.env.ONLY ? [all[+process.env.ONLY]] : all;
  const work = async () => { while (only.length) await only.shift()(); }; await Promise.all([work(), work(), work()]); A.deepEqual(errs, []); console.log('两边连着跑通');
})().catch(e => { console.error(e); process.exit(1); });
