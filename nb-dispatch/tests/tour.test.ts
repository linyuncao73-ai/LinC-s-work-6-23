import { describe, expect, it } from 'vitest';
import raw from '../helper/tour.js?raw';

const T = new Function(`${raw}; return NBTour`)(), HUB = { x: -75.60588, y: 45.3845 }, km = (a: any, b: any) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
/** 一片方格街道，左下角 x、y，宽 w 公里、高 h 公里 */
const town = (n: number, x: number, y: number, w = 4, h = 3) => Array.from({ length: n }, () => ({ x: x + (rnd() * w) / 78.3, y: y + (rnd() * h) / 111.2 })), road = (pts: any[]) => (i: number, j: number) => ((Math.abs(pts[i].x - pts[j].x) * 78.3 + Math.abs(pts[i].y - pts[j].y) * 111.2) / 30) * 3600;
const len = (q: number[], sec: any) => q.slice(1).reduce((t, v, i) => t + sec(q[i], v), 0);
/** NB 的「深度优先」：每次挑最近的 */
const greedy = (pts: any[], sec: any, s: number) => { const left = new Set(pts.map((_, i) => i)), q = [s]; left.delete(s); while (left.size) { const u = q[q.length - 1], m = [...left].reduce((a, b) => (sec(u, b) < sec(u, a) ? b : a)); q.push(m); left.delete(m); } return q; };

describe('书签：一个区里先送哪单', () => {
  it('从离仓库最近的一单开始，到离它最远的一单结束，一单不多一单不少', () => {
    for (const n of [3, 5, 13, 60, 150]) {
      const pts = town(n, -75.8, 45.25), q = T.tour(pts, road(pts)), first = pts.reduce((a, b) => (km(b, HUB) < km(a, HUB) ? b : a)), last = pts.reduce((a, b) => (km(b, first) > km(a, first) ? b : a));
      expect([...q].sort((a, b) => a - b), String(n)).toEqual(pts.map((_, i) => i)); expect(pts[q[0]]).toBe(first); expect(pts[q[n - 1]]).toBe(last);
    }
    for (const n of [0, 1, 2]) expect([...T.tour(town(n, -75.8, 45.25), () => 1)].sort()).toEqual(Array.from({ length: n }, (_, i) => i));
  });
  it('整条线的起点终点，就是 1 区的头一单和最后一区的最后一单', () => {
    const a = town(40, -75.75, 45.28), b = town(40, -75.8, 45.24), pts = [...a, ...b], zone = pts.map((_, i) => (i < 40 ? 1 : 2)), q = T.lineUp(pts, road(pts), zone, 2), [s, e] = T.ends(pts, zone, 2);
    expect(s).toEqual([pts[q[0]].y, pts[q[0]].x]); expect(e).toEqual([pts[q[79]].y, pts[q[79]].x]); expect(T.ends([a[0]], [1], 1)).toEqual([[a[0].y, a[0].x], [a[0].y, a[0].x]]);
  });
  it('比每次挑最近的短；挨着的单，号也挨着；1 号旁边没有后半段的号', () => {
    let mine = 0, theirs = 0, mix = 0, was = 0; const far = (pts: any[], q: number[]) => q.filter((a, i) => q.some((b, j) => Math.abs(i - j) > 20 && km(pts[a], pts[b]) < 0.25)).length;
    for (let r = 0; r < 6; r++) { const pts = town(150, -75.8, 45.25), sec = road(pts), q = T.tour(pts, sec), g = greedy(pts, sec, q[0]); mine += len(q, sec); theirs += len(g, sec); mix += far(pts, q); was += far(pts, g); expect(q.slice(75).filter((i: number) => km(pts[i], pts[q[0]]) < 0.3)).toEqual([]); }
    expect(mine).toBeLessThan(theirs * 0.95); expect(mix).toBeLessThan(was);
  });
  it('同样的单排两次一样；两单在同一个地方也行；位置可疑的不拿来当头尾', () => {
    const pts = [...town(40, -75.8, 45.25), { x: -75.6059, y: 45.3845 }, { x: -76.9, y: 44.2 }], sec = road(pts); pts[3] = { ...pts[4] };
    expect(T.tour(pts, sec)).toEqual(T.tour(pts, sec)); expect(T.tour(pts, sec)[0]).toBe(40);
    const q = T.tour(pts, sec, (i: number) => i < 40); expect(q[0]).toBeLessThan(40); expect(q[41]).toBeLessThan(40); expect(new Set(q).size).toBe(42);
  });
  it('整条线：1 区排完才到 2 区', () => {
    const pts = [...town(30, -75.8, 45.25), ...town(40, -75.9, 45.2)], zone = pts.map((_, i) => (i % 2) + 1), q = T.lineUp(pts, road(pts), zone, 2); expect(q).toHaveLength(70); expect(q.map((i: number) => zone[i])).toEqual([...Array(35).fill(1), ...Array(35).fill(2)]);
    expect(T.spent([0, 1, 2, 3], [1, 2, 1, 2], (a: number, b: number) => a * 10 + b)).toBe(2 + 13);
  });
  it('卡片上的里程、时间照 NB 的算法：起点到第一单、最后一单到终点都算，跳距只算单和单之间', () => {
    const pts = [{ x: -75.7, y: 45.3 }, { x: -75.7, y: 45.31 }, { x: -75.7, y: 45.32 }], N = 5, dis = new Float32Array(25), dur = new Float32Array(25); const put = (a: number, b: number, d: number, t: number) => { dis[a * N + b] = d; dur[a * N + b] = t; };
    put(3, 0, 500, 60); put(0, 1, 1000, 100); put(1, 2, 3000, NaN); put(2, 4, 700, 50);
    expect(T.measure([0, 1, 2], pts, { x: -75.7, y: 45.29 }, { x: -75.7, y: 45.33 }, dis, dur)).toEqual({ totalDistance: 5200, totalDurationSeconds: 210, avgJumpDist: 2000, maxJumpDist: 3000, longReturns: 0, spatialContinuity: 0.5, directionMonotonicity: 1 });
    expect(T.measure([2, 1, 0], pts, { x: -75.7, y: 45.29 }, { x: -75.7, y: 45.33 }, dis, dur).directionMonotonicity).toBe(-1);
  });
});
