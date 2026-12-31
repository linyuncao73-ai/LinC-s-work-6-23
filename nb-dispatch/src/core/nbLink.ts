import { boardCovers, boardDay, findBatch, type BatchInfo, type RouteData } from '../types';
import { t } from '../i18n';
import { buildLines, parseRouteNum, sameNo, type Line } from './nb';

/** 和 NB 连着的时候，书签每 2.5 秒说一次：NB 开着哪个批次、每条线几单 */
export interface NbNow { batchId: string; /** 这个批次哪天上班 */ date: string; totals: Record<string, number> }
/** 书签正在做什么、NB 上在排哪条。lines：每条线 [派掉几单, 排好还没派几单, 一共几单] */
export interface Live { no: string; at: string; busy: string; i: number; n: number; lines: Record<string, [number, number, number]> }
export function readLive(x: unknown): Live | null {
  if (!x || typeof x !== 'object') return null;
  const m = x as Record<string, unknown>, num = (v: unknown) => (Number.isFinite(+(v as number)) ? Math.max(0, +(v as number)) : 0), text = (v: unknown, n: number) => String(v ?? '').slice(0, n);
  return { no: /^33\d{3}$/.test(String(m.no)) ? String(m.no) : '', at: text(m.at, 10), busy: text(m.busy, 120), i: num(m.i), n: num(m.n),
    lines: Object.fromEntries(Object.entries((m.lines ?? {}) as object).filter(([k, v]) => /^33\d{3}$/.test(k) && Array.isArray(v) && v.length === 3).map(([k, v]) => [k, (v as unknown[]).map(num) as [number, number, number]])) };
}
/** 写在网站上的一句：NB 那边到哪了 */
export function liveSay(l: Live | null): string {
  if (!l) return '';
  if (l.busy) return l.n ? `${l.busy}（${l.i}/${l.n}）` : l.busy;
  const at: Record<string, string> = { ends: t('填起点、终点', 'set start and end'), solve: t('排单', 'schedule'), fly: t('看疑似飞单', 'check odd orders'), calc: t('NB 在算', 'NB is working'), poor: t('结果不能用，重排', 'bad result, schedule again'), zone: t('圈区', 'draw the zones'), path: t('点「应用路径」存', 'save with 「应用路径」'), save: t('点「确认并入库」存', 'save with 「确认并入库」') };
  return l.no ? t(`正在排 ${l.no}${at[l.at] ? `，这一步：${at[l.at]}` : ''}`, `On ${l.no}${at[l.at] ? `, now: ${at[l.at]}` : ''}`) : '';
}

/** 这个批次的单量上次拿到哪了。换了批次就重记 */
export interface Seen { batch: string; totals: Record<string, number> }

export function readNow(batch: string, text: string): NbNow | null {
  const b = findBatch(batch);
  return b && { ...b, totals: Object.fromEntries([...sameNo(text).matchAll(/^(33\d{3})\t(\d+)\s*$/gm)].map(m => [m[1], +m[2]])) };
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

/** 连着的时候，哪样到了、哪样没到。miss：NB 里排好了、这里却没有号段的线；todo：NB 里也还没排 */
export interface Arrived { orders: number; lines: number; ranged: number; todo: number; miss: string[]; given: number; rows: number }
export function arrived(routes: RouteData[], live: Live | null): Arrived {
  const board = buildLines(routes).filter(l => l.total > 0), bare = board.filter(l => !hasRanges(l)), state = (b: string) => live?.lines[b] ?? [0, 0, 0];
  // 大半排好了才算排好，和书签一样
  const miss = bare.map(l => l.base).filter(b => { const [given, ready, all] = state(b); return all > 0 && (given + ready) * 2 >= all; }), rows = board.flatMap(l => l.rows);
  return { orders: board.reduce((a, l) => a + l.total, 0), lines: board.length, ranged: board.length - bare.length, todo: bare.length - miss.length, miss, given: rows.filter(r => r.row.nbAssigned).length, rows: rows.length };
}
