import { RouteData, DriverRegistry } from "../types";
import { t as tr } from "../i18n";
import { driverKey, isTeamMain, looksNb, NB_TEAMS, teamOfNbId } from "../core/nb";

/** partIdx 0 = the base row; n = the ".n" cut row of that base. */
export interface FeedbackSegment { driverId: string; volume: number | null; partIdx: number; /** 回复里写的司机名字 */ name?: string; /** 他没写号，照名字在他家名单里找到的 */ found?: boolean }
export interface FeedbackOp { routeNum: string; segments: FeedbackSegment[] }

export interface CandidateRoute {
  routeNum: string;
  orderVolume: number;
  driverId: string;
  driverGroup: string;
  /** 这一段剪开给了几家时，都是哪几家 */
  teams?: string[];
}

// ---------------------------------------------------------------------------
// Local (deterministic) parser — instant, offline, no AI quota. Handles the
// five reply styles seen in the field; the AI parser below is the fallback
// for anything it can't read.
// ---------------------------------------------------------------------------

interface RawEntry { driverId: string; routeToken: string; volume: number | null; name?: string; found?: boolean; /** 照抄我们格式时带的 [143]，只有一段拆给几个人时才用得上 */ weak?: number }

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
const NB_ID = /(?<!\d)(900\d{2}(?:\d{3})?|30880)(?!\d)/g;
/** 18-1、33018-1NB、33018-2-1、18-1.1 */
const TAG = /(?<![\d-])(?:(33\d{3}-\d-\d)|(?:330)?(\d{2}\s?-\s?\d))(?:\s?\.\s?(\d{1,2}))?\s*(?:NB)?(?![\d-])/gi;
const NOT_A_NAME = new Set('nb id ids am pm tbd no route routes line lines driver drivers name names number order orders item items parcel parcels pkg pkgs pcs sum total the for and is on to will do take takes with new please thanks thank ok okay yes hi hello good morning evening tomorrow today'.split(' '));

interface NbLine { tags: string[]; people: { id: string; volume: number | null; name: string; found?: boolean }[]; weak?: number }

function volumeIn(text: string): number | null {
  const range = text.match(/(?<![\d-])(\d{1,3})\s*[-–~]\s*(\d{1,3})(?![\d-])/);
  if (range && +range[2] > +range[1]) return +range[2] - +range[1] + 1;
  const n = text.match(/[(#＃]\s*(\d{1,3})(?!\d)/) ?? text.match(/(?<!\d)(\d{1,3})\s*(?:pk?ge?s?|pcs|件|单|orders?|items?|parcels?)(?![a-z])/i);
  return n ? +n[1] : null;
}
const nameIn = (text: string) => (text.match(/[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’.-]+/g) ?? []).filter(w => !NOT_A_NAME.has(w.toLowerCase().replace(/\.$/, ''))).join(' ');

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

export interface SkippedLine { line: string; why: string }
export interface ParsedReply { ops: FeedbackOp[]; /** 像是在说派工但没用上的行，要人看一眼 */ skipped: SkippedLine[] }

/** 一行里去掉线号、单数，剩下的像名字的字 */
const saidName = (line: string) => nameIn(line.replace(/\[[^\]]*\]/g, ' ').replace(TAG, ' ').replace(/\d+\s*[a-z]*/gi, ' '));
/** 他只写了名字：在这几家的子账号里找。每个词都要一模一样，正好一个人才算；不然就说清楚差在哪，让人去问 */
function byName(said: string, teams: string[], reg: DriverRegistry): { id: string } | { why: string } {
  const want = words(said), crew = Object.keys(reg).filter(id => teams.includes(teamOfNbId(id)) && !isTeamMain(id) && !/ Team$/.test(reg[id].name)).map(id => ({ id, name: reg[id].nbName || reg[id].name }));
  const show = (l: typeof crew) => l.slice(0, 4).map(d => `${d.name} ${d.id}`).join(tr('、', ', '));
  if (!want.length || !crew.length) return { why: '' };
  const hit = crew.filter(d => { const w: string[] = words(d.name); return want.every(x => w.includes(x)); }); if (hit.length === 1) return { id: hit[0].id };
  if (hit.length) return { why: tr(`没报号，叫这个名字的有 ${hit.length} 个：${show(hit)}。问清楚是哪个`, `No ID, and ${hit.length} drivers have this name: ${show(hit)}. Ask which one`) };
  const near = crew.filter(d => sameName(said, d.name));
  return { why: near.length ? tr(`没报号，名字最像的是 ${show(near)}。问清楚`, `No ID. The closest names are ${show(near)}. Ask to be sure`) : tr(`没报号，${teams.join('、')} 的名单里也没有这个名字`, `No ID, and this name is not on the ${teams.join(', ')} list`) };
}

/** 整段回复逐行读。规则解析，不联网；读不懂的行不丢，放进 skipped。给了名册，只写名字的也找得到号 */
export function parseReply(text: string, candidates: CandidateRoute[], reg?: DriverRegistry): ParsedReply {
  const entries: (RawEntry & { line: string })[] = [], skipped: SkippedLine[] = [];
  // 线和号分两行写时先存着：先写线的，等下一行的号；先写号的，后面几行线都归它
  const held: { tags?: { list: string[]; line: string }; person?: { who: NbLine['people'][number]; line: string; used: boolean } } = {};
  const dropTags = () => { if (held.tags) skipped.push({ line: held.tags.line, why: tr('没报司机号', 'No driver ID given') }); held.tags = undefined; };
  const dropPerson = () => { if (held.person && !held.person.used) skipped.push({ line: held.person.line, why: NO_LINE }); held.person = undefined; };
  const NO_LINE = tr('没写是哪条线', 'No route given');
  const add = (tags: string[], people: NbLine['people'], line: string, weak?: number) => {
    for (const routeToken of tags) for (const p of people) entries.push({ driverId: p.id, routeToken, volume: p.volume, line, ...(p.name ? { name: p.name } : {}), ...(p.found ? { found: true } : {}), ...(weak ? { weak } : {}) });
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = cleanLine(raw);
    if (!line) continue;
    const x = readNbLine(line);
    if (x.people.length) {
      if (x.tags.length) { dropTags(); dropPerson(); add(x.tags, x.people, line, x.weak); }
      else if (held.tags) { add(held.tags.list, x.people, line, x.weak); held.tags = undefined; }
      else if (x.people.length === 1) { dropPerson(); held.person = { who: x.people[0], line, used: false }; }
      else skipped.push({ line, why: NO_LINE });
      continue;
    }
    const old = parseLine(line);
    if (old.length) { dropTags(); entries.push(...old.map(e => ({ ...e, line }))); continue; }
    // 表头、扫描号、合计、客套话
    if (/^\W*(sum|total|tomorrow|thanks|please|we are holding|hold)\b/i.test(line) || /^\D*\d{4}\D*$/.test(line) || (line.includes('|') && /\d\/\d/.test(line))) continue;
    // 只写了名字：18-1 Adam，或者先写线、下一行写名字
    const tags = x.tags.length ? x.tags : held.tags?.list ?? [], said = reg && !held.person && tags.length ? saidName(line) : '';
    if (reg && said) {
      const owners = [...new Set(tags.flatMap(t => { const c = candidates.find(c => c.routeNum === resolveRoute(splitSegSuffix(t).base, candidates)); return c ? c.teams ?? [c.driverGroup] : []; }))].filter(g => NB_TEAMS[g]);
      const who = owners.length ? byName(said, owners, reg) : { why: '' };
      if ('id' in who) { if (x.tags.length) dropTags(); held.tags = undefined; add(tags, [{ id: who.id, name: said, volume: volumeIn(line.replace(TAG, ' ')), found: true }], line, x.weak); continue; }
      if (x.tags.length && who.why) { dropTags(); skipped.push({ line, why: who.why }); continue; }
    }
    if (x.tags.length) {
      if (held.person) { add(x.tags, [held.person.who], line); held.person.used = true; }
      else { dropTags(); held.tags = { list: x.tags, line }; }
    } else if (/(?<!\d)\d{4,8}(?!\d)/.test(line)) skipped.push({ line, why: tr('没看懂', 'Could not read this') });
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
      routeNum,
      segments: items.map((i, pos) => ({
        driverId: i.e.driverId, volume: i.e.volume ?? (hasDuplicates ? i.e.weak ?? null : null), partIdx: hasDuplicates ? pos : i.segIdx, ...(i.e.name ? { name: i.e.name } : {}), ...(i.e.found ? { found: true } : {}),
      })),
    });
  }
  return { ops, skipped };
}

/** Deterministic parse of the whole reply. Returns [] when nothing matched. */
export const parseFeedbackTextLocal = (text: string, candidates: CandidateRoute[]): FeedbackOp[] => parseReply(text, candidates).ops;

const words = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{3,}/g) ?? [];
/** 名字有一个词对得上就算同一个人，拼写差一两个字母（前四个字母一样）也算 */
export const sameName = (a: string, b: string) => { const x = words(a), y = words(b); return !x.length || !y.length || x.some(p => y.some(q => p === q || (p.length > 3 && q.length > 3 && p.slice(0, 4) === q.slice(0, 4)))); };

/** 这条回复能不能直接用。返回要问清楚的地方，空的就是没问题 */
export function replyProblems(op: FeedbackOp, routes: RouteData[], registry: DriverRegistry): string[] {
  const out: string[] = [], base = routes.find(r => r.routeNum === op.routeNum);
  for (const seg of op.segments) {
    const key = driverKey(seg.driverId, registry), d = registry[key], team = teamOfNbId(seg.driverId);
    const row = (seg.partIdx > 0 && routes.find(r => r.routeNum === `${op.routeNum}.${seg.partIdx}`)) || base, owner = row?.driverGroup || '';
    if (isTeamMain(seg.driverId)) out.push(tr(`${seg.driverId} 是 ${team} 的主号，要具体司机的号`, `${seg.driverId} is ${team}'s main account. Ask for the driver's own ID`));
    else if (team && owner && owner !== 'Unassigned' && owner !== team) out.push(tr(`${seg.driverId} 是 ${team} 的司机，这段是分给 ${owner === 'Company' ? row?.driverName : owner} 的`, `${seg.driverId} is a ${team} driver, but this route belongs to ${owner === 'Company' ? row?.driverName : owner}`));
    else if (!looksNb(seg.driverId) && d && d.group !== 'Company') out.push(tr(`${seg.driverId} 是 UniUni 的号，问中介要 NB 号`, `${seg.driverId} is a UniUni ID. Ask for the NB ID`));
    else if (!looksNb(seg.driverId) && !d) out.push(tr(`${seg.driverId} 不像 NB 司机号`, `${seg.driverId} does not look like an NB driver ID`));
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
  const team = inferFeedbackTeam(ops, registry);
  if (!team) return [];

  const targeted = new Set(ops.map(o => o.routeNum));
  const out: TeamMismatch[] = [];

  ops.forEach((op, opIndex) => {
    if (!op.segments.some(s => s.partIdx === 0)) return;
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
