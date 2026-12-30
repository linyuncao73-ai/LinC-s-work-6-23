import { DEFAULT_DRIVERS, DEFAULT_SPLIT_COUNTS, DriverRegistry, NB_IDS, NB_TEAMS, STRAY_TO, RouteData, SCAN_ID_MAP, ZONE_NAMES, getDefaultTimeSlot, PLACEHOLDER_MAPPING } from '../types';
import { t } from '../i18n';
import { LINES, ROUTE_NAMES } from './config';
export { NB_IDS, NB_TEAMS };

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

/**
 * 一条线的行，按区号 1、2、3 排，和 NB 的编号一致。
 * 同一个区里按表里的先后：剪出去的紧跟被剪的那段，再剪别的段也不会把它的号段挤走。
 */
export function sequenceRows(rows: RouteData[]): RouteData[] {
  return rows.map((r, i) => ({ r, i, zone: parseRouteNum(r.routeNum)?.zone ?? 999 })).sort((a, b) => a.zone - b.zone || a.i - b.i).map(x => x.r);
}
/** 剪单用的下一个号：33014-3-1 → 33014-3-1.1，已经有 .1 就是 .2。同一个号用两次会丢单 */
export function nextCut(routes: RouteData[], routeNum: string): string {
  const base = routeNum.split('.')[0];
  const used = routes.filter(r => r.routeNum.startsWith(`${base}.`)).map(r => Number(r.routeNum.slice(base.length + 1)) || 0);
  return `${base}.${Math.max(0, ...used) + 1}`;
}

/** 飞单：NB 里单独排、单独派的几单，号自己从 1 起，不接在整条线后面。区号记 0：33017-2-0 */
export const isExtra = (row: { routeNum: string }): boolean => parseRouteNum(row.routeNum)?.zone === 0;

export interface Ranged { row: RouteData; start: number; end: number }
export interface Line { base: string; rows: Ranged[]; total: number }

/** 整张表按线分组，算好每行的号段 */
export function buildLines(routes: RouteData[]): Line[] {
  const map: Record<string, RouteData[]> = {};
  for (const r of routes) (map[baseOf(r.routeNum)] ??= []).push(r);
  return Object.keys(map).sort().map(base => {
    let at = 1;
    const all = sequenceRows(map[base]), extra = all.filter(isExtra).map(row => ({ row, start: 1, end: Number(row.orderVolume) || 0 }));
    const rows = all.filter(r => !isExtra(r)).map(row => {
      const n = Number(row.orderVolume) || 0, start = at;
      at += n;
      return { row, start, end: at - 1 };
    });
    return { base, rows: [...rows, ...extra], total: at - 1 + extra.reduce((n, r) => n + r.end, 0) };
  });
}

export const rangeText = (r: { start: number; end: number }) => (r.end < r.start ? '0' : `${r.start}-${r.end}`);

export interface Zone { zone: number; name: string; start: number; end: number; rows: Ranged[] }
/** 飞单有几单。整条线的号段只到 total 减去这个数 */
export const extraCount = (line: Line): number => line.rows.reduce((n, r) => n + (isExtra(r.row) ? r.end : 0), 0);
/** 一条线的区。剪出去的 .1 还在原来的区里，飞单不算区 */
export function zonesOf(line: Line): Zone[] {
  const out: Zone[] = [];
  for (const r of line.rows) {
    if (isExtra(r.row)) continue;
    const zone = parseRouteNum(r.row.routeNum)?.zone ?? out.length + 1, last = out[out.length - 1];
    if (last?.zone === zone) { last.end = r.end; last.rows.push(r); }
    else out.push({ zone, name: `${line.base}-${zone}NB`, start: r.start, end: r.end, rows: [r] });
  }
  return out;
}
/** 号段照 NB 填过，而且之后没变过。单数一变就自动失效 */
export const isConfirmed = (line: Line): boolean => zonesOf(line).every(z => z.rows.every(r => r.row.nbRange === rangeText(z)));
/** 号段能不能用。只有一个区的线从 1 到最后，不用照 NB 填 */
export const isChecked = (line: Line): boolean => zonesOf(line).length <= 1 || isConfirmed(line);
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
  if (got.length !== zs.length) return { error: t(`这条线有 ${zs.length} 个区，要填 ${zs.length} 段，现在是 ${got.length} 段`, `This line has ${zs.length} zones, so it needs ${zs.length} ranges. You typed ${got.length}`) };
  let at = 1;
  for (const [a, b] of got) {
    if (a !== at || b < a) return { error: t(`号段要从 1 开始连着，${a}-${b} 这里应该从 ${at} 开始`, `Ranges must run on from 1. ${a}-${b} should start at ${at}`) };
    at = b + 1;
  }
  const patches: Patches = {};
  for (const [i, z] of zs.entries()) {
    const [a, b] = got[i], [main, ...cuts] = z.rows, rest = b - a + 1 - cuts.reduce((n, r) => n + r.row.orderVolume, 0);
    if (rest < 1) return { error: t(`${z.name} 只有 ${b - a + 1} 单，比剪出去的还少，先去「排班」改剪单`, `${z.name} has only ${b - a + 1} orders, fewer than the part you cut off. Fix the split on the Editor page first`) };
    for (const r of z.rows) patches[r.row.id] = { nbRange: `${a}-${b}` };
    patches[main.row.id].orderVolume = rest;
  }
  return { patches, total: at - 1 + extraCount(line) };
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

/** 第几区叫什么。只有这种分法有现成分区图时才用区名，否则「33014 分 2 段」会借到分 4 段时的地名 */
export const placeOf = (base: string, k: number, zone: number): string =>
  ZONE_NAMES[`${base}-${k}-${zone}`] || (k > 1 && LINES[`${base}-${k}`] && ZONE_NAMES[`${base}-${zone}`]) || ROUTE_NAMES[base] || '';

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
        routeLocation: placeOf(base, k, i + 1),
        timeSlot: getDefaultTimeSlot(base, date), scanId: SCAN_ID_MAP[base] || '',
      });
    });
  }
  return out;
}

/**
 * 同一天又贴了一次单量：单数换成新的，已经定好的司机、时间、Hold 不动。
 * 总数没变的线原样留着，剪过的单、核对过的号段都在。没贴到的线也留着。
 */
export function refreshTotals(old: RouteData[], fresh: RouteData[]): { routes: RouteData[]; changed: string[]; lostCuts: string[] } {
  const was = buildLines(old), now = buildLines(fresh), changed: string[] = [], lostCuts: string[] = [], out: RouteData[] = [];
  for (const base of [...new Set([...was, ...now].map(l => l.base))].sort()) {
    const o = was.find(l => l.base === base), f = now.find(l => l.base === base);
    if (!f || !o || (f.total === o.total && zonesOf(f).length === zonesOf(o).length)) { out.push(...(f && !o ? f : o!).rows.map(r => r.row)); if (f && !o) changed.push(base); continue; }
    changed.push(base);
    if (o.rows.some(r => parseRouteNum(r.row.routeNum)?.cut)) lostCuts.push(base);
    out.push(...f.rows.map(({ row }) => {
      const m = o.rows.find(r => r.row.routeNum === row.routeNum)?.row;
      return m ? { ...row, driverId: m.driverId, driverName: m.driverName, driverGroup: m.driverGroup, driver: m.driver, guess: m.guess, timeSlot: m.timeSlot, isHold: m.isHold } : row;
    }));
  }
  return { routes: out, changed, lostCuts };
}

/** 旧系统的表带着每个子区的真实单数，记下来当作以后切段的比例 */
export function learnShares(routes: RouteData[]): Record<string, number[]> {
  const out: Record<string, number[]> = {};
  for (const l of buildLines(routes)) {
    const { k } = lineInfo(l.base, l.rows.map(r => r.row));
    const v: number[] = [];
    for (const { row } of l.rows) {
      const p = parseRouteNum(row.routeNum);
      if (p?.k && p.zone) v[p.zone - 1] = (v[p.zone - 1] ?? 0) + row.orderVolume;
    }
    const main = l.total - extraCount(l);
    if (main >= 30 && v.length === k && LINES[`${l.base}-${k}`] && [...v].every(x => x > 0)) out[`${l.base}-${k}`] = v.map(x => +(x / main).toFixed(3));
  }
  return out;
}

/** 这一段平常是谁。剪出去的 .1 不算 */
export const usualOf = (routeNum: string): string => PLACEHOLDER_MAPPING[routeNum] ?? '';
/** 给书签用的默认司机表（src/data/defaults.json）：没连着网站时，书签照它列「派司机」。没有 NB 号的写名字 */
export function usualTable(reg: DriverRegistry): { stray: string; k: Record<string, number>; lines: Record<string, string[]>; who: Record<string, string>; team: string[] } {
  const nb = (w: string) => (!w ? '' : NB_TEAMS[w] ?? NB_IDS[w] ?? reg[w]?.name ?? ''), own = Object.entries(NB_IDS).filter(([uni]) => reg[uni]?.group === 'Company');
  return { stray: STRAY_TO, k: DEFAULT_SPLIT_COUNTS, lines: Object.fromEntries(Object.entries(DEFAULT_DRIVERS).map(([k, l]) => [k, l.map(nb)])), who: Object.fromEntries([...own.map(([uni, id]) => [id, reg[uni].name]), ...Object.entries(NB_TEAMS).map(([team, id]) => [id, team])]), team: Object.values(NB_TEAMS) };
}

/** 2026-12-30 起 NB 把 33014 改叫 YOW-OTT-014，都换回 33014 */
export const sameNo = (text: string) => text.replace(/YOW-(?:[A-Z]+-)?0?(\d{2})(?!\d)/gi, '330$1');
const SCANS = new Set(Object.values(SCAN_ID_MAP));
/**
 * 从任意粘贴的表里认出「线号 + 单数」。认不准没关系，导入前有一屏可以改。
 * 支持整张表、一行一条的"33011 92"、简写"11 92"。
 */
export function parseLineTotals(text: string): Record<string, number> {
  // 书签的单量表后面可能跟着号段表，那里面的数不是单量
  if (/(^|\n)NB单量\t/.test(text)) text = text.replace(/(^|\n)NB号段[\s\S]*$/, '');
  const t = sameNo(text).replace(/[\u200B-\u200D\u2060\uFEFF]/g, '').replace(/\r/g, '');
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

const TEAM_OF = Object.fromEntries(Object.entries(NB_TEAMS).map(([team, id]) => [id, team]));
/** 90002001 → Alawi。个人司机和认不出的返回空 */
export const teamOfNbId = (id: string): string => (/^\d{5}(\d{3})?$/.test(id) && TEAM_OF[id.slice(0, 5)]) || '';
export const isTeamMain = (id: string): boolean => id in TEAM_OF;
/** 长得像 YOW 在 NB 里的司机号：900 开头 5 位或 8 位，外加几个例外 */
const NB_LOOKS = new RegExp(`^(900\\d{2}(\\d{3})?|${Object.values(NB_IDS).filter(x => !x.startsWith('900')).join('|')})$`);
export const looksNb = (id: string): boolean => NB_LOOKS.test(id);

export interface NbId { id: string; /** 是中介主号，还没报具体司机 */ team?: boolean }
/**
 * NB 里该填的司机号。找不到就返回空，绝不拿 UniUni 号顶替：
 * 两边号码会撞，比如 20060、20061 在 NB 里是别的城市的司机。
 */
export function nbDriver(id: string, group: string | undefined, reg: DriverRegistry): NbId {
  const own = reg[id]?.nbId || NB_IDS[id] || (looksNb(id) ? id : '');
  if (own && !isTeamMain(own)) return { id: own };
  const team = own || NB_TEAMS[reg[id]?.group || group || ''];
  return team ? { id: team, team: true } : { id: '' };
}

/** 打进来的可能是 NB 号，也可能是 UniUni 号，统一换成名册里的那个号。名册里没有就原样返回 */
export function driverKey(raw: string, reg: DriverRegistry): string {
  if (!raw || reg[raw]) return raw;
  return Object.keys(reg).find(k => (reg[k].nbId || NB_IDS[k]) === raw) ?? raw;
}

/** 旧版存下来的表里，中介是用 UniUni 司机号记的。NB 里用不到，统一换成中介主号，等报了司机再填 */
export const tidyRows = (routes: RouteData[], reg: DriverRegistry): RouteData[] => routes.map(r => {
  const id = r.driverId || '', team = reg[id]?.group || r.driverGroup || '';
  return id && !looksNb(id) && NB_TEAMS[team] && !reg[id]?.nbId && !NB_IDS[id] ? { ...r, ...driverFields(NB_TEAMS[team], reg) } : r;
});

/** 换司机时一行要改的几项，一起改，免得号换了名字还是上一个人的 */
export function driverFields(raw: string, reg: DriverRegistry): Pick<RouteData, 'driverId' | 'driverName' | 'driverGroup' | 'driver'> {
  const id = driverKey(raw, reg), d = reg[id];
  const team = teamOfNbId(id), name = !id ? 'Unassigned' : d?.name ?? (team ? `${team} Team` : `Driver ${id}`);
  return { driverId: id, driverName: name, driver: name, driverGroup: !id ? 'Unassigned' : d?.group ?? (team || 'Unassigned') };
}
