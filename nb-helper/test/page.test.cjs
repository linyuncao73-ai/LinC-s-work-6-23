// 用一个仿 NB 的 Vue 页面走一遍：结构照 skill 脚本里用到的写。真 NB 要登录，这里测不到
const { chromium } = require('playwright'), A = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { execFileSync } = require('node:child_process');
const dir = path.join(__dirname, '..');
execFileSync('node', ['build.mjs', 'roster.example.json', 'dist/test.html'], { cwd: dir });
const href = fs.readFileSync(path.join(dir, 'dist/test.html'), 'utf8').match(/href="javascript:([^"]+)"/)[1];
const vue = fs.readFileSync(path.join(dir, 'node_modules/vue/dist/vue.global.prod.js'), 'utf8');
const mock = () => {
  const { createApp, h, reactive, shallowReactive } = Vue; window.clicks = [];
  const mk = (no, n, sched, drv) => ({ routeNo: no, orderCount: n, orders: [], virtualRoutes: [], all: Array.from({ length: n }, (_, i) => ({ id: `${no}-${(i * 7) % n}`, address: i === 5 && no === '33019' ? 'TEST 1' : `${i} Main St`, postalCode: i % 2 ? 'K4A 1A1' : 'K1C 2B2', coord: { x: -75.5 + i / 9999, y: 45.4 } })), sched, drv });
  const s = reactive({ on: {}, checked: [], gone: '', panel: '', busy: false });
  const x = window.mock = shallowReactive({ routes: [mk('33014', 30, 30), mk('33018', 29, 29), mk('33019', 20, 15), mk('33020', 10, 10, i => (i < 5 ? '90002001' : '90002')), mk('33022', 12, 0)], map: new Map(), v: 0 });
  window.s = s; const stored = new Set(x.routes.flatMap(r => r.all.slice(0, r.sched).map(o => o.id)));
  const drv = new Map(x.routes.flatMap(r => (r.drv ? r.all.map(o => [o.id, r.drv(+o.id.split('-')[1])]) : [])));
  window.breakLine = no => { const r = x.routes.find(q => q.routeNo === no); r.broken = true; };
  const b = (t, f) => h('button', { onClick: () => { window.clicks.push(t); f && f(); } }, t);
  const OrderPanel = { name: 'OrderPanel', props: ['subBatchList', 'storedOrders', 'sortedCoordsMap', 'orderDriverMap', 'v'], render() {
    return h('div', this.subBatchList.map(sb => h('div', { class: 'el-collapse-item' }, [h('div', { class: ['el-collapse-item__header', 'is-active'] }, sb.subBatchNo), ...sb.routes.map(r => h('div', { class: 'el-collapse-item' }, [
      h('div', { class: ['el-collapse-item__header', s.on[r.routeNo] && 'is-active'], onClick: () => { s.on[r.routeNo] = !s.on[r.routeNo]; setTimeout(() => { r.orders = r.all; }, 300); } }, `${r.routeNo} 共 ${r.orderCount}`),
      s.on[r.routeNo] ? h('div', [b('清除排单'), b('查看路线', () => { s.checked = r.all.map(o => o.id); setTimeout(() => { x.map = new Map(r.all.slice(0, r.sched).map(o => [o.id, +o.id.split('-')[1] + (r.broken && +o.id.split('-')[1] > 3 ? 1 : 0)])); x.v++; }, 600); })]) : null]))])));
  } };
  createApp({ render: () => h('main', [`批次 THIRD202612231200 已选：${s.checked.length} `, b('清空', () => { s.checked = []; }), b('刷新'), b('重置'), b('分配司机'),
    s.panel ? h('div', ['区域顺序 ', s.panel, b('应用区域排单')]) : null,
    h(OrderPanel, { subBatchList: [{ subBatchNo: 'YOWSBT20261223003', routes: x.routes }], storedOrders: stored, sortedCoordsMap: x.map, orderDriverMap: drv, v: x.v })]) }).mount('#app');
};
(async () => {
  const br = await chromium.launch(), g = await br.newPage({ viewport: { width: 1280, height: 860 } }), errs = [];
  g.on('pageerror', e => errs.push(e.message));
  await g.setContent('<div id="app"></div>'); await g.addScriptTag({ content: vue }); await g.evaluate(mock);
  const run = () => g.evaluate(c => { (0, eval)(decodeURIComponent(c)); }, href);
  const text = () => g.evaluate(() => document.querySelector('#nb-helper').shadowRoot.querySelector('.box').innerText);
  const inUi = f => g.locator('#nb-helper').locator(f);
  const ready = () => g.waitForFunction(() => !window.__nbHelper.state.busy, null, { timeout: 40000 });
  // setContent 的页面没有 localStorage 权限时也要能用
  await run(); A.match(await text(), /全部读取/);

  // 有勾选的单：不许动
  await g.evaluate(() => { s.checked = ['a', 'b']; window.clicks = []; }); await inUi('text=全部读取').first().click(); await ready();
  A.match(await text(), /勾着 2 单/); A.deepEqual(await g.evaluate(() => window.clicks), []);
  await g.evaluate(() => { s.checked = []; });

  // 区域面板开着时自动记下切点，区域没改名的不记
  await g.evaluate(() => { s.panel = '33014-1NB 改名 9 单 号段 1–9 33014-2NB 改名 11 单 号段 10–20 33014-3NB 改名 10 单 号段 21–30 未分组 0 单 '; });
  await g.waitForTimeout(3000); await g.evaluate(() => { s.panel = ''; breakLine('33019'); window.clicks = []; });

  await inUi('text=全部读取').first().click(); await ready();
  const st = await g.evaluate(() => { const l = window.__nbHelper.state.lines; return Object.fromEntries(Object.entries(l).map(([k, v]) => [k, { n: v.items.length, bad: !!v.bad, warn: v.warn.join() }])); });
  A.equal(st['33014'].n, 30); A.equal(st['33018'].n, 29); A.ok(st['33019'].bad); A.match(st['33019'].warn, /不连续，缺 5/); A.match(st['33019'].warn, /还有 5 单没排/); A.equal(st['33022'].n, 0);
  const seg = await text(); A.match(seg, /1-9[\s\S]*10-20[\s\S]*21-30/); A.match(seg, /均分估的/); A.match(seg, /NB 已派 Test Hussein/); A.match(seg, /1 单地址可疑/);
  // 只点过这三种，读完勾选已还原
  const clicks = [...new Set(await g.evaluate(() => window.clicks))].sort(); A.deepEqual(clicks, ['查看路线', '清空'].sort()); A.equal(await g.evaluate(() => s.checked.length), 0);
  await g.screenshot({ path: path.join(dir, 'dist/shot1.png') });

  // 号段是估的：不给复制
  await inUi('.tab >> text=2 发消息').click(); A.equal(await inUi('button:disabled').count(), 2); await inUi('.tab >> text=1 号段').click();

  // 改切点：断开的不收，对的收下
  const cut = inUi('input[aria-label="33018 切点"]'); await cut.fill('1-10, 12-29'); await cut.press('Tab'); A.match(await text(), /中间不能断/);
  await cut.fill('1-14, 15-29'); await cut.press('Tab');
  await inUi('.tab >> text=2 发消息').click(); const msg = await text();
  A.equal(await inUi('button:disabled').count(), 0); A.doesNotMatch(msg, /中间不能断/);
  A.match(msg, /\*ALAWI\* \| 12\/24\/2026 \| THIRD202612231200/); A.match(msg, /\(#33018-1NB\).*\[1-14\] \[14\]/); A.match(msg, /还没分给谁：33014-2NB/); A.match(msg, /33019、33022 没排完或没读全/);
  await g.screenshot({ path: path.join(dir, 'dist/shot2.png') });
  await inUi('text=3 核对回复').click(); await inUi('textarea').fill('18-1 90002001 Hussein\n18-2 90002001 Hussein'); await inUi('textarea').press('Tab');
  const rep = await text(); A.match(rep, /先别派，1 条要问/); A.match(rep, /33018-2NB 90002001.*分给 PARFAIT/); A.match(rep, /可以派/);
  await g.screenshot({ path: path.join(dir, 'dist/shot3.png') });
  A.deepEqual(errs, []); await br.close(); console.log('page ok');
})().catch(e => { console.error(e); process.exit(1); });
