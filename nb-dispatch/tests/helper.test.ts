import { describe, expect, it } from 'vitest';
import raw from '../helper/core.js?raw';
import zones from '../src/data/zones.json';
import { BOOKMARK_VERSION, TRIAL_VERSION, bookmarkCode, bookmarkHref, otherBookmark, whichBookmark } from '../src/bookmarklet';
import { parseNbTable } from '../src/core/nbTable';
import { parseLineTotals } from '../src/core/nb';
import { findBatch } from '../src/types';

// 书签里跑的就是这份源码，这里直接拿来测
const C = new Function(`${raw}; return NBCore`)();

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
    expect(C.parseJobs('NB派单\tTHIRD202612231200\n33014\t1-116\t90008\tBen\n33018\t1-143\t90002001\t\nxx\t1-2\t3')).toEqual({ batch: 'THIRD202612231200', jobs: [
      { no: '33014', from: 1, to: 116, id: '90008', name: 'Ben', state: '' }, { no: '33018', from: 1, to: 143, id: '90002001', name: '', state: '' }] });
    expect(C.parseJobs('33014\t1-116\t90008')).toBeNull(); expect(C.parseJobs('hello')).toBeNull();
  });
});

describe('书签本身', () => {
  const code = bookmarkCode();
  it('拼好的代码没有语法错，占位都填上了', () => { expect(() => new Function(code)).not.toThrow(); expect(code).not.toMatch(/__(VERSION|K|ZONES_URL|CSS)__/); });
  it('放进链接再取出来一字不差', () => {
    const href = bookmarkHref(); expect(href.startsWith('javascript:')).toBe(true); expect(decodeURIComponent(href.slice('javascript:'.length))).toBe(code); expect(href.length).toBeLessThan(120_000);
  });
  it('不带司机名字和号码，不加载外面的代码，不点会改数据的按钮', () => {
    expect(code).not.toMatch(/9000[0-9]|Adam|Liban/); expect(code).not.toMatch(/createElement\(['"]script|\beval\(|import\(/);
    const clicks = [...code.matchAll(/btn\('([^']+)'[^)]*\)\??\)?\.?\s*\??\.click|btn\('([^']+)'/g)].map(m => m[1] ?? m[2]);
    expect([...new Set(clicks)].sort()).toEqual(['查看路线', '刷新', '清空', '确定清空', '结束排单并清空', '退出框选'].sort());
    for (const no of ['清除排单', '重置', '确定重置', '分配司机', '确认派单', '应用此结果', '撤销']) expect(code, no).not.toMatch(new RegExp(`btn\\('${no}'`));
  });
});

it('装完点一下：认得出是哪个书签、是不是旧的', () => {
  expect(whichBookmark(BOOKMARK_VERSION)).toEqual({ trial: false, old: false }); expect(whichBookmark(TRIAL_VERSION)).toEqual({ trial: true, old: false });
  expect(whichBookmark('12-20')).toEqual({ trial: false, old: true }); expect(whichBookmark('12-24b-auto1')).toEqual({ trial: true, old: true });
});

describe('试用书签', () => {
  const code = bookmarkCode(true), normal = bookmarkCode();
  it('拼得起来，占位都填上了；放进链接再取出来一字不差', () => {
    expect(() => new Function(code)).not.toThrow(); expect(code).not.toMatch(/__(VERSION|K|ZONES_URL|CSS)__|\/\*AUTO/);
    expect(decodeURIComponent(bookmarkHref(true).slice('javascript:'.length))).toBe(code); expect(code).toContain(TRIAL_VERSION);
  });
  it('普通书签里没有自动排线；试用的也不派司机、不点「重置」', () => {
    for (const w of ['应用此结果', '自动排线', 'NBPlan', '清除排单\'']) expect(normal, w).not.toContain(w);
    expect(code).not.toMatch(/(press|btns?)\('(分配司机|确认派单|重置|确定重置)'/);
  });
  it('复制出来的表网站照收', () => { expect(otherBookmark(C.totalsText('THIRD202612231200', [], TRIAL_VERSION))).toBe(false); });
});
