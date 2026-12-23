import { DEFAULT_SPLIT_COUNTS, DriverRegistry, RouteData, SCAN_ID_MAP, ZONE_NAMES, getDefaultTimeSlot, PLACEHOLDER_MAPPING } from '../types';
import { LINES } from './config';

/**
 * NB 的规则：一条线从起点到终点排成一串号（1、2、3…），再按号段切给司机。
 * 这里负责两件事：每个人拿多少单、号段怎么接，才最贴近原来的分区。
 */

export const baseOf = (routeNum: string) => routeNum.split('-')[0].trim();
/** "33014-4-2.1" → { base, k: 4, zone: 2, cut: 1 }；手工加的 "33014-2" 没有 k */
export function parseRouteNum(routeNum: string) {
  const m = routeNum.trim().match(/^(\d{5})(?:-(\d+))?(?:-(\d+))?(?:\.(\d+))?/);
  if (!m) return null;
  const three = m[3] !== undefined;
  return { base: m[1], k: three ? +m[2] : undefined, zone: three ? +m[3] : +(m[2] ?? 1), cut: +(m[4] ?? 0) };
}

export function lineInfo(base: string, rows: RouteData[]) {
  const ps = rows.map(r => parseRouteNum(r.routeNum)).filter(Boolean);
  const k = ps.find(p => p!.k)?.k ?? new Set(ps.map(p => p!.zone)).size;
  return { k, info: LINES[`${base}-${k}`] };
}

/** 一条线的行，按 NB 从起点到终点的次序排。剪给中介的 .1 紧跟在原来那段后面 */
export function sequenceRows(base: string, rows: RouteData[]): RouteData[] {
  const { info } = lineInfo(base, rows);
  const rank = (r: RouteData): [number, number] => {
    const p = parseRouteNum(r.routeNum);
    if (!p) return [999, 0];
    const at = info ? info.order.indexOf(p.zone) : p.zone;
    return [at < 0 ? 900 + p.zone : at, p.cut];
  };
  return rows.map((r, i) => ({ r, i, k: rank(r) })).sort((a, b) => a.k[0] - b.k[0] || a.k[1] - b.k[1] || a.i - b.i).map(x => x.r);
}

export interface Ranged { row: RouteData; start: number; end: number }
export interface Line { base: string; rows: Ranged[]; total: number }

/** 整张表按线分组，算好每行的号段 */
export function buildLines(routes: RouteData[]): Line[] {
  const map: Record<string, RouteData[]> = {};
  for (const r of routes) (map[baseOf(r.routeNum)] ??= []).push(r);
  return Object.keys(map).sort().map(base => {
    let at = 1;
    const rows = sequenceRows(base, map[base]).map(row => {
      const n = Number(row.orderVolume) || 0, start = at;
      at += n;
      return { row, start, end: at - 1 };
    });
    return { base, rows, total: at - 1 };
  });
}

export const rangeText = (r: { start: number; end: number }) => (r.end < r.start ? '0' : `${r.start}-${r.end}`);
export function rangeMap(routes: RouteData[]): Record<string, string> {
  return Object.fromEntries(buildLines(routes).flatMap(l => l.rows.map(r => [r.row.id, rangeText(r)])));
}

/** NB 里的一个「区域」。号段挨着、司机又相同的几行合成一个，少切一刀 */
export interface Segment { driverId: string; hold: boolean; start: number; end: number; count: number; rows: RouteData[] }
export function segments(line: Line): Segment[] {
  const out: Segment[] = [];
  for (const { row, start, end } of line.rows) {
    if (end < start) continue;
    const last = out[out.length - 1];
    const id = row.driverId || '', hold = !!row.isHold;
    if (last && ((hold && last.hold) || (!hold && !last.hold && id && last.driverId === id))) {
      last.end = end; last.count += end - start + 1; last.rows.push(row);
    } else out.push({ driverId: id, hold, start, end, count: end - start + 1, rows: [row] });
  }
  return out;
}
/** 每段差不超过 1 单 = NB「自动划分」点一下就能切出来 */
export const isEven = (s: Segment[]) => s.length > 0 && Math.max(...s.map(x => x.count)) - Math.min(...s.map(x => x.count)) <= 1;

/** 按权重把 total 拆成整数，加起来一定等于 total */
export function allot(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const w = sum > 0 ? weights.map(x => x / sum) : weights.map(() => 1 / weights.length);
  const raw = w.map(x => x * total), out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1])) if (left-- > 0) out[i]++;
  return out;
}

/** 均分时，多出来的那一单放在前面的段 */
export function evenVolumes(line: Line): Record<string, number> {
  const parts = allot(line.total, line.rows.map(() => 1));
  return Object.fromEntries(line.rows.map((r, i) => [r.row.id, parts[i]]));
}
/** 恢复成按原区比例。有剪出去的段时不动，避免把谈好的数改掉 */
export function shareVolumes(line: Line, learned: Record<string, number[]> = {}): Record<string, number> | null {
  const { k, info } = lineInfo(line.base, line.rows.map(r => r.row));
  const share = learned[`${line.base}-${k}`] ?? info?.share;
  const zones = line.rows.map(r => parseRouteNum(r.row.routeNum));
  if (!share || line.rows.length !== k || zones.some(z => !z || z.cut || !share[z.zone - 1])) return null;
  const parts = allot(line.total, zones.map(z => share[z!.zone - 1]));
  return Object.fromEntries(line.rows.map((r, i) => [r.row.id, parts[i]]));
}

export interface LineInput { total: number; k: number }
export type Totals = Record<string, LineInput>;
export const defaultK = (base: string) => DEFAULT_SPLIT_COUNTS[base] ?? 1;

/**
 * 每条线总单数 + 几个人 → 排班表。
 * exact：从订单坐标数出来的每区单数，优先用；learned：上次从旧系统粘贴学到的比例。
 */
export function buildFromTotals(totals: Totals, date: string, learned: Record<string, number[]> = {}, exact: Record<string, number[]> = {}): RouteData[] {
  const out: RouteData[] = [];
  for (const base of Object.keys(totals).sort()) {
    const { total, k } = totals[base];
    if (!(total > 0) || k < 1) continue;
    const name = `${base}-${k}`, info = LINES[name];
    let vols: number[];
    const ex = exact[name];
    if (ex && ex.reduce((a, b) => a + b, 0) === total) vols = ex;
    else if (info && !info.even) vols = allot(total, learned[name] ?? info.share);
    else {
      const order = info?.order ?? Array.from({ length: k }, (_, i) => i + 1);
      const parts = allot(total, order.map(() => 1));
      vols = []; order.forEach((z, i) => { vols[z - 1] = parts[i]; });
    }
    vols.forEach((orderVolume, i) => {
      const routeNum = `${name}-${i + 1}`;
      out.push({
        id: `NB-${routeNum}`, routeNum, orderVolume, driver: 'Unassigned', driverName: 'Unassigned', driverGroup: 'Unassigned',
        // 占位号，交给 Auto-Assign 换成默认司机；没有默认司机就留空
        driverId: PLACEHOLDER_MAPPING[routeNum] ? routeNum : '',
        routeLocation: ZONE_NAMES[routeNum] || (k === 1 ? ZONE_NAMES[base] : ZONE_NAMES[`${base}-${i + 1}`]) || '',
        timeSlot: getDefaultTimeSlot(base, date), scanId: SCAN_ID_MAP[base] || '',
      });
    });
  }
  return out;
}

/** 旧系统的表带着每个子区的真实单数，记下来当作以后切段的比例 */
export function learnShares(routes: RouteData[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const l of buildLines(routes)) {
    const { k } = lineInfo(l.base, l.rows.map(r => r.row));
    const v: number[] = [];
    for (const { row } of l.rows) {
      const p = parseRouteNum(row.routeNum);
      if (p?.k) v[p.zone - 1] = (v[p.zone - 1] ?? 0) + row.orderVolume;
    }
    if (l.total >= 30 && v.length === k && LINES[`${l.base}-${k}`] && [...v].every(x => x > 0)) out[`${l.base}-${k}`] = v.map(x => +(x / l.total).toFixed(3));
  }
  return out;
}

const SCANS = new Set(Object.values(SCAN_ID_MAP));
/**
 * 从任意粘贴的表里认出「线号 + 单数」。认不准没关系，导入前有一屏可以改。
 * 支持整张表、一行一条的「33011 92」、简写「11 92」。
 */
export function parseLineTotals(text: string): Record<string, number> {
  const t = text.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\r/g, '');
  const known = Object.keys(SCAN_ID_MAP);
  const out: Record<string, number> = {};
  const hits = [...t.matchAll(/(?<![\d-])(33\d{3})(?![\d-])/g)].filter(m => known.includes(m[1]));
  const seen = new Set<string>();
  hits.forEach((m, i) => {
    const chunk = t.slice(m.index! + 5, hits[i + 1]?.index ?? t.length).trim();
    const key = `${m[1]}|${chunk.replace(/\s+/g, ' ')}`;
    if (seen.has(key)) return; // 同一行粘了两次
    seen.add(key);
    const num = (s?: string) => (s ? parseInt(s.replace(/,/g, '')) : NaN);
    let n = num(chunk.match(/(?:订单总?数|总?单量|总单数|件数|货量|total)\s*[:：]?\s*(\d[\d,]*)/i)?.[1]);
    if (isNaN(n)) n = num(chunk.match(/(\d[\d,]*)\s*[单件票](?!号)/)?.[1]);
    if (isNaN(n)) {
      const c = [...chunk.matchAll(/(?<![\w.:/-])(\d{1,3}(?:,\d{3})+|\d{1,4})(?![\w.:/%-])/g)].map(x => x[1]).filter(x => !SCANS.has(x)).map(num).filter(x => x <= 3000);
      if (c.length) n = Math.max(...c);
    }
    if (!isNaN(n)) out[m[1]] = (out[m[1]] ?? 0) + n;
  });
  if (!hits.length) for (const l of t.split('\n')) {
    const m = l.match(/^\s*(\d{2})\s*[号线]*\s*[\s:：,=xX×-]\s*(\d{1,4})\s*[单件票]?\s*$/);
    if (m && known.includes(`330${m[1]}`)) out[`330${m[1]}`] = (out[`330${m[1]}`] ?? 0) + +m[2];
  }
  return out;
}

/** 截图导入时只读到总数的线（没有子区）→ 当作总数处理 */
export function totalsOnly(routes: RouteData[]): Record<string, number> | null {
  if (!routes.length || routes.some(r => r.routeNum.includes('-'))) return null;
  const out: Record<string, number> = {};
  for (const r of routes) out[r.routeNum] = (out[r.routeNum] ?? 0) + r.orderVolume;
  return out;
}

/** UniUni 司机号 → NB 司机号。2026-12-23 从 NB 后台的司机列表按姓名对出来的，名册里填了的优先 */
export const NB_IDS: Record<string, string> = {
  '13456': '90006', '6752': '90007', '5528': '90008', '12572': '90009', '14214': '90010', '2566': '90011', '19492': '90012',
  '32108': '90004006',
};
/** 中介在 NB 里的总号，名下司机是总号后面加三位。Parfait 还没建 */
export const NB_TEAMS: Record<string, string> = { Kaneza: '90001', Alawi: '90002', Chris: '90003', Alain: '90004' };

export interface NbId { id: string; /** 用的是中介总号，还没报具体司机 */ team?: boolean }
/**
 * NB 里该填的司机号。找不到就返回空，绝不拿 UniUni 号顶替：
 * 两边号码会撞，比如 20060、20061 在 NB 里是别的城市的司机。
 */
export function nbDriver(id: string, group: string | undefined, reg: DriverRegistry): NbId {
  const own = reg[id]?.nbId || NB_IDS[id] || (/^900\d{2}(\d{3})?$/.test(id) ? id : '');
  if (own) return { id: own };
  const team = NB_TEAMS[reg[id]?.group || group || ''];
  return team ? { id: team, team: true } : { id: '' };
}
