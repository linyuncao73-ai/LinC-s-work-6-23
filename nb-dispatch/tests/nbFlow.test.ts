import { describe, expect, it } from 'vitest';
import { asCorrection, groupMessages } from '../src/core/message';
import { applyNbTable, assignedIn, assignList, assignState, markMove, isNbTable, parseNbTable, placeDrivers, planDiffs, sayTable, takePlan } from '../src/core/nbTable';
import { baseOf, buildFromTotals, buildLines, isChecked, driverFields } from '../src/core/nb';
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

describe('NB 里还没排的线', () => {
  const N = { '33014': { total: 349, k: 3 }, '33017': { total: 199, k: 2 }, '33018': { total: 302, k: 2 } }, who = { batchId: 'THIRD202612231200', date: day };
  const say = (routes: RouteData[], rows: string, kept = '') => { const out = apply(routes, rows), on = new Set(out.routes.map(r => baseOf(r.routeNum))); return { ...out, say: sayTable(out.results, who, b => on.has(b), kept) }; };
  it('不算读错，表不动；中英文书签、飞单先派掉几单的都认得', () => {
    const board = start(N);
    for (const note of ['还没排', 'Not scheduled yet']) expect(apply(board, `33017\t!\t${note}`)).toEqual({ routes: board, results: [{ base: '33017', kind: 'todo', note: '' }] });
    for (const [note, left] of [['有 1 条虚拟路线，先在 NB 撤掉；还没排', '有 1 条虚拟路线，先在 NB 撤掉'], ['1 virtual routes. Revoke them in NB first; Not scheduled yet', '1 virtual routes. Revoke them in NB first']]) expect(apply(board, `33017\t!\t${note}`).results).toEqual([{ base: '33017', kind: 'todo', note: left }]);
    for (const note of ['还有 197 单没排', '197 orders not scheduled']) expect(apply(board, `33017\t-\t1-2\t2\t90005\t\n33017\t!\t${note}`)).toEqual({ routes: board, results: [{ base: '33017', kind: 'todo', note: '只排了 2 单，剩下 197 单还没排' }] });
    // 真读错的还是读错
    expect(apply(board, '33017\t!\t号码不连续，缺 5').results[0].kind).toBe('bad'); expect(apply(board, '33017\t!\t单子没加载出来，再读一次这条线').results[0].kind).toBe('bad');
  });
  it('有几条填好了：没排的并成一句，写下一步', () => {
    const { say: s } = say(start(N), '33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t\n33017\t!\t还没排\n33018\t!\t还没排');
    expect(s).toMatchObject({ good: 1, calm: false, title: '1 条线的号段填好了。', notes: [] }); expect(s.next).toBe('还有 2 条在 NB 里没排：33017、33018。\n在 NB 一条一条排好、圈好区，点「确认并入库」，看到「已入库」再读一次。');
    const few = say(start(N), '33014\t-\t1-2\t2\t90005\t\n33014\t!\t还有 347 单没排\n33017\t!\t还没排').say; expect(few).toMatchObject({ good: 0, calm: true, title: 'NB 里这批线还没排完，排好再读就有号段了。' }); expect(few.notes.map(x => `${x.base} ${x.note}`)).toEqual(['33014 只排了 2 单，剩下 347 单还没排']);
  });
  it('一条都没排：写明读的是哪个批次。网站上没有这几条线，先叫人去拿单量', () => {
    const rows = '33014\t!\t还没排\n33017\t!\t还没排', here = say(start(N), rows).say, none = say([], rows, '12/23/2026').say;
    expect(here).toMatchObject({ good: 0, calm: true, title: 'NB 里这批线还没排，排好再读就有号段了。', notes: [] }); expect(here.next).toBe('书签读的是 THIRD202612231200，12/24/2026 的班。\n在 NB 一条一条排好、圈好区，点「确认并入库」，看到「已入库」再读一次。\n已经排过的话，看看 NB 里选的是不是这个批次。');
    expect(none.next).toBe('书签读的是 THIRD202612231200，12/24/2026 的班。\n网站上这张 12/23/2026 的表没动。\n先排司机：在书签点「复制单量」，回来按 Ctrl + V。');
  });
  it('书签读的不是该排的那天：先叫人看批次，不催着去排', () => {
    const old = { ...who, due: '12/25/2026' }, on = () => true, off = () => false, todo = apply(start(N), '33014\t!\t还没排\n33017\t!\t还没排').results, one = apply(start(N), '33014\t-\t1-116\t116\t90026\t\n33014\t-\t117-233\t117\t90004\t\n33014\t-\t234-349\t116\t90020\t\n33017\t!\t还没排').results, head = '书签读的是 THIRD202612231200，12/24/2026 的班，现在该排的是 12/25/2026。回 NB 看看批次选对了没有。';
    expect(sayTable(todo, old, on).next).toBe(`${head}\n还在排这一班的话，在 NB 一条一条排好、圈好区，点「确认并入库」，看到「已入库」再读一次。`);
    expect(sayTable(todo, old, off, '12/25/2026').next).toBe(`${head}\n网站上这张 12/25/2026 的表没动。`);
    // 填好了几条也要说；都填好了，没有没排的，就不说了
    expect(sayTable(one, old, on)).toMatchObject({ good: 1, title: '1 条线的号段填好了。', next: `${head}\n还有 1 条在 NB 里没排：33017。\n还在排这一班的话，在 NB 一条一条排好、圈好区，点「确认并入库」，看到「已入库」再读一次。` }); expect(sayTable(one.slice(0, 1), old, on).next).toBe('');
  });
  it('一条都没填上，可也不全是没排的：有问题的单独一行', () => {
    const { say: s } = say(start(N), '33014\t-\t1-116\t116\t90026\t\n33014\t-\t117-349\t233\t\t\n33017\t!\t还没排'); expect(s.title).toBe('号段没填上。'); expect(s.notes.map(x => x.base)).toEqual(['33014']); expect(s.next).toMatch(/^书签读的是 THIRD202612231200，12\/24\/2026 的班。\n还有 1 条在 NB 里没排：33017。\n/);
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

describe('派掉的单只有「司机」面板的单数时', () => {
  const row = (n: number, want = '', team = 'Company') => ({ n, want, team });
  it('网站上排的人，单数对得上就是他；同样多的单，先信网站', () => {
    expect(placeDrivers([row(116, '90008'), row(117, '90010'), row(116, '90020')], [{ id: '90020', n: 116 }, { id: '90008', n: 116 }, { id: '90010', n: 117 }])).toEqual(['90008', '90010', '90020']);
    // 一个人拿两段，隔开的也认
    expect(placeDrivers([row(50, '90007'), row(60, '90011'), row(40, '90007')], [{ id: '90007', n: 90 }, { id: '90011', n: 60 }])).toEqual(['90007', '90011', '90007']);
  });
  it('中介还没报、NB 里已经手动派了：单数只有一种对法就对上', () => {
    expect(placeDrivers([row(143, '', 'Alawi'), row(159, '', 'Parfait')], [{ id: '90017003', n: 159 }, { id: '90002001', n: 143 }])).toEqual(['90002001', '90017003']);
    expect(placeDrivers([row(143, '', 'Alawi'), row(159, '', 'Parfait')], [{ id: '90002001', n: 302 }])).toEqual(['90002001', '90002001']); // 一个人全拿了
    expect(placeDrivers([row(100, '', 'Alawi'), row(100, '', 'Chris')], [{ id: '90003002', n: 100 }, { id: '90002001', n: 100 }])).toEqual(['90002001', '90003002']); // 一样多，各归各家
  });
  it('派错了人，也对得出来', () => {
    expect(placeDrivers([row(70, '90002007', 'Alawi'), row(66, '', 'Chris')], [{ id: '90003', n: 70 }, { id: '90003002', n: 66 }])).toEqual(['90003', '90003002']);
  });
  it('分不出来就不猜', () => {
    expect(placeDrivers([row(100, '', 'Kaneza'), row(100, '', 'Kaneza')], [{ id: '90001002', n: 100 }, { id: '90001003', n: 100 }])).toEqual(['?', '?']);
    expect(placeDrivers([row(116, '90008'), row(117, '90010')], [{ id: '90021', n: 130 }, { id: '90022', n: 103 }])).toEqual(['?', '?']);
    expect(placeDrivers([row(116, '90008'), row(117, '90010')], [])).toEqual(['?', '?']); // 面板没读到
    // 三段一样多，一个人连着拿两段：中间那段一定是他，两头分不出
    expect(placeDrivers([row(100, '', 'Kaneza'), row(100, '', 'Kaneza'), row(100, '', 'Kaneza')], [{ id: '90001002', n: 200 }, { id: '90001003', n: 100 }])).toEqual(['?', '90001002', '?']);
  });
  it('整条派完：号段还是原来的，每段都打勾，中介报的人补上名册', () => {
    const board = apply(start({ '33014': { total: 349, k: 3 }, '33018': { total: 302, k: 2 } }), `33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t\n${T18}`).routes
      .map(r => (r.routeNum === '33014-3-2' ? { ...r, ...driverFields('90004001', reg) } : r));
    const { routes, results } = apply(board, '33014\t-\t1-349\t349\t?\t\n33014\t@\t90004001\t117\n33014\t@\t90008\t116\n33014\t@\t90020\t116\n33018\t33018-1NB\t1-143\t143\t?\t\n33018\t33018-2NB\t144-302\t159\t?\t\n33018\t@\t90002001\t143\n33018\t@\t90017003\t159');
    expect(results).toEqual([{ base: '33014', kind: 'ranges', note: '', same: true }, { base: '33018', kind: 'ranges', note: '', took: 2 }]);
    expect(routes.map(r => [r.orderVolume, r.nbAssigned, assignState(r, reg)])).toEqual([[116, '90008', 'ok'], [117, '90004001', 'ok'], [116, '90020', 'ok'], [143, '90002001', 'ok'], [159, '90017003', 'ok']]);
    expect(buildLines(routes).every(isChecked)).toBe(true);
  });
  it('只派了一部分：派掉的对上，没派的还是没派；对不上的说出来，不进派单表', () => {
    const board = apply(start({ '33014': { total: 349, k: 3 } }), '33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t').routes;
    const part = apply(board, '33014\t-\t1-116\t116\t?\t\n33014\t-\t117-349\t233\t\tK2J\n33014\t@\t90008\t116');
    expect(part.routes.map(r => assignState(r, reg))).toEqual(['ok', 'none', 'none']);
    const odd = apply(board, '33014\t33014-1NB\t1-116\t116\t?\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t\n33014\t@\t90021\t60\n33014\t@\t90022\t56');
    expect(odd.routes.map(r => assignState(r, reg))).toEqual(['unsure', 'none', 'none']); expect(odd.results[0].note).toMatch(/90021 拿了 60 单、90022 拿了 56 单，和号段对不上/);
    expect(assignList(odd.routes, reg, new Set(), info.batchId).text).not.toMatch(/1-116/);
  });
  it('网站没有核对过的号段，或总数变了：不套，说明原因', () => {
    const gone = '33018\t-\t1-302\t302\t?\t\n33018\t@\t90002001\t302', fresh = start({ '33018': { total: 302, k: 2 } });
    for (const [routes, why] of [[fresh, /看不出从哪切[^]*读派单结果/], [[], /看不出从哪切[^]*读派单结果/], [apply(fresh, T18.replace('144-302\t159', '144-300\t157')).routes, /NB 里排了 302 单，网站上的号段一共 300 单/]] as const) {
      const r = apply(routes as RouteData[], gone); expect(r.results[0]).toMatchObject({ kind: 'bad' }); expect(r.results[0].note).toMatch(why); expect(r.routes).toEqual(routes);
    }
    // 只有一个人跑的线不用圈区，总数照 NB 的
    const one = apply(start({ '33017': { total: 120, k: 1 } }), '33017\t-\t1-121\t121\t?\t\n33017\t@\t90004002\t121');
    expect(one.routes.map(r => [r.orderVolume, r.nbAssigned])).toEqual([[121, '90004002']]);
  });
  it('没核对过的线整条派完：一个人一段，段数对得上就直接填', () => {
    const three = '33014\t-\t1-116\t116\t90026\t\n33014\t-\t117-233\t117\t90004\t\n33014\t-\t234-349\t116\t90020\t', fresh = start({ '33014': { total: 349, k: 3 } });
    for (const old of [fresh, []]) { const { routes, results } = apply(old, three); expect(results).toEqual([{ base: '33014', kind: old.length ? 'ranges' : 'new', note: '' }]); expect(routes.map(r => [r.orderVolume, r.nbAssigned])).toEqual([[116, '90026'], [117, '90004'], [116, '90020']]); expect(buildLines(routes).every(isChecked)).toBe(true); }
    // 还剩 2 单飞单没派，一样算派完
    expect(apply(fresh, `${three.replace('234-349\t116', '234-347\t114')}\n33014\t!\t还有 2 单没排`).results).toEqual([{ base: '33014', kind: 'ranges', note: '还有 2 单没排' }]);
    // 剩得多的不算派完：只排、只派了前两段，段数碰巧一样也不套
    const part = apply(start({ '33014': { total: 349, k: 2 } }), '33014\t-\t1-116\t116\t90026\t\n33014\t-\t117-233\t117\t90004\t\n33014\t!\t还有 116 单没排').results[0]; expect(part.kind).toBe('bad'); expect(part.note).toMatch(/派掉了 233 单，剩下的看不出从哪切[^]*还有 116 单没排$/);
    // 段数不一样：有人连着拿了两段、一段分给了两个人，分不出是哪一种
    for (const rows of ['33014\t-\t1-233\t233\t90026\t\n33014\t-\t234-349\t116\t90020\t', three.replace('234-349\t116', '234-300\t67') + '\n33014\t-\t301-349\t49\t90022\t', three.replace('90004', '?')]) { const r = apply(fresh, rows); expect(r.results[0].kind).toBe('bad'); expect(r.results[0].note).toMatch(/读派单结果/); expect(r.routes).toEqual(fresh); }
  });
  it('派了一部分：书签推了每区的号段就用；网站自己核对过的更准，优先', () => {
    const rows = '33014\t-\t1-116\t116\t90026\t\t1\n33014\t-\t117-230\t114\t\tK2J\t2\n33014\t-\t231-349\t119\t\tK2G\t3', fresh = start({ '33014': { total: 349, k: 3 } });
    const got = apply(fresh, rows); expect(got.results).toEqual([{ base: '33014', kind: 'ranges', note: '没派的几段，切点是书签按位置推的，看一眼 NB 地图' }]); expect(got.routes.map(r => [r.orderVolume, r.nbAssigned])).toEqual([[116, '90026'], [114, ''], [119, '']]);
    const own = apply(fresh, '33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t').routes, kept = apply(own, rows);
    expect(kept.results).toEqual([{ base: '33014', kind: 'ranges', note: '', same: true }]); expect(kept.routes.map(r => [r.orderVolume, r.nbAssigned])).toEqual([[116, '90026'], [117, ''], [116, '']]);
    // 推的段数和这条线分的不一样、书签没推：不套，说清楚怎么办
    const two = start({ '33014': { total: 349, k: 2 } }), bare = apply(fresh, '33014\t-\t1-116\t116\t90026\t\n33014\t-\t117-349\t233\t\tK2J'); expect(apply(two, rows).results[0].kind).toBe('bad');
    expect(bare.results[0]).toMatchObject({ kind: 'bad' }); expect(bare.results[0].note).toMatch(/派掉了 116 单，剩下的看不出从哪切。把这条线派完/); expect(bare.routes).toEqual(fresh);
  });
  it('HOLD 的线被派掉了，照样报出来', () => {
    const board = apply(start({ '33018': { total: 302, k: 2 } }), T18).routes.map(r => (r.routeNum === '33018-2-1' ? { ...r, isHold: true } : r));
    expect(apply(board, '33018\t33018-1NB\t1-143\t143\t?\t\n33018\t33018-2NB\t144-302\t159\t\t').routes.map(r => assignState(r, reg))).toEqual(['extra', 'none']);
  });
});

describe('给书签的派单表', () => {
  it('只放能派的：号段核对过、没休息、NB 里还没派；中介没报人的先派到大号', () => {
    const rows = '33014\t33014-1NB\t1-116\t116\t90008\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t';
    let { routes } = apply(start({ '33014': { total: 349, k: 3 }, '33018': { total: 302, k: 2 }, '33019': { total: 90, k: 2 }, '33030': { total: 150, k: 3 } }), `${rows}\n${T18}\n33030\t33030-1NB\t1-50\t50\t\t\n33030\t33030-2NB\t51-100\t50\t\t\n33030\t33030-3NB\t101-150\t50\t\t`);
    routes = routes.map(r => (r.routeNum === '33018-2-1' ? { ...r, ...driverFields('90002001', reg) } : r.routeNum === '33030-3-2' ? { ...r, isHold: true } : r));
    const list = assignList(routes, { ...reg, '6752': { ...reg['6752'], nbName: 'Test Full Name' } }, new Set(['2218']), info.batchId);
    // 14-1 派过了，14-2、18-2 中介没报人，先到大号，19 号段没核对，30-2 是 HOLD，30-3 休息；没名字的留空，有全名的用全名
    expect(list).toEqual({ count: 5, text: 'NB派单\tTHIRD202612231200\n33014\t117-233\t90004\tAlain 大号\n33014\t234-349\t90020\tHamal\n33018\t1-143\t90002001\t\n33018\t144-302\t90017\tParfait 大号\n33030\t1-50\t90007\tTest Full Name' });
  });
  it('挂在大号上的：没报司机不再派，报了就是转单，第 5 格写着从哪个大号', () => {
    const parked = start({ '33018': { total: 302, k: 2 } }).map((r, i) => ({ ...r, orderVolume: [143, 159][i], nbRange: ['1-143', '144-302'][i], nbAssigned: ['90002', '90017'][i] }));
    expect(assignList(parked, reg, new Set(), '').count).toBe(0); expect(parked.map(r => assignState(r, reg))).toEqual(['parked', 'parked']);
    const told = parked.map((r, i) => (i ? r : { ...r, ...driverFields('90002001', reg) }));
    expect(assignList(told, reg, new Set(), 'B').text).toBe('NB派单\tB\n33018\t1-143\t90002001\t\t90002');
  });
  it('中介转完又换人：人在网站上换的才算转单；换回来、换成别家的、NB 里自己变的都不算', () => {
    const row = { ...start({ '33018': { total: 143, k: 1 } })[0], orderVolume: 143, nbRange: '1-143', nbAssigned: '90002001', ...driverFields('90002001', reg) }, to = (id: string) => markMove({ ...row, ...driverFields(id, reg) }, reg);
    expect(assignState(to('90002002'), reg)).toBe('parked'); expect(assignList([to('90002002')], reg, new Set(), 'B').text).toMatch(/\n33018\t1-143\t90002002\t[^\t]*\t90002001$/);
    expect(markMove({ ...to('90002002'), ...driverFields('90002001', reg) }, reg).moveFrom).toBeUndefined(); expect(assignState(to('90017003'), reg)).toBe('wrong'); expect(assignState({ ...row, ...driverFields('90002002', reg) }, reg)).toBe('wrong');
    expect(assignState({ ...to('90002002'), nbAssigned: '90002003' }, reg)).toBe('wrong'); // 有人在 NB 里又换过，不照旧的转
  });
});

describe('侧边栏的 Claude 分好的人', () => {
  const T14 = '33014\t33014-1NB\t1-116\t116\t\t\n33014\t33014-2NB\t117-233\t117\t\t\n33014\t33014-3NB\t234-349\t116\t\t';
  const board = () => apply(start({ '33014': { total: 349, k: 3 }, '33018': { total: 302, k: 2 } }), `${T14}\n${T18}`).routes, names = (rs: RouteData[]) => rs.map(r => r.driverName);
  it('这条线是刚起的：直接照它分的填，和默认一样的不算', () => {
    const { routes, results } = apply([], `${T18}\n33018\t=\t1-143\t90003\n33018\t=\t144-302\t90017`);
    expect(names(routes)).toEqual(['Chris', 'Parfait']); expect(results).toEqual([{ base: '33018', kind: 'new', note: '', filled: 1 }]);
  });
  it('本来就在表里的：先不动，列出来问；点了才改，改完不再列', () => {
    const { routes, results } = apply(board(), `${T14}\n33014\t=\t1-116\t90004\n33014\t=\t117-233\t90004\n33014\t=\t234-349\t90020`), asks = results[0].ask!;
    expect(names(routes)).toEqual(['Ben', 'Alain', 'Hamal', 'Alawi', 'Parfait']); expect(asks.length).toBe(1);
    expect(planDiffs(routes, asks, reg)).toEqual([{ row: routes[0].id, to: '90004', zone: '33014-1NB', range: '1-116', now: 'Ben', name: 'Alain' }]);
    const after = takePlan(routes, asks, reg); expect(names(after)).toEqual(['Alain', 'Alain', 'Hamal', 'Alawi', 'Parfait']); expect(planDiffs(after, asks, reg)).toEqual([]);
    expect(buildLines(after).every(isChecked)).toBe(true); // 只换人，号段不动
  });
  it('它写的是中介主号，这里已经是他家的司机：一样。HOLD 的要问', () => {
    const own = board().map(r => (r.routeNum === '33018-2-1' ? { ...r, ...driverFields('90002001', reg) } : r.routeNum === '33018-2-2' ? { ...r, isHold: true } : r));
    const { routes, results } = apply(own, `${T18}\n33018\t=\t1-143\t90002\n33018\t=\t144-302\t90017`);
    expect(planDiffs(routes, results[0].ask!, reg)).toMatchObject([{ zone: '33018-2NB', now: 'HOLD', name: 'Parfait' }]); expect(takePlan(routes, results[0].ask!, reg).some(r => r.isHold)).toBe(false);
  });
  it('NB 里已经派了他家的人，照派的那个填；派了别人的不在这里问，「派错」会说', () => {
    const gave = (id: string) => apply(board(), `${T18.replace('143\t\tK4A', `143\t${id}\tK4A`)}\n33018\t=\t1-143\t90003`);
    expect(gave('90003002').results[0].ask).toMatchObject([{ to: '90003002' }]); const other = gave('90001002'); expect(other.results[0].ask).toBeUndefined(); expect(assignState(other.routes[3], reg)).toBe('wrong');
  });
  it('号段对不上的、剪过的区，都不管', () => {
    expect(apply(board(), `${T18}\n33018\t=\t1-150\t90003`).results[0].ask).toBeUndefined();
    const cut = board().flatMap(r => (r.routeNum === '33018-2-1' ? [{ ...r, orderVolume: 100 }, { ...r, id: 'cut', routeNum: '33018-2-1.1', orderVolume: 43 }] : [r])); expect(buildLines(cut)[1].rows.length).toBe(3);
    expect(apply(cut, `${T18}\n33018\t=\t1-143\t90003`).results[0].ask).toBeUndefined();
  });
});
