/* NB 里已经派的司机自己带到网站；没连网站时照默认司机先列好；网站上点一下，书签在 NB 里接着做。npm run build && node e2e/given.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NB = 'https://manage.neighbourexpress.com', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), usual = JSON.parse(read('src/data/defaults.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };
/** 14、18 排好了，19 没排 */
const LINES = [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87], unscheduled: 999 }, { no: '33026', counts: [60, 72, 71] }], NAMES = { 90008: 'Ben', 90004: 'Alain', 90020: 'Hamal', 90002: 'Alawi', 90011: 'Chong', 90017: 'Parfait' };
(async () => {
  const br = await chromium.launch(), errs = [];
  const desk = async (name, set) => {
    const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => { const u = r.request().url(), json = /zones/.test(u) ? zones : /defaults/.test(u) ? usual : null; return json ? r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); }); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    await ctx.route(`${SITE}**`, r => { const f = path.join(root, 'dist', decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const files = { '/vue.js': vue, '/mock.js': mock, '/boot.js': `startMock({ lines: ${JSON.stringify(LINES)}, zones: ${JSON.stringify(zones.templates)}, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.ready = true; nb.s.whole = true; nb.s.names = ${JSON.stringify(NAMES)}; ${set}; clicks.length = 0;` };
    await ctx.route(`${NB}/**`, r => { const p = new URL(r.request().url()).pathname; return p === '/' ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div><script src=/vue.js></script><script src=/mock.js></script><script src=/boot.js></script>' }) : p in files ? r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: files[p] }) : r.fulfill({ status: 404, body: '' }); });
    await ctx.addInitScript(() => { if (location.host.includes('neighbour')) localStorage.setItem('nbh_v1', localStorage.getItem('nbh_v1') || JSON.stringify({ lang: 'zh', pos: [905, 12] })); });
    ctx.on('page', g => { g.setDefaultTimeout(5000); g.on('pageerror', e => errs.push(`${name}: ${e.message}`)); g.on('dialog', d => { errs.push(`${name}: 不该问 ${d.message()}`); d.dismiss(); }); });
    const site = await ctx.newPage(); await site.goto(SITE); await site.getByText('第一次用这台电脑').click(); const code = decodeURIComponent((await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href')).slice(11)); await site.getByText('第一次用这台电脑').click();
    const x = {
      site, nb: null, run: async (ms, step = 500) => { for (let n = 0; n < ms; n += step) { await ctx.clock.runFor(step); for (const g of ctx.pages()) await g.evaluate(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })).catch(() => {}); } },
      go: async linked => { if (linked) { const p = ctx.waitForEvent('page'); await site.getByRole('button', { name: '打开 NB', exact: true }).click(); x.nb = await p; await x.nb.waitForURL(/^https/); await x.nb.waitForLoadState(); } else { x.nb = await ctx.newPage(); await x.nb.goto(`${NB}/#/m-basic/planning/index`); } await x.nb.evaluate(c => { (0, eval)(c); }, code); await x.run(1500); },
      panel: () => x.nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), say: () => site.evaluate(() => document.querySelector('section[aria-label="和 NB 的连接"]').innerText.replace(/\s+/g, ' ')),
      board: () => site.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_routes') || '[]').map(r => [r.routeNum, r.driverId, r.nbRange || '', r.nbAssigned ?? '没读'].join(' '))), ui: f => x.nb.locator('#nb-helper').locator(f),
      idle: async () => { for (let i = 0; i < 150; i++) { await x.run(300, 300); if (!(await x.nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(`做太久\n${await x.panel()}`); }, press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await x.idle(); },
      job: async (t, f) => f(x.ui('.job', { hasText: t }).filter({ hasText: t }).first()), tap: async (t, ms = 2500) => { await x.nb.evaluate(t => { const b = [...document.querySelectorAll('button,.bottom-bar__assign-btn')].filter(b => b.innerText.trim() === t && !b.disabled && b.getClientRects().length); (b.find(b => b.closest('.el-dialog')) || b[0]).click(); }, t); await x.run(ms); },
      jobs: () => x.nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.id} ${j.state}`.trim())), clicks: () => x.nb.evaluate(() => clicks.filter(c => !c.startsWith('勾 '))), shot: (g, n) => (shots ? g.screenshot({ path: path.join(shots, `given-${name}-${n}.png`) }) : null),
    }; return x;
  };
  const nav = (g, n) => g.locator('header nav').getByRole('button', { name: n, exact: true }).click();
  const all = [
    // 连着网站：点一下书签，单量和已经派的司机一起过来，NB 里一下都没点。默认是 Ben 的那段 NB 里派了 Chong，照 NB 的，不标派错
    async () => {
      const x = await desk('link', `nb.assign('33014', 1, 116, '90011'); nb.assign('33014', 117, 233, '90004'); nb.assign('33014', 234, 349, '90020'); nb.assign('33018', 1, 143, '90002')`); await x.go(true); await x.run(9000);
      A.deepEqual(await x.clicks(), []); A.deepEqual((await x.board()).filter(r => !/^33019|^33026/.test(r)), ['33014-3-1 2566 1-116 90011', '33014-3-2 90004 117-233 90004', '33014-3-3 13952 234-349 90020', '33018-2-1 90002 1-143 90002', '33018-2-2 90017 144-302 ']);
      A.match(await x.say(), /33026 的号段填好了[^]*号段 3 \/ 4 条[^]*派司机 4 \/ 10 段/); let t = await x.site.innerText('body'); A.equal(t.match(/✓ NB 已派/g).length, 2); A.match(t, /NB 里等转单/); A.doesNotMatch(t, /NB 派了/); await x.shot(x.site, '1');
      // 读过一次以后，再派别人就是派错，要说
      await x.nb.evaluate(() => { nb.assign('33018', 144, 302, '90011'); }); await x.run(9000); A.match((await x.board())[4] + (await x.say()), /33018-2-2 90017 144-302 90011/); await nav(x.site, '2 NB 排单'); A.match(await x.site.innerText('body'), /派错/);
      // 在网站上点「去 NB 排」：NB 那边勾好整条线；网站写着排到哪一步，自己翻到那条
      await x.site.getByRole('button', { name: /^33019/ }).click(); await x.run(500); await x.site.getByRole('button', { name: /去 NB 排 33019/ }).click(); await x.run(1500); A.match(await x.say(), /NB：正在准备 33019/); await x.idle(); A.match(await x.panel(), /正在排 33019/); A.equal(await x.nb.evaluate(() => nb.s.checked.length), 173); await x.run(3000);
      A.match(await x.say(), /NB：正在排 33019，这一步：排单/); A.match(await x.site.innerText('nav[aria-label="每条线"]'), /33019\s*173\s*正在排/); await x.shot(x.site, '2'); await x.shot(x.nb, '2-nb');
      // 存好了：网站还没送来时先写平常是谁；送来了照网站的，那边换过人就写换的那个
      await x.tap('排单'); await x.tap('开始排单'); await x.tap('应用此结果'); await x.press('圈好 2 个区'); await x.tap('确认并入库'); await x.nb.evaluate(() => [...document.querySelectorAll('.el-message-box button')].find(b => b.innerText.trim() === '确认并入库').click()); await x.run(9000); await x.run(6000);
      const adv = await x.nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.advice')?.innerText || document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText); A.match(adv, /33019 建议派给[^]*1 区 1-86[^]*90019 Julio[^]*选中[^]*2 区 87-173[^]*90023 Ismail[^]*选中/); await x.shot(x.nb, '3-advice'); log('连着网站');
    },
    // 网站上点「去 NB 选中」：勾的就是那一段，派给谁由人点
    async () => {
      const x = await desk('tick', `nb.assign('33018', 1, 143, '90002')`); await x.go(true); await x.run(9000); await nav(x.site, '2 NB 排单'); await x.site.getByRole('button', { name: /^33018/ }).click(); await x.run(500); await x.site.getByRole('button', { name: '去 NB 选中' }).click(); await x.run(500); await x.idle();
      A.equal(await x.nb.evaluate(() => nb.s.checked.length), 159); A.match(await x.panel(), /90017/); await x.tap('分配司机'); A.equal(await x.nb.evaluate(() => nb.s.sel), '90017'); A.ok(!(await x.clicks()).includes('确认派单')); await x.tap('确认派单', 4000); await x.run(6000); A.match((await x.board()).find(r => r.startsWith('33018-2-2')), / 90017$/); log('去 NB 选中');
    },
    // 没连网站：读完号段，「派司机」照默认的先列好，可以换人；自己在 NB 里勾了一段就点「分配司机」，号一样填好
    async () => {
      const x = await desk('alone', ''); await x.go(false); A.doesNotMatch(await x.panel(), /平常|默认司机列/); await x.press('读号段'); let p = await x.panel(); A.match(p, /照默认司机列的。今天谁休息、换了谁，就在这里换/); A.deepEqual(await x.jobs(), ['33014 1-116 90008', '33014 117-233 90004', '33014 234-349 90020', '33018 1-143 90002', '33018 144-302 90017', '33026 1-60 90001', '33026 61-132 90018', '33026 133-203 90024']);
      const who = x.ui('[aria-label="33014 1-116 谁跑"]'); A.match(await who.evaluate(e => e.selectedOptions[0].text), /Ben 90008（默认）/); await x.shot(x.nb, '1'); await who.selectOption('90011'); await x.run(500); A.equal((await x.jobs())[0], '33014 1-116 90011');
      await x.job('33014 1-116', j => j.getByRole('button', { name: '选中' }).click()); await x.idle(); A.equal(await x.nb.evaluate(() => nb.s.checked.length), 116); await x.tap('分配司机'); A.equal(await x.nb.evaluate(() => nb.s.sel), '90011'); await x.tap('确认派单', 6000); A.equal((await x.jobs())[0], '33014 1-116 90011 ok');
      await x.tap('清空', 500); await x.nb.evaluate(() => { nb.s.checked = nb.all.find(l => l.no === '33014').list.filter(o => o.zone === 2).map(o => o.id); }); await x.run(3000); await x.tap('分配司机'); A.equal(await x.nb.evaluate(() => nb.s.sel), '90004', await x.panel()); A.equal((await x.jobs()).find(j => /117-233/.test(j)), '33014 117-233 90004 picked'); await x.tap('取消', 500); log('没连网站');
      // 复制的单量里带着已经派的，贴到网站：单量、号段、司机一次填好
      await x.nb.evaluate(() => navigator.clipboard.writeText('')); await x.nb.bringToFront(); await x.press('清空').catch(() => {}); await x.ui('button:text-is("复制单量")').click(); const text = await x.nb.evaluate(() => navigator.clipboard.readText()); A.match(text, /^NB单量[^]*\nNB号段[^]*33014\t-\t1-116\t116\t90011\tK2J\t1\n/);
      await x.site.bringToFront(); await x.site.getByRole('button', { name: '粘贴单量' }).click(); await x.site.locator('textarea').fill(text); A.match(await x.site.innerText('[role=dialog]'), /4 条线，共 1027 单/); await x.site.getByRole('button', { name: '生成排线' }).click(); await x.run(1000); A.equal((await x.board())[0], '33014-3-1 2566 1-116 90011'); A.match(await x.site.innerText('body'), /1 段的司机照 NB 里派的/); await x.shot(x.site, '3'); log('复制单量带着司机');
    },
  ];
  await Promise.all(all.map(f => f())); A.deepEqual(errs, []); console.log('已派的司机、默认司机、两边联动跑通'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
