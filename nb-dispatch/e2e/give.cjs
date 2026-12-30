/* 试用书签从头到尾：12 条线自己排完，再照表把司机派完。然后是各种不对的情况。npm run build && node e2e/give.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), usual = JSON.parse(read('src/data/defaults.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const NEW = { unscheduled: 999 }, ALL = [['33012', 90, 80, 85], ['33014', 116, 117, 116], ['33015', 100, 95, 90], ['33017', 120, 125], ['33018', 143, 159], ['33019', 86, 87], ['33020', 90, 80], ['33024', 100, 96], ['33025', 80, 41], ['33026', 60, 72, 71], ['33030', 95, 93, 90], ['33034', 88, 84, 80]].map(([no, ...counts]) => ({ no, counts, ...NEW }));
const FEW = [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87] }];
(async () => {
  const br = await chromium.launch(), errs = [];
  const desk = async (name, lines, set = '') => {
    const ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => { const u = r.request().url(), json = /zones/.test(u) ? zones : /defaults/.test(u) ? usual : null; return json ? r.fulfill({ json, headers: { 'access-control-allow-origin': '*' } }) : r.abort(); }); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    await ctx.route(`${SITE}**`, r => { const f = path.join(root, 'dist', decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]) || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const nb = await ctx.newPage(), asked = []; nb.setDefaultTimeout(5000); nb.on('pageerror', e => errs.push(`${name}: ${e.message}`)); let yes = true; nb.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); });
    await nb.goto(SITE); await nb.getByText('第一次用这台电脑').click(); const code = decodeURIComponent((await nb.locator('a', { hasText: 'NB 自动排线（试用）' }).getAttribute('href')).slice(11));
    await nb.route('https://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' })); await nb.goto('https://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock });
    await nb.evaluate(([l, z, who, set]) => { startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.names = { ...who, 90026: 'Ebtesam' }; nb.s.whole = true; (0, eval)(set); }, [lines, zones.templates, usual.who, set]); await ctx.clock.runFor(500); await nb.evaluate(c => { (0, eval)(c); }, code); await ctx.clock.runFor(1500);
    const x = { nb, asked, no: () => { yes = false; }, ui: (f, o) => nb.locator('#nb-helper').locator(f, o), panel: () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), busy: () => nb.evaluate(() => __nbHelper.state.busy),
      until: async (f, m, n = 400, ms = 500) => { for (let i = 0; i < n; i++) { await ctx.clock.runFor(ms); if (await f()) return; } throw new Error(`${name} ${m}\n${await x.busy()}\n${await x.panel()}`); }, idle: () => x.until(async () => !(await x.busy()), '做太久', 1500), press: async t => { await x.ui(`button:text-is("${t}")`).first().click(); await ctx.clock.runFor(200); },
      ask: () => x.until(async () => /等你看/.test(await x.busy()), '没停下来'), start: async () => { await x.ui('button', { hasText: /^派这 \d+ 段/ }).click(); await ctx.clock.runFor(200); }, run: ms => ctx.clock.runFor(ms),
      real: () => nb.evaluate(() => { const o = {}; for (const l of nb.all) for (const i of l.list) { const w = nb.real.get(i.id) || '-', k = `${l.no} ${w}`; o[k] = (o[k] || 0) + 1; } return o; }), jobs: () => nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.id} ${j.state}`.trim())), count: t => nb.evaluate(t => clicks.filter(c => c === t).length, t), windows: () => nb.evaluate(() => [...document.querySelectorAll('.el-dialog,.el-message-box')].filter(e => e.getClientRects().length).length),
      tap: t => nb.evaluate(t => { const b = [...document.querySelectorAll('.el-dialog button')].filter(b => b.innerText.trim() === t && b.getClientRects().length); b[0].click(); }, t), shot: n => (shots ? nb.screenshot({ path: path.join(shots, `give-${name}-${n}.png`) }) : null), veil: () => nb.evaluate(() => !document.querySelector('#nb-helper').shadowRoot.querySelector('.veil').hidden) }; return x;
  };
  const all = [
    // 12 条线：看一遍，第一条存之前停一下，剩下的自己排；派司机第一段停一下，剩下的自己派
    async () => {
      const x = await desk('all', ALL); await x.press('先看会怎么圈（不动 NB）'); await x.idle(); await x.ui('button', { hasText: /^先排 33/ }).click(); await x.ask(); await x.press('圈对了，存进 NB'); await x.idle(); await x.ui('button', { hasText: /^排剩下的 11 条/ }).click(); await x.idle(); log('12 条线排完');
      let p = await x.panel(); A.match(p, /排好 11 条/); const n = +p.match(/派这 (\d+) 段/)[1]; A.ok(n >= 28, p); A.equal(await x.count('确认派单'), 0); await x.shot('1');
      await x.start(); A.match(x.asked.at(-1), new RegExp(`照表派 ${n} 段[^]*中介 \\d+ 段先派到大号上[^]*Yousouf|照表派 ${n} 段[^]*还没定司机，先不派`)); await x.ask(); p = await x.panel(); A.match(p, /填好了，还没派[^]*看 NB 的窗口/); A.equal(await x.count('确认派单'), 0); A.equal(await x.veil(), false); await x.shot('2'); await x.press('对，派');
      await x.until(async () => /（9\/\d+）/.test(await x.busy()), '没往下派'); A.equal(await x.veil(), true); await x.shot('3'); await x.idle(); p = await x.panel(); await x.shot('4'); A.match(p, new RegExp(`派好 ${n} 段`)); A.doesNotMatch(p, /失败|没派成/);
      const jobs = await x.jobs(), real = await x.real(); for (const j of jobs) { const [no, r, id, st] = j.split(' '); if (st === 'ok') A.ok(real[`${no} ${id}`] >= r.split('-').reduce((a, b) => b - a + 1), j); } A.equal(jobs.filter(j => / ok$/.test(j)).length, n); A.deepEqual(Object.keys(real).filter(k => / -$/.test(k)), ['33012 -']); /* 33012 第 2 段平常的人没有 NB 号，不派 */ for (const t of ['重置', '转单', '清除排单']) A.equal(await x.count(t), 0, t); log(`12 条线派完，${n} 段`);
    },
    // NB 撞号（Duplicate）：刷新再来一次；查不到的号跳过，别的接着派；NB 记成别人马上停
    async () => {
      const x = await desk('wrong', FEW); await x.press('读号段'); await x.idle(); await x.nb.evaluate(() => { nb.s.dup = true; }); await x.start(); await x.ask(); await x.press('对，派'); await x.run(2000); await x.ask(); /* 第一段还没派成，刷新以后再看一次 */ await x.press('对，派'); await x.idle(); A.match(await x.panel(), /派好 7 段/); A.deepEqual(await x.real(), { '33014 90008': 116, '33014 90004': 117, '33014 90020': 116, '33018 90002': 143, '33018 90017': 159, '33019 90019': 86, '33019 90023': 87 }); log('撞号再来一次');
    },
    async () => {
      const x = await desk('stop', FEW); await x.press('读号段'); await x.idle(); // 人说不对：窗口关掉，一段都没派
      await x.start(); await x.ask(); await x.press('不对，不派'); await x.idle(); A.deepEqual(Object.keys(await x.real()), ['33014 -', '33018 -', '33019 -']); A.equal(await x.windows(), 0); A.match(await x.panel(), /停了/); A.equal(await x.veil(), false);
      // 人自己点了 NB 的「取消」，也是不派；自己点了「确认派单」，就接着派
      await x.start(); await x.ask(); await x.tap('取消'); await x.idle(); A.deepEqual(Object.keys(await x.real()), ['33014 -', '33018 -', '33019 -']); await x.start(); await x.ask(); await x.tap('确认派单'); await x.until(async () => /（3\/7）/.test(await x.busy()), '没接着派');
      // 做到一半点「停」：放手，派到哪算到哪
      await x.nb.evaluate(() => { [...document.querySelector('#nb-helper').shadowRoot.querySelectorAll('.card button')].find(b => b.innerText === '停').click(); }); await x.until(async () => !(await x.busy()), '停不下来', 60); await x.run(6000); const ok = (await x.jobs()).filter(j => / ok$/.test(j)).length, got = Object.keys(await x.real()).filter(k => !/-$/.test(k)).length; A.ok(ok >= 2 && ok <= 3, String(ok)); A.equal(ok, got); A.equal(await x.veil(), false);
      if (await x.windows()) await x.tap('取消'); await x.run(3000); await x.start(); await x.idle(); A.match(await x.panel(), new RegExp(`派好 ${7 - ok} 段`)); /* 看过一次就不再停 */ log('不对、取消、停');
    },
    // 看的时候在窗口里改选了别人：不照派。NB 查不到人：跳过，连着两段就停。NB 记成了别人：马上停，不往下派
    async () => {
      const x = await desk('bad', FEW); await x.press('读号段'); await x.idle(); await x.start(); await x.ask(); await x.nb.evaluate(() => { nb.s.sel = '90011'; nb.s.rows = ['90011']; }); await x.run(300); await x.press('对，派'); await x.run(3000); A.equal(await x.count('确认派单'), 0); await x.ask(); await x.press('不对，不派'); await x.idle(); A.match(await x.panel(), /33014 1-116：窗口变过了，没派/);
      await x.nb.evaluate(() => { nb.s.nobody = true; }); await x.start(); await x.idle(); let p = await x.panel(); A.match(p, /连着两段没派成，先停下/); A.match(p, /33014 1-116：NB 里没查到 90008/); A.equal(await x.count('确认派单'), 0); A.equal(await x.windows(), 0);
      await x.nb.evaluate(() => { nb.s.nobody = false; nb.s.wrong = '90011'; }); await x.start(); await x.ask(); await x.press('对，派'); await x.idle(); p = await x.panel(); A.match(p, /派成了 90011，应该是 90008。先别往下派，告诉 Lin/); A.deepEqual(await x.real(), { '33014 90011': 116, '33014 -': 233, '33018 -': 302, '33019 -': 173 }); log('改选、查不到、派成别人');
    },
    async () => {
      const x = await desk('other', FEW, 'nb.s.bad = true'); await x.press('读号段'); await x.idle(); x.no(); await x.start(); await x.run(3000); A.equal(await x.busy(), ''); A.equal(await x.count('分配司机'), 0); /* 问的时候点了取消 */ log('问的时候点取消');
      // 别的电脑刚派掉一段：跳过，别的照派
      const y = await desk('taken', FEW); await y.press('读号段'); await y.idle(); await y.nb.evaluate(() => { const l = nb.all.find(a => a.no === '33014').list.filter(o => o.zone === 2); l.forEach(o => nb.real.set(o.id, '90011')); nb.assign('33014', 117, 233, '90011'); }); await y.start(); await y.ask(); await y.press('对，派'); await y.idle(); const r = await y.real(); A.equal(r['33014 90011'], 117); A.equal(r['33014 90004'], undefined); A.equal(r['33019 90023'], 87); log('别人先派了一段');
    },
  ];
  await Promise.all(all.map(f => f())); A.deepEqual(errs, []); console.log('排线、派司机从头到尾跑通'); await br.close();
})().catch(e => { console.error(e); process.exit(1); });
