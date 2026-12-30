import { AGENCIES, type DriverRegistry, type RouteData } from '../types';
import { driverFields, isTeamMain, NB_IDS, NB_TEAMS, teamOfNbId } from './nb';

export interface RosterImport { registry: DriverRegistry; /** 对上了号的个人司机 */ matched: number; /** 新加的中介司机 */ added: number; skipped: string[] }

/** 从「YOW NB 司机号总表」整张复制粘进来：表头认列，次序和多出来的列都没关系 */
export function parseNbRoster(text: string, reg: DriverRegistry): RosterImport | null {
  const rows = text.replace(/\r/g, '').split('\n').map(l => l.split('\t').map(c => c.trim()));
  const h = rows.findIndex(r => r.some(c => /NB.*号|NB.*ID/i.test(c)) && r.some(c => /姓名|名字|^name/i.test(c)));
  if (h < 0) return null;
  const col = (re: RegExp) => rows[h].findIndex(c => re.test(c));
  const c = { nb: col(/NB.*号|NB.*ID/i), name: col(/姓名|名字|^name/i), team: col(/归属|team|中介/i), type: col(/类型|type/i), uni: col(/uni/i) };
  const out: RosterImport = { registry: { ...reg }, matched: 0, added: 0, skipped: [] };
  for (const r of rows.slice(h + 1)) {
    const nb = (r[c.nb] ?? '').replace(/\D/g, ''), name = r[c.name] ?? '', team = r[c.team] || teamOfNbId(nb), uni = c.uni >= 0 ? (r[c.uni] ?? '').replace(/\D/g, '') : '';
    if (!nb || !name) continue;
    if (isTeamMain(nb)) continue; // 主号代码里有
    const own = uni || Object.keys(NB_IDS).find(k => NB_IDS[k] === nb && reg[k]?.group === 'Company');
    if (own && (reg[own] || /公司|company/i.test(team))) {
      const old = out.registry[own];
      out.registry[own] = { ...(old ?? { name: name.split(/\s+/)[0], group: 'Company' }), nbName: name, ...(NB_IDS[own] === nb ? {} : { nbId: nb }) };
      out.matched++;
    } else if (AGENCIES.includes(team) && /^\d{8}$/.test(nb)) {
      if (!out.registry[nb]) out.added++;
      out.registry[nb] = { ...out.registry[nb], name, group: team, nbName: name, edited: true, temp: undefined };
    } else out.skipped.push(`${nb} ${name}`);
  }
  return out;
}

/** 书签从 NB 里读来的司机名单（helper/core.js 的 peopleText）。NB 里登记着的就是能派的，不用再粘贴总表 */
export const isNbPeople = (text: string) => /^NB名单\t/.test(text);
/** 并进名册。人在「司机」页删掉的不加回来。没有变化就把原来那一份还回去 */
export function takePeople(text: string, reg: DriverRegistry, deleted: string[]): DriverRegistry {
  const got = parseNbRoster(text, reg)?.registry; if (!got) return reg;
  const next = Object.fromEntries(Object.entries(got).filter(([id]) => reg[id] || !deleted.includes(id)));
  return JSON.stringify(next) === JSON.stringify(reg) ? reg : next;
}
const nameless = (r: RouteData) => !!r.driverId && r.driverId !== NB_TEAMS[r.driverGroup ?? ''] && / Team$/.test(r.driverName ?? '');
/** 表上只写着「Alawi Team」的子账号，名册里有真名就换上 */
export const nameRows = (routes: RouteData[], reg: DriverRegistry): RouteData[] => (routes.some(r => nameless(r) && driverFields(r.driverId!, reg).driverName !== r.driverName) ? routes.map(r => (nameless(r) ? { ...r, ...driverFields(r.driverId!, reg) } : r)) : routes);
