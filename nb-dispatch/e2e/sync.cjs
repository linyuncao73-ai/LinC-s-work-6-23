/* 连上了就要真的都到：刷新、各开各的、网站丢了号段、没选批次、开了两页，点一下书签都要自己补齐。npm run build && node e2e/sync.cjs [截图目录] */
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

  /** 从网站打开 NB、点书签，连上 */
  const start = async (x, set) => { const site = await x.openSite(); x.href = await book(x); const nb = await x.pop(() => site.getByRole('button', { name: '打开 NB', exact: true }).click()), h = hands(x, nb); if (set) await nb.evaluate(set); await x.mark(nb); await x.run(6000); return { site, nb, h }; };
  const ranged = async g => (await board(g)).filter(r => / \d+-\d+/.test(r)).map(r => r.split(' ')[0].slice(0, 5)).filter((v, i, a) => a.indexOf(v) === i), read = nb => nb.evaluate(() => clicks.filter(c => /保存|入库|分配司机|确认派单|转单|重置|清除/.test(c)));
  const all = [
    // 书签来之前就排好的线：点一下书签，号段自己读、自己到网站，不用再点「读号段」；没排的说没排
    async () => {
      const x = await desk('late'), { site, nb, h } = await start(x, () => { nb.schedule('33014'); nb.schedule('33018'); }); await h.idle(); await x.run(6000);
      A.deepEqual(await ranged(site), ['33014', '33018']); A.match(await say(site), /单量 ✓ 1027 单[^]*号段 2 \/ 4 条[^]*2 条还没排/); A.deepEqual(await read(nb), []); await x.shot(site, '1'); await x.shot(nb, '1-nb'); log('排好的线自己读');
      // NB 刷新，再点书签：网站上已经有的不重读，马上能用
      await nb.reload(); await nb.evaluate(() => { nb.schedule('33014'); nb.schedule('33018'); }); await x.run(3000); await x.mark(nb); await x.run(3000); A.equal(await nb.evaluate(() => !!__nbHelper.state.busy), false); A.match(await h.panel(), /✓ 连着排线网站/); A.deepEqual(await ranged(site), ['33014', '33018']);
      // 有一条是书签不在的时候存的：两边都写明缺哪条，点一下就补上
      await nb.evaluate(() => nb.schedule('33019')); await x.run(8000); A.match(await say(site), /还缺 33019 的号段/); A.match(await h.panel(), /网站还缺 33019 的号段/); await x.shot(site, '2-miss'); await site.getByRole('button', { name: '去 NB 读' }).click(); await h.idle(); await x.run(6000); A.deepEqual(await ranged(site), ['33014', '33018', '33019']); A.doesNotMatch(await say(site), /还缺/); log('缺哪条说哪条');
      // 网站上的表没了（清过、换过电脑）：单量和手里有的号段自己回来，剩下的写明缺哪条，再点一次书签就补齐
      await site.evaluate(() => { for (const k of Object.keys(localStorage)) if (/routes|batch|link|seen/.test(k)) localStorage.removeItem(k); }); await site.reload(); await x.run(14000); A.deepEqual(await ranged(site), ['33019']); A.match(await say(site), /还缺 33014、33018 的号段/); await x.mark(nb); await h.idle(); await x.run(8000); A.deepEqual(await ranged(site), ['33014', '33018', '33019']); A.doesNotMatch(await say(site), /还缺/); log('网站丢了也自己补');
      // 人在网站上把一条线改成别的段数：是人改的，不抢着改回去
      await site.evaluate(() => { const r = JSON.parse(localStorage.getItem('nb_dispatch_routes')).map(r => (r.routeNum.startsWith('33018') ? { ...r, nbRange: undefined } : r)); localStorage.setItem('nb_dispatch_routes', JSON.stringify(r)); }); await site.reload(); await x.run(9000); A.deepEqual(await ranged(site), ['33014', '33019']); A.match(await say(site), /还缺 33018 的号段/); await h.ui('button:text-is("送过去")').click(); await x.run(3000); A.deepEqual(await ranged(site), ['33014', '33018', '33019']); await x.close();
    },
    // 各开各的：连过一次以后，点一下书签就连上；原来开着的那一页也照样能用
    async () => {
      const x = await desk('apart'), { site: first, nb: nb0 } = await start(x); await first.close(); await nb0.close();
      const old = await x.openSite(), nb = await x.openNb(), h = hands(x, nb), p = x.ctx.waitForEvent('page'); await x.mark(nb); await x.run(2500); const site = await p; await site.waitForURL(/^https/); await site.waitForLoadState(); await x.run(6000);
      A.match(await h.panel(), /✓ 连着排线网站/); A.match(await say(site), /✓ 连着 NB/); A.match(await say(old), /✓ 连着 NB[^]*这一页也照样能用[^]*单量 ✓/); await x.shot(old, '1-other'); log('点一下就连上');
      await nav(old, '2 NB 排单'); await old.getByRole('button', { name: /^33019/ }).click(); await x.run(500); await old.getByRole('button', { name: /去 NB 排 33019/ }).click(); await x.run(3000); await h.idle(); A.match(await h.panel(), /正在排 33019/); A.equal(await nb.evaluate(() => nb.s.checked.length), 173); A.match(await body(old), /切到 NB 那一页/); log('另一页也能用');
      A.equal(x.ctx.pages().length, 3); await x.close();
    },
    // 面板上写着没连上时再点书签：去连，不是把面板收起来。连着时再点：同步一遍
    async () => {
      const x = await desk('again'); const s0 = await x.openSite(); x.href = await book(x); await s0.close(); const nb = await x.openNb(), h = hands(x, nb); await x.mark(nb); await x.run(4000); A.match(await h.panel(), /连上排线网站/);
      const p = x.ctx.waitForEvent('page'); await x.mark(nb); const site = await p; await site.waitForURL(/^https/); await site.waitForLoadState(); await x.run(6000); A.match(await h.panel(), /✓ 连着排线网站/); A.match(await say(site), /单量 ✓ 1027 单/);
      await nb.evaluate(() => nb.schedule('33026')); await x.run(9000); A.match(await h.panel(), /网站还缺 33026/); await x.mark(nb); await h.idle(); await x.run(6000); A.match(await h.panel(), /✓ 连着排线网站/); A.deepEqual(await ranged(site), ['33026']); A.equal(x.ctx.pages().length, 2); await x.close(); log('再点一次书签');
    },
    // NB 还没选批次：不说都好了，写该做什么；选好了自己过来
    async () => {
      const x = await desk('nobatch'), { site, nb } = await start(x, () => { nb.s.sub = ''; nb.s.batch = ''; }); A.match(await say(site), /连上了，NB 里还没选批次/); A.doesNotMatch(await say(site), /单量 ✓/); await x.shot(site, '1'); await nb.evaluate(() => { nb.s.sub = 'YOWSBT20261223003'; nb.s.batch = 'THIRD202612231200'; }); await x.run(9000); A.match(await say(site), /单量 ✓ 1027 单/); await x.close(); log('没选批次');
    },
    // 网站放在后台很久，浏览器把它的计时停了：NB 刷新、再点书签，照样几秒就接上（真的时间）
    async () => {
      const x = await desk('asleep'), { site, nb, h } = await start(x); await nb.reload(); await x.run(1000);
      await site.evaluate(() => { Object.defineProperty(document, 'hidden', { get: () => true }); Object.defineProperty(document, 'visibilityState', { get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
      await nb.evaluate(() => { Object.defineProperty(window, 'opener', { value: null }); }); await nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, x.href.slice(11)); for (let i = 0; i < 20 && !/✓ 连着/.test(await h.panel()); i++) await nb.waitForTimeout(250).catch(() => {}), await new Promise(r => setTimeout(r, 250));
      A.match(await h.panel(), /✓ 连着排线网站/); await x.close(); log('网站在后台');
    },
  ];
  const only = process.env.ONLY ? [all[+process.env.ONLY]] : all, bad = [];
  const work = async () => { while (only.length) await only.shift()().catch(e => bad.push(e)); }; await Promise.all([work(), work(), work()]); if (bad.length) { for (const e of bad) console.error(e); process.exit(1); } A.deepEqual(errs, []); console.log('点一下书签，该到的都到');
})().catch(e => { console.error(e); process.exit(1); });
