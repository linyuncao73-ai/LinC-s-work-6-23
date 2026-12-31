/* 和中介（DSP）配合的一晚：先派到主账号 → 发消息 → 他只回名字 → 自己找到子账号 → 去 NB 转单。npm run build && node e2e/dsp.cjs [截图目录] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const NB = 'https://manage.neighbourexpress.com', SITE = 'https://linyuncao73-ai.github.io/LinC-s-work-6-23/nb/', zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const LINES = [{ no: '33018', counts: [143, 159] }, { no: '33020', counts: [90, 80] }], NAMES = { 90002: 'Alawi Main', 90017: 'Parfait Main', 90003: 'Chris Main', 90002001: 'Adam Test', 90002002: 'Bilal Test', 90002003: 'Bilal Other', 90017003: 'Carl Test', 90003001: 'Gina Test' };
(async () => {
  const errs = [];
  /** 开好网站和 NB，连上。tag 只写在日志和截图名上 */
  const open = async (english, tag = '') => {
    const name = english ? 'en' : 'zh', label = name + tag, br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1500, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }), w = (zh, en) => (english ? en : zh);
    await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
    await ctx.route(/raw\.githubusercontent\.com/, r => (/zones/.test(r.request().url()) ? r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }) : r.abort()));
    const sentUp = []; await ctx.route(/supabase\.co|tile\.openstreetmap/, r => { sentUp.push(r.request().postData() || ''); r.abort(); });
    await ctx.route(`${SITE}**`, r => { const p = decodeURIComponent(r.request().url().slice(SITE.length).split(/[?#]/)[0]), f = path.join(root, 'dist', p || 'index.html'); return fs.existsSync(f) ? r.fulfill({ body: fs.readFileSync(f), contentType: TYPES[path.extname(f)] || 'application/octet-stream' }) : r.fulfill({ status: 404, body: '' }); });
    const boot = `startMock({ lines: ${JSON.stringify(LINES)}, zones: ${JSON.stringify(zones.templates)}, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; nb.s.whole = true; nb.s.names = ${JSON.stringify(NAMES)};`, page = { '/vue.js': vue, '/mock.js': mock, '/boot.js': boot };
    await ctx.route(`${NB}/**`, r => { const p = new URL(r.request().url()).pathname; return p === '/' ? r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div><script src=/vue.js></script><script src=/mock.js></script><script src=/boot.js></script>' }) : page[p] ? r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: page[p] }) : r.fulfill({ status: 404, body: '' }); });
    ctx.on('page', g => { g.setDefaultTimeout(5000); g.on('pageerror', e => errs.push(`${label}: ${e.message}`)); g.on('dialog', d => { errs.push(`${label}: 不该问 ${d.message()}`); d.dismiss(); }); });
    await ctx.addInitScript(l => { if (location.host.includes('github')) localStorage.setItem('nb_lang', l); if (location.host.includes('neighbour')) localStorage.setItem('nbh_v1', JSON.stringify({ lang: l, pos: [905, 12] })); }, name);
    const run = async (ms, step = 500) => { for (let n = 0; n < ms; n += step) { await ctx.clock.runFor(step); for (const g of ctx.pages()) await g.evaluate(() => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); })).catch(() => {}); } };
    const site = await ctx.newPage(); await site.goto(SITE); await site.getByText(w('第一次用这台电脑', 'First time on this computer')).first().click(); const code = decodeURIComponent((await site.locator('a[href^="javascript:"]').first().getAttribute('href')).slice(11));
    const pop = ctx.waitForEvent('page'); await site.getByRole('button', { name: w('打开 NB', 'Open NB'), exact: true }).click(); const nb = await pop; await nb.waitForURL(/^https/); await nb.waitForLoadState(); await nb.evaluate(c => { (0, eval)(c); }, code); await run(6000);
    const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), idle = async () => { for (let i = 0; i < 200; i++) { await run(300, 300); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error(await panel()); };
    const tap = async (t, ms = 700) => { await nb.evaluate(t => { const all = [...document.querySelectorAll('button,.bottom-bar__assign-btn')].filter(b => b.innerText.trim() === t && !b.disabled && b.getClientRects().length), b = all.find(b => b.closest('.el-message-box,.el-dialog')) || all[0]; if (!b) throw new Error('没有 ' + t); b.click(); }, t); if (ms) await run(ms, 350); };
    const rows = () => site.evaluate(() => Object.fromEntries(JSON.parse(localStorage.getItem('nb_dispatch_routes')).map(r => [r.routeNum, `${r.driverId} ${r.driverName} ${r.nbAssigned || ''}`.trim()]))), nav = n => site.locator('header nav').getByRole('button', { name: n, exact: true }).click(), clip = () => site.evaluate(() => navigator.clipboard.readText()), text = async () => (await site.innerText('main')).replace(/[ \t]+/g, ' ');
    const card = t => site.locator('section', { has: site.getByRole('heading', { name: t, exact: true }) }), shot = (g, n, o = {}) => (shots ? g.screenshot({ path: path.join(shots, `dsp-${label}-${n}.png`), ...o }) : null);

    /** 人点「转单」，看清名字，点两次「确定」 */
    const give = async id => { await tap('转单', 0); await run(3500); A.equal(await nb.evaluate(() => nb.s.toSel), id); await tap('确定', 1300); await nb.locator('.el-dialog', { hasText: '确认转单' }).getByRole('button', { name: '确定' }).click(); await run(9000); await idle(); await run(3000); };
    return { name, label, br, w, run, site, nb, ui, panel, idle, tap, rows, nav, clip, text, card, shot, give, sentUp };
  };
  const night = async english => {
    const { name, br, w, run, site, nb, ui, panel, idle, tap, rows, nav, clip, text, card, shot, sentUp } = await open(english);
    // 名单自己过来：没贴过总表。只有渥太华的
    const reg = await site.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_registry'))); A.equal(reg['90002001'].name, 'Adam Test'); A.equal(reg['20061']?.name === 'Montreal', false); A.equal(await nb.evaluate(() => JSON.stringify(localStorage).includes('Adam')), false);
    await ui(`button:text-is("${w('读号段', 'Read ranges')}")`).click(); await idle(); await run(3000);
    // 先派到主账号：照面板上的「选中」，人点「分配司机」「确认派单」
    A.match(await panel(), new RegExp(w('Alawi 大号', 'Alawi main ID'))); for (const [no, a, b, id] of [['33018', 1, 143, '90002'], ['33018', 144, 302, '90017']]) await nb.evaluate(([no, a, b, id]) => nb.assign(no, a, b, id), [no, a, b, id]); await ui(`button:text-is("${w('读派单结果', 'Read assignments')}")`).click(); await idle(); await run(3000);
    A.equal((await rows())['33018-2-1'], '90002 Alawi 90002');

    // 发消息：卡上有主账号、几段没报；复制以后才有「复制催单」
    await nav(w('3 发群', '3 Messages')); const alawi = card('ALAWI'); A.match(await alawi.innerText(), new RegExp(w('主账号 90002\\s*报了 0 / 2 段', 'Main ID 90002\\s*0 of 2 have a driver'))); A.match(await alawi.innerText(), new RegExp(w('在主账号上', 'on the main ID'))); await shot(site, '1-cards', { fullPage: true });
    await alawi.getByRole('button', { name: '90002', exact: true }).click(); A.equal(await clip(), '90002'); A.equal(await alawi.getByRole('button', { name: w('复制催单', 'Copy reminder') }).count(), 0);
    await alawi.getByRole('button', { name: w('复制', 'Copy'), exact: true }).click(); A.match(await clip(), /^\*ALAWI\* \| 12\/24\/2026/); await alawi.getByRole('button', { name: w('复制催单', 'Copy reminder') }).click(); A.match(await clip(), /Still waiting for a driver on:\n• #33018-1NB \[1-143\] \[143\]\n• #33020-2NB/);
    // 他只回名字：找得到的填上，重名的说清楚是哪两个
    await alawi.getByRole('button', { name: w('贴回复', 'Paste the reply') }).click(); const box = site.getByRole('dialog'); await box.locator('textarea').fill('[9:33 p.m., 2026-12-23] Alawi: 18-1 Adam\n20-2 Bilal'); await box.getByRole('button', { name: w('读一下', 'Read it') }).click(); await run(500);
    A.match(await box.innerText(), new RegExp(w('叫这个名字的有 2 个：Bilal Test 90002002、Bilal Other 90002003[^]*90002001\\s*Adam Test\\s*回复只写了「Adam」，照名字找到的', '2 drivers have this name: Bilal Test 90002002, Bilal Other 90002003[^]*90002001\\s*Adam Test\\s*Reply only said "Adam"'))); await shot(site, '2-reply');
    // 报了人、没写线：列出他家的几段，点一下就填上。地名、「两条都是」也对得上，写明怎么对上的
    await box.getByRole('button', { name: w('← 改文字', '← Edit the text') }).click(); await box.locator('textarea').fill('Adam 90002001\n90002002'); await box.getByRole('button', { name: w('读一下', 'Read it') }).click(); await run(500); A.match(await box.innerText(), new RegExp(w('没写是哪条线[^]*点他跑的那一段', 'No route given[^]*press the route'))); A.equal(await box.getByRole('button', { name: /33020-2NB/ }).count(), 2); await shot(site, '2b-pick');
    await box.getByRole('button', { name: /33018-1NB/ }).first().click(); A.equal(await box.getByRole('button', { name: /33018-1NB/ }).count(), 0); await box.getByRole('button', { name: /33020-2NB/ }).click(); A.match(await box.innerText(), new RegExp(w('你点的这一段[^]*用这 2 条', 'You picked this one[^]*Use these 2'))); A.equal(await box.getByText(w('这几行没用上', 'These lines were not used')).count(), 0);
    await box.getByRole('button', { name: w('← 改文字', '← Edit the text') }).click(); await box.locator('textarea').fill('Orleans E: Adam'); await box.getByRole('button', { name: w('读一下', 'Read it') }).click(); await run(500); A.match(await box.innerText(), new RegExp(w('照地名 Orleans E 对上的', 'Matched by the place, Orleans E'))); await shot(site, '2c-place');
    await box.getByRole('button', { name: w('用这 1 条', 'Use these 1') }).click(); await run(3000); A.equal((await rows())['33018-2-1'], '90002001 Adam Test 90002');
    // 他自己报的，不叫人重发；重名的问清楚以后直接在卡上选
    A.doesNotMatch(await alawi.innerText(), new RegExp(w('要重发', 'Send it again'))); A.match(await alawi.innerText(), new RegExp(w('报了 1 / 2 段，1 段要在 NB 转单', '1 of 2 have a driver, 1 to transfer in NB')));
    await alawi.getByLabel(w('33020-2NB 的子账号', '33020-2NB driver')).selectOption('90002002'); await run(3000); A.equal((await rows())['33020-2-2'], '90002002 Bilal Test'); A.match(await alawi.innerText(), new RegExp(w('✓ 司机都报齐了', '✓ All drivers are in'))); A.doesNotMatch(await alawi.innerText(), new RegExp(w('要重发', 'Send it again'))); await shot(site, '3-in', { fullPage: true });
    // 没派过的，直接派给子账号，不用先挂主账号
    A.ok((await nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.id} ${j.name} ${j.main}`))).includes('33020 91-170 90002002 Bilal Test '));

    // 从卡上去 NB 转单：勾好，窗口里的人填好，人点两次「确定」，卡上打勾
    await alawi.getByRole('button', { name: w('去 NB 转单', 'Transfer in NB') }).click(); await run(3000); await idle(); A.equal(await nb.evaluate(() => nb.s.picks.length), 143); await tap('转单', 0); await run(3500); A.equal(await nb.evaluate(() => nb.s.toSel), '90002001'); A.match(await panel(), new RegExp(w('✓ 填好了：90002001 Adam Test', '✓ Filled in: 90002001 Adam Test'))); await shot(nb, '4-move');
    await tap('确定', 1300); await nb.locator('.el-dialog', { hasText: '确认转单' }).getByRole('button', { name: '确定' }).click(); await run(9000); await idle(); await run(3000); A.equal((await rows())['33018-2-1'], '90002001 Adam Test 90002001'); A.match(await alawi.innerText(), new RegExp(w('✓ NB 里派好了', '✓ done in NB'))); await shot(site, '5-done', { fullPage: true });

    // 没连网站也行：「转几单给别人」里，从主账号转，直接打子账号的名字
    await run(3000); await ui('.mv-box summary').click(); await ui(`input[aria-label="${w('从谁', 'From')}"]`).fill('90017'); await run(2000); A.ok((await ui('#nbh-who option').evaluateAll(l => l.map(o => o.value))).includes('90017003')); await ui(`input[aria-label="${w('哪几号', 'Numbers')}"]`).fill(w('全部', 'all')); await ui(`input[aria-label="${w('转给谁', 'To')}"]`).fill('carl'); await run(500); A.match(await panel(), new RegExp(w('转给 Carl Test 90017003', 'to Carl Test 90017003')));
    await ui(`.mv button:text-is("${w('勾上', 'Tick')}")`).click(); await idle(); A.match(await panel(), new RegExp(w('勾好了 90017 名下 33018 的 144-302，159 单', 'Ticked 33018 144-302 under 90017: 159 orders')));
    // 网站刷新名单还在；没有口令时名字不上云
    await site.reload(); await run(4000); A.equal(await site.evaluate(() => JSON.parse(localStorage.getItem('nb_dispatch_registry'))['90017003'].name), 'Carl Test'); A.equal(sentUp.some(b => /Adam|Bilal|Carl/.test(b)), false);
    if (english) { await nav('3 Messages'); A.deepEqual((await text()).match(/[\u4e00-\u9fff]+/g), null); } await br.close(); log(name);
  };
  /** 一次回了好几段：一段接一段转，转完就停；转完又换人；网站不知道已经在大号上 */
  const many = async english => {
    const { label, br, w, run, site, nb, ui, panel, idle, rows, nav, card, shot, give } = await open(english, '-many'), jobs = () => nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from}-${j.to} ${j.main}>${j.id} ${j.state}`)), press = t => ui(`button:text-is("${t}")`).click();
    await press(w('读号段', 'Read ranges')); await idle(); await run(3000); await nb.evaluate(() => { nb.assign('33018', 1, 143, '90002'); nb.assign('33018', 144, 302, '90017'); }); await press(w('读派单结果', 'Read assignments')); await idle(); await run(3000);
    // 回复到了：两段要转，一段没派过，直接派给子账号。网站说清楚，面板分开列
    await nav(w('3 发群', '3 Messages')); await card('ALAWI').getByLabel(w('33020-2NB 的子账号', '33020-2NB driver')).selectOption('90002002');
    for (const [team, reply] of [['ALAWI', '18-1 90002001 Adam'], ['PARFAIT', '18-2 90017003 Carl']]) {
      await card(team).getByRole('button', { name: w('贴回复', 'Paste the reply') }).click(); const box = site.getByRole('dialog'); await box.locator('textarea').fill(reply); await box.getByRole('button', { name: w('读一下', 'Read it') }).click(); await run(500); await box.getByRole('button', { name: w('用这 1 条', 'Use these 1') }).click(); await run(500);
      A.match(await site.innerText('body'), new RegExp(w('1 条已填到表上。1 段要转给子账号', '1 filled in\\. 1 to transfer to sub-accounts'))); await run(3000);
    }
    A.match(await panel(), new RegExp(w('转给子账号\\s*还有 2 段[^]*33018 1-143[^]*33018 144-302[^]*派司机\\s*还有 2 段[^]*33020 1-90', 'Transfer to sub-accounts\\s*2 left[^]*33018 1-143[^]*33018 144-302[^]*Assign drivers\\s*2 left[^]*33020 1-90'))); await shot(nb, '1-panel');
    A.match(await site.innerText('main'), new RegExp(w('2 段要转给子账号：33018-1NB → Adam Test，33018-2NB → Carl Test', '2 ranges to transfer to sub-accounts: 33018-1NB → Adam Test, 33018-2NB → Carl Test'))); await shot(site, '2-bar', { fullPage: true });
    // 网站上点一次，后面的自己勾；没派过的不会跟着勾
    await site.getByRole('button', { name: w('去 NB 一段一段转', 'Transfer them one by one in NB') }).click(); await run(3000); await idle(); A.equal(await nb.evaluate(() => nb.s.picks.length), 143); await give('90002001'); await run(3000); await idle();
    A.equal(await nb.evaluate(() => nb.s.picks.length), 159); await give('90017003'); await run(4000); await idle(); A.deepEqual(await jobs(), ['33018 1-143 90002>90002001 ok', '33018 144-302 90017>90017003 ok', '33020 1-90 >90003 ', '33020 91-170 >90002002 ']); A.equal(await nb.evaluate(() => __nbHelper.state.run || __nbHelper.state.flow), false);
    A.deepEqual([(await rows())['33018-2-1'], (await rows())['33018-2-2']], ['90002001 Adam Test 90002001', '90017003 Carl Test 90017003']); A.doesNotMatch(await panel(), new RegExp(w('转给子账号', 'Transfer to sub-accounts')));
    // 转完他又换人：从原来那个人名下转。中间读过一次派单结果，换的人也不会被冲掉
    await card('ALAWI').getByLabel(w('33018-1NB 的子账号', '33018-1NB driver')).selectOption('90002002'); await run(3000); A.match(await card('ALAWI').innerText(), new RegExp(w('NB 里还是 90002001', 'still 90002001 in NB'))); A.match(await panel(), new RegExp(w('90002001 → 90002002 Bilal Test', '90002001 → 90002002 Bilal Test')));
    await ui('button', { hasText: new RegExp(w('^(重读|读派单结果)$', '^(Read again|Read assignments)$')) }).last().click(); await idle(); await run(3000); A.equal((await rows())['33018-2-1'], '90002002 Bilal Test 90002001'); A.doesNotMatch(await site.innerText('body'), new RegExp(w('照 NB 的改', 'Use what NB has')));
    await card('ALAWI').getByRole('button', { name: w('去 NB 转单', 'Transfer in NB') }).click(); await run(3000); await idle(); await give('90002002'); A.equal((await rows())['33018-2-1'], '90002002 Bilal Test 90002002'); A.match(await card('ALAWI').innerText(), new RegExp(w('✓ NB 里派好了', '✓ done in NB')));
    // 有人在 NB 里自己派到大号上了，网站不知道：点「选中」自己改成转单
    await nb.evaluate(() => nb.assign('33020', 91, 170, '90002')); await run(1500); await ui('.job:has-text("33020 91-170") button').click(); await idle(); A.deepEqual((await jobs()).filter(j => /91-170/.test(j)), ['33020 91-170 90002>90002002 picked']); await run(3000); A.equal((await rows())['33020-2-2'], '90002002 Bilal Test 90002'); await give('90002002'); A.equal((await rows())['33020-2-2'], '90002002 Bilal Test 90002002');
    // 整条线都派完了也一样，这时 NB 的「区域」里已经没有这条线
    await card('CHRIS').getByLabel(w('33020-1NB 的子账号', '33020-1NB driver')).selectOption('90003001'); await run(3000); await nb.evaluate(() => nb.assign('33020', 1, 90, '90003')); await run(1500); await ui('.job:has-text("33020 1-90") button').click(); await idle(); await give('90003001'); A.equal((await rows())['33020-2-1'], '90003001 Gina Test 90003001');
    await br.close(); log(label);
  };
  /** 最省事的走法：在网站上按一下 Ctrl + V，几家一起，一个按钮去 NB 转；后来又说换人，不写线号 */
  const quick = async english => {
    const { label, br, w, run, site, nb, ui, panel, idle, rows, nav, shot, give } = await open(english, '-quick'), press = t => ui(`button:text-is("${t}")`).click(), box = site.getByRole('dialog');
    const paste = async t => { await site.bringToFront(); await site.evaluate(t => navigator.clipboard.writeText(t), t); await site.keyboard.press('Control+V'); await run(500); };
    await press(w('读号段', 'Read ranges')); await idle(); await run(3000); await nb.evaluate(() => { nb.assign('33018', 1, 143, '90002'); nb.assign('33018', 144, 302, '90017'); }); await press(w('读派单结果', 'Read assignments')); await idle(); await run(3000);
    await paste('see you tomorrow'); A.equal(await box.count(), 0);
    await paste('[9:33 p.m., 2026-12-23] Alawi: 18-1 90002001 Adam\n20-2 90002009 Hugo\n[9:40 p.m., 2026-12-23] Parfait: 18-2 Carl'); const said = await box.innerText();
    A.match(said, new RegExp(w('90002 Alawi[^]*90002001\\s*Adam Test[^]*NB 里在 90002 名下，要转单', '90002 Alawi[^]*90002001\\s*Adam Test[^]*Under 90002 in NB. Needs a transfer'))); A.match(said, new RegExp(w('NB 的名单里没有 90002009，多半打错了', '90002009 is not on the NB driver list'))); await shot(site, '1-paste');
    await box.getByRole('button', { name: w('用这 2 条，去 NB 转 2 段', 'Use these 2, transfer 2 in NB') }).click(); await run(3000); await idle(); A.equal(await nb.evaluate(() => nb.s.picks.length), 143); await give('90002001'); await run(3000); await idle(); A.equal(await nb.evaluate(() => nb.s.picks.length), 159); await give('90017003');
    A.deepEqual([(await rows())['33018-2-1'], (await rows())['33018-2-2']], ['90002001 Adam Test 90002001', '90017003 Carl Test 90017003']);
    await nav(w('3 发群', '3 Messages')); await paste("Adam can't come tomorrow"); A.match(await box.innerText(), new RegExp(w('Adam 跑 33018-1，像是要换人，没说清换成谁', 'Adam runs 33018-1. This looks like a change'))); await box.getByRole('button', { name: w('取消', 'Cancel') }).click();
    await paste('Adam -> 90002002'); A.match(await box.innerText(), new RegExp(w('90002001 Adam Test[^]*90002002\\s*Bilal Test[^]*NB 里在 90002001 名下，要转单', '90002001 Adam Test[^]*90002002\\s*Bilal Test[^]*Under 90002001 in NB'))); await shot(site, '2-swap');
    await box.getByRole('button', { name: w('用这 1 条，去 NB 转 1 段', 'Use these 1, transfer 1 in NB') }).click(); await run(3000); await idle(); await give('90002002'); A.equal((await rows())['33018-2-1'], '90002002 Bilal Test 90002002'); await br.close(); log(label);
  };
  await Promise.all([night(false), night(true), many(false), many(true), quick(false), quick(true)]); A.deepEqual(errs, []); console.log('和中介配合从头到尾跑通');
})().catch(e => { console.error(e); process.exit(1); });
