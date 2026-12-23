import { useEffect, useMemo, useState } from 'react';
import type { DriverRegistry, RouteData } from '../types';
import { DRIVER_MAX_CAPACITIES } from '../types';
import { FAR, LINES, ROUTE_NAMES, TEMPLATES } from '../core/config';
import { buildLines, defaultK, evenVolumes, isEven, lineInfo, nbDriver, parseRouteNum, rangeText, segments, shareVolumes, type Line, type Segment } from '../core/nb';
import MapView, { COLORS } from '../MapView';

interface Props {
  routes: RouteData[]; registry: DriverRegistry; off: Set<string>; learned: Record<string, number[]>;
  onVolumes: (v: Record<string, number>) => void; onOpenEditor: () => void;
}
interface Item { label: string; text: string; hint: string }
interface Progress { n: number; sig: string }

const point = (p: readonly number[]) => `${p[0]}, ${p[1]}`;
const idOf = (s: Segment, reg: DriverRegistry) => nbDriver(s.driverId, s.rows[0].driverGroup, reg);
const nameOf = (s: Segment) => s.rows.map(r => r.routeLocation || r.routeNum).filter((x, i, a) => a.indexOf(x) === i).join(' + ');

function itemsOf(line: Line, reg: DriverRegistry): Item[] {
  const segs = segments(line);
  const info = endsOf(line);
  const out: Item[] = [];
  if (info) {
    out.push({ label: '起点', text: point(info.start), hint: `在 NB 勾上 ${line.base}，粘到「起点」` });
    out.push({ label: '终点', text: point(info.end), hint: `粘到「终点」，算法选「${algo(line.base)}」${algo(line.base) === '走廊扫描' ? '（NB 默认是深度优先，要改）' : ''}，点「排单」。弹出对比窗口也选它` });
  }
  if (segs.length > 1) {
    if (isEven(segs)) out.push({ label: '区域数量', text: String(segs.length), hint: '粘到「区域数量」，滑条拉到最左（单量 100%），点「自动划分」，再点「应用区域排单」' });
    else segs.slice(0, -1).forEach((s, i) => out.push({
      label: `第 ${i + 1} 段单数`, text: String(s.count),
      hint: `右键「未分组」→「新建区域」，点它的单数，改成 ${s.count}` + (i === segs.length - 2 ? '。剩下的再右键「未分组」→「新建区域」，点「应用区域排单」' : ''),
    }));
  }
  segs.forEach((s, i) => {
    const nb = s.hold || !s.driverId ? { id: '' } : idOf(s, reg);
    if (!nb.id) return;
    const who = nb.team ? `${s.rows[0].driverGroup} 总号，中介报了具体司机再换` : reg[s.driverId]?.name ?? s.driverId;
    out.push({ label: `第 ${i + 1} 段司机`, text: nb.id, hint: `点号段 ${rangeText(s)} 那个区域，点「分配司机」，搜这个号（${who}）` });
  });
  return out;
}
/** 人数不是常用的几种时，借默认人数那份的起终点 */
const endsOf = (line: Line) => lineInfo(line.base, line.rows.map(r => r.row)).info ?? LINES[`${line.base}-${defaultK(line.base)}`];
const algo = (base: string) => (FAR.includes(base) ? '深度优先' : '走廊扫描');

export default function NbView({ routes, registry, off, learned, onVolumes, onOpenEditor }: Props) {
  const lines = useMemo(() => buildLines(routes).filter(l => l.total > 0), [routes]);
  const [base, setBase] = useState('');
  const [progress, setProgress] = useState<Record<string, Progress>>(() => { try { return JSON.parse(localStorage.getItem('nb_steps') || '{}'); } catch { return {}; } });
  const [copied, setCopied] = useState('');
  useEffect(() => { try { localStorage.setItem('nb_steps', JSON.stringify(progress)); } catch { /* 存不了就只在本页有效 */ } }, [progress]);

  const info = useMemo(() => lines.map(line => {
    const items = itemsOf(line, registry), segs = segments(line), sig = JSON.stringify([line.total, items.map(i => i.text), segs.map(s => s.count)]);
    const p = progress[line.base], same = p?.sig === sig;
    const issues = segs.flatMap(s => {
      if (s.hold) return [];
      if (!s.driverId || !/^\d+$/.test(s.driverId)) return [`${rangeText(s)} 还没派司机`];
      const cap = registry[s.driverId]?.maxCapacity ?? DRIVER_MAX_CAPACITIES[s.driverId], name = registry[s.driverId]?.name ?? s.driverId;
      if (!registry[s.driverId]) return [`${s.driverId} 不在名册里，核对一下司机号`];
      return [...(idOf(s, registry).id ? [] : [`${name} 还没有 NB 司机号`]), ...(off.has(s.driverId) ? [`${name} 休息`] : []), ...(cap && s.count > cap ? [`${name} ${s.count} 单，超过上限 ${cap}`] : [])];
    });
    return { line, items, segs, sig, issues, n: same ? Math.min(p.n, items.length) : 0, stale: !!p && !same && p.n > 0 };
  }), [lines, registry, off, progress]);

  if (!info.length) return <p className="bg-white rounded-3xl border border-slate-100 p-16 text-center text-slate-500">还没有排线。先回 Editor 导入今天的单量。</p>;

  const isDone = (x: (typeof info)[number]) => x.items.length > 0 && x.n >= x.items.length && !x.issues.length;
  const cur = info.find(x => x.line.base === base) ?? info.find(x => !isDone(x)) ?? info[0];
  const finished = info.filter(isDone).length;
  const next = cur.items[cur.n];
  const { line, segs } = cur;
  const { k } = lineInfo(line.base, line.rows.map(r => r.row)), li = endsOf(line);
  const even = isEven(segs);
  const share = shareVolumes(line, learned);
  const sameVol = (v: Record<string, number>) => line.rows.every(r => v[r.row.id] === r.row.orderVolume);
  const evenV = evenVolumes(line);
  const setN = (n: number) => setProgress(p => ({ ...p, [line.base]: { n, sig: cur.sig } }));

  const copy = async (text: string, key: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(c => (c === key ? '' : c)), 1500); return true; }
    catch { window.prompt('浏览器不让自动复制，按 Ctrl+C：', text); return true; }
  };
  const copyNext = async () => { if (next) { setBase(line.base); await copy(next.text, 'next'); setN(cur.n + 1); } };
  const goNext = () => { const i = info.indexOf(cur); const rest = [...info.slice(i + 1), ...info.slice(0, i)].find(x => !isDone(x)); setBase(rest?.line.base ?? ''); };
  const allText = segs.map(s => `${rangeText(s)}(${s.hold ? 'HOLD' : idOf(s, registry).id || '待定'})`).join(',');
  const zones = segs.flatMap((s, i) => s.rows.flatMap(r => {
    const p = parseRouteNum(r.routeNum), t = p && TEMPLATES[`${line.base}-${k}`]?.[p.zone - 1];
    return t && !p!.cut ? [{ rings: t.rings, color: COLORS[i % COLORS.length], tag: rangeText(s) }] : [];
  }));
  const last = cur.n > 0 ? cur.items[cur.n - 1] : null;

  return (
    <div className="grid lg:grid-cols-[220px_1fr] gap-6 pb-20 items-start">
      <nav aria-label="18 条线" className="bg-white rounded-3xl border border-slate-100 shadow-sm p-3 lg:sticky lg:top-24 lg:max-h-[82vh] overflow-y-auto">
        <p className="px-2 pb-2 text-xs font-bold text-slate-600">做完 {finished} / {info.length} 条</p>
        <div className="grid grid-cols-3 sm:grid-cols-6 lg:grid-cols-1 gap-1">
          {info.map(x => (
            <button key={x.line.base} onClick={() => setBase(x.line.base)} aria-current={x === cur}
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
            <p className="text-sm text-slate-600">{line.total} 单，切 {segs.length} 段</p>
            <button onClick={() => copy(allText, 'all')} className="ml-auto text-xs font-bold text-teal-800 underline underline-offset-4">{copied === 'all' ? '已复制' : '复制整条号段'}</button>
          </div>
          {cur.issues.length > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-2xl px-4 py-3 text-sm text-red-800 flex flex-wrap items-center gap-3">
              <b>{cur.issues.join('；')}</b><button onClick={onOpenEditor} className="ml-auto font-black underline underline-offset-4">去 Editor 改</button>
            </div>
          )}
          {cur.stale && <p className="bg-amber-50 border border-amber-200 rounded-2xl px-4 py-3 text-sm text-amber-900">这条线在 NB 做过之后，单数或司机又改了，要在 NB 重做一次。</p>}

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
              <button onClick={goNext} className="w-full rounded-2xl bg-slate-900 hover:bg-slate-800 text-white px-6 py-5 text-xl font-black">{finished >= info.length ? '全部做完了' : cur.issues.length ? '这条还有红字没解决，先做下一条线' : `${line.base} 做完了，下一条线`}</button>
            </div>
          )}
          {cur.n > 0 && <div className="flex gap-5 text-xs font-bold text-slate-600"><button onClick={() => setN(cur.n - 1)} className="underline underline-offset-4">退回上一个</button><button onClick={() => setN(0)} className="underline underline-offset-4">这条线重来</button></div>}

          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-slate-500 border-b border-slate-200"><th className="py-2 pr-3 font-bold">号段</th><th className="py-2 pr-3 font-bold text-right">单数</th><th className="py-2 px-3 font-bold">NB 司机号</th><th className="py-2 pr-3 font-bold">司机</th><th className="py-2 font-bold">原来的区</th></tr></thead>
              <tbody>
                {segs.map((s, i) => (
                  <tr key={i} className="border-b border-slate-100">
                    <td className="py-2.5 pr-3 font-mono font-black whitespace-nowrap"><span className="inline-block w-3 h-3 rounded-sm mr-2 align-middle" style={{ background: COLORS[i % COLORS.length] }}></span>{rangeText(s)}</td>
                    <td className="py-2.5 pr-3 text-right font-black">{s.count}</td>
                    <td className="py-2.5 px-3">
                      {s.hold ? <b className="text-red-700">HOLD，不派</b> : s.driverId && idOf(s, registry).id ? (
                        <button onClick={() => copy(idOf(s, registry).id, `d${i}`)} className="font-mono font-black text-teal-800 underline underline-offset-4">{copied === `d${i}` ? '已复制' : idOf(s, registry).id}</button>
                      ) : <b className="text-red-700">{s.driverId ? 'NB 没有号' : '待定'}</b>}
                    </td>
                    <td className="py-2.5 pr-3">{s.hold ? '' : registry[s.driverId]?.name}{!s.hold && s.driverId && <span className="ml-1 text-xs text-slate-500">Uni {s.driverId}</span>}{off.has(s.driverId) && <b className="ml-2 text-red-700">休息</b>}</td>
                    <td className="py-2.5 text-slate-600">{nameOf(s)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {segs.length > 1 && (
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="text-slate-600 mr-1">怎么切：</span>
              <button aria-pressed={sameVol(evenV)} onClick={() => onVolumes(evenV)} className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${sameVol(evenV) ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>均分</button>
              {share && <button aria-pressed={sameVol(share)} onClick={() => onVolumes(share)} className={`px-3 py-1.5 rounded-lg border text-xs font-bold ${sameVol(share) && !sameVol(evenV) ? 'bg-slate-900 text-white border-slate-900' : 'border-slate-300 text-slate-700 hover:bg-slate-50'}`}>按原区比例</button>}
              <span className="text-xs text-slate-600">{even ? 'NB 点一次「自动划分」就好。' : '更贴近原来的区，NB 里要多填几个数。赶时间就选均分。'}</span>
            </div>
          )}
        </section>

        <section className="bg-white rounded-3xl border border-slate-100 shadow-sm p-6">
          <h3 className="font-black text-slate-900 mb-1">和 NB 地图对一下</h3>
          <p className="text-sm text-slate-600 mb-3">颜色是原来的分区。NB 切出来大致对得上就行，边界上会有一些单跑到隔壁。差得太多时，在 NB 用「区域框选 → 套索」照这张图圈。</p>
          <MapView base={line.base} zones={zones} start={li?.start} end={li?.end} />
        </section>
      </div>
    </div>
  );
}
