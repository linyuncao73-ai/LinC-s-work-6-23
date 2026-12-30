import { describe, expect, it } from 'vitest';
import usual from '../src/data/defaults.json';
import { liveSay, readLive } from '../src/core/nbLink';
import { applyNbTable, assignState, parseNbTable } from '../src/core/nbTable';
import { buildFromTotals, driverFields, parseLineTotals, usualOf, usualTable } from '../src/core/nb';
import { INITIAL_DRIVER_REGISTRY as reg, PLACEHOLDER_MAPPING, type RouteData } from '../src/types';

const ID = 'THIRD202612231200', HEAD = `NB号段\t${ID}\n线\t区\t号段\t单量\t已派司机\t邮编\n`;
/** 刚起的表：每段都是自己填的默认司机 */
const start = (k: number, total: number, counts: number[]): RouteData[] => buildFromTotals({ '33014': { total, k } }, '12/24/2026', {}, { [`33014-${k}`]: counts }).map(r => { const who = driverFields(PLACEHOLDER_MAPPING[r.driverId!] ?? '', reg); return { ...r, ...who, guess: who.driverId }; });
const read = (routes: RouteData[], who: string[]) => applyNbTable(routes, parseNbTable(HEAD + [[1, 116], [117, 233], [234, 349]].map(([a, b], i) => `33014\t33014-${i + 1}NB\t${a}-${b}\t${b - a + 1}\t${who[i]}\t`).join('\n'))!, reg, () => []);
const ids = (l: RouteData[]) => l.map(r => r.driverId), states = (l: RouteData[]) => l.map(r => assignState(r, reg));

describe('读单量时，NB 里已经派的司机一起过来', () => {
  const board = start(3, 349, [116, 117, 116]);
  it('默认司机只是起点：NB 里已经派了别人，就照 NB 的，不算派错', () => {
    expect(ids(board)).toEqual(['5528', '90004', '13952']); const { routes, results } = read(board, ['90011', '90004001', '90020']);
    expect(ids(routes)).toEqual(['2566', '90004001', '13952']); expect(states(routes)).toEqual(['ok', 'ok', 'ok']); expect(results[0].took).toBe(2);
  });
  it('人定过的不动，不一样就标派错', () => {
    const mine = board.map((r, i) => (i ? r : { ...r, ...driverFields('5267', reg) })), { routes } = read(mine, ['90011', '', '']); expect(ids(routes)[0]).toBe('5267'); expect(states(routes)[0]).toBe('wrong');
    const kept = board.map((r, i) => (i ? r : { ...r, guess: undefined })); expect(states(read(kept, ['90011', '', '']).routes)[0]).toBe('wrong'); // 在单子里又点了一次同一个人，也算定过
  });
  it('默认的只让一次：NB 说过还没派，后来派给别人就是派错', () => {
    const seen = read(board, ['', '', '']).routes; expect(states(seen)).toEqual(['none', 'none', 'none']); expect(ids(seen)).toEqual(['5528', '90004', '13952']);
    expect(states(read(seen, ['90011', '', '']).routes)).toEqual(['wrong', 'none', 'none']);
  });
  it('看不出是谁的不猜，下次看得出再照着填；HOLD 的不填', () => {
    const odd = read(board, ['?', '', '']).routes; expect(ids(odd)[0]).toBe('5528'); expect(ids(read(odd, ['90011', '', '']).routes)[0]).toBe('2566');
    const hold = board.map((r, i) => (i ? r : { ...r, isHold: true })); expect(ids(read(hold, ['90011', '', '']).routes)[0]).toBe('5528');
  });
  it('同一张又送来一次，认得出没变', () => { const once = read(board, ['90011', '', '']); expect(once.results[0].same).toBeUndefined(); expect(read(once.routes, ['90011', '', '']).results[0].same).toBe(true); });
  it('单量表后面跟着号段的，号段里的数不算单量', () => {
    const text = `NB单量\t${ID}\t书签 x\n33014\t349\n33018\t302\n${HEAD}33014\t33014-1NB\t1-116\t116\t90011\t\n33018\t33018-1NB\t1-143\t143\t90002\t`;
    expect(parseLineTotals(text)).toEqual({ '33014': 349, '33018': 302 }); expect(parseNbTable(text)!.lines.map(l => l.base)).toEqual(['33014', '33018']);
  });
});

describe('默认司机', () => {
  it('书签读的那一份和网站的一样。改了默认司机，把 src/data/defaults.json 换成 usualTable 算出来的', () => { expect(usual).toEqual(usualTable(reg)); });
  it('只有 NB 号、公司司机的短名和中介名', () => { expect(Object.keys(usual.who).every(id => /^\d{5}$/.test(id))).toBe(true); expect(usual.lines['33014-3']).toEqual(['90008', '90004', '90020']); });
  it('剪出去的不套默认司机', () => { expect([usualOf('33014-3-1'), usualOf('33014-3-1.1'), usualOf('33014-3-2')]).toEqual(['5528', '', '90004']); });
});

describe('NB 那边正在做什么', () => {
  it('只收认得的，别的都不要', () => {
    expect(readLive(undefined)).toBeNull(); expect(readLive('x')).toBeNull();
    expect(readLive({ no: '33014<b>', at: 5, busy: null, i: 'x', lines: { '33014': [1, 2, 3], '33018': [1, 2], x: [1, 2, 3], '33019': ['a', -1, 9] } })).toEqual({ no: '', at: '5', busy: '', i: 0, n: 0, lines: { '33014': [1, 2, 3], '33019': [0, 0, 9] } });
  });
  it('写成一句话', () => {
    const at = (o: object) => liveSay(readLive({ no: '', at: '', busy: '', i: 0, n: 0, lines: {}, ...o }));
    expect([liveSay(null), at({}), at({ no: '33014', at: 'zone' }), at({ no: '33014' }), at({ busy: '正在读 33014', i: 2, n: 17 })]).toEqual(['', '', '正在排 33014，这一步：圈区', '正在排 33014', '正在读 33014（2/17）']);
  });
});
