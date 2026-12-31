/* 第一次用的人：什么都没装过的电脑，浏览器是英文的，只会点最显眼的那个。npm run build && node e2e/first.cjs [截图目录]
 * 从选语言、装书签开始，一直到线全排好、自己的司机全派完。只点橙色的圈和蓝色的按钮，一步都不用自己想。 */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NB = 'https://manage.neighbourexpress.com', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const LINES = [{ no: '33014', counts: [116, 117, 116], unscheduled: 999 }, { no: '33018', counts: [143, 159], unscheduled: 999 }, { no: '33019', counts: [86, 87], unscheduled: 999 }];
(async () => {
  const errs = [], names = { '90008': 'Ben', '90004': 'Alain', '90020': 'Hamal' };
  /** 一台电脑：网站和 NB 各开各的标签页，时钟是假的。一种情况一个浏览器：剪贴板是整个浏览器共用的 */
  const desk = async (name, { lines = LINES, english = false, coop = false, set = '' } = {}) => {
    const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1366, height: 650 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', locale: english ? 'en-CA' : 'zh-CN' });
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort())); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    await ctx.route(`${SITE}**`, r => { const p = decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]), f = path.join(root, 'dist', p || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const boot = `startMock({ lines: ${JSON.stringify(lines)}, zones: ${JSON.stringify(zones.templates)}, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.names = ${JSON.stringify(names)}; ${set}`;
    await ctx.route(`${NB}/**`, r => { const u = new URL(r.request().url()); return u.pathname === '/' ? r.fulfill({ contentType: 'text/html', headers: coop ? { 'cross-origin-opener-policy': 'same-origin' } : {}, body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div><script src=/vue.js></script><script src=/mock.js></script><script src=/boot.js></script>' }) : u.pathname in { '/vue.js': 1, '/mock.js': 1, '/boot.js': 1 } ? r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: { '/vue.js': vue, '/mock.js': mock, '/boot.js': boot }[u.pathname] }) : r.fulfill({ status: 404, body: '' }); });
    ctx.on('page', g => { g.setDefaultTimeout(5000); g.on('pageerror', e => errs.push(`${name}: ${e.message}`)); g.on('dialog', d => { errs.push(`${name}: 不该问 ${d.message()}`); d.dismiss(); }); });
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
  /** 只会点最显眼的：有圈点圈，没圈点中间那张卡片上的蓝按钮，再没有就点面板上头一个蓝按钮。都没有就停 */
  const novice = async (x, nb, most = 160) => {
    const did = [], spot = () => nb.evaluate(() => {
      const root = document.querySelector('#nb-helper').shadowRoot, mid = e => { e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, r = root.querySelector('.ring'), live = f => [...root.querySelectorAll(f)].find(b => !b.disabled && b.checkVisibility());
      if (!r.hidden) { const [px, py] = mid(r), e = document.elementFromPoint(px, py); return { ring: true, text: e.innerText.trim(), at: [px, py] }; } const b = live('.card:not([hidden]) .main') || live('.box .main'); return b && { ring: false, text: b.innerText.trim(), row: b.closest('.job')?.innerText.replace(/\s+/g, ' ') || '', at: mid(b) };
    });
    for (let i = 0; i < most; i++) {
      for (let t = 0; t < 200; t++) { await x.run(400, 400); if (!(await nb.evaluate(() => __nbHelper.state.busy))) break; }
      let s = await spot(); if (!s) { await x.run(5000); s = await spot(); if (!s) return did; } did.push(`${s.ring ? '圈 ' : '蓝 '}${s.text}${s.row ? ` ${s.row}` : ''}`); await nb.mouse.click(...s.at); await x.run(1200, 400);
    }
    throw new Error(`点了 ${most} 下还没完\n${did.slice(-12).join('\n')}`);
  };
  const body = async g => (await g.innerText('body')).replace(/[ \t]+/g, ' ');
  const panel = nb => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), cn = s => s.replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? [];
  const first = async english => {
    const w = (zh, en) => (english ? en : zh), name = english ? 'en' : 'zh', x = await desk(name, { english }), site = await x.openSite(), ask = site.getByRole('group', { name: 'Language' }), top = () => site.locator('main > *').first().innerText();
    // ---- 语言：浏览器是英文的才问，选过就不再问
    if (english) { A.match(await top(), /Read this site in English\? 用中文还是英文？/); await ask.getByRole('button', { name: 'English' }).click(); await site.waitForLoadState(); } await x.run(500); A.equal(await ask.count(), 0);
    // ---- 没装过书签：装书签排在最前面，只有一个书签，试用的不在这里
    A.match(await top(), w(/第一次用这台电脑[^]*Ctrl \+ Shift \+ B[^]*拖到书签栏上/, /First time on this computer[^]*Ctrl \+ Shift \+ B[^]*drag it onto the bookmarks bar/)); A.equal(await site.locator('a[href^="javascript:"]').count(), 1); if (english) A.deepEqual(cn(await site.innerText('body')), []); await x.shot(site, '1-home', { fullPage: true });
    const code = decodeURIComponent((await site.locator('a[href^="javascript:"]').getAttribute('href')).slice(11)), tap = g => g.evaluate(c => { (0, eval)(c); }, code); await tap(site); const ok = site.getByRole('status', { name: w('书签装对没有', 'Bookmark check') }); A.match(await ok.innerText(), w(/✓ 书签装好了/, /✓ The bookmark works/)); await x.shot(site, '2-works');
    // ---- 装好了，那张卡自己收到下面。从跳出来的那句话直接去 NB
    A.doesNotMatch(await top(), w(/第一次用这台电脑/, /First time on this computer/)); const nb = await x.pop(() => ok.getByRole('button', { name: /NB/ }).click()); await tap(nb); await x.run(9000);
    let p = await panel(nb); A.match(p, w(/✓ 连着排线网站[^]*1 排线：点一条开始[^]*2 派司机[^]*3 核对/, /✓ Linked to the dispatch site[^]*1 Schedule: pick a line[^]*2 Assign drivers[^]*3 Final check/)); if (english) A.deepEqual(cn(p), []); A.equal(await nb.locator('#nb-helper').locator('.mv').isVisible(), false); await x.shot(nb, '3-panel'); log(`${name} 装好、连上`);
    // ---- 只点最显眼的，三条线排好，自己的司机派完
    const did = await novice(x, nb); p = await panel(nb); await x.shot(nb, '4-end'); if (process.env.SHOW) console.log(did.join('\n'), '\n', p);
    // 没有白点的：每条线、每一段只点一次；点完「确认派单」，圈不会又指回「分配司机」（一单没勾时点它，NB 会全选上）
    const blue = did.filter(d => /^蓝 .*(选中|Tick|\d{5})$/.test(d)), again = blue.filter((d, i) => blue.indexOf(d) !== i); A.deepEqual(again, []); A.equal(did.filter(d => d === '圈 分配司机').length, did.filter(d => d === '圈 确认派单').length);
    const end = await nb.evaluate(() => ({ lines: __nbHelper.views().map(l => `${l.no} ${l.rows.length}${l.notes.length ? ' ' + l.notes.join() : ''}`), jobs: __nbHelper.state.jobs.map(j => `${j.no} ${j.name} ${j.state}`.trim()), real: Object.entries([...nb.real.values()].reduce((a, id) => ({ ...a, [id]: (a[id] || 0) + 1 }), {})) }));
    A.deepEqual(end.lines, ['33014 3', '33018 2', '33019 2']); const main = end.jobs.filter(j => /大号/.test(j)), own = end.jobs.filter(j => !/大号/.test(j)); A.ok(main.length > 0 && own.length > 0, end.jobs.join('\n')); A.ok(own.every(j => / ok$/.test(j)), end.jobs.join('\n')); A.ok(main.every(j => !/ok|picked/.test(j)), `中介的不该派\n${end.jobs.join('\n')}`);
    A.match(p, w(/写着「大号」的是中介，先留着/, /"Main ID" means a broker\. Leave it/)); if (english) A.deepEqual(cn(p), []); log(`${name} 只点圈和蓝按钮，点了 ${did.length} 下：${end.lines.length} 条线排好，${own.length} 段派好，中介的 ${main.length} 段留着`);
    // ---- 「2 NB 排单」上说的和面板一样；下次打开网站，不再教装书签
    await site.bringToFront(); A.equal(await ok.count(), 0); /* 连上以后，那句「装好了」自己收掉 */ await site.locator('header nav button').nth(1).click(); await x.run(1000); A.match(await site.innerText('main'), w(/报司机，先派别的线/, /Assign other lines first/)); await x.shot(site, '5-page2', { fullPage: true });
    await site.evaluate(() => { localStorage.removeItem('nb_dispatch_routes'); localStorage.removeItem('nb_link_totals'); }); const next = await x.openSite(); await x.run(500); A.doesNotMatch(await next.locator('main > *').first().innerText(), w(/第一次用这台电脑/, /First time on this computer/)); await x.close();
  };
  /** 别的网页上点了书签：说清楚这不是 NB */
  const stray = async () => { const x = await desk('stray'), site = await x.openSite(), code = decodeURIComponent((await site.locator('a[href^="javascript:"]').getAttribute('href')).slice(11)), g = await x.ctx.newPage(); await x.ctx.route('https://other.test/', r => r.fulfill({ contentType: 'text/html', body: '<h1>hi</h1>' })); await g.goto('https://other.test/'); await g.evaluate(c => { (0, eval)(c); }, code); await x.run(3000); A.match(await panel(g), /这一页不是 NB。先打开 NB 的「路径规划」，在那里点书签/); await x.close(); log('点错了网页'); };
  /** 新电脑没填团队口令：存之前问一次；云端那份加了密，直接打开填口令的窗口 */
  const cloud = async () => {
    const x = await desk('cloud'), site = await x.openSite(), asked = [], puts = []; let yes = false; site.removeAllListeners('dialog'); site.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
    await x.ctx.route(/supabase\.co/, r => { if (r.request().method() === 'POST') { puts.push(r.request().postData()); return r.fulfill({ status: 201, body: '' }); } return r.fulfill({ json: /dispatch_snapshots/.test(r.request().url()) ? [{ data: { v: 2, salt: 'AAAAAAAAAAAAAAAAAAAAAA==', iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA' }, updated_at: '2026-12-23T20:00:00Z' }] : [] }); });
    const pass = site.locator('#nb-passcode'), away = () => site.getByRole('button', { name: '取消', exact: true }).click();
    await site.getByRole('button', { name: '打开云端的' }).click(); await pass.waitFor(); A.match(await body(site), /云端那份加了密。填上团队口令，再点一次。口令问 Lin。/); await x.shot(site, '1-locked'); await away();
    await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').fill('NB单量\tTHIRD202612231200\n33014\t349'); await site.getByRole('button', { name: '生成排线' }).click();
    const save = site.getByRole('button', { name: '存到云端' }); await save.click(); await pass.waitFor(); A.equal(asked.length, 1); A.match(asked[0], /还没填团队口令。这样存上去不加密/); A.equal(puts.length, 0); await away();
    yes = true; await save.click(); await site.getByText(/已存到云端/).waitFor(); A.ok(puts.length >= 1); const n = asked.length; await save.click(); await x.run(1000); A.equal(asked.slice(n).some(m => /团队口令/.test(m)), false); await x.close(); log('没填口令');
  };
  await Promise.all([first(true), first(false), stray(), cloud()]); A.deepEqual(errs, []); log('第一次用也走得通');
})().catch(e => { console.error(e); process.exit(1); });
