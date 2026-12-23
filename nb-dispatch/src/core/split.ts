import { TEMPLATES } from './config';
import { distToRings } from './geo';

/** 按固定模板分：每单进它所在的子区，落在缝里的进最近的子区 */
export function splitByTemplate<T extends { lat: number; lng: number }>(orders: T[], name: string): T[][] {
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
