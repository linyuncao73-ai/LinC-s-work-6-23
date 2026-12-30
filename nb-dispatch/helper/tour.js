/* 一条线里先送哪单、后送哪单。只有计算，不碰页面，能单独测；order.js 把它接到 NB 的排单结果上。
 * 2026-12-30 Lin：司机都说号乱，1 号旁边是 400 多。NB 的「深度优先」每次只挑最近的下一单，不看终点，走到死角再回头捡漏，圈区以后每个司机手上还是这个次序。
 * 这里按区排：每个区从离仓库最近的一单开始，到对角最远的一单结束，中间尽量少开车、不往回走。时间用 NB 自己问来的路况。 */
const NBTour = (() => {
  const HUB = { x: -75.60588, y: 45.3845 }, XY = p => [p.x * 78.3, p.y * 111.2], km = (a, b) => { const p = XY(a), q = XY(b); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  /** 顺着起点到终点的方向，每走 1 公里当成多开 2 分钟。往前走反正要走这么多，往回走就多算两遍：开车只多 3% 左右，离得近却差很多号的单少三成（2026-12-30 用 12 条线、真实道路比过） */
  const BACK = 120;
  /** 一个区的头一单、最后一单：离仓库最近的，和离它最远的。ok(i) 位置靠得住。返回下标 */
  const heads = (pts, ok = () => true) => {
    const all = pts.map((_, i) => i), good = all.filter(ok), use = good.length > 1 ? good : all, s = use.reduce((a, b) => (km(pts[b], HUB) < km(pts[a], HUB) ? b : a));
    return [s, use.filter(i => i !== s).reduce((a, b) => (km(pts[b], pts[s]) > km(pts[a], pts[s]) ? b : a), use.find(i => i !== s) ?? s)];
  };
  /** 整条线的起点、终点：1 区的头一单，和最后一区的最后一单。[[纬, 经], [纬, 经]] */
  const ends = (pts, zone, k) => [1, k].map((z, i) => { const v = pts.filter((_, j) => zone[j] === z), p = v[heads(v)[i]]; return [p.y, p.x]; });
  /**
   * 一个区的次序。pts 坐标；sec(i, j) 从 i 开到 j 几秒；ok(i) 位置靠得住，才拿来当头尾。返回下标。
   * 最近邻起步，再反转一段、挪一小段，直到理不短；打乱一点再理几遍，留最好的。没有随机数，同样的单排出来一样。
   */
  const tour = (pts, sec, ok = () => true) => {
    const n = pts.length, all = pts.map((_, i) => i); if (n < 3) return all.sort((a, b) => km(pts[a], HUB) - km(pts[b], HUB));
    const [s, e] = heads(pts, ok);
    const a = XY(pts[s]), b = XY(pts[e]), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, along = pts.map(p => { const q = XY(p); return ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / d; });
    const D = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) D[i * n + j] = i === j ? 0 : (sec(i, j) + sec(j, i)) / 2 + BACK * Math.abs(along[i] - along[j]);
    const c = (i, j) => D[i * n + j], cost = q => { let t = 0; for (let i = 1; i < n; i++) t += c(q[i - 1], q[i]); return t; };
    const seed = pull => { const left = new Set(all); left.delete(s); left.delete(e); const q = [s]; while (left.size) { let m = -1, low = Infinity; const u = q[q.length - 1]; for (const j of left) { const v = c(u, j) - pull * c(j, e); if (v < low) { low = v; m = j; } } q.push(m); left.delete(m); } q.push(e); return q; };
    /** 头尾不动 */
    const tidy = q => {
      for (let go = true, r = 0; go && r < 60; r++) {
        go = false;
        for (let i = 1; i < n - 1; i++) for (let j = i + 1; j < n - 1; j++) if (c(q[i - 1], q[j]) + c(q[i], q[j + 1]) + 1e-6 < c(q[i - 1], q[i]) + c(q[j], q[j + 1])) { for (let x = i, y = j; x < y; x++, y--) [q[x], q[y]] = [q[y], q[x]]; go = true; }
        for (let l = 1; l <= 8; l++) for (let i = 1; i + l < n; i++) {
          const A = q[i - 1], B = q[i], Y = q[i + l - 1], Z = q[i + l], save = c(A, B) + c(Y, Z) - c(A, Z); if (save < 1e-6) continue; let top = 1e-6, at = -1, flip = false;
          for (let j = 0; j < n - 1; j++) { if (j >= i - 1 && j < i + l) continue; const P = q[j], N = q[j + 1], v = save + c(P, N), v1 = v - c(P, B) - c(Y, N), v2 = v - c(P, Y) - c(B, N); if (v1 > top) { top = v1; at = j; flip = false; } if (v2 > top) { top = v2; at = j; flip = true; } }
          if (at >= 0) { const part = q.splice(i, l); if (flip) part.reverse(); q.splice(at < i ? at + 1 : at - l + 1, 0, ...part); go = true; }
        }
      }
      return q;
    };
    let best = null, low = Infinity; const take = q => { const v = cost(tidy(q)); if (v < low - 1e-6) { low = v; best = q; } }; for (const pull of [0, 0.2, -0.2]) take(seed(pull));
    if (n > 12) { let r = 7; const cut = () => { r = (r * 16807) % 2147483647; return 1 + (r % (n - 2)); }; for (let t = n > 250 ? 6 : 24; t; t--) { const [x, y, z] = [cut(), cut(), cut()].sort((u, v) => u - v); take([...best.slice(0, x), ...best.slice(y, z), ...best.slice(x, y), ...best.slice(z)]); } }
    return best;
  };
  /** 整条线：1 区排完接 2 区，圈区以后每个区的号还是这个次序。zone 每单在第几区 */
  const lineUp = (pts, sec, zone, k, ok = () => true) => Array.from({ length: k }, (_, z) => z + 1).flatMap(z => { const ids = pts.map((_, i) => i).filter(i => zone[i] === z); return tour(ids.map(i => pts[i]), (i, j) => sec(ids[i], ids[j]), i => ok(ids[i])).map(i => ids[i]); });
  /** 每个司机送自己那段一共开几秒，不算从仓库过来 */
  const spent = (order, zone, sec) => { const last = {}; let t = 0; for (const i of order) { const z = zone[i]; if (z in last) t += sec(last[z], i); last[z] = i; } return t; };
  /** 结果卡片上的数，算法和 NB 的一样。order 下标；起点是 n，终点是 n+1；dis、dur 是 NB 问来的距离、时间表，时间缺的算 0，也和 NB 一样 */
  const measure = (order, pts, start, end, dis, dur) => {
    const n = pts.length, N = n + 2, seq = [n, ...order, n + 1], hop = []; let m = 0, t = 0; for (let i = 1; i < seq.length; i++) { const k = seq[i - 1] * N + seq[i]; m += dis[k]; t += dur[k] > 0 ? dur[k] : 0; if (i > 1 && i < seq.length - 1) hop.push(dis[k]); }
    const avg = hop.reduce((a, b) => a + b, 0) / (hop.length || 1), sd = Math.sqrt(hop.reduce((a, b) => a + (b - avg) ** 2, 0) / (hop.length || 1)), cos = Math.cos((((start.y + end.y) / 2) * Math.PI) / 180), dx = (end.x - start.x) * cos, dy = end.y - start.y;
    let gap = 0; order.map((i, at) => [(pts[i].x - start.x) * cos * dx + (pts[i].y - start.y) * dy, at]).sort((a, b) => a[0] - b[0]).forEach(([, at], r) => { gap += (at - r) ** 2; });
    return { totalDistance: Math.round(m), totalDurationSeconds: Math.round(t), avgJumpDist: Math.round(avg), maxJumpDist: Math.round(Math.max(0, ...hop)), longReturns: hop.filter(d => d > Math.max(avg * 3, 500)).length, spatialContinuity: +(avg > 0 ? Math.max(0, 1 - sd / avg) : 1).toFixed(3), directionMonotonicity: +(n > 1 ? 1 - (6 * gap) / (n * (n * n - 1)) : 1).toFixed(3) };
  };
  return { tour, ends, lineUp, spent, measure };
})();
