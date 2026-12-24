import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { allot, applyNbRanges, buildFromTotals, buildLines, isChecked, learnShares, nbDriver, NB_IDS, parseLineTotals, rangeMap, rangeText, segments, zonesOf } from '../src/core/nb';
import { assignRoutes, countZones } from '../src/core/orders';
import { parseText } from '../src/core/importer';
import { LINES, ROUTES, TEMPLATES } from '../src/core/config';
import { DEFAULT_SPLIT_COUNTS, INITIAL_DRIVER_REGISTRY, type RouteData } from '../src/types';
import { parseFeedbackTextLocal } from '../src/services/feedbackParser';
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
    for (const k of keys) expect(/^'nb_/.test(k) || ['KEY', 'STORAGE_KEY', 'PASSCODE_KEY'].includes(k), k).toBe(true);
    expect(src).toMatch(/STORAGE_KEY = 'nb_/); expect(src).toMatch(/PASSCODE_KEY = 'nb_/); expect(src).toMatch(/KEY = 'nb_chunk/);
  });
  it('云端旧数据只读一行名册，其余全是 nb- 开头', () => {
    expect([...src.matchAll(/['"`]yow-(main|roster|pending|day)[^'"`]*/g)].map(m => m[0])).toEqual(["'yow-roster"]);
    expect(src).not.toMatch(/id: OLD_ROSTER_ID/);
  });
});

describe('NB 司机号', () => {
  const reg = INITIAL_DRIVER_REGISTRY;
  it('公司司机用对好的号，名册里手填的优先', () => {
    expect(nbDriver('19492', 'Company', reg)).toEqual({ id: '90012' });
    expect(nbDriver('19492', 'Company', { ...reg, '19492': { ...reg['19492'], nbId: '90099' } })).toEqual({ id: '90099' });
  });
  it('没有 NB 号就留空，不拿 UniUni 号顶替', () => {
    expect(nbDriver('3261', 'Company', reg).id).toBe('');
    for (const id of Object.keys(reg)) expect(nbDriver(id, reg[id].group, reg).id, id).toMatch(/^(900\d{2}(\d{3})?)?$/);
  });
  it('中介没报司机时用总号，报了 NB 号就用报的', () => {
    expect(nbDriver('20060', 'Kaneza', reg)).toEqual({ id: '90001', team: true });
    expect(nbDriver('90001003', 'Kaneza', reg)).toEqual({ id: '90001003' });
    expect(nbDriver('27852', 'Parfait', reg).id).toBe('');
    expect(new Set(Object.values(NB_IDS)).size).toBe(Object.keys(NB_IDS).length);
  });
  it('中介用 8 位 NB 号回复也认得', () => {
    const r = parseFeedbackTextLocal('90001003 22-1', [{ routeNum: '33022-4-1', orderVolume: 126, driverId: '20059', driverGroup: 'Kaneza' }]);
    expect(r[0]).toMatchObject({ routeNum: '33022-4-1', segments: [{ driverId: '90001003' }] });
  });
});
