import { describe, expect, it } from 'vitest';
import core from '../helper/core.js?raw';
import plan from '../helper/plan.js?raw';
import zones from '../src/data/zones.json';

type P = { x: number; y: number };
const { A, C } = new Function(`${core}\n${plan}\nreturn { A: NBPlan, C: NBCore };`)();
const { templates: T, routes: R } = zones as unknown as { templates: Record<string, { rings: [number, number][][] }[]>; routes: Record<string, [number, number][][]> };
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
});

describe('自动排线：哪些单先不排', () => {
  type O = { id: string; coord: P | null; address: string; postalCode: string };
  const line = (key: string, n = 25): O[] => T[key].flatMap((_, z) => inZone(key, z, n)).map((coord, i) => ({ id: `n${i}`, coord, address: `${i} Main St`, postalCode: 'K2J 1A1' }));
  const why = (os: O[], rings?: [number, number][][]): string[] => A.odd(os, rings, C.inRing), add = (os: O[], coord: P | null, o: Partial<O> = {}) => [...os, { id: 'x', coord, address: '9 Main St', postalCode: 'K2J 1A1', ...o }];
  it('这条线范围里的单一单都不挑，邮编散得再开也一样', () => { for (const key of Object.keys(T).filter(k => !k.startsWith('33015-')/* 旧分区有一块按邮编归了 14、29、34 */)) expect(why(line(key), R[key.slice(0, 5)]).filter(Boolean), key).toEqual([]); });
  it('测试单、没坐标的单', () => { const os = line('33014-3'); expect(why(add(os, os[0].coord, { address: 'TEST address' }), R['33014']).at(-1)).toBe('test'); expect(why(add(os, null), R['33014']).at(-1)).toBe('none'); });
  it('离同邮编的单 3 公里以上、又在线外面，才算位置不对', () => {
    const os = line('33014-3'), south = Math.min(...os.map(o => o.coord!.y)), x = os[0].coord!.x, wrong = { x, y: south - 0.1 };
    expect(why(add(os, wrong), R['33014']).at(-1)).toBe('far');
    expect(why(add(add(os, wrong), { x: x + 0.0001, y: wrong.y }), R['33014']).slice(-2)).toEqual(['far', 'far']); // 两单标在同一个错地方，也都要挑出来
    expect(why(add(add(os, wrong), { x: x + 0.004, y: wrong.y + 0.002 }), R['33014']).slice(-2)).toEqual(['far', 'far']); // 隔着几百米也一样
    expect(why(add(os, wrong, { postalCode: 'K9Z 1A1' }), R['33014']).at(-1)).toBe('far'); expect(why(add(os, wrong, { postalCode: '' }), R['33014']).at(-1)).toBe('far'); // 同邮编的不够 4 单、没写邮编，就和全线的比
  });
  it('2026-12-30 那晚 33014 的飞单：落在北边 33029，离最近的单 4 公里，要挑出来', () => { const os = line('33014-3', 150); for (const postalCode of ['K2J 1A1', 'K2G 1A1', '']) expect(why(add(os, { x: -75.767, y: 45.324 }, { postalCode }), R['33014']).filter(Boolean), postalCode).toEqual(['far']); });
  it('离这条线 30 公里以上，不用比邮编', () => { const os = line('33014-3'); expect(why(add(os, { x: -75.0, y: 45.3 }, { postalCode: 'K0A 1A1' }), R['33014']).at(-1)).toBe('far'); });
  it('150 公里以外的是定位到外地去了；单子太少看不出线在哪，就只说位置像是错的', () => {
    const os = line('33014-3'), paris = { x: 2.35, y: 48.85 }; expect(why(add(os, { x: -73.6, y: 45.5 }), R['33014']).at(-1)).toBe('away'); expect(why(add(os, paris), R['33014']).filter(Boolean)).toEqual(['away']); expect(why(add(os.slice(0, 8), paris), R['33014']).at(-1)).toBe('far');
  });
  it('没有这条线的范围，就只看 3 公里', () => { const near = inZone('33014-3', 0, 1)[0], os = line('33014-3').map(o => ({ ...o, coord: { x: near.x + rnd() * 0.01, y: near.y + rnd() * 0.01 } })); expect(why(add(os, { x: near.x, y: near.y - 0.1 })).at(-1)).toBe('far'); expect(why(os).filter(Boolean)).toEqual([]); });
});

describe('自动排线：画框', () => {
  it('每条线每种分法：框里没有别的区的单，盖不住的不到 2%', () => {
    seed = 1434595528; // 随机点固定，前面加减测试不影响这里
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
  }, 20_000);
  it('画的线首尾相接', () => { const p = A.path([10.2, 20.7, 100.1, 60.3]); expect(p[0]).toEqual(p[p.length - 1]); expect(p[0]).toEqual([10, 20]); });
});
