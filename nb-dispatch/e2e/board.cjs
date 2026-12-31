/* 读派单结果：NB 里派完 → 书签读 → 贴进网站，整张表照 NB 换掉。npm run build && node e2e/board.cjs [截图目录] [真实的派单结果.txt] */
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), http = require('node:http');
const root = path.join(__dirname, '..'), shots = process.argv[2], real = process.argv[3];
const zones = JSON.parse(fs.readFileSync(path.join(root, 'src/data/zones.json'), 'utf8')), vue = fs.readFileSync(path.join(root, 'node_modules/vue/dist/vue.global.prod.js'), 'utf8'), mock = fs.readFileSync(path.join(__dirname, 'mock-nb.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2' };
const server = http.createServer((q, r) => { const f = path.join(root, 'dist', q.url.split('?')[0] === '/' ? 'index.html' : q.url.split('?')[0]); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
const LINES = [{ no: '33014', counts: [116, 117, 116] }, { no: '33018', counts: [143, 159] }, { no: '33020', counts: [70, 66] }];
(async () => {
  await new Promise(r => server.listen(4184, r));
  const br = await chromium.launch(), ctx = await br.newContext({ viewport: { width: 1360, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'], timezoneId: 'America/Toronto' });
  await ctx.clock.install({ time: new Date(real ? '2026-12-25T19:30:00Z' : '2026-12-24T02:00:00Z') });
  await ctx.route(/raw\.githubusercontent\.com/, r => r.fulfill({ json: zones, headers: { 'access-control-allow-origin': '*' } }));
  await ctx.route(/supabase\.co|tile\.openstreetmap/, r => r.abort());
  const site = await ctx.newPage(), nb = await ctx.newPage(), errs = [], asked = []; for (const g of [site, nb]) { g.on('pageerror', e => errs.push(e.message)); g.on('dialog', d => { asked.push(d.message()); d.accept(); }); }
  const shot = (g, n, o = {}) => (shots ? g.screenshot({ path: path.join(shots, `${n}.png`), ...o }) : null), text = async () => (await site.innerText('body')).replace(/[ \t]+/g, ' ');
  const who = z => site.getByLabel(`${z} 谁跑`, { exact: true }).inputValue(), num = z => site.getByLabel(`${z} 单数`, { exact: true }).inputValue();
  const paste = async t => { await site.bringToFront(); await site.evaluate(v => navigator.clipboard.writeText(v), t); await site.getByRole('button', { name: '粘贴单量' }).first().click(); await site.locator('textarea').click(); await site.keyboard.press('Control+V'); };
  await site.goto('http://localhost:4184/');
  const href = await site.locator('a', { hasText: 'NB 排线助手' }).getAttribute('href');

  await nb.route('http://nb.test/', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><div id=app></div>' })); await nb.goto('http://nb.test/');
  await nb.addScriptTag({ content: vue }); await nb.addScriptTag({ content: mock }); await nb.evaluate(([l, z]) => { startMock({ lines: l, zones: z, driverFormat: 'number' }); nb.s.whole = true; nb.s.tab = '区域'; }, [LINES, zones.templates]);
  await nb.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href.slice(11));
  const ui = f => nb.locator('#nb-helper').locator(f), panel = () => nb.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText), click = async n => { await nb.bringToFront(); await ui(`button:text-is("${n}")`).click(); };
  const read = async n => { await nb.bringToFront(); await ui(`button:text-is("${n}")`).first().click(); for (let i = 0; i < 120; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('读太久'); };
  // 有单勾着、还没派人：不硬读
  await nb.evaluate(() => { nb.s.checked = ['a']; }); await read('读派单结果'); A.match(await panel(), /勾着 1 单/); await nb.evaluate(() => { nb.s.checked = []; });
  await read('读派单结果'); A.match(await panel(), /还没有派给任何人/);
  // 14 派给三个人，18 两段挂大号，20 只派了一段
  await nb.evaluate(() => { nb.assign('33014', 1, 116, '90026'); nb.assign('33014', 117, 233, '90004'); nb.assign('33014', 234, 349, '90020'); nb.assign('33018', 1, 143, '90002'); nb.assign('33018', 144, 302, '90017'); nb.assign('33020', 1, 70, '90003'); clicks.length = 0; });
  await read('读派单结果'); A.match(await panel(), /3 条线，已派 721 \/ 787 单/); await shot(nb, 'b1-helper');
  A.deepEqual((await nb.evaluate(() => clicks)).filter(c => /派单|排单|重置|撤销|转单/.test(c)), []);
  await click('复制派单结果'); const t1 = await site.evaluate(() => navigator.clipboard.readText()); A.match(t1, /^NB派线\tTHIRD202612231200\t书签 \S+\n/); A.match(t1, /33014\t117-233\t117\t90004\t/); A.match(t1, /33020\t=\t136/);

  // 网站上先有一张默认的表，再照 NB 换掉
  await paste('THIRD202612231200\n33014 349\n33018 302\n33020 136'); await site.getByRole('button', { name: '生成排线' }).click(); A.notEqual(await who('33014-1NB'), '3261'); await site.getByLabel('33014-1NB 谁跑', { exact: true }).selectOption('14214'); // 人定过的才算不一样，自己填的默认司机直接让给 NB
  await paste(t1); await shot(site, 'b2-modal'); await site.getByRole('button', { name: '照 NB 填' }).click();
  A.match(asked.join(), /照 NB 里真实的派法/); A.match(asked.join('\n'), /处和表上的人不一样，先看看是不是派错了：\n33014 /); A.deepEqual([await who('33014-1NB'), await who('33014-2NB'), await who('33014-3NB'), await who('33018-1NB'), await who('33020-1NB')], ['3261', '90004', '13952', '90002', '90003']);
  A.deepEqual([await num('33014-2NB'), await num('33018-2NB')], ['117', '159']); let t = await text(); A.match(t, /33020 66 单/); A.doesNotMatch(t, /≈\d/);
  // 中介报了号：派单表变成转单。书签在「司机」面板选好那个规划号，「转单」「确定」由人点
  await site.getByLabel('33018-1NB 谁跑', { exact: true }).evaluate(e => { const o = document.createElement('option'); o.value = '90002001'; e.append(o); }); await site.getByLabel('33018-1NB 谁跑', { exact: true }).selectOption('90002001');
  await site.locator('header nav').getByRole('button', { name: '2 NB 排单', exact: true }).click(); await site.getByRole('button', { name: /复制派单表/ }).click(); const list = await site.evaluate(() => navigator.clipboard.readText()); A.equal(list.split('\n').length, 2); A.match(list, /33018\t1-143\t90002001\t\t90002$/); await shot(site, 'b6-list');
  await nb.bringToFront(); await nb.evaluate(v => { clicks.length = 0; const d = new DataTransfer(); d.setData('text/plain', v); document.querySelector('#nb-helper').shadowRoot.querySelector('[aria-label="粘贴派单表"]').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }, list);
  await read('选中'); A.match(await panel(), /选好了 143 单，号已复制。\s*点这个规划号上面的「转单」/); A.equal(await nb.evaluate(() => nb.s.picks.length), 143); await shot(nb, 'b7-move'); A.deepEqual((await nb.evaluate(() => clicks)).filter(c => /转单|确定|撤销/.test(c)), []);
  await nb.getByRole('button', { name: '转单' }).click(); await nb.getByPlaceholder('请选择司机号').fill('90002001'); for (const t of ['快速转单', '确认转单']) await nb.locator('.el-dialog', { hasText: t }).getByRole('button', { name: '确定' }).click(); await ctx.clock.runFor(6000);
  A.equal(await nb.evaluate(() => __nbHelper.state.jobs[0].state), 'ok'); A.match(await panel(), /✓ 派好了/);
  await read('重读'); await click('复制派单结果'); await site.bringToFront(); const t2 = await site.evaluate(() => navigator.clipboard.readText()); A.match(t2, /33018\t1-143\t143\t90002001\t/); await site.locator('header nav').getByRole('button', { name: '1 排司机', exact: true }).click(); await paste(t2); await site.getByRole('button', { name: '照 NB 填' }).click(); A.equal(await who('33018-1NB'), '90002001');
  // 司机开始送了：送掉的单不在「司机」面板里。整条派完的线接得回去，不碎成几段，也不说成没派
  await nb.evaluate(() => { nb.assign('33020', 71, 136, '90002'); nb.deliver('33014', 90, 95); nb.deliver('33014', 100, 100); nb.deliver('33018', 144, 145); nb.deliver('33020', 71, 136); });
  await read('重读'); A.match(await panel(), /已派 787 \/ 787 单，其中 75 单已经不在司机名下/); await shot(nb, 'b8-sent');
  await click('复制派单结果'); const t3 = await site.evaluate(() => navigator.clipboard.readText()); A.match(t3, /33014\t1-116\t116\t90026\t/); A.match(t3, /33018\t1-145\t145\t90002001\t.*\t2\n/); A.match(t3, /33020\t71-136\t66\t\?\t/); A.match(t3, /33014\t=\t349\tfull/);
  // 在网站哪里按 Ctrl + V 都认，不用先点「粘贴单量」
  await site.bringToFront(); await site.locator('body').click({ position: { x: 5, y: 5 } }); await site.keyboard.press('Control+V'); await site.waitForTimeout(200); A.deepEqual([await who('33014-1NB'), await num('33014-1NB'), await num('33020-2NB'), await num('33018-1NB'), await num('33018-2NB')], ['3261', '116', '66', '143', '159']); A.doesNotMatch(await text(), /还没派的没放进来/);
  // 整批派完再点「读号段」：直接给派单结果，不拿旧切点
  await read('读号段'); A.match(await panel(), /复制派单结果/); A.deepEqual(await nb.evaluate(() => Object.values(__nbHelper.state.lines).filter(l => l.gone !== l.total).map(l => l.no)), []);
  // 换批次：面板跟着换。单子没换过来以前不给复制上一批的数
  await nb.evaluate(() => { nb.s.tab = '区域'; }); await ctx.clock.runFor(3000); await nb.evaluate(() => nb.swap('THIRD202612241200', 'YOWSBT20261224009', '33020')); await ctx.clock.runFor(2600); A.match(await panel(), /换了批次，等 NB 加载完/); A.ok(await ui('button:text-is("复制单量")').isDisabled());
  await ctx.clock.runFor(6000); A.match(await panel(), /2 条线，651 单，THIRD202612241200/); A.doesNotMatch(await panel(), /换了批次|复制派单结果/); await click('复制单量'); A.match(await site.evaluate(() => navigator.clipboard.readText()), /THIRD202612241200[^]*33014\t349\n33018\t302\nNB号段\t[^]*33014\t-\t1-116\t116\t90026/);
  await nb.evaluate(() => nb.swap('THIRD202612251200', '')); await ctx.clock.runFor(8000); A.match(await panel(), /没有渥太华（YOW）的单/); A.ok(await ui('button:text-is("复制单量")').isDisabled());
  await shot(nb, 'b9-no-yow'); await nb.evaluate(() => nb.swap('THIRD202612241200', 'YOWSBT20261224009')); await ctx.clock.runFor(8000); A.match(await panel(), /2 条线，651 单，THIRD202612241200/); A.doesNotMatch(await panel(), /没有渥太华/);
  // 停在「司机」页签时换批次：一样跟着换
  await nb.evaluate(() => { nb.s.tab = '司机'; nb.swap('THIRD202612251200', 'YOWSBT20261225001'); }); await ctx.clock.runFor(6000); A.match(await panel(), /2 条线，651 单，THIRD202612251200/); A.doesNotMatch(await panel(), /再找一次/);
  // 转单窗口的「确定」在面板底下，面板自己让到右边过，记下的位置没变。按住标题拖开，才记新的，刷新后还在那里
  const at = () => ui('.box').boundingBox(), p0 = await at(), kept = () => nb.evaluate(() => JSON.parse(localStorage.getItem('nbh_v1') || '{}').pos?.map(Math.round)); A.ok(p0.x > 400, `没让开 ${p0.x}`); A.equal(await kept(), undefined); await nb.mouse.move(p0.x + 200, p0.y + 15); await nb.mouse.down(); await nb.mouse.move(p0.x + 500, p0.y - 85, { steps: 4 }); await nb.mouse.up(); const p1 = await at(); A.deepEqual([Math.round(p1.x - p0.x), Math.round(p1.y - p0.y)], [300, -100]); A.deepEqual(await kept(), [p1.x, (await nb.evaluate(() => innerHeight)) - p1.y - p1.height].map(Math.round));
  if (real) {
    await paste(fs.readFileSync(real, 'utf8')); await site.getByRole('button', { name: '照 NB 填' }).click(); t = await text(); A.match(t, /2003 单/); A.match(t, /33017 飞单/); A.doesNotMatch(t, /≈\d/);
    await shot(site, 'b3-today', { fullPage: true });
    await site.locator('header nav').getByRole('button', { name: '2 NB 排单', exact: true }).click(); await shot(site, 'b4-nb', { fullPage: true });
    await site.locator('header nav').getByRole('button', { name: '3 发群', exact: true }).click(); await shot(site, 'b5-msg', { fullPage: true }); A.doesNotMatch(await text(), /90005/);
    await site.reload(); await ctx.clock.runFor(1000); A.match(await text(), /飞单/);
  }
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('读派单结果跑通');
})().catch(e => { console.error(e); process.exit(1); });
