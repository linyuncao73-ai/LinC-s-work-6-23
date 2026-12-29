/* 分区、画框的计算部分：不碰页面，能单独测。圈区（zone.js）和自动排线（auto.js）用。做法照 /yow-nb-dispatch 技能里的脚本 */
const NBPlan = (() => {
  const km = (a, b) => Math.hypot((a.x - b.x) * 78.3, (a.y - b.y) * 111.2);
  const mean = a => ({ x: a.reduce((s, p) => s + p.x, 0) / a.length, y: a.reduce((s, p) => s + p.y, 0) / a.length });
  const tally = (lab, k) => Array.from({ length: k }, (_, z) => lab.filter(l => l === z + 1).length);
  const most = labs => { const f = {}; labs.forEach(l => { f[l] = (f[l] || 0) + 1; }); return +Object.entries(f).sort((a, b) => b[1] - a[1])[0][0]; };

  /** 点到线段几公里 */
  const off = (p, a, b) => { const k = [78.3, 111.2], [x, y, dx, dy] = [(p.x - a[0]) * k[0], (p.y - a[1]) * k[1], (b[0] - a[0]) * k[0], (b[1] - a[1]) * k[1]], t = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(x - t * dx, y - t * dy); };
  /**
   * 哪些单不对劲。test 测试单；none 没有坐标；away 离全线 150 公里以上，定位到外省、外国去了；far 坐标像是错的；'' 没事。
   * far：离同邮编的单 3 公里以上，又落在这条线外面 1 公里以上；或者离这条线 30 公里以上。
   * 只看 3 公里的话，加蒂诺、远郊每晚会多挑出好几单地址没错的。rings 是这条线的范围，没有就只看 3 公里。
   */
  const odd = (os, rings, inRing) => {
    const F = os.map(o => (o.postalCode || '').replace(/\s/g, '').slice(0, 3).toUpperCase());
    const out = p => (!rings ? 1.1 : rings.some(r => inRing(p.x, p.y, r)) ? 0 : Math.min(...rings.flatMap(r => r.map((a, i) => off(p, a, r[(i + 1) % r.length])))));
    const at = k => { const v = os.filter(o => o.coord).map(o => o.coord[k]).sort((a, b) => a - b); return v[v.length >> 1]; }, mid = os.length > 9 && { x: at('x'), y: at('y') };
    return os.map((o, i) => {
      if (/\btest\b/i.test(o.address || '')) return 'test'; if (!o.coord) return 'none'; if (mid && km(o.coord, mid) > 150) return 'away'; const d = out(o.coord); if (d > 30) return 'far'; if (d <= 1) return '';
      // 同一个错地方可能有两单，几乎叠在一起的不算数
      const same = os.filter((q, j) => q.coord && F[j] === F[i]).map(q => km(q.coord, o.coord)).filter(x => x > 0.05);
      return same.length >= 4 && Math.min(...same) > 3 ? 'far' : '';
    });
  };

  /** 每单归哪一区。先照分区图；图外的跟最近的单走；太不匀才调匀；离大片超过 1.5 公里的一小撮不拆开 */
  const split = (pts, k, template, inRing) => {
    const n = pts.length, avg = n / k, lab = pts.map(p => (template || []).findIndex(s => s.rings.some(r => inRing(p.x, p.y, r))) + 1), known = pts.map((p, i) => i).filter(i => lab[i]);
    if (k === 1) return { zone: pts.map(() => 1), mode: 'map', counts: [n] };
    if (known.length) pts.forEach((p, i) => { if (!lab[i]) { let b = [Infinity, 1]; for (const j of known) { const d = km(p, pts[j]); if (d < b[0]) b = [d, lab[j]]; } lab[i] = b[1]; } });
    const geo = tally(lab, k); let mode = 'map';
    if (geo.some(v => v < 0.6 * avg || v > 1.4 * avg || v > Math.max(160, 1.05 * avg))) {
      mode = 'even'; const byX = [...pts].sort((a, b) => a.x - b.x);
      let mid = geo.map((_, z) => (geo.every(Boolean) ? mean(pts.filter((p, i) => lab[i] === z + 1)) : byX[Math.floor(((z + 0.5) / k) * n)])); const w = Array(k).fill(0);
      for (let r = 0; r < 50; r++) {
        for (let q = 0; q < 300; q++) {
          pts.forEach((p, i) => { let b = [Infinity, 0]; mid.forEach((m, z) => { const d = km(p, m) ** 2 + w[z]; if (d < b[0]) b = [d, z]; }); lab[i] = b[1] + 1; });
          const c = tally(lab, k); if (c.every(v => Math.abs(v - avg) <= 0.12 * avg)) break;
          c.forEach((v, z) => { w[z] += (0.12 * (v - avg)) / avg; });
        }
        mid = mid.map((m, z) => { const a = pts.filter((p, i) => lab[i] === z + 1); return a.length ? mean(a) : m; });
      }
    }
    const left = new Set(pts.keys()), groups = [];
    while (left.size) { const g = [left.values().next().value]; left.delete(g[0]); for (let i = 0; i < g.length; i++) for (const j of [...left]) if (km(pts[g[i]], pts[j]) < 1.5) { left.delete(j); g.push(j); } groups.push(g); }
    groups.sort((a, b) => b.length - a.length);
    for (const g of groups.slice(1)) if (g.length < 0.6 * avg) { const z = most(g.map(i => lab[i])); g.forEach(i => { lab[i] = z; }); }
    return { zone: lab, mode, counts: tally(lab, k) };
  };

  /** 起点、终点：顺着单子铺开的方向取两头，近仓库的当起点。返回 [纬度, 经度] 两个 */
  const ends = pts => {
    const P = pts.map(p => [p.x * 78.3, p.y * 111.2]), n = P.length, mx = P.reduce((a, p) => a + p[0], 0) / n, my = P.reduce((a, p) => a + p[1], 0) / n; let a = 0, b = 0, c = 0;
    for (const [x, y] of P) { a += (x - mx) ** 2; b += (x - mx) * (y - my); c += (y - my) ** 2; }
    const th = 0.5 * Math.atan2(2 * b, a - c), s = P.map(p => [p[0] * Math.cos(th) + p[1] * Math.sin(th), p]).sort((p, q) => p[0] - q[0]).map(e => e[1]), w = Math.min(n, Math.max(2, Math.round(n * 0.03)));
    const at = g => [g.reduce((t, p) => t + p[1], 0) / g.length / 111.2, g.reduce((t, p) => t + p[0], 0) / g.length / 78.3], A = at(s.slice(0, w)), B = at(s.slice(-w)), far = p => Math.hypot((p[0] - 45.3845) * 111.2, (p[1] + 75.60588) * 78.3);
    return far(A) <= far(B) ? [A, B] : [B, A];
  };

  /** 经纬度 → 屏幕位置。view：{ zoom, lat, lng, left, top, width, height } */
  const pixel = (p, v) => {
    const s = 256 * 2 ** v.zoom, W = (lng, lat) => { const q = Math.sin((lat * Math.PI) / 180); return [((lng + 180) / 360) * s, (0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)) * s]; }, a = W(p.x, p.y), b = W(v.lng, v.lat);
    return [v.left + v.width / 2 + a[0] - b[0], v.top + v.height / 2 + a[1] - b[1]];
  };

  /** 用几个方框盖住 mine 的点，不碰 other 的点。盖不住的（和别区叠在一起的）算进 miss，交给 NB「自动分配未分组」 */
  const cover = (mine, other) => {
    const tryGap = gap => {
      const left = new Set(mine.keys()), boxes = [], hit = r => other.some(a => a[0] >= r[0] - gap && a[0] <= r[2] + gap && a[1] >= r[1] - gap && a[1] <= r[3] + gap), inn = (p, r) => p[0] >= r[0] && p[0] <= r[2] && p[1] >= r[1] && p[1] <= r[3];
      while (left.size) {
        let best = null; const all = [...left], step = Math.max(1, Math.floor(all.length / 40));
        for (let si = 0; si < all.length; si += step) for (let mode = 0; mode < 4; mode++) {
          const s = mine[all[si]]; let r = [s[0] - 2, s[1] - 2, s[0] + 2, s[1] + 2]; if (hit(r)) break;
          const key = p => { const x = Math.abs(p[0] - s[0]), y = Math.abs(p[1] - s[1]); return [Math.hypot(x, y), x + 0.2 * y, y + 0.2 * x, Math.max(x, y)][mode]; };
          for (const [i] of all.map(i => [i, key(mine[i])]).sort((a, b) => a[1] - b[1])) { const p = mine[i]; if (inn(p, r)) continue; const q = [Math.min(r[0], p[0] - 2), Math.min(r[1], p[1] - 2), Math.max(r[2], p[0] + 2), Math.max(r[3], p[1] + 2)]; if (!hit(q)) r = q; }
          const c = all.filter(i => inn(mine[i], r)).length; if (!best || c > best.c) best = { c, r };
        }
        // 抽样没抽到能盖的，剩下的逐个试
        if (!best) for (const i of all) { const s = mine[i], r = [s[0] - 2, s[1] - 2, s[0] + 2, s[1] + 2]; if (!hit(r)) { best = { r }; break; } }
        if (!best) break; boxes.push(best.r); for (const i of all) if (inn(mine[i], best.r)) left.delete(i);
      }
      return { boxes, miss: left.size };
    };
    let last; for (const gap of [3, 2, 1, 0]) { last = tryGap(gap); if (!last.miss) break; } return last;
  };
  /** 方框 → 鼠标走的点，约 15 像素一个，首尾相接 */
  const path = ([x0, y0, x1, y1]) => {
    const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]].map((p, i) => [i === 1 || i === 2 ? Math.ceil(p[0]) : Math.floor(p[0]), i === 2 || i === 3 ? Math.ceil(p[1]) : Math.floor(p[1])]), out = [C[0]];
    for (let i = 0; i < 4; i++) { const n = Math.max(2, Math.ceil(Math.hypot(C[i + 1][0] - C[i][0], C[i + 1][1] - C[i][1]) / 15)); for (let j = 1; j <= n; j++) out.push([C[i][0] + ((C[i + 1][0] - C[i][0]) * j) / n, C[i][1] + ((C[i + 1][1] - C[i][1]) * j) / n]); }
    return out;
  };
  return { odd, split, ends, pixel, cover, path };
})();
