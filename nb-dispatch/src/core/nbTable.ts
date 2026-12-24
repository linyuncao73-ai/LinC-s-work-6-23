import type { DriverRegistry, RouteData } from '../types';
import { findBatch } from '../types';
import { t } from '../i18n';
import { applyNbRanges, baseOf, buildLines, driverFields, isChecked, nbDriver, rangeText, segments, teamOfNbId, zonesOf } from './nb';

/** 书签「NB 排线助手」复制出来的号段表。每行：线 区 起-止 单量 已派司机 邮编；第二格是 ! 的是说明 */
export interface TableLine { base: string; zones: { from: number; to: number }[]; parts: { from: number; to: number; driver: string }[]; note: string }
export interface NbTable { batchId: string; date: string; lines: TableLine[] }

export const isNbTable = (text: string) => /(^|\n)NB号段/.test(text);

export function parseNbTable(text: string): NbTable | null {
  if (!isNbTable(text)) return null;
  const lines = new Map<string, TableLine>();
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const c = raw.split('\t').map(x => x.trim());
    if (!/^33\d{3}$/.test(c[0])) continue;
    const line = lines.get(c[0]) ?? { base: c[0], zones: [], parts: [], note: '' };
    lines.set(c[0], line);
    if (c[1] === '!') { line.note = c[2] ?? ''; continue; }
    const r = c[2]?.match(/^(\d+)-(\d+)$/), z = c[1]?.match(/-(\d)NB$/);
    if (!r || !z) continue;
    const from = +r[1], to = +r[2], zone = +z[1];
    // 一个区里换过司机会分成几行，区的号段是它们合起来
    if (zone === line.zones.length && zone > 0) line.zones[zone - 1].to = to;
    else line.zones.push({ from, to });
    line.parts.push({ from, to, driver: c[4] ?? '' });
  }
  const batch = findBatch(text);
  return { batchId: batch?.batchId ?? '', date: batch?.date ?? '', lines: [...lines.values()] };
}

/** 一段号码在 NB 里派给了谁。'' = 没派，'?...' = 只派了一部分、派给了几个人，或号认不出 */
export function assignedIn(from: number, to: number, parts: TableLine['parts']): string {
  const hit = parts.filter(p => p.to >= from && p.from <= to), ids = [...new Set(hit.map(p => p.driver))];
  return ids.length <= 1 ? ids[0] ?? '' : `?${ids.map(x => x || '未派').join('+')}`;
}

export interface LineResult { base: string; /** new 表里原来没有；rebuilt 段数和 NB 不同，按 NB 重排；ranges 号段更新；bad 用不了 */ kind: 'new' | 'rebuilt' | 'ranges' | 'bad'; note: string }

/**
 * 把号段表套到排班表上。号段和单数以 NB 为准；司机以网站为准，
 * 只有网站还没定人（空的或只有中介主号）而 NB 已经派了同一家的人时，才照 NB 补上。
 * build：某条线按给定的每区单数重新起一份，默认司机已派好。
 */
export function applyNbTable(routes: RouteData[], table: NbTable, reg: DriverRegistry, build: (base: string, counts: number[]) => RouteData[]): { routes: RouteData[]; results: LineResult[] } {
  let next = routes;
  const results: LineResult[] = [];
  for (const line of table.lines) {
    if (!line.zones.length) { results.push({ base: line.base, kind: 'bad', note: line.note || t('没有号段', 'No ranges') }); continue; }
    const text = line.zones.map(z => `${z.from}-${z.to}`).join(',');
    const old = buildLines(next).find(l => l.base === line.base);
    let kind: LineResult['kind'] = 'ranges', note = line.note;
    if (!old || zonesOf(old).length !== line.zones.length) {
      kind = old ? 'rebuilt' : 'new';
      if (old) note = [t(`网站原来是 ${zonesOf(old).length} 段，NB 里是 ${line.zones.length} 段，已按 NB 重排，司机要重新看一遍`, `The site had ${zonesOf(old).length} zones, NB has ${line.zones.length}. Rebuilt from NB, check the drivers again`), note].filter(Boolean).join(t('；', '; '));
      next = [...next.filter(r => baseOf(r.routeNum) !== line.base), ...build(line.base, line.zones.map(z => z.to - z.from + 1))];
    }
    const res = applyNbRanges(buildLines(next).find(l => l.base === line.base)!, text);
    if ('error' in res) { results.push({ base: line.base, kind: 'bad', note: res.error }); continue; }
    next = next.map(r => (res.patches[r.id] ? { ...r, ...res.patches[r.id] } : r));
    const rows = new Map(buildLines(next).find(l => l.base === line.base)!.rows.map(r => [r.row.id, r]));
    next = next.map(r => {
      const at = rows.get(r.id);
      if (!at || at.end < at.start) return r;
      const got = assignedIn(at.start, at.end, line.parts), mine = nbDriver(r.driverId || '', r.driverGroup, reg);
      const fill = got && !got.startsWith('?') && !r.isHold && (!r.driverId || (mine.team && teamOfNbId(got) === r.driverGroup));
      return { ...r, nbAssigned: got, ...(fill ? { ...driverFields(got, reg), isDriverOff: false } : {}) };
    });
    results.push({ base: line.base, kind, note });
  }
  return { routes: next, results };
}

/** NB 里派的和网站上写的是不是一回事 */
export type AssignState = 'unknown' | 'none' | 'ok' | 'wrong' | 'extra';
export function assignState(row: RouteData, reg: DriverRegistry): AssignState {
  if (row.nbAssigned === undefined) return 'unknown';
  if (!row.nbAssigned) return row.isHold ? 'ok' : 'none';
  if (row.isHold) return 'extra';
  const nb = nbDriver(row.driverId || '', row.driverGroup, reg);
  return !nb.team && nb.id === row.nbAssigned ? 'ok' : 'wrong';
}

/** 派单时要核对的名字：NB 里登记的全名，不知道就用平时叫的 */
export const shownInNb = (row: RouteData, reg: DriverRegistry): string => reg[row.driverId || '']?.nbName || (/ Team$/.test(row.driverName ?? '') ? '' : row.driverName ?? '');

/** 给书签的派单表：号段核对过、有 NB 号、没休息、NB 里还没派的。书签照它一段一段勾单 */
export function assignList(routes: RouteData[], reg: DriverRegistry, off: Set<string>, batchId: string): { count: number; text: string } {
  const rows = buildLines(routes).filter(isChecked).flatMap(l => segments(l).flatMap(s => {
    const nb = nbDriver(s.driverId, s.row.driverGroup, reg), state = assignState(s.row, reg);
    return s.hold || !s.driverId || !nb.id || nb.team || off.has(s.driverId) || state === 'ok' || state === 'wrong' ? [] : [[l.base, rangeText(s), nb.id, shownInNb(s.row, reg)].join('\t')];
  }));
  return { count: rows.length, text: [`NB派单\t${batchId}`, ...rows].join('\n') };
}
