export type LatLng = [number, number];
/** 环里的点是 [lng, lat]，和 geojson 一致 */
export type Ring = [number, number][];
export interface Box { s: number; w: number; n: number; e: number }

export const DEPOT: LatLng = [45.3845, -75.60588]; // 1400 Ages Dr

const KM_LAT = 111.2;
const KM_LNG = 78.1; // 45.4°N

export const km = (a: LatLng, b: LatLng) => Math.hypot((a[0] - b[0]) * KM_LAT, (a[1] - b[1]) * KM_LNG);

export function inRing(lat: number, lng: number, r: Ring): boolean {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

/** 点到一组环的距离（公里），在里面就是 0 */
export function distToRings(lat: number, lng: number, rings: Ring[]): number {
  let best = Infinity;
  const px = lng * KM_LNG, py = lat * KM_LAT;
  for (const r of rings) {
    if (inRing(lat, lng, r)) return 0;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const ax = r[j][0] * KM_LNG, ay = r[j][1] * KM_LAT;
      const dx = r[i][0] * KM_LNG - ax, dy = r[i][1] * KM_LAT - ay;
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(px - ax - t * dx, py - ay - t * dy));
    }
  }
  return best;
}

export const inBox = (lat: number, lng: number, b: Box) => lat >= b.s && lat <= b.n && lng >= b.w && lng <= b.e;
