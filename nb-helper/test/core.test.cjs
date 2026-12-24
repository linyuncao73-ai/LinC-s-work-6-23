const { test } = require('node:test'), A = require('node:assert/strict'), C = require('../src/core.js');
const cfg = require('../config.json'), R = require('../roster.example.json');
const items = (n, drv = () => '') => Array.from({ length: n }, (_, i) => ({ n: i + 1, driver: drv(i + 1), fsa: i < n / 2 ? 'K4A' : 'K1C' }));
const seg18 = () => C.segmentsOf('33018', items(302), [[1, 143], [144, 302]], 2);
const to18 = { '33018-1-143': '90002', '33018-144-302': '90017' };

test('切点必须从 1 接到末尾', () => {
  A.deepEqual(C.parseCuts('1-143, 144-302', 302), [[1, 143], [144, 302]]);
  for (const bad of ['1-143, 145-302', '1-143, 143-302', '2-302', '1-301', '', 'abc']) A.equal(C.parseCuts(bad, 302), null, bad);
  for (let n = 1; n < 40; n++) for (let k = 1; k < 5; k++) A.ok(C.cutsFit(C.evenCuts(n, k), n));
});
test('断号重号要报出来', () => {
  A.ok(C.checkNumbers([3, 1, 2]).ok); A.deepEqual(C.checkNumbers([1, 2, 4]).miss, [3]); A.deepEqual(C.checkNumbers([1, 2, 2]).dup, [2]);
  A.equal(C.checkNumbers([2, 3]).ok, false); A.equal(C.checkNumbers([]).ok, false);
});
test('知道切点：按 NB 的区；不知道：均分并标明是估的', () => {
  A.deepEqual(seg18().map(s => [s.name, s.from, s.to, s.n, s.guess]), [['33018-1NB', 1, 143, 143, false], ['33018-2NB', 144, 302, 159, false]]);
  A.ok(C.segmentsOf('33018', items(302), null, 2).every(s => s.guess));
  A.ok(C.segmentsOf('33018', items(302), [[1, 100]], 2).every(s => s.guess), '旧切点对不上单量就不用');
});
test('已派的按司机切；区号不会因为合并而错位', () => {
  const s = C.segmentsOf('33022', items(100, n => (n <= 60 ? 'A' : 'B')), null, 4);
  A.deepEqual(s.map(x => [x.from, x.to, x.driver, x.guess]), [[1, 60, 'A', false], [61, 100, 'B', false]]);
  const t = C.segmentsOf('33022', items(100, n => (n <= 60 ? 'A' : 'B')), [[1, 30], [31, 60], [61, 100]], 4);
  A.deepEqual(t.map(x => x.name), ['33022-1NB', '33022-2NB', '33022-3NB']);
});
test('中介消息和现行格式一字不差', () => {
  const m = C.messages(seg18(), to18, cfg, R, { date: '12/24/2026', batch: 'THIRD202612231200' }).find(x => x.key === '90002');
  A.equal(m.text, `*ALAWI* | 12/24/2026 | THIRD202612231200\n\n📍 *8218*\n• TBD @ 06:00 AM (#33018-1NB) [Orleans E/M K4A] [1-143] [143]\n\n*Sum:* 1 Route / 143 items\n\nTomorrow's NB routes. Please send me the driver name and NB driver ID for each route, thanks`);
});
test('个人司机合成一条，没分的不写进去', () => {
  const s = C.segmentsOf('33014', items(349), [[1, 116], [117, 233], [234, 349]], 3), to = Object.fromEntries(s.map(x => [x.key, C.defaultTo(x, 3, cfg)]));
  const m = C.messages(s, to, cfg, R, { date: 'D', batch: 'B' });
  A.equal(m.length, 1); A.equal(m[0].n, 232); A.match(m[0].text, /90008 - Ben @ 06:00 AM \(#33014-1NB\) \[.*\] \[1-116\]$/m); A.doesNotMatch(m[0].text, /33014-2NB/);
});
test('人数和默认不同就不套默认司机', () => { A.equal(C.defaultTo(seg18()[0], 3, cfg), ''); A.equal(C.defaultTo(seg18()[0], 2, cfg), '90002'); });

const chk = (t, segs = seg18(), to = to18) => C.checkReplies(t, segs, to, cfg, R);
test('回复：几种写法都认得', () => {
  for (const t of ['18-1 90002001 Hussein', '33018-1NB: 90002001 hussein', '[10:33 p.m., 2026-12-23] Alawi: 18-1 Hussein 90002001', '• 90002001 - Hussein @ 06:00 AM (#33018-1NB) [Orleans E] [1-143] [143]', '18-1\nHussein 90002001']) {
    const r = chk(t); A.equal(r.length, 1, t); A.deepEqual([r[0].tag, r[0].id, r[0].problems], ['33018-1NB', '90002001', []], t);
  }
});
test('回复：有问题的一条都不放行', () => {
  const p = t => { const r = chk(t); A.ok(r.length && r.every(x => !x.ok), t); return r.map(x => x.problems.join()).join('|'); };
  A.match(p('18-2 90002001 Hussein'), /号对不上/); A.match(p('18-1 90002001 Ibrahim'), /名字对不上/); A.match(p('18-1 90002099 Omar'), /名册里没有/);
  A.match(p('18-1 90002'), /主号/); A.match(p('19-1 90002001'), /没有这一段/); A.match(p('90002001 Hussein'), /没写是哪条线/);
  A.match(p('18-1 90002001\n18-1 90002002'), /不同的人/); A.match(p('18-1 90002001 or 90002002'), /两个司机号/); A.match(p('18-1 Hussein'), /没报司机号/);
  A.ok(chk('18-1 90002001', C.segmentsOf('33018', items(302, () => 'x'), [[1, 143], [144, 302]], 2)).every(x => !x.ok), '已有司机');
  A.equal(chk('ok thanks 2026-12-23 5:30').length, 0);
});
test('日期 = 批次日 + 1，跨年也对', () => { A.equal(C.dateFrom('THIRD202612231200'), '12/24/2026'); A.equal(C.dateFrom('YOWSBT20261231003'), '01/01/2027'); });
test('占比', () => A.deepEqual(C.shares(seg18(), to18, cfg).map(x => [x.team, x.pct]), [['PARFAIT', 52.6], ['ALAWI', 47.4]]));
