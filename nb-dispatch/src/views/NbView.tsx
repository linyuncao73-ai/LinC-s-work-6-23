import { useEffect, useMemo, useState } from 'react';
import type { DriverRegistry, RouteData } from '../types';
import { DRIVER_MAX_CAPACITIES } from '../types';
import { FAR, LINES, ROUTE_NAMES, TEMPLATES } from '../core/config';
import { applyNbRanges, buildLines, defaultK, isChecked, lineInfo, nbDriver, rangeText, segments, zonesOf, type Line, type Patches, type Segment } from '../core/nb';
import MapView, { COLORS } from '../MapView';

interface Props {
  routes: RouteData[]; registry: DriverRegistry; off: Set<string>;
  onPatch: (p: Patches) => void; onOpenEditor: () => void;
}
interface Item { label: string; text: string; hint: string; /** 同一个司机换了号段也要重做，所以号段算在内 */ key: string }
/** 每条线已经复制过的步骤。单数、号段或司机一变，从变的那一步重来 */
type Progress = string[];

const point = (p: readonly number[]) => `${p[0]}, ${p[1]}`;
const idOf = (s: Segment, reg: DriverRegistry) => nbDriver(s.driverId, s.row.driverGroup, reg);
const nameOf = (s: Segment) => s.row.routeLocation || s.row.routeNum;

function itemsOf(line: Line, reg: DriverRegistry): Item[] {
  const info = endsOf(line), zones = zonesOf(line), out: Item[] = [];
  const add = (label: string, text: string, hint: string, key = '') => out.push({ label, text, hint, key: `${label}|${text}|${key}` });
  if (info) {
    add('起点', point(info.start), `在 NB 勾上 ${line.base}，粘到「起点」`, String(line.total));
    add('终点', point(info.end), `粘到「终点」，算法选「${algo(line.base)}」${algo(line.base) === '走廊扫描' ? '（NB 默认是深度优先，要改）' : ''}，点「排单」，再应用结果`);
  }
  if (zones.length > 1) zones.forEach((z, i) => add(`第 ${z.zone} 区名字`, z.name,
    `点「区域框选」→「新建」，照下面地图圈出第 ${z.zone} 区，再点它的「改名」粘贴` + (i === 0 ? '。一定要按 1、2、3 的顺序圈，号码是照这个顺序编的' : i === zones.length - 1 ? '。确认「未分组」是 0，点「应用区域排单」，然后把 NB 的号段填到下面' : '')));
  // 号段没核对过就不给司机步骤，免得照估的数去派
  if (isChecked(line)) segments(line).forEach(s => {
    const nb = s.hold || !s.driverId ? { id: '' } : idOf(s, reg);
    if (!nb.id) return;
    const who = nb.team ? `${s.row.driverGroup} 总号，中介报了具体司机再换` : reg[s.driverId]?.name ?? s.driverId;
    add(`${rangeText(s)} 的司机`, nb.id, `在 NB 勾好 ${rangeText(s)}（${s.count} 单），看清单数对了再点「分配司机」，搜这个号（${who}）`);
  });
  return out;
}
/** 人数不是常用的几种时，借默认人数那份的起终点 */
const endsOf = (line: Line) => lineInfo(line.base, line.rows.map(r => r.row)).info ?? LINES[`${line.base}-${defaultK(line.base)}`];
const algo = (base: string) => (FAR.includes(base) ? '深度优先' : '走廊扫描');

/** 起点、终点、各区名字这几步，后面的都是派司机 */
const setupCount = (line: Line) => (endsOf(line) ? 2 : 0) + (zonesOf(line).length > 1 ? zonesOf(line).length : 0);
const colorOf = (zone: number) => COLORS[(zone - 1) % COLORS.length];

export default function NbView({ routes, registry, off, onPatch, onOpenEditor }: Props) {
  const lines = useMemo(() => buildLines(routes).filter(l => l.total > 0), [routes]);
  const [base, setBase] = useState('');
  const [progress, setProgress] = useState<Record<string, Progress>>(() => { try { return JSON.parse(localStorage.getItem('nb_steps') || '{}'); } catch { return {}; } });
  const [copied, setCopied] = useState('');
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [rangeError, setRangeError] = useState('');
  useEffect(() => { try { localStorage.setItem('nb_steps', JSON.stringify(progress)); } catch { /* 存不了就只在本页有效 */ } }, [progress]);

  const info = useMemo(() => lines.map(line => {
    const items = itemsOf(line, registry), segs = segments(line), checked = isChecked(line);
    const done = Array.isArray(progress[line.base]) ? progress[line.base] : [];
    let n = 0; while (n < items.length && done[n] === items[n].key) n++;
    const perDriver: Record<string, number> = {};
    segs.forEach(s => { if (!s.hold && s.driverId) perDriver[s.driverId] = (perDriver[s.driverId] ?? 0) + s.count; });
    const issues = [...(checked ? [] : ['号段还没照 NB 填']), ...segs.flatMap(s => {
      if (s.hold) return [];
      if (!s.driverId || !/^\d+$/.test(s.driverId)) return [`${s.zone} 还没派司机`];
      if (!registry[s.driverId]) return [`${s.driverId} 不在名册里，核对一下司机号`];
      const cap = registry[s.driverId]?.maxCapacity ?? DRIVER_MAX_CAPACITIES[s.driverId], name = registry[s.driverId]?.name ?? s.driverId, sum = perDriver[s.driverId];
      return [...(idOf(s, registry).id ? [] : [`${name} 还没有 NB 司机号`]), ...(off.has(s.driverId) ? [`${name} 休息`] : []), ...(cap && sum > cap ? [`${name} ${sum} 单，超过上限 ${cap}`] : [])];
    })].filter((x, i, a) => a.indexOf(x) === i);
    return { line, items, segs, checked, issues, n, stale: done.length > n };
  }), [lines, registry, off, progress]);

  if (!info.length) return <p className="bg-white rounded-3xl border border-slate-100 p-16 text-center text-slate-500">还没有排线。先回 Editor 导入今天的单量。</p>;

  const isDone = (x: (typeof info)[number]) => x.items.length > 0 && x.n >= x.items.length && !x.issues.length;
  const cur = info.find(x => x.line.base === base) ?? info.find(x => !isDone(x)) ?? info[0];
  const finished = info.filter(isDone).length;
  const next = cur.items[cur.n];
  const { line, segs } = cur;
  const { k } = lineInfo(line.base, line.rows.map(r => r.row)), li = endsOf(line);
  const zoneList = zonesOf(line), mark = cur.checked ? '' : '≈';
  const setN = (n: number) => setProgress(p => ({ ...p, [line.base]: cur.items.slice(0, n).map(i => i.key) }));
  const saveRanges = () => {
    const res = applyNbRanges(line, draft[line.base] ?? '');
    if ('error' in res) return setRangeError(res.error);
    if (res.total !== line.total && !window.confirm(`NB 里合计 ${res.total} 单，这里原来是 ${line.total} 单。按 NB 的改吗？`)) return;
    setRangeError(''); setBase(line.base); setDraft(d => ({ ...d, [line.base]: '' }));
    // 圈区和改名已经在 NB 做完了，不用再复制一遍；没变的司机步骤也留着
    const after = buildLines(routes.map(r => ({ ...r, ...res.patches[r.id] }))).find(l => l.base === line.base)!;
    const was = new Set(progress[line.base] ?? []), keep: string[] = [];
    for (const [i, x] of itemsOf(after, registry).entries()) { if (i >= setupCount(after) && !was.has(x.key)) break; keep.push(x.key); }
    setProgress(p => ({ ...p, [line.base]: keep }));
    onPatch(res.patches);
  };

  const copy = async (text: string, key: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(c => (c === key ? '' : c)), 1500); return true; }
    catch { window.prompt('浏览器不让自动复制，按 Ctrl+C：', text); return true; }
  };
  const copyNext = async () => { if (next) { setBase(line.base); await copy(next.text, 'next'); setN(cur.n + 1); } };
  const goNext = () => { const i = info.indexOf(cur); const rest = [...info.slice(i + 1), ...info.slice(0, i)].find(x => !isDone(x)); setBase(rest?.line.base ?? ''); };
  const allText = segs.map(s => `${rangeText(s)}(${s.hold ? 'HOLD' : idOf(s, registry).id || '待定'})`).join(',');
  const zones = zoneList.flatMap(z => {
    const t = TEMPLATES[`${line.base}-${k}`]?.[z.zone - 1];
    return t ? [{ rings: t.rings, color: colorOf(z.zone), tag: `${z.zone} 区` }] : [];
  });
  const last = cur.n > 0 ? cur.items[cur.n - 1] : null;

  return (
    <div className="grid lg:grid-cols-[220px_1fr] gap-6 pb-20 items-start">
      <nav aria-label="18 条线" className="bg-white rounded-3xl border border-slate-100 shadow-sm p-3 lg:sticky lg:top-24 lg:max-h-[82vh] overflow-y-auto">
        <p className="px-2 pb-2 text-xs font-bold text-slate-600">做完 {finished} / {info.length} 条</p>
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-1 gap-1">
          {info.map(x => (
            <button key={x.line.base} onClick={() => { setBase(x.line.base); setRangeError(''); }} aria-current={x === cur}
              className={`flex items-center gap-2 px-3 py-2 rounded-xl text-left text-sm font-bold ${x === cur ? 'bg-teal-700 text-white' : isDone(x) ? 'text-slate-400 hover:bg-slate-50' : 'text-slate-800 hover:bg-slate-50'}`}>
              <span className="font-mono">{x.line.base}</span><span className="text-xs font-normal">{x.line.total}</span>
              <span className="ml-auto text-xs">{isDone(x) ? '✓' : x.issues.length ? <i className={`fa-solid fa-triangle-exclamation ${x === cur ? '' : 'text-red-600'}`} title={x.issues.join('；')}></i> : x.stale ? '改过' : ''}</span>
            </button>
          ))}
        </div>
      </nav>

      <div className="space-y-4 min-w-0">
        <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6 space-y-5">
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h2 className="text-2xl font-black text-slate-900">{line.base} {ROUTE_NAMES[line.base]}</h2>
            <p className="text-sm text-slate-600">{line.total} 单，{zoneList.length} 个区</p>
            {cur.checked && <button onClick={() => copy(allText, 'all')} className="ml-auto text-xs font-bold text-teal-800 underline underline-offset-4">{copied === 'all' ? '已复制' : '复制整条号段'}</button>}
          </div>
          {cur.issues.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-sm text-red-800 flex flex-wrap items-center gap-3">
              <b>{cur.issues.join('；')}</b><button onClick={onOpenEditor} className="ml-auto font-black underline underline-offset-4">去 Editor 改</button>
            </div>
          )}
          {cur.stale && <p className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">这条线在 NB 做过之后，单数、号段或司机又改了，从下面这一步起要在 NB 重做。</p>}

          {next ? (
            <div>
              <button onClick={copyNext} className="w-full rounded-2xl bg-teal-700 hover:bg-teal-800 text-white px-6 py-5 text-left flex items-center gap-4">
                <i className="fa-regular fa-copy text-xl"></i>
                <span><span className="block text-sm opacity-90">复制下一个：{next.label}（{cur.n + 1}/{cur.items.length}）</span><span className="block text-2xl font-black font-mono">{next.text}</span></span>
              </button>
              <p className="mt-3 text-sm text-slate-700 min-h-[2.5rem]" aria-live="polite">
                {last ? <><b className="text-teal-800">已复制{last.label} {last.text}。</b>{last.hint}</> : <>打开 NB「路径规划 → 派送规划」，右上角选「新版」。然后点上面的按钮复制，去 NB 粘贴，再回来点下一个。</>}
              </p>
            </div>
          ) : (
            <div>
              {last && <p className="mb-3 text-sm text-slate-700"><b className="text-teal-800">已复制{last.label} {last.text}。</b>{last.hint}</p>}
              {!cur.checked ? <p className="rounded-2xl bg-slate-900 text-white px-6 py-5 text-xl font-black">下一步：把 NB 的号段填到下面</p> :
              <button onClick={goNext} className="w-full rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-6 py-5 text-xl font-black">{finished >= info.length ? '全部做完了' : cur.issues.length ? '这条还有红字没解决，先做下一条线' : `${line.base} 做完了，下一条线`}</button>}
            </div>
          )}
          {cur.n > 0 && <div className="flex gap-5 text-xs font-bold text-slate-600"><button onClick={() => setN(cur.n - 1)} className="underline underline-offset-4">退回上一个</button><button onClick={() => setN(0)} className="underline underline-offset-4">这条线重来</button></div>}

          {zoneList.length > 1 && (
            <form onSubmit={e => { e.preventDefault(); saveRanges(); }} className={`rounded-2xl border px-4 py-3 ${cur.checked ? 'border-slate-200' : 'border-amber-300 bg-amber-50'}`}>
              <label htmlFor="nb-ranges" className="block text-sm font-bold text-slate-900">{cur.checked ? '号段已照 NB 核对。NB 里又改过的话，在这里重填' : `在 NB 应用区域排单后，把 ${zoneList.length} 个区的号段填到这里`}</label>
              <div className="mt-2 flex flex-wrap gap-2">
                <input id="nb-ranges" value={draft[line.base] ?? ''} onChange={e => { setDraft(d => ({ ...d, [line.base]: e.target.value })); setRangeError(''); }}
                  placeholder={zoneList.map(rangeText).join(', ')} aria-invalid={!!rangeError}
                  className="flex-1 min-w-[220px] font-mono text-sm bg-white border border-slate-300 rounded-lg px-3 py-2 focus:border-teal-600 focus:outline-none" />
                <button disabled={!(draft[line.base] ?? '').trim()} className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-bold disabled:opacity-40">填好了</button>
              </div>
              {rangeError ? <p role="alert" className="mt-2 text-sm font-bold text-red-700">{rangeError}</p>
                : !cur.checked && <p className="mt-2 text-xs text-slate-700">下表带 ≈ 的是按往常比例估的，只用来看谁大概拿多少，不能照着派单。</p>}
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-200"><th className="py-2 pr-3 font-bold">号段</th><th className="py-2 pr-3 font-bold text-right">单数</th><th className="py-2 px-3 font-bold">NB 司机号</th><th className="py-2 pr-3 font-bold">司机</th><th className="py-2 font-bold">区</th></tr></thead>
              <tbody>
                {segs.map((s, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-mono font-black whitespace-nowrap"><span className="inline-block w-3 h-3 rounded-sm mr-2 align-middle" style={{ background: colorOf(zoneList.find(z => z.name === s.zone)!.zone) }}></span>{mark}{rangeText(s)}</td>
                    <td className="py-2.5 pr-3 text-right font-black">{mark}{s.count}</td>
                    <td className="py-2.5 px-3">
                      {s.hold ? <b className="text-red-700">HOLD，不派</b> : s.driverId && idOf(s, registry).id ? (
                        <button onClick={() => copy(idOf(s, registry).id, `d${i}`)} className="font-mono font-black text-teal-800 underline underline-offset-4">{copied === `d${i}` ? '已复制' : idOf(s, registry).id}</button>
                      ) : <b className="text-red-700">{s.driverId ? 'NB 没有号' : '待定'}</b>}
                    </td>
                    <td className="py-2.5 pr-3">{s.hold ? '' : registry[s.driverId]?.name}{!s.hold && s.driverId && <span className="ml-1 text-xs text-slate-500">Uni {s.driverId}</span>}{off.has(s.driverId) && <b className="ml-2 text-red-700">休息</b>}</td>
                    <td className="py-2.5 text-slate-600"><span className="font-mono">{s.zone}</span> {nameOf(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
          <h3 className="font-black text-slate-900 mb-1">照这张图圈区</h3>
          <p className="text-sm text-slate-600 mb-3">{zones.length ? '在 NB 里按 1、2、3 的顺序圈。边界上的单归哪边都行，要是有一个区太多，就把靠边的单圈给隔壁。' : '这个人数没有现成的分区图，在 NB 里自己按位置圈，单量尽量平均，按 1、2、3 的顺序圈。'}</p>
          <MapView base={line.base} zones={zones} start={li?.start} end={li?.end} />
        </section>
      </div>
    </div>
  );
}
