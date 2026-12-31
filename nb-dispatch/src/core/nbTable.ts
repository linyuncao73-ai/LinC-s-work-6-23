import type { DriverRegistry, RouteData } from '../types';
import { SCAN_ID_MAP, findBatch, getDefaultTimeSlot } from '../types';
import { t } from '../i18n';
import { applyNbRanges, baseOf, buildLines, defaultK, driverFields, extraCount, isChecked, isConfirmed, isExtra, isTeamMain, nbDriver, placeOf, rangeText, sameNo, segments, teamOfNbId, zonesOf, type Line } from './nb';

/**
 * 书签「NB 排线助手」复制出来的号段表。每行：线 区 起-止 单量 已派司机 邮编。
 * 区写 - 的，书签不知道从哪切，只知道哪些号派掉了；第 7 格有数的，是它推的第几区。第二格是 @ 的，是「司机」面板上一个人拿了几单；是 = 的，是侧边栏的 Claude 打算把这段给谁；是 ! 的，是说明。
 */
export interface TableLine { base: string; zones: { from: number; to: number }[]; /** 书签推的区：一个规划号一段，没派的按位置。网站自己照 NB 核对过的，不用它 */ soft: { from: number; to: number }[]; parts: { from: number; to: number; driver: string }[]; drivers: { id: string; n: number }[]; plan: { from: number; to: number; id: string }[]; note: string }
export interface NbTable { batchId: string; date: string; lines: TableLine[] }

export const isNbTable = (text: string) => /(^|\n)NB号段/.test(text);

export function parseNbTable(text: string): NbTable | null {
  text = sameNo(text);
  if (!isNbTable(text)) return null;
  const lines = new Map<string, TableLine>();
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const c = raw.split('\t').map(x => x.trim());
    if (!/^33\d{3}$/.test(c[0])) continue;
    const line = lines.get(c[0]) ?? { base: c[0], zones: [], soft: [], parts: [], drivers: [], plan: [], note: '' };
    lines.set(c[0], line);
    if (c[1] === '!') { line.note = c[2] ?? ''; continue; }
    if (c[1] === '@') { if (c[2] && +c[3] > 0) line.drivers.push({ id: c[2], n: +c[3] }); continue; }
    const r = c[2]?.match(/^(\d+)-(\d+)$/), z = c[1]?.match(/-(\d)NB$/);
    if (c[1] === '=') { if (r && /^\d{5}(\d{3})?$/.test(c[3] ?? '')) line.plan.push({ from: +r[1], to: +r[2], id: c[3] }); continue; }
    if (!r || (!z && c[1] !== '-')) continue;
    const from = +r[1], to = +r[2], zone = z ? +z[1] : +(c[6] || 0), list = z ? line.zones : line.soft;
    // 一个区里换过司机会分成几行，区的号段是它们合起来
    if (!z && !zone) { /* 不知道是哪个区 */ }
    else if (zone === list.length && zone > 0) list[zone - 1].to = to;
    else list.push({ from, to });
    line.parts.push({ from, to, driver: c[4] ?? '' });
  }
  const batch = findBatch(text);
  return { batchId: batch?.batchId ?? '', date: batch?.date ?? '', lines: [...lines.values()] };
}

/** 一段号码在 NB 里派给了谁。'' = 没派，'?' = 派掉了但看不出是谁，'?...' = 只派了一部分、派给了几个人，或号认不出 */
export function assignedIn(from: number, to: number, parts: TableLine['parts']): string {
  const hit = parts.filter(p => p.to >= from && p.from <= to), ids = [...new Set(hit.map(p => p.driver))];
  return ids.length <= 1 ? ids[0] ?? '' : `?${ids.map(x => x || '未派').join('+')}`;
}

/**
 * 派掉的单，NB 只在「司机」面板里写每人几单，所以按单数对回号段：一个人的单数要正好是他那几段加起来。
 * 先信网站上排的人；剩下的把各种对法都试一遍，能对上的单最多、同一家中介最多、连着的段最多的算数。还是分不出就留 '?'，不猜。
 */
export function placeDrivers(rows: { n: number; want: string; team: string }[], drivers: { id: string; n: number }[]): string[] {
  const out = rows.map(() => '?'), rest = drivers.filter(d => {
    const mine = rows.flatMap((r, i) => (r.want === d.id ? [i] : []));
    if (!mine.length || mine.reduce((s, i) => s + rows[i].n, 0) !== d.n) return true;
    mine.forEach(i => { out[i] = d.id; });
    return false;
  });
  const open = rows.map((_, i) => i).filter(i => out[i] === '?');
  if (!open.length || !rest.length || open.length > 7 || rest.length > 7) return out;
  let top: number[] | null = null, best: string[][] = [];
  const walk = (picks: string[], left: number[]) => {
    const row = rows[open[picks.length]];
    if (row) {
      walk([...picks, ''], left);
      rest.forEach((d, j) => { if (left[j] >= row.n) walk([...picks, d.id], left.map((n, x) => (x === j ? n - row.n : n))); });
      return;
    }
    if (left.some((n, j) => n && n !== rest[j].n)) return; // 有人的单只对上一半
    const hit = picks.flatMap((id, j) => (id ? [{ id, row: rows[open[j]] }] : []));
    const score = [hit.reduce((s, h) => s + h.row.n, 0), hit.filter(h => teamOfNbId(h.id) === h.row.team).length, -picks.filter((id, j) => id && id !== picks[j - 1]).length];
    const more = top ? score.map((v, j) => v - top![j]).find(v => v) ?? 0 : 1;
    if (more > 0) { top = score; best = [picks]; } else if (!more) best.push(picks);
  };
  walk([], rest.map(d => d.n));
  open.forEach((i, j) => { if (best[0]?.[j] && best.every(p => p[j] === best[0][j])) out[i] = best[0][j]; });
  return out;
}

/** 书签的说明里写着还有几单没排 */
const unscheduled = (note: string) => +(note.match(/还有 (\d+) 单没排|(\d+) orders not scheduled/)?.slice(1).find(Boolean) ?? 0);
/** 整条都没排的，说明的最后一句是这个 */
const NOT_YET = /(?:^|[；;]\s*)(?:还没排|Not scheduled yet)$/;

/**
 * 这条线每个区的号段。书签不知道从哪切时，先用网站上照 NB 核对过的（总数变了就不能用）；
 * 没核对过，用书签推的，或者整条都派完了，一个人一段。段数和这条线分的不一样就不套，告诉人怎么办。
 * 有号段时 why 是要提醒的话；没有时是原因。todo：不是读错，是 NB 里还没排。
 */
function zonesFor(line: TableLine, old: Line | undefined): { zones: TableLine['zones']; why: string; todo?: boolean } {
  if (line.zones.length) return { zones: line.zones, why: '' };
  const n = line.parts[line.parts.length - 1]?.to ?? 0, left = unscheduled(line.note);
  if (!n) return NOT_YET.test(line.note) ? { zones: [], why: line.note.replace(NOT_YET, ''), todo: true } : { zones: [], why: line.note || t('没有号段', 'No ranges') };
  // 飞单先派掉了几单，整条线还没排。这几单的号不是整条线的号段
  if (left > n) return { zones: [], why: t(`只排了 ${n} 单，剩下 ${left} 单还没排`, `Only ${n} orders are scheduled. The other ${left} are not`), todo: true };
  // 整条派完了，可能还剩几单飞单没派；剩得多的，是分几次排的，还没派完
  const given = line.parts.reduce((s, p) => s + (p.driver ? p.to - p.from + 1 : 0), 0), whole = given === n && left <= 40;
  const k = old ? zonesOf(old).length : defaultK(line.base), own = old && isChecked(old) ? zonesOf(old) : [];
  if (k === 1) return { zones: [{ from: 1, to: n }], why: '' };
  if (old && own.length && (old.total - extraCount(old) === n || old.total === n)) return { zones: own.map(z => ({ from: z.start, to: z.end })), why: '' };
  const soft = line.soft.length ? line.soft : whole && line.parts.every(p => /^\d/.test(p.driver)) ? line.parts : [];
  // 连着两段都没派，中间那一刀是书签按位置推的
  if (soft.length === k) return { zones: soft.map(({ from, to }) => ({ from, to })), why: line.parts.some((p, i) => i > 0 && !p.driver && !line.parts[i - 1].driver) ? t('没派的几段，切点是书签按位置推的，看一眼 NB 地图', 'The cuts between unassigned ranges are worked out from the map. Check them in NB') : '' };
  return { zones: [], why: (old && own.length ? t(`NB 里排了 ${n} 单，网站上的号段一共 ${old.total} 单，对不上。`, `NB has ${n} scheduled orders, but the ranges here add up to ${old.total}. `)
    : whole ? t('整条派完了，看不出从哪切。', 'Every order is assigned, but it is not clear where the zones split. ') : t(`派掉了 ${given} 单，剩下的看不出从哪切。`, `${given} orders are assigned, but it is not clear where the rest splits. `))
    + (whole ? t('在书签点「读派单结果」→「复制派单结果」，贴到这里，谁跑哪段就都有了', 'In the bookmark press "Read assignments" → "Copy assignments" and paste it here. That brings every driver and range')
      : t('把这条线派完，再用书签的「读派单结果」贴过来。等不及，就点开这条线，照 NB 填好号段，再贴一次', 'Finish assigning this line, then paste "Read assignments" from the bookmark. If you cannot wait, open this line, type the ranges from NB and paste again')) + (line.note ? t('；', '; ') + line.note : '') };
}

export interface LineResult { base: string; /** new 表里原来没有；rebuilt 段数和 NB 不同，按 NB 重排；ranges 号段更新；todo NB 里还没排；bad 用不了 */ kind: 'new' | 'rebuilt' | 'ranges' | 'todo' | 'bad'; note: string; /** Claude 分的人和网站不一样，要问 */ ask?: PlanAsk[]; /** 这条线刚起，直接照 Claude 分的填了几段 */ filled?: number; /** 有几段的司机照 NB 里派的填了 */ took?: number; /** 号段、单数、司机都和原来一样，只是又送来一次 */ same?: true }

/* ---- 侧边栏的 Claude 分好的人（书签从它存的表里带过来） ---- */
/** 这一段，Claude 分给了 to（NB 号） */
export interface PlanAsk { row: string; to: string }
/** id 是不是 of 这个人。of 是中介主号的，那家的人都算 */
const isOf = (id: string, of: string) => id === of || (isTeamMain(of) && teamOfNbId(id) === teamOfNbId(of));
const hasWho = (row: RouteData, to: string, reg: DriverRegistry): boolean =>
  !row.isHold && !!row.driverId && (isOf(nbDriver(row.driverId, row.driverGroup, reg).id, to) || (isTeamMain(to) && row.driverGroup === teamOfNbId(to)));
/** 哪几段和网站不一样。NB 里已经派了他家的人，就照派的那个；派了别人的，「派错」那里会说。剪过的区不算，那是人自己改的 */
const planAsks = (line: Line, plan: TableLine['plan'], reg: DriverRegistry): PlanAsk[] => zonesOf(line).flatMap(z => {
  const p = plan.find(x => x.from === z.start && x.to === z.end), { row } = z.rows[0], got = row.nbAssigned && !row.nbAssigned.startsWith('?') ? row.nbAssigned : '';
  return p && z.rows.length === 1 && (!got || isOf(got, p.id)) && !hasWho(row, got || p.id, reg) ? [{ row: row.id, to: got || p.id }] : [];
});
/** 给人看的：哪段、这里是谁、Claude 分给谁。人已经自己改成一样的就不再列 */
export const planDiffs = (routes: RouteData[], asks: PlanAsk[], reg: DriverRegistry) => buildLines(routes).flatMap(l => zonesOf(l).flatMap(z => z.rows.flatMap(r => {
  const to = asks.find(a => a.row === r.row.id)?.to; if (!to || hasWho(r.row, to, reg)) return [];
  return [{ row: r.row.id, to, zone: z.name, range: rangeText(r), now: r.row.isHold ? 'HOLD' : r.row.driverId ? r.row.driverName || r.row.driverId : t('没定', 'nobody'), name: `${driverFields(to, reg).driverName}${to.length > 5 ? ` ${to}` : ''}` }];
})));
export const takePlan = (routes: RouteData[], asks: PlanAsk[], reg: DriverRegistry): RouteData[] => {
  const to = new Map(asks.map(a => [a.row, a.to]));
  return routes.map(r => (to.has(r.id) ? { ...r, ...driverFields(to.get(r.id)!, reg), isHold: false, isDriverOff: false } : r));
};

/** NB 派给 id 了，而这一行还没定人、只是自己填的默认司机，或者只写着哪家中介、NB 里正是他家的人：照 NB 补上就行，不算派错 */
const fills = (row: RouteData, id: string, reg: DriverRegistry): boolean =>
  !row.isHold && /^\d/.test(id) && (!row.driverId || row.guess === row.driverId || (!!nbDriver(row.driverId, row.driverGroup, reg).team && (teamOfNbId(id) === row.driverGroup || reg[id]?.group === row.driverGroup)));

const lineKey = (routes: RouteData[], base: string): string => JSON.stringify(routes.filter(r => baseOf(r.routeNum) === base).map(r => [r.routeNum, r.nbRange, r.orderVolume, r.driverId]));

/**
 * 把号段表套到排班表上。号段和单数以 NB 为准；司机以网站为准，
 * 只有网站还没定人（空的、只是默认司机，或者只有中介主号而 NB 派的正是那家）时，才照 NB 补上。
 * 默认司机只让这一次：NB 说过这段派没派，以后再派给别人就是派错了，要标红。
 * build：某条线按给定的每区单数重新起一份，默认司机已派好。
 */
export function applyNbTable(routes: RouteData[], table: NbTable, reg: DriverRegistry, build: (base: string, counts: number[]) => RouteData[]): { routes: RouteData[]; results: LineResult[] } {
  let next = routes;
  const results: LineResult[] = [];
  for (const line of table.lines) {
    const old = buildLines(next).find(l => l.base === line.base), { zones, why, todo } = zonesFor(line, old);
    if (!zones.length) { results.push({ base: line.base, kind: todo ? 'todo' : 'bad', note: why }); continue; }
    const key = lineKey(next, line.base), text = zones.map(z => `${z.from}-${z.to}`).join(','), notes = [why, line.note];
    let kind: LineResult['kind'] = 'ranges';
    if (!old || zonesOf(old).length !== zones.length) {
      kind = old ? 'rebuilt' : 'new';
      if (old) notes.unshift(t(`网站原来是 ${zonesOf(old).length} 段，NB 里是 ${zones.length} 段，已按 NB 重排，司机要重新看一遍`, `The site had ${zonesOf(old).length} zones, NB has ${zones.length}. Rebuilt from NB, check the drivers again`));
      next = [...next.filter(r => baseOf(r.routeNum) !== line.base || isExtra(r)), ...build(line.base, zones.map(z => z.to - z.from + 1))];
    }
    const res = applyNbRanges(buildLines(next).find(l => l.base === line.base)!, text);
    if ('error' in res) { results.push({ base: line.base, kind: 'bad', note: res.error }); continue; }
    next = next.map(r => (res.patches[r.id] ? { ...r, ...res.patches[r.id] } : r));
    const rows = buildLines(next).find(l => l.base === line.base)!.rows.filter(r => r.end >= r.start && !isExtra(r.row)), size = (r: { start: number; end: number }) => r.end - r.start + 1;
    const got = rows.map(r => assignedIn(r.start, r.end, line.parts)), open = rows.flatMap((_, i) => (got[i] === '?' ? [i] : []));
    const left = line.drivers.map(d => ({ id: d.id, n: d.n - rows.reduce((s, r, i) => s + (got[i] === d.id ? size(r) : 0), 0) })).filter(d => d.n > 0);
    const who = placeDrivers(open.map(i => { const { row } = rows[i], nb = nbDriver(row.driverId || '', row.driverGroup, reg); return { n: size(rows[i]), want: nb.team ? '' : nb.id, team: row.driverGroup ?? '' }; }), left);
    open.forEach((i, j) => { got[i] = who[j]; });
    const lost = left.filter(d => !who.includes(d.id));
    if (lost.length) notes.push(t(`NB 里 ${lost.map(d => `${d.id} 拿了 ${d.n} 单`).join('、')}，和号段对不上，去 NB 右边「司机」里看`, `In NB ${lost.map(d => `${d.id} has ${d.n} orders`).join(', ')}. That does not match any range. Look in the 「司机」 (drivers) tab in NB`));
    const byId = new Map(rows.map((r, i) => [r.row.id, got[i]])), was = next;
    next = next.map(r => {
      const nbAssigned = byId.get(r.id);
      if (nbAssigned === undefined) return r;
      return { ...r, nbAssigned, ...(fills(r, nbAssigned, reg) ? { ...driverFields(nbAssigned, reg), isDriverOff: false } : {}), ...(r.guess && !nbAssigned.startsWith('?') ? { guess: undefined } : {}) };
    });
    const took = next.filter((r, i) => r.driverId !== was[i].driverId).length;
    // Claude 分好的人：这条线刚照 NB 起的，司机只是默认的，直接换成它分的；本来就在表里的，留着，先问
    const asks = planAsks(buildLines(next).find(l => l.base === line.base)!, line.plan, reg), fresh = kind !== 'ranges';
    if (fresh) next = takePlan(next, asks, reg);
    results.push({ base: line.base, kind, note: notes.filter(Boolean).join(t('；', '; ')), ...(took ? { took } : {}), ...(old && lineKey(next, line.base) === key ? { same: true as const } : {}), ...(asks.length ? (fresh ? { filled: asks.length } : { ask: asks }) : {}) });
  }
  return { routes: next, results };
}

/** 贴完号段表要说的话：title 一句结果，notes 是要单独看的线，next 是接下来做什么，一件事一行。calm：只是还没排，不是出错，别用提醒的颜色 */
export interface TableSay { good: number; calm: boolean; filled: number; title: string; notes: LineResult[]; next: string; /** 每条线的结果都留着：连着 NB 时一条一条送来，要并在一起说 */ all: LineResult[] }
/**
 * 还没排的线并成一行说，不一条一条列。一条都没填上的，写明书签读的是哪个批次，人看得出是不是选错了。
 * here：这条线在不在网站的表里，不在的要先贴单量。kept：网站上是别的日子的表，写上它是哪天的，一条都没填上就没动它。
 * due：现在该排的那天，书签读的不是它才写。多半是 NB 里还选着上一个批次，先叫人看批次，不催着去排。
 * live：连着 NB 自己送来的。批次一定对，存好一条来一条，不用叫人看批次、再读一遍。
 */
export function sayTable(results: LineResult[], { batchId, date, due = '', live = false }: { batchId: string; date: string; due?: string; live?: boolean }, here: (base: string) => boolean, kept = ''): TableSay {
  const todo = results.filter(r => r.kind === 'todo'), n = todo.length, bases = todo.map(r => r.base), good = results.filter(r => r.kind !== 'todo' && r.kind !== 'bad').length, all = n === results.length, lost = !bases.every(here);
  const rest = n > 0 && !all && t(`还有 ${n} 条在 NB 里没排：${bases.join('、')}。`, `${n} line${n > 1 ? 's are' : ' is'} not scheduled in NB yet: ${bases.join(', ')}.`);
  const next = live ? [rest] : [
    (!good || (n > 0 && due)) && batchId && (due ? t(`书签读的是 ${batchId}，${date} 的班，现在该排的是 ${due}。回 NB 看看批次选对了没有。`, `The bookmark read ${batchId}, the ${date} shift, but the shift to plan is ${due}. Check that NB is on the right batch.`) : t(`书签读的是 ${batchId}，${date} 的班。`, `The bookmark read ${batchId}, the ${date} shift.`)),
    !good && kept && t(`网站上这张 ${kept} 的表没动。`, `The ${kept} board on this site was not changed.`),
    rest,
    n > 0 && (lost ? !due && t('先排司机：在书签点「复制单量」，回来按 Ctrl + V。', 'Plan the drivers first: press "Copy volumes" in the bookmark, come back here and press Ctrl + V.')
      : (due ? t('还在排这一班的话，在 NB 一条一条排好', 'If you are still on this shift, schedule each line in NB') : t('在 NB 一条一条排好', 'Schedule each line in NB')) + t('、圈好区，点「确认并入库」，看到「已入库」再读一次。', ', draw its zones and press 「确认并入库」 (save). After it says 「已入库」 (saved), read the ranges again.')),
    all && !lost && !due && t('已经排过的话，看看 NB 里选的是不是这个批次。', 'If you did schedule them, check that NB is on this batch.'),
  ];
  return {
    all: results, good, calm: !good && all, filled: results.reduce((s, r) => s + (r.filled ?? 0), 0), notes: results.filter(r => r.note), next: next.filter(Boolean).join('\n'),
    title: good ? t(`${good} 条线的号段填好了。`, `Ranges filled in for ${good} line${good > 1 ? 's' : ''}.`) : all && live ? t('NB 里还没排。存好一条，号段自己过来。', 'Not scheduled in NB yet. Each line comes over once it is saved.') : all ? (todo.some(r => r.note) ? t('NB 里这批线还没排完，排好再读就有号段了。', 'This batch is not fully scheduled in NB yet. The ranges will be there once it is.') : t('NB 里这批线还没排，排好再读就有号段了。', 'This batch is not scheduled in NB yet. The ranges will be there once it is.')) : t('号段没填上。', 'No ranges were filled in.'),
  };
}

/* ---- 书签「复制派单结果」：把 NB 里真实的派法整张搬过来 ---- */
export interface BoardRow { from: number; to: number; n: number; id: string; name: string; extra: boolean; loose: boolean; /** 最后这几单送掉了，说不准是他的还是下一个人的 */ edge?: number }
export interface BoardLine { base: string; total: number; /** NB 写着整条派完了 */ full: boolean; rows: BoardRow[] }
export interface NbBoard { batchId: string; date: string; lines: BoardLine[] }
/** 书签「复制单量」的表 */
export const isNbTotals = (text: string) => /(^|\n)NB单量\t/.test(text);
export const isNbBoard = (text: string) => /(^|\n)NB派线\t/.test(text);

export function parseNbBoard(text: string): NbBoard | null {
  text = sameNo(text);
  if (!isNbBoard(text)) return null;
  const lines = new Map<string, NbBoard['lines'][number]>(), of = (base: string) => { const l = lines.get(base) ?? { base, total: 0, full: false, rows: [] }; lines.set(base, l); return l; };
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const c = raw.split('\t').map(x => x.trim());
    if (!/^33\d{3}$/.test(c[0]) || !(+c[2] > 0)) continue;
    if (c[1] === '=') { Object.assign(of(c[0]), { total: +c[2], full: c[3] === 'full' }); continue; }
    const r = c[1].match(/^(\+?)(\d+)-(\d+)$/);
    if (r || c[1] === '~') of(c[0]).rows.push({ from: r ? +r[2] : 0, to: r ? +r[3] : 0, n: +c[2], id: c[3] ?? '', name: c[4] ?? '', extra: r?.[1] === '+', loose: !r, ...(+c[5] > 0 ? { edge: +c[5] } : {}) });
  }
  const batch = findBatch(text);
  return { batchId: batch?.batchId ?? '', date: batch?.date ?? '', lines: [...lines.values()].filter(l => l.rows.length) };
}

/** 整条线的几段，飞单不算。交界那几单送掉了、说不准是谁的：网站上核对过的切点落在里面，就照网站的切 */
const mainRows = ({ rows }: BoardLine, old: Line | undefined): BoardRow[] => {
  const main = rows.filter(r => !r.extra).map(r => ({ ...r }));
  main.forEach((r, i) => { const q = main[i + 1], cut = r.edge && q && old && isChecked(old) ? old.rows.find(o => !isExtra(o.row) && o.end >= r.to - r.edge! && o.end < r.to)?.end : 0; if (cut) { q.n += r.to - cut; r.n -= r.to - cut; r.to = cut; q.from = cut + 1; } });
  return main;
};

/**
 * 表里有的线，人、单数、号段都照 NB 换掉；没有的线不动。
 * 留着网站的有两种：NB 里还挂在中介大号上（或者中介换掉的那个人名下），而这一段已经填了他家报的司机，那是等着转单的；整段送完了、NB 里看不到是谁的（号写 ?）。
 * sent：整条派完了，可是少了几单，是已经送掉、不在司机名下的，不是没派。
 */
export function applyNbBoard(routes: RouteData[], table: NbBoard, reg: DriverRegistry, date: string): { routes: RouteData[]; left: { base: string; n: number }[]; sent: { base: string; n: number }[]; loose: string[] } {
  const has = new Set(table.lines.map(l => l.base)), out = routes.filter(r => !has.has(baseOf(r.routeNum))), left: { base: string; n: number }[] = [], sent: typeof left = [], loose: string[] = [];
  const was = buildLines(routes);
  for (const line of table.lines) {
    const { base, total, full, rows } = line, old = was.find(l => l.base === base), main = mainRows(line, old), extra = rows.filter(r => r.extra), k = main.length || 1;
    const make = (r: BoardRow, routeNum: string, routeLocation: string): RouteData => {
      const range = `${r.from}-${r.to}`, before = old?.rows.find(o => isExtra(o.row) === r.extra && o.start === r.from && o.end === r.to)?.row;
      const keep = before?.driverId && (r.id === '?' || before.moveFrom === r.id || (isTeamMain(r.id) && before.driverGroup === teamOfNbId(r.id))) ? { ...(before.moveFrom === r.id ? { moveFrom: r.id } : {}), driverId: before.driverId, driverName: before.driverName, driverGroup: before.driverGroup, driver: before.driver } : null;
      const f = keep ?? driverFields(r.id === '?' ? '' : r.id, reg), stranger = !!r.id && r.id !== '?' && !keep && f.driverGroup === 'Unassigned', name = stranger && r.name ? r.name : f.driverName;
      return { id: `NB-${routeNum}`, routeNum, orderVolume: r.n, ...f, driverName: name, driver: name!, ...(stranger ? { driverGroup: 'Company' } : {}), routeLocation, timeSlot: before?.timeSlot || getDefaultTimeSlot(base, date), scanId: SCAN_ID_MAP[base] || '', ...(r.loose || r.extra ? {} : { nbRange: range }), nbAssigned: r.id };
    };
    main.forEach((r, i) => out.push(make(r, `${base}-${k}-${i + 1}`, placeOf(base, k, i + 1))));
    extra.forEach((r, i) => out.push(make(r, `${base}-${k}-0${i ? `.${i}` : ''}`, t('飞单', 'Stray orders'))));
    const n = total - rows.reduce((s, r) => s + r.n, 0);
    if (n > 0) (full ? sent : left).push({ base, n });
    if (rows.some(r => r.loose)) loose.push(base);
  }
  return { routes: out.sort((a, b) => baseOf(a.routeNum).localeCompare(baseOf(b.routeNum))), left, sent, loose };
}

/**
 * 连着 NB 时，派单结果不问就换上，所以没派完的线先留着网站的：换掉的话，还没派的那几段是谁就没了。
 * 只剩几单飞单没派的，算派完了。网站上本来没有的线照收。
 */
export function doneOnly(table: NbBoard, routes: RouteData[]): { table: NbBoard; kept: { base: string; n: number }[] } {
  const on = new Set(routes.map(r => baseOf(r.routeNum))), kept = table.lines.flatMap(l => { const n = l.full ? 0 : l.total - l.rows.reduce((s, r) => s + (r.id ? r.n : 0), 0); return n > 40 && on.has(l.base) ? [{ base: l.base, n }] : []; });
  return { table: { ...table, lines: table.lines.filter(l => !kept.some(k => k.base === l.base)) }, kept };
}

/** 派单结果里，人和这张表不一样的一处 */
export interface BoardDiff { base: string; text: string }
/**
 * 派单结果和表上排的，哪几段不是一个人。分不出是派错了，还是特意在 NB 里换的，所以列出来让人看，不自己换。
 * 表上的号段照 NB 核对过，就按号比；还是估的，只能按次序比，段数都不一样就整条列出来。
 * 不算的：表上还没定人；中介还没报司机，NB 里是他家的人；还挂在他家大号上；送完了，看不出是谁。
 */
export function boardDiffs(routes: RouteData[], table: NbBoard, reg: DriverRegistry): BoardDiff[] {
  const odd = (row: RouteData, id: string) => /^(wrong|extra)$/.test(assignState({ ...row, nbAssigned: id }, reg)) && !fills(row, id, reg);
  const here = (r: RouteData) => (r.isHold ? 'HOLD' : r.driverName || r.driverId || t('没定', 'nobody')), there = (r: BoardRow) => { const f = driverFields(r.id, reg); return r.id === '?' ? t('看不出是谁', 'unclear') : r.id ? `${r.id} ${(!reg[f.driverId!] && r.name) || f.driverName}` : t('没派', 'nobody'); };
  const lines = buildLines(routes);
  return table.lines.flatMap(line => {
    const { base } = line, old = lines.find(l => l.base === base), nb = mainRows(line, old).filter(r => !r.loose), rows = old?.rows.filter(r => !isExtra(r.row) && r.end >= r.start) ?? [];
    if (!old || !nb.length || rows.every(r => !r.row.driverId && !r.row.isHold)) return [];
    const say = (from: number, to: number, r: RouteData, q: BoardRow): BoardDiff => ({ base, text: t(`${base} 的 ${from}-${to} 表上是 ${here(r)}，NB 里是 ${there(q)}`, `${base} ${from}-${to} is ${here(r)} here, ${there(q)} in NB`) });
    if (isChecked(old)) return rows.flatMap(r => nb.flatMap(q => { const from = Math.max(r.start, q.from), to = Math.min(r.end, q.to); return from <= to && odd(r.row, q.id) ? [say(from, to, r.row, q)] : []; }));
    // 一个人连着跑两段的，NB 里可能合成一段
    const mine = rows.filter((r, i) => !i || here(r.row) !== here(rows[i - 1].row)), given = nb.reduce<BoardRow[]>((all, q) => { const p = all[all.length - 1]; if (p && p.id === q.id) p.to = q.to; else all.push({ ...q }); return all; }, []);
    if (mine.length === given.length) return mine.flatMap((r, i) => (odd(r.row, given[i].id) ? [say(given[i].from, given[i].to, r.row, given[i])] : []));
    return [{ base, text: t(`${base} 表上是 ${mine.map(r => here(r.row)).join('、')}，NB 里是 ${given.map(there).join('、')}`, `${base} is ${mine.map(r => here(r.row)).join(', ')} here, ${given.map(there).join(', ')} in NB`) }];
  });
}
/** 派单结果当成号段表用：号段照 NB，人留着表上的，派错的标红（applyNbTable）。表上核对过的切点不动 */
export const asNbTable = (board: NbBoard, routes: RouteData[]): NbTable => {
  const lines = buildLines(routes);
  return { batchId: board.batchId, date: board.date, lines: board.lines.map(line => {
    const old = lines.find(l => l.base === line.base), parts = mainRows(line, old).filter(r => !r.loose).map(r => ({ from: r.from, to: r.to, driver: r.id })), end = parts[parts.length - 1]?.to ?? 0;
    const own = old && isConfirmed(old) ? zonesOf(old).map(z => ({ from: z.start, to: z.end })) : [], last = own[own.length - 1]; if (last && end >= last.from) last.to = end;
    return { base: line.base, zones: own, soft: [], parts, drivers: [], plan: [], note: '' };
  }) };
};

/** 书签刚派好、派错的几段：线 号段 现在在谁名下，看不出是谁写 ? */
export const isNbGiven = (text: string) => /(^|\n)NB已派\t/.test(text);
/** 记到号段一样的那几段上。miss：网站上没有这一段了 */
export function applyNbGiven(routes: RouteData[], text: string): { routes: RouteData[]; miss: string[] } {
  const at = new Map(buildLines(routes).flatMap(l => l.rows.filter(r => !isExtra(r.row)).map(r => [`${l.base} ${rangeText(r)}`, r.row.id] as const))), to = new Map<string, string>(), miss: string[] = [];
  for (const [, base, range, id] of text.matchAll(/^(33\d{3})\t(\d+-\d+)\t(\d{5}(?:\d{3})?|\?)\s*$/gm)) { const row = at.get(`${base} ${range}`); if (row) to.set(row, id); else miss.push(`${base} ${range}`); }
  return { routes: routes.map(r => (to.has(r.id) && to.get(r.id) !== r.nbAssigned ? { ...r, nbAssigned: to.get(r.id) } : r)), miss };
}

/** NB 里派的和网站上写的是不是一回事。unsure：派掉了，看不出是谁。parked：挂在他家大号上，等报了司机再转单；或者中介换了人，等着从原来那个人名下转 */
export type AssignState = 'unknown' | 'none' | 'ok' | 'wrong' | 'extra' | 'unsure' | 'parked';
export function assignState(row: RouteData, reg: DriverRegistry): AssignState {
  if (row.nbAssigned === undefined) return 'unknown';
  if (!row.nbAssigned) return row.isHold ? 'ok' : 'none';
  if (row.isHold) return 'extra';
  if (row.nbAssigned === '?') return 'unsure';
  if (isTeamMain(row.nbAssigned) && teamOfNbId(row.nbAssigned) === row.driverGroup) return 'parked';
  const nb = nbDriver(row.driverId || '', row.driverGroup, reg);
  return !nb.team && nb.id === row.nbAssigned ? 'ok' : row.moveFrom === row.nbAssigned && !nb.team ? 'parked' : 'wrong';
}

/** 人在网站上换了这一段的司机。NB 里已经派给同一家的另一个子账号，就记下要从谁名下转 */
export function markMove(row: RouteData, reg: DriverRegistry): RouteData {
  const from = row.nbAssigned ?? '', nb = nbDriver(row.driverId || '', row.driverGroup, reg), swap = from.length === 8 && !nb.team && nb.id !== from && !!teamOfNbId(from) && teamOfNbId(from) === teamOfNbId(nb.id);
  return swap ? { ...row, moveFrom: from } : row.moveFrom ? { ...row, moveFrom: undefined } : row;
}

/** 派单时要核对的名字：NB 里登记的全名，不知道就用平时叫的 */
export const shownInNb = (row: RouteData, reg: DriverRegistry): string => reg[row.driverId || '']?.nbName || (/ Team$/.test(row.driverName ?? '') ? '' : row.driverName ?? '');

/**
 * 给书签的派单表：号段核对过、有 NB 号、没休息、NB 里还没派的。书签照它一段一段勾单。
 * 中介还没报司机的，先派到他家大号上（名字写「Kaneza 大号」）；报了以后，还挂在大号上的那段第 5 格写着大号，书签照它转单；中介又换了人的，第 5 格写原来那个人。
 * read：连着 NB 时自己送过去的，只送在 NB 里读到过号段的线。一个人跑的线不用核对号段，可是还没排也派不了。
 */
export function assignList(routes: RouteData[], reg: DriverRegistry, off: Set<string>, batchId: string, read = false): { count: number; text: string } {
  const rows = buildLines(routes).filter(read ? isConfirmed : isChecked).flatMap(l => segments(l).flatMap(s => {
    const nb = nbDriver(s.driverId, s.row.driverGroup, reg), state = assignState(s.row, reg);
    if (s.hold || !s.driverId || !nb.id || off.has(s.driverId)) return [];
    if (state === 'parked') return nb.team ? [] : [[l.base, rangeText(s), nb.id, shownInNb(s.row, reg), s.row.nbAssigned].join('\t')];
    return ['unknown', 'none'].includes(state) ? [[l.base, rangeText(s), nb.id, nb.team ? `${s.row.driverGroup} 大号` : shownInNb(s.row, reg)].join('\t')] : [];
  }));
  return { count: rows.length, text: [`NB派单\t${batchId}`, ...rows].join('\n') };
}
