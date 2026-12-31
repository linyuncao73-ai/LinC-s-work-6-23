import { describe, expect, it } from 'vitest';
import { arrived, linkStep, readLive, readNow, sameBatch, seenAfter, type NbNow } from '../src/core/nbLink';
import { applyNbBoard, applyNbGiven, applyNbTable, asNbTable, assignList, assignState, boardDiffs, doneOnly, isNbGiven, parseNbBoard, parseNbTable, sayTable } from '../src/core/nbTable';
import { buildFromTotals, buildLines, driverFields, nbDriver, refreshTotals } from '../src/core/nb';
import { INITIAL_DRIVER_REGISTRY as reg, PLACEHOLDER_MAPPING, type BatchInfo, type RouteData } from '../src/types';

const day = '12/24/2026', ID = 'THIRD202612231200', info: BatchInfo = { date: day, batchId: ID, totalVolume: 0 };
const start = (totals: Record<string, { total: number; k: number }>, exact: Record<string, number[]> = {}): RouteData[] =>
  buildFromTotals(totals, day, {}, exact).map(r => ({ ...r, ...driverFields(PLACEHOLDER_MAPPING[r.driverId!] ?? '', reg) }));
const build = (base: string, counts: number[]) => start({ [base]: { total: counts.reduce((a, b) => a + b, 0), k: counts.length } }, { [`${base}-${counts.length}`]: counts });
const read = (routes: RouteData[], rows: string) => applyNbTable(routes, parseNbTable(`NB号段\t${ID}\n线\t区\t号段\t单量\t已派司机\t邮编\n${rows}`)!, reg, build).routes;
const totals = (o: Record<string, number>, id = ID) => `NB单量\t${id}\t书签 x\n${Object.entries(o).map(([b, n]) => `${b}\t${n}`).join('\n')}\n合计\t${Object.values(o).reduce((a, b) => a + b, 0)}`;
const now = (o: Record<string, number>, id = ID): NbNow => readNow(id, totals(o, id))!;
const T14 = '33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t', T25 = '33025\t33025-1NB\t1-121\t121\t\t';

describe('NB 现在是什么样', () => {
  it('批次、哪天上班、每条线几单', () => {
    expect(readNow(ID, totals({ '33014': 349, '33018': 302 }))).toEqual({ batchId: ID, date: day, totals: { '33014': 349, '33018': 302 } });
    // 没见过的线照样分得开，合计、别的字都不算
    expect(readNow(ID, `${totals({ '33014': 349, '33099': 7 })}\n33018\t抱歉`)!.totals).toEqual({ '33014': 349, '33099': 7 });
    expect(readNow(ID, '')).toEqual({ batchId: ID, date: day, totals: {} });
    expect(readNow('', totals({ '33014': 349 }))).toBeNull();
  });
  it('是不是同一批', () => {
    const n = now({ '33014': 349 });
    expect(sameBatch(info, n)).toBe(true);
    expect(sameBatch({ ...info, batchId: '' }, n)).toBe(true); // 没写批次号，看日期
    expect(sameBatch({ ...info, batchId: 'YOWSBT20261223003' }, n)).toBe(true); // 大批次里渥太华那一份
    expect(sameBatch({ ...info, date: '12/26/2026', day }, n)).toBe(true); // 顺延过的
    expect(sameBatch({ ...info, batchId: 'SECOND202612231200' }, n)).toBe(false); // 同一天的另一个大批次
    expect(sameBatch({ ...info, batchId: 'THIRD202612221200' }, n)).toBe(false);
  });
});

describe('连上以后该做什么', () => {
  const board = start({ '33014': { total: 349, k: 3 }, '33025': { total: 121, k: 1 } }), n = { '33014': 349, '33025': 121 };
  it('没有表、或者还是昨天的：该排的那一批自己起表，别的批次要人点', () => {
    expect(linkStep(now(n), [], info, day, null)).toEqual({ go: 'start' });
    expect(linkStep(now(n), board, { ...info, batchId: 'THIRD202612221200', date: '12/23/2026' }, day, null)).toEqual({ go: 'start' });
    expect(linkStep(now(n), [], info, '12/25/2026', null)).toEqual({ go: 'ask' });
    // 这一批起过表了，又被人换回去的，不抢着换
    expect(linkStep(now(n), [], info, day, seenAfter(now(n), null))).toEqual({ go: 'ask' });
  });
  it('NB 还没报出单量：什么都不做', () => {
    expect(linkStep(null, [], info, day, null)).toEqual({ go: 'none' });
    expect(linkStep(readNow(ID, ''), board, info, day, null)).toEqual({ go: 'none' });
  });
  it('正在用的表和 NB 不是一批：不动', () => {
    expect(linkStep(now(n, 'THIRD202612221200'), board, info, day, null)).toEqual({ go: 'apart' });
  });
  it('单量变了：没读过号段的直接换；读过号段、剪过单的要人点', () => {
    const seen = seenAfter(now(n), null);
    expect(linkStep(now(n), board, info, day, seen)).toEqual({ go: 'same', lines: [], risky: [] });
    expect(linkStep(now({ ...n, '33014': 352, '33018': 302 }), board, info, day, seen)).toEqual({ go: 'same', lines: ['33014', '33018'], risky: [] });
    const done = read(board, T14);
    expect(linkStep(now({ '33014': 352, '33025': 130 }), done, info, day, seen)).toEqual({ go: 'same', lines: ['33025'], risky: ['33014'] });
    const cut = board.flatMap(r => (r.routeNum === '33025-1-1' ? [{ ...r, orderVolume: 100 }, { ...r, id: 'x', routeNum: '33025-1-1.1', orderVolume: 21 }] : [r]));
    expect(linkStep(now({ ...n, '33025': 125 }), cut, info, day, seen)).toMatchObject({ go: 'same', lines: [] });
  });
  it('第一次对：读过号段的线，少掉的飞单不当成单量变了', () => {
    const done = read(board, T14.replace('234-349\t116', '234-348\t115'));
    expect(linkStep(now(n), done, info, day, null)).toEqual({ go: 'same', lines: [], risky: [] });
  });
  it('等人点的那几条不记，下次还问；说了先不换就不再问', () => {
    const more = now({ ...n, '33014': 352 }), seen = seenAfter(more, seenAfter(now(n), null), ['33014']);
    expect(seen).toEqual({ batch: ID, totals: { '33014': 349, '33025': 121 } });
    expect(seenAfter(more, seen).totals['33014']).toBe(352);
    expect(linkStep(more, read(board, T14), info, day, seenAfter(more, seen))).toEqual({ go: 'same', lines: [], risky: [] });
    expect(seenAfter(now(n, 'THIRD202612241200'), seen)).toEqual({ batch: 'THIRD202612241200', totals: n }); // 换批次重记
  });
  it('只换变了的线，别的线一行不动', () => {
    const up = refreshTotals(board, start({ '33014': { total: 352, k: 3 } }));
    expect(up.changed).toEqual(['33014']);
    expect(up.routes.filter(r => r.routeNum.startsWith('33025'))).toEqual(board.filter(r => r.routeNum.startsWith('33025')));
    expect(buildLines(up.routes)[0].total).toBe(352);
  });
});

describe('自己送来的表', () => {
  const board = read(start({ '33014': { total: 349, k: 3 }, '33025': { total: 121, k: 1 } }), T14).map(r => (r.routeNum === '33025-1-1' ? { ...r, ...driverFields('13952', reg) } : r));
  it('派好的几段记到号段一样的那几行', () => {
    const text = `NB已派\t${ID}\t书签 x\n33014\t1-116\t90008\n33014\t117-233\t?\n33014\t200-349\t90020`; expect(isNbGiven(text)).toBe(true);
    const { routes, miss } = applyNbGiven(board, text);
    expect(routes.map(r => [r.routeNum, r.nbAssigned])).toEqual([['33014-3-1', '90008'], ['33014-3-2', '?'], ['33014-3-3', ''], ['33025-1-1', undefined]]);
    expect(miss).toEqual(['33014 200-349']);
    expect(applyNbGiven(routes, text).routes[0]).toBe(routes[0]); // 没变的行还是原来那行
  });
  it('派单表：连着的时候只送读到过号段的线', () => {
    expect(assignList(board, reg, new Set(), ID).text).toMatch(/33025\t1-121/);
    const text = assignList(board, reg, new Set(), ID, true).text; expect(text).toMatch(/33014\t1-116/); expect(text).not.toMatch(/33025/);
    expect(assignList(read(board, T25), reg, new Set(), ID, true).text).toMatch(/33025\t1-121/);
  });
  it('派单结果：没派完的线留着网站的，派完的照 NB 换', () => {
    const p = parseNbBoard(`NB派线\t${ID}\t书签 x\n33014\t=\t349\n33014\t1-116\t116\t90008\tBen\n33025\t=\t121\tfull\n33025\t1-121\t121\t90020\tHamal`)!, { table, kept } = doneOnly(p, board);
    expect(kept).toEqual([{ base: '33014', n: 233 }]); expect(table.lines.map(l => l.base)).toEqual(['33025']);
    const out = applyNbBoard(board, table, reg, day).routes;
    expect(out.filter(r => r.routeNum.startsWith('33014'))).toEqual(board.filter(r => r.routeNum.startsWith('33014')));
    expect(out.find(r => r.routeNum.startsWith('33025'))).toMatchObject({ driverName: 'Hamal', nbAssigned: '90020' });
    expect(doneOnly(p, []).kept).toEqual([]); // 网站上没有的线照收
    // 只剩几单飞单没派：算派完了
    const some = parseNbBoard(`NB派线\t${ID}\t书签 x\n33025\t=\t121\n33025\t1-118\t118\t90020\tHamal`)!; expect(doneOnly(some, board).kept).toEqual([]);
  });
  describe('派单结果里的人和表上不一样：列出来让人看，不自己换', () => {
    const put = (list: RouteData[], who: Record<string, string>) => list.map(r => (who[r.routeNum] !== undefined ? { ...r, ...driverFields(who[r.routeNum], reg) } : r));
    const mine = put(board, { '33014-3-1': '3261', '33014-3-2': '90004', '33014-3-3': '13952' }), [sam, , hamal] = mine.map(r => r.driverId!), id = (who: string) => nbDriver(who, '', reg).id;
    const nb = (rows: string, base = '33014', total = 349) => parseNbBoard(`NB派线\t${ID}\t书签 x\n${base}\t=\t${total}\tfull\n${rows.split('|').map(x => { const [range, who, name = ''] = x.split(' '), [a, b] = range.split('-').map(Number); return `${base}\t${range}\t${b - a + 1}\t${who}\t${name}`; }).join('\n')}`)!;
    const diffs = (list: RouteData[], t: ReturnType<typeof nb>) => boardDiffs(list, t, reg).map(d => d.text);
    it('一样的、挂大号的、照中介补上的、看不出是谁的，都不算', () => {
      for (const mid of ['90004', '90004001', '?']) expect(diffs(mine, nb(`1-116 ${id(sam)}|117-233 ${mid}|234-349 ${id(hamal)}`)), mid).toEqual([]);
      expect(diffs(put(mine, { '33014-3-1': '', '33014-3-2': '', '33014-3-3': '' }), nb(`1-349 90011`))).toEqual([]); // 表上一个人都没定
      expect(diffs(mine, nb('1-121 90011', '33099', 121))).toEqual([]); // 表上没有的线
    });
    it('号段核对过：按号比，重新圈过的也看得出来', () => {
      expect(diffs(mine, nb(`1-116 ${id(sam)}|117-233 90002003 Danny|234-349 90011`))).toEqual([expect.stringMatching(/^33014 的 117-233 表上是 .+，NB 里是 90002003 Danny$/), expect.stringMatching(/^33014 的 234-349 表上是 Hamal，NB 里是 90011 Chong$/)]);
      expect(diffs(mine, nb(`1-130 ${id(sam)}|131-233 90004|234-349 ${id(hamal)}`))).toEqual([expect.stringMatching(/^33014 的 117-130 表上是 .+，NB 里是 90026 Sam$/)]);
      const hold = mine.map(r => (r.routeNum === '33014-3-3' ? { ...r, isHold: true } : r)); expect(diffs(hold, nb(`1-116 ${id(sam)}|117-233 90004|234-349 ${id(hamal)}`))).toEqual(['33014 的 234-349 表上是 HOLD，NB 里是 90020 Hamal']);
      // 交界的单送掉了，说不准是谁的：照表上核对过的切，不当成派错
      const edge = parseNbBoard(`NB派线\t${ID}\t书签 x\n33014\t=\t349\tfull\n33014\t1-118\t118\t${id(sam)}\t\t2\n33014\t119-233\t115\t90004\t\n33014\t234-349\t116\t${id(hamal)}\t`)!; expect(diffs(mine, edge)).toEqual([]);
    });
    it('号段还是估的：按次序比；段数不一样就整条列出来', () => {
      const est = put(start({ '33014': { total: 349, k: 3 } }), { '33014-3-1': '3261', '33014-3-2': '90004', '33014-3-3': '13952' });
      expect(diffs(est, nb(`1-120 ${id(sam)}|121-230 90004002|231-349 ${id(hamal)}`))).toEqual([]);
      expect(diffs(est, nb(`1-120 ${id(sam)}|121-230 90004002|231-349 90011`))).toEqual(['33014 的 231-349 表上是 Hamal，NB 里是 90011 Chong']);
      expect(diffs(est, nb(`1-200 ${id(sam)}|201-349 ${id(hamal)}`))).toEqual([expect.stringMatching(/^33014 表上是 Sam、.+、Hamal，NB 里是 90026 Sam、90020 Hamal$/)]);
      const two = put(est, { '33014-3-2': '3261' }); expect(diffs(two, nb(`1-230 ${id(sam)}|231-349 ${id(hamal)}`))).toEqual([]); // 一个人连着跑两段，NB 里是一段
    });
    it('先不改：号段照 NB，人留着表上的，只有派错的那段标出来', () => {
      const table = nb(`1-116 ${id(sam)}|117-233 90004|234-349 90011`), keep = (list: RouteData[]) => applyNbTable(list, asNbTable(table, list), reg, () => []).routes.filter(r => r.routeNum.startsWith('33014'));
      for (const list of [mine, put(start({ '33014': { total: 349, k: 3 } }), { '33014-3-1': '3261', '33014-3-2': '90004', '33014-3-3': '13952' })]) {
        const out = keep(list); expect(out.map(r => [r.driverId, r.nbRange])).toEqual([['3261', '1-116'], ['90004', '117-233'], ['13952', '234-349']]); expect(out.map(r => assignState(r, reg))).toEqual(['ok', 'parked', 'wrong']);
        expect(diffs(out, table)).toHaveLength(1); // 标过以后再看，还是那一处
      }
      // NB 里重新圈过：核对过的切点留着，跨了两个人的那段看得出来
      expect(applyNbTable(mine, asNbTable(nb(`1-130 ${id(sam)}|131-233 90004|234-349 ${id(hamal)}`), mine), reg, () => []).routes.slice(0, 3).map(r => [r.nbRange, assignState(r, reg)])).toEqual([['1-116', 'ok'], ['117-233', 'wrong'], ['234-349', 'ok']]);
    });
  });
  it('一条一条送来的结果并在一起说', () => {
    const one = applyNbTable(board, parseNbTable(`NB号段\t${ID}\n${T14}`)!, reg, build), two = applyNbTable(one.routes, parseNbTable(`NB号段\t${ID}\n${T25}`)!, reg, build), here = { batchId: ID, date: day };
    const a = sayTable(one.results, here, () => true); expect(a.all.map(r => r.base)).toEqual(['33014']);
    expect(sayTable([...a.all, ...two.results], here, () => true).good).toBe(2);
  });
});

it('哪样到了、哪样没到：NB 里排好了、这里没有号段的才算缺；没排的不算', () => {
  const rows = buildFromTotals({ '33014': { total: 349, k: 3 }, '33018': { total: 302, k: 2 }, '33019': { total: 173, k: 2 } }, '12/24/2026');
  const put = rows.map(r => (r.routeNum.startsWith('33014') ? { ...r, nbRange: '1-116' } : r)), live = readLive({ lines: { '33014': [0, 349, 349], '33018': [143, 159, 302], '33019': [0, 3, 173] } });
  expect(arrived(put, live)).toMatchObject({ lines: 3, ranged: 1, todo: 1, miss: ['33018'], given: 0, rows: 7, orders: 824 });
  expect(arrived(put, null)).toMatchObject({ miss: [], todo: 2 }); // 书签太旧，不知道 NB 排到哪：不乱说缺
});
