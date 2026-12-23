import { useMemo, useState } from 'react';
import MapView, { COLORS } from './MapView';
import { DSPS, type Driver, type Team } from './core/config';
import { demoOrders } from './core/demo';
import { presets, presetsCsv, runCsv, subZonesGeojson } from './core/exporter';
import { parseRows, parseText, type ImportResult, type PostalIndex } from './core/importer';
import { buildPlan, coord, defaultSetting, hasTemplate, holdSuggestions, lineEnds, zoneName, type Plan, type RoutePlan, type RouteSetting } from './core/plan';
import { teamMessage } from './core/report';
import { freshToday, readOldRoster, useDrivers, useMapping, useOrders, useToday } from './store';

type View = 'plan' | 'run' | 'preset' | 'drivers' | 'message';
const TABS: [View, string][] = [['plan', '排线'], ['run', 'NB 执行单'], ['preset', '一键模板'], ['drivers', '司机'], ['message', '群消息']];

const save = (name: string, text: string, type: string) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

function Copy({ text, label }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button className={`copy ${ok ? 'ok' : ''}`} title={`复制 ${text}`} onClick={async () => {
      try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1200); }
      catch { window.prompt('复制这段文字', text); }
    }}>{ok ? '已复制' : label ?? text}</button>
  );
}

function DriverSelect({ value, drivers, off, onChange, label }: { value: string; drivers: Record<string, Driver>; off: string[]; onChange: (id: string) => void; label: string }) {
  const groups = useMemo(() => {
    const g: Partial<Record<Team, [string, Driver][]>> = {};
    for (const e of Object.entries(drivers)) (g[e[1].team] ??= []).push(e);
    return g;
  }, [drivers]);
  return (
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      <option value="">待定</option>
      {value && !drivers[value] && <option value={value}>{value}（不在名册）</option>}
      {(['Company', ...DSPS, 'Unassigned'] as Team[]).map(t => groups[t] && (
        <optgroup key={t} label={t === 'Company' ? '公司司机' : t === 'Unassigned' ? '未分组' : t}>
          {groups[t]!.map(([id, d]) => <option key={id} value={id}>{t === 'Company' ? `${d.name} ${id}` : `${id} ${t}`}{off.includes(id) ? '（休息）' : ''}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

export default function App() {
  const [data, setData] = useOrders();
  const [today, setToday] = useToday();
  const [drivers, setDrivers] = useDrivers();
  const [mapping, setMapping] = useMapping();
  const [view, setView] = useState<View>('plan');
  const [focus, setFocus] = useState<string | null>(null);

  const plan = useMemo(() => buildPlan({ orders: data?.orders ?? [], settings: today.settings, mapping, drivers, off: today.off }), [data, today.settings, today.off, mapping, drivers]);
  const patch = (r: string, p: Partial<RouteSetting>) =>
    setToday(t => ({ ...t, settings: { ...t.settings, [r]: { ...(t.settings[r] ?? defaultSetting(r)), ...p } }, done: t.done.filter(d => !d.startsWith(r)) }));

  const load = (r: ImportResult, source: string) => {
    setData({ orders: r.orders, notes: r.notes, source });
    setToday(t => ({ ...freshToday(), off: t.off, date: t.date, batch: t.batch }));
    setFocus(null); setView('plan');
  };
  const needsData = !data && (view === 'plan' || view === 'run' || view === 'message');

  return (
    <div className="app">
      <header>
        <h1>YOW <b>NB 排线</b></h1>
        <nav>{TABS.map(([v, t]) => <button key={v} className={view === v ? 'on' : ''} aria-current={view === v ? 'page' : undefined} onClick={() => setView(v)}>{t}</button>)}</nav>
        {data && <div className="src"><span>{data.source}</span><button onClick={() => { setData(null); setView('plan'); }}>换一批</button></div>}
      </header>
      {needsData ? <Import onLoad={load} />
        : view === 'plan' ? <PlanView {...{ plan, notes: data!.notes, today, drivers, focus, setFocus, patch }} toRun={() => setView('run')} />
        : view === 'run' ? <RunView {...{ plan, drivers }} done={today.done} setDone={done => setToday(t => ({ ...t, done }))} />
        : view === 'preset' ? <PresetView {...{ mapping, setMapping, drivers }} />
        : view === 'drivers' ? <DriversView {...{ drivers, setDrivers }} off={today.off} setOff={off => setToday(t => ({ ...t, off }))} />
        : <MessageView {...{ plan, drivers }} date={today.date} batch={today.batch} setMeta={m => setToday(t => ({ ...t, ...m }))} />}
    </div>
  );
}

function Import({ onLoad }: { onLoad: (r: ImportResult, source: string) => void }) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: (p: PostalIndex) => Promise<ImportResult> | ImportResult, source: string) => {
    setBusy(true); setErr('');
    try {
      const p: PostalIndex = await fetch('./postal-yow.json').then(r => (r.ok ? r.json() : {})).catch(() => ({}));
      onLoad(await fn(p), source);
    } catch (e) { setErr(e instanceof Error ? e.message : '读不了这个文件'); }
    setBusy(false);
  };
  const file = (f: File) => run(async p => {
    if (/\.(csv|tsv|txt)$/i.test(f.name)) return parseText(await f.text(), p);
    const X = await import('xlsx');
    const wb = X.read(await f.arrayBuffer());
    return parseRows(X.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: false }), p);
  }, f.name);

  return (
    <main className="import" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) file(f); }}>
      <h2>导入今天的订单</h2>
      <p>要有坐标（经度、纬度）或邮编。列名和顺序不限，有路线号和单号更好。</p>
      <label className="drop">
        <input type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" onChange={e => { const f = e.target.files?.[0]; if (f) file(f); e.target.value = ''; }} />
        <strong>{busy ? '正在读取…' : '选 Excel 或 CSV 文件'}</strong><span>也可以直接拖进来</span>
      </label>
      <textarea aria-label="粘贴表格" value={text} onChange={e => setText(e.target.value)} placeholder="或者从 Excel 里连表头一起复制，粘贴到这里" rows={5} />
      <div className="row">
        <button className="primary" disabled={!text.trim() || busy} onClick={() => run(p => parseText(text, p), '粘贴的表格')}>读取粘贴内容</button>
        <button onClick={() => onLoad({ orders: demoOrders(), skipped: 0, approx: 0, notes: ['示例数据：点是随机撒的，不是真实地址'] }, '示例数据')}>先用示例数据试一遍</button>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <p className="fine">订单只留在这个浏览器标签页里，不上传，关掉标签页就没了。</p>
    </main>
  );
}

function PlanView({ plan, notes, today, drivers, focus, setFocus, patch, toRun }: {
  plan: Plan; notes: string[]; today: { off: string[] }; drivers: Record<string, Driver>; focus: string | null;
  setFocus: (r: string | null) => void; patch: (r: string, p: Partial<RouteSetting>) => void; toRun: () => void;
}) {
  const holds = holdSuggestions(plan);
  const units = plan.routes.flatMap(r => r.units);
  const problems = plan.routes.reduce((n, r) => n + r.subs.filter(s => s.warnings.length).length, 0);
  const over = plan.shares.filter(s => s.over);
  return (
    <main className="split">
      <section className="list">
        <div className="sum">
          <div><b>{plan.dispatched}</b>单要派</div><div><b>{units.length}</b>个司机位</div>
          <div><b>{units.length ? Math.round(plan.dispatched / units.length) : 0}</b>单/人</div><div><b>{plan.lassos}</b>笔要圈</div>
          <button className="primary" onClick={toRun}>去 NB 执行</button>
        </div>
        <ul className="notes">
          {notes.map(n => <li key={n}>{n}</li>)}
          {problems > 0 && <li className="warn">{problems} 段的司机有问题，下面标了红</li>}
          {plan.stray.length > 0 && <li className="warn">{plan.stray.length} 单不在 18 条线里：{plan.stray.slice(0, 3).map(o => o.id).join('、')}</li>}
          {plan.mismatched.length > 0 && <li className="warn">{plan.mismatched.length} 单的坐标不在它标的线里：{plan.mismatched.slice(0, 3).map(m => `${m.order.id}（${m.order.route}，坐标在 ${m.actual}）`).join('、')}</li>}
          {plan.crossRoute.length > 0 && <li className="warn">{plan.crossRoute.length} 个司机跨了几条线：{plan.crossRoute.map(c => `${drivers[c.driverId]?.team === 'Company' ? drivers[c.driverId].name : c.driverId}（${c.units.join('、')}）`).join('，')}。NB 旧版说明不让一个司机拿两份，新版要试一下</li>}
          {over.length > 0 && <li className="warn">DSP 占比超 10%：{over.map(s => `${s.team} ${(s.share * 100).toFixed(1)}%`).join('、')}</li>}
          {holds.length > 0 && <li>单量不到门槛，可以押一天：{holds.map(h => (
            <button key={h.label} className="mini" title={`门槛 ${h.max} 单`} onClick={() => { const r = h.subs[0].slice(0, 5); const cur = plan.routes.find(x => x.route === r)!.subs.filter(s => s.held).map(s => s.index); patch(r, { hold: [...cur, ...h.subs.map(k => +k.slice(8) - 1)] }); }}>{h.label} {h.count}</button>
          ))}</li>}
        </ul>
        {plan.routes.map(r => <RouteCard key={r.route} {...{ r, drivers, patch }} off={today.off} open={focus === r.route} toggle={() => setFocus(focus === r.route ? null : r.route)} />)}
      </section>
      <MapView routes={plan.routes} focus={focus} onPick={setFocus} fitKey={focus ?? 'all'} />
    </main>
  );
}

function RouteCard({ r, drivers, off, open, toggle, patch }: { r: RoutePlan; drivers: Record<string, Driver>; off: string[]; open: boolean; toggle: () => void; patch: (r: string, p: Partial<RouteSetting>) => void }) {
  const bad = r.subs.some(s => s.warnings.length);
  const max = Math.max(1, ...r.subs.map(s => s.orders.length));
  const setK = (k: number) => patch(r.route, { k, hold: [], drivers: {}, mode: 'fixed' });
  const held = r.subs.filter(s => s.held).map(s => s.index);
  const picked = Object.fromEntries(r.subs.map(s => [s.index, s.driverId]));
  return (
    <article className={`route ${open ? 'open' : ''} ${bad ? 'bad' : ''}`}>
      <button className="rhead" onClick={toggle} aria-expanded={open}>
        <span className="no">{r.route.slice(3)}</span><span className="nm">{r.name}</span>
        <span className="bars">{r.subs.map(s => <i key={s.key} style={{ height: `${Math.max(8, (s.orders.length / max) * 100)}%`, background: s.held ? '#b5bfc3' : COLORS[s.index % 8] }} />)}</span>
        <span className="ct">{r.orders.length}</span>
      </button>
      {r.uneven && !open && <div className="hint">单量不均 <button className="mini" onClick={() => patch(r.route, { mode: 'balanced', hold: [] })}>按单量均分</button></div>}
      {open && (
        <div className="rbody">
          <div className="ctrl">
            <span>人数</span>
            <button aria-label="减一人" disabled={r.k <= 1} onClick={() => setK(r.k - 1)}>−</button><b>{r.k}</b>
            <button aria-label="加一人" disabled={r.k >= 8} onClick={() => setK(r.k + 1)}>+</button>
            {hasTemplate(r.route, r.k) && r.k > 1 ? (
              <span className="seg">
                <button className={r.mode === 'fixed' ? 'on' : ''} onClick={() => patch(r.route, { mode: 'fixed' })}>固定片区</button>
                <button className={r.mode === 'balanced' ? 'on' : ''} onClick={() => patch(r.route, { mode: 'balanced' })}>按单量均分</button>
              </span>
            ) : r.k > 1 && <span className="muted">{r.k} 人没有固定模板，按单量均分</span>}
          </div>
          {r.subs.map(s => (
            <div key={s.key} className={`sub ${s.held ? 'held' : ''}`}>
              <i style={{ background: s.held ? '#b5bfc3' : COLORS[s.index % 8] }} /><span className="sn">{s.index + 1} {s.name}</span><b>{s.orders.length}</b>
              <DriverSelect label={`${s.key} 司机`} value={s.driverId} {...{ drivers, off }} onChange={id => patch(r.route, { drivers: { ...picked, [s.index]: id } })} />
              <button className="mini" onClick={() => patch(r.route, { hold: s.held ? held.filter(h => h !== s.index) : [...held, s.index] })}>{s.held ? '照派' : '押一天'}</button>
              {s.warnings.length > 0 && <em>{s.warnings.join('，')}</em>}
            </div>
          ))}
        </div>
      )}
    </article>
  );
}

/** 走廊扫描只看直线距离，远郊线路长、要过河，改用参考路网的算法 */
const FAR = ['33045', '33050', '33055'];

function RunView({ plan, drivers, done, setDone }: { plan: Plan; drivers: Record<string, Driver>; done: string[]; setDone: (d: string[]) => void }) {
  const lines = useMemo(() => plan.routes.filter(r => r.units.length), [plan]);
  const [sel, setSel] = useState<string | null>(null);
  const r = lines.find(x => x.route === sel) ?? lines.find(x => !done.includes(x.route)) ?? lines[0];
  const view = useMemo(() => {
    if (!r) return null;
    const color = (i: number) => COLORS[i % COLORS.length];
    return {
      colorOf: new Map(r.units.flatMap((u, i) => u.subs.map(s => [s.key, color(i)] as const))),
      zones: r.units.length > 1 || r.lassos ? r.units.map((u, i) => ({ rings: u.rings, color: color(i), tag: i < r.lassos ? `${i + 1}` : '最后' })) : [],
      ...lineEnds(r.route),
    };
  }, [r]);
  if (!r || !view) return <main className="import"><h2>没有要派的单</h2><p>所有线都押着，或者还没导入订单。</p></main>;
  const n = r.units.length, held = r.subs.filter(s => s.held && s.orders.length);
  const auto = n > 1 && r.lassos === 0;
  const count = lines.filter(x => done.includes(x.route)).length;
  const finish = () => {
    const nd = done.includes(r.route) ? done : [...done, r.route];
    setDone(nd); setSel(lines.find(x => !nd.includes(x.route))?.route ?? null);
  };
  return (
    <main className="split run">
      <section className="list">
        <div className="prog"><div><i style={{ width: `${(count / lines.length) * 100}%` }} /></div>
          <span>{count} / {lines.length} 条线</span>
          <button className="mini" onClick={() => save('NB执行单.csv', runCsv(plan, drivers), 'text/csv')}>下载整张单</button></div>
        <p className="tip">NB 打开「路径规划 → 派送规划」，右上角要是「新版」。刷新后会自己跳回老版，每次都看一眼。</p>
        <div className="card">
          <h2>{r.route} {r.name}</h2>
          <p className="muted">{r.units.reduce((s, u) => s + u.orders.length, 0)} 单，{n} 个司机</p>
          <ol>
            <li>勾选 <Copy text={r.route} />，起点填 <Copy text={coord(view.start)} /> 终点填 <Copy text={coord(view.end)} /></li>
            <li>算法选{FAR.includes(r.route) ? '深度优先（远郊要看路网）' : '走廊扫描'}，点「排单」</li>
            {auto && <li>区域数量填 <Copy text={String(n)} />，均衡倾向拉到最左（单量 100%），点「自动划分」。每人约 {Math.round(r.units.reduce((s, u) => s + u.orders.length, 0) / n)} 单</li>}
            {r.lassos > 0 && <li>点「区域框选」，选「套索」，照右边的颜色圈 {r.lassos} 笔。挨着别的区的边要画准，外面的边可以画大
              {held.length > 0 ? `。灰色的 ${held.reduce((s, h) => s + h.orders.length, 0)} 单今天押着，不要圈，留在未分组` : `。最后一个不用圈，右键「未分组」，点「新建区域」`}</li>}
            {r.lassos > 0 && <li>对一下每个区的单数，差几单就用「加选」补</li>}
            {n > 1 && <li>点「各区域序号从1起排」，再点「应用区域排单」</li>}
            {n === 1 && !held.length && <li>点「应用路径」</li>}
            <li>{n > 1 ? '点每个区的卡片，分配司机' : '分配司机'}</li>
          </ol>
          <table className="zones"><tbody>{r.units.map((u, i) => { const d = drivers[u.driverId]; return (
            <tr key={u.key}><td><i style={{ background: COLORS[i % COLORS.length] }}>{auto ? '' : i < r.lassos ? i + 1 : n > 1 ? '末' : ''}</i></td>
              <td>{u.subs.map(s => s.name).filter(Boolean).join(' + ') || u.label}</td><td>{auto && '约 '}<b>{u.orders.length}</b> 单</td>
              <td><Copy text={d?.nbId || (d?.team === 'Company' ? d.name : u.driverId) || '待定'} label={zoneName(u, drivers)} /></td></tr>); })}</tbody></table>
          <button className="primary big" onClick={finish}>{done.includes(r.route) ? '下一条线' : '做完了，下一条线'}</button>
        </div>
        <div className="ulist"><div>{lines.map(x => (
          <button key={x.route} className={`${x === r ? 'on' : ''} ${done.includes(x.route) ? 'done' : ''}`} onClick={() => setSel(x.route)}>{x.route.slice(3)}{done.includes(x.route) ? ' ✓' : ''}<small>{x.units.length} 人</small></button>
        ))}</div></div>
      </section>
      <MapView routes={plan.routes} focus={r.route} onPick={() => {}} zones={view.zones} colorOf={view.colorOf} start={view.start} end={view.end} fitKey={r.route} />
    </main>
  );
}

function PresetView({ mapping, setMapping, drivers }: { mapping: Record<string, string>; setMapping: (m: Record<string, string>) => void; drivers: Record<string, Driver> }) {
  const rows = presets(mapping);
  return (
    <main className="page">
      <h2>NB 一键模板</h2>
      <p>NB「批量排单 → 新增预设模板」里要填的内容，都在这张表里。模板按路线号派给司机，所以 NB 要按下面 {rows.length} 个子区建路线号，这张表才用得上。</p>
      <p>NB 也在做另一种一键：记住每次圈的形状，形状差不多就能直接套用。所以每天照同样的边界圈。</p>
      <p><b>子区边界和司机名单是公司资料，发给 NB 之前先跟上级确认。</b></p>
      <div className="row">
        <button className="primary" onClick={() => save(`YOW-${rows.length}子区边界.geojson`, subZonesGeojson(), 'application/geo+json')}>下载子区边界</button>
        <button onClick={() => save('YOW预设模板.csv', presetsCsv(mapping, drivers), 'text/csv')}>下载模板表</button>
      </div>
      <div className="scroll"><table>
        <thead><tr><th>模板名称</th><th>建议路线号</th><th>默认司机</th><th>起始点</th><th>结束点</th></tr></thead>
        <tbody>{rows.map(p => (
          <tr key={p.key}><td><Copy text={p.name} /></td><td>{p.route}</td>
            <td><DriverSelect label={`${p.route} 默认司机`} value={p.driverId} drivers={drivers} off={[]} onChange={id => setMapping({ ...mapping, [p.key]: id })} /></td>
            <td><Copy text={p.start} /></td><td><Copy text={p.end} /></td></tr>
        ))}</tbody>
      </table></div>
    </main>
  );
}

function DriversView({ drivers, setDrivers, off, setOff }: { drivers: Record<string, Driver>; setDrivers: (d: Record<string, Driver>) => void; off: string[]; setOff: (o: string[]) => void }) {
  const [msg, setMsg] = useState('');
  const [id, setId] = useState('');
  const list = Object.entries(drivers).sort((a, b) => (a[1].team === 'Company' ? 0 : 1) - (b[1].team === 'Company' ? 0 : 1) || a[1].team.localeCompare(b[1].team));
  const upd = (k: string, p: Partial<Driver>) => setDrivers({ ...drivers, [k]: { ...drivers[k], ...p } });
  return (
    <main className="page">
      <h2>司机</h2>
      <p>勾「休息」只影响当天。NB 司机号填一次就会记住，执行单会直接用它。</p>
      <div className="row">
        <button onClick={() => { const r = readOldRoster(drivers); if (r) { setDrivers(r); setMsg(`已同步，现在 ${Object.keys(r).length} 人`); } else setMsg('这个浏览器里没有旧工具的名册，先打开一次旧派单工具再来'); }}>从旧派单工具同步名册</button>
        <form onSubmit={e => { e.preventDefault(); const k = id.trim(); if (k && !drivers[k]) { setDrivers({ ...drivers, [k]: { name: k, team: 'Unassigned' } }); setId(''); setMsg(`已加 ${k}，在表里改名字和团队`); } }}>
          <input aria-label="新司机号" value={id} onChange={e => setId(e.target.value)} placeholder="新司机号" /><button>添加</button></form>
        {msg && <span role="status">{msg}</span>}
      </div>
      <div className="scroll"><table>
        <thead><tr><th>休息</th><th>Uni 司机号</th><th>名字</th><th>团队</th><th>单量上限</th><th>NB 司机号</th></tr></thead>
        <tbody>{list.map(([k, d]) => (
          <tr key={k} className={off.includes(k) ? 'off' : ''}>
            <td><input type="checkbox" aria-label={`${d.name} ${k} 休息`} checked={off.includes(k)} onChange={e => setOff(e.target.checked ? [...off, k] : off.filter(x => x !== k))} /></td>
            <td>{k}</td><td><input aria-label={`${k} 名字`} value={d.name} onChange={e => upd(k, { name: e.target.value })} /></td>
            <td><select aria-label={`${k} 团队`} value={d.team} onChange={e => upd(k, { team: e.target.value as Team })}>{['Company', ...DSPS, 'Unassigned'].map(t => <option key={t}>{t}</option>)}</select></td>
            <td><input className="num" type="number" aria-label={`${k} 上限`} value={d.cap ?? ''} onChange={e => upd(k, { cap: +e.target.value || undefined })} /></td>
            <td><input aria-label={`${k} NB 司机号`} value={d.nbId ?? ''} onChange={e => upd(k, { nbId: e.target.value.trim() || undefined })} /></td>
          </tr>
        ))}</tbody>
      </table></div>
    </main>
  );
}

function MessageView({ plan, drivers, date, batch, setMeta }: { plan: Plan; drivers: Record<string, Driver>; date: string; batch: string; setMeta: (m: { date?: string; batch?: string }) => void }) {
  const teams = plan.shares.map(s => s.team);
  const us = date.replace(/(\d+)-(\d+)-(\d+)/, '$2/$3/$1');
  return (
    <main className="page wide">
      <h2>群消息</h2>
      <div className="row">
        <label>派送日期 <input type="date" value={date} onChange={e => setMeta({ date: e.target.value })} /></label>
        <label>批次号 <input value={batch} onChange={e => setMeta({ batch: e.target.value })} /></label>
      </div>
      <div className="msgs">{teams.map(t => {
        const m = teamMessage(plan, t, drivers, us, batch), s = plan.shares.find(x => x.team === t)!;
        return <article key={t}><header><b>{t === 'Company' ? '公司司机' : t === 'Unassigned' ? '还没派出去' : t}</b><span className={s.over ? 'over' : ''}>{s.count} 单 · {(s.share * 100).toFixed(1)}%</span>{t !== 'Unassigned' && <Copy text={m} label="复制" />}</header><pre>{m}</pre></article>;
      })}</div>
    </main>
  );
}
