import { ROUTE_RINGS, TEMPLATES } from './config';
import { inRing } from './geo';
import type { Order } from './plan';

/** 示例单量，点是在子区里随机撒的，不是真实地址 */
const COUNTS: Record<string, number[]> = {
  '33011-2': [60, 30], '33012-3': [40, 25, 55], '33014-4': [70, 45, 85, 60], '33015-3': [70, 60, 75], '33017-3': [60, 105, 105],
  '33018-2': [95, 165], '33019-3': [70, 55, 70], '33020-2': [125, 115], '33022-4': [130, 125, 75, 80], '33024-2': [120, 120],
  '33025-2': [105, 40], '33026-3': [80, 90, 95], '33029-3': [85, 95, 60], '33030-4': [35, 65, 80, 85], '33034-3': [110, 105, 75],
  '33045-3': [135, 160, 130], '33050-3': [75, 135, 110], '33055-4': [45, 30, 40, 25],
};

export function demoOrders(): Order[] {
  let seed = 20261222;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const out: Order[] = [];
  for (const [name, ns] of Object.entries(COUNTS)) ns.forEach((n, i) => {
    const ring = [...TEMPLATES[name][i].rings].sort((a, b) => b.length - a.length)[0];
    const xs = ring.map(p => p[0]), ys = ring.map(p => p[1]);
    const [w, e, s, t] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    for (let c = 0; c < n;) {
      const lng = w + rnd() * (e - w), lat = s + rnd() * (t - s);
      if (!inRing(lat, lng, ring) || !ROUTE_RINGS[name.slice(0, 5)].some(r => inRing(lat, lng, r))) continue;
      out.push({ id: `DEMO${String(out.length + 1).padStart(5, '0')}`, lat, lng, route: name.slice(0, 5) }); c++;
    }
  });
  return out;
}
