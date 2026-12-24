import { describe, expect, it } from 'vitest';
import core from '../helper/core.js?raw';
import plan from '../helper/plan.js?raw';
import zones from '../src/data/zones.json';

type P = { x: number; y: number };
const { A, C } = new Function(`${core}\n${plan}\nreturn { A: NBPlan, C: NBCore };`)();
const T = (zones as unknown as { templates: Record<string, { rings: [number, number][][] }[]> }).templates;
let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const inZone = (key: string, z: number, n: number): P[] => {
  const r = T[key][z].rings.reduce((a, b) => (b.length > a.length ? b : a)), xs = r.map(p => p[0]), ys = r.map(p => p[1]), out: P[] = [];
  while (out.length < n) { const p = { x: Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y: Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys)) }; if (C.inRing(p.x, p.y, r)) out.push(p); }
  return out;
};

describe('自动排线：分区', () => {
  it('匀的时候照分区图', () => {
    const pts = [0, 1, 2].flatMap(z => inZone('33014-3', z, 100)), s = A.split(pts, 3, T['33014-3'], C.inRing);
    expect(s.mode).toBe('map'); const same = pts.filter((_, i) => s.zone[i] === Math.floor(i / 100) + 1).length; expect(same).toBeGreaterThan(290);
  });
  it('一头太多就调匀，一单不少', () => {
    const pts = [...inZone('33014-3', 0, 240), ...inZone('33014-3', 1, 30), ...inZone('33014-3', 2, 30)], s = A.split(pts, 3, T['33014-3'], C.inRing);
    expect(s.mode).toBe('even'); expect(s.counts.reduce((a: number, b: number) => a + b)).toBe(300); expect(Math.min(...s.counts)).toBeGreaterThan(70);
  });
  it('没有分区图也分得出来；整条给一个人不分', () => {
    const pts = inZone('33014-3', 0, 60); expect(Math.min(...A.split(pts, 2, undefined, C.inRing).counts)).toBeGreaterThan(20); expect(A.split(pts, 1, undefined, C.inRing).counts).toEqual([60]);
  });
  it('起点在近仓库那头', () => { const [a, b] = A.ends(inZone('33019-2', 0, 40).concat(inZone('33019-2', 1, 40))), d = (p: number[]) => Math.hypot((p[0] - 45.3845) * 111.2, (p[1] + 75.60588) * 78.3); expect(d(a)).toBeLessThan(d(b)); });
});

describe('自动排线：画框', () => {
  it('每条线每种分法：框里没有别的区的单，盖不住的不到 2%', () => {
    for (const key of Object.keys(T)) {
      const k = T[key].length, pts = T[key].flatMap((_, z) => inZone(key, z, Math.floor(300 / k))), s = A.split(pts, k, T[key], C.inRing);
      const c = { lng: (Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2, lat: (Math.min(...pts.map(p => p.y)) + Math.max(...pts.map(p => p.y))) / 2 };
      const xy: number[][] = pts.map(p => A.pixel(p, { zoom: 11, ...c, left: 0, top: 0, width: 900, height: 640 })); let miss = 0;
      for (let z = 1; z <= k; z++) {
        const other = xy.filter((_, i) => s.zone[i] !== z), g = A.cover(xy.filter((_, i) => s.zone[i] === z), other); miss += g.miss;
        for (const r of g.boxes) expect(other.some(p => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3]), key).toBe(false);
      }
      expect(miss, key).toBeLessThanOrEqual(6);
    }
  });
  it('画的线首尾相接', () => { const p = A.path([10.2, 20.7, 100.1, 60.3]); expect(p[0]).toEqual(p[p.length - 1]); expect(p[0]).toEqual([10, 20]); });
});
