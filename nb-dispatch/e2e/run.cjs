/* 整圈跑一遍：npm run build && node e2e/run.cjs [截图目录]。要 Playwright；CI 不跑这个 */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`);
const zones = JSON.parse(fs.readFileSync(path.join(root, 'src/data/zones.json'), 'utf8')), vue = fs.readFileSync(path.join(root, 'node_modules/vue/dist/vue.global.prod.js'), 'utf8'), mock = fs.readFileSync(path.join(__dirname, 'mock-nb.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, 'dist', q.url.split('?')[0] === '/' ? 'index.html' : decodeURIComponent(q.url.split('?')[0])); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [
  { no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87], test: true }, { no: '33020', counts: [70, 66] },
  { no: '33025', counts: [80, 41] }, { no: '33026', counts: [60, 72, 71] }, { no: '33030', counts: [55, 49], broken: true },
];
(async () => {
  await new Promise(r => server.listen(4181, r));
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 });
  await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') }); // 渥太华 12/23 晚上 9 点
  await ctx.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(), nb = await ctx.newPage(), errs = [];
  for (const [n, g] of [['网站', site], ['NB', nb]]) g.on('pageerror', e => errs.push(`${n}: ${e.message}`));
  const dialogs = []; let answer = true; for (const g of [site, nb]) g.on('dialog', d => { dialogs.push(d.message()); return answer ? d.accept(d.type() === 'prompt' ? d.defaultValue() : undefined) : d.dismiss(); });
  const text = async g => (await g.innerText('body')).replace(/[ \t]+/g, ' '), clip = () => site.evaluate(() => navigator.clipboard.readText());
  const shot = (g, n, o = {}) => (shots ? g.screenshot({ path: path.join(shots, `${n}.png`), ...o }) : null);
  const who = zone => site.getByLabel(`${zone} 谁跑`, { exact: true }).inputValue();
  const nav = name => site.locator('header nav').getByRole('button', { name, exact: true });
  const paste = async (sel, t) => { await site.bringToFront(); await site.evaluate(v => navigator.clipboard.writeText(v), t); await site.locator(sel).click(); await site.keyboard.press('Control+V'); };

  // ---- 网站首页：日期对、书签能取到
  await site.goto('http://localhost:4181/'); let t = await text(site);
  A.match(t, /排 12\/24\/2026 的班/); await shot(site, '01-home');
  const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href'); A.match(href, /^javascript:/);

  // ---- 装完书签在网站上点一下：对的说对，旧的说旧。书签自己的面板不留在网站上。另开一个不用假时钟的窗口，假时钟会盖掉浏览器的「怎么打开的」
  {
    const own = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], deviceScaleFactor: shots ? 2 : 1 }), g = await own.newPage(); g.on('pageerror', e => errs.push(`验书签: ${e.message}`)); await own.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
    const open = () => g.goto('http://localhost:4181/'), tap = c => g.evaluate(x => { (0, eval)(x); }, c), code = decodeURIComponent(href.slice(11)), left = () => g.evaluate(() => [document.querySelectorAll('#nb-helper').length, '__nbHelper' in window, localStorage.getItem('nb_bookmark_tried')]), btn = n => g.getByRole('button', { name: n, exact: true });
    await open(); for (let i = 0; i < 2; i++) { await tap(code); await g.getByRole('status', { name: '书签装对没有' }).getByText('✓ 书签装好了').waitFor(); A.deepEqual(await left(), [0, false, null]); if (!i) { await btn('关掉').click(); A.equal(await g.getByRole('status', { name: '书签装对没有' }).count(), 0); } }
    await shot(g, '01b-bookmark-ok'); await tap(code.replace(/VER="[^"]+"/, 'VER="12-20"')); await g.getByRole('alert').getByText('这个书签是旧的').waitFor(); A.deepEqual(await left(), [0, false, null]); await btn('关掉').click();
    // 上一版跟不上 NB 12/29 的改版，也要换
    await tap(code.replace(/VER="[^"]+"/, 'VER="12-29b"')); await g.getByRole('alert').getByText('这个书签是旧的').waitFor(); await g.getByRole('alert').getByText('它是 12-29b，最新的是').waitFor(); await shot(g, '01b2-bookmark-old');
    // 刚装过、没验过，网站又被打开一遍：问是不是点了书签。刷新不问，验过不问，说了不是就不再问
    const asks = () => g.getByText('刚才点的是书签吗？').count(), copyCode = async () => { await btn('去重装').click(); await btn('复制书签代码').click(); await btn('已复制 ✓').waitFor(); };
    await copyCode(); A.equal(await g.evaluate(() => navigator.clipboard.readText()), href); await g.reload(); A.equal(await asks(), 0); await open(); A.equal(await asks(), 1); await shot(g, '01c-bookmark-jumped');
    await copyCode(); await shot(g, '01d-install', { fullPage: true }); await tap(code); await g.getByRole('status', { name: '书签装对没有' }).waitFor(); await open(); A.equal(await asks(), 0);
    const tried = (hours = 0) => g.evaluate(h => localStorage.setItem('nb_bookmark_tried', String(Date.now() - h * 3600000)), hours);
    await tried(); await open(); await btn('不是，关掉').click(); await open(); A.equal(await asks(), 0); await tried(25); await open(); A.equal(await asks(), 0);
    // 白天装、晚上才用也问；贴过书签复制的表就不问了
    await tried(8); await open(); A.equal(await asks(), 1); await g.evaluate(() => navigator.clipboard.writeText('NB单量\tTHIRD202612231200\t书签 12-24b\n33014\t349')); await g.getByRole('button', { name: '粘贴单量' }).click(); await g.locator('textarea').click(); await g.keyboard.press('Control+V'); A.equal(await asks(), 0); await open(); A.equal(await asks(), 0); await own.close();
  }
  log('装完书签当场验');

  // ---- NB 页面：停在「司机」那边也认得，要用到「区域」时自己切过去。12/29 以前的 NB 切走了就看不到，点一下「再找一次」
  await nb.route('http://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' }));
  const openNb = async (fmt, older = false) => { await nb.goto('http://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z, f, o]) => startMock({ lines: l, zones: z, driverFormat: f, older: o }), [LINES, zones.templates, fmt, older]); };
  const runBookmark = () => nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href.slice(11));
  const ui = f => nb.locator('#nb-helper').locator(f), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
  const click = async name => { await nb.bringToFront(); await ui(`button:text-is("${name}")`).click(); };
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://nb.test' });
  // http://nb.test 不是安全来源，没有 navigator.clipboard：顺带测了 execCommand 那条后路
  const readAll = async () => { await click('读号段').catch(() => {}); for (let i = 0; i < 400; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('读太久'); }, views = () => nb.evaluate(() => __nbHelper.views().map(l => [l.no, l.rows.map(r => `${r.from}-${r.to} ${r.driver}`), l.notes])), count = c => nb.evaluate(t => clicks.filter(x => x === t).length, c);
  await openNb('number', true); await runBookmark(); A.match(await panel(), /没看到「区域」面板/); await click('再找一次'); await nb.waitForTimeout(100); await ctx.clock.runFor(3000); A.match(await panel(), /7 条线，1388 单，THIRD202612231200/); await readAll(); const older = await views(); A.equal(older.length, 7); A.ok((await count('查看路线')) >= 7);
  await nb.evaluate(() => { nb.assign('33014', 1, 116, '90008'); nb.reopen(); nb.s.tab = '司机'; localStorage.clear(); }); await ctx.clock.runFor(181000); await readAll(); A.equal(await count('刷新'), 1); A.match(await panel(), /33014\s*349 单，已派 116 单/); A.equal(await nb.evaluate(() => nb.s.tab), '区域'); log('以前的 NB');
  await openNb('number'); await nb.evaluate(() => localStorage.clear()); await runBookmark(); A.match(await panel(), /7 条线，1388 单，THIRD202612231200/); A.equal(await nb.evaluate(() => nb.s.tab), '司机');
  // 刚打开的 NB，每条线的号都在它手里：不用一条一条点「查看路线」，只有号断了的那条才去点。min：页面上的数是几分钟前的（假时钟管不到 performance.timeOrigin，自己写上）
  const wipe = (min = 0) => nb.evaluate(min => { const { state } = __nbHelper; state.cuts = {}; state.lines = {}; state.fresh = Date.now() - min * 60000; clicks.length = 0; }, min); await wipe();
  await readAll(); A.deepEqual(await views(), older); A.equal(await count('查看路线'), 1); A.equal(await count('刷新'), 0);
  // 点过「刷新」、排单没变，它手里就没有号了：一条一条点，读出来一样。NB 上面过滤掉、藏起来的线：手里有号就照样读，没有就说清楚，别的线不受影响
  await wipe(); await nb.evaluate(() => nb.forget()); await readAll(); A.deepEqual(await views(), older); A.equal(await count('查看路线'), 7);
  await wipe(); await nb.evaluate(() => { nb.s.hide = ['33018']; nb.reopen(); }); await readAll(); A.deepEqual(await views(), older); await wipe(); await nb.evaluate(() => nb.forget()); await readAll(); const cut = await views(); A.deepEqual(cut.filter(l => l[0] !== '33018'), older.filter(l => l[0] !== '33018')); A.match(cut.find(l => l[0] === '33018')[2].join(), /33018 不在列表里。NB 上面的「过滤路线号」里有字，就清掉再来/);
  // 页面开了一阵子，别人在别的电脑上重排过：手里的号是旧的，不用，一条一条去问。「重读」一条线也一定去问
  await wipe(5); await nb.evaluate(() => { nb.s.hide = []; nb.reopen(); }); await readAll(); A.deepEqual(await views(), older); A.equal(await count('查看路线'), 7);
  await nb.evaluate(() => { nb.s.hide = []; nb.reopen(); localStorage.clear(); const { state } = __nbHelper; state.cuts = {}; state.lines = {}; clicks.length = 0; });
  await click('复制单量'); const totals = await clip(); A.match(totals.split('\n')[0], /^NB单量\tTHIRD202612231200\t书签 \S+$/); A.match(totals, /33014\t349\n33018\t302/); await shot(nb, '02-helper-volumes');
  log('复制单量');

  // ---- 贴单量，生成排线
  await site.bringToFront(); await site.getByRole('button', { name: '粘贴单量' }).click(); await paste('textarea', totals.replace(/\t书签.*/, '')); A.match(await text(site), /这台电脑的书签是旧的/); await site.locator('textarea').fill(''); await paste('textarea', totals); t = await text(site); A.match(t, /7 条线，共 1388 单/); A.doesNotMatch(t, /书签是旧的/); await site.locator('[aria-label="33030 分几段"]').selectOption('2'); await shot(site, '03-paste-volumes');
  await site.getByRole('button', { name: '生成排线' }).click(); t = await text(site);
  A.match(t, /12\/24\/2026 的班/); A.match(t, /THIRD202612231200/); A.match(t, /33014-1NB/); A.doesNotMatch(t, /33014-3-1/);
  // 有人休息：线变红，换人
  await site.getByRole('button', { name: /^Hamal/ }).click(); await shot(site, '04-board'); await site.getByRole('button', { name: '换人' }).click(); await site.getByRole('dialog').getByRole('button', { name: 'Chris', exact: true }).click();
  A.equal(await who('33014-2NB'), '90004'); // 原来 Nabil 的那段默认给 Alain
  const pick = async (zone, id) => { const s = site.getByLabel(`${zone} 谁跑`, { exact: true }); await s.selectOption(id); return s.evaluate(e => e.selectedOptions[0].text); };
  A.match(await pick('33014-2NB', '6725'), /Nabil 没有 NB 号/); // 手动选没有号的人，要看得出来
  A.match(await pick('33014-2NB', '14214'), /MO 90010/);
  log('排好司机');

  // ---- NB 排单页：照着复制
  await nav('2 NB 排单').click(); t = await text(site); A.match(t, /33014 Barrhaven/); A.match(t, /≈1-/); await shot(site, '05-nb-steps', { fullPage: true });
  const step = site.locator('button', { hasText: '复制：' }); const names = [];
  while (await step.count()) { await step.click(); names.push(await clip()); if (names.length > 9) break; }
  A.deepEqual(names.slice(2), ['33014-1NB', '33014-2NB', '33014-3NB']); t = await text(site); A.match(t, /圈好了。先做下一条线/); A.match(t, /结束排单并清空/); A.doesNotMatch(t, /的司机（/);

  // ---- 圈区：面板开着会记下来；33018 没改名，33020 没被记到（模拟忘了开面板）
  await nb.bringToFront();
  for (const no of ['33014', '33018', '33019', '33025', '33026']) {
    if (no === '33018') { await nb.evaluate(() => { nb.s.on = { 33018: true }; }); await nb.evaluate(() => nb.draw('33018', false)); } else await nb.evaluate(n => nb.draw(n), no);
    if (no !== '33026') await ctx.clock.runFor(2600); // 33026 圈完马上点应用，靠点击那一刻记
    await nb.getByRole('button', { name: '确认并入库' }).click();
  }
  A.match(await panel(), /已记下 33014、33018、33019、33025、33026 的分区/);

  // ---- 没做完的时候不许读
  await nb.evaluate(() => { nb.s.checked = ['a', 'b', 'c']; clicks.length = 0; }); await click('读号段'); await ctx.clock.runFor(1000); A.match(await panel(), /勾着 3 单/); A.deepEqual(await nb.evaluate(() => clicks), []);
  await nb.evaluate(() => { nb.s.checked = []; nb.s.session = true; }); // 锁定了就是都存好了，只是没收：替人收掉，接着读

  // ---- 读号段
  await readAll(); let p = await panel(); A.match(p, /读好 6 条，1 条有问题/); A.match(p, /33030[\s\S]*号码不连续，缺 5/); A.match(p, /33020[\s\S]*切点是按位置推的/); A.match(p, /1 单地址可疑/); await shot(nb, '06-helper-ranges');
  const did = [...new Set(await nb.evaluate(() => clicks))].sort(); A.deepEqual(did, ['查看路线', '清空', '确定清空', '结束排单并清空'].filter(x => did.includes(x)).sort()); A.ok(did.includes('查看路线')); A.equal(await nb.evaluate(() => nb.s.checked.length + (nb.s.session ? 1 : 0)), 0);
  await click('复制号段表'); const ranges = await clip(); A.match(ranges, /33014\t33014-1NB\t1-116\t116\t\t/); A.match(ranges, /33018\t33018-2NB\t144-302/); A.match(ranges, /33020\t33020-1NB\t1-(6[6-9]|7[0-4])\t/); A.match(ranges, /33030\t!\t/);
  log('读号段');

  // ---- 贴号段表：一次填好所有线
  await paste('#nb-table', 'hello'); A.match(await text(site), /这不是号段表/);
  await paste('#nb-table', ranges); t = await text(site); A.match(t, /6 条线的号段填好了/); A.match(t, /33030 号码不连续/); await shot(site, '07-ranges-pasted');
  await site.getByRole('navigation', { name: '每条线' }).getByRole('button', { name: /33014/ }).click(); t = await text(site); A.match(t, /复制：1-116 的司机/); A.match(t, /等 Chris 报司机/);

  // ---- 发群
  await nav('3 发群').click(); t = await text(site); await shot(site, '08-messages', { fullPage: true });
  A.match(t, /33030 的单数和号段还是估的/); A.match(t, /90008 - Ben @ 06:00 AM \(#33014-1NB\) \[Barrhaven E\] \[1-116\]/); A.match(t, /TBD @ 06:00 AM \(#33018-1NB\) \[Orleans E\] \[1-143\] \[143\]/); A.doesNotMatch(t, /5528|15165/);
  const alawi = site.locator('section', { hasText: 'ALAWI' }).first(); await alawi.getByRole('button', { name: '复制', exact: true }).click(); A.match(await clip(), /^\*ALAWI\* \| 12\/24\/2026 \| THIRD202612231200\n\n📍 \*8218\*/); A.match(await text(site), /已复制 ✓/);

  // ---- 中介回复：对的直接用，有疑问的默认不勾
  await nav('1 排司机').click(); await site.getByRole('button', { name: '粘贴中介回复' }).click();
  await site.getByLabel('中介回复').last().fill('[9:33 p.m., 2026-12-23] Alawi: 18-1 90002001 Adam\n20-2 90002007 Bilal\n18-2 90002003 Danny\n19-9 ok'); await site.getByRole('button', { name: '读一下' }).click(); t = await text(site); await shot(site, '09-reply');
  A.match(t, /19-9 ok 没报司机号/); A.match(t, /这条线现在是 Parfait 的/); A.match(t, /2 个新司机号，记进名册：90002001 Adam、90002007 Bilal/);
  await site.getByRole('button', { name: '用这 2 条' }).click(); await site.waitForTimeout(100); A.deepEqual([await who('33018-1NB'), await who('33020-2NB'), await who('33018-2NB')], ['90002001', '90002007', '90017']);
  // 对方报了司机，只变了「谁跑」：不叫人重发。日期改了：提醒重发，自动写明换掉旧的
  await nav('3 发群').click(); A.doesNotMatch(await text(site), /上次复制之后又改了，要重发/); const shift = site.getByLabel('哪天的班'); await shift.fill('12/25/2026'); A.match(await text(site), /上次复制之后又改了，要重发/); await site.getByRole('button', { name: '复制更正版' }).click(); A.match(await clip(), /Please use this version, it replaces the earlier one/); A.match(await clip(), /90002001 - Adam @/); await shift.fill('12/24/2026');
  log('发群和回复');

  // ---- 派单表带去 NB：书签勾好一段，人点「分配司机」「确认派单」
  await nav('2 NB 排单').click(); await site.getByRole('button', { name: /复制派单表/ }).click(); const list = await clip(); await shot(site, '10-assign-list');
  A.equal(list.split('\n')[0], 'NB派单\tTHIRD202612231200'); A.match(list, /33014\t1-116\t90008\tBen/); A.match(list, /33018\t1-143\t90002001\tAdam/); A.match(list, /\t90003\tChris 大号/); A.doesNotMatch(list, /33030/); // 中介没报人的先派大号；号没核对的不在里面
  const until = async (f, m) => { for (let i = 0; i < 80; i++) { await ctx.clock.runFor(500); if (await f()) return; } throw new Error(m); };
  const idle = () => nb.evaluate(() => !__nbHelper.state.busy), jobs = () => nb.evaluate(() => __nbHelper.state.jobs.map(j => `${j.no} ${j.from} ${j.state}`));
  await nb.bringToFront(); await site.evaluate(() => 0); await ui('[aria-label="粘贴派单表"]').click(); await nb.evaluate(() => { nb.s.checked = []; clicks.length = 0; });
  await nb.evaluate(v => { const d = new DataTransfer(); d.setData('text/plain', v); document.querySelector('#nb-helper').shadowRoot.querySelector('[aria-label="粘贴派单表"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, list);
  await nb.evaluate(() => { nb.s.whole = true; }); // 真 NB 派了以后还留着整条线的号
  const tick = async (no, from) => { await ui('.job', { hasText: `${no} ${from}-` }).filter({ hasText: `${no} ${from}-` }).getByRole('button').click(); await until(idle, '勾太久'); };
  const confirm = async id => { await nb.locator('.bottom-bar__assign-btn').click(); await nb.getByPlaceholder('搜索司机姓名或完整司机号').fill(id); await nb.getByRole('button', { name: '确认派单' }).click(); await ctx.clock.runFor(5200); };
  await tick('33014', 1); A.deepEqual(await nb.evaluate(() => [nb.s.checked.length, nb.s.checked.every(i => nb.all[0].list.find(o => o.id === i).stop < 116)]), [116, true]); A.match(await panel(), /勾好了 116 单，号已复制/); await shot(nb, '11-helper-tick');
  A.deepEqual((await nb.evaluate(() => [...new Set(clicks)])).filter(c => /分配|确认派单|刷新|重置|清除/.test(c)), []); // 书签自己不点派单
  await confirm('90008'); A.ok((await jobs()).includes('33014 1 ok')); await tick('33014', 117); await confirm('90010'); // 派完一段接着勾下一段，不用自己清
  // NB 报 Duplicate entry：一单没派。窗口开着不让勾；关掉、刷新、重新勾，就能接着派
  await tick('33018', 1); await nb.evaluate(() => { nb.s.dup = true; }); await confirm('90002001'); A.ok((await jobs()).includes('33018 1 picked')); await tick('33018', 1); A.match(await panel(), /NB 里有弹窗开着/); A.equal(await nb.evaluate(() => nb.real.size), 233);
  await nb.evaluate(() => { nb.s.dialog = ''; nb.s.who = ''; }); await nb.getByRole('button', { name: '刷新' }).click(); await ctx.clock.runFor(7000); await tick('33018', 1); A.deepEqual([(await jobs()).includes('33018 1 picked'), await nb.evaluate(() => nb.s.checked.length)], [true, 143]);
  await tick('33018', 1); await confirm('90002001'); await tick('33020', (await jobs()).map(j => j.split(' ')).filter(j => j[0] === '33020').at(-1)[1]); await confirm('90003'); A.ok((await jobs()).some(j => j.startsWith('33020') && j.endsWith('bad'))); A.match(await panel(), /派成了 90003，应该是 90002007/); // 人派错了，马上看得出
  await nb.evaluate(() => { nb.assign('33018', 144, 302, '90017003'); });
  // 勾好了没派，又去读号段：勾掉的收了，面板不能还写着「勾好了」（NB 一单没勾时点「分配司机」会选中全部）
  await tick('33019', 1); A.ok((await jobs()).includes('33019 1 picked')); await nb.evaluate(() => { __nbHelper.read('33019'); }); await until(idle, '读太久'); A.ok((await jobs()).includes('33019 1 ')); A.equal(await nb.evaluate(() => nb.s.checked.length), 0); A.doesNotMatch(await panel(), /勾好了/);
  // 已经有司机的不勾；别的批次的派单表不收
  await nb.evaluate(() => nb.assign('33019', 1, 86, '90021')); await tick('33019', 1); A.match(await panel(), /已经派给 90021。要换人先问 Lin/); await nb.evaluate(() => nb.assign('33019', 1, 86, ''));
  await nb.evaluate(() => { __nbHelper.state.jobBatch = 'THIRD202612221200'; }); await tick('33019', 1); A.match(await panel(), /派单表是 THIRD202612221200 的/); await nb.evaluate(() => { __nbHelper.state.jobBatch = 'THIRD202612231200'; });
  log('照派单表派司机');

  // ---- 再读一次核对
  await nb.evaluate(() => { clicks.length = 0; }); await readAll(); p = await panel(); await shot(nb, '12-helper-after');
  A.deepEqual(await nb.evaluate(() => [...new Set(clicks)].filter(c => !['刷新', '查看路线', '清空', '确定清空', '结束排单并清空'].includes(c))), []); A.equal(await nb.evaluate(() => clicks.filter(c => c === '刷新').length), 0); A.equal(await nb.evaluate(() => nb.s.tab), '区域'); // 刚刷新过、没再派，不用再等一遍；看完回到「区域」
  await ctx.clock.runFor(181000); await readAll(); A.equal(await nb.evaluate(() => clicks.filter(c => c === '刷新').length), 1); A.equal(await panel(), p); // 过了三分钟就先刷新，读出来一样
  A.match(p, /读好 6 条，1 条有问题/); A.match(p, /33014\s*349 单，已派 233 单[\s\S]*1-116 90008[\s\S]*117-233 90010\s*234-349\n/); A.match(p, /33018\s*302 单，已派 302 单[\s\S]*144-302 90017003/); A.equal(p.match(/号码不连续/g).length, 1);
  await click('复制号段表'); const after = await clip(); A.match(after, /33014-1NB\t1-116\t116\t90008/); A.match(after, /33014-3NB\t234-349\t116\t\t/); A.match(after, /33018-2NB\t144-302\t159\t90017003\t/); A.match(after, /33020\t-\t71-136\t66\t90003\t/);
  await paste('#nb-table', after); t = await text(site); await shot(site, '12-checked', { fullPage: true }); A.doesNotMatch(t, /书签是旧的/);
  A.match(t, /NB 里派对了 4 段，派错 1 段/); // Ben、MO、Adam、Parfait 的人（网站还是 TBD，照 NB 补上）对；20-2 派成了 Chris 的主号
  await site.getByRole('navigation', { name: '每条线' }).getByRole('button', { name: /33018/ }).click(); t = await text(site); A.match(t, /33018 做完了/);
  await site.getByRole('navigation', { name: '每条线' }).getByRole('button', { name: /33020/ }).click(); t = await text(site); A.match(t, /在 NB 里派的是 90003，这里是 90002007 Bilal/);
  log('派完核对');

  // ---- 换一台电脑核对：没有派单表，也没记下切点，NB 里全派完了。只看得到「司机」面板上每人几单
  const board = await site.evaluate(() => JSON.parse(localStorage.nb_dispatch_routes)), expect = Object.fromEntries(list.split('\n').slice(1).map(l => l.split('\t')).filter(l => !/大号$/.test(l[3])).map(l => [`${l[0]} ${l[1].split('-')[0]}`, l[2]]));
  const plan = []; for (const no of ['33014', '33018', '33019', '33020', '33025', '33026']) { let at = 1; for (const r of board.filter(r => r.routeNum.startsWith(no)).sort((a, b) => (a.routeNum < b.routeNum ? -1 : 1))) { const main = { Alawi: '90002', Chris: '90003', Parfait: '90017', Alain: '90004', Kaneza: '90001' }[r.driverGroup]; plan.push([no, at, at + r.orderVolume - 1, /^900\d{5}$/.test(r.driverId) ? r.driverId : expect[`${no} ${at}`] ?? `${main}0${10 + plan.length}`]); at += r.orderVolume; } }
  for (const [later, old] of [[true, false], [false, false], [false, true]]) { // 派完才打开的页面；派之前就开着、一直没刷新的页面，先刷新再读；以前的 NB 单子没展开，看不出派过
    await openNb('number', old); await nb.evaluate(() => localStorage.clear()); await nb.evaluate(l => l.forEach(a => nb.assign(...a)), plan); await nb.evaluate(l => { if (l) nb.reopen(); nb.s.tab = '区域'; }, later); await runBookmark(); await readAll();
    p = await panel(); A.match(p, /读好 6 条，1 条有问题/); A.doesNotMatch(p, /号段变过|没读到/); A.equal(await nb.evaluate(() => clicks.includes('刷新')), !old); await click('复制号段表'); const all = await clip(); if (!old) { A.match(all, /33014\t-\t1-349\t349\t\?/); A.doesNotMatch(all, /33014-1NB/); } else A.match(all, /33014-1NB\t1-116\t116\t90008/);
    await paste('#nb-table', all); t = await text(site); A.match(t, new RegExp(`NB 里派对了 ${plan.length} 段。`)); A.match(t, /做完 6 \/ 7 条/); await shot(site, '12-all-done');
  }
  await site.evaluate(r => { localStorage.nb_dispatch_routes = r; }, JSON.stringify(board)); await site.reload(); log('换一台电脑核对');

  // ---- 放假顺延：日期改成真正上班那天，还是这张表
  const keep = await site.evaluate(() => JSON.parse(localStorage.nb_dispatch_routes).map(r => [r.routeNum, r.driverId, r.orderVolume]));
  await nav('3 发群').click(); await site.getByLabel('哪天的班').fill('12/28'); t = await text(site); A.match(t, /「哪天的班」写得不对/); A.doesNotMatch(t, /现在该排/);
  await site.getByLabel('哪天的班').fill('12/28/2026'); t = await text(site); A.doesNotMatch(t, /写得不对|现在该排/); A.match(t, /\*ALAWI\* \| 12\/28\/2026 \| THIRD202612231200/); A.match(t, /上次复制之后又改了，要重发/); await shot(site, '12-holiday', { fullPage: true });
  dialogs.length = 0; await nav('2 NB 排单').click(); await paste('#nb-table', after); await nav('1 排司机').click(); await site.getByRole('button', { name: '粘贴单量' }).click(); await paste('textarea', totals); A.match(await text(site), /更新 12\/28\/2026 的单量/); A.doesNotMatch(await text(site), /现在该排的是/); await site.getByRole('button', { name: '更新单量' }).click();
  t = await text(site); A.deepEqual(dialogs, []); A.match(t, /12\/28\/2026 的班/); A.doesNotMatch(t, /现在该排/); A.deepEqual(await site.evaluate(() => JSON.parse(localStorage.nb_dispatch_routes).map(r => [r.routeNum, r.driverId, r.orderVolume])), keep);
  // 顺延期间一直是这张表；真到了 28 号晚上才提醒换
  await ctx.clock.setFixedTime(new Date('2026-12-27T02:00:00Z')); await site.reload(); A.doesNotMatch(await text(site), /现在该排/); await ctx.clock.setFixedTime(new Date('2026-12-29T02:00:00Z')); await site.reload(); A.match(await text(site), /这张表是 12\/28\/2026 的班，现在该排 12\/29\/2026 的了/);
  await ctx.clock.setFixedTime(new Date('2026-12-24T03:00:00Z')); await site.reload(); await nav('3 发群').click(); await site.getByLabel('哪天的班').fill('12/24/2026'); A.doesNotMatch(await text(site), /现在该排/); await nav('1 排司机').click();
  log('放假顺延');

  // ---- 打印
  await nav('4 打印').click(); t = await text(site); A.match(t, /33014-1NB—90008/); A.match(t, /33014-3NB—TBD/); A.match(t, /带 ≈ 的号段还是估的：33030/); await shot(site, '13-print', { fullPage: true });

  // ---- 同一天单量变了：司机不动
  await nav('1 排司机').click(); await site.getByRole('button', { name: '粘贴单量' }).click(); await paste('textarea', totals.replace('33025\t121', '33025\t130')); A.equal(await site.locator('[aria-label="33030 分几段"]').inputValue(), '2'); await site.getByRole('button', { name: '更新单量' }).click(); t = await text(site); A.match(t, /单数更新了 33025，司机没动/); A.equal(await who('33018-1NB'), '90002001'); A.equal(await who('33014-3NB'), '90003');

  // ---- 过了半夜还是同一天的班；第二天晚上会提醒换新的
  await ctx.clock.setFixedTime(new Date('2026-12-24T05:30:00Z')); await site.reload(); A.doesNotMatch(await text(site), /现在该排/);
  await ctx.clock.setFixedTime(new Date('2026-12-25T02:00:00Z')); await site.reload(); t = await text(site); A.match(t, /这张表是 12\/24\/2026 的班，现在该排 12\/25\/2026 的了/); await shot(site, '14-other-day');
  // 贴的是昨天的批次：红字提醒
  await site.getByRole('button', { name: '开始排 12/25/2026' }).click(); await paste('textarea', totals); A.match(await text(site), /批次 THIRD202612231200 是 12\/24\/2026 的班，现在该排的是 12\/25\/2026/); await site.getByRole('button', { name: '取消' }).click();
  // 旧表上贴新一天的号段表：先问；说不，就什么都不动
  answer = false; dialogs.length = 0; await nav('2 NB 排单').click(); await paste('#nb-table', ranges.replaceAll('THIRD20261223', 'THIRD20261224')); A.match(dialogs.join(), /号段表是 12\/25\/2026 的班，网站上这张是 12\/24\/2026 的/); await nav('1 排司机').click(); A.equal(await who('33018-1NB'), '90002001');
  answer = true; await nav('2 NB 排单').click(); await paste('#nb-table', ranges.replaceAll('THIRD20261223', 'THIRD20261224')); await nav('1 排司机').click(); t = await text(site); A.match(t, /12\/25\/2026 的班/); A.deepEqual([await who('33018-1NB'), await who('33014-3NB')], ['90002', '13952']);
  log('换一天');

  // ---- 名册粘贴、英文界面
  await nav('名册').click(); await paste('#nb-roster', 'NB 司机号\t姓名\t归属\t类型\tUni 号\n90017003\tCarl Test\tParfait\tDSP 司机\t\n90008\tTest Ben\t公司\t公司司机\t5528'); A.match(await text(site), /对好 1 个个人司机，新加 1 个中介司机/); await shot(site, '15-roster');
  await site.getByRole('group', { name: 'Language' }).getByRole('button', { name: 'English' }).click(); await site.waitForLoadState(); A.equal(await site.getByRole('group', { name: 'Language' }).count(), 0); await nav('2 NB steps').click(); t = await text(site); const zh = t.replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g); A.deepEqual(zh?.filter(w => !/^(中文)$/.test(w)) ?? [], []); await shot(site, '16-english', { fullPage: true });
  for (const [n, id] of [['1 Drivers', '1'], ['3 Messages', '3'], ['4 Print', '4']]) { await nav(n).click(); const left = (await text(site)).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? []; A.deepEqual(left, [], `英文第 ${id} 页还有中文`); }

  // ---- 以前的 NB 不知道司机字段是什么格式，换几种写法，书签都认得；认不出的写 ?
  for (const [fmt, want] of [['object', /33014-1NB\t1-116\t116\t90008/], ['text', /33014-1NB\t1-116\t116\t90008/], ['internal', /33014-1NB\t1-116\t116\t\?8123/]]) {
    await openNb(fmt, true); await nb.evaluate(() => { nb.s.tab = '区域'; }); await runBookmark(); await nb.evaluate(() => nb.assign('33014', 1, 116, '90008')); await nb.evaluate(() => { __nbHelper.read('33014'); });
    for (let i = 0; i < 60; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) break; }
    await click('复制号段表'); A.match(await clip(), want, fmt);
  }
  // 圈反了次序：1 区的号落在 2 区那片，要报出来
  await nb.evaluate(() => { const l = nb.all.find(a => a.no === '33018'); for (const o of l.list) o.stop = (o.stop + 143) % 302; const st = __nbHelper.state; (st.cuts[st.sub] ??= {})['33018'] = [[1, 143], [144, 302]]; }); await nb.evaluate(() => { __nbHelper.read('33018'); });
  for (let i = 0; i < 60; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) break; }
  A.match(await panel(), /圈的次序和分区图不一样/);
  log('司机字段和圈反');

  A.deepEqual(errs, []); await br.close(); server.close(); console.log('整圈跑通');
})().catch(e => { console.error(e); process.exit(1); });
