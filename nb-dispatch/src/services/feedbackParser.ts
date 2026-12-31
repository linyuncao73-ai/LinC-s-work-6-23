import { RouteData, DriverRegistry } from "../types";
import { t as tr } from "../i18n";
import { buildLines, driverKey, isChecked, isTeamMain, looksNb, nbDriver, NB_TEAMS, parseRouteNum, rangeText, teamOfNbId, zonesOf } from "../core/nb";
import { assignState, markMove } from "../core/nbTable";

/** partIdx 0 = the base row; n = the ".n" cut row of that base. */
export interface FeedbackSegment { driverId: string; volume: number | null; partIdx: number; /** 回复里写的司机名字 */ name?: string; /** 他没写号，照名字在他家名单里找到的 */ found?: boolean }
export interface FeedbackOp { routeNum: string; segments: FeedbackSegment[]; /** 读得出来，可是要人看一眼再用的地方 */ ask?: string; /** 他没写线号，这条线是怎么对上的 */ how?: string }

export interface CandidateRoute {
  routeNum: string;
  orderVolume: number;
  driverId: string;
  driverGroup: string;
  /** 这一段剪开给了几家时，都是哪几家 */
  teams?: string[];
  /** 这一段每一截现在是谁：表上写的，和 NB 里派的。只说「某某换成某某」时靠它找到是哪一段 */
  parts?: { idx: number; driverId: string; group: string; nb: string }[];
  /** 发给他的消息里写的地名和号段。他有时只回这个，不回线号 */
  place?: string;
  range?: string;
}

/** 表上每一段，给 parseReply 对线号、对人用 */
export const candidatesOf = (routes: RouteData[]): CandidateRoute[] => { const ranges = new Map(buildLines(routes).filter(isChecked).flatMap(l => zonesOf(l).flatMap(z => z.rows.map(r => [r.row.routeNum, rangeText(z)] as const)))); return routes.filter(r => !r.routeNum.includes('.')).map(r => {
  const rows = routes.filter(x => x.routeNum === r.routeNum || x.routeNum.startsWith(`${r.routeNum}.`));
  return { routeNum: r.routeNum, orderVolume: r.orderVolume, driverId: r.driverId || '', driverGroup: r.driverGroup || '', teams: rows.map(x => x.driverGroup || ''), place: r.routeLocation || '', range: ranges.get(r.routeNum) ?? '',
    parts: rows.map(x => ({ idx: +x.routeNum.slice(r.routeNum.length + 1) || 0, driverId: x.driverId || '', group: x.driverGroup || '', nb: x.nbAssigned || '' })) };
}); };

// ---------------------------------------------------------------------------
// Local (deterministic) parser — instant, offline, no AI quota. Handles the
// five reply styles seen in the field; the AI parser below is the fallback
// for anything it can't read.
// ---------------------------------------------------------------------------

interface RawEntry { driverId: string; routeToken: string; volume: number | null; name?: string; found?: boolean; /** 照抄我们格式时带的 [143]，只有一段拆给几个人时才用得上 */ weak?: number; ask?: string; how?: string }

/** "29-2.1" → { base: "29-2", segIdx: 1 }; "33020-2" → { base: "33020-2", segIdx: 0 } */
function splitSegSuffix(token: string): { base: string; segIdx: number } {
  const m = token.match(/^(.*?)\.(\d+)$/);
  if (m) return { base: m[1], segIdx: parseInt(m[2]) };
  return { base: token, segIdx: 0 };
}

/** Resolves shorthand like "29-2", "33018-1", "33022-4-1" to a candidate routeNum. */
function resolveRoute(baseToken: string, candidates: CandidateRoute[]): string | null {
  const parts = baseToken.split('-').filter(p => p !== '');
  if (parts.length < 2) return null;
  const tokMajor = parts[0];
  const tokSub = parts[parts.length - 1];
  for (const c of candidates) {
    if (c.routeNum === baseToken) return c.routeNum;
    const cp = c.routeNum.split('-');
    const cMajor = cp[0];
    const cSub = cp[cp.length - 1];
    const majorMatch = cMajor === tokMajor || (tokMajor.length >= 2 && cMajor.endsWith(tokMajor));
    if (majorMatch && cSub === tokSub) {
      // 3-part tokens must also match the middle part
      if (parts.length >= 3 && cp.length >= 3 && parts[1] !== cp[1]) continue;
      return c.routeNum;
    }
  }
  return null;
}

const cleanRouteToken = (s: string) => s.replace(/\s+/g, '').replace(/\.+$/, '');

/** WhatsApp copies carry invisible characters (word joiners, ZWSP) and a "[10:33 p.m., 2026-12-23] Alawi:" prefix */
const cleanLine = (line: string) => line.replace(/[\u200B-\u200D\u2060\uFEFF]/g, '')
  .replace(/^\s*\[[^\]]*\d{1,2}:\d{2}[^\]]*\]\s*[^:]{1,40}:\s*/, '')
  .replace(/^\s*\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}[^:]{0,12}?-\s*[^:]{1,40}:\s*/, '').trim();

function parseLine(line: string): RawEntry[] {
  const t = line.replace(/^[•\-\*\s]+/, '').trim();
  if (!t || /^(sum|total|tomorrow|thanks|some changes|driver id\s*$)/i.test(t)) return [];

  // Christ: "Driver ID 19749: 33020 - 2 (1 - 150)"
  let m = t.match(/^Driver\s*ID\s*(\d{3,8})\s*[:：]\s*([\d\s\-.]+?)(?:\((\d+)\s*-\s*(\d+)\))?\s*$/i);
  if (m) {
    const vol = m[3] !== undefined ? parseInt(m[4]) - parseInt(m[3]) + 1 : null;
    return [{ driverId: m[1], routeToken: cleanRouteToken(m[2]), volume: vol }];
  }

  // Our own report format echoed back: "• 15165 @ 06:00 AM (#33018-1) [Orleans E] [147]"
  m = t.match(/^(\d{3,8})\s*@[^(]*\(#\s*([\d\-. ]+)\)(.*)$/);
  if (m) {
    const volMatches = [...(m[3] || '').matchAll(/\[(\d+)\]/g)];
    const vol = volMatches.length > 0 ? parseInt(volMatches[volMatches.length - 1][1]) : null;
    return [{ driverId: m[1], routeToken: cleanRouteToken(m[2]), volume: vol }];
  }

  // Kaneza: "22-1: 20059(190) to 12588(100)" / "22-3: a(x),b(y),c(z)" / "22-4: 19523"
  m = t.match(/^([\d\s\-.]+?)\s*[:：]\s*(.+)$/);
  if (m && /^\d/.test(m[1])) {
    const routeToken = cleanRouteToken(m[1]);
    const rhs = m[2];
    const entries: RawEntry[] = [];
    for (const seg of rhs.matchAll(/(\d{3,8})\s*(?:\(\s*(\d+)\s*\))?/g)) {
      entries.push({ driverId: seg[1], routeToken, volume: seg[2] !== undefined ? parseInt(seg[2]) : null });
    }
    return entries;
  }

  // Parfait: "28715-33018-2. 135pkges" / "29155-33019-1.1"
  m = t.match(/^(\d{4,8})\s*-\s*(33[\d\-. ]+?)\.?\s*(?:(\d+)\s*pk?ge?s?)?\s*$/i);
  if (m) {
    return [{ driverId: m[1], routeToken: cleanRouteToken(m[2]), volume: m[3] !== undefined ? parseInt(m[3]) : null }];
  }

  // Alain / generic: "18944  29-1  #120" / "19994 14-1" / "18944 29-1 120件"
  m = t.match(/^(\d{3,8})\s+([\d\-. ]+?)(?:\s*[#＃]\s*(\d+)|\s+(\d+)\s*件)?\s*$/);
  if (m && m[2].includes('-')) {
    const vol = m[3] !== undefined ? parseInt(m[3]) : m[4] !== undefined ? parseInt(m[4]) : null;
    return [{ driverId: m[1], routeToken: cleanRouteToken(m[2]), volume: vol }];
  }

  return [];
}

// ---------------------------------------------------------------------------
// NB 的回复是「线 + NB 司机号 + 名字」，次序不定，有时线和号分两行写。
// 一行里只要有 NB 号就走这里，不走上面 UniUni 的几种写法。
// ---------------------------------------------------------------------------
const NB_ID = /(?<!\d)(900\d{2}(?:\d{3})?|30880)(?!\d)/g, NB_ID_ONE = new RegExp(NB_ID.source);
/** 18-1、33018-1NB、33018-2-1、18-1.1 */
const TAG = /(?<![\d-])(?:(33\d{3}-\d-\d)|(?:330)?(\d{2}\s?-\s?\d))(?:\s?\.\s?(\d{1,2}))?\s*(?:NB)?(?![\d-])/gi;
const NOT_A_NAME = new Set('nb id ids am pm tbd no route routes line lines driver drivers name names number order orders item items parcel parcels pkg pkgs pcs sum total the for and is on to will do take takes with new please thanks thank ok okay yes hi hello good morning evening tomorrow today tonight now instead change changed changes switch swap replace give assign update updated correction sorry also cover covers covering run runs going team guys confirmed confirm merci bonjour bonsoir c\'est et est pour avec both all need needs but extra can okay sure perfect great thx bro sir boss pkge pkges'.split(' '));

interface NbLine { tags: string[]; people: { id: string; volume: number | null; name: string; found?: boolean }[]; weak?: number }

function volumeIn(text: string): number | null {
  const range = text.match(/(?<![\d-])(\d{1,3})\s*[-–~]\s*(\d{1,3})(?![\d-])/);
  if (range && +range[2] > +range[1]) return +range[2] - +range[1] + 1;
  const n = text.match(/[(#＃]\s*(\d{1,3})(?!\d)/) ?? text.match(/(?<!\d)(\d{1,3})\s*(?:pk?ge?s?|pcs|件|单|orders?|items?|parcels?)(?![a-z])/i);
  return n ? +n[1] : null;
}
const nameIn = (text: string) => (text.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.-]+/g) ?? []).filter(w => !NOT_A_NAME.has(w.toLowerCase().replace(/’/g, "'").replace(/\.$/, ''))).join(' ');

function readNbLine(raw: string): NbLine {
  const boxes = [...raw.matchAll(/\[\s*(\d{1,3})\s*\]/g)];
  const text = raw.replace(/\[[^\]]*\]/g, ' ').replace(/\d{1,2}:\d{2}\s*(?:[ap]\.?m\.?)?/gi, ' ').replace(/\d{1,2}\/\d{1,2}\/\d{2,4}/g, ' ')
    .replace(/(?<!\d)(900\d{2}(?:\d{3})?|30880)\s*-\s*(?=(?:33\d{3}|\d{2})\s?-)/g, '$1 '); // 90017003-33018-2
  const tags = [...text.matchAll(TAG)].map(m => (m[1] ?? m[2]).replace(/\s/g, '') + (m[3] ? `.${m[3]}` : ''));
  const rest = text.replace(TAG, ' '), ids = [...rest.matchAll(NB_ID)];
  const people = ids.map((m, i) => {
    const tail = rest.slice(m.index! + m[0].length, ids[i + 1]?.index), head = rest.slice(i ? ids[i - 1].index! + ids[i - 1][0].length : 0, m.index);
    return { id: m[1], volume: volumeIn(tail), name: ids.length === 1 ? nameIn(`${head} ${tail}`) : nameIn(tail) || (i ? '' : nameIn(head)) };
  });
  return { tags: [...new Set(tags)], people, ...(boxes.length ? { weak: +boxes[boxes.length - 1][1] } : {}) };
}

/** 「A 换成 B」的几种说法。old 在前的和 new 在前的分开 */
const SWAP: [RegExp, boolean][] = [
  [/^(.+?)\s+(?:(?:is\s+|will\s+be\s+)?(?:replaced\s+(?:by|with)|changed\s+(?:to|with)))\s+(.+)$/i, false],
  [/^.*?(?:\b(?:change|switch|swap|replace)\b|把)\s*(.+?)\s*(?:\b(?:to|with|by|for)\b|换成|改成|改为|换为|→|[-=]?>)\s*(.+)$/i, false],
  [/^(.+?)\s*(?:\binstead\s+of\b|\bin\s+place\s+of\b|\b(?:will\s+|is\s+)?replac(?:es|e|ing)\b|\b(?:will\s+)?takes?\s+over\s+(?:for|from)\b|\b(?:will\s+|is\s+)?cover(?:s|ing)?\s+for\b|代替|顶替|替)\s*(.+)$/i, true],
  [/^(.+?)\s*(?:换成|改成|改为|换为|→|[-=]?>|\bto\b)\s*(.+)$/i, false],
];
/** 来不了、请假、对调：要换人的信号，可是没说清换成谁 */
const AWAY = /\b(?:can'?t|cannot|can\s?not|won'?t|not\s+(?:available|coming|working|able)|unavailable|sick|day\s+off|is\s+off|cancel(?:led|ed|s)?|no\s+show|change|switch|swap|replace(?:d|ment)?)\b|来不了|不来|请假|生病|不上班|不能来|跑不了|换/i;

interface Side { id: string; name: string }
/** 一头只能是一个人：一个 NB 号，或者一个名字。带了单数的是拆开送，不是换人 */
const sideOf = (s: string): Side | null => { const ids = [...s.matchAll(NB_ID)].map(m => m[1]), name = nameIn(s.replace(NB_ID, ' ')); return ids.length > 1 || volumeIn(s.replace(NB_ID, ' ')) !== null || !(ids.length || name) ? null : { id: ids[0] ?? '', name }; };
function readSwap(text: string): { old: Side; next: Side } | null {
  const clean = text.replace(/[’‘]/g, "'").replace(TAG, ' ').replace(/\s+/g, ' ').replace(/^[\s:：,，.\-•*]+|[\s.!。！]+$/g, '');
  for (const [re, newFirst] of SWAP) { const m = clean.match(re); if (!m) continue; const a = sideOf(m[1]), b = sideOf(m[2]); if (a && b && !(a.id && a.id === b.id)) return newFirst ? { old: b, next: a } : { old: a, next: b }; }
  return null;
}
/** 表上在跑的中介司机里，谁是这个人。按号找，没号按名字找；表上已经换掉、NB 里还是他的也算 */
function heldBy(who: Side, cands: CandidateRoute[], reg: DriverRegistry) {
  const all = cands.flatMap(c => (c.parts ?? []).filter(p => NB_TEAMS[p.group]).map(p => ({ routeNum: c.routeNum, idx: p.idx, group: p.group, now: nbDriver(p.driverId, p.group, reg).id, nb: p.nb })));
  const named = (id: string) => { const d = reg[driverKey(id, reg)], w: string[] = words(`${d?.nbName ?? ''} ${d?.name ?? ''}`), want = words(who.name); return !!id && !isTeamMain(id) && want.length > 0 && want.every(x => w.includes(x)); };
  const is = (id: string) => (who.id ? id === who.id : named(id)), now = all.filter(p => is(p.now)), hit = now.length ? now : all.filter(p => is(p.nb));
  return { hit, ids: [...new Set(hit.map(p => (is(p.now) ? p.now : p.nb)))] };
}
/** Adam -> 90002001、90002001 -> Adam：是同一个人，在报他的号，不是换人 */
const callsHim = ({ old, next }: { old: Side; next: Side }, reg: DriverRegistry) => { const [a, b] = old.id ? [old, next] : [next, old], d = reg[a.id], w: string[] = words(`${d?.nbName ?? ''} ${d?.name ?? ''}`), want = words(b.name); return !!a.id && !b.id && !a.name && want.length > 0 && want.every(x => w.includes(x)); };
const zoneSay = (routeNum: string, idx = 0) => { const p = parseRouteNum(routeNum); return p ? `${p.base}-${p.zone}${idx ? `.${idx}` : ''}` : routeNum; };

/** 有人、没写哪条线时：who 是他报的人，pick 是他家在表上的几段，让人点一下 */
export interface SkippedLine { line: string; why: string; who?: Side & { found?: boolean }; pick?: { routeNum: string; idx: number }[] }
export interface ParsedReply { ops: FeedbackOp[]; /** 像是在说派工但没用上的行，要人看一眼 */ skipped: SkippedLine[] }

/** 一行里去掉线号、单数，剩下的像名字的字 */
const saidName = (line: string) => nameIn(line.replace(/\[[^\]]*\]/g, ' ').replace(TAG, ' ').replace(/\d+/g, ' '));
/** 他只写了名字：在这几家的子账号里找。每个词都要一模一样，正好一个人才算；不然就说清楚差在哪，让人去问 */
function byName(said: string, teams: string[], reg: DriverRegistry): { id: string } | { why: string; near?: boolean } {
  const want = words(said), crew = Object.keys(reg).filter(id => teams.includes(teamOfNbId(id)) && !isTeamMain(id) && !/ Team$/.test(reg[id].name)).map(id => ({ id, name: reg[id].nbName || reg[id].name }));
  const show = (l: typeof crew) => l.slice(0, 4).map(d => `${d.name} ${d.id}`).join(tr('、', ', '));
  if (!want.length || !crew.length) return { why: '' };
  const hit = crew.filter(d => { const w: string[] = words(d.name); return want.every(x => w.includes(x)); }); if (hit.length === 1) return { id: hit[0].id };
  if (hit.length) return { why: tr(`没报号，叫这个名字的有 ${hit.length} 个：${show(hit)}。问清楚是哪个`, `No ID, and ${hit.length} drivers have this name: ${show(hit)}. Ask which one`) };
  const near = crew.filter(d => sameName(said, d.name));
  return { near: near.length > 0, why: near.length ? tr(`没报号，名字最像的是 ${show(near)}。问清楚`, `No ID. The closest names are ${show(near)}. Ask to be sure`) : tr(`没报号，${teams.join('、')} 的名单里也没有这个名字`, `No ID, and this name is not on the ${teams.join(', ')} list`) };
}

const bareCount = (s: string) => volumeIn(s) ?? (+(s.match(/(?<![\d:.-])\d{1,3}(?![\d:]|\s*(?:[ap]\.?m|h)\b)/i)?.[0] ?? 0) || null);
/** 一段拆给几个人，只写了名字：「Adam 80, Karim 63」「Adam 1-80 Karim 81-143」。不止一个人才算；有一个名字分不清，整行都要问 */
function severalByName(line: string, teams: string[], reg: DriverRegistry): NbLine['people'] | string | null {
  const out: NbLine['people'] = []; let unsure = '', names = 0;
  for (const bit of line.replace(/\[[^\]]*\]/g, ' ').replace(TAG, ' ').split(/[,，、;；/&+]|\band\b|\bet\b|和|(?<=\d\)?)\s+(?=[A-Za-zÀ-ÿ])/i)) {
    const name = nameIn(bit), last = out[out.length - 1];
    if (!name) { if (last && last.volume === null) last.volume = bareCount(bit); continue; }
    const who = byName(name, teams, reg); names++; if (!('id' in who)) { unsure ||= who.why; continue; }
    out.push({ id: who.id, name, volume: bareCount(bit), found: true });
  }
  return unsure ? (names > 1 ? unsure : null) : new Set(out.map(p => p.id)).size > 1 ? out : null;
}

/** 一行写了几条线，每条跟着自己的人：「18-1 Adam, 20-2 Bilal」，拆开读。人在前在后都像的不拆，让人看 */
function splitLine(line: string): string[] {
  const at = [...line.matchAll(TAG)].map(m => ({ from: m.index!, to: m.index! + m[0].length })), last = at.length - 1;
  if (last < 1 || AWAY.test(line)) return [line];
  const someone = (a: number, b: number) => { const s = line.slice(a, b); return NB_ID_ONE.test(s) || !!nameIn(s); };
  const after = at.every((t, i) => someone(t.to, at[i + 1]?.from ?? line.length)), before = at.every((t, i) => someone(at[i - 1]?.to ?? 0, t.from));
  return after === before ? [line] : at.map((t, i) => (after ? line.slice(t.from, at[i + 1]?.from ?? line.length) : line.slice(at[i - 1]?.to ?? 0, i === last ? line.length : t.to)));
}

/** 地名里的 E、W、N、S、M 写成整个词也认 */
const placeRe = (place: string) => new RegExp(`(?<![A-Za-zÀ-ÿ\\d])${place.trim().split(/\s+/).map(w => ({ E: 'E(?:ast)?', W: 'W(?:est)?', N: 'N(?:orth)?', S: 'S(?:outh)?', M: 'M(?:id(?:dle)?)?' })[w] ?? w.replace(/[^\wÀ-ÿ]/g, '\\$&')).join('\\s+')}(?![A-Za-zÀ-ÿ\\d])`, 'gi');
/** 没写线号，写的是我们发给他的地名或号段：换成线号再读。表上正好一段对得上才换。他名字里就有这个词的不算地名 */
function nameRoutes(line: string, cands: CandidateRoute[], how: Map<string, string>, reg?: DriverRegistry): string {
  const id = line.match(NB_ID_ONE)?.[0] ?? '', d = reg?.[id], his = `${d?.nbName ?? ''} ${d?.name ?? ''}`, team = teamOfNbId(id), own = (c: CandidateRoute) => !team || (c.teams ?? [c.driverGroup]).includes(team);
  let out = line;
  const places = cands.filter(c => c.place && placeRe(c.place).test(line)), hit = places.filter(c => !places.some(o => o !== c && o.place!.length > c.place!.length && placeRe(c.place!).test(o.place!)));
  for (const c of hit) if (!placeRe(c.place!).test(his) && hit.filter(o => o.place === c.place).length === 1) { out = out.replace(placeRe(c.place!), ` ${c.routeNum} `); how.set(c.routeNum, tr(`没写线号，照地名 ${c.place} 对上的`, `No route number. Matched by the place, ${c.place}`)); }
  if (out !== line) return out;
  return line.replace(/(?<![\d-])(\d{1,3})\s*[-–~]\s*(\d{1,3})(?![\d-])/g, (s, a, b) => { const same = cands.filter(c => c.range === `${a}-${b}`); if (same.length !== 1 || !own(same[0])) return s; how.set(same[0].routeNum, tr(`没写线号，照号段 ${a}-${b} 对上的`, `No route number. Matched by the range, ${a}-${b}`)); return ` ${same[0].routeNum} `; });
}
/** 「两条都是他」 */
const ALL_OF_THEM = /\bboth\b|\ball\s+(?:of\s+them|(?:the\s+|my\s+)?(?:routes|lines))\b|(?:两|几|三)条都|都是/i;
/** 说这一段没人跑 */
const NOBODY = /\b(?:can'?t|cannot|can\s?not|won'?t|unable|no\s+(?:driver|one|body)|nobody|not\s+(?:available|able)|don'?t\s+have|cancel(?:led|ed)?)\b|没人|没有人|没司机|没有司机|跑不了|不跑|接不了/i;

const pickOne = <K extends string>(key: K, all: (string | undefined)[]) => { const v = all.find(Boolean); return (v ? { [key]: v } : {}) as { [k in K]?: string }; };

/** 整段回复逐行读。规则解析，不联网；读不懂的行不丢，放进 skipped。给了名册，只写名字的也找得到号 */
export function parseReply(text: string, candidates: CandidateRoute[], reg?: DriverRegistry): ParsedReply {
  const entries: (RawEntry & { line: string })[] = [], skipped: SkippedLine[] = [], swaps: FeedbackOp[] = [];
  // 线和号分两行写时先存着：先写线的，等下一行的号；先写号的，后面几行线都归它
  const held: { tags?: { list: string[]; line: string }; person?: { who: NbLine['people'][number]; line: string; used: boolean } } = {};
  const dropTags = () => { if (held.tags) skipped.push({ line: held.tags.line, why: tr('没报司机号', 'No driver ID given') }); held.tags = undefined; };
  const dropPerson = () => { if (held.person && !held.person.used) noLine(held.person.who, held.person.line); held.person = undefined; };
  const NO_LINE = tr('没写是哪条线', 'No route given'), NO_ONE = tr('像是说这一段没人跑。问清楚，要不要给别家', 'This looks like nobody can take the route. Ask, then decide who gets it');
  const add = (tags: string[], people: NbLine['people'], line: string, weak?: number, more: { ask?: string; how?: string } = {}) => {
    for (const routeToken of tags) for (const p of people) entries.push({ driverId: p.id, routeToken, volume: p.volume, line, ...(p.name ? { name: p.name } : {}), ...(p.found ? { found: true } : {}), ...(weak ? { weak } : {}), ...(how.has(routeToken) ? { how: how.get(routeToken) } : {}), ...more });
  };
  /** 报了人、没写线：他家在表上只有一段，或者说了「两条都是」，就对得上；不然列出他家的几段让人点 */
  const how = new Map<string, string>(), noLine = (who: NbLine['people'][number], line: string) => {
    const team = teamOfNbId(who.id), all = isTeamMain(who.id) ? [] : candidates.flatMap(c => (c.parts ?? []).filter(p => p.group === team && team).map(p => ({ routeNum: c.routeNum, idx: p.idx, wait: isTeamMain(p.driverId) })));
    if (!reg || !all.length || AWAY.test(line)) { skipped.push({ line, why: NO_LINE }); return; }
    const said = ALL_OF_THEM.test(line), one = all.length === 1;
    if (one || (said && (all.length === 2 || !/\bboth\b|两条/i.test(line)))) for (const p of all) add([p.routeNum + (p.idx ? `.${p.idx}` : '')], [{ ...who, volume: null }], line, undefined, { how: one ? tr(`没写线号，${team} 家只有这一段`, `No route number. This is ${team}'s only route`) : tr(`他说 ${team} 家的几段都是他`, `The reply says all of ${team}'s routes`) });
    else { const wait = all.filter(p => p.wait); skipped.push({ line, why: NO_LINE, who: { id: who.id, name: who.name || reg[who.id]?.name || '', ...(who.found ? { found: true } : {}) }, pick: (wait.length ? wait : all).map(({ routeNum, idx }) => ({ routeNum, idx })) }); }
  };
  /** 换成线号读的，给人看时还写他的原话 */
  const told = new Map<string, string>();
  // 司机号中间多打了空格或横线：连起来在名册里有，就是它
  const joinId = (l: string) => l.replace(/(?<!\d)(900\d{2})(?:\s|-)(\d{3})(?![\d-])/g, (s, a, b) => (reg?.[a + b] ? a + b : s));
  const lines = text.split(/\r?\n/).map(l => joinId(cleanLine(l))).filter(Boolean).flatMap(splitLine);
  for (const [i, asked] of lines.entries()) {
    let line = asked, x = readNbLine(line);
    if (!x.tags.length && !held.tags) {
      const named = nameRoutes(line, candidates, how, reg);
      if (named !== line) { const [first, ...rest] = splitLine(named); lines.splice(i + 1, 0, ...rest); line = first; x = readNbLine(line); for (const l of [first, ...rest]) told.set(l, asked); }
    }
    // 换人：Adam 换成 Bilal、90002001 -> 90002002。没写线号就看他现在跑哪一段
    const swap = reg && !held.person ? readSwap(line) : null;
    if (reg && swap && !callsHim(swap, reg)) {
      const from = heldBy(swap.old, candidates, reg), who = swap.old.name || swap.old.id, tagged = x.tags.map(splitSegSuffix).map(g => ({ routeNum: resolveRoute(g.base, candidates), idx: g.segIdx }));
      const rows = tagged.length ? from.hit.filter(h => tagged.some(g => g.routeNum === h.routeNum && (g.idx === h.idx || !g.idx))) : from.hit;
      if (from.ids.length > 1) { dropTags(); skipped.push({ line, why: tr(`叫 ${who} 的有 ${from.ids.length} 个：${from.ids.join('、')}。问清楚是哪个`, `${from.ids.length} drivers are called ${who}: ${from.ids.join(', ')}. Ask which one`) }); continue; }
      if (rows.length) {
        const to = swap.next.id ? { id: swap.next.id } : byName(swap.next.name, [...new Set(rows.map(r => r.group))], reg);
        dropTags(); if (!('id' in to)) { skipped.push({ line, why: to.why || tr(`没找到 ${swap.next.name} 的司机号`, `No ID found for ${swap.next.name}`) }); continue; }
        const many = !tagged.length && rows.length > 1 ? tr(`${who} 现在跑 ${rows.map(r => zoneSay(r.routeNum, r.idx)).join('、')}，没说换哪一段。问清楚，要换的再勾`, `${who} runs ${rows.map(r => zoneSay(r.routeNum, r.idx)).join(', ')} and the reply does not say which. Ask, then tick the right ones`) : '';
        for (const r of rows) swaps.push({ routeNum: r.routeNum, segments: [{ driverId: to.id, volume: null, partIdx: r.idx, ...(swap.next.name ? { name: swap.next.name } : {}), ...(swap.next.id ? {} : { found: true }) }], ...(many ? { ask: many } : {}) });
        continue;
      }
      // 是在说换人，可是表上没有前面那个人。写了线号的照平常那样读，下面会让人看一眼
      if (!tagged.length && (swap.old.id ? swap.next.id : 'id' in byName(swap.old.name, Object.keys(NB_TEAMS), reg))) { dropTags(); skipped.push({ line, why: tr(`表上没有派给 ${who} 的线。问清楚是哪条`, `No route on the board is with ${who}. Ask which one`) }); continue; }
    }
    if (reg && !x.people.length && AWAY.test(line.replace(/[’‘]/g, "'"))) {
      const from = [...new Set(line.match(/[A-Za-zÀ-ÿ]{3,}/g) ?? [])].map(name => ({ name, ...heldBy({ id: '', name }, candidates, reg) })).find(f => f.hit.length);
      if (from) { dropTags(); const at = from.hit.map(h => zoneSay(h.routeNum, h.idx)); skipped.push({ line, why: tr(`${from.name} 跑 ${at.join('、')}，像是要换人，没说清换成谁。问清楚`, `${from.name} runs ${at.join(', ')}. This looks like a change, but not who takes over. Ask`) }); continue; }
    }
    const odd = x.people.length ? '' : line.match(/(?<!\d)900\d{3,}(?!\d)/)?.[0] ?? '', oddWhy = odd && tr(`${odd} 位数不对，NB 号是 5 位或 8 位`, `${odd} has the wrong length. NB IDs have 5 or 8 digits`);
    if (x.people.length) {
      if (x.tags.length) { dropTags(); dropPerson(); add(x.tags, x.people, line, x.weak); }
      else if (held.tags) { add(held.tags.list, x.people, line, x.weak); held.tags = undefined; }
      else if (x.people.length === 1) { dropPerson(); held.person = { who: x.people[0], line, used: false }; }
      else skipped.push({ line, why: NO_LINE });
      continue;
    }
    const old = odd ? [] : parseLine(line);
    if (old.length) { dropTags(); entries.push(...old.map(e => ({ ...e, line }))); continue; }
    // 表头、扫描号、合计、客套话
    if (/^\W*(sum|total|tomorrow|thanks|please|we are holding|hold)\b/i.test(line) || /^\D*\d{4}\D*$/.test(line) || (line.includes('|') && /\d\/\d/.test(line))) continue;
    // 只写了名字：18-1 Adam，或者先写线、下一行写名字
    const tags = x.tags.length ? x.tags : held.tags?.list ?? [], said = reg && !held.person && tags.length ? saidName(line) : '';
    if (reg && said) {
      const owners = [...new Set(tags.flatMap(t => { const c = candidates.find(c => c.routeNum === resolveRoute(splitSegSuffix(t).base, candidates)); return c ? c.teams ?? [c.driverGroup] : []; }))].filter(g => NB_TEAMS[g]);
      const who = owners.length ? byName(said, owners, reg) : { why: '', near: false }, crew = owners.length ? severalByName(line, owners, reg) : null, more = Array.isArray(crew) ? crew : null;
      if (x.tags.length && 'id' in who && typeof crew === 'string') { dropTags(); skipped.push({ line, why: crew }); continue; }
      if ('id' in who || more) { if (x.tags.length) dropTags(); held.tags = undefined; add(tags, more ?? [{ id: (who as { id: string }).id, name: said, volume: volumeIn(line.replace(/\[[^\]]*\]/g, ' ').replace(TAG, ' ')), found: true }], line, x.weak, odd ? { ask: tr(`${oddWhy}。照名字找到的是下面这个人，对一下`, `${oddWhy}. The driver below was found by name. Check it`) } : {}); continue; }
      if (x.tags.length && !('near' in who && who.near) && NOBODY.test(line.replace(/[’‘]/g, "'"))) { dropTags(); skipped.push({ line, why: NO_ONE }); continue; }
      if (odd) { dropTags(); skipped.push({ line, why: String(oddWhy) }); continue; }
      if (x.tags.length && who.why) { dropTags(); skipped.push({ line, why: who.why }); continue; }
    }
    // 只有名字，没写线
    if (reg && !x.tags.length && !tags.length && !odd && !/\?|？|^\W*(?:thanks?|thx|merci)\b|\b(?:ok|okay|hi|hey|hello|good|yes|yo|sorry|dear)\b/i.test(line)) {
      const name = saidName(line), who = name ? byName(name, Object.keys(NB_TEAMS), reg) : { why: '' };
      if ('id' in who) { dropPerson(); noLine({ id: who.id, name, volume: null, found: true }, line); continue; }
    }
    if (x.tags.length && !held.person && (odd || NOBODY.test(line.replace(/[’‘]/g, "'")))) { dropTags(); skipped.push({ line, why: oddWhy || NO_ONE }); continue; }
    if (x.tags.length) {
      if (held.person) { add(x.tags, [held.person.who], line); held.person.used = true; }
      else { dropTags(); held.tags = { list: x.tags, line }; }
    } else if (/(?<!\d)\d{4,8}(?!\d)/.test(line)) skipped.push({ line, why: oddWhy || tr('没看懂', 'Could not read this') });
  }
  dropTags(); dropPerson();

  const grouped = new Map<string, { segIdx: number; order: number; e: RawEntry }[]>();
  entries.forEach((e, order) => {
    const { base, segIdx } = splitSegSuffix(e.routeToken);
    const routeNum = resolveRoute(base, candidates);
    if (!routeNum) { skipped.push({ line: e.line, why: tr(`表里没有 ${base} 这一段`, `${base} is not on the board`) }); return; }
    if (!grouped.has(routeNum)) grouped.set(routeNum, []);
    const list = grouped.get(routeNum)!;
    // 同一句话贴了两遍
    if (looksNb(e.driverId) && list.some(i => i.segIdx === segIdx && i.e.driverId === e.driverId && i.e.volume === e.volume && i.e.weak === e.weak)) return;
    list.push({ segIdx, order, e });
  });
  const ops: FeedbackOp[] = [];
  for (const [routeNum, items] of grouped) {
    items.sort((a, b) => a.segIdx - b.segIdx || a.order - b.order);
    // Styles without ".n" suffixes (e.g. Kaneza "22-3: a(x),b(y),c(z)") list
    // several segments under the same index — renumber them sequentially so
    // they re-slice the whole base. Suffixed styles keep their part numbers.
    const idxs = items.map(i => i.segIdx);
    const hasDuplicates = new Set(idxs).size !== idxs.length;
    ops.push({
      routeNum, ...pickOne('ask', items.map(i => i.e.ask)), ...pickOne('how', items.map(i => i.e.how)),
      segments: items.map((i, pos) => ({
        driverId: i.e.driverId, volume: i.e.volume ?? (hasDuplicates ? i.e.weak ?? null : null), partIdx: hasDuplicates ? pos : i.segIdx, ...(i.e.name ? { name: i.e.name } : {}), ...(i.e.found ? { found: true } : {}),
      })),
    });
  }
  // 同一段前面报过人、后面又说换：听后面的
  for (const s of swaps) { const old = ops.findIndex(o => o.routeNum === s.routeNum && o.segments.length === 1 && o.segments[0].partIdx === s.segments[0].partIdx); if (old < 0) ops.push(s); else ops[old] = s; }
  return { ops, skipped: skipped.map(s => ({ ...s, line: told.get(s.line) ?? s.line })) };
}

/** Deterministic parse of the whole reply. Returns [] when nothing matched. */
export const parseFeedbackTextLocal = (text: string, candidates: CandidateRoute[]): FeedbackOp[] => parseReply(text, candidates).ops;

const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{3,}/g) ?? [];
/** 名字有一个词对得上就算同一个人，拼写差一两个字母（前四个字母一样）也算 */
export const sameName = (a: string, b: string) => { const x = words(a), y = words(b); return !x.length || !y.length || x.some(p => y.some(q => p === q || (p.length > 3 && q.length > 3 && p.slice(0, 4) === q.slice(0, 4)))); };

/** 这条回复能不能直接用。返回要问清楚的地方，空的就是没问题。listed：手里的名单是刚从 NB 读来的，名单上没有的号就派不了 */
export function replyProblems(op: FeedbackOp, routes: RouteData[], registry: DriverRegistry, listed = false): string[] {
  const out: string[] = op.ask ? [op.ask] : [], base = routes.find(r => r.routeNum === op.routeNum);
  for (const seg of op.segments) {
    const key = driverKey(seg.driverId, registry), d = registry[key], team = teamOfNbId(seg.driverId);
    const row = (seg.partIdx > 0 && routes.find(r => r.routeNum === `${op.routeNum}.${seg.partIdx}`)) || base, owner = row?.driverGroup || '';
    if (isTeamMain(seg.driverId)) out.push(tr(`${seg.driverId} 是 ${team} 的主号，要具体司机的号`, `${seg.driverId} is ${team}'s main account. Ask for the driver's own ID`));
    else if (team && owner && owner !== 'Unassigned' && owner !== team) out.push(tr(`${seg.driverId} 是 ${team} 的司机，这段是分给 ${owner === 'Company' ? row?.driverName : owner} 的`, `${seg.driverId} is a ${team} driver, but this route belongs to ${owner === 'Company' ? row?.driverName : owner}`));
    else if (!looksNb(seg.driverId) && d && d.group !== 'Company') out.push(tr(`${seg.driverId} 是 UniUni 的号，问中介要 NB 号`, `${seg.driverId} is a UniUni ID. Ask for the NB ID`));
    else if (!looksNb(seg.driverId) && !d) out.push(tr(`${seg.driverId} 不像 NB 司机号`, `${seg.driverId} does not look like an NB driver ID`));
    else if (listed && team && !d?.nbName && Object.entries(registry).some(([id, p]) => p.nbName && teamOfNbId(id) === team)) out.push(tr(`NB 的名单里没有 ${seg.driverId}，多半打错了`, `${seg.driverId} is not on the NB driver list. It is probably a typo`));
    const known = d?.nbName || (d && !/ Team$|^Driver \d/.test(d.name) && !isTeamMain(key) ? d.name : '');
    if (seg.name && known && !sameName(seg.name, known) && !(d && sameName(seg.name, d.name))) out.push(tr(`${seg.driverId} 名册里是 ${known}，回复写的是 ${seg.name}`, `${seg.driverId} is ${known} on the roster, the reply says ${seg.name}`));
  }
  if (op.segments.length > 1 && op.segments.every(s => s.volume === null) && op.segments.some(s => looksNb(s.driverId)) && !routes.some(r => r.routeNum.startsWith(`${op.routeNum}.`)))
    out.push(tr(`同一段报了 ${op.segments.length} 个人，没写怎么分。问清楚是换人还是拆开送`, `${op.segments.length} drivers for one route with no split given. Ask if it is a change or a split`));
  return out;
}

/**
 * Driver IDs mentioned in the feedback that aren't in the registry yet,
 * paired with the broker team of the route they appear on.
 */
export function collectUnknownDrivers(
  ops: FeedbackOp[],
  routes: RouteData[],
  registry: DriverRegistry
): { id: string; group: string; name: string }[] {
  const seen = new Map<string, { group: string; name: string }>();
  for (const op of ops) {
    const baseRoute = routes.find(r => r.routeNum === op.routeNum);
    for (const seg of op.segments) {
      const known = registry[driverKey(seg.driverId, registry)];
      if (!seg.driverId || known || isTeamMain(seg.driverId) || seen.has(seg.driverId)) continue;
      // Prefer the team of the specific cut row (a company base can have a
      // broker-owned ".1" part), falling back to the base row's team.
      const partRoute = seg.partIdx > 0 ? routes.find(r => r.routeNum === `${op.routeNum}.${seg.partIdx}`) : undefined;
      const group = teamOfNbId(seg.driverId) || partRoute?.driverGroup || baseRoute?.driverGroup || 'Unassigned';
      seen.set(seg.driverId, { group, name: seg.name || `${group} Team` });
    }
  }
  return [...seen.entries()].map(([id, x]) => ({ id, ...x }));
}

/**
 * Applies parsed feedback to the route table with PART-UPDATE semantics:
 * each segment targets one specific part (base row or ".n" cut row) and
 * leaves unmentioned parts alone — a company-owned base whose ".1" cut
 * belongs to a broker is updated without touching the company row.
 * Pure function; totals per base route are always preserved.
 */
export function applyFeedbackOps(
  routes: RouteData[],
  ops: FeedbackOp[],
  registry: DriverRegistry
): { routes: RouteData[]; notes: string[] } {
  const notes: string[] = [];
  let result = [...routes];

  for (const op of ops) {
    const baseIdx = result.findIndex(r => r.routeNum === op.routeNum);
    if (baseIdx === -1) {
      notes.push(`${op.routeNum}: 表格里找不到这条线，已跳过`);
      continue;
    }

    // Pull the base row and its numeric ".n" cut rows out as a parts map
    const prefix = `${op.routeNum}.`;
    const isPartRow = (r: RouteData) =>
      r.routeNum.startsWith(prefix) && /^\d+$/.test(r.routeNum.slice(prefix.length));
    const parts = new Map<number, RouteData>();
    parts.set(0, result[baseIdx]);
    for (const r of result) {
      if (isPartRow(r)) parts.set(parseInt(r.routeNum.slice(prefix.length)), r);
    }
    const baseRow = parts.get(0)!;
    result = result.filter(r => r !== baseRow && !isPartRow(r));
    const insertAt = Math.min(baseIdx, result.length);

    const totalBefore = [...parts.values()].reduce((s, r) => s + (Number(r.orderVolume) || 0), 0);

    const describe = (driverId: string, partIdx: number, said?: string) => {
      const d = registry[driverId];
      const fallbackGroup = teamOfNbId(driverId) || parts.get(partIdx)?.driverGroup || baseRow.driverGroup || 'Unassigned';
      return { name: d?.name || said || `Driver ${driverId}`, group: d?.group || fallbackGroup };
    };

    const segs = op.segments.map(s => ({ ...s, driverId: driverKey(s.driverId, registry) })).sort((a, b) => a.partIdx - b.partIdx);
    const baseVolumeExplicit = segs.some(s => s.partIdx === 0 && s.volume !== null);
    const nullCreations: number[] = [];
    let lastExplicitPart: number | null = null;

    for (const seg of segs) {
      const info = describe(seg.driverId, seg.partIdx, seg.name);
      const existing = parts.get(seg.partIdx);
      if (existing) {
        parts.set(seg.partIdx, {
          ...existing,
          driverId: seg.driverId,
          driverName: info.name,
          driver: info.name,
          driverGroup: info.group,
          ...(seg.volume !== null ? { orderVolume: seg.volume } : {}),
          capacityStatus: undefined,
          capacityExcess: 0,
          isDriverOff: false,
        });
      } else {
        parts.set(seg.partIdx, {
          ...baseRow,
          id: `fb-${baseRow.id}-${seg.partIdx}-${Date.now()}`,
          routeNum: `${op.routeNum}.${seg.partIdx}`,
          parentId: baseRow.id,
          isSplit: true,
          driverId: seg.driverId,
          driverName: info.name,
          driver: info.name,
          driverGroup: info.group,
          orderVolume: seg.volume ?? 0,
          capacityStatus: undefined,
          capacityExcess: 0,
          isDriverOff: false,
        });
        if (seg.volume === null) nullCreations.push(seg.partIdx);
      }
      if (seg.volume !== null) lastExplicitPart = seg.partIdx;
    }
    if (parts.size > 1) parts.set(0, { ...parts.get(0)!, isSplit: true });

    // Newly created parts without a stated volume take the remainder
    if (nullCreations.length > 0) {
      const others = [...parts.entries()]
        .filter(([pi]) => !nullCreations.includes(pi))
        .reduce((s, [, r]) => s + (Number(r.orderVolume) || 0), 0);
      const remainder = Math.max(0, totalBefore - others);
      const share = Math.floor(remainder / nullCreations.length);
      let leftover = remainder - share * nullCreations.length;
      for (const pi of nullCreations) {
        const v = share + (leftover > 0 ? 1 : 0);
        if (leftover > 0) leftover--;
        parts.set(pi, { ...parts.get(pi)!, orderVolume: v });
      }
      if (nullCreations.length > 1) notes.push(`${op.routeNum}: 多段未写件数，已平分剩余量`);
    }

    // Keep the platform total for this base route intact
    const totalAfter = [...parts.values()].reduce((s, r) => s + (Number(r.orderVolume) || 0), 0);
    if (totalAfter !== totalBefore) {
      const adjustPart = !baseVolumeExplicit ? 0 : (lastExplicitPart ?? 0);
      const row = parts.get(adjustPart)!;
      const adjusted = (Number(row.orderVolume) || 0) + (totalBefore - totalAfter);
      if (adjusted > 0) {
        parts.set(adjustPart, { ...row, orderVolume: adjusted });
        notes.push(`${op.routeNum}: 为保持货量 ${totalBefore}，${adjustPart === 0 ? '主段' : `第 ${adjustPart} 段`}已调整为 ${adjusted}`);
      } else {
        notes.push(`${op.routeNum}: 反馈件数合计与货量 ${totalBefore} 不符，按反馈原样套用（请检查）`);
      }
    }

    const block = [...parts.entries()].sort((a, b) => a[0] - b[0]).map(([, r]) => r);
    result = [...result.slice(0, insertAt), ...block, ...result.slice(insertAt)];
  }

  return { routes: result, notes };
}

/** 回复填到表上，顺便看清楚每一段在 NB 里要做什么：move 要转单，give 直接派，done 已经是他了 */
export function applyReply(routes: RouteData[], ops: FeedbackOp[], reg: DriverRegistry): { routes: RouteData[]; notes: string[]; touched: { row: RouteData; todo: 'move' | 'give' | 'done' | '' }[] } {
  const had = new Map(routes.map(r => [r.id, r.driverId])), { routes: next, notes } = applyFeedbackOps(routes, ops, reg);
  const told = next.map(r => (had.has(r.id) && had.get(r.id) !== r.driverId ? markMove(r, reg) : r)), hit = new Set(ops.flatMap(o => o.segments.map(s => (s.partIdx ? `${o.routeNum}.${s.partIdx}` : o.routeNum))));
  const todo = (r: RouteData) => { const s = assignState(r, reg), nb = nbDriver(r.driverId || '', r.driverGroup, reg); return !nb.id || nb.team ? '' : s === 'parked' ? 'move' : s === 'none' ? 'give' : s === 'ok' ? 'done' : ''; };
  return { routes: told, notes, touched: told.filter(r => hit.has(r.routeNum)).map(row => ({ row, todo: todo(row) })) };
}

// ---------------------------------------------------------------------------
// Typo guard: a broker only ever re-assigns its OWN routes. When a reply's
// shorthand resolves to the main segment of somebody else's route (a company
// driver's, or another broker's), the broker mistyped the sub-route number —
// e.g. Alain writes "19994 11-2" meaning 11-1, and 11-2 happens to be a
// company driver's line, which then gets taken away silently.
//
// A ".n" cut on somebody else's base is legitimate (that IS how a route gets
// cut over to a broker), so only partIdx 0 counts as a mismatch.
// ---------------------------------------------------------------------------

export interface TeamMismatch {
  opIndex: number;
  routeNum: string;
  currentDriverId: string;
  currentTeam: string;
  /** The one route of the replying broker in the same zone, when unambiguous. */
  suggestRouteNum: string | null;
}

interface MismatchRoute { routeNum: string; driverId?: string; driverGroup?: string }

/** Which broker sent this reply — the most common team among the drivers it names. */
export function inferFeedbackTeam(ops: FeedbackOp[], registry: DriverRegistry): string {
  const tally = new Map<string, number>();
  for (const op of ops) {
    for (const seg of op.segments) {
      const group = registry[seg.driverId]?.group || teamOfNbId(seg.driverId);
      if (!group || group === 'Company' || group === 'Unassigned') continue;
      tally.set(group, (tally.get(group) || 0) + 1);
    }
  }
  let best = '', bestN = 0;
  for (const [group, n] of tally) if (n > bestN) { best = group; bestN = n; }
  return best;
}

export function findTeamMismatches(
  ops: FeedbackOp[],
  routes: MismatchRoute[],
  registry: DriverRegistry
): TeamMismatch[] {
  // 几家的回复一起贴进来也行：每条看自己报的是哪家的司机，看不出来才照整段猜
  const all = inferFeedbackTeam(ops, registry);
  if (!all) return [];

  const targeted = new Set(ops.map(o => o.routeNum));
  const out: TeamMismatch[] = [];

  ops.forEach((op, opIndex) => {
    if (!op.segments.some(s => s.partIdx === 0)) return;
    const team = inferFeedbackTeam([op], registry) || all;
    const route = routes.find(r => r.routeNum === op.routeNum);
    const currentTeam = route?.driverGroup || '';
    if (!route || !currentTeam || currentTeam === 'Unassigned' || currentTeam === team) return;

    // Same zone, owned by the replying broker, and not already covered by
    // another line of the same reply (if it is, the correction is already there).
    const zone = op.routeNum.split('-')[0];
    const mine = routes.filter(r =>
      !r.routeNum.includes('.') &&
      r.routeNum.split('-')[0] === zone &&
      r.driverGroup === team &&
      !targeted.has(r.routeNum)
    );

    out.push({
      opIndex,
      routeNum: op.routeNum,
      currentDriverId: route.driverId || '',
      currentTeam,
      suggestRouteNum: mine.length === 1 ? mine[0].routeNum : null,
    });
  });

  return out;
}
