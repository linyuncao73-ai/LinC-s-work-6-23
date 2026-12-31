import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { allot, applyNbRanges, buildFromTotals, buildLines, driverFields, driverKey, isChecked, learnShares, nbDriver, nextCut, NB_IDS, NB_TEAMS, parseLineTotals, rangeMap, rangeText, refreshTotals, segments, teamOfNbId, tidyRows, zonesOf } from '../src/core/nb';
import { assignRoutes, countZones } from '../src/core/orders';
import { parseText } from '../src/core/importer';
import { LINES, ROUTES, TEMPLATES } from '../src/core/config';
import { boardCovers, boardDay, DEFAULT_DRIVERS, DEFAULT_SPLIT_COUNTS, findBatch, getDispatchDateString, isDate, INITIAL_DRIVER_REGISTRY, PLACEHOLDER_MAPPING, type RouteData } from '../src/types';
import { parsePastedDispatchTable } from '../src/services/textTableParser';

const day = '12/24/2026';
const row = (routeNum: string, orderVolume: number, driverId = '1', extra: Partial<RouteData> = {}): RouteData =>
  ({ id: routeNum, routeNum, orderVolume, driverId, driver: '', routeLocation: '', timeSlot: '', scanId: '', ...extra });

describe('每条线的数据', () => {
  it('18 条线的默认人数都有起终点和比例', () => {
    for (const r of ROUTES) {
      const k = DEFAULT_SPLIT_COUNTS[r], l = LINES[`${r}-${k}`];
      expect(l, r).toBeTruthy();
      expect(l.share).toHaveLength(k);
      expect(l.share.reduce((a, b) => a + b, 0)).toBeCloseTo(1, 2);
      for (const p of [l.start, l.end]) { expect(p[0]).toBeGreaterThan(44.3); expect(p[0]).toBeLessThan(46.2); expect(p[1]).toBeLessThan(-74.3); }
    }
    expect(Object.keys(LINES).sort()).toEqual(Object.keys(TEMPLATES).sort());
  });
});

describe('总数 → 排班表', () => {
  const totals = Object.fromEntries(ROUTES.map((r, i) => [r, { total: 93 + i * 7, k: DEFAULT_SPLIT_COUNTS[r] }]));
  const routes = buildFromTotals(totals, day);
  it('一单不多一单不少', () => {
    for (const l of buildLines(routes)) expect(l.total).toBe(totals[l.base].total);
    expect(routes.every(r => r.orderVolume > 0)).toBe(true);
  });
  it('号段从 1 开始首尾相接', () => {
    for (const l of buildLines(routes)) {
      let at = 1;
      for (const r of l.rows) { expect(r.start).toBe(at); at = r.end + 1; }
      expect(at - 1).toBe(l.total);
    }
  });
  it('每条线、每种人数，号段都按 1、2、3 区接，和 NB 编号一致', () => {
    for (const name of Object.keys(LINES)) {
      const [base, k] = name.split('-'), l = buildLines(buildFromTotals({ [base]: { total: 349, k: +k } }, day))[0];
      expect(l.rows.map(r => r.row.routeNum), name).toEqual(Array.from({ length: +k }, (_, i) => `${name}-${i + 1}`));
      expect(zonesOf(l).map(z => z.name)).toEqual(Array.from({ length: +k }, (_, i) => `${base}-${i + 1}NB`));
    }
  });
  it('旧系统的表粘进来，14-1 拿 1 开头的号，不会跑到 14-3', () => {
    const t = parsePastedDispatchTable('33014  -  349  PENDING  8259  待转扫  1-120(33014-3-1),121-227(33014-3-2),228-349(33014-3-3)  3', INITIAL_DRIVER_REGISTRY);
    expect(buildLines(t.routes)[0].rows.map(r => `${r.row.routeNum} ${rangeText(r)}`)).toEqual(['33014-3-1 1-120', '33014-3-2 121-227', '33014-3-3 228-349']);
  });
  it('没有模板的人数也能排：均分', () => {
    const l = buildLines(buildFromTotals({ '33011': { total: 100, k: 3 } }, day))[0];
    expect(l.rows.map(r => r.row.orderVolume).sort()).toEqual([33, 33, 34]);
    expect(buildFromTotals({ '33011': { total: 50, k: 1 } }, day)[0]).toMatchObject({ orderVolume: 50, driverId: '', routeLocation: 'Kanata North' });
  });
  it('有逐单坐标时用真实单数', () => {
    const v = buildFromTotals({ '33011': { total: 10, k: 2 } }, day, {}, { '33011-2': [3, 7] });
    expect(v.map(r => r.orderVolume)).toEqual([3, 7]);
  });
});

describe('NB 区域', () => {
  it('剪给中介的 .1 紧跟原段，删改后号段自动重算', () => {
    const l = buildLines([row('33020-2-1', 100, 'a'), row('33020-2-2', 120, 'b'), row('33020-2-1.1', 30, 'c')])[0];
    const at = l.rows.findIndex(r => r.row.routeNum === '33020-2-1');
    expect(l.rows[at + 1].row.routeNum).toBe('33020-2-1.1');
    expect(l.total).toBe(250);
  });
  it('一个区一段，同一个人拿两个区也分开；HOLD 照样占号', () => {
    const l = buildLines([row('33055-4-1', 40, 'x', { isHold: true }), row('33055-4-2', 30, 'y'), row('33055-4-3', 20, 'z'), row('33055-4-4', 10, 'z')])[0];
    const s = segments(l);
    expect(s.map(x => [x.driverId, x.hold, x.count])).toEqual([['x', true, 40], ['y', false, 30], ['z', false, 20], ['z', false, 10]]);
    expect(s.map(rangeText)).toEqual(['1-40', '41-70', '71-90', '91-100']);
  });
  it('没派司机的两段不会被当成同一个人合掉', () => {
    expect(segments(buildLines([row('33011-2-1', 5, ''), row('33011-2-2', 5, '')])[0])).toHaveLength(2);
  });
  const put = (rows: RouteData[], text: string) => {
    const res = applyNbRanges(buildLines(rows)[0], text);
    if ('error' in res) throw new Error(res.error);
    return rows.map(r => ({ ...r, ...res.patches[r.id] }));
  };
  it('填回 NB 号段：单数跟着改，≈ 消失；之后单数一变又要重新核对', () => {
    const rows = buildFromTotals({ '33014': { total: 349, k: 3 } }, day);
    expect(isChecked(buildLines(rows)[0])).toBe(false);
    expect(Object.values(rangeMap(rows)).every(x => x.startsWith('≈'))).toBe(true);
    const ok = put(rows, '1-116, 117-233, 234-349');
    expect(ok.map(r => r.orderVolume)).toEqual([116, 117, 116]);
    expect(Object.values(rangeMap(ok))).toEqual(['1-116', '117-233', '234-349']);
    expect(isChecked(buildLines(ok.map((r, i) => (i ? r : { ...r, orderVolume: 115 })))[0])).toBe(false);
    expect(isChecked(buildLines(ok.slice(1))[0])).toBe(false);
  });
  it('剪出去的单数不动，剪单前后都算核对过', () => {
    const cut = [row('33011-2-1', 50), row('33011-2-2', 30), row('33011-2-2.1', 13)];
    const ok = put(cut, '1-40, 41-93');
    expect(ok.map(r => r.orderVolume)).toEqual([40, 40, 13]);
    expect(Object.values(rangeMap(ok))).toEqual(['1-40', '41-80', '81-93']);
    const later = [{ ...ok[0], orderVolume: 30 }, { ...ok[0], id: 'new', routeNum: '33011-2-1.1', orderVolume: 10 }, ok[1], ok[2]];
    expect(Object.values(rangeMap(later))).toEqual(['1-30', '31-40', '41-80', '81-93']);
  });
  it('填错的号段不收，说明错在哪', () => {
    const l = buildLines([row('33011-2-1', 50), row('33011-2-2', 30), row('33011-2-2.1', 13)])[0];
    for (const [t, why] of [['1-93', /要填 2 段/], ['1-40, 42-93', /应该从 41 开始/], ['1-40, 40-93', /应该从 41 开始/], ['2-40, 41-93', /应该从 1 开始/], ['1-85, 86-93', /比剪出去的还少/], ['', /要填 2 段/]] as const)
      expect((applyNbRanges(l, t) as { error: string }).error, t).toMatch(why);
  });
  it('只有一个区的线不用核对', () => { expect(isChecked(buildLines([row('33025', 80)])[0])).toBe(true); });
  it('allot 合计永远对', () => {
    for (let n = 0; n < 60; n++) expect(allot(n, [0.38, 0.24, 0.53]).reduce((a, b) => a + b, 0)).toBe(n);
  });
});

describe('粘贴识别', () => {
  it('一行一条线、简写、中文单位', () => {
    expect(parseLineTotals('33011 92\n33012\t115')).toEqual({ '33011': 92, '33012': 115 });
    expect(parseLineTotals('11 92\n12: 115单')).toEqual({ '33011': 92, '33012': 115 });
    expect(parseLineTotals('33011 订单数: 1,092 已选: 0\n33012 88 单')).toEqual({ '33011': 1092, '33012': 88 });
  });
  it('旧系统的表头列不会认成单数', () => {
    expect(parseLineTotals('33011  -  465  PENDING  8257  待转扫  2\n33012\t0\t577\tPENDING\t8258\t待转扫\t3')).toEqual({ '33011': 465, '33012': 577 });
  });
  it('日期、经纬度、批次号不算；单元格换行也行', () => {
    expect(parseLineTotals('33014\n261\n2026-12-23 18:06\n45.28045, -75.77989\nYOWSBT20261223001')).toEqual({ '33014': 261 });
  });
  it('重复粘同一行只算一次，不同子批次相加', () => {
    expect(parseLineTotals('33011 92\n33011 92')).toEqual({ '33011': 92 });
    expect(parseLineTotals('33011 A批 92\n33011 B批 10')).toEqual({ '33011': 102 });
  });
  it('认不出就返回空，不瞎编', () => { expect(parseLineTotals('随便一句话 2026')).toEqual({}); expect(parseLineTotals('33099 50')).toEqual({}); });
});

describe('从旧系统的表学比例', () => {
  it('学到的比例用在下一次', () => {
    const t = parsePastedDispatchTable('33011  -  100  PENDING  8257  待转扫  1-80(33011-2-1),81-100(33011-2-2)  2', INITIAL_DRIVER_REGISTRY);
    const s = learnShares(t.routes);
    expect(s['33011-2']).toEqual([0.8, 0.2]);
    expect(buildFromTotals({ '33011': { total: 50, k: 2 } }, day, s).map(r => r.orderVolume)).toEqual([40, 10]);
  });
});

describe('逐单表', () => {
  it('按坐标归线、数到子区', () => {
    const c = TEMPLATES['33011-2'].map(t => { const r = [...t.rings].sort((a, b) => b.length - a.length)[0]; return r; });
    expect(c).toHaveLength(2);
    const { start, end } = TEMPLATES['33020-2'][0];
    const { orders } = parseText(`订单号,纬度,经度,路线\nA,${start[0]},${start[1]},33020\nB,${end[0]},${end[1]},33020`);
    const { byRoute, stray } = assignRoutes(orders);
    expect(byRoute['33020']).toHaveLength(2);
    expect(stray).toHaveLength(0);
    expect(countZones(byRoute)['33020-2'].reduce((a, b) => a + b, 0)).toBe(2);
  });
});

describe('新旧网站互不影响', () => {
  const files = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.tsx?$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const src = files('src').map(f => readFileSync(f, 'utf8')).join('\n');
  it('本机存储只写 nb_ 开头的', () => {
    const keys = [...src.matchAll(/setItem\(\s*([^,]+),/g)].map(m => m[1].trim());
    expect(keys.length).toBeGreaterThan(5);
    for (const k of keys) expect(/^'nb_/.test(k) || ['KEY', 'HAVE', 'STORAGE_KEY', 'PASSCODE_KEY', 'PROGRESS[i]'].includes(k), k).toBe(true);
    expect(src).toMatch(/STORAGE_KEY = 'nb_/); expect(src).toMatch(/PASSCODE_KEY = 'nb_/); expect(src).toMatch(/KEY = 'nb_chunk/); expect(src).toMatch(/HAVE = 'nb_/); expect(src).toMatch(/PROGRESS = \[('nb_\w+'(, )?)+\]/);
  });
  it('云端旧数据只读一行名册，其余全是 nb- 开头', () => {
    expect([...src.matchAll(/['"`]yow-(main|roster|pending|day)[^'"`]*/g)].map(m => m[0])).toEqual(["'yow-roster"]);
    expect(src).not.toMatch(/id: OLD_ROSTER_ID/);
  });
});

describe('NB 司机号', () => {
  const reg = INITIAL_DRIVER_REGISTRY;
  it('个人司机按总表对好，名册里手填的优先', () => {
    expect(nbDriver('19492', 'Company', reg)).toEqual({ id: '90012' });
    expect(nbDriver('2218', 'Company', reg)).toEqual({ id: '30880' });
    expect(nbDriver('19492', 'Company', { ...reg, '19492': { ...reg['19492'], nbId: '90099' } })).toEqual({ id: '90099' });
  });
  it('只剩这几个人没有 NB 号，绝不拿 UniUni 号顶替', () => {
    const missing = Object.keys(reg).filter(id => !nbDriver(id, reg[id].group, reg).id).map(id => reg[id].name);
    expect(missing.sort()).toEqual(['Nabil', 'Pio', 'Sijiang', 'Yousouf']);
    for (const id of Object.keys(reg)) expect(nbDriver(id, reg[id].group, reg).id, id).toMatch(/^(900\d{2}(\d{3})?|30880)?$/);
  });
  it('五家中介都有主号；没报司机时是主号，报了就用报的', () => {
    for (const [team, id] of Object.entries(NB_TEAMS)) { expect(nbDriver(id, team, reg)).toEqual({ id, team: true }); expect(teamOfNbId(`${id}003`)).toBe(team); }
    expect(nbDriver('20060', 'Kaneza', reg)).toEqual({ id: '90001', team: true });
    expect(nbDriver('90001003', 'Kaneza', reg)).toEqual({ id: '90001003' });
    expect(teamOfNbId('90008')).toBe(''); expect(teamOfNbId('15165')).toBe('');
  });
  it('两个人不会用同一个号', () => {
    expect(new Set(Object.values(NB_IDS)).size).toBe(Object.keys(NB_IDS).length);
    for (const id of Object.values(NB_IDS)) expect(Object.values(NB_TEAMS)).not.toContain(id);
  });
  it('打 NB 号或 UniUni 号都找到同一个人；换号时名字、组一起换', () => {
    expect(driverKey('90020', reg)).toBe('13952'); expect(driverKey('13952', reg)).toBe('13952'); expect(driverKey('30880', reg)).toBe('2218');
    expect(driverFields('90020', reg)).toEqual({ driverId: '13952', driverName: 'Hamal', driver: 'Hamal', driverGroup: 'Company' });
    expect(driverFields('90001005', reg)).toMatchObject({ driverId: '90001005', driverName: 'Kaneza Team', driverGroup: 'Kaneza' });
    expect(driverFields('', reg)).toMatchObject({ driverId: '', driverName: 'Unassigned', driverGroup: 'Unassigned' });
  });
});

describe('默认谁跑哪条线', () => {
  it('每段都指到名册里的人，段数对得上', () => {
    for (const [line, who] of Object.entries(DEFAULT_DRIVERS)) {
      expect(who, line).toHaveLength(+line.split('-')[1]);
      who.forEach((w, i) => { if (w) expect(INITIAL_DRIVER_REGISTRY[PLACEHOLDER_MAPPING[`${line}-${i + 1}`]], `${line}-${i + 1}`).toBeTruthy(); });
    }
  });
  it('18 条线按默认段数都有默认司机', () => {
    for (const r of ROUTES) expect(DEFAULT_DRIVERS[`${r}-${DEFAULT_SPLIT_COUNTS[r]}`], r).toBeTruthy();
  });
  it('NB 平时排的线，默认司机都有 NB 号，不然派不了', () => {
    for (const line of ['14', '17', '18', '19', '20', '22', '24', '25', '26', '29', '30', '34'].map(n => `330${n}`)) {
      const k = DEFAULT_SPLIT_COUNTS[line];
      for (let i = 1; i <= k; i++) { const id = PLACEHOLDER_MAPPING[`${line}-${k}-${i}`]; expect(nbDriver(id, INITIAL_DRIVER_REGISTRY[id].group, INITIAL_DRIVER_REGISTRY).id, `${line}-${k}-${i}`).toBeTruthy(); }
    }
  });
  it('14 线原来 Nabil 的那段，分几段都给 Alain', () => {
    expect(['33014-3-2', '33014-4-2', '33014-5-4'].map(k => PLACEHOLDER_MAPPING[k])).toEqual(['90004', '90004', '90004']);
    expect(Object.values(PLACEHOLDER_MAPPING)).not.toContain('6725');
  });
  it('照 Lin 2026-12-30 的老默认表：17 是 Nada 和 Alain（Yousouf 没有 NB 号），20 西边 Chris、东边 Alawi，30 分 4 段；26-3 是 Grim', () => {
    const who = (line: string) => Array.from({ length: DEFAULT_SPLIT_COUNTS[line] }, (_, i) => PLACEHOLDER_MAPPING[`${line}-${DEFAULT_SPLIT_COUNTS[line]}-${i + 1}`]);
    expect(who('33017')).toEqual(['12572', '90004']); expect(who('33020')).toEqual(['90003', '90002']); expect(who('33030')).toEqual(['6752', '5847', '90004', '2218']); expect(who('33015')).toEqual(['12699', '13456']); expect(PLACEHOLDER_MAPPING['33026-3-3']).toBe('12412');
  });
});

describe('排的是哪天的班', () => {
  it('晚上排明天；半夜到早上 6 点前，排的是当天', () => {
    expect(getDispatchDateString(new Date('2026-12-24T02:00:00Z'))).toBe('12/24/2026'); // 渥太华 12/23 21:00
    expect(getDispatchDateString(new Date('2026-12-24T05:30:00Z'))).toBe('12/24/2026'); // 12/24 00:30
    expect(getDispatchDateString(new Date('2026-12-24T10:59:00Z'))).toBe('12/24/2026'); // 05:59
    expect(getDispatchDateString(new Date('2026-12-24T11:00:00Z'))).toBe('12/25/2026'); // 06:00
  });
  it('月底、年底、夏令时', () => {
    expect(getDispatchDateString(new Date('2027-01-01T01:00:00Z'))).toBe('01/01/2027'); // 12/31 20:00
    expect(getDispatchDateString(new Date('2026-07-01T01:00:00Z'))).toBe('07/01/2026'); // 6/30 21:00
    expect(getDispatchDateString(new Date('2026-07-01T04:30:00Z'))).toBe('07/01/2026'); // 7/1 00:30
  });
  it('NB 批次号里是前一天', () => {
    expect(findBatch('xx THIRD202612231200 yy')).toEqual({ batchId: 'THIRD202612231200', date: '12/24/2026' });
    expect(findBatch('YOWSBT20261231003')).toEqual({ batchId: 'YOWSBT20261231003', date: '01/01/2027' });
    expect(findBatch('33014 349')).toBeNull();
  });
  it('放假顺延改了日期，还是同一张表', () => {
    const moved = { date: '12/28/2026', batchId: 'THIRD202612241200' };
    expect(boardDay(moved)).toBe('12/25/2026'); expect(boardDay({ date: '12/28/2026', batchId: '', day: '12/25/2026' })).toBe('12/25/2026'); expect(boardDay({ date: '12/24/2026', batchId: '' })).toBe('12/24/2026');
    // 12/24 晚上排好，一直到 12/28 早上都是它；28 号晚上该排 29 号的了
    expect(['12/24/2026', '12/25/2026', '12/26/2026', '12/28/2026', '12/29/2026'].map(d => boardCovers(moved, d))).toEqual([false, true, true, true, false]);
    expect(boardCovers({ date: '01/04/2027', batchId: 'THIRD202612311200' }, '01/02/2027')).toBe(true); // 跨年
    // 没改过日期的，只有当天算
    expect(['12/24/2026', '12/25/2026', '12/26/2026'].map(d => boardCovers({ date: '12/25/2026', batchId: 'THIRD202612241200' }, d))).toEqual([false, true, false]);
    // 日期打到一半：还是原来那天的表，不会当成换了一天
    expect(boardCovers({ date: '12/2', batchId: 'THIRD202612241200' }, '12/25/2026')).toBe(true); expect(boardCovers({ date: '12/2', batchId: 'THIRD202612241200' }, '12/26/2026')).toBe(false);
    expect(['12/28/2026', '1/2/2027', '2026-12-28', '13/01/2026', ''].map(isDate)).toEqual([true, false, false, false, false]);
  });
});

describe('地名', () => {
  it('只在有现成分区图时用区名，不借别的分法的', () => {
    expect(buildFromTotals({ '33014': { total: 100, k: 6 } }, day).map(r => r.routeLocation)).toEqual(Array(6).fill('Barrhaven'));
    expect(buildFromTotals({ '33030': { total: 100, k: 3 } }, day).map(r => r.routeLocation)).toEqual(['Bayshore', 'Britannia', 'Westboro']);
    for (const r of ROUTES) expect(buildFromTotals({ [r]: { total: 100, k: DEFAULT_SPLIT_COUNTS[r] } }, day).every(x => x.routeLocation), r).toBe(true);
  });
});

describe('剪单', () => {
  it('下一个剪单号不重复，剪出去的再剪也从同一段往下数', () => {
    const rows = [row('33014-3-1', 80), row('33014-3-1.1', 36), row('33014-3-2', 50)];
    expect(nextCut(rows, '33014-3-1')).toBe('33014-3-1.2'); expect(nextCut(rows, '33014-3-1.1')).toBe('33014-3-1.2'); expect(nextCut(rows, '33014-3-2')).toBe('33014-3-2.1');
  });
  it('再剪前面那段，已经派出去的那段号码不变', () => {
    const before = [row('33014-3-1', 80), row('33014-3-1.1', 36, 'x'), row('33014-3-2', 50)];
    const after = [row('33014-3-1', 50), row('33014-3-1.2', 30), row('33014-3-1.1', 36, 'x'), row('33014-3-2', 50)];
    const at = (rs: RouteData[]) => rangeText(buildLines(rs)[0].rows.find(r => r.row.routeNum === '33014-3-1.1')!);
    expect(at(before)).toBe('81-116'); expect(at(after)).toBe('81-116');
  });
});

describe('同一天又贴一次单量', () => {
  const start = () => buildFromTotals({ '33014': { total: 300, k: 3 }, '33018': { total: 200, k: 2 }, '33025': { total: 80, k: 2 } }, day);
  it('司机、时间、Hold 不动，只换单数；总数没变的线连剪单和号段都留着', () => {
    const old = start().map(r => (r.routeNum === '33014-3-2' ? { ...r, driverId: '12699', driverName: 'Shebani', isHold: true, timeSlot: '08:00 AM' } : r));
    const i = old.findIndex(r => r.routeNum === '33018-2-1');
    old.splice(i, 1, { ...old[i], orderVolume: old[i].orderVolume - 20, nbRange: 'x' }, { ...old[i], id: 'cut', routeNum: '33018-2-1.1', orderVolume: 20 });
    const up = refreshTotals(old, buildFromTotals({ '33014': { total: 349, k: 3 }, '33018': { total: 200, k: 2 }, '33019': { total: 90, k: 2 } }, day));
    expect(up.changed).toEqual(['33014', '33019']); expect(up.lostCuts).toEqual([]);
    expect(buildLines(up.routes).map(l => [l.base, l.total])).toEqual([['33014', 349], ['33018', 200], ['33019', 90], ['33025', 80]]);
    expect(up.routes.find(r => r.routeNum === '33014-3-2')).toMatchObject({ driverId: '12699', driverName: 'Shebani', isHold: true, timeSlot: '08:00 AM' });
    expect(up.routes.find(r => r.routeNum === '33018-2-1.1')).toMatchObject({ orderVolume: 20 }); expect(up.routes.find(r => r.routeNum === '33018-2-1')).toMatchObject({ nbRange: 'x' });
  });
  it('总数变了的线，剪过的单要重剪，会说出来', () => {
    const old = [...start(), row('33014-3-1.1', 10)];
    expect(refreshTotals(old, start()).lostCuts).toEqual(['33014']);
  });
});

describe('旧版存下来的表', () => {
  it('中介的 UniUni 号换成主号，个人司机不动', () => {
    const got = tidyRows([row('33018-2-1', 5, '15165', { driverGroup: 'Alawi' }), row('33014-3-1', 5, '5528', { driverGroup: 'Company' }), row('33018-2-2', 5, '90017003', { driverGroup: 'Parfait' }), row('33029-3-1', 5, '32108', { driverGroup: 'Alain' })], INITIAL_DRIVER_REGISTRY);
    expect(got.map(r => r.driverId)).toEqual(['90002', '5528', '90017003', '32108']);
  });
});
