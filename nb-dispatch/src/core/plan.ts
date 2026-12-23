import { BROKER_MIN, DEFAULT_SPLITS, DSPS, DSP_LIMIT, HOLD_RULES, ROUTES, ROUTE_NAMES, ROUTE_RINGS, SUB_NAMES, TEMPLATES, type Driver, type Team } from './config';
import { DEPOT, distToRings, km, type LatLng, type Ring } from './geo';
import { matchToTemplate, splitBalanced, splitByTemplate, startEnd } from './split';

export interface Order { id: string; lat: number; lng: number; route?: string; approx?: boolean }
export type Mode = 'fixed' | 'balanced';
export interface RouteSetting { k: number; mode: Mode; hold: number[]; drivers: Record<number, string> }

export interface Sub {
  key: string; index: number; name: string; orders: Order[]; driverId: string; held: boolean;
  start: LatLng | null; end: LatLng | null; warnings: string[];
}
/** NB 里的一个「区域」= 一个司机。同一条线上同一个司机的几段会并成一个 */
export interface Unit {
  key: string; label: string; route: string; driverId: string; subs: Sub[]; orders: Order[];
  /** 套索照着画的边界；按单量均分时没有固定边界 */
  rings: Ring[];
}
export interface RoutePlan {
  route: string; name: string; orders: Order[]; k: number; mode: Mode; subs: Sub[]; units: Unit[]; uneven: boolean;
  /** 这条线要手工圈几笔。最后一个区不用圈，用「未分组」新建 */
  lassos: number;
}
export interface Plan {
  routes: RoutePlan[]; total: number; dispatched: number; lassos: number;
  shares: { team: Team; count: number; share: number; over: boolean }[];
  crossRoute: { driverId: string; units: string[] }[];
  stray: Order[]; mismatched: { order: Order; actual: string }[];
}

export const hasTemplate = (route: string, k: number) => `${route}-${k}` in TEMPLATES;
export const defaultSetting = (route: string): RouteSetting => ({ k: DEFAULT_SPLITS[route], mode: 'fixed', hold: [], drivers: {} });

/** 给每单定线路：系统给了 330xx 就用它，没有就按坐标落在哪个区 */
export function assignRoutes(orders: Order[]) {
  const byRoute: Record<string, Order[]> = Object.fromEntries(ROUTES.map(r => [r, []]));
  const stray: Order[] = [];
  const mismatched: { order: Order; actual: string }[] = [];
  for (const o of orders) {
    const near = () => {
      let best = '', bd = Infinity;
      for (const r of ROUTES) {
        const d = distToRings(o.lat, o.lng, ROUTE_RINGS[r]);
        if (d < bd) { bd = d; best = r; }
        if (!d) break;
      }
      return { best, bd };
    };
    if (o.route && byRoute[o.route]) {
      byRoute[o.route].push(o);
      if (!o.approx && distToRings(o.lat, o.lng, ROUTE_RINGS[o.route]) > 0.3) mismatched.push({ order: o, actual: near().best });
    } else {
      const { best, bd } = near();
      if (bd <= 1) byRoute[best].push(o); else stray.push(o);
    }
  }
  return { byRoute, stray, mismatched };
}

export interface PlanInput {
  orders: Order[]; settings: Record<string, RouteSetting>; mapping: Record<string, string>;
  drivers: Record<string, Driver>; off: string[];
}

export function buildPlan({ orders, settings, mapping, drivers, off }: PlanInput): Plan {
  const { byRoute, stray, mismatched } = assignRoutes(orders);
  const routes = ROUTES.map(r => planRoute(r, byRoute[r], settings[r] ?? defaultSetting(r), mapping, drivers, off));
  const units = routes.flatMap(r => r.units);
  const dispatched = units.reduce((s, u) => s + u.orders.length, 0);

  const count: Partial<Record<Team, number>> = {};
  for (const u of units) { const t = drivers[u.driverId]?.team ?? 'Unassigned'; count[t] = (count[t] ?? 0) + u.orders.length; }
  const shares = (Object.entries(count) as [Team, number][])
    .map(([team, n]) => ({ team, count: n, share: dispatched ? n / dispatched : 0, over: DSPS.includes(team) && n / dispatched > DSP_LIMIT }))
    .sort((a, b) => b.count - a.count);

  const seen: Record<string, string[]> = {};
  for (const u of units) if (u.driverId) (seen[u.driverId] ??= []).push(u.label);
  const crossRoute = Object.entries(seen).filter(([, l]) => l.length > 1).map(([driverId, l]) => ({ driverId, units: l }));

  return { routes, total: orders.length, dispatched, lassos: routes.reduce((s, r) => s + r.lassos, 0), shares, crossRoute, stray, mismatched };
}

export function planRoute(
  route: string, orders: Order[], setting: RouteSetting, mapping: Record<string, string>, drivers: Record<string, Driver>, off: string[],
): RoutePlan {
  const { k } = setting;
  const tpl = `${route}-${k}`;
  const mode: Mode = k > 1 && hasTemplate(route, k) ? setting.mode : 'balanced';
  let parts: Order[][];
  if (mode === 'fixed') parts = splitByTemplate(orders, tpl);
  else {
    const cut = splitBalanced(orders, k);
    parts = cut;
    if (hasTemplate(route, k) && orders.length) {
      const to = matchToTemplate(cut, splitByTemplate(orders, tpl));
      parts = Array.from({ length: k }, () => []);
      cut.forEach((p, i) => { parts[to[i]] = p; });
    }
  }

  const subs: Sub[] = parts.map((os, i) => {
    const key = `${tpl}-${i + 1}`;
    const auto = startEnd(os);
    const t = mode === 'fixed' ? TEMPLATES[tpl][i] : null;
    const driverId = setting.drivers[i] ?? mapping[key] ?? (k === 1 ? mapping[`${route}-${DEFAULT_SPLITS[route]}-1`] : undefined) ?? '';
    const held = setting.hold.includes(i);
    const w: string[] = [];
    const d = drivers[driverId];
    if (!held && os.length) {
      if (!driverId) w.push('还没派司机');
      else if (!d) w.push(`${driverId} 不在名册里`);
      else {
        if (off.includes(driverId)) w.push(`${d.name} 今天休息`);
        if (d.cap && os.length > d.cap) w.push(`超过上限 ${d.cap}`);
      }
    }
    return { key, index: i, name: SUB_NAMES[key] ?? '', orders: os, driverId, held, start: t?.start ?? auto?.start ?? null, end: t?.end ?? auto?.end ?? null, warnings: w };
  });

  const groups: Sub[][] = [];
  for (const s of subs) {
    if (s.held || !s.orders.length) continue;
    const same = s.driverId && groups.find(g => g[0].driverId === s.driverId);
    if (same) same.push(s); else groups.push([s]);
  }
  const units = groups.map((g): Unit => {
    const nos = g.map(s => s.index + 1).join('+');
    return {
      key: `${tpl}:${nos}`, label: `${route.slice(3)}-${nos}`, route, driverId: g[0].driverId, subs: g, orders: g.flatMap(s => s.orders),
      rings: mode === 'fixed' ? g.flatMap(s => TEMPLATES[tpl][s.index].rings) : [],
    };
  });
  // 边界最曲折的放最后，留给「未分组 → 新建区域」，少画一笔最难的
  const bends = (u: Unit) => u.rings.reduce((n, r) => n + r.length, 0);
  if (units.length > 1) { const hard = units.reduce((a, b) => (bends(b) > bends(a) ? b : a)); units.push(...units.splice(units.indexOf(hard), 1)); }
  const holding = subs.some(s => s.held && s.orders.length);
  const lassos = mode === 'balanced' && !holding ? 0 : units.length - (holding ? 0 : 1);

  const sizes = subs.filter(s => !s.held).map(s => s.orders.length);
  const avg = sizes.reduce((a, b) => a + b, 0) / (sizes.length || 1);
  const uneven = sizes.length > 1 && avg >= 30 && Math.max(...sizes) / avg > 1.3 && Math.max(...sizes) - Math.min(...sizes) > 50;
  return { route, name: ROUTE_NAMES[route], orders, k, mode, subs, units, uneven, lassos: Math.max(0, lassos) };
}

export function holdSuggestions(plan: Plan) {
  const subs = new Map(plan.routes.filter(r => r.mode === 'fixed').flatMap(r => r.subs).map(s => [s.key, s]));
  return HOLD_RULES.flatMap(rule => {
    const hit = rule.subs.map(k => subs.get(k));
    if (hit.some(s => !s || s.held)) return [];
    const n = hit.reduce((c, s) => c + s!.orders.length, 0);
    return n > 0 && n <= rule.max ? [{ ...rule, count: n }] : [];
  });
}

/** 整条线排单用的起终点：离仓库最近的子区起点，最远的子区终点。取自固定模板，每天一样 */
export function lineEnds(route: string): { start: LatLng; end: LatLng } {
  const t = TEMPLATES[`${route}-${DEFAULT_SPLITS[route]}`];
  const pts = t.flatMap(s => [s.start, s.end]).sort((a, b) => km(a, DEPOT) - km(b, DEPOT));
  return { start: pts[0], end: pts[pts.length - 1] };
}

/** NB 里区域改名用：线号 + 司机，换人时一眼能看出是哪一段 */
export const zoneName = (u: Unit, drivers: Record<string, Driver>) => {
  const d = drivers[u.driverId];
  return `${u.label} ${!u.driverId ? '待定' : d?.team === 'Company' ? d.name : u.driverId}`;
};

export const coord = (p: LatLng) => `${p[0]},${p[1]}`;
export { BROKER_MIN };
