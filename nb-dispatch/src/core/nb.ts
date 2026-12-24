import { DEFAULT_SPLIT_COUNTS, DriverRegistry, RouteData, SCAN_ID_MAP, ZONE_NAMES, getDefaultTimeSlot, PLACEHOLDER_MAPPING } from '../types';
import { LINES } from './config';

/**
 * NB 的规则：一条线先框成几个区，改名 33014-1NB、33014-2NB…，应用后从 1 区到最后一区连续编号。
 * 所以号段永远按区号 1、2、3 接，和起点在哪头无关。框好之前每区单数只能估，框好后把 NB 的号段填回来。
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

/** 一条线的行，按区号 1、2、3 排，和 NB 的编号一致。剪给中介的 .1 紧跟在原来那段后面 */
export function sequenceRows(rows: RouteData[]): RouteData[] {
  const rank = (r: RouteData): [number, number] => {
    const p = parseRouteNum(r.routeNum);
    return p ? [p.zone, p.cut] : [999, 0];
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
    const rows = sequenceRows(map[base]).map(row => {
      const n = Number(row.orderVolume) || 0, start = at;
      at += n;
      return { row, start, end: at - 1 };
    });
    return { base, rows, total: at - 1 };
  });
}

export const rangeText = (r: { start: number; end: number }) => (r.end < r.start ? '0' : `${r.start}-${r.end}`);

export interface Zone { zone: number; name: string; start: number; end: number; rows: Ranged[] }
/** 一条线的区。剪出去的 .1 还在原来的区里 */
export function zonesOf(line: Line): Zone[] {
  const out: Zone[] = [];
  for (const r of line.rows) {
    const zone = parseRouteNum(r.row.routeNum)?.zone ?? out.length + 1, last = out[out.length - 1];
    if (last?.zone === zone) { last.end = r.end; last.rows.push(r); }
    else out.push({ zone, name: `${line.base}-${zone}NB`, start: r.start, end: r.end, rows: [r] });
  }
  return out;
}
/** 号段是不是照 NB 核对过。只有一个区的线从 1 到最后，不用核对；单数一变就自动失效 */
export function isChecked(line: Line): boolean {
  const zs = zonesOf(line);
  return zs.length <= 1 || zs.every(z => z.rows.every(r => r.row.nbRange === rangeText(z)));
}
/** 给人看的号段：没核对过的前面加 ≈ */
export const rangeLabel = (line: Line, r: Ranged) => (isChecked(line) ? '' : '≈') + rangeText(r);
export function rangeMap(routes: RouteData[]): Record<string, string> {
  return Object.fromEntries(buildLines(routes).flatMap(l => l.rows.map(r => [r.row.id, rangeLabel(l, r)])));
}

export type Patches = Record<string, Partial<RouteData>>;
/** 把 NB 里看到的号段 "1-116, 117-233, 234-349" 填回来。对不上就说明原因，不猜 */
export function applyNbRanges(line: Line, text: string): { patches: Patches; total: number } | { error: string } {
  const zs = zonesOf(line);
  const got = [...text.matchAll(/(\d+)\s*[-–—~]\s*(\d+)/g)].map(m => [+m[1], +m[2]]);
  if (got.length !== zs.length) return { error: `这条线有 ${zs.length} 个区，要填 ${zs.length} 段，现在是 ${got.length} 段` };
  let at = 1;
  for (const [a, b] of got) {
    if (a !== at || b < a) return { error: `号段要从 1 开始连着，${a}-${b} 这里应该从 ${at} 开始` };
    at = b + 1;
  }
  const patches: Patches = {};
  for (const [i, z] of zs.entries()) {
    const [a, b] = got[i], [main, ...cuts] = z.rows, rest = b - a + 1 - cuts.reduce((n, r) => n + r.row.orderVolume, 0);
    if (rest < 1) return { error: `${z.name} 只有 ${b - a + 1} 单，比剪出去的还少，先去 Editor 改剪单` };
    for (const r of z.rows) patches[r.row.id] = { nbRange: `${a}-${b}` };
    patches[main.row.id].orderVolume = rest;
  }
  return { patches, total: at - 1 };
}

/** 要派的一段。同一个人拿两个区也分开，因为 NB 里是两个区域 */
export interface Segment { driverId: string; hold: boolean; start: number; end: number; count: number; row: RouteData; zone: string }
export const segments = (line: Line): Segment[] => zonesOf(line).flatMap(z => z.rows.filter(r => r.end >= r.start)
  .map(({ row, start, end }) => ({ driverId: row.driverId || '', hold: !!row.isHold, start, end, count: end - start + 1, row, zone: z.name })));

/** 按权重把 total 拆成整数，加起来一定等于 total */
export function allot(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  const w = sum > 0 ? weights.map(x => x / sum) : weights.map(() => 1 / weights.length);
  const raw = w.map(x => x * total), out = raw.map(Math.floor);
  let left = total - out.reduce((a, b) => a + b, 0);
  for (const i of raw.map((x, i) => [x - out[i], i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map(x => x[1])) if (left-- > 0) out[i]++;
  return out;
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
    else vols = allot(total, learned[name] ?? info?.share ?? Array(k).fill(1));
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
