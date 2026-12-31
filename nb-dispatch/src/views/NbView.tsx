import { useEffect, useMemo, useState } from 'react';
import type { DriverRegistry, RouteData } from '../types';
import { DRIVER_MAX_CAPACITIES } from '../types';
import { LINES, ROUTE_NAMES, TEMPLATES } from '../core/config';
import { applyNbRanges, buildLines, defaultK, isChecked, isConfirmed, lineInfo, nbDriver, rangeText, segments, zonesOf, type Line, type Patches, type Segment } from '../core/nb';
import { assignList, assignState, shownInNb, type TableSay, type planDiffs } from '../core/nbTable';
import { otherBookmark } from '../bookmarklet';
import type { Live } from '../core/nbLink';
import type { Ask } from '../link';
import { t } from '../i18n';
import MapView, { COLORS } from '../MapView';
import OldBookmark from './OldBookmark';

interface Props {
  routes: RouteData[]; registry: DriverRegistry; off: Set<string>; batchId: string;
  onPatch: (p: Patches) => void; onOpenEditor: () => void; onReply: () => void;
  /** null = 不是书签的表。结果在 report 里 */
  onTable: (text: string) => TableSay | true | null;
  report: TableSay | null;
  /** 侧边栏的 Claude 分的人和这里不一样的段。true = 照它的改 */
  planDiff: ReturnType<typeof planDiffs>; onPlan: (yes: boolean) => void;
  onSetK: (base: string, k: number) => void;
  /** 和 NB 连着：起点终点、区名、号段、派单表都在书签面板里，这一页只用来看 */
  linked: boolean;
  /** NB 那边正在排哪条、每条线到哪了 */ live: Live | null;
  /** 去 NB，请书签排这条、勾这一段。没连着、书签太旧、两边不是一批，就没有 */ onNb?: (a: Ask) => void;
}
interface Item { label: string; text: string; hint: string; setup: boolean; /** 中介还没报人，这一步是先派到大号 */ big?: boolean; /** 单数、号段或人变了，key 就变，要重做 */ key: string; done: boolean }
/** 每条线点过复制的步骤 */
type Progress = Record<string, string[]>;

const point = (p: readonly number[]) => `${p[0]}, ${p[1]}`;
const idOf = (s: Segment, reg: DriverRegistry) => nbDriver(s.driverId, s.row.driverGroup, reg);
const endsOf = (line: Line) => lineInfo(line.base, line.rows.map(r => r.row)).info ?? LINES[`${line.base}-${defaultK(line.base)}`];
const colorOf = (zone: number) => COLORS[(zone - 1) % COLORS.length];

function itemsOf(line: Line, reg: DriverRegistry, clicked: Set<string>): Item[] {
  const ends = endsOf(line), zones = zonesOf(line), confirmed = isConfirmed(line), out: Item[] = [];
  const setup = (label: string, text: string, hint: string) => { const key = `${label}|${text}|${line.total}`; out.push({ label, text, hint, setup: true, key, done: confirmed || clicked.has(key) }); };
  if (ends) {
    setup(t('起点', 'Start'), point(ends.start), t(`在 NB 的书签面板上点 ${line.base}：整条线勾好，起点、终点都填好。NB 那两格不能粘贴，自己填就点它旁边的「地图选点」，再点地图上这个位置。`, `Press ${line.base} in the bookmark panel in NB. It ticks the line and fills in both start and end. You cannot paste into those two boxes in NB. To set one by hand, press 「地图选点」 (pick on map) next to it and click this spot on the map.`));
    setup(t('终点', 'End'), point(ends.end), t(`起点、终点都有了，点「排单」，选「单区域排单」→「开始排单」。弹出几种结果时，点「深度优先」那个的「应用此结果」。`, `With both start and end filled in, press 「排单」 (schedule), choose 「单区域排单」 → 「开始排单」. When the results pop up, press 「应用此结果」 (apply) on the 「深度优先」 one.`)
      + (zones.length > 1 ? '' : t('再点「应用路径」，出现「已入库」后，点「结束排单并清空」→「确定清空」，做下一条线。', ' Then press 「应用路径」. After 「已入库」 (saved), press 「结束排单并清空」 → 「确定清空」 and go to the next line.')));
  }
  if (zones.length > 1) zones.forEach((z, i) => setup(t(`第 ${z.zone} 区的名字`, `Zone ${z.zone} name`), z.name,
    t(`点「区域框选」→「新建」，照下面的地图圈第 ${z.zone} 区，再点它的「改名」粘贴。`, `Press 「区域框选」 (zones) → 「新建」 (new). Draw zone ${z.zone} from the map below, press its 「改名」 (rename) and paste.`)
    + (i === 0 ? t('一定要按 1、2、3 的次序圈，号码是照这个次序编的。', ' Draw them in the order 1, 2, 3. The numbers follow that order.') : '')
    + (i === zones.length - 1 ? t('还有「未分组」的单，点「自动分配未分组」。再点「确认并入库」，弹窗里再点一次，出现「已入库」后，点「结束排单并清空」→「确定清空」，做下一条线。', ' If any orders are still 「未分组」 (ungrouped), press 「自动分配未分组」. Then press 「确认并入库」 (save), and again in the pop-up. After 「已入库」 (saved), press 「结束排单并清空」 → 「确定清空」 and go to the next line.') : '')));
  // 号段没核对过就不给派司机的步骤，免得照估的数去派；中介还没报人的，先派到他家大号上
  if (isChecked(line)) for (const s of segments(line)) {
    const nb = s.hold || !s.driverId ? { id: '' } : idOf(s, reg), key = `${rangeText(s)}|${nb.id}`, name = shownInNb(s.row, reg);
    const parked = assignState(s.row, reg) === 'parked';
    if (!nb.id || (nb.team && parked)) continue;
    out.push({ label: nb.team ? t(`${rangeText(s)} 先派到 ${s.row.driverGroup} 大号`, `${rangeText(s)}: ${s.row.driverGroup} main ID for now`) : t(`${rangeText(s)} 的司机`, `Driver for ${rangeText(s)}`), text: nb.id, setup: false, big: nb.team, key, done: assignState(s.row, reg) === 'ok' || clicked.has(key),
      hint: parked ? t(`这段现在在 ${s.row.nbAssigned} 名下。NB 右边「司机」里点开 ${s.row.nbAssigned}，找到 ${line.base} 这 ${s.count} 单的规划号，点「全选」→「转单」，搜这个号，核对名字再确认。`, `These orders are under ${s.row.nbAssigned} now. In the 「司机」 (drivers) tab open ${s.row.nbAssigned}, find the plan with ${s.count} orders on ${line.base}, press 「全选」 → 「转单」 (transfer), search this ID and check the name before confirming.`) : t(`在 NB 勾好 ${rangeText(s)}，看清是 ${s.count} 单，再点「分配司机」，搜这个号，${nb.team ? '号对上了' : name ? `名字是 ${name} ` : '名字和中介报的一样'}才点「确认派单」。`, `In NB tick ${rangeText(s)}. Make sure it says ${s.count} orders. Press 「分配司机」 (assign), search this ID, and only confirm if ${nb.team ? 'the ID matches' : name ? `the name is ${name}` : 'the name matches what the broker sent'}.`) });
  }
  return out;
}

export default function NbView({ routes, registry, off, batchId, onPatch, onOpenEditor, onReply, onTable, report, planDiff, onPlan, onSetK, linked, live, onNb }: Props) {
  const lines = useMemo(() => buildLines(routes).filter(l => l.total > 0), [routes]);
  const [base, setBase] = useState('');
  // NB 那边换了条线，这里跟着翻到那条
  const inNb = live?.no; useEffect(() => { if (inNb) { setBase(inNb); setRangeError(''); } }, [inNb]);
  const [progress, setProgress] = useState<Progress>(() => { try { return JSON.parse(localStorage.getItem('nb_steps2') || '{}'); } catch { return {}; } });
  const [copied, setCopied] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [rangeError, setRangeError] = useState('');
  const [notTable, setNotTable] = useState(false);
  const [oldBookmark, setOldBookmark] = useState(false);
  useEffect(() => { try { localStorage.setItem('nb_steps2', JSON.stringify(progress)); } catch { /* 存不了就只在本页有效 */ } }, [progress]);

  const info = useMemo(() => lines.map(line => {
    const clicked = new Set(Array.isArray(progress[line.base]) ? progress[line.base] : []);
    const items = itemsOf(line, registry, clicked), segs = segments(line), checked = isChecked(line);
    const states = segs.map(s => assignState(s.row, registry)), sum: Record<string, number> = {};
    segs.forEach(s => { if (!s.hold && s.driverId) sum[s.driverId] = (sum[s.driverId] ?? 0) + s.count; });
    const issues = segs.flatMap((s, i) => {
      const nb = idOf(s, registry), name = s.row.driverName || s.driverId;
      if (states[i] === 'extra') { const who = s.row.nbAssigned!.startsWith('?') ? '' : ` ${s.row.nbAssigned}`; return [t(`${s.zone} 是 HOLD，NB 里却派掉了${who}`, `${s.zone} is on hold but assigned in NB${who && `:${who}`}`)]; }
      if (s.hold) return [];
      if (!s.driverId) return [t(`${s.zone} 还没定谁跑`, `${s.zone} has no driver`)];
      const cap = registry[s.driverId]?.maxCapacity ?? DRIVER_MAX_CAPACITIES[s.driverId], wrong = states[i] === 'wrong' && (!nb.team || s.row.nbAssigned);
      return [
        ...(states[i] === 'unsure' ? [t(`${rangeText(s)} 在 NB 里派掉了，看不出是谁的。去 NB 右边「司机」里看`, `${rangeText(s)} is assigned in NB, but it is not clear to whom. Look in the 「司机」 (drivers) tab in NB`)] : []),
        ...(wrong ? [s.row.nbAssigned!.startsWith('?') ? t(`${rangeText(s)} 在 NB 里没派完整，或者派给了几个人`, `${rangeText(s)} is only partly assigned in NB, or split between drivers`) : t(`${rangeText(s)} 在 NB 里派的是 ${s.row.nbAssigned}，这里是 ${nb.team ? s.row.driverGroup : `${nb.id} ${name}`}`, `${rangeText(s)} is assigned to ${s.row.nbAssigned} in NB, but it should be ${nb.team ? s.row.driverGroup : `${nb.id} ${name}`}`)] : []),
        ...(nb.id ? [] : [t(`${name} 没有 NB 号`, `${name} has no NB ID`)]),
        ...(off.has(s.driverId) ? [t(`${name} 休息`, `${name} is off`)] : []),
        ...(cap && sum[s.driverId] > cap ? [t(`${name} ${sum[s.driverId]} 单，上限 ${cap}`, `${name} has ${sum[s.driverId]} orders, limit ${cap}`)] : []),
      ];
    }).filter((x, i, a) => a.indexOf(x) === i);
    segs.forEach((s, i) => { const nb = idOf(s, registry); if (states[i] === 'parked' && nb.id && !nb.team) issues.push(t(`${rangeText(s)} 还在 ${s.row.nbAssigned} 名下，要转单给 ${nb.id}`, `${rangeText(s)} is still on ${s.row.nbAssigned}. Transfer it to ${nb.id}`)); });
    const waiting = [...new Set(segs.filter(s => !s.hold && s.driverId && idOf(s, registry).team).map(s => s.row.driverGroup ?? ''))];
    const go = segs.filter(s => !s.hold), allRight = go.length > 0 && segs.every((_, i) => states[i] === 'ok');
    const done = allRight || (checked && items.length > 0 && items.every(i => i.done) && !issues.length && !waiting.length);
    return { line, items, segs, states, checked, issues, waiting, done, stale: clicked.size > 0 && [...clicked].some(k => !items.some(i => i.key === k)) && items.some(i => !i.done) };
  }), [lines, registry, off, progress]);

  const paste = (text: string) => { setNotTable(onTable(text) === null); setOldBookmark(otherBookmark(text)); };
  const tally = info.flatMap(x => x.states.filter((_, i) => !x.segs[i].hold));
  const count = (s: string) => tally.filter(x => x === s).length;
  const list = assignList(routes, registry, off, batchId, linked);
  const copy = async (text: string, key: string) => {
    try { await navigator.clipboard.writeText(text); } catch { window.prompt(t('浏览器不让自动复制，按 Ctrl+C：', 'Press Ctrl+C to copy:'), text); }
    setCopied(key); setTimeout(() => setCopied(c => (c === key ? '' : c)), 2500);
  };
  const took = report?.all.reduce((n, r) => n + (r.took ?? 0), 0) ?? 0, reportBox = report && !notTable && (
    <div role="status" aria-label={t('号段表的结果', 'What the ranges table did')} className="text-sm text-slate-800 md:col-span-2">
      <p className={`font-bold ${report.good ? 'text-teal-800' : report.calm ? 'text-slate-900' : 'text-amber-900'}`}>{report.title}{report.good > 0 && count('ok') + count('wrong') + count('unsure') + count('parked') > 0 && t(`NB 里派对了 ${count('ok')} 段${count('parked') ? `，挂在中介大号上 ${count('parked')} 段` : ''}${count('wrong') ? `，派错 ${count('wrong')} 段` : ''}${count('unsure') ? `，看不出是谁的 ${count('unsure')} 段` : ''}${count('none') ? `，还没派 ${count('none')} 段` : ''}。`, ` In NB: ${count('ok')} assigned right${count('parked') ? `, ${count('parked')} parked on a broker main ID` : ''}${count('wrong') ? `, ${count('wrong')} wrong` : ''}${count('unsure') ? `, ${count('unsure')} not clear` : ''}${count('none') ? `, ${count('none')} not assigned yet` : ''}.`)}</p>
      {report.filled > 0 && <p className="mt-1">{t(`${report.filled} 段的司机照侧边栏 Claude 分的填了。`, `${report.filled} ranges use the drivers Claude in the side panel planned.`)}</p>}
      {took > 0 && <p className="mt-1">{t(`${took} 段的司机照 NB 里派的填了。`, `${took} ranges use the drivers already assigned in NB.`)}</p>}
      {report.notes.map(r => <p key={r.base} className={`mt-1 ${r.kind === 'bad' ? 'text-red-800' : r.kind === 'todo' ? '' : 'text-amber-900'}`}><b>{r.base}</b> {r.note}</p>)}
      {report.next && <p className="mt-1 whitespace-pre-line leading-relaxed">{report.next}</p>}
    </div>
  );
  const byHand = (
    <div className="grid gap-x-8 gap-y-5 md:grid-cols-[3fr_2fr]">
      <div>
        <label htmlFor="nb-table" className="block font-bold text-slate-900">{t('圈完区、派完司机，都把号段表贴到这里', 'Paste the ranges here after drawing zones, and again after assigning')}</label>
        <p className="mt-0.5 text-sm text-slate-600">{t('NB 里点书签 →「读号段」→「复制号段表」，回来点下面的框，按 Ctrl + V。全部派完了，用「读派单结果」更快，也贴这里。', 'In NB click the bookmark → "Read ranges" → "Copy ranges". Come back, click the box and press Ctrl + V. When everything is assigned, "Read assignments" is faster. Paste that here too.')}</p>
        <input id="nb-table" value="" onChange={() => { /* 只收粘贴 */ }} onPaste={e => { e.preventDefault(); paste(e.clipboardData.getData('text')); }} placeholder={t('点这里，Ctrl + V', 'Click here, Ctrl + V')}
          className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm focus:border-teal-600 focus:outline-none" />
      </div>
      <div>
        <p className="font-bold text-slate-900">{t('派司机：把派单表带去 NB', 'Assign drivers: take the list to NB')}</p>
        <p className="mt-0.5 text-sm text-slate-600">{t('复制后去 NB，贴进书签的「派司机」，一段一段点「选中」。写着「大号」的是中介还没报司机，先留着，等回了再复制一次。太晚了才先派到大号，回了再转单。', 'Copy it, paste it into "Assign drivers" in the bookmark panel, then press "Tick" one by one. "Main ID" means the broker has not named a driver yet: leave those, and copy again after the reply. Only when it gets late, assign to the main ID and transfer later.')}</p>
        <button onClick={() => copy(list.text, 'list')} disabled={!list.count} className="mt-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white hover:bg-slate-700 disabled:opacity-40">{copied === 'list' ? t('已复制 ✓', 'Copied ✓') : list.count ? t(`复制派单表（${list.count} 段能派）`, `Copy assign list (${list.count} ready)`) : t('现在没有能派的', 'Nothing ready to assign')}</button>
      </div>
      {oldBookmark && <OldBookmark className="rounded-xl border px-4 py-3 text-sm font-bold md:col-span-2" />}
      {notTable && <p role="alert" className="text-sm font-bold text-red-700 md:col-span-2">{t('这不是号段表。在 NB 点书签，先「读号段」，再「复制号段表」。', 'This is not the ranges table. In NB click the bookmark, "Read ranges", then "Copy ranges".')}</p>}
      {!linked && reportBox}
    </div>
  );
  const pasteBox = (
    <section className="space-y-2 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm">
      {linked ? <>
        <p className="text-base font-bold text-slate-900">{t('在 NB 的书签面板上做，这里跟着变', 'Work in the bookmark panel in NB. This page follows')}</p>
        <p className="text-slate-700">{t('点线号，一条一条排。存好一条，号段自己过来。', 'Press a line number there and schedule line by line. When a line is saved, its ranges come here by themselves.')} {list.count ? <b>{t(`要派的 ${list.count} 段已经在面板的「派司机」里。`, `${list.count} range${list.count > 1 ? 's are' : ' is'} ready under "Assign drivers" in the panel.`)}</b> : t('号段到了、司机也定了，要派的就自己出现在面板的「派司机」里。', 'Once a line has its ranges and drivers, it shows up under "Assign drivers" in the panel.')}</p>
        {reportBox}
        <details><summary className="cursor-pointer font-bold text-slate-600">{t('没收到？自己复制、粘贴', 'Nothing came over? Copy and paste')}</summary><div className="mt-3">{byHand}</div></details>
      </> : byHand}
    </section>
  );
  const shown = info.find(x => x.line.base === base) ?? info.find(x => !x.done) ?? info[0], k = shown ? lineInfo(shown.line.base, shown.line.rows.map(r => r.row)).k : 0, mapKey = shown ? `${shown.line.base}-${k}` : '';
  const zones = useMemo(() => (TEMPLATES[mapKey] ?? []).map((tpl, i) => ({ rings: tpl.rings, color: colorOf(i + 1), tag: t(`${i + 1} 区`, `Zone ${i + 1}`) })), [mapKey]);
  if (!info.length) return <div className="space-y-6">{pasteBox}<p className="rounded-2xl border border-dashed border-slate-300 bg-white p-14 text-center text-slate-600">{t('还没有排线。先去「1 排司机」粘贴单量。', 'No board yet. Paste the volumes on "1 Drivers" first.')}</p></div>;

  const cur = shown!;
  /** 这条线在 NB 里派掉多少了 */
  const gone = (b: string) => { const l = live?.lines[b]; return !l ? '' : l[0] ? (l[0] >= l[2] ? t('派完', 'assigned') : t(`派 ${l[0]}`, `${l[0]} given`)) : l[1] * 2 > l[2] ? t('排好', 'saved') : ''; };
  const finished = info.filter(x => x.done).length;
  const { line, segs, items } = cur, at = items.findIndex(i => !i.done), next = at < 0 ? null : items[at];
  const li = endsOf(line);
  const zoneList = zonesOf(line), mark = cur.checked ? '' : '≈', done = Array.isArray(progress[line.base]) ? progress[line.base] : [], clickedAny = done.length > 0;
  // 刚点过的那一步。圈区那几步在号段填好之后就翻篇了
  const last = items.find(i => i.key === done[done.length - 1] && !(i.setup && isConfirmed(line)));
  const keys = (f: (ks: string[]) => string[]) => setProgress(p => ({ ...p, [line.base]: f(Array.isArray(p[line.base]) ? p[line.base] : []) }));
  const saveRanges = () => {
    const res = applyNbRanges(line, draft[line.base] ?? '');
    if ('error' in res) return setRangeError(res.error);
    if (res.total !== line.total && !window.confirm(t(`NB 里合计 ${res.total} 单，这里原来是 ${line.total} 单。按 NB 的改吗？`, `NB adds up to ${res.total} orders, this board has ${line.total}. Use the NB number?`))) return;
    setRangeError(''); setBase(line.base); setDraft(d => ({ ...d, [line.base]: '' }));
    onPatch(res.patches);
  };
  const copyNext = async () => { if (next) { setBase(line.base); await copy(next.text, 'next'); keys(ks => [...ks.filter(x => x !== next.key), next.key]); } };
  const back = () => keys(ks => ks.filter(x => x !== last?.key));
  const goNext = () => { const i = info.indexOf(cur); setBase([...info.slice(i + 1), ...info.slice(0, i)].find(x => !x.done)?.line.base ?? ''); };
  /** 派单表里有的那几段，点一下就去 NB 勾好 */
  const canTick = (s: Segment) => list.text.includes(`\n${line.base}\t${rangeText(s)}\t`);
  const status = (i: number) => {
    const s = segs[i], st = cur.states[i];
    if (s.hold) return st === 'extra' ? <b className="text-red-700">{t('HOLD 却派了', 'assigned, but on hold')}</b> : <span className="text-slate-600">HOLD</span>;
    return st === 'ok' ? <b className="text-teal-800">{t('✓ 派对了', '✓ right')}</b> : st === 'wrong' ? <b className="text-red-700">{s.row.nbAssigned!.startsWith('?') ? t('没派完整', 'partly') : s.row.nbAssigned}</b> : st === 'unsure' ? <b className="text-amber-900">{t('派了，不知道是谁', 'assigned, not clear')}</b> : st === 'parked' ? <span className="text-amber-900">{t(`在 ${s.row.nbAssigned} 名下`, `under ${s.row.nbAssigned}`)}</span> : st === 'none' ? <span className="text-slate-600">{t('还没派', 'not yet')}</span> : null;
  };
  const big = 'w-full rounded-2xl px-6 py-5 text-left text-xl font-black';
  /** 不用书签时，一步一步复制 */
  const stepBox = (
    <>
      {next ? (
        <div>
          <button onClick={copyNext} className={`${big} flex items-center gap-4 bg-teal-700 text-white hover:bg-teal-800`}>
            <i className="fa-regular fa-copy"></i>
            <span><span className="block text-sm font-normal">{t(`复制：${next.label}（${at + 1}/${items.length}）`, `Copy: ${next.label} (${at + 1}/${items.length})`)}</span><span className="block font-mono text-2xl">{next.text}</span></span>
          </button>
          <p className="mt-3 min-h-[2.5rem] text-sm leading-relaxed text-slate-800" aria-live="polite">
            {last ? <><b className="text-teal-800">{t(`刚复制了${last.label}：${last.text}。`, `You copied ${last.label}: ${last.text}. `)}</b>{last.hint}</> : next.setup ? t('打开 NB「路径规划 → 派送规划」，右上角选「新版」，点一下书签，让面板一直开着。然后点上面的按钮，去 NB 粘贴，再回来点下一个。', 'Open NB 「路径规划 → 派送规划」, pick 「新版」 at the top right, and click the bookmark. Keep its panel open. Then press the button above, paste in NB, and come back for the next one.')
              : t('号段好了，可以派司机。最快的是用上面的「复制派单表」。书签用不了时，点这个按钮一个一个复制。', 'Ranges are ready, so you can assign. The fastest way is "Copy assign list" above. If the bookmark does not work, copy the IDs one by one with this button.')}
          </p>
        </div>
      ) : (
        <div>
          {last && !cur.done && <p className="mb-3 text-sm leading-relaxed text-slate-800"><b className="text-teal-800">{t(`刚复制了${last.label}：${last.text}。`, `You copied ${last.label}: ${last.text}. `)}</b>{last.hint}</p>}
          {!cur.checked ? <p className={`${big} bg-slate-900 text-white`}>{t('圈好了。先做下一条线，全部圈完再贴号段表', 'Zones drawn. Do the next line. Paste the ranges when all lines are done')}<button onClick={goNext} className="mt-3 block rounded-xl bg-white px-4 py-2 text-sm font-bold text-slate-900 hover:bg-slate-100">{t('下一条线', 'Next line')}</button></p>
            : <button onClick={goNext} className={`${big} bg-slate-900 text-white hover:bg-slate-800`}>{finished >= info.length ? t('全部做完了', 'All lines are done') : cur.done ? t(`${line.base} 做完了，下一条线`, `${line.base} is done. Next line`) : t('先做下一条线', 'Go to the next line')}</button>}
        </div>
      )}
      {clickedAny && !cur.done && <div className="flex gap-5 text-xs font-bold text-slate-600">{last && <button onClick={back} className="underline underline-offset-4">{t('退回上一个', 'Back one step')}</button>}<button onClick={() => keys(() => [])} className="underline underline-offset-4">{t('这条线从头来', 'Start this line over')}</button></div>}
    </>
  );

  return (
    <div className="space-y-6 pb-20">
      {pasteBox}
      {planDiff.length > 0 && (
        <section role="status" className="rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-sm text-amber-950">
          <p className="font-bold">{t(`侧边栏的 Claude 分的人，有 ${planDiff.length} 段和这里不一样`, `Claude in the side panel planned other drivers for ${planDiff.length} ranges`)}</p>
          <ul className="mt-2 space-y-1">{planDiff.map(d => <li key={d.row}><b>{d.zone}</b> [{d.range}] {t(`这里是 ${d.now}，Claude 分给 ${d.name}`, `here: ${d.now}, Claude: ${d.name}`)}</li>)}</ul>
          <div className="mt-3 flex flex-wrap gap-2">
            <button onClick={() => onPlan(true)} className="rounded-lg bg-amber-900 px-4 py-2 font-bold text-white hover:bg-amber-950">{t('照 Claude 的改', "Use Claude's")}</button>
            <button onClick={() => onPlan(false)} className="rounded-lg border border-current px-4 py-2 font-bold">{t('留着这里的', 'Keep these')}</button>
          </div>
        </section>
      )}
      <div className="grid items-start gap-6 lg:grid-cols-[210px_1fr]">
        <nav aria-label={t('每条线', 'Lines')} className="rounded-2xl border border-slate-200 bg-white p-3 lg:sticky lg:top-24 lg:max-h-[80vh] overflow-y-auto">
          <p className="px-2 pb-2 text-xs font-bold text-slate-600">{t(`做完 ${finished} / ${info.length} 条`, `${finished} of ${info.length} lines done`)}</p>
          <div className="grid grid-cols-3 gap-1 sm:grid-cols-6 lg:grid-cols-1">
            {info.map(x => (
              <button key={x.line.base} onClick={() => { setBase(x.line.base); setRangeError(''); }} aria-current={x === cur} title={[...x.issues, ...x.waiting.map(w => t(`等 ${w} 报司机`, `waiting for ${w}`))].join('\n')}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm font-bold ${x === cur ? 'bg-teal-700 text-white' : x.done ? 'text-slate-500 hover:bg-slate-50' : 'text-slate-800 hover:bg-slate-50'}`}>
                <span className="font-mono">{x.line.base}</span><span className="text-xs font-normal">{x.line.total}</span>{live?.no === x.line.base ? <span className="text-xs font-normal">{t('正在排', 'in NB')}</span> : !x.done && gone(x.line.base) ? <span className="text-xs font-normal">{gone(x.line.base)}</span> : null}
                <span className="ml-auto text-xs">{x.done ? '✓' : x.issues.length ? <i aria-label={t('有问题', 'problem')} className={`fa-solid fa-triangle-exclamation ${x === cur ? '' : 'text-red-600'}`}></i> : x.checked && x.waiting.length ? <i aria-label={t('等报司机', 'waiting')} className="fa-regular fa-clock"></i> : ''}</span>
              </button>
            ))}
          </div>
        </nav>

        <div className="min-w-0 space-y-4">
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h2 className="text-2xl font-black text-slate-900">{line.base} {ROUTE_NAMES[line.base]}</h2>
              <p className="text-sm text-slate-700">{t(`${line.total} 单，`, `${line.total} orders, `)}
                <label>{t('分 ', '')}<select value={zoneList.length} aria-label={t(`${line.base} 分几段`, `Zones for ${line.base}`)} onChange={e => onSetK(line.base, +e.target.value)} className="rounded-md border border-slate-300 bg-white px-1 py-0.5 font-bold">{[1, 2, 3, 4, 5, 6].map(x => <option key={x}>{x}</option>)}</select>{t(' 段', ' zones')}</label></p>
            </div>
            {cur.issues.length > 0 && (
              <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                <b className="flex-1">{cur.issues.join(t('；', '; '))}</b><button onClick={onOpenEditor} className="font-black underline underline-offset-4">{t('去「1 排司机」改', 'Fix on "1 Drivers"')}</button>
              </div>
            )}
            {cur.checked && cur.waiting.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <span className="flex-1">{t(`等 ${cur.waiting.join('、')} 报司机，先派别的线。回复来了贴进来，直接派给他报的人。太晚了才先派到他家大号，回了再转单。`, `Waiting for ${cur.waiting.join(', ')} to name drivers. Assign other lines first. When the reply comes, paste it and assign their driver directly. Only when it gets late, assign to the main ID and transfer after the reply.`)}</span><button onClick={onReply} className="font-black underline underline-offset-4">{t('粘贴中介回复', 'Paste broker reply')}</button>
              </div>
            )}
            {segs.length > 1 && !cur.checked && segs[0].driverId && segs.every(s => s.driverId === segs[0].driverId) && !idOf(segs[0], registry).team && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{t(`这 ${segs.length} 段都是 ${segs[0].row.driverName} 跑。上面改成分 1 段，号从头连到尾，中间不会断开跳一大截。`, `${segs[0].row.driverName} runs all ${segs.length} zones. Change it to 1 zone above so the numbers run on without a big jump.`)}</p>}
            {cur.stale && <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">{t('这条线在 NB 做过之后，单数、号段或司机又改了，从下面这一步起重做。', 'The orders, ranges or driver changed after you did this line in NB. Redo it from the step below.')}</p>}

            {linked && <p className="rounded-2xl bg-slate-50 px-5 py-4 leading-relaxed text-slate-800"><b className="text-slate-900">{cur.done ? t(`${line.base} 做完了。`, `${line.base} is done.`) : isConfirmed(line) ? t('号段到了。', 'The ranges are in.') : live?.no === line.base ? t('NB 里正在排这条，照圈着的按钮点。', 'NB is on this line now. Follow the ring on the buttons.') : t(`在书签面板上点 ${line.base}。`, `Press ${line.base} in the bookmark panel.`)}</b>{cur.done ? '' : isConfirmed(line) ? (cur.waiting.length > 0 && cur.items.every(i => i.done || i.setup || i.big) ? t('自己的司机都派完了，等中介的回复。', ' Our own drivers are all assigned. Waiting for the brokers.') : t('要派的在面板的「派司机」里，一段一段点「选中」。', ' Assign them under "Assign drivers" in the panel, pressing "Tick" one by one.'))
              : t(`整条线勾好，起点终点填好，分区图也描在 NB 的地图上。${zoneList.length > 1 ? '照着圈区、改好名字，点「确认并入库」' : '排好单点「应用路径」'}，号段自己过来。`, ` It ticks the line, sets start and end${zoneList.length > 1 ? ' and draws the zones on the NB map. Draw them, name them and press 「确认并入库」' : '. Schedule it and press 「应用路径」'}. The ranges come here by themselves.`)}</p>}
            {onNb && !cur.done && !isConfirmed(line) && live?.no !== line.base && <button onClick={() => onNb({ act: 'line', no: line.base })} className={`${big} bg-teal-700 text-white hover:bg-teal-800`}>{t(`去 NB 排 ${line.base}`, `Schedule ${line.base} in NB`)}<span className="block text-sm font-normal">{t('书签替你勾好整条线、填好起点终点', 'The bookmark ticks the line and sets start and end')}</span></button>}
            {linked ? <details><summary className="cursor-pointer text-sm font-bold text-slate-600">{t('书签点不动？从这里一个一个复制', 'Bookmark not working? Copy one by one here')}</summary><div className="mt-3 space-y-5">{stepBox}</div></details> : stepBox}

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-600"><th className="py-2 pr-3">{t('区', 'Zone')}</th><th className="py-2 pr-3">{t('号段', 'Range')}</th><th className="py-2 pr-3 text-right">{t('单数', 'Orders')}</th><th className="py-2 px-3">{t('NB 司机号', 'NB ID')}</th><th className="py-2 pr-3">{t('司机', 'Driver')}</th><th className="py-2">{t('NB 里', 'In NB')}</th></tr></thead>
                <tbody>
                  {segs.map((s, i) => {
                    const nb = s.driverId ? idOf(s, registry) : { id: '', team: false };
                    return (
                      <tr key={s.row.id} className="border-b border-slate-100">
                        <td className="py-2.5 pr-3 whitespace-nowrap"><span className="mr-2 inline-block h-3 w-3 rounded-sm align-middle" style={{ background: colorOf(zoneList.find(z => z.name === s.zone)!.zone) }}></span><span className="font-mono text-slate-800">{s.zone}</span> <span className="text-slate-600">{s.row.routeLocation}</span></td>
                        <td className="py-2.5 pr-3 font-mono font-black whitespace-nowrap">{mark}{rangeText(s)}</td>
                        <td className="py-2.5 pr-3 text-right font-black">{mark}{s.count}</td>
                        <td className="py-2.5 px-3">{s.hold ? <b className="text-red-700">HOLD</b> : nb.team ? <span className="text-amber-900">{t('等报司机', 'waiting')}</span> : nb.id ? <button onClick={() => copy(nb.id, s.row.id)} title={t('点一下复制', 'Click to copy')} className="font-mono font-black text-teal-800 underline underline-offset-4">{copied === s.row.id ? t('已复制', 'Copied') : nb.id}</button> : <b className="text-red-700">{s.driverId ? t('没有', 'none') : t('未定', 'not set')}</b>}</td>
                        <td className="py-2.5 pr-3">{s.hold ? '' : s.driverId ? s.row.driverName : ''}{off.has(s.driverId) && <b className="ml-2 text-red-700">{t('休息', 'off')}</b>}</td>
                        <td className="py-2.5 whitespace-nowrap">{status(i)}{onNb && canTick(s) && <button onClick={() => onNb({ act: 'tick', no: line.base, from: s.start, to: s.end })} className="ml-2 rounded-lg border border-teal-700 px-3 py-1 text-xs font-bold text-teal-800 hover:bg-teal-50">{t('去 NB 选中', 'Tick in NB')}</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {zoneList.length > 1 && (
              <details open={!cur.checked && !!rangeError} className={`rounded-2xl border px-4 py-3 ${cur.checked ? 'border-slate-200' : 'border-amber-300 bg-amber-50'}`}>
                <summary className="cursor-pointer text-sm font-bold text-slate-900">{cur.checked ? t('号段已照 NB 填好。要改这一条就点开', 'Ranges match NB. Open to change this line') : t('带 ≈ 的是估的，不能照着派。书签用不了时，点开自己填这一条', 'Numbers with ≈ are estimates. Do not assign from them. If the bookmark does not work, open this and type them')}</summary>
                <form onSubmit={e => { e.preventDefault(); saveRanges(); }} className="mt-3">
                  <label htmlFor="nb-ranges" className="block text-xs text-slate-700">{t(`按次序填 ${zoneList.length} 个区在 NB 里的号段`, `Type the NB range of each of the ${zoneList.length} zones, in order`)}</label>
                  <div className="mt-1 flex flex-wrap gap-2">
                    <input id="nb-ranges" value={draft[line.base] ?? ''} onChange={e => { setDraft(d => ({ ...d, [line.base]: e.target.value })); setRangeError(''); }}
                      placeholder={zoneList.map(rangeText).join(', ')} aria-invalid={!!rangeError}
                      className="min-w-[220px] flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm focus:border-teal-600 focus:outline-none" />
                    <button disabled={!(draft[line.base] ?? '').trim()} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-40">{t('填好了', 'Save')}</button>
                  </div>
                  {rangeError && <p role="alert" className="mt-2 text-sm font-bold text-red-700">{rangeError}</p>}
                </form>
              </details>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-6">
            <h3 className="mb-1 font-black text-slate-900">{t('照这张图圈区', 'Draw the zones like this')}</h3>
            <p className="mb-3 text-sm text-slate-700">{zones.length ? t('按 1、2、3 的次序圈。边上的单归哪边都行，要是有一个区太多，就把靠边的圈给隔壁。', 'Draw them in the order 1, 2, 3. Orders on a border can go either way. If one zone is too big, give its edge to the next one.') : zoneList.length > 1 ? t('分这么多段没有现成的图，自己按位置圈，单量尽量平均，按 1、2、3 的次序。', 'There is no ready map for this many zones. Draw them by area, about equal in size, in the order 1, 2, 3.') : t('这条线一个人跑，不用圈区。', 'One driver runs the whole line. No zones needed.')}</p>
            <MapView base={line.base} zones={zones} start={li?.start} end={li?.end} />
          </section>
        </div>
      </div>
    </div>
  );
}
