import { describe, expect, it } from 'vitest';
import raw from '../helper/core.js?raw';
import { INITIAL_DRIVER_REGISTRY as reg } from '../src/types';
import { applyNbBoard, assignState, parseNbBoard } from '../src/core/nbTable';
import { applyNbRanges, buildLines, isConfirmed, segments, zonesOf } from '../src/core/nb';
import { groupMessages } from '../src/core/message';
import { BOOKMARK_VERSION, otherBookmark } from '../src/bookmarklet';

const C = new Function(`${raw}; return NBCore`)();
const plan = (no: string, from: number, to: number) => ({ planName: 'RP', customerOrders: Array.from({ length: to - from + 1 }, (_, i) => ({ routeNumber: no, deliveryOrderSortNo: String(to - i) })) });
const who = (driverNum: string, name: string, ...p: ReturnType<typeof plan>[]) => ({ driverNum, name, driverRoutePlans: p });
// 2026-12-25 NB 真实的号段
const nb = [
  who('90020', 'H', plan('33014', 117, 237)), who('90026', 'S', plan('33014', 1, 116)),
  who('90004', 'A', plan('33017', 1, 85), plan('33029', 1, 115), plan('33029', 116, 260)), who('90009', 'N', plan('33017', 86, 155)),
  who('90001', 'K', plan('33022', 1, 82), plan('33022', 83, 160)), who('90007', 'L', plan('33030', 1, 77)),
  who('90005', 'Test Person', plan('33017', 1, 5), plan('33022', 1, 6), plan('33029', 1, 14), plan('33030', 1, 4)),
  who('20061', 'X', plan('55001', 1, 9)),
];
const totals = [{ no: '33014', total: 237 }, { no: '33017', total: 160 }, { no: '33022', total: 166 }, { no: '33029', total: 274 }, { no: '33030', total: 81 }];
const text = () => C.boardText('THIRD202612241200', C.boardOf(nb), totals, BOOKMARK_VERSION) as string;
const load = () => applyNbBoard([], parseNbBoard(text())!, reg, '12/25/2026');

describe('书签：读派单结果', () => {
  it('整段号接起来，撞号的是飞单；同一个人的两个规划号分开', () => {
    const b = C.boardOf(nb), of = (no: string) => b.find((l: any) => l.no === no);
    expect(b.map((l: any) => l.no)).toEqual(['33014', '33017', '33022', '33029', '33030']);
    expect(of('33014').rows.map((r: any) => [r.id, r.from, r.to])).toEqual([['90026', 1, 116], ['90020', 117, 237]]);
    expect(of('33022').rows.map((r: any) => [r.from, r.to])).toEqual([[1, 82], [83, 160]]);
    expect(of('33017').extra.map((r: any) => [r.id, r.from, r.to])).toEqual([['90005', 1, 5]]);
  });
  it('中间有一段没派，空着写出来，后面那段不会当成飞单', () => {
    const [l] = C.boardOf([who('90007', 'L', plan('33020', 1, 70)), who('90008', 'B', plan('33020', 150, 200))]);
    expect(l.rows.map((r: any) => [r.id, r.from, r.to])).toEqual([['90007', 1, 70], ['', 71, 149], ['90008', 150, 200]]); expect(l.extra).toEqual([]);
  });
  it('每个人的号都从 1 起，就不硬接', () => {
    const [l] = C.boardOf([who('90007', 'L', plan('33020', 1, 70)), who('90008', 'B', plan('33020', 1, 79))]);
    expect(l.loose).toBe(true);
    const out = applyNbBoard([], parseNbBoard(C.boardText('', [l], [{ no: '33020', total: 149 }], 'x'))!, reg, '12/25/2026');
    expect(out.loose).toEqual(['33020']); expect(isConfirmed(buildLines(out.routes)[0])).toBe(false);
  });
  it('转单前找规划号：人、线、号段都要正好对上，合在一起派的不算', () => {
    expect(C.planOf(nb, '90001', '33022', 83, 160).customerOrders).toHaveLength(78);
    expect([C.planOf(nb, '90001', '33022', 1, 160), C.planOf(nb, '90001', '33022', 83, 159), C.planOf(nb, '90002', '33022', 83, 160), C.planOf(nb, '90007', '33030', 1, 35)]).toEqual([null, null, null, null]);
  });
  it('转几单：号段怎么写都认，写错了不认', () => {
    for (const x of ['30-50', ' 30 – 50 ', '30到50', '３０－５０', '30~50', '30 to 50', '#30-#50']) expect(C.parseSpan(x), x).toEqual([30, 50]);
    expect(C.parseSpan('7')).toEqual([7, 7]); for (const x of ['', '50-30', '0-5', 'abc', '30-', '30-50-60', '3.5']) expect(C.parseSpan(x), x).toBeNull();
  });
  it('转几单：落在一个规划号里才算，跨了规划号、几条线都有的都列出来', () => {
    const at = (...ps: any[]) => [{ driverNum: 90005, name: 'T', driverRoutePlans: ps.map((p, i) => ({ ...p, planName: `RP${i}` })) }];
    const one = C.spanOf(at(plan('33017', 1, 116)), '90005', 30, 50); expect(one.hits).toHaveLength(1); expect(one.hits[0].want).toHaveLength(21); expect(one.hits[0].all).toHaveLength(116); expect(one.hits[0].plan).toBe('RP0');
    expect(C.spanOf(at(plan('33017', 117, 233)), '90005', 30, 50)).toMatchObject({ hits: [], parts: [{ no: '33017', lo: 117, hi: 233 }] }); expect(C.spanOf(at(plan('33017', 1, 116)), '90003', 30, 50).parts).toEqual([]);
    expect(C.spanOf(at(plan('33017', 1, 40), plan('33017', 41, 80)), '90005', 30, 50).hits.map((h: any) => h.want.length)).toEqual([11, 10]);
    expect(C.spanOf(at(plan('33017', 1, 80), plan('33014', 1, 80)), '90005', 30, 50).hits.map((h: any) => h.no)).toEqual(['33017', '33014']);
    expect(C.runs([40, 31, 32, 33])).toEqual(['31-33', '40']);
  });
  it('司机开始送了：整条派完的线，中间空的是送掉的，接回去；没派完的线照旧空着', () => {
    const split = (no: string, ...r: [number, number][]) => ({ planName: 'RP', customerOrders: r.flatMap(([a, b]) => plan(no, a, b).customerOrders) });
    // 2026-12-27 真 NB：33017 的 86-155 有 10 单送掉了
    const live = [who('90004', 'A', plan('33017', 1, 85)), who('90009', 'N', split('33017', [88, 89], [94, 111], [116, 155])), who('90005', 'T', split('33017', [1, 2], [4, 5]))];
    const [l] = C.boardOf(live, new Map([['33017', 160]]));
    expect(l.rows.map((r: any) => [r.id, r.from, r.to, r.n])).toEqual([['90004', 1, 87, 87], ['90009', 88, 155, 68]]); expect(l.gone).toBe(10); expect(l.extra.map((r: any) => [r.from, r.to, r.n])).toEqual([[1, 5, 4]]);
    expect(C.boardOf(live)[0].rows).toHaveLength(7);
    // 整段送完的人不在面板里：写 ?，网站留着原来的人，不算没派
    const [m] = C.boardOf([who('90007', 'L', plan('33020', 1, 70)), who('90009', 'B', plan('33020', 150, 200))], new Map([['33020', 203]])); expect(m.rows[1]).toMatchObject({ id: '?', from: 71, to: 149 });
    const before = applyNbBoard([], parseNbBoard(C.boardText('', C.boardOf([who('90007', 'L', plan('33020', 1, 70)), who('90008', 'B', plan('33020', 71, 149)), who('90009', 'B', plan('33020', 150, 200))]), [{ no: '33020', total: 200 }], 'x'))!, reg, '12/25/2026').routes;
    const out = applyNbBoard(before, parseNbBoard(C.boardText('', [m], [{ no: '33020', total: 203, full: true }], 'x'))!, reg, '12/25/2026');
    expect(out.routes.map(r => r.driverId)).toEqual(before.map(r => r.driverId)); expect(assignState(out.routes[1], reg)).toBe('unsure'); expect([out.left, out.sent]).toEqual([[], [{ base: '33020', n: 3 }]]);
  });
  it('记下的切点和真派的交叉了，说明重排过，不能再用', () => {
    const rows = [{ id: '90026', from: 1, to: 116 }, { id: '90010', from: 117, to: 237 }];
    expect([C.cutsClash([[1, 113], [114, 237]], rows), C.cutsClash([[1, 116], [117, 237]], rows), C.cutsClash([[1, 60], [61, 116], [117, 237]], rows), C.cutsClash([[1, 237]], rows)]).toEqual([true, false, false, false]);
  });
  it('号读不出来的不当真', () => expect(C.boardOf([{ driverNum: '90007', name: 'L', driverRoutePlans: [{ customerOrders: [{ routeNumber: '33020' }] }] }])[0].loose).toBe(true));
});

describe('网站：照 NB 填', () => {
  it('人、单数、号段都是 NB 的，加起来是 NB 的总数', () => {
    const { routes, left, loose } = load(), lines = buildLines(routes);
    expect([left, loose]).toEqual([[], []]);
    expect(lines.map(l => l.total)).toEqual([237, 160, 166, 274, 81]);
    expect(lines.every(isConfirmed)).toBe(true);
    expect(segments(lines[1]).map(s => [s.zone, s.driverId, s.start, s.end])).toEqual([['33017-1NB', '90004', 1, 85], ['33017-2NB', '12572', 86, 155]]);
    expect(new Set(routes.map(r => r.id)).size).toBe(routes.length);
  });
  it('飞单单独一行，不占号段，不进群消息，自己加的人也算个人司机', () => {
    const { routes } = load(), x = routes.find(r => r.routeNum === '33017-2-0')!;
    expect(x).toMatchObject({ orderVolume: 5, driverId: '90005', driverName: 'Test Person', driverGroup: 'Company', routeLocation: '飞单' });
    const l = buildLines(routes)[1]; expect(l.rows[2]).toMatchObject({ start: 1, end: 5 }); expect(zonesOf(l)).toHaveLength(2);
    expect(groupMessages(routes, reg, { date: '12/26/2026', batchId: '' }).map(m => m.text).join()).not.toContain('90005');
    expect(applyNbRanges(l, '1-80, 81-155')).toMatchObject({ total: 160 });
  });
  it('大号上的算等转单；网站填过他家报的司机，再贴一次还在，换成别家就照 NB', () => {
    const { routes } = load(), row = routes.find(r => r.routeNum === '33022-2-1')!; expect(assignState(row, reg)).toBe('parked');
    const put = (id: string, group: string) => applyNbBoard(routes.map(r => (r.id === row.id ? { ...r, driverId: id, driverName: 'x', driver: 'x', driverGroup: group } : r)), parseNbBoard(text())!, reg, '12/25/2026').routes.find(r => r.id === row.id)!.driverId;
    expect(put('90001004', 'Kaneza')).toBe('90001004'); expect(put('90002001', 'Alawi')).toBe('90001');
  });
  it('没派完的说出来，表里没有的线不动', () => {
    const base = load().routes, only = C.boardText('', C.boardOf([who('90007', 'L', plan('33030', 1, 70))]), [{ no: '33030', total: 81 }], 'x');
    const out = applyNbBoard(base, parseNbBoard(only)!, reg, '12/25/2026');
    expect(out.left).toEqual([{ base: '33030', n: 11 }]); expect(buildLines(out.routes)[0].total).toBe(237);
  });
  it('认得版本', () => { expect(otherBookmark(text())).toBe(false); expect(otherBookmark(text().replace(BOOKMARK_VERSION, '12-24b'))).toBe(true); });
});
