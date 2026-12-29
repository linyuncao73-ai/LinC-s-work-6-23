import { boardCovers, boardDay, findBatch, type BatchInfo, type RouteData } from '../types';
import { buildLines, parseRouteNum, type Line } from './nb';

/** 和 NB 连着的时候，书签每 2.5 秒说一次：NB 开着哪个批次、每条线几单 */
export interface NbNow { batchId: string; /** 这个批次哪天上班 */ date: string; totals: Record<string, number> }
/** 这个批次的单量上次拿到哪了。换了批次就重记 */
export interface Seen { batch: string; totals: Record<string, number> }

export function readNow(batch: string, text: string): NbNow | null {
  const b = findBatch(batch);
  return b && { ...b, totals: Object.fromEntries([...text.matchAll(/^(33\d{3})\t(\d+)\s*$/gm)].map(m => [m[1], +m[2]])) };
}

const isSub = (id: string) => /^YOWSBT/.test(id);
/** NB 开着的是不是网站上这张表的那一批。没写批次号的看日期；YOWSBT 是大批次里渥太华那一份，日期一样就是 */
export const sameBatch = (info: BatchInfo, now: { batchId: string; date: string }): boolean =>
  boardDay(info) === now.date && (!info.batchId || info.batchId === now.batchId || isSub(info.batchId) !== isSub(now.batchId));

const hasRanges = (l: Line) => l.rows.some(r => r.row.nbRange || r.row.nbAssigned), hasCuts = (l: Line) => l.rows.some(r => parseRouteNum(r.row.routeNum)?.cut);

/**
 * NB 那边的批次、单量，和网站上这张表放在一起，该做什么：
 * start 自己起一张新的；ask 要人点一下；apart 不是一批，先不动；
 * same 是同一批，lines 的单数变了直接换上，risky 换了要丢掉号段或剪过的单，人点了才换。
 */
export type LinkStep = { go: 'none' | 'start' | 'ask' | 'apart' } | { go: 'same'; lines: string[]; risky: string[] };
export function linkStep(now: NbNow | null, routes: RouteData[], info: BatchInfo, due: string, seen: Seen | null): LinkStep {
  if (!now || !Object.keys(now.totals).length) return { go: 'none' };
  // 这一批已经起过表了，后来不是它，是人自己换的，不再抢着换
  const again = seen?.batch === now.batchId, fresh = { go: now.date === due && !again ? 'start' : 'ask' } as const;
  if (!routes.length) return fresh;
  if (!sameBatch(info, now)) return boardCovers(info, due) ? { go: 'apart' } : fresh;
  const board = buildLines(routes), was = again ? seen.totals : {}, lines: string[] = [], risky: string[] = [];
  for (const [base, n] of Object.entries(now.totals)) {
    const line = board.find(l => l.base === base);
    // 第一次对的时候，读过号段的线单数以号段为准：飞单、没排的单本来就不在里面
    if (was[base] === n || line?.total === n || (line && was[base] === undefined && hasRanges(line))) continue;
    (line && (hasRanges(line) || hasCuts(line)) ? risky : lines).push(base);
  }
  return { go: 'same', lines, risky };
}
/** 记下这次的单量。等人点的那几条先不记，下次还要问 */
export const seenAfter = (now: NbNow, seen: Seen | null, risky: string[] = []): Seen => ({
  batch: now.batchId, totals: { ...(seen?.batch === now.batchId ? seen.totals : {}), ...Object.fromEntries(Object.entries(now.totals).filter(([b]) => !risky.includes(b))) },
});
