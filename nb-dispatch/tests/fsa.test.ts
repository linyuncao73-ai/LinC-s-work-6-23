import { describe, expect, it } from 'vitest';
import postal from '../public/postal-yow.json';
import table from '../scripts/fsa/table.json';
import { LINES, ROUTE_RINGS, TEMPLATES } from '../src/core/config';
import { inRing } from '../src/core/geo';
import { ZONE_NAMES, DEFAULT_SPLIT_COUNTS } from '../src/types';

const T = table as Record<string, string[]>, P = postal as Record<string, string>;
const pts = (f: string) => { const s = P[f], out: [number, number][] = []; for (let i = 0; i < s.length; i += 13) out.push([-78 + +s.slice(i + 8, i + 13) / 1e4, 44 + +s.slice(i + 3, i + 8) / 1e4]); return out; };
const within = (p: [number, number], line: string) => ROUTE_RINGS[line].some(r => inRing(p[1], p[0], r));

describe('按邮编的分区', () => {
  it('一个邮编只归一条线，每个邮编都查得到位置', () => { const all = Object.values(T).flat(); expect(new Set(all).size).toBe(all.length); expect(all.filter(f => !P[f])).toEqual([]); });
  // 邮编库里有几个点本来就标错地方（多在市中心），所以不要求全部。K1A 是政府专用，楼散在全城；K1P 有 54 个被标到 Kanata 去了
  it('每个邮编的点都在自己那条线的范围里，几乎不落到别的线', () => {
    for (const [line, fs] of Object.entries(T)) for (const f of fs) {
      const all = pts(f), others = Object.keys(ROUTE_RINGS).filter(l => l !== line);
      expect(all.filter(p => within(p, line)).length / all.length, `${f} 在 ${line}`).toBeGreaterThan(/^K1[AP]$/.test(f) ? 0.6 : 0.9);
      expect(all.filter(p => !within(p, line) && others.some(l => within(p, l))).length / all.length, `${f} 落到别的线`).toBeLessThan(/^K1[AP]$/.test(f) ? 0.4 : 0.06);
    }
  });
  it('每种分法：每段占比不离谱，起点在 1 区、终点在最后一区，每区有不同的名字', () => {
    for (const line of Object.keys(T)) for (const k of [2, 3, 4]) {
      const key = `${line}-${k}`, z = TEMPLATES[key], l = LINES[key];
      expect(z, key).toHaveLength(k); expect(l.share.reduce((a, b) => a + b, 0), key).toBeCloseTo(1, 1);
      for (const s of l.share) { expect(s * k, key).toBeGreaterThan(0.75); expect(s * k, key).toBeLessThan(1.25); }
      const at = (p: number[]) => z.findIndex(t => t.rings.some(r => inRing(p[0], p[1], r)));
      expect([at(l.start as unknown as number[]), at(l.end as unknown as number[])], key).toEqual([0, k - 1]);
      const names = z.map((_, i) => ZONE_NAMES[`${key}-${i + 1}`] || ZONE_NAMES[`${line}-${i + 1}`]); expect(names.every(Boolean), key).toBe(true); expect(new Set(names).size, key).toBe(k);
    }
    for (const line of Object.keys(T)) expect(LINES[`${line}-${DEFAULT_SPLIT_COUNTS[line]}`], line).toBeTruthy();
  });
});
