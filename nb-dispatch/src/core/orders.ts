import { ROUTES, ROUTE_RINGS, TEMPLATES } from './config';
import { distToRings } from './geo';
import { splitByTemplate } from './split';

export interface Order { id: string; lat: number; lng: number; route?: string; approx?: boolean }

/** 每单归哪条线：表里写了 330xx 就用它，没写就看坐标落在哪个区。1 公里外的算 stray */
export function assignRoutes(orders: Order[]) {
  const byRoute: Record<string, Order[]> = Object.fromEntries(ROUTES.map(r => [r, []]));
  const stray: Order[] = [];
  for (const o of orders) {
    if (o.route && byRoute[o.route]) { byRoute[o.route].push(o); continue; }
    let best = '', bd = Infinity;
    for (const r of ROUTES) {
      const d = distToRings(o.lat, o.lng, ROUTE_RINGS[r]);
      if (d < bd) { bd = d; best = r; }
      if (!d) break;
    }
    if (bd <= 1) byRoute[best].push(o); else stray.push(o);
  }
  return { byRoute, stray };
}

/** 有逐单坐标时，直接数出每个子区多少单，不用按比例估 */
export function countZones(byRoute: Record<string, Order[]>): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const name of Object.keys(TEMPLATES)) {
    const os = byRoute[name.slice(0, 5)];
    if (os?.length) out[name] = splitByTemplate(os, name).map(p => p.length);
  }
  return out;
}
