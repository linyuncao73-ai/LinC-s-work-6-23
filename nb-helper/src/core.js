/* 纯计算：切号段、写消息、核对回复。不碰页面，node 里能直接测 */
const NBCore = (() => {
  const evenCuts = (n, k) => {
    const out = []; let at = 1;
    for (let i = 0; i < k; i++) { const c = Math.floor(n / k) + (i < n % k ? 1 : 0); if (c) out.push([at, at + c - 1]); at += c; }
    return out;
  };
  /** "1-116, 117-233" → [[1,116],[117,233]]；必须从 1 接到 n，不接就返回 null */
  const parseCuts = (text, n) => {
    const c = [...String(text).matchAll(/(\d+)\s*[-–—~]\s*(\d+)/g)].map(m => [+m[1], +m[2]]);
    return cutsFit(c, n) ? c : null;
  };
  const cutsFit = (c, n) => !!c && c.length > 0 && c[0][0] === 1 && c[c.length - 1][1] === n
    && c.every((r, i) => r[1] >= r[0] && (!i || r[0] === c[i - 1][1] + 1));

  /** 排单号必须是 1..n，断号、重号都列出来，不猜 */
  const checkNumbers = nums => {
    const v = [...nums].sort((a, b) => a - b), dup = [], miss = [], have = new Set(v);
    v.forEach((x, i) => { if (i && x === v[i - 1]) dup.push(x); });
    for (let i = 1; i <= (v[v.length - 1] || 0); i++) if (!have.has(i)) miss.push(i);
    return { ok: !dup.length && !miss.length && v.length > 0, dup, miss };
  };

  /**
   * items: [{n, driver, fsa}]，号码已确认连续。
   * cuts 已知：按 cuts 切，司机中途换人再补一刀。cuts 不知道：按司机切，没派的部分按 k 均分并标 guess。
   */
  const segmentsOf = (line, items, cuts, k) => {
    const it = [...items].sort((a, b) => a.n - b.n), n = it.length, known = cutsFit(cuts, n);
    const starts = new Set([1]);
    for (let i = 1; i < n; i++) if ((it[i].driver || '') !== (it[i - 1].driver || '')) starts.add(i + 1);
    let guess = false;
    if (known) cuts.forEach(c => starts.add(c[0]));
    else if (!it.some(o => o.driver)) { evenCuts(n, k || 1).forEach(c => starts.add(c[0])); guess = (k || 1) > 1; }
    const s = [...starts].sort((a, b) => a - b);
    return s.map((from, i) => {
      const to = (s[i + 1] || n + 1) - 1, part = it.slice(from - 1, to), f = {};
      part.forEach(o => { if (o.fsa) f[o.fsa] = (f[o.fsa] || 0) + 1; });
      const zone = known ? cuts.findIndex(c => from >= c[0] && from <= c[1]) + 1 : i + 1;
      return { key: `${line}-${from}-${to}`, line, zone, name: `${line}-${zone}NB`, from, to, n: to - from + 1, driver: part[0].driver || '', guess,
        fsa: Object.entries(f).sort((a, b) => b[1] - a[1]).slice(0, 3).map(e => e[0]) };
    });
  };

  const teamOf = (id, cfg) => (cfg.teams[String(id).slice(0, 5)] ? String(id).slice(0, 5) : '');
  const defaultTo = (seg, count, cfg) => {
    const l = cfg.lines[seg.line];
    return l && count === l.k ? l.to[seg.zone - 1] || '' : '';
  };
  const placeOf = (s, cfg) => [cfg.lines[s.line]?.place || s.line, s.fsa.slice(0, 2).join('/')].filter(Boolean).join(' ');

  /** 每家中介一条；个人司机合成一条 DISPATCH。没分的不写进任何消息 */
  const messages = (segs, to, cfg, roster, { date, batch }) => {
    const by = {}, who = id => roster.find(r => r.id === id);
    for (const s of [...segs].sort((a, b) => a.line - b.line || a.from - b.from)) {
      const id = to[s.key]; if (!id) continue;
      (by[teamOf(id, cfg) || 'DISPATCH'] ??= []).push({ ...s, who: id });
    }
    return Object.entries(by).map(([k, list]) => {
      const own = k === 'DISPATCH', title = own ? 'DISPATCH' : cfg.teams[k], n = list.reduce((a, s) => a + s.n, 0);
      const out = [own ? `*DISPATCH* | ${date}` : `*${title}* | ${date}${batch ? ` | ${batch}` : ''}`];
      const scans = {};
      list.forEach(s => (scans[cfg.lines[s.line]?.scan || s.line] ??= []).push(s));
      for (const g of [...new Set(list.map(s => cfg.lines[s.line]?.scan || s.line))]) {
        out.push('', `📍 *${g}*`);
        for (const s of scans[g]) {
          const time = cfg.lines[s.line]?.time || '08:00 AM', d = who(s.who);
          const name = own ? `${s.who} - ${d?.short || d?.name || '?'}` : s.who.length > 5 ? `${s.who}${d ? ' - ' + d.name : ''}` : 'TBD';
          out.push(`• ${name} @ ${time} (#${s.name}) [${placeOf(s, cfg)}] [${s.from}-${s.to}]${own ? '' : ` [${s.n}]`}`);
        }
      }
      if (!own) out.push('', `*Sum:* ${list.length} ${list.length === 1 ? 'Route' : 'Routes'} / ${n} items`, '', "Tomorrow's NB routes. Please send me the driver name and NB driver ID for each route, thanks");
      return { key: k, title, n, count: list.length, lines: [...new Set(list.map(s => s.line))], text: out.join('\n') };
    });
  };

  const NOISE = new Set('nb id am pm tbd route routes driver drivers items sum the for and is on to please thanks thank ok yes new name number edited you this message was orleans barrhaven hull plateau aylmer gatineau gloucester vanier rockcliffe nepean kanata'.split(' '));
  const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z]{3,}/g) || [];

  /** 中介回复 → 逐条核对。有一点对不上就标出来，不自动猜 */
  const checkReplies = (text, segs, to, cfg, roster) => {
    const rows = []; let pend = [], pendAt = -9;
    const byTag = {};
    segs.forEach(s => (byTag[s.name] ??= []).push(s));
    String(text).split(/\r?\n/).forEach((raw, i) => {
      const l = raw.replace(/^\s*\[[^\]]*\d:\d\d[^\]]*\]\s*[^:]{1,40}:\s*/, '').trim();
      if (!l) return;
      const body = l.replace(/\[[^\]]*\]/g, ' ');
      const tags = [...new Set([...body.matchAll(/(?<![\d-])(?:330)?(\d{2})\s?-\s?(\d)(?![\d-])/g)].map(m => `330${m[1]}-${m[2]}NB`))];
      const ids = [...new Set([...body.matchAll(/(?<!\d)(9\d{7}|9\d{4}|30880)(?!\d)/g)].map(m => m[1]))];
      if (!tags.length && !ids.length) return;
      if (tags.length && !ids.length) { if (/tbd/i.test(body)) return; pend.forEach(t => rows.push({ tag: t, id: '', problems: ['没报司机号'], raw: '' })); pend = tags; pendAt = i; return; }
      let use = tags;
      if (!tags.length && pend.length && i - pendAt <= 2) use = pend;
      if (use === pend || tags.length) { if (tags.length && pend.length) pend.forEach(t => rows.push({ tag: t, id: '', problems: ['没报司机号'], raw: '' })); pend = []; }
      if (!use.length) { ids.forEach(id => rows.push({ tag: '', id, problems: ['没写是哪条线'], raw: l })); return; }
      if (ids.length > 1) { use.forEach(t => rows.push({ tag: t, id: ids.join(' / '), problems: ['一行里有两个司机号，要问清楚'], raw: l })); return; }
      use.forEach(t => rows.push({ tag: t, id: ids[0], problems: [], raw: l, said: words(body).filter(w => !NOISE.has(w)) }));
    });
    pend.forEach(t => rows.push({ tag: t, id: '', problems: ['没报司机号'], raw: '' }));
    const seen = {};
    rows.forEach(r => { if (r.tag && r.id) (seen[r.tag] ??= new Set()).add(r.id); });
    const done = new Set();
    return rows.filter(r => { const k = r.tag + '|' + r.id; if (done.has(k)) return false; done.add(k); return true; }).map(r => {
      const p = r.problems, hit = byTag[r.tag] || [], s = hit[0], d = roster.find(x => x.id === r.id);
      if (r.tag && !hit.length) p.push('没有这一段');
      if (hit.length > 1) p.push('这一段被切成几块，手动核对');
      if (seen[r.tag]?.size > 1) p.push('同一段报了不同的人，问清楚以哪个为准');
      if (s && !p.length) {
        const mine = to[s.key] || '';
        if (s.driver) p.push('这段在 NB 里已经有司机');
        if (!mine) p.push('这段还没分给谁');
        else if (teamOf(mine, cfg) !== teamOf(r.id, cfg) || (!teamOf(mine, cfg) && mine !== r.id)) p.push(`这段是分给 ${cfg.teams[teamOf(mine, cfg)] || mine} 的，号对不上`);
        if (cfg.teams[r.id]) p.push('这是中介主号，不是具体司机');
        else if (!d) p.push('名册里没有这个号，去 NB 查名字');
        else if (r.said.length && !r.said.some(w => words(d.name + ' ' + (d.short || '')).some(x => x.startsWith(w.slice(0, 4)) || w.startsWith(x.slice(0, 4))))) p.push(`名字对不上，名册里是 ${d.name}`);
      }
      return { tag: r.tag, id: r.id, seg: s, name: d?.name || '', problems: p, ok: !p.length, raw: r.raw };
    });
  };

  const shares = (segs, to, cfg) => {
    const all = segs.reduce((a, s) => a + s.n, 0), t = {};
    segs.forEach(s => { const k = teamOf(to[s.key] || '', cfg); if (k) t[k] = (t[k] || 0) + s.n; });
    return Object.entries(t).map(([k, n]) => ({ team: cfg.teams[k], n, pct: +(n / all * 100).toFixed(1) })).sort((a, b) => b.n - a.n);
  };
  const dateFrom = batch => {
    const m = String(batch).match(/(20\d\d)(\d\d)(\d\d)/), d = m ? new Date(+m[1], +m[2] - 1, +m[3] + 1) : new Date(Date.now() + 864e5);
    return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${d.getFullYear()}`;
  };
  return { evenCuts, parseCuts, cutsFit, checkNumbers, segmentsOf, teamOf, defaultTo, messages, checkReplies, shares, dateFrom };
})();
if (typeof module !== 'undefined') module.exports = NBCore;
