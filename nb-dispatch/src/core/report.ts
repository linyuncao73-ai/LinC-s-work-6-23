import type { Driver, Team } from './config';
import type { Plan } from './plan';

export const SCAN_IDS: Record<string, string> = {
  '33011': '8257', '33012': '8258', '33014': '8259', '33015': '8260', '33017': '8217', '33018': '8218', '33019': '8219', '33020': '8220', '33022': '8222',
  '33024': '8224', '33025': '8225', '33026': '8226', '33029': '8229', '33030': '8230', '33034': '8234', '33045': '8245', '33050': '8250', '33055': '8255',
};
const EIGHT = ['33022', '33024', '33025', '33029'];

/** 群消息，沿用旧工具的格式，中介按这个对账 */
export function teamMessage(plan: Plan, team: Team, drivers: Record<string, Driver>, date: string, batch: string): string {
  const company = team === 'Company';
  const mine = plan.routes.map(r => ({ r, us: r.units.filter(u => (drivers[u.driverId]?.team ?? 'Unassigned') === team) })).filter(x => x.us.length);
  let msg = `*${company ? 'DISPATCH' : team.toUpperCase()}* | ${date}${!company && batch ? ` | ${batch}` : ''}\n`;
  let n = 0, total = 0;
  for (const { r, us } of mine) {
    msg += `\n📍 *${SCAN_IDS[r.route]}*\n`;
    for (const u of [...us].sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }))) {
      n++; total += u.orders.length;
      const zone = u.subs.map(s => s.name).filter(Boolean).join(' + ');
      msg += `• ${u.driverId}${company ? ` - ${drivers[u.driverId].name}` : ''} @ ${EIGHT.includes(r.route) ? '08' : '06'}:00 AM (#${r.route}-${u.subs.map(s => s.index + 1).join('+')})${zone ? ` [${zone}]` : ''}${company ? '' : ` [${u.orders.length}]`}\n`;
    }
  }
  msg += `\n*Sum:* ${n} Routes${company ? '' : ` / ${total} items`}\n\nTomorrow's routes, thanks`;
  const held = plan.routes.flatMap(r => r.subs.filter(s => s.held && drivers[s.driverId]?.team === team).map(s => `${r.route}-${s.index + 1}`));
  if (held.length) msg += `\nWe are holding ${held.join('，')}`;
  return msg;
}
