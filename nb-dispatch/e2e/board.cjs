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
  const read = async n => { await click(n); for (let i = 0; i < 120; i++) { await ctx.clock.runFor(500); if (!(await nb.evaluate(() => __nbHelper.state.busy))) return; } throw new Error('读太久'); };
  // 有单勾着、还没派人：不硬读
  await nb.evaluate(() => { nb.s.checked = ['a']; }); await read('读派单结果'); A.match(await panel(), /勾着 1 单/); await nb.evaluate(() => { nb.s.checked = []; });
  await read('读派单结果'); A.match(await panel(), /还没有派给任何人/);
  // 14 派给三个人，18 两段挂大号，20 只派了一段
  await nb.evaluate(() => { nb.assign('33014', 1, 116, '90026'); nb.assign('33014', 117, 233, '90004'); nb.assign('33014', 234, 349, '90020'); nb.assign('33018', 1, 143, '90002'); nb.assign('33018', 144, 302, '90017'); nb.assign('33020', 1, 70, '90003'); clicks.length = 0; });
  await read('读派单结果'); A.match(await panel(), /3 条线，已派 721 \/ 787 单/); await shot(nb, 'b1-helper');
  A.deepEqual((await nb.evaluate(() => clicks)).filter(c => /派单|排单|重置|撤销|转单/.test(c)), []);
  await click('复制派单结果'); const t1 = await site.evaluate(() => navigator.clipboard.readText()); A.match(t1, /^NB派线\tTHIRD202612231200\t书签 \S+\n/); A.match(t1, /33014\t117-233\t117\t90004\t/); A.match(t1, /33020\t=\t136/);

  // 网站上先有一张默认的表，再照 NB 换掉
  await paste('THIRD202612231200\n33014 349\n33018 302\n33020 136'); await site.getByRole('button', { name: '生成排线' }).click(); A.notEqual(await who('33014-1NB'), '3261');
  await paste(t1); await shot(site, 'b2-modal'); await site.getByRole('button', { name: '照 NB 填' }).click();
  A.match(asked.join(), /照 NB 里真实的派法/); A.deepEqual([await who('33014-1NB'), await who('33014-2NB'), await who('33014-3NB'), await who('33018-1NB'), await who('33020-1NB')], ['3261', '90004', '13952', '90002', '90003']);
  A.deepEqual([await num('33014-2NB'), await num('33018-2NB')], ['117', '159']); let t = await text(); A.match(t, /33020 66 单/); A.doesNotMatch(t, /≈\d/);
  if (real) {
    await paste(fs.readFileSync(real, 'utf8')); await site.getByRole('button', { name: '照 NB 填' }).click(); t = await text(); A.match(t, /2003 单/); A.match(t, /33017 飞单/); A.doesNotMatch(t, /≈\d/);
    await shot(site, 'b3-today', { fullPage: true });
    await site.locator('header nav').getByRole('button', { name: '2 NB 排单', exact: true }).click(); await shot(site, 'b4-nb', { fullPage: true });
    await site.locator('header nav').getByRole('button', { name: '3 发群', exact: true }).click(); await shot(site, 'b5-msg', { fullPage: true }); A.doesNotMatch(await text(), /90005/);
    await site.reload(); await ctx.clock.runFor(1000); A.match(await text(), /飞单/);
  }
  A.deepEqual(errs, []); await br.close(); server.close(); console.log('读派单结果跑通');
})().catch(e => { console.error(e); process.exit(1); });
