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

const has = (b: Box, p: Pt) => p.lat >= b.s && p.lat <= b.n && p.lng >= b.w && p.lng <= b.e;
const grow = (b: Box, p: Pt): Box => ({ s: Math.min(b.s, p.lat), n: Math.max(b.n, p.lat), w: Math.min(b.w, p.lng), e: Math.max(b.e, p.lng) });

/**
 * 用尽量少的方框圈住 want，不碰到 avoid。
 * NB 里再次框住已选中的单会变成反选，所以方框之间也不能共用订单。
 */
export function coverBoxes(want: Pt[], avoid: Pt[]): Box[] {
  const boxes: Box[] = [];
  let left = want, blocked = avoid;
  while (left.length) {
    if (!blocked.some(p => has(bounds(left), p))) { boxes.push(bounds(left)); break; }
    let best: Box | null = null, hit = 0;
    const step = Math.max(1, Math.floor(left.length / 24));
    for (let s = 0; s < left.length; s += step) {
      let b: Box = { s: left[s].lat, n: left[s].lat, w: left[s].lng, e: left[s].lng };
      const near = [...left].sort((p, q) => Math.max(Math.abs(p.lat - left[s].lat), Math.abs(p.lng - left[s].lng) * 0.7)
        - Math.max(Math.abs(q.lat - left[s].lat), Math.abs(q.lng - left[s].lng) * 0.7));
      for (const p of near) {
        if (has(b, p)) continue;
        const g = grow(b, p);
        if (!blocked.some(q => has(g, q))) b = g;
      }
      const n = left.reduce((c, p) => c + +has(b, p), 0);
      if (n > hit) { hit = n; best = b; }
    }
    const done = left.filter(p => has(best!, p));
    if (!done.length) { // 同一坐标分给了两个人，方框分不开，交给人工
      boxes.push(bounds(left)); break;
    }
    boxes.push(best!);
    blocked = [...blocked, ...done];
    left = left.filter(p => !has(best!, p));
  }
  return boxes;
}

/** 把方框往空白处放宽到和邻居的正中间，最多约 1 公里，手拖时有余量 */
function loosen(b: Box, avoid: Pt[]): Box {
  const r = { ...b };
  const M = 0.009, W = 0.013;
  const inLng = (p: Pt) => p.lng >= r.w && p.lng <= r.e, inLat = (p: Pt) => p.lat >= r.s && p.lat <= r.n;
  // 横向先放宽，再按放宽后的宽度放纵向，角上的单才不会被带进来
  const near = (ds: number[], cap: number) => Math.min(cap, ...ds.filter(d => d > 0).map(d => d / 2));
  const e = near(avoid.filter(inLat).map(p => p.lng - b.e), W), w = near(avoid.filter(inLat).map(p => b.w - p.lng), W);
  r.e += e; r.w -= w;
  const n = near(avoid.filter(inLng).map(p => p.lat - b.n), M), s = near(avoid.filter(inLng).map(p => b.s - p.lat), M);
  r.n += n; r.s -= s;
  return r;
}

export interface PeelStep { index: number; boxes: Box[] }

/**
 * 框选顺序。进了虚拟号的单 NB 就不会再框到，所以先圈哪个人会影响总框数，
 * 这里把所有先后顺序都算一遍取最少的。stay 是今天押着不派的单，任何框都不能碰到。
 */
export function peel(groups: Pt[][], stay: Pt[] = []): PeelStep[] {
  const steps = order(groups, stay);
  return steps.map(({ index, boxes }, i) => {
    const later = [...stay, ...steps.slice(i + 1).flatMap(s => groups[s.index])];
    return {
      index,
      boxes: boxes.map(b => loosen(b, [...later, ...groups[index].filter(p => !has(b, p))])),
    };
  });
}

function order(groups: Pt[][], stay: Pt[]): PeelStep[] {
  const live = groups.map((g, i) => ({ g, i })).filter(x => x.g.length);
  const k = live.length;
  if (k > 8) return live.map(({ i, g }, j) => ({ index: i, boxes: coverBoxes(g, [...stay, ...live.slice(j + 1).flatMap(x => x.g)]) }));
  const full = (1 << k) - 1;
  const memo = new Map<number, { cost: number; steps: PeelStep[] }>([[0, { cost: 0, steps: [] }]]);
  const solve = (mask: number): { cost: number; steps: PeelStep[] } => {
    const m = memo.get(mask);
    if (m) return m;
    let best: { cost: number; steps: PeelStep[] } | null = null;
    for (let j = 0; j < k; j++) if (mask & (1 << j)) {
      const rest = mask & ~(1 << j);
      const boxes = coverBoxes(live[j].g, [...stay, ...live.filter((_, x) => rest & (1 << x)).flatMap(x => x.g)]);
      const sub = solve(rest);
      const cost = boxes.length + sub.cost;
      if (!best || cost < best.cost) best = { cost, steps: [{ index: live[j].i, boxes }, ...sub.steps] };
    }
    memo.set(mask, best!);
    return best!;
  };
  return solve(full).steps;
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
