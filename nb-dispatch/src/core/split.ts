import { TEMPLATES } from './config';
import { DEPOT, distToRings, km, type Box, type LatLng } from './geo';

export interface Pt { lat: number; lng: number }

/** 按固定模板分：每单进它所在的子区，落在缝里的进最近的子区 */
export function splitByTemplate<T extends Pt>(orders: T[], name: string): T[][] {
  const subs = TEMPLATES[name];
  const out: T[][] = subs.map(() => []);
  for (const o of orders) {
    let best = 0, bd = Infinity;
    for (let i = 0; i < subs.length && bd > 0; i++) {
      const d = distToRings(o.lat, o.lng, subs[i].rings);
      if (d < bd) { bd = d; best = i; }
    }
    out[best].push(o);
  }
  return out;
}

const halfPerimeter = (os: Pt[]) => {
  if (!os.length) return 0;
  const b = bounds(os);
  return km([b.s, b.w], [b.n, b.w]) + km([b.s, b.w], [b.s, b.e]);
};

/**
 * 按单量均分：一刀一刀横切或竖切，每个人正好是一个方框。
 * 刀口落在目标位置附近最宽的空隙里，这样在 NB 上手拖方框不容易拖偏。
 */
export function splitBalanced<T extends Pt>(orders: T[], k: number): T[][] {
  return cut(orders, k).parts;
}

function cut<T extends Pt>(orders: T[], k: number): { parts: T[][]; cost: number } {
  if (k <= 1 || orders.length < 2) {
    const parts: T[][] = [orders];
    while (parts.length < k) parts.push([]);
    return { parts, cost: halfPerimeter(orders) };
  }
  let best: { parts: T[][]; cost: number } | null = null;
  const per = orders.length / k;
  const slack = Math.max(1, Math.round(per * 0.08));
  for (const axis of ['lat', 'lng'] as const) {
    const s = [...orders].sort((a, b) => a[axis] - b[axis]);
    for (const ka of new Set([Math.floor(k / 2), Math.ceil(k / 2)])) {
      const target = Math.round(per * ka);
      let at = -1, gap = 0;
      // 同一坐标（同一栋楼）的单 gap 为 0，不会被切开；附近全是同一点时放宽窗口
      for (let w = slack; at < 0 && w < s.length * 2; w *= 2) {
        for (let i = Math.max(1, target - w); i <= Math.min(s.length - 1, target + w); i++) {
          const g = s[i][axis] - s[i - 1][axis];
          if (g > gap) { gap = g; at = i; }
        }
      }
      if (at < 0) continue;
      const a = cut(s.slice(0, at), ka), b = cut(s.slice(at), k - ka);
      const cost = a.cost + b.cost;
      if (!best || cost < best.cost) best = { parts: [...a.parts, ...b.parts], cost };
    }
  }
  if (best) return best;
  const parts: T[][] = [orders];
  while (parts.length < k) parts.push([]);
  return { parts, cost: halfPerimeter(orders) };
}

/** 从仓库出来就近开始，一路往外送：最近的单是起点，最远的是终点 */
export function startEnd(orders: Pt[]): { start: LatLng; end: LatLng } | null {
  if (!orders.length) return null;
  const s = [...orders].sort((a, b) => km([a.lat, a.lng], DEPOT) - km([b.lat, b.lng], DEPOT));
  const r = (o: Pt): LatLng => [+o.lat.toFixed(5), +o.lng.toFixed(5)];
  return { start: r(s[0]), end: r(s[s.length - 1]) };
}

export function bounds(os: Pt[]): Box {
  const b: Box = { s: 90, w: 180, n: -90, e: -180 };
  for (const o of os) {
    if (o.lat < b.s) b.s = o.lat; if (o.lat > b.n) b.n = o.lat;
    if (o.lng < b.w) b.w = o.lng; if (o.lng > b.e) b.e = o.lng;
  }
  return b;
}

/** 把新切出来的组和固定子区配对，让每个司机尽量留在自己熟的那片 */
export function matchToTemplate<T extends Pt>(parts: T[][], template: T[][]): number[] {
  const n = parts.length;
  const overlap = parts.map(p => { const s = new Set(p); return template.map(t => t.reduce((c, o) => c + +s.has(o), 0)); });
  let best: number[] = parts.map((_, i) => i), score = -1;
  const rec = (i: number, used: number, acc: number[], sum: number) => {
    if (i === n) { if (sum > score) { score = sum; best = [...acc]; } return; }
    for (let j = 0; j < n; j++) if (!(used & (1 << j))) rec(i + 1, used | (1 << j), [...acc, j], sum + (overlap[i][j] ?? 0));
  };
  if (n <= 7) rec(0, 0, [], 0);
  return best;
}
