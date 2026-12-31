import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import raw from '../helper/core.js?raw';
import sideRaw from '../helper/side.js?raw';
import pointRaw from '../helper/point.js?raw';
import { bookmarkSource } from '../helper/compose';
import zones from '../src/data/zones.json';
import news from '../src/data/bookmark.json';
import { BOOKMARK_VERSION, TRIAL_VERSION, bookmarkCode, bookmarkHref, otherBookmark, whichBookmark } from '../src/bookmarklet';
import { parseNbTable } from '../src/core/nbTable';
import { parseLineTotals } from '../src/core/nb';
import { findBatch } from '../src/types';

// 书签里跑的就是这份源码，这里直接拿来测
const C = new Function(`${raw}; return NBCore`)(), Side = new Function(`${sideRaw}; return NBSide`)();

describe('书签：切点', () => {
  it('必须从 1 接到末尾', () => {
    expect(C.parseCuts('1-143, 144-302', 302)).toEqual([[1, 143], [144, 302]]);
    for (const bad of ['1-143, 145-302', '1-143, 143-302', '2-302', '1-301', '', 'abc']) expect(C.parseCuts(bad, 302), bad).toBeNull();
    for (let n = 1; n < 40; n++) for (let k = 1; k < 6; k++) expect(C.cutsFit(C.evenCuts(n, k), n)).toBe(true);
  });
  it('断号、重号都报', () => {
    expect(C.checkNumbers([3, 1, 2]).ok).toBe(true); expect(C.checkNumbers([1, 2, 4])).toMatchObject({ ok: false, miss: [3] });
    expect(C.checkNumbers([1, 2, 2])).toMatchObject({ ok: false, dup: [2] }); expect(C.checkNumbers([]).ok).toBe(false);
  });
  it('有单派掉了：剩下的号还是整条线的号，空着的要正好等于派掉的', () => {
    expect(C.checkNumbers([4, 5, 6], 6, 3)).toMatchObject({ ok: true, miss: [1, 2, 3] }); // 前面 3 单派掉了
    expect(C.checkNumbers([1, 2, 3], 6, 3).ok).toBe(true); expect(C.checkNumbers([1, 2, 5, 6], 6, 2).ok).toBe(true); // 派掉的在后面、中间
    expect(C.checkNumbers([4, 5, 6], 6, 2).ok).toBe(false); expect(C.checkNumbers([1, 2, 4], 3, 0).ok).toBe(false); expect(C.checkNumbers([5, 5, 6], 6, 3).ok).toBe(false);
  });
});

describe('书签：派完司机后', () => {
  it('派掉的号补回来；书签看着派完的知道是谁，别的写 ?', () => {
    const left = [{ n: 5, driver: '', fsa: 'K2J' }, { n: 6, driver: '', fsa: 'K2J' }];
    const items = C.withGone(left, 6, [{ from: 1, to: 2, got: '90008' }]);
    expect(items.map((i: any) => [i.n, i.driver])).toEqual([[1, '90008'], [2, '90008'], [3, '?'], [4, '?'], [5, ''], [6, '']]);
    // 不知道从哪切：只按派没派分行，区写 -
    expect(C.rowsOf('33014', items, []).map((r: any) => [r.zone, r.from, r.to, r.driver])).toEqual([['-', 1, 2, '90008'], ['-', 3, 4, '?'], ['-', 5, 6, '']]);
  });
  it('空着的号补成一段，最后空着的也补', () => {
    const at = (rows: any[], n?: number) => C.withGaps(rows, n).map((r: any) => [r.id, r.from, r.to, r.n]), a = { id: 'A', from: 1, to: 5, n: 5 }, b = { id: 'B', from: 9, to: 12, n: 4 };
    expect(at([a, b])).toEqual([['A', 1, 5, 5], ['', 6, 8, 3], ['B', 9, 12, 4]]); expect(at([a, b], 14).at(-1)).toEqual(['', 13, 14, 2]); expect(at([a, b], 12)).toHaveLength(3); expect(at([], 7)).toEqual([['', 1, 7, 7]]); expect(at([])).toEqual([]);
  });
  /** 号落在哪一区：33014 分 3 段，116、117、116 单 */
  const lab = [...Array(116).fill(1), ...Array(117).fill(2), ...Array(116).fill(3)], cuts = [[1, 116], [117, 233], [234, 349]];
  const plan = (...runs: [string, number, number][]) => C.withGaps(runs.map(([id, from, to]) => ({ id, from, to, n: to - from + 1 })), 349);
  it('派过司机的线：一个规划号当一个区，没派的那截按位置分', () => {
    const hide = (rows: any[]) => lab.map((z, i) => (rows.some(r => r.id && i + 1 >= r.from && i + 1 <= r.to) ? 0 : z)); // 派掉的单没有位置
    for (const runs of [[['A', 1, 116]], [['A', 117, 233]], [['A', 234, 349]], [['A', 1, 116], ['B', 234, 349]], [['A', 1, 116], ['A', 117, 233]], [['A', 1, 116], ['B', 117, 233], ['C', 234, 349]]] as [string, number, number][][]) { const rows = plan(...runs); expect(C.planCuts(rows, 3, hide(rows)), JSON.stringify(runs)).toEqual(cuts); }
    // 整条派完的不用看位置；没有分区图又有没派的，就不推
    expect(C.planCuts(plan(['A', 1, 100], ['B', 101, 349]), 2, null)).toEqual([[1, 100], [101, 349]]); expect(C.planCuts(plan(['A', 1, 116]), 3, null)).toBeNull();
  });
  it('一个人拿了两个区、一个区分给两个人、少派了几单：对不上就不推', () => {
    const none = (rows: any[], k = 3) => expect(C.planCuts(rows, k, lab.map((z, i) => (rows.some((r: any) => r.id && i + 1 >= r.from && i + 1 <= r.to) ? 0 : z)))).toBeNull();
    none(plan(['A', 1, 233])); none(plan(['A', 1, 60], ['B', 61, 116])); none(plan(['A', 1, 233], ['B', 234, 349])); none(plan(['A', 1, 60])); none(plan(['A', 1, 100])); none(plan(['A', 133, 233])); none(plan(['A', 1, 116], ['B', 134, 233])); none(plan(['A', 1, 60], ['B', 61, 116], ['C', 117, 349]), 2); none(plan(), 0);
    // 分区图和真圈的完全两样，也不推
    expect(C.planCuts(plan(['A', 1, 116]), 3, lab.map((_, i) => (i % 3) + 1))).toBeNull();
  });
  it('推出来的切点只当参考：区写 -，第几区写在最后一格；同一个大号连着两段也分得开', () => {
    const items = Array.from({ length: 349 }, (_, i) => ({ n: i + 1, driver: i < 233 ? '90004' : '', fsa: 'K2J', gone: i < 233 }));
    expect(C.rowsOf('33014', items, [], [1, 117, 234]).map((r: any) => [r.zone, r.from, r.to, r.driver, r.guess])).toEqual([['-', 1, 116, '90004', undefined], ['-', 117, 233, '90004', undefined], ['-', 234, 349, '', undefined]]);
    const text = C.rangesText('THIRD202612231200', [{ no: '33014', rows: C.rowsOf('33014', items, cuts, [1, 117, 234], true), note: '' }], BOOKMARK_VERSION); expect(text.split('\n').slice(2)).toEqual(['33014\t-\t1-116\t116\t90004\tK2J\t1', '33014\t-\t117-233\t117\t90004\tK2J\t2', '33014\t-\t234-349\t116\t\tK2J\t3']);
    expect(parseNbTable(text)!.lines[0]).toMatchObject({ zones: [], soft: cuts.map(([from, to]) => ({ from, to })) });
  });
  it('派完又在 NB 里换过人的，不再信书签记的', () => {
    const items = C.withGone([], 5, [{ from: 1, to: 2, got: '90008' }, { from: 3, to: 5, got: '90010' }]);
    expect(C.dropStale(items, [{ id: '90021', n: 2 }, { id: '90010', n: 3 }]).map((i: any) => i.driver)).toEqual(['?', '?', '90010', '90010', '90010']);
  });
  it('「司机」面板：按线、按人数单子，别的城市不要', () => {
    const o = (routeNumber: string, n: number) => Array.from({ length: n }, (_, i) => ({ routeNumber, deliveryOrderSortNo: i + 1 }));
    expect(C.tallyDrivers([
      { driverNum: 90008, name: 'A', driverRoutePlans: [{ customerOrders: o('33014', 116) }] },
      { driverNum: '90002001', name: 'B', driverRoutePlans: { x: 1, customerOrders: [...o('33018', 143), ...o('33020', 70)] } }, // 有时是对象，不是数组
      { driverNum: 20061, name: 'C', driverRoutePlans: [{ customerOrders: o('55001', 9) }] }, { driverNum: 90010, name: 'D', driverRoutePlans: null },
    ])).toEqual([{ no: '33014', id: '90008', n: 116 }, { no: '33018', id: '90002001', n: 143 }, { no: '33020', id: '90002001', n: 70 }]);
  });
});

describe('书签：NB 刷新后按位置推切点', () => {
  it('干净的数据推得一单不差', () => {
    const lab = [...Array(116).fill(1), ...Array(117).fill(2), ...Array(116).fill(3)];
    expect(C.inferCuts(lab, 3)).toEqual({ cuts: [[1, 116], [117, 233], [234, 349]], match: 1 });
  });
  it('边上有圈错的、有图外的，切点还在原处附近', () => {
    const lab: number[] = [...Array(116).fill(1), ...Array(117).fill(2), ...Array(116).fill(3)];
    for (const i of [5, 40, 112, 114, 118, 160, 230, 235, 300]) lab[i] = lab[i] === 1 ? 2 : lab[i] === 2 ? 3 : 1;
    for (const i of [20, 150, 290]) lab[i] = 0;
    const { cuts, match } = C.inferCuts(lab, 3);
    expect(Math.abs(cuts[0][1] - 116)).toBeLessThanOrEqual(4); expect(Math.abs(cuts[1][1] - 233)).toBeLessThanOrEqual(4); expect(match).toBeGreaterThan(0.95);
  });
  it('和逐个切点硬算的结果一样好', () => {
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let t = 0; t < 60; t++) {
      const n = 6 + Math.floor(rnd() * 20), k = 2 + Math.floor(rnd() * 2), lab = Array.from({ length: n }, () => Math.floor(rnd() * (k + 1)));
      const score = (cuts: number[][]) => cuts.reduce((s, c, i) => s + lab.slice(c[0] - 1, c[1]).filter(z => z === i + 1).length, 0);
      let best = 0;
      for (let a = 1; a < n; a++) { if (k === 2) best = Math.max(best, score([[1, a], [a + 1, n]])); else for (let b = a + 1; b < n; b++) best = Math.max(best, score([[1, a], [a + 1, b], [b + 1, n]])); }
      const got = C.inferCuts(lab, k); expect(C.cutsFit(got.cuts, n)).toBe(true); expect(score(got.cuts)).toBe(best);
    }
  });
  it('完全对不上的，吻合度低，不会硬用', () => {
    const lab = Array.from({ length: 120 }, (_, i) => [3, 1, 2][i % 3]);
    expect(C.inferCuts(lab, 3).match).toBeLessThan(0.8);
  });
  it('分区图的坐标次序和书签里用的一致', () => {
    const t = (zones as any).templates['33014-3'][0], big = [...t.rings].sort((a: any, b: any) => b.length - a.length)[0] as number[][];
    const xs = big.map(p => p[0]), ys = big.map(p => p[1]); let hit = 0;
    for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) if (C.inRing(Math.min(...xs) + ((Math.max(...xs) - Math.min(...xs)) * (i + 0.5)) / 20, Math.min(...ys) + ((Math.max(...ys) - Math.min(...ys)) * (j + 0.5)) / 20, big)) hit++;
    expect(hit).toBeGreaterThan(80); expect(xs[0]).toBeLessThan(-70); // 经度在前
  });
});

describe('书签复制的两种表，网站都读得回来', () => {
  const items = Array.from({ length: 349 }, (_, i) => ({ n: i + 1, driver: i < 80 ? '90008' : i < 116 ? '90002001' : '', fsa: i < 200 ? 'K2J' : 'K2G' }));
  it('单量表', () => {
    const text = C.totalsText('THIRD202612231200', [{ no: '33014', total: 349 }, { no: '33018', total: 1302 }], BOOKMARK_VERSION);
    expect(parseLineTotals(text)).toEqual({ '33014': 349, '33018': 1302 }); expect(findBatch(text)).toEqual({ batchId: 'THIRD202612231200', date: '12/24/2026' });
  });
  it('号段表：一个区换过司机会分行，区号不变', () => {
    const rows = C.rowsOf('33014', items, [[1, 116], [117, 233], [234, 349]]);
    expect(rows.map((r: any) => [r.zone, r.from, r.to, r.driver])).toEqual([['33014-1NB', 1, 80, '90008'], ['33014-1NB', 81, 116, '90002001'], ['33014-2NB', 117, 233, ''], ['33014-3NB', 234, 349, '']]);
    const x = parseNbTable(C.rangesText('THIRD202612231200', [{ no: '33014', rows, drivers: [{ id: '90008', n: 80 }], note: '' }, { no: '33019', rows: [], note: '号码不连续' }], BOOKMARK_VERSION))!;
    expect(x.lines[0].zones).toEqual([{ from: 1, to: 116 }, { from: 117, to: 233 }, { from: 234, to: 349 }]);
    expect(x.lines[0].parts[1]).toEqual({ from: 81, to: 116, driver: '90002001' }); expect(x.lines[1]).toMatchObject({ base: '33019', zones: [], note: '号码不连续' });
    expect(x).toMatchObject({ batchId: 'THIRD202612231200', date: '12/24/2026' }); expect(x.lines[0].drivers).toEqual([{ id: '90008', n: 80 }]);
  });
  it('看得出是不是旧书签复制的', () => {
    const now = C.totalsText('THIRD202612231200', [{ no: '33014', total: 349 }], BOOKMARK_VERSION);
    expect(otherBookmark(now)).toBe(false); expect(otherBookmark(now.replace(/\n/g, '\r\n'))).toBe(false); // Windows 的换行
    expect(otherBookmark('NB单量\tTHIRD202612231200\n33014\t349')).toBe(true); expect(otherBookmark('NB号段\tTHIRD202612231200\r\n线\t区')).toBe(true);
    expect(otherBookmark(C.rangesText('THIRD202612231200', [], '12-01'))).toBe(true); expect(otherBookmark('33014 349')).toBe(false); expect(otherBookmark('')).toBe(false);
  });
});

describe('书签读派单表', () => {
  it('读得回来；不是派单表、格式不对的行都不要', () => {
    expect(C.parseJobs('NB派单\tTHIRD202612231200\n33014\t1-116\t90008\tBen\n33018\t1-143\t90002001\t\t90002\nxx\t1-2\t3')).toEqual({ batch: 'THIRD202612231200', jobs: [
      { no: '33014', from: 1, to: 116, id: '90008', name: 'Ben', main: '', state: '' }, { no: '33018', from: 1, to: 143, id: '90002001', name: '', main: '90002', state: '' }] });
    expect(C.parseJobs('33014\t1-116\t90008')).toBeNull(); expect(C.parseJobs('hello')).toBeNull();
  });
});

describe('连着网站时，派单表一变就并进面板', () => {
  const job = (no: string, from: number, to: number, id: string, state = '', main = '') => ({ no, from, to, id, name: '', main, state }), brief = (l: any[]) => l.map(j => `${j.no} ${j.from}-${j.to} ${j.main ? `${j.main}→` : ''}${j.id}${j.state ? ` ${j.state}` : ''}`);
  it('勾着的、派好的留着；网站上没有了的，没派的去掉；次序照线、照号', () => {
    const old = [job('33018', 1, 143, '90002', 'ok'), job('33014', 1, 116, '90008', 'picked'), job('33014', 117, 233, '90020')];
    const r = C.mergeJobs(old, [job('33019', 1, 86, '90019'), job('33014', 1, 116, '90008')]);
    expect(brief(r.jobs)).toEqual(['33014 1-116 90008 picked', '33018 1-143 90002 ok', '33019 1-86 90019']); expect(r.gone).toBeUndefined();
  });
  it('勾着的那段换了人、不用派了：说得出是哪段、换成谁', () => {
    const old = [job('33014', 1, 116, '90008', 'picked')], swap = C.mergeJobs(old, [job('33014', 1, 116, '90020')]);
    expect([swap.gone.id, swap.now.id, brief(swap.jobs)]).toEqual(['90008', '90020', ['33014 1-116 90020']]);
    const none = C.mergeJobs(old, []); expect([none.gone.id, none.now, none.jobs]).toEqual(['90008', undefined, []]);
  });
  it('挂在大号上的，中介报了司机就换成转单，原来那条不再算派好', () => {
    expect(brief(C.mergeJobs([job('33018', 1, 143, '90002', 'ok'), job('33018', 144, 302, '90017', 'ok')], [job('33018', 1, 143, '90002001', '', '90002')]).jobs)).toEqual(['33018 1-143 90002→90002001', '33018 144-302 90017 ok']);
  });
});

describe('书签本身', () => {
  // 成品是去掉空格的，查规矩看拼好的原样
  const code = bookmarkSource(), out = bookmarkCode();
  it('拼好的代码没有语法错，占位都填上了', () => { for (const c of [code, out]) { expect(() => new Function(c)).not.toThrow(); expect(c).not.toMatch(/__[A-Z_]+__|\/\*(MOVE|LINE|ZONE|LINK|WHO|STRAY|ORDER|POINT|AUTO|SIDE|GIVE)/); } });
  it('成品只是去掉了空格：要紧的字都在，比原样小', () => { for (const w of ['NB 排线助手', '转几单给别人', '全选', '取消全选', news.v]) expect(out).toContain(w); expect(out.length).toBeLessThan(code.length); expect(out).not.toContain('\n'); });
  it('放进链接再取出来一字不差', () => {
    const href = bookmarkHref(); expect(href.startsWith('javascript:')).toBe(true); expect(decodeURIComponent(href.slice('javascript:'.length))).toBe(out); expect(href.length).toBeLessThan(300_000); // Chrome 的上限是 2 MB，这里只防着无意中变得太大
  });
  it('不带司机名字和号码，不加载外面的代码，不点会改数据的按钮', () => {
    expect(code).not.toMatch(/9000[0-9]|Adam|Liban/); expect(code).not.toMatch(/createElement\(['"]script|\beval\(|import\(/);
    const all = (re: RegExp) => [...new Set([...code.matchAll(re)].map(m => m[1]))].sort();
    // 提到过的 NB 按钮就这些。「应用此结果」只看在不在，结果窗口还开着就点那个窗口的「关闭」，页面别处的「关闭」不碰
    expect(all(/\bbtns?\('([^']+)'/g)).toEqual(['查看路线', '刷新', '清空', '确定清空', '结束排单并清空', '退出框选', '全选', '取消全选', '地图选点', '改名', '应用此结果', '关闭', '区域框选', '新建', '知道了', '加载更多'].sort());
    expect(code).toContain("const r = btn('应用此结果'); if (r) { btn('关闭', r.closest(WIN) || document)?.click();");
    // 圈区时才点的几个
    expect(all(/\bpress\(([^)]*)\)/g)).toEqual(["i ? '加选' : '新建'", "'自动分配未分组'", "'各区域连续'"].sort());
    // 排单、存、派、转，都由人点
    expect(code).not.toMatch(/(?:saveBtn|isSave|best|stage)\([^)]*\)[^;]{0,12}\.click|(?:排单|应用此结果|应用路径|确认并入库|分配司机|确认派单|转单|确定|取消|重置|清除排单|撤销)'[^);]*\)[^;]{0,20}\.click/);
  });
  it('画圈指按钮的那部分只看、只画，一下都不点', () => {
    expect(code).toContain('点这里'); expect(pointRaw).not.toMatch(/\.click\(|\bpress\(|\bbtn\(|dispatchEvent|onToggleOrder|setVal\(/);
  });
});

it('装完点一下：认得出是哪个书签、是不是旧的', () => {
  const as = (trial: boolean, old: boolean, behind: boolean) => ({ trial, old, behind });
  expect(whichBookmark(BOOKMARK_VERSION)).toEqual(as(false, false, false)); expect(whichBookmark(TRIAL_VERSION)).toEqual(as(true, false, false));
  expect(whichBookmark('12-20')).toEqual(as(false, true, false)); expect(whichBookmark('12-24b-auto1')).toEqual(as(true, true, false));
  // NB 12/29 改版，以前的书签圈不了区、认不出派给了谁：都要换。它们自己的面板上也写着「太旧了，先别用」（min）
  for (const v of ['12-27', '12-27b', '12-28', '12-28b', '12-29', '12-29b']) { expect(whichBookmark(v), v).toEqual(as(false, true, false)); expect(otherBookmark(`NB派线\tTHIRD202612241200\t书签 ${v}`), v).toBe(true); }
  expect(whichBookmark('12-29b-auto6')).toEqual(as(true, true, false)); expect(news.min).toBe(8);
  expect(whichBookmark('Claude-1229')).toEqual(as(false, false, false)); expect(otherBookmark('NB派线\tTHIRD202612241200\t书签 Claude-1229')).toBe(false); // 侧边栏的 Claude 搬过来的，不是书签
});

it('有新版时书签面板上说一句：文件里的字不长，号是整数', () => {
  expect([news.n, news.min].every(Number.isInteger)).toBe(true); expect(news.min).toBeLessThanOrEqual(news.n); expect(news.zh.length).toBeLessThanOrEqual(60); expect(news.en.length).toBeLessThanOrEqual(120); expect(news.v.length).toBeLessThanOrEqual(12); expect(bookmarkSource()).toContain(`BUILD = ${news.n},`);
});

describe('试用书签', () => {
  const code = bookmarkSource(true), normal = bookmarkSource();
  it('拼得起来，占位都填上了；放进链接再取出来一字不差', () => {
    for (const c of [code, bookmarkCode(true)]) { expect(() => new Function(c)).not.toThrow(); expect(c).not.toMatch(/__[A-Z_]+__|\/\*(MOVE|LINE|ZONE|LINK|WHO|STRAY|ORDER|POINT|AUTO|SIDE|GIVE)/); expect(c).toContain(TRIAL_VERSION); }
    expect(decodeURIComponent(bookmarkHref(true).slice('javascript:'.length))).toBe(bookmarkCode(true));
  });
  it('普通书签里没有自动排线、照表派司机；试用的也不点「重置」「转单」，「确认派单」只有照表派那一处点', () => {
    for (const w of ['自动排线', '照表派司机', 'gv.', '/*GIVE*/', '^清除排单', 'NBSide', 'yowT', 'Claude', '/*SIDE']) expect(normal, w).not.toContain(w);
    expect(code).not.toContain('/*SIDE');
    expect(code).not.toMatch(/(press|btns?)\('(重置|确定重置|转单)'/); expect(code.match(/btns?\('确认派单'/g)).toHaveLength(1); expect(normal).not.toMatch(/btns?\('(分配司机|确认派单)'/);
  });
  it('复制出来的表网站照收', () => { expect(otherBookmark(C.totalsText('THIRD202612231200', [], TRIAL_VERSION))).toBe(false); });
});

describe('侧边栏的 Claude 排过的线', () => {
  const row = (no: string, a: number, b: number, more = {}) => ({ k: `${no.slice(3)}-1`, no, a, b, n: b - a + 1, area: 'X', ...more }), at = '45.271,-75.741 K2J:80';
  const read = (rows: unknown, batch = 'THIRD202612231200') => Side.linesOf(JSON.stringify({ THIRD202612231200: rows, THIRD202612221200: [row('33014', 1, 300)] }), batch, C.cutsFit);
  it('只要这个批次的；切点、打算给谁、派了谁都在', () => {
    expect(read([row('33014', 117, 233, { own: '90004', drv: '90004001', who: '某人', at }), row('33014', 1, 116, { own: '90008', at }), row('33019', 1, 86), row('33019', 87, 173, { own: '不认识' })])).toEqual({
      '33014': [{ cut: [1, 116], own: '90008', got: '', auto: true }, { cut: [117, 233], own: '90004', got: '90004001', auto: true }],
      '33019': [{ cut: [1, 86], own: '', got: '', auto: false }, { cut: [87, 173], own: '', got: '', auto: false }] });
    expect(read([], 'THIRD202612221200')).toEqual({ '33014': [{ cut: [1, 300], own: '', got: '', auto: false }] });
  });
  it('号断了的线不要；没存过、存坏了、换了格式都当没有', () => {
    expect(Object.keys(read([row('33014', 1, 116), row('33014', 118, 233), row('33018', 5, 90), row('33025', 1, 121)]))).toEqual(['33025']);
    for (const bad of [null, '', '{', '[]', '{"THIRD202612231200":7}', '{"THIRD202612231200":[null,{"no":"14"}]}']) expect(Side.linesOf(bad, 'THIRD202612231200', C.cutsFit), String(bad)).toEqual({});
  });
  it('打算给谁跟在号段表后面，网站读得回来；没定的不写', () => {
    const line = { no: '33014', rows: C.rowsOf('33014', Array.from({ length: 233 }, (_, i) => ({ n: i + 1, driver: '', fsa: '' })), [[1, 116], [117, 233]]), note: '', side: read([row('33014', 1, 116, { own: '90008' }), row('33014', 117, 233)])['33014'] };
    const [x] = parseNbTable(C.rangesText('THIRD202612231200', [line], TRIAL_VERSION) + Side.planText([line, { no: '33018' }]))!.lines;
    expect(x.plan).toEqual([{ from: 1, to: 116, id: '90008' }]); expect(x.zones).toEqual([{ from: 1, to: 116 }, { from: 117, to: 233 }]);
  });
});

it('普通书签的内容变了，版本号也要跟着变：员工装的是旧内容，不改版本网站认不出来', () => {
  // 这里不对，说明 helper/ 里普通书签也用的部分改过。真要改：src/data/bookmark.json 的 v 换新的、n 加 1、写一句多了什么，再把下面的指纹换成报错里的
  // 指纹里不算「多了什么」那句话；只改注释、空格、版本号本身，也不算。起终点坐标也不算：书签打开时会去取最新的 lines.json，带着的只是备份；每条线分几段（defaults.json 的 k）也一样
  const body = bookmarkSource().replace(`VER = ${JSON.stringify(news.v)}, BUILD = ${news.n}`, '').replace(/ENDS = \{.*?\}, COLOR/, 'COLOR').replace(/K_DEFAULT = \{.*?\}, /, '');
  expect([news.n, BOOKMARK_VERSION, createHash('sha256').update(body).digest('hex').slice(0, 12)]).toEqual([16, '12-31b', 'abeb18cc40b5']);
});

it('推出来的切点挪到旁边换司机的地方，离得远的不动', () => {
  expect(C.snapCuts([[1, 113], [114, 236], [237, 349]], 349, [117, 234])).toEqual([[1, 116], [117, 233], [234, 349]]);
  expect(C.snapCuts([[1, 113], [114, 236], [237, 349]], 349, [161])).toEqual([[1, 113], [114, 236], [237, 349]]);
  expect(C.snapCuts([[1, 60], [61, 120]], 120, [])).toEqual([[1, 60], [61, 120]]);
});
