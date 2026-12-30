import { SCAN_ID_MAP, type DriverRegistry, type RouteData } from '../types';
import { buildLines, isChecked, nbDriver, NB_TEAMS, rangeText, zonesOf, type Line } from './nb';

/** 一条群消息。中介每家一条，个人司机合成一条 DISPATCH。格式是和大家说好的，改之前先问 Lin */
export interface GroupMessage {
  /** 中介名，个人司机是 'Company' */
  team: string;
  text: string;
  segments: number;
  orders: number;
  /** 还没报司机的段数 */
  tbd: number;
}

interface Item { line: Line; row: RouteData; zone: string; range: string; checked: boolean }

const itemLine = (x: Item, own: boolean, reg: DriverRegistry): string => {
  const nb = nbDriver(x.row.driverId || '', x.row.driverGroup, reg), name = x.row.driverName || '';
  const known = !!nb.id && !nb.team;
  // 个人司机没有 NB 号时绝不写 UniUni 号；中介名下司机没有真名（叫 "Kaneza Team"）时只写号
  const who = own ? `${known ? nb.id : 'TBD'} - ${name}` : known ? nb.id + (name && !/ Team$|^Driver \d/.test(name) ? ` - ${name}` : '') : 'TBD';
  const n = `${x.checked ? '' : '≈'}${x.row.orderVolume}`;
  return `• ${who}${x.row.timeSlot ? ` @ ${x.row.timeSlot}` : ''} (#${x.zone})${x.row.routeLocation ? ` [${x.row.routeLocation}]` : ''}${x.checked ? ` [${x.range}]` : ''}${own ? '' : ` [${n}]`}`;
};

export function groupMessages(routes: RouteData[], reg: DriverRegistry, info: { date: string; batchId: string }): GroupMessage[] {
  const items: Item[] = buildLines(routes).flatMap(line => zonesOf(line).flatMap(z => z.rows.filter(r => r.end >= r.start)
    .map(r => ({ line, row: r.row, zone: z.name, range: rangeText(r), checked: isChecked(line) }))));
  const batch = /^(FIRST|SECOND|THIRD|FOURTH|FIFTH|YOWSBT|OSUB)/.test(info.batchId) ? ` | ${info.batchId}` : '';
  return ['Company', ...Object.keys(NB_TEAMS)].flatMap(team => {
    const mine = items.filter(x => x.row.driverGroup === team), go = mine.filter(x => !x.row.isHold), hold = mine.filter(x => x.row.isHold);
    if (!mine.length) return [];
    const own = team === 'Company', orders = go.reduce((n, x) => n + x.row.orderVolume, 0);
    const tbd = own ? 0 : go.filter(x => { const nb = nbDriver(x.row.driverId || '', x.row.driverGroup, reg); return !nb.id || nb.team; }).length;
    const out = [own ? `*DISPATCH* | ${info.date}` : `*${team.toUpperCase()}* | ${info.date}${batch}`];
    // 同一个扫描号归一组，按线号从小到大
    for (const line of new Set(go.map(x => x.line))) {
      out.push('', `📍 *${SCAN_ID_MAP[line.base] ?? line.base}*`, ...go.filter(x => x.line === line).map(x => itemLine(x, own, reg)));
    }
    out.push('', `*Sum:* ${go.length} ${go.length === 1 ? 'Route' : 'Routes'}${own ? '' : ` / ${orders} items`}`);
    if (hold.length) out.push('', `We are holding ${hold.map(x => x.zone).join(', ')}`);
    out.push('', tbd ? "Tomorrow's NB routes. Please send me the driver name and NB driver ID for each route, thanks" : "Tomorrow's NB routes, thanks");
    return [{ team, text: out.join('\n'), segments: go.length, orders, tbd }];
  });
}

/** 中介报了司机以后，消息里只有「谁跑」变了：那是他自己报的，不用再发给他。线、号段、单数变了才要重发 */
export const sameAsk = (a: string, b: string): boolean => {
  const core = (s: string) => s.replace(/^• .*?(?=( @ [^(]*)?\(#)/gm, '• ').replace(/^Tomorrow's NB routes.*$/m, '');
  return a === b || (!a.startsWith('*DISPATCH*') && core(a) === core(b));
};
/** 催他报还没报的那几段 */
export const chaseText = (team: string, date: string, left: { zone: string; range: string; n: number }[]): string =>
  [`*${team.toUpperCase()}* | ${date}`, '', 'Still waiting for a driver on:', ...left.map(x => `• #${x.zone}${x.range && ` [${x.range}]`} [${x.n}]`), '', 'Please send me the driver name and NB driver ID for each route, thanks'].join('\n');

/** 发过之后又改了，重发时要写明换掉旧的 */
export const REPLACES = 'Please use this version, it replaces the earlier one';
export const asCorrection = (text: string) => text.replace('\n', `\n${REPLACES}\n`);
