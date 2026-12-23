import type { Order } from './orders';

export type PostalIndex = Record<string, string>;
export interface ImportResult { orders: Order[]; skipped: number; approx: number; notes: string[] }

const COL = {
  coord: /经纬度|坐标|coord|lat\W*l(o?ng|on)/i,
  lat: /^(lat|latitude|纬度)$|纬度|\blat\b|latitude/i,
  lng: /^(lng|lon|long|longitude|经度)$|经度|\bl(ng|on)\b|longitude/i,
  zip: /邮编|邮政|zip|postal/i,
  route: /路线|线路|区域|route|zone/i,
  id: /跟踪|运单|单号|tracking|\btno\b|waybill|order/i,
};
const inArea = (lat: number, lng: number) => lat > 44 && lat < 46.6 && lng > -78 && lng < -73.5;

export function postalPoint(zip: string, idx: PostalIndex): [number, number] | null {
  const z = zip.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const s = idx[z.slice(0, 3)];
  if (!s || z.length !== 6) return null;
  for (let i = 0; i < s.length; i += 13) {
    if (s.startsWith(z.slice(3), i)) return [44 + +s.slice(i + 3, i + 8) / 1e4, -78 + +s.slice(i + 8, i + 13) / 1e4];
  }
  return null;
}

/** 认表头取列，不挑列的顺序和名字。没有坐标的单用邮编中心点代替 */
export function parseRows(rows: unknown[][], postal: PostalIndex = {}): ImportResult {
  const text = rows.map(r => r.map(c => String(c ?? '').trim()));
  let head = -1, c: Record<string, number> = {};
  for (let i = 0; i < Math.min(text.length, 15); i++) {
    const row = text[i];
    const find = (re: RegExp, not: number[] = []) => row.findIndex((h, j) => h.length < 40 && !not.includes(j) && re.test(h));
    const coordCol = find(COL.coord);
    const lat = find(COL.lat, [coordCol]), lng = find(COL.lng, [coordCol]);
    const zip = find(COL.zip);
    if (coordCol >= 0 || (lat >= 0 && lng >= 0) || zip >= 0) {
      const track = row.findIndex(h => /跟踪|tracking|\btno\b/i.test(h));
      head = i; c = { coord: coordCol, lat, lng, zip, route: find(COL.route), id: track >= 0 ? track : find(COL.id) };
      break;
    }
  }
  if (head < 0) throw new Error('没找到坐标或邮编列。表头里要有「经度 / 纬度」「经纬度」或「邮编」其中一种。');

  const orders: Order[] = [];
  let skipped = 0, approx = 0;
  text.slice(head + 1).forEach((r, n) => {
    if (!r.some(Boolean)) return;
    let lat = NaN, lng = NaN, isApprox = false;
    if (c.coord >= 0) { const m = r[c.coord]?.match(/(-?\d+\.\d+)\D+?(-?\d+\.\d+)/); if (m) { lat = +m[1]; lng = +m[2]; } }
    else if (c.lat >= 0 && c.lng >= 0) { lat = parseFloat(r[c.lat]); lng = parseFloat(r[c.lng]); }
    if (!inArea(lat, lng) && inArea(lng, lat)) [lat, lng] = [lng, lat];
    if (!inArea(lat, lng) && c.zip >= 0) {
      const p = postalPoint(r[c.zip] ?? '', postal);
      if (p) { [lat, lng] = p; isApprox = true; }
    }
    if (!inArea(lat, lng)) { skipped++; return; }
    if (isApprox) approx++;
    const route = c.route >= 0 ? r[c.route]?.match(/\b330\d\d/)?.[0] : undefined;
    orders.push({ id: (c.id >= 0 && r[c.id]) || `#${n + 1}`, lat, lng, ...(route && { route }), ...(isApprox && { approx: true }) });
  });
  if (!orders.length) throw new Error('表头认出来了，但没有一行能定位到渥太华附近。检查坐标或邮编列有没有内容。');
  const notes: string[] = [];
  if (approx) notes.push(`${approx} 单没有坐标，用邮编中心点代替，边界附近可能分错人`);
  if (skipped) notes.push(`${skipped} 行定位不了，已跳过，要在 NB 里手动处理`);
  if (c.route < 0) notes.push('表里没有路线号，已按坐标归到 18 条线');
  return { orders, skipped, approx, notes };
}

export function parseText(text: string, postal: PostalIndex = {}): ImportResult {
  const lines = text.replace(/\r/g, '').split('\n').filter(l => l.trim());
  const sep = lines[0]?.includes('\t') ? '\t' : ',';
  return parseRows(lines.map(l => sep === '\t' ? l.split('\t') : splitCsv(l)), postal);
}

function splitCsv(line: string): string[] {
  const out: string[] = [''];
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') { if (q && line[i + 1] === '"') { out[out.length - 1] += '"'; i++; } else q = !q; }
    else if (ch === ',' && !q) out.push('');
    else out[out.length - 1] += ch;
  }
  return out;
}
