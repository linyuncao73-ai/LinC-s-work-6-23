import { describe, expect, it } from 'vitest';
import { asCorrection, groupMessages } from '../src/core/message';
import { applyNbTable, assignedIn, assignList, assignState, isNbTable, parseNbTable } from '../src/core/nbTable';
import { buildFromTotals, buildLines, isChecked, driverFields } from '../src/core/nb';
import { INITIAL_DRIVER_REGISTRY as reg, PLACEHOLDER_MAPPING, type RouteData } from '../src/types';

const day = '12/24/2026', info = { date: day, batchId: 'THIRD202612231200' };
/** 起一份表并派好默认司机，和页面上「生成排线」一样 */
const start = (totals: Record<string, { total: number; k: number }>, exact: Record<string, number[]> = {}): RouteData[] =>
  buildFromTotals(totals, day, {}, exact).map(r => ({ ...r, ...driverFields(PLACEHOLDER_MAPPING[r.driverId!] ?? '', reg) }));
const build = (base: string, counts: number[]) => start({ [base]: { total: counts.reduce((a, b) => a + b, 0), k: counts.length } }, { [`${base}-${counts.length}`]: counts });
const table = (rows: string) => `NB号段\tTHIRD202612231200\n线\t区\t号段\t单量\t已派司机\t邮编\n${rows}`;
const apply = (routes: RouteData[], rows: string) => applyNbTable(routes, parseNbTable(table(rows))!, reg, build);

const T18 = '33018\t33018-1NB\t1-143\t143\t\tK4A\n33018\t33018-2NB\t144-302\t159\t\tK1C';

describe('群消息', () => {
  it('中介：和现在手写的格式一字不差', () => {
    const { routes } = apply(start({ '33018': { total: 302, k: 2 } }), T18);
    expect(groupMessages(routes, reg, info).map(m => m.team)).toEqual(['Alawi', 'Parfait']);
    expect(groupMessages(routes, reg, info)[0]).toEqual({ team: 'Alawi', segments: 1, orders: 143, tbd: 1, text: `*ALAWI* | 12/24/2026 | THIRD202612231200

📍 *8218*
• TBD @ 06:00 AM (#33018-1NB) [Orleans E] [1-143] [143]

*Sum:* 1 Route / 143 items

Tomorrow's NB routes. Please send me the driver name and NB driver ID for each route, thanks` });
  });
  it('个人司机合成一条，写 NB 号和名字，只写号段', () => {
    const { routes } = apply(start({ '33019': { total: 173, k: 2 }, '33014': { total: 349, k: 3 } }), '33019\t33019-1NB\t1-86\t86\t\t\n33019\t33019-2NB\t87-173\t87\t\t\n33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t');
    // 14-2 平时给 Alain；这里换成没有 NB 号的个人司机，看是不是写 TBD
    const [m] = groupMessages(routes.map(r => (r.routeNum === '33014-3-2' ? { ...r, ...driverFields('6725', reg) } : r)), reg, info);
    expect(m.text).toBe(`*DISPATCH* | 12/24/2026

📍 *8259*
• 90008 - Ben @ 06:00 AM (#33014-1NB) [Barrhaven E] [1-116]
• TBD - Nabil @ 06:00 AM (#33014-2NB) [Barrhaven M] [117-233]
• 90020 - Hamal @ 06:00 AM (#33014-3NB) [Barrhaven W] [234-349]

📍 *8219*
• 90019 - Julio @ 06:00 AM (#33019-1NB) [Hull] [1-86]
• 90023 - Ismail @ 06:00 AM (#33019-2NB) [Plateau] [87-173]

*Sum:* 5 Routes

Tomorrow's NB routes, thanks`);
    expect(m.text).not.toMatch(/5528|6725|13952/); // UniUni 号不能漏进来
  });
  it('号段没核对过：不写号段，单数带 ≈', () => {
    const m = groupMessages(start({ '33018': { total: 302, k: 2 } }), reg, info)[0].text;
    expect(m).toMatch(/\[Orleans E\] \[≈\d+\]$/m); expect(m).not.toMatch(/\[1-/);
  });
  it('报了司机就写号和真名，结尾不再催；HOLD 单列', () => {
    const { routes } = apply(start({ '33018': { total: 302, k: 2 } }), T18);
    const known = routes.map(r => (r.driverGroup === 'Alawi' ? { ...r, driverId: '90002007', driverName: 'Bilal' } : { ...r, isHold: true }));
    const [a, p] = groupMessages(known, reg, info);
    expect(a.text).toMatch(/• 90002007 - Bilal @/); expect(a.text).toMatch(/Tomorrow's NB routes, thanks$/); expect(a.tbd).toBe(0);
    expect(p.text).toMatch(/We are holding 33018-2NB/); expect(p.segments).toBe(0);
  });
  it('没有真批次号就不写；重发的写明换掉旧的', () => {
    const [m] = groupMessages(start({ '33018': { total: 302, k: 2 } }), reg, { date: day, batchId: 'NB-12242026' });
    expect(m.text.split('\n')[0]).toBe('*ALAWI* | 12/24/2026');
    expect(asCorrection(m.text).split('\n').slice(0, 3)).toEqual(['*ALAWI* | 12/24/2026', 'Please use this version, it replaces the earlier one', '']);
  });
});

describe('书签的号段表', () => {
  it('认得出，读得全', () => {
    expect(isNbTable('33014 349')).toBe(false);
    const x = parseNbTable(table(`${T18}\n33019\t!\t号码不连续，缺 5`))!;
    expect(x).toMatchObject({ batchId: 'THIRD202612231200', date: day });
    expect(x.lines.map(l => [l.base, l.zones, l.note])).toEqual([['33018', [{ from: 1, to: 143 }, { from: 144, to: 302 }], ''], ['33019', [], '号码不连续，缺 5']]);
  });
  it('一次核对好所有线；读不出的线说明原因，别的不受影响', () => {
    const { routes, results } = apply(start({ '33018': { total: 300, k: 2 }, '33019': { total: 100, k: 2 } }), `${T18}\n33019\t!\t号码不连续，缺 5`);
    expect(results).toEqual([{ base: '33018', kind: 'ranges', note: '' }, { base: '33019', kind: 'bad', note: '号码不连续，缺 5' }]);
    const [l18, l19] = buildLines(routes);
    expect([l18.total, isChecked(l18)]).toEqual([302, true]); expect([l19.total, isChecked(l19)]).toEqual([100, false]);
  });
  it('网站上没有这条线，或段数不一样，照 NB 起一份并派默认司机', () => {
    const { routes, results } = apply(start({ '33018': { total: 302, k: 3 } }), `${T18}\n33025\t33025-1NB\t1-80\t80\t\t\n33025\t33025-2NB\t81-120\t40\t\t`);
    expect(results.map(r => r.kind)).toEqual(['rebuilt', 'new']); expect(results[0].note).toMatch(/原来是 3 段，NB 里是 2 段/);
    expect(routes.map(r => [r.routeNum, r.orderVolume, r.driverName])).toEqual([['33018-2-1', 143, 'Alawi'], ['33018-2-2', 159, 'Parfait'], ['33025-2-1', 80, 'Chong'], ['33025-2-2', 40, 'Parfait']]);
    expect(buildLines(routes).every(isChecked)).toBe(true);
  });
  it('一个区中途换司机，区还是一个', () => {
    const x = parseNbTable(table('33018\t33018-1NB\t1-80\t80\t90002001\t\n33018\t33018-1NB\t81-143\t63\t90002002\t\n33018\t33018-2NB\t144-302\t159\t\t'))!;
    expect(x.lines[0].zones).toEqual([{ from: 1, to: 143 }, { from: 144, to: 302 }]);
  });
  it('再贴一次不会把定好的司机冲掉', () => {
    const first = apply(start({ '33018': { total: 302, k: 2 } }), T18).routes.map(r => (r.routeNum === '33018-2-1' ? { ...r, driverId: '90002001', driverName: 'Adam' } : r));
    expect(apply(first, T18).routes.find(r => r.routeNum === '33018-2-1')).toMatchObject({ driverId: '90002001', driverName: 'Adam' });
  });
});

describe('派完核对', () => {
  it('一段号码派给了谁', () => {
    const parts = [{ from: 1, to: 80, driver: '90008' }, { from: 81, to: 143, driver: '' }];
    expect(assignedIn(1, 80, parts)).toBe('90008'); expect(assignedIn(81, 143, parts)).toBe(''); expect(assignedIn(1, 143, parts)).toBe('?90008+未派');
  });
  it('对的打勾，派错、漏派、HOLD 却派了的都指出来', () => {
    const rows = '33014\t33014-1NB\t1-116\t116\t90008\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t90021\t';
    const { routes } = apply(start({ '33014': { total: 349, k: 3 } }), rows);
    expect(routes.map(r => assignState(r, reg))).toEqual(['ok', 'none', 'wrong']);
    expect(assignState({ ...routes[0], isHold: true }, reg)).toBe('extra');
    expect(start({ '33014': { total: 349, k: 3 } }).map(r => assignState(r, reg))).toEqual(['unknown', 'unknown', 'unknown']);
  });
  it('网站还是 TBD，NB 已经派了同一家的人，就照 NB 补上；派了别家的不补，标错', () => {
    const { routes } = apply(start({ '33018': { total: 302, k: 2 } }), '33018\t33018-1NB\t1-143\t143\t90002001\t\n33018\t33018-2NB\t144-302\t159\t90002001\t');
    expect(routes.map(r => [r.driverId, assignState(r, reg)])).toEqual([['90002001', 'ok'], ['90017', 'wrong']]);
  });
  it('派完又换人，自动变回没派对', () => {
    const { routes } = apply(start({ '33014': { total: 349, k: 3 } }), '33014\t33014-1NB\t1-116\t116\t90008\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t90020\t');
    expect(assignState(routes[2], reg)).toBe('ok');
    expect(assignState({ ...routes[2], ...driverFields('90021', reg) }, reg)).toBe('wrong');
  });
});

describe('给书签的派单表', () => {
  it('只放能派的：号段核对过、有具体司机、没休息、NB 里还没派', () => {
    const rows = '33014\t33014-1NB\t1-116\t116\t90008\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t';
    let { routes } = apply(start({ '33014': { total: 349, k: 3 }, '33018': { total: 302, k: 2 }, '33019': { total: 90, k: 2 }, '33030': { total: 150, k: 3 } }), `${rows}\n${T18}\n33030\t33030-1NB\t1-50\t50\t\t\n33030\t33030-2NB\t51-100\t50\t\t\n33030\t33030-3NB\t101-150\t50\t\t`);
    routes = routes.map(r => (r.routeNum === '33018-2-1' ? { ...r, ...driverFields('90002001', reg) } : r.routeNum === '33030-3-2' ? { ...r, isHold: true } : r));
    const list = assignList(routes, { ...reg, '6752': { ...reg['6752'], nbName: 'Test Full Name' } }, new Set(['2218']), info.batchId);
    // 14-1 派过了，14-2 没有 NB 号，18-2 中介没报人，19 号段没核对，30-2 是 HOLD，30-3 休息；没名字的留空，有全名的用全名
    expect(list).toEqual({ count: 3, text: 'NB派单\tTHIRD202612231200\n33014\t234-349\t90020\tHamal\n33018\t1-143\t90002001\t\n33030\t1-50\t90007\tTest Full Name' });
  });
});
