/* 书签「NB 排线助手」的计算部分：不碰页面，能单独测。由 src/bookmarklet.ts 拼进书签 */
const NBCore = (() => {
  const cutsFit = (c, n) => !!c && c.length > 0 && c[0][0] === 1 && c[c.length - 1][1] === n && c.every((r, i) => r[1] >= r[0] && (!i || r[0] === c[i - 1][1] + 1));
  /** "1-116, 117-233" → [[1,116],[117,233]]，必须从 1 接到 n */
  const parseCuts = (text, n) => {
    const c = [...String(text).matchAll(/(\d+)\s*[-–—~]\s*(\d+)/g)].map(m => [+m[1], +m[2]]);
    return cutsFit(c, n) ? c : null;
  };
  const evenCuts = (n, k) => {
    const out = []; let at = 1;
    for (let i = 0; i < k; i++) { const c = Math.floor(n / k) + (i < n % k ? 1 : 0); if (c) out.push([at, at + c - 1]); at += c; }
    return out;
  };
  /** 排单号必须正好是 1..n；有单派掉了，空着的号要正好和派掉的一样多。断号、重号都列出来 */
  const checkNumbers = (nums, n = 0, gone = 0) => {
    const v = [...nums].sort((a, b) => a - b), have = new Set(v), miss = [];
    for (let i = 1; i <= Math.max(n, v[v.length - 1] || 0); i++) if (!have.has(i)) miss.push(i);
    const dup = v.filter((x, i) => i && x === v[i - 1]);
    return { ok: v.length > 0 && !dup.length && miss.length === gone, dup, miss };
  };
  /** 派掉的单不在「区域」里了，空着的号就是它们。jobs 是书签看着派完的那几段，知道是谁；别的先记 ? */
  const withGone = (items, n, jobs = []) => {
    const at = new Map(items.map(i => [i.n, i])), who = x => jobs.find(j => x >= j.from && x <= j.to)?.got || '?';
    return Array.from({ length: n }, (_, i) => at.get(i + 1) || { n: i + 1, driver: who(i + 1), fsa: '', gone: true });
  };
  /** 派完又在 NB 里换过人的，书签记的就不对了：单数超过「司机」面板的，退回 ? */
  const dropStale = (items, drivers) => {
    const n = {}, max = Object.fromEntries(drivers.map(d => [d.id, d.n])); items.forEach(i => { n[i.driver] = (n[i.driver] || 0) + 1; });
    return items.map(i => (i.gone && n[i.driver] > (max[i.driver] || 0) ? { ...i, driver: '?' } : i));
  };
  /** 「司机」面板 → 每条线谁拿了几单 */
  const tallyDrivers = list => {
    const m = new Map();
    for (const d of list) for (const p of [].concat(d.driverRoutePlans || [])) for (const o of p.customerOrders || []) if (/^33\d{3}$/.test(o.routeNumber)) { const k = `${o.routeNumber} ${d.driverNum}`; m.set(k, (m.get(k) || 0) + 1); }
    return [...m].map(([k, n]) => ({ no: k.slice(0, 5), id: k.slice(6), n })).sort((a, b) => a.no - b.no || a.id - b.id);
  };

  /**
   * 「司机」面板 → 每条线谁拿了哪段。NB 给每单都留着整条线的号（deliveryOrderSortNo），所以号段能直接读出来。
   * 同一条线里号码撞了的，是后来单独排的几单（飞单），号从 1 另起：留下单数最多的一套当整条线，撞的那几段标 extra。
   * loose：撞的太多，说明 NB 给每个人的号都从 1 起，接不成一条线，网站只按单数排，号段不算数。
   * full：NB 写着「已全部规划」的线 → 总单数。司机开始送以后，送掉的单会从「司机」面板消失（2026-12-27 在真 NB 上看到），
   * 这种线中间空着的号不是没派，是送掉了，要接回去，不然一个人的一段会碎成好几段。
   */
  const boardOf = (list, full = new Map()) => {
    const lines = new Map();
    for (const d of list) for (const p of [].concat(d.driverRoutePlans || [])) {
      const by = new Map();
      for (const o of p.customerOrders || []) if (/^33\d{3}$/.test(o.routeNumber)) { if (!by.has(o.routeNumber)) by.set(o.routeNumber, []); by.get(o.routeNumber).push(+o.deliveryOrderSortNo); }
      for (const [no, v] of by) {
        if (!lines.has(no)) lines.set(no, []);
        const out = lines.get(no), who = { plan: p.planName, id: String(d.driverNum), name: String(d.name || '').replace(/[\u200b-\u2060\t\n]/g, ' ').trim() };
        if (v.some(x => !(x > 0)) || new Set(v).size !== v.length) { out.push({ ...who, from: 0, to: 0, n: v.length }); continue; }
        v.sort((a, b) => a - b).forEach((x, i) => { const l = out[out.length - 1]; if (i && l.to === x - 1) { l.to = x; l.n++; } else out.push({ ...who, from: x, to: x, n: 1 }); });
      }
    }
    return [...lines].sort((a, b) => a[0] - b[0]).map(([no, runs]) => {
      const r = runs.filter(x => x.n && x.from).sort((a, b) => a.to - b.to || a.from - b.from), best = [{ n: 0, pick: [] }];
      r.forEach((x, i) => {
        let j = i; while (j > 0 && r[j - 1].to >= x.from) j--;
        const take = { n: best[j].n + x.n, pick: [...best[j].pick, x] }; best.push(take.n > best[i].n ? take : best[i]);
      });
      const main = best[r.length].pick, extra = joinPlan(runs.filter(x => !main.includes(x))), rows = []; let at = 1;
      if (extra.some(x => !x.from || x.n > 40)) return { no, loose: true, rows: [...runs].sort((a, b) => b.n - a.n), extra: [] };
      for (const x of main) { if (x.from > at) rows.push({ id: '', name: '', from: at, to: x.from - 1, n: x.from - at }); rows.push(x); at = x.to + 1; }
      return { no, loose: false, ...(full.has(no) ? heal(rows, full.get(no) - extra.reduce((a, x) => a + x.n, 0)) : { rows, gone: 0 }), extra };
    });
  };
  /** 飞单送掉几单以后也会断号：同一个规划号的并成一段 */
  const joinPlan = runs => runs.reduce((out, x) => { const p = out.find(y => x.from && y.from && y.id === x.id && y.plan === x.plan); if (p) { p.from = Math.min(p.from, x.from); p.to = Math.max(p.to, x.to); p.n += x.n; } else out.push({ ...x }); return out; }, []);
  /** 送掉的单接回去。同一个规划号中间空的，就是他的；两个人交界处空几单，先算给前一个，edge 记着有几单说不准；空了一大段，是有人整段送完了，写 ? */
  const heal = (rows, size) => {
    const src = [...rows], out = [], end = src[src.length - 1]?.to || 0; if (size - end > 20) src.push({ id: '', name: '', from: end + 1, to: size, n: size - end }); let gone = 0;
    for (let i = 0; i < src.length; i++) {
      const x = src[i], p = out[out.length - 1], q = src[i + 1]; if (x.id) { out.push({ ...x }); continue; }
      gone += x.n;
      if (p && q && p.id === q.id && p.plan === q.plan) { p.to = q.to; p.n = p.to - p.from + 1; i++; }
      else if (x.n <= 5 && p && p.id !== '?') { p.to = x.to; p.n += x.n; p.edge = x.n; }
      else if (x.n <= 5 && !p && q) src[i + 1] = { ...q, from: x.from, n: q.n + x.n };
      else out.push({ ...x, id: '?' });
    }
    return { rows: out, gone };
  };
  /** 记下的切点和 NB 里真派的合不合：一个区和一段派单，要么一个包住另一个，要么不挨着。交叉了，说明圈完又重排过 */
  const cutsClash = (cuts, rows) => rows.some(r => r.id && cuts.some(c => c[0] <= r.to && r.from <= c[1] && !(c[0] >= r.from && c[1] <= r.to) && !(r.from >= c[0] && r.to <= c[1])));

  const inRing = (x, y, r) => {
    let c = false;
    for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; }
    return c;
  };
  /** NB 刷新后区域名就没了，但号码还在。按每单落在分区图的哪一区，反推从哪个号切开。labels[i] 是第 i+1 号所在的区，0 = 图外 */
  const inferCuts = (labels, k) => {
    const n = labels.length;
    if (k < 1 || n < k) return null;
    const cnt = Array.from({ length: k + 1 }, () => new Array(n + 1).fill(0));
    for (let z = 1; z <= k; z++) for (let i = 1; i <= n; i++) cnt[z][i] = cnt[z][i - 1] + (labels[i - 1] === z ? 1 : 0);
    let best = cnt[1].slice(); const from = [null, null];
    for (let z = 2; z <= k; z++) {
      const next = new Array(n + 1).fill(-Infinity), cut = new Array(n + 1).fill(0); let top = -Infinity, at = 0;
      for (let i = z; i <= n; i++) {
        const v = best[i - 1] - cnt[z][i - 1];
        if (v > top) { top = v; at = i - 1; }
        next[i] = top + cnt[z][i]; cut[i] = at;
      }
      best = next; from[z] = cut;
    }
    const cuts = []; let end = n;
    for (let z = k; z >= 1; z--) { const a = z > 1 ? from[z][end] : 0; cuts.unshift([a + 1, end]); end = a; }
    const known = labels.filter(Boolean).length;
    return { cuts, match: known ? best[n] / known : 0 };
  };

  /** items: [{n, driver, fsa}]，号码已确认连续。区里中途换过司机就再分一行，区号不变。不知道切点（cuts 空）时只按派没派、派给谁分行，区写 - */
  const rowsOf = (line, items, cuts) => {
    const it = [...items].sort((a, b) => a.n - b.n), n = it.length, starts = new Set([1, ...cuts.map(c => c[0])]);
    for (let i = 1; i < n; i++) if ((it[i].driver || '') !== (it[i - 1].driver || '')) starts.add(i + 1);
    const s = [...starts].sort((a, b) => a - b);
    return s.map((from, i) => {
      const to = (s[i + 1] || n + 1) - 1, part = it.slice(from - 1, to), f = {};
      part.forEach(o => { if (o.fsa) f[o.fsa] = (f[o.fsa] || 0) + 1; });
      return { zone: cuts.length ? `${line}-${cuts.findIndex(c => from >= c[0] && from <= c[1]) + 1}NB` : '-', from, to, n: to - from + 1, driver: part[0].driver || '', fsa: Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]) };
    });
  };
  /** 粘到网站的两种表。第一行带版本，网站看得出是不是旧书签。第二格是 @ 的，是「司机」面板上谁拿了几单；是 ! 的，是说明 */
  const totalsText = (batch, lines, ver) => [`NB单量\t${batch}\t书签 ${ver}`, ...lines.map(l => `${l.no}\t${l.total}`)].join('\n');
  const rangesText = (batch, lines, ver) => [`NB号段\t${batch}\t书签 ${ver}`, '线\t区\t号段\t单量\t已派司机\t邮编',
    ...lines.flatMap(l => [...l.rows.map(r => [l.no, r.zone, `${r.from}-${r.to}`, r.n, r.driver, r.fsa.join(' ')].join('\t')), ...(l.drivers || []).map(d => `${l.no}\t@\t${d.id}\t${d.n}`), ...(l.note ? [`${l.no}\t!\t${l.note}`] : [])])].join('\n');
  /** 一段单在「司机」面板的哪个规划号里：人对、线对、号正好从 from 到 to，里面也没有别的单 */
  const planOf = (list, id, no, from, to) => {
    for (const d of list) if (String(d.driverNum) === id) for (const p of [].concat(d.driverRoutePlans || [])) {
      const os = p.customerOrders || [], n = os.filter(o => o.routeNumber === no).map(o => +o.deliveryOrderSortNo).sort((a, b) => a - b);
      if (os.length === to - from + 1 && n.length === os.length && n.every((x, i) => x === from + i)) return p;
    }
    return null;
  };
  /** 「30-50」。中文的「到」、长横、全角数字都认；只写一个数就是那一单 */
  const parseSpan = text => { const m = String(text).normalize('NFKC').trim().match(/^#?(\d{1,4})(?:\s*(?:[-–—―−~到至]|to)+\s*#?(\d{1,4}))?$/i); if (!m) return null; const a = +m[1], b = +(m[2] || m[1]); return a >= 1 && b >= a ? [a, b] : null; };
  /** 司机名下的 from-to 在哪个规划号里。parts 是他名下每个规划号的每条线，hits 是有这几号的。落在不止一处就让人看，不猜 */
  const spanOf = (list, id, from, to) => {
    const mine = list.filter(d => String(d.driverNum) === id), parts = mine.flatMap(d => [].concat(d.driverRoutePlans || [])).flatMap(p => {
      const by = new Map(); for (const o of p.customerOrders || []) if (/^33\d{3}$/.test(o.routeNumber)) by.set(String(o.routeNumber), [...(by.get(String(o.routeNumber)) || []), o]);
      return [...by].map(([no, os]) => { const ns = os.map(o => +o.deliveryOrderSortNo); return { plan: p.planName, all: p.customerOrders, no, lo: Math.min(...ns), hi: Math.max(...ns), want: os.filter(o => +o.deliveryOrderSortNo >= from && +o.deliveryOrderSortNo <= to) }; });
    });
    return { parts, hits: parts.filter(p => p.want.length) };
  };
  /** 一串号写成段：31、32、40 → 31-32、40 */
  const runs = ns => { const out = []; for (const n of [...ns].sort((a, b) => a - b)) { const q = out[out.length - 1]; if (q && q[1] === n - 1) q[1] = n; else out.push([n, n]); } return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)); };
  /** 这几单现在在谁名下。有一单找不到就不说 */
  const holders = (list, ids) => { const left = new Set(ids), who = new Set(); for (const d of list) for (const p of [].concat(d.driverRoutePlans || [])) for (const o of p.customerOrders || []) if (left.delete(o.entrustedOrderNumber)) who.add(String(d.driverNum)); return left.size ? [] : [...who]; };
  const under = (list, id, ids) => { const w = new Set(ids); return list.filter(d => String(d.driverNum) === id).flatMap(d => [].concat(d.driverRoutePlans || [])).reduce((n, p) => n + (p.customerOrders || []).filter(o => w.has(o.entrustedOrderNumber)).length, 0); };
  /** 派单结果。号段前有 + 的是飞单，号自己从 1 起；写 ~ 的，号段接不上；司机号写 ? 的，送完了，看不出是谁。名字后面多一个数的，是最后那几单送掉了，说不准是这个人的还是下一个人的。= 是这条线在 NB 里的总单数，后面写 full 的是整条派完了 */
  const boardText = (batch, lines, totals, ver) => [`NB派线\t${batch}\t书签 ${ver}`, '线\t号段\t单量\t司机号\t名字',
    ...lines.flatMap(l => [...l.rows.map(r => [l.no, l.loose ? '~' : `${r.from}-${r.to}`, r.n, r.id, r.name, ...(r.edge ? [r.edge] : [])]), ...l.extra.map(r => [l.no, `+${r.from}-${r.to}`, r.n, r.id, r.name])].map(r => r.join('\t'))),
    ...totals.map(t => `${t.no}\t=\t${t.total}${t.full ? '\tfull' : ''}`)].join('\n');
  /** 网站复制来的派单表：线 号段 司机号 名字 从哪个大号转（空着就是第一次派） */
  const parseJobs = text => {
    const ls = String(text).replace(/\r/g, '').split('\n').map(l => l.split('\t')), head = ls.find(l => l[0].trim() === 'NB派单'); if (!head) return null;
    return { batch: (head[1] || '').trim(), jobs: ls.flatMap(l => { const r = (l[1] || '').match(/^(\d+)-(\d+)$/); return /^33\d{3}$/.test(l[0].trim()) && r && /^\d{5}(\d{3})?$/.test((l[2] || '').trim()) ? [{ no: l[0].trim(), from: +r[1], to: +r[2], id: l[2].trim(), name: (l[3] || '').trim(), main: /^\d{5}$/.test((l[4] || '').trim()) ? l[4].trim() : '', state: '' }] : []; }) };
  };
  return { cutsFit, parseCuts, evenCuts, checkNumbers, withGone, dropStale, tallyDrivers, inRing, inferCuts, rowsOf, boardOf, cutsClash, planOf, parseSpan, spanOf, runs, holders, under, totalsText, rangesText, boardText, parseJobs };
})();
