/* 书签「NB 排线助手」的计算部分：不碰页面，能单独测。由 src/bookmarklet.ts 拼进书签 */
const NBCore = (() => {
  /** NB 的线名 → 我们的线号。2026-12-30 起 NB 把 33014 改叫 YOW-OTT-014，两种都认；不是渥太华的线是空的 */
  const lineNo = name => { const m = String(name ?? '').match(/^\s*(?:(33\d{3})(?!\d)|YOW-(?:[A-Z]+-)?0?(\d{2})(?!\d))/i); return m ? m[1] || `330${m[2]}` : ''; };
  const sameNo = text => String(text).replace(/YOW-(?:[A-Z]+-)?0?(\d{2})(?!\d)/gi, '330$1');
  const plansOf = d => [].concat(d.driverRoutePlans || []), isYow = o => !!lineNo(o.routeNumber), num = o => +o.deliveryOrderSortNo;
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
    for (const d of list) for (const p of plansOf(d)) for (const o of p.customerOrders || []) if (isYow(o)) { const k = `${lineNo(o.routeNumber)} ${d.driverNum}`; m.set(k, (m.get(k) || 0) + 1); }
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
    for (const d of list) for (const p of plansOf(d)) {
      const by = new Map();
      for (const o of p.customerOrders || []) if (isYow(o)) { const no = lineNo(o.routeNumber); if (!by.has(no)) by.set(no, []); by.get(no).push(num(o)); }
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
      const main = best[r.length].pick, extra = joinPlan(runs.filter(x => !main.includes(x)));
      if (extra.some(x => !x.from || x.n > 40)) return { no, loose: true, rows: [...runs].sort((a, b) => b.n - a.n), extra: [] };
      const rows = withGaps(main); return { no, loose: false, ...(full.has(no) ? heal(rows, full.get(no) - extra.reduce((a, x) => a + x.n, 0)) : { rows, gone: 0 }), extra };
    });
  };
  /** 中间空着的号补成一段，id 是空的。n 是整条线排到几号，写了，最后空着的也补 */
  const withGaps = (rows, n = 0) => { const out = []; let at = 1; for (const x of [...rows, { from: n + 1 }]) { if (x.from > at) out.push({ id: '', name: '', from: at, to: x.from - 1, n: x.from - at }); if (x.id) { out.push(x); at = x.to + 1; } } return out; };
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

  /** 按位置推的切点，边上会差几单。旁边正好换了司机（at 是换人的那几个号），就挪过去，不然一个人的一段会多碎出几单 */
  const snapCuts = (cuts, n, at) => {
    const near = Math.max(5, (n / cuts.length) * 0.15);
    const from = cuts.map(([a], i) => { const b = i ? at.filter(x => Math.abs(x - a) <= near).sort((p, q) => Math.abs(p - a) - Math.abs(q - a))[0] : 0; return b || a; });
    return from.every((a, i) => !i || a > from[i - 1]) ? from.map((a, i) => [a, (from[i + 1] || n + 1) - 1]) : cuts;
  };

  /**
   * 派过司机、又没记下切点的线，推每个区的号段：一个规划号当一个区，没派的那截按位置分。
   * rows 是从 1 接到底的几段（没派的 id 是空的），labels 是每个号在分区图的哪一区，0 是不知道。
   * 每一段都要八成以上落在自己那区，没派的那截两头十来单也要对得上（对不上多半是那个区只派了一半）。不然返回 null，不硬推
   */
  const planCuts = (rows, k, labels) => {
    const open = rows.filter(r => !r.id).length, left = k - rows.length + open, out = []; if (open === 1 ? left < 1 : left !== open) return null;
    for (const r of rows) {
      if (r.id) { out.push([r.from, r.to]); continue; }
      const at = out.length, m = open > 1 ? 1 : left, lab = (labels || []).slice(r.from - 1, r.to).map(z => z && (z > at ? z - at : 99)), g = inferCuts(lab, m), sure = (part, z, share) => { const s = part.filter(Boolean); return s.length * 2 > part.length && s.filter(x => x === z).length >= s.length * share; };
      if (!g || !g.cuts.every(([a, b], i) => sure(lab.slice(a - 1, b), i + 1, 0.8)) || !sure(lab.slice(0, 10), 1, 0.5) || !sure(lab.slice(-10), m, 0.5)) return null;
      out.push(...g.cuts.map(c => c.map(x => x + r.from - 1)));
    }
    return out;
  };

  /**
   * items: [{n, driver, fsa}]，号码已确认连续。区里中途换过司机就再分一行，区号不变。不知道切点（cuts 空）时只按派没派、派给谁分行，区写 -。
   * marks 是每个规划号从几号起，两段挂在同一个大号上也分得开。soft：切点是推的，区还是写 -，第几区另外记在 guess
   */
  const rowsOf = (line, items, cuts, marks = [], soft = false) => {
    const it = [...items].sort((a, b) => a.n - b.n), n = it.length, starts = new Set([1, ...cuts.map(c => c[0]), ...marks]);
    for (let i = 1; i < n; i++) if ((it[i].driver || '') !== (it[i - 1].driver || '')) starts.add(i + 1);
    const s = [...starts].sort((a, b) => a - b);
    return s.map((from, i) => {
      const to = (s[i + 1] || n + 1) - 1, part = it.slice(from - 1, to), f = {}, z = cuts.findIndex(c => from >= c[0] && from <= c[1]) + 1;
      part.forEach(o => { if (o.fsa) f[o.fsa] = (f[o.fsa] || 0) + 1; });
      return { zone: z && !soft ? `${line}-${z}NB` : '-', from, to, n: to - from + 1, driver: part[0].driver || '', fsa: Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]), ...(z && soft ? { guess: z } : {}) };
    });
  };
  /** 粘到网站的两种表。第一行带版本，网站看得出是不是旧书签。第二格是 @ 的，是「司机」面板上谁拿了几单；是 ! 的，是说明。区写 - 而第 7 格有数的，是推的第几区 */
  const totalsText = (batch, lines, ver) => [`NB单量\t${batch}\t书签 ${ver}`, ...lines.map(l => `${l.no}\t${l.total}`)].join('\n');
  const rangesText = (batch, lines, ver) => [`NB号段\t${batch}\t书签 ${ver}`, '线\t区\t号段\t单量\t已派司机\t邮编',
    ...lines.flatMap(l => [...l.rows.map(r => [l.no, r.zone, `${r.from}-${r.to}`, r.n, r.driver, r.fsa.join(' '), ...(r.guess ? [r.guess] : [])].join('\t')), ...(l.drivers || []).map(d => `${l.no}\t@\t${d.id}\t${d.n}`), ...(l.note ? [`${l.no}\t!\t${l.note}`] : [])])].join('\n');
  /** 一串号写成段：31、32、40 → 31-32、40 */
  const runs = ns => { const out = []; for (const n of [...new Set(ns)].sort((a, b) => a - b)) { const q = out[out.length - 1]; if (q && q[1] === n - 1) q[1] = n; else out.push([n, n]); } return out.map(([a, b]) => (a === b ? `${a}` : `${a}-${b}`)); };
  /**
   * 「哪几号」那一格 → { no, spans, all }。30-50、30到50、「30-50，62」、「33017 30-50」（一个人有几条线时写明是哪条）、「全部」。
   * 空着 spans 是 null，认不出来返回 null。「30 50」中间只有空格，不知道是一段还是两单，不认
   */
  const parseWant = text => {
    let no = '', t = sameNo(text).normalize('NFKC').trim().replace(/#?(?<!\d)(33\d{3})(?!\d)(?:-\d{1,2} ?NB)?/i, (_, n) => { no = n; return ''; }).replace(/^[\s:,的]+/, '').trim();
    if (!t) return { no, spans: null }; if (/^(全部|全都|整条|整段|all)$/i.test(t)) return { no, spans: [[1, 9999]], all: true };
    const spans = []; for (const p of t.split(/[,;、&+]|和|及|and/i)) {
      const m = p.trim().match(/^#?(\d{1,4})\s*号?(?:\s*(?:[-–—―−~到至]|to)+\s*#?(\d{1,4}))?\s*[号单]?$/i), a = m && +m[1], b = m && +(m[2] || m[1]); if (!m || a < 1 || b < a) return null; spans.push([a, b]);
    }
    return { no, spans };
  };
  /** 一句话里的「从谁、哪几号、给谁」：90005 30-50 90003、从 90005 转 30-50 给 90003、30-50 from 90005 to 90003。三样里至少有两样才算，不然返回 null */
  const parseMove = text => {
    let t = sameNo(text).normalize('NFKC'), no = ''; const ID = '(900\\d{2}(?:\\d{3})?|30880)(?!\\d)', take = re => { const m = t.match(re); if (!m) return ''; t = t.replace(m[0], ' '); return m[1]; };
    no = take(/#?(?<!\d)(33\d{3})(?!\d)(?:-\d{1,2} ?NB)?/i);
    let id = take(new RegExp(`(?:从|由|from)[^\\d]{0,24}?${ID}`, 'i')), to = take(new RegExp(`(?:给|到|to|>|→)[^\\d]{0,24}?${ID}`, 'i')); id ||= take(new RegExp(`(?<!\\d)${ID}`)); to ||= take(new RegExp(`(?<!\\d)${ID}`));
    const one = '#?\\d{1,3}(?!\\d)', two = `${one}\\s*(?:[-–—―−~到至]|to)+\\s*${one}`, span = (t.match(new RegExp(`(?<!\\d)${two}(?:\\s*[,、和及&+]\\s*(?:${two}|${one}))*`, 'i')) || [''])[0].replace(/\s+/g, ' ').trim();
    return (id && to) || (span && (id || to)) ? { id, to, span: [no, span].filter(Boolean).join(' ') } : null;
  };
  /** 司机名下的单，每个规划号的每条线一份。want 是要的那几单（不写 spans 就是全部），nums 写成段，dup 是一个号上有两单的 */
  const spanOf = (list, id, { no = '', spans = null } = {}) => list.filter(d => String(d.driverNum) === id).flatMap(plansOf).flatMap(p => {
    const by = {}; for (const o of p.customerOrders || []) if (isYow(o) && (!no || lineNo(o.routeNumber) === no)) (by[lineNo(o.routeNumber)] ??= []).push(o);
    return Object.entries(by).map(([k, os]) => {
      const want = spans ? os.filter(o => spans.some(([a, b]) => num(o) >= a && num(o) <= b)) : os, got = want.map(num), ns = os.map(num).filter(x => x > 0);
      return { plan: p.planName, no: k, all: p.customerOrders, n: os.length, lo: ns.length ? Math.min(...ns) : 0, hi: ns.length ? Math.max(...ns) : 0, want, nums: runs(got), dup: runs(got.filter((x, i) => got.indexOf(x) !== i)) };
    });
  }).sort((a, b) => a.no - b.no || a.lo - b.lo);
  /**
   * 从 id 名下挑出要转的几单。清楚的给 hit 和 miss（要了却不在他名下的号）；不清楚的给 ask，让人看，不猜：
   * none 名下没单；miss 没有这几号；这两种和 count 的 kin 是同一家（前五位一样）里有这几号的，中介的单可能还在大号上，也可能已经转给他家的人；dup 一个号上有两单；
   * whole 没写哪几号；all 整条都转，可他有好几段；lines 几条线都有；split 分在几个规划号里；count 说的可能是他自己的第几单。后面这五种带 opts，人点一个再来（带着 plan）
   */
  const chooseMove = (list, id, { no = '', spans = null, all = false, plan = '' }) => {
    const parts = spanOf(list, id, { no, spans: all ? null : spans }), hits = parts.filter(p => p.want.length), opt = (p, more) => ({ no: p.no, plan: p.plan, spans: spans || [[1, 9999]], all: all || !spans, n: p.want.length, nums: p.nums, ...more });
    const kin = () => list.map(d => String(d.driverNum)).filter(k => k !== id && k.slice(0, 5) === id.slice(0, 5) && spanOf(list, k, { no, spans: all ? null : spans }).some(p => p.want.length));
    if (!parts.length) { const own = spanOf(list, id); return { ask: own.length ? 'miss' : 'none', parts: own, kin: kin() }; }
    if (!spans) return { ask: 'whole', opts: parts.map(p => opt(p)) };
    const [p] = parts, from = Math.min(...spans.map(s => s[0])), at = p.lo - 1;
    // 他只有一段，前一号在别人名下（所以他那段从哪开始是准的），要的号却在他前面：多半是按自己的第几单数的
    if (!plan && !all && parts.length === 1 && at > 0 && from <= at && list.some(d => String(d.driverNum) !== id && spanOf([d], String(d.driverNum), { no: p.no }).some(q => q.hi === at && q.n > 20))) {
      const own = spans.map(([a, b]) => [a + at, b + at]), q = spanOf(list, id, { no: p.no, spans: own })[0];
      if (q.want.length && own.every(s => s[1] <= p.hi)) return { ask: 'count', parts, kin: kin(), opts: [opt(q, { spans: own, own: true }), ...hits.map(h => opt(h))] };
    }
    if (!hits.length) return { ask: 'miss', parts, kin: kin() };
    if (!plan && hits.length > 1) return { ask: all ? 'all' : hits.every(h => h.no === hits[0].no) ? 'split' : 'lines', opts: hits.map(h => opt(h)) };
    const hit = plan ? hits.find(h => h.plan === plan) : hits[0]; if (!hit) return { ask: 'miss', parts, kin: [] };
    if (hit.dup.length && !all) return { ask: 'dup', nums: hit.dup, parts };
    const has = new Set(hits.filter(h => h.no === hit.no).flatMap(h => h.want.map(num))), miss = new Set(); if (!all) for (const [a, b] of spans) for (let n = a; n <= b; n++) if (!has.has(n)) miss.add(n);
    return { hit, miss: [...miss] };
  };
  /** 这几单现在在谁名下。有一单找不到就不说 */
  const holders = (list, ids) => { const left = new Set(ids), who = new Set(); for (const d of list) for (const p of plansOf(d)) for (const o of p.customerOrders || []) if (left.delete(o.entrustedOrderNumber)) who.add(String(d.driverNum)); return left.size ? [] : [...who]; };
  const under = (list, id, ids) => { const w = new Set(ids); return list.filter(d => String(d.driverNum) === id).flatMap(plansOf).reduce((n, p) => n + (p.customerOrders || []).filter(o => w.has(o.entrustedOrderNumber)).length, 0); };
  /** 派单结果。号段前有 + 的是飞单，号自己从 1 起；写 ~ 的，号段接不上；司机号写 ? 的，送完了，看不出是谁。名字后面多一个数的，是最后那几单送掉了，说不准是这个人的还是下一个人的。= 是这条线在 NB 里的总单数，后面写 full 的是整条派完了 */
  const boardText = (batch, lines, totals, ver) => [`NB派线\t${batch}\t书签 ${ver}`, '线\t号段\t单量\t司机号\t名字',
    ...lines.flatMap(l => [...l.rows.map(r => [l.no, l.loose ? '~' : `${r.from}-${r.to}`, r.n, r.id, r.name, ...(r.edge ? [r.edge] : [])]), ...l.extra.map(r => [l.no, `+${r.from}-${r.to}`, r.n, r.id, r.name])].map(r => r.join('\t'))),
    ...totals.map(t => `${t.no}\t=\t${t.total}${t.full ? '\tfull' : ''}`)].join('\n');
  /** 网站复制来的派单表：线 号段 司机号 名字 从谁名下转（中介大号，或者他家原来报的那个；空着就是第一次派） */
  const parseJobs = text => {
    const ls = String(text).replace(/\r/g, '').split('\n').map(l => l.split('\t')), head = ls.find(l => l[0].trim() === 'NB派单'); if (!head) return null;
    return { batch: (head[1] || '').trim(), jobs: ls.flatMap(l => { const r = (l[1] || '').match(/^(\d+)-(\d+)$/); return /^33\d{3}$/.test(l[0].trim()) && r && /^\d{5}(\d{3})?$/.test((l[2] || '').trim()) ? [{ no: l[0].trim(), from: +r[1], to: +r[2], id: l[2].trim(), name: (l[3] || '').trim(), main: /^\d{5}(\d{3})?$/.test((l[4] || '').trim()) ? l[4].trim() : '', state: '' }] : []; }) };
  };
  /** NB 里的司机名单，只要渥太华的号：个人司机、中介主账号、主账号下面的子账号。和「司机号总表」一个样子，网站用同一段来读 */
  const peopleOf = list => (list || []).map(d => ({ id: String(d.driverNum ?? '').trim(), name: String(d.name ?? '').replace(/[\u200b-\u2060]/g, '').replace(/\s+/g, ' ').trim() })).filter(d => /^(900\d{2}(\d{3})?|30880)$/.test(d.id) && d.name).sort((a, b) => (a.id < b.id ? -1 : 1));
  const peopleText = (list, ver) => [`NB名单\t书签 ${ver}`, 'NB 司机号\t姓名', ...list.map(d => `${d.id}\t${d.name}`)].join('\n');
  /** 派好一段、派错一段，马上告诉网站：线 号段 现在在谁名下，看不出是谁写 ? */
  const givenText = (batch, jobs, ver) => [`NB已派\t${batch}\t书签 ${ver}`, ...jobs.map(j => [j.no, `${j.from}-${j.to}`, j.got || '?'].join('\t'))].join('\n');
  /**
   * 网站送来新的派单表，和手里的并起来：同一段、同一个人的，做到哪了留着；派好的、派错的，新表里没有了也留着给人看。
   * gone：正勾着的那段，新表里换了人或者没有了；now 是换成的那一条。
   */
  const mergeJobs = (old, fresh) => {
    const key = j => [j.no, j.from, j.to, j.id, j.main].join(), had = new Map(old.map(j => [key(j), j])), next = fresh.map(j => had.get(key(j)) || j), over = (a, b) => a.no === b.no && a.from <= b.to && a.to >= b.from;
    const gone = old.find(j => j.state === 'picked' && !next.includes(j));
    return { jobs: [...next, ...old.filter(j => /ok|bad/.test(j.state) && !next.includes(j) && !next.some(q => over(q, j)))].sort((a, b) => a.no - b.no || a.from - b.from), gone, now: gone && next.find(q => over(q, gone)) };
  };
  return { lineNo, cutsFit, parseCuts, evenCuts, checkNumbers, withGone, dropStale, tallyDrivers, inRing, inferCuts, snapCuts, planCuts, rowsOf, withGaps, boardOf, cutsClash, plansOf, runs, parseWant, parseMove, spanOf, chooseMove, holders, under, totalsText, rangesText, boardText, parseJobs, givenText, mergeJobs, peopleOf, peopleText };
})();
