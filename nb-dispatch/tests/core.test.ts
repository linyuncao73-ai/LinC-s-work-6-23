import { describe, expect, test } from 'vitest';
import { DEFAULT_DRIVERS, DEFAULT_MAPPING, DEFAULT_SPLITS, ROUTES, TEMPLATES } from '../src/core/config';
import { demoOrders } from '../src/core/demo';
import { DEPOT, inRing, km } from '../src/core/geo';
import { parseText } from '../src/core/importer';
import { presets, subZonesGeojson } from '../src/core/exporter';
import { buildPlan, defaultSetting, holdSuggestions, lineEnds, type Order, type PlanInput, type RoutePlan, type RouteSetting } from '../src/core/plan';
import { splitBalanced } from '../src/core/split';
import { teamMessage } from '../src/core/report';

const orders = demoOrders();
const base = (over: Partial<PlanInput> = {}): PlanInput => ({ orders, settings: {}, mapping: DEFAULT_MAPPING, drivers: DEFAULT_DRIVERS, off: [], ...over });
const set = (r: string, s: Partial<RouteSetting>) => ({ [r]: { ...defaultSetting(r), ...s } });
const every = (mode: 'fixed' | 'balanced', dk = 0) => Object.fromEntries(ROUTES.map(r => [r, { ...defaultSetting(r), mode, k: DEFAULT_SPLITS[r] + dk }]));

/** 照 NB 新版走一遍：按顺序套索，后圈的盖掉先圈的，剩下的进最后一个区 */
function replay(r: RoutePlan): Order[][] {
  const at = new Map<string, number>();
  r.units.slice(0, r.lassos).forEach((u, i) => r.orders.forEach(o => { if (u.rings.some(g => inRing(o.lat, o.lng, g))) at.set(o.id, i); }));
  return r.units.map((_, i) => r.orders.filter(o => (at.get(o.id) ?? r.lassos) === i));
}

test('照着套索圈，每个司机拿到的单和计划一致', () => {
  const plan = buildPlan(base());
  let wrong = 0;
  for (const r of plan.routes) replay(r).forEach((got, i) => { const want = new Set(r.units[i].orders); wrong += got.filter(o => !want.has(o)).length; });
  expect(wrong / plan.total).toBeLessThan(0.005);
  expect(plan.dispatched).toBe(orders.length);
  expect(plan.lassos).toBe(plan.routes.reduce((n, r) => n + r.units.length - 1, 0));
});

test('有押着的单时每个区都要圈，押的留在未分组', () => {
  const r = buildPlan(base({ settings: set('33055', { hold: [2, 3] }) })).routes.find(x => x.route === '33055')!;
  expect(r.units.length).toBe(2);
  expect(r.lassos).toBe(2);
  expect(replay(r).flat().length).toBe(r.orders.length - 65);
});

test('按单量均分时交给 NB 自动划分，不用圈', () => {
  const plan = buildPlan(base({ settings: every('balanced', 1) }));
  expect(plan.lassos).toBe(0);
  expect(plan.dispatched).toBe(orders.length);
});

test('整条线的起点比终点离仓库近', () => {
  for (const r of ROUTES) { const { start, end } = lineEnds(r); expect(km(start, DEPOT)).toBeLessThan(km(end, DEPOT)); }
});

test('均分：每人差不多，同一栋楼不拆开', () => {
  const pts = [...Array(60)].map((_, i) => ({ lat: 45.3 + (i % 8) / 100, lng: -75.7 + Math.floor(i / 8) / 100 }));
  const tower = Array(40).fill(0).map(() => ({ lat: 45.35, lng: -75.66 }));
  const parts = splitBalanced([...pts, ...tower], 3);
  expect(parts.reduce((s, p) => s + p.length, 0)).toBe(100);
  expect(parts.filter(p => p.some(o => tower.includes(o as never))).length).toBe(1);
  const spread = splitBalanced(orders.filter(o => o.route === '33014'), 4).map(p => p.length);
  expect(Math.max(...spread) - Math.min(...spread)).toBeLessThan(25);
});

test('全在一个地址也不会死循环，只给一个人', () => {
  const one = [...Array(30)].map((_, i) => ({ id: `x${i}`, lat: 45.28, lng: -75.74, route: '33014' }));
  const plan = buildPlan(base({ orders: one, settings: every('balanced') }));
  expect(plan.routes.find(r => r.route === '33014')!.units.length).toBe(1);
});

test('同一条线同一个司机的两段并成一个区', () => {
  const r = buildPlan(base()).routes.find(x => x.route === '33055')!;
  const u = r.units.find(x => x.driverId === '18942')!;
  expect(u.label).toBe('55-3+4');
  expect(r.units.length).toBe(3);
});

test('跨线重复的司机、休息、不在名册都有提醒', () => {
  const plan = buildPlan(base({ off: ['19492'] }));
  expect(plan.crossRoute.map(c => c.driverId)).toContain('15165');
  const subs = plan.routes.flatMap(r => r.subs);
  expect(subs.find(s => s.key === '33011-2-1')!.warnings[0]).toContain('休息');
  expect(subs.find(s => s.key === '33014-4-4')!.warnings[0]).toContain('27862');
});

test('Hold 建议按门槛给', () => {
  expect(holdSuggestions(buildPlan(base())).map(h => h.label)).toEqual(['Brockville', 'Renfrew', 'Perth', '55-3 + 55-4']);
});

test('没有路线号时按坐标归线，结果和有路线号基本一致', () => {
  const plan = buildPlan(base({ orders: orders.map(({ route, ...o }) => o) }));
  const byId = new Map(orders.map(o => [o.id, o.route]));
  const wrong = plan.routes.flatMap(r => r.orders.filter(o => byId.get(o.id) !== r.route)).length;
  expect(wrong / orders.length).toBeLessThan(0.02);
});

describe('导入', () => {
  test('中文表头、列顺序随意、经纬度颠倒也能认', () => {
    const r = parseText('客户单号\t跟踪单号\t路线号\t经度\t纬度\nA\tNB1\t33014 Barrhaven\t-75.74\t45.28\nB\tNB2\t\t45.35\t-75.93');
    expect(r.orders).toEqual([{ id: 'NB1', lat: 45.28, lng: -75.74, route: '33014' }, { id: 'NB2', lat: 45.35, lng: -75.93 }]);
  });
  test('合在一列的坐标，逗号分隔带引号', () => {
    expect(parseText('Tracking No,坐标\nT1,"45.28,-75.74"').orders[0]).toMatchObject({ lat: 45.28, lng: -75.74 });
  });
  test('只有邮编时用中心点并标记，定位不了的报出来', () => {
    const r = parseText('tno,zipcode\nT1,K1G 5T4\nT2,X0X 0X0', { K1G: '5T41384423915' });
    expect(r.orders).toEqual([{ id: 'T1', lat: 45.3844, lng: -75.6085, approx: true }]);
    expect(r.skipped).toBe(1);
  });
  test('没有能用的列就说清楚', () => { expect(() => parseText('a,b\n1,2')).toThrow('没找到坐标或邮编列'); });
});

test('预设模板 53 条，路线号不重复，多边形一一对应', () => {
  const p = presets(DEFAULT_MAPPING);
  const n = Object.values(DEFAULT_SPLITS).reduce((a, b) => a + b, 0);
  expect(p.length).toBe(n);
  expect(new Set(p.map(x => x.route)).size).toBe(n);
  expect(p.every(x => /^4\d\.\d+,-7\d\.\d+$/.test(x.start) && x.driverId)).toBe(true);
  expect(JSON.parse(subZonesGeojson()).features.map((f: any) => f.properties.route_id)).toEqual(p.map(x => x.route));
  expect(Object.keys(TEMPLATES).length).toBe(25);
});

test('群消息格式和旧工具一致', () => {
  const m = teamMessage(buildPlan(base({ settings: set('33055', { hold: [0] }) })), 'Chris', DEFAULT_DRIVERS, '12/23/2026', 'OSUB-1');
  expect(m).toContain('*CHRIS* | 12/23/2026 | OSUB-1');
  expect(m).toContain('📍 *8250*');
  expect(m).toContain('• 30913 @ 06:00 AM (#33050-2) [Arnprior] [135]');
  expect(m).toContain('We are holding 33055-1');
});
