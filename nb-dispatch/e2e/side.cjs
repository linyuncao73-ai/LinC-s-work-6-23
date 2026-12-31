/* 试用书签接上侧边栏的 Claude：npm run build && node e2e/side.cjs [截图目录]。它存的东西（yowT、window.NB.job）照 /yow-nb-dispatch 技能的脚本造 */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], T = Date.now(), log = m => console.log(`${((Date.now() - T) / 1000).toFixed(1)}s ${m}`);
const read = f => fs.readFileSync(path.join(root, f), 'utf8'), zones = JSON.parse(read('src/data/zones.json')), vue = read('node_modules/vue/dist/vue.global.prod.js'), mock = read('e2e/mock-nb.js');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const server = http.createServer((q, r) => { const p = q.url.split('?')[0], f = path.join(root, 'dist', p === '/' ? 'index.html' : p); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33019', counts: [86, 87] }, { no: '33025', counts: [80, 41] }], AT = { at: '45.271,-75.741 K2J:80' };
/** 一条线在它表里的样子。ends 每段最后一号；more 每段另外的字段 */
const kept = (no, ends, more = [], auto = AT) => ends.map((b, i) => ({ k: `${no.slice(3)}-${i + 1}`, no, a: i ? ends[i - 1] + 1 : 1, b, n: 0, area: '某地', ...auto, ...more[i] }));
(async () => {
  await new Promise(r => server.listen(4183, r));
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, timezoneId: 'America/Toronto', deviceScaleFactor: shots ? 2 : 1 }); await ctx.clock.install({ time: new Date('2026-12-24T02:00:00Z') });
  await ctx.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } })); await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  ctx.setDefaultTimeout(8000); const site = await ctx.newPage(), nb = await ctx.newPage(), errs = [], asked = []; let yes = true; for (const g of [site, nb]) { g.on('pageerror', e => errs.push(e.message)); g.on('dialog', d => { asked.push(d.message()); return yes ? d.accept() : d.dismiss(); }); }
  const shot = (g, n) => (shots ? g.screenshot({ path: path.join(shots, `${n}.png`) }) : null);
  await site.goto('http://localhost:4183/?auto'); const href = await site.locator('a', { hasText: 'NB 自动排线（试用）' }).getAttribute('href');
  await nb.route('http://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><title>NB</title><div id=app></div>' }));
  const page = async () => { await nb.goto('http://nb.test/'); await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { localStorage.clear(); startMock({ lines: l, zones: z, driverFormat: 'number', auto: true }); nb.s.tab = '区域'; window.got = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async t => { window.got = t; } } }); }, [LINES, zones.templates]); await ctx.clock.runFor(300); };
  /** Claude 存的表。别的晚上的也在里面，不能拿错 */
  const save = rows => nb.evaluate(r => localStorage.setItem('yowT', JSON.stringify({ THIRD202612221200: [{ k: '14-1', no: '33014', a: 1, b: 349 }], THIRD202612231200: r })), rows.flat());
  const mark = async () => { await nb.evaluate(() => { document.querySelector('#nb-helper')?.remove(); delete window.__nbHelper; }); await nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href.slice(11)); await ctx.clock.runFor(300); };
  const ui = (f, o) => nb.locator('#nb-helper').locator(f, o), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
  const settled = async () => { for (let i = 0; i < 400; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return panel(); } throw new Error('读太久'); };
  const readAll = async () => { await ui('button:text-is("读号段")').click(); return settled(); }, again = async no => { await ui('section', { has: nb.locator(`h3:has-text("${no}")`) }).getByRole('button', { name: '重读' }).click(); return settled(); };
  const table = async () => { await ui('button:text-is("复制号段表")').click(); return nb.evaluate(() => got); }, of = (t, no) => t.split('\n').filter(l => l.startsWith(no) && /NB\t/.test(l)).map(l => l.split('\t')[2]).join(' '), did = () => nb.evaluate(() => [...new Set(clicks)]);
  const left = o => nb.evaluate(o => { nb.s.session = !!o.lock; nb.s.checked = o.none ? [] : nb.all.find(l => l.no === '33025').list.map(x => x.id).concat(o.extra || []); nb.s.draw = o.draw ? { pen: '', zones: o.draw.map((n, i, a) => ({ name: `33025-${i + 1}NB`, edit: null, ids: new Set(nb.all.find(l => l.no === '33025').list.filter(x => x.stop >= (i ? a[i - 1] : 0) && x.stop < (i ? a[i - 1] : 0) + n).map(x => x.id)) })) } : null; clicks.length = 0; }, o);
  const NIGHT = [kept('33014', [116, 233, 349], [{ own: '90004' }, { own: '90004' }, { own: '90020' }]), kept('33018', [140, 302], [{ own: '90002' }, { own: '90017' }]), kept('33019', [100, 173], [], {}), kept('33025', [70, 110])];

  // ---- 没有侧边栏的 Claude：一句都不提。它正在跑：等着，什么都不点；停了，话自己换掉
  await page(); await mark(); A.doesNotMatch(await panel(), /侧边栏|Claude/);
  await save(NIGHT); await nb.evaluate(() => { window.NB = { job: { log: [], done: false } }; clicks.length = 0; }); await mark(); A.match(await panel(), /侧边栏的 Claude 正在用 NB，等它停了再点/); await readAll(); A.deepEqual(await did(), []); A.equal(await nb.evaluate(() => Object.keys(nb.s.on).length), 0);
  await ui('button:text-is("先看会怎么圈（不动 NB）")').click(); await settled(); A.deepEqual(await did(), []); await nb.evaluate(() => { NB.job.done = true; }); await ctx.clock.runFor(3000); let p = await panel(); A.doesNotMatch(p, /等它停了再点/); A.match(p, /侧边栏的 Claude 排过 33014、33018、33019、33025。等它都做完，点上面的「读号段」/); await shot(nb, 'c1-found');
  // 它一段一段跑，中间停的时候人点了「读号段」，它又开始了：书签马上停手，不收尾，也不叫人去点「清空」
  for (const wait of [700, 1500, 2400]) {
    await nb.evaluate(() => nb.forget()); await ui('button:text-is("读号段")').click(); await ctx.clock.runFor(wait); A.ok(await nb.evaluate(() => __nbHelper.state.busy), `${wait} 就读完了`); await nb.evaluate(() => { NB.job = { log: [], done: false }; clicks.length = 0; }); p = await settled(); await ctx.clock.runFor(1500); p = await panel();
    A.match(p, /等它停了再点$/); A.doesNotMatch(p, /先点 NB 的「清空」/); A.deepEqual((await did()).filter(c => c !== '查看路线'), []); await nb.evaluate(() => { NB.job.done = true; nb.s.session = false; nb.s.checked = []; }); await ctx.clock.runFor(1500); A.doesNotMatch(await panel(), /等它停了再点/);
  }
  log('等 Claude 停');

  // ---- 它排完，最后一条留在地图上
  await left({ extra: ['没存的'] }); await readAll(); A.match(await panel(), /NB 里勾着 122 单/); A.deepEqual([await did(), asked.length], [[], 0]); // 有没存的，是人在排
  await left({ draw: [60, 61] }); await readAll(); A.match(await panel(), /「区域框选」还开着/); A.deepEqual([await did(), asked.length], [[], 0]); // 圈的和它存的不一样
  yes = false; await left({}); await readAll(); A.match(asked.pop(), /勾着 121 单，都存好了，看着是 Claude 排完留下的/); A.match(await panel(), /NB 里勾着 121 单/); A.deepEqual(await did(), []); yes = true;
  await left({}); p = await readAll(); A.equal(asked.length, 1); asked.length = 0; A.match(p, /读好 4 条/); A.equal(await nb.evaluate(() => nb.s.checked.length + (nb.s.session ? 1 : 0)), 0);
  for (const o of [{ none: true, lock: true }, { lock: true, draw: [60, 61] }]) { await left(o); await readAll(); A.equal(asked.length, 0); A.match(await panel(), /读好 4 条/); A.deepEqual(await nb.evaluate(() => [nb.s.checked.length, nb.s.session, nb.s.draw]), [0, false, null]); } // NB 写着锁定了，就是都存好了，不用问
  await save([...NIGHT.slice(0, 3), kept('33025', [80, 121])]); await left({ draw: [80, 41] }); await readAll(); A.equal(asked.length, 0); A.equal(await nb.evaluate(() => nb.s.draw), null); A.match(await panel(), /读好 4 条/); // 圈的和它存的一样
  log('替它收掉最后一条');

  // ---- 切点照它的；它手工改过的也算；对不上单数的不用，说清楚
  await page(); await save(NIGHT); await mark(); p = await readAll(); let t = await table(); A.deepEqual([of(t, '33014'), of(t, '33018'), of(t, '33019')], ['1-116 117-233 234-349', '1-140 141-302', '1-100 101-173']); await shot(nb, 'c2-read');
  A.match(p, /33014、33018、33019 的切点用的是侧边栏 Claude 存的/); A.match(p, /33025[\s\S]*Claude 存的号段到 110，NB 里排到 121，没用它的；?[\s\S]*切点是按位置推的/); A.doesNotMatch(p, /好像又改过圈|书签以前记的/);
  A.match(t, /33014\t=\t1-116\t90004\n/); A.match(t, /33018\t=\t141-302\t90017/); A.doesNotMatch(t, /33025\t=|33019\t=/); A.doesNotMatch(await nb.evaluate(() => localStorage.nbh_v1), /900\d\d|某地|K2J/); // 本机只存切点
  // 人改过切点，重读还是人的；它又重排，切点变了，用新的，说一声；说过一次就不再说
  const cut = async (no, v) => { const s = ui('section', { has: nb.locator(`h3:has-text("${no}")`) }); await s.getByRole('button', { name: '改切点' }).click(); await s.locator('.cuts input').fill(v); await s.locator('.cuts input').press('Tab'); };
  await cut('33018', '1-150, 151-302'); await again('33018'); t = await table(); A.equal(of(t, '33018'), '1-150 151-302'); A.match(t, /33018-1NB/); A.doesNotMatch(t, /33018\t[!=]/);
  await save([kept('33018', [145, 302])]); p = await again('33018'); A.equal(of(await table(), '33018'), '1-145 146-302'); A.match(p, /书签以前记的是 1-150 \| 151-302，Claude 存的是 1-145 \| 146-302，用了 Claude 的/); A.doesNotMatch(await again('33018'), /书签以前记的/);
  // 重圈时面板没开：从号码上看得出来就提醒
  await save([kept('33014', [116, 233, 349])]); await nb.evaluate(() => { const l = nb.all.find(a => a.no === '33014').list; l.forEach(o => { o.stop = (o.stop + 116) % 349; }); }); A.match(await again('33014'), /Claude 排完以后，这条线好像又改过圈/); await nb.evaluate(() => { nb.all.find(a => a.no === '33014').list.forEach(o => { o.stop = (o.stop + 233) % 349; }); }); A.doesNotMatch(await again('33014'), /好像又改过圈/);
  // 还没读过，人就在 NB 里重圈了，面板开着：记下来的比它的新，不用再问
  await page(); await save([kept('33018', [140, 302])]); await mark(); await nb.evaluate(() => { nb.s.on = { 33018: true }; nb.draw('33018'); }); await ctx.clock.runFor(2600); await nb.evaluate(() => [...document.querySelectorAll('button')].find(b => b.innerText === '确认并入库').click()); p = await readAll(); A.equal(of(await table(), '33018'), '1-143 144-302'); A.doesNotMatch(p, /用了 Claude 的/);
  log('切点');

  // ---- 派过司机：NB 刷新后只有单数，谁拿哪一段照它的表；派完又换过人的不照旧的
  await page(); await save([kept('33014', [116, 233, 349], [{ own: '90008', drv: '90008', who: '某人' }, { own: '90004', drv: '90004001', who: '某人' }, { own: '90020' }]), kept('33019', [86, 173], [{ drv: '90019' }, { drv: '90023' }])]);
  await nb.evaluate(() => { nb.assign('33014', 1, 116, '90008'); nb.assign('33014', 117, 233, '90004001'); nb.assign('33019', 1, 86, '90019'); nb.assign('33019', 87, 173, '90021'); nb.reopen(); }); await mark(); await readAll(); t = await table(); await shot(nb, 'c3-given');
  A.match(t, /33014-1NB\t1-116\t116\t90008\t/); A.match(t, /33014-2NB\t117-233\t117\t90004001\t/); A.match(t, /33014-3NB\t234-349\t116\t\t/); A.match(t, /33019-1NB\t1-86\t86\t90019\t/); A.match(t, /33019-2NB\t87-173\t87\t\?\t/); A.match(t, /33019\t@\t90021\t87/);
  // 书签正在勾一段给人派，它又开始了：停手，勾的先留着，不去点「清空」
  await nb.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'NB派单\tTHIRD202612231200\n33018\t1-143\t90002\tAlawi'); document.querySelector('#nb-helper').shadowRoot.querySelector('[aria-label="粘贴派单表"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); });
  for (const on of [false, true]) { // 刚点了「查看路线」；整条已经勾上，书签还没来得及改成那一段
    // 在页面里盯着，一看到就让 Claude 开始；从外面查，机器忙时会错过
    await nb.evaluate(on => { clicks.length = 0; window.caught = null; const t = setInterval(() => { if (!(on ? nb.s.checked.length : clicks.includes('查看路线'))) return; clearInterval(t); window.caught = [!!__nbHelper.state.busy, nb.s.checked.length]; window.NB = { job: { log: [], done: false } }; clicks.length = 0; }, 10); }, on);
    await ui('button:text-is("选中")').click(); for (let i = 0; i < 300 && !(await nb.evaluate(() => caught)); i++) await ctx.clock.runFor(50); A.deepEqual(await nb.evaluate(() => caught), [true, on ? 302 : 0]);
    await settled(); await ctx.clock.runFor(1500);
    A.match(await panel(), /等它停了再点$/); A.deepEqual((await did()).filter(c => c !== '查看路线'), []); await nb.evaluate(() => { NB.job.done = true; nb.s.session = false; nb.s.checked = []; }); await ctx.clock.runFor(1500);
  }
  await ui('button:text-is("选中")').click(); await settled(); A.match(await panel(), /勾好了 143 单/); A.equal(await nb.evaluate(() => nb.s.checked.length), 143);
  log('派了谁');

  // ---- 贴回网站：本来就在表里的线，和它分的不一样先问；刚起的线直接照它的
  const who = zone => site.getByLabel(`${zone} 谁跑`, { exact: true }).inputValue(), nav = n => site.locator('header nav').getByRole('button', { name: n, exact: true }).click(), body = async () => (await site.innerText('body')).replace(/[ \t]+/g, ' ');
  const put = async (sel, v) => { await site.locator(sel).click(); await site.locator(sel).evaluate((e, v) => { const d = new DataTransfer(); d.setData('text/plain', v); e.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, v); };
  await page(); await save(NIGHT.slice(0, 2)); await mark(); await readAll(); const night = await table();
  await nav('1 排司机'); await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').fill('NB单量\tTHIRD202612231200\n33014\t349\n33018\t302'); await site.getByRole('button', { name: '生成排线' }).click(); await nav('2 NB 排单');
  await put('#nb-table', night); let s = await body(); A.match(s, /侧边栏的 Claude 分的人，有 1 段和这里不一样/); A.match(s, /33014-1NB \[1-116\] 这里是 Ben，Claude 分给 Alain/); A.doesNotMatch(s, /照侧边栏 Claude 分的填了/); await shot(site, 'c4-ask');
  await site.getByRole('button', { name: '留着这里的' }).click(); A.doesNotMatch(await body(), /Claude 分的人/); await nav('1 排司机'); A.equal(await who('33014-1NB'), '5528');
  await nav('2 NB 排单'); await put('#nb-table', night); await site.getByRole('button', { name: '照 Claude 的改' }).click(); A.doesNotMatch(await body(), /Claude 分的人/); await nav('1 排司机'); A.equal(await who('33014-1NB'), '90004'); A.equal(await who('33014-3NB'), '13952'); A.equal(await who('33018-1NB'), '90002');
  await nav('2 NB 排单'); await put('#nb-table', night.replaceAll('20261223', '20261224')); s = await body(); A.match(asked.pop(), /号段表是 12\/25\/2026 的班/); A.match(s, /1 段的司机照侧边栏 Claude 分的填了/); A.doesNotMatch(s, /和这里不一样/); await nav('1 排司机'); A.equal(await who('33014-1NB'), '90004');
  // 网站还是空的，直接把号段表贴进「粘贴单量」
  await site.evaluate(() => localStorage.clear()); await site.reload(); await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').fill(night); await site.getByRole('button', { name: '用号段表' }).click(); A.match(await body(), /4 条线的号段填好了。1 段的司机照侧边栏 Claude 分的填了/); await nav('1 排司机'); A.equal(await who('33014-1NB'), '90004');
  log('网站');

  // ---- 英文没有漏翻的
  await page(); await save(NIGHT); await mark(); await ui('button:text-is("EN")').click(); const zh = async () => (await panel()).replace(/「[^」]*」/g, '').match(/[\u4e00-\u9fff]+/g)?.filter(w => w !== '中文') ?? []; A.match(await panel(), /Claude in the side panel scheduled 33014/); A.deepEqual(await zh(), []);
  await ui('button:text-is("Read ranges")').click(); A.match(await settled(), /come from Claude in the side panel/); A.deepEqual(await zh(), []);
  A.deepEqual(errs, []); A.deepEqual(asked, []); await br.close(); server.close(); console.log('接 Claude 跑通');
})().catch(e => { console.error(e); process.exit(1); });
