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
  /** 排单号必须正好是 1..n。断号、重号都列出来 */
  const checkNumbers = nums => {
    const v = [...nums].sort((a, b) => a - b), have = new Set(v), miss = [];
    for (let i = 1; i <= (v[v.length - 1] || 0); i++) if (!have.has(i)) miss.push(i);
    const dup = v.filter((x, i) => i && x === v[i - 1]);
    return { ok: v.length > 0 && !dup.length && !miss.length, dup, miss };
  };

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

  /** items: [{n, driver, fsa}]，号码已确认连续。区里中途换过司机就再分一行，区号不变 */
  const rowsOf = (line, items, cuts) => {
    const it = [...items].sort((a, b) => a.n - b.n), n = it.length, starts = new Set(cuts.map(c => c[0]));
    for (let i = 1; i < n; i++) if ((it[i].driver || '') !== (it[i - 1].driver || '')) starts.add(i + 1);
    const s = [...starts].sort((a, b) => a - b);
    return s.map((from, i) => {
      const to = (s[i + 1] || n + 1) - 1, part = it.slice(from - 1, to), f = {};
      part.forEach(o => { if (o.fsa) f[o.fsa] = (f[o.fsa] || 0) + 1; });
      return { zone: `${line}-${cuts.findIndex(c => from >= c[0] && from <= c[1]) + 1}NB`, from, to, n: to - from + 1, driver: part[0].driver || '', fsa: Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]) };
    });
  };
  /** 粘到网站的两种表 */
  const totalsText = (batch, lines) => [`NB单量\t${batch}`, ...lines.map(l => `${l.no}\t${l.total}`)].join('\n');
  const rangesText = (batch, lines) => [`NB号段\t${batch}`, '线\t区\t号段\t单量\t已派司机\t邮编',
    ...lines.flatMap(l => (l.rows.length ? l.rows.map(r => [l.no, r.zone, `${r.from}-${r.to}`, r.n, r.driver, r.fsa.join(' ')].join('\t')) : []).concat(l.note ? [`${l.no}\t!\t${l.note}`] : []))].join('\n');
  /** 网站复制来的派单表：线 号段 司机号 名字 */
  const parseJobs = text => {
    const ls = String(text).replace(/\r/g, '').split('\n').map(l => l.split('\t')), head = ls.find(l => l[0].trim() === 'NB派单'); if (!head) return null;
    return { batch: (head[1] || '').trim(), jobs: ls.flatMap(l => { const r = (l[1] || '').match(/^(\d+)-(\d+)$/); return /^33\d{3}$/.test(l[0].trim()) && r && /^\d{5}(\d{3})?$/.test((l[2] || '').trim()) ? [{ no: l[0].trim(), from: +r[1], to: +r[2], id: l[2].trim(), name: (l[3] || '').trim(), state: '' }] : []; }) };
  };
  return { cutsFit, parseCuts, evenCuts, checkNumbers, inRing, inferCuts, rowsOf, totalsText, rangesText, parseJobs };
})();
