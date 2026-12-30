  /* ---- 排单的次序：把 NB「深度优先」那张结果，换成书签按区排好的（tour.js）。拼进 page.js 的闭包 ----
   * NB 的五种算法都在它自己的计算线程里跑，算完把次序交回页面。这里只在交回来的时候换掉「深度优先」那一份的次序：单子一单不多一单不少，里程、时间用 NB 问来的路况重算。
   * 别的四张不动。应用、圈区、存，还是人在 NB 里点。对不上、没有路况、人关了开关，就一个字不改，用 NB 原来的。 ---- */
  /** 换过的那条线，k 当时分几段。less 每个司机送自己那段加起来，比 NB 原来的少开百分之几 */
  let swapped = null; const ORDER_ALG = 'dfs';
  /** 没圈区、直接点了「应用路径」：NB 现在的号正好是书签排的那个次序，每段从哪到哪就是知道的。用了别的卡片、又重排过，次序对不上，就不说 */
  const ownCuts = no => {
    const s = swapped; if (s?.no !== no || s.k !== kOf(no) || !s.cuts) return null; const m = props().sortedCoordsMap;
    return s.ids.every((id, i) => has(m, id) && (!i || get(m, id) > get(m, s.ids[i - 1]))) ? s.cuts : null;
  };
  /** 这批单是哪条线的。混着几条线的不管 */
  const lineOfIds = ids => [...new Set([here.no, ...st.totals.map(l => l.no)])].find(no => { if (!no) return false; const has1 = new Set((route(no)?.orders || []).map(o => o.id)); return ids.every(i => has1.has(i)); });
  /** 换不了就返回 null */
  const better = (job, theirs) => {
    const { ids, pts, start, end, dis, dur } = job, n = ids.length, N = n + 2, no = lineOfIds(ids); if (!no) return null;
    const k = kOf(no), map = zoneMap?.[`${no}-${k}`], os = route(no).orders, seat = new Map(os.map((o, i) => [o.id, i])), on = new Set(unsaved()); if (n < 3 || (k > 1 && !map)) return null;
    if (n < os.filter(o => on.has(o.id)).length * 0.9) return null; // 只是这条线的一小块（NB 照虚拟路线拆开算），不管
    const odd = oddOf(no, ids.map(i => os[seat.get(i)])), sure = pts.map((_, i) => i).filter(i => !odd[i]).sort((a, b) => seat.get(ids[a]) - seat.get(ids[b])); if (sure.length < k) return null;
    // 分区只照位置靠得住的单分，和「圈好 n 个区」一样；剩下的跟着最近的单走
    const lab = NBPlan.split(sure.map(i => pts[i]), k, map, C.inRing), zone = Array(n).fill(0); sure.forEach((i, j) => { zone[i] = lab.zone[j]; }); if (lab.counts.some(v => !v)) return null;
    const sec = (i, j) => (dur[i * N + j] > 0 ? dur[i * N + j] : dis[i * N + j] / 9); pts.forEach((p, i) => { if (!zone[i]) zone[i] = zone[sure.reduce((a, b) => (sec(i, b) < sec(i, a) ? b : a))]; });
    const order = NBTour.lineUp(pts, sec, zone, k, i => !odd[i]); if (order.length !== n || new Set(order).size !== n) return null;
    const cuts = []; order.forEach((i, j) => { if (!j || zone[i] !== zone[order[j - 1]]) cuts.push([j + 1, j + 1]); else cuts[cuts.length - 1][1] = j + 1; });
    const at = new Map(ids.map((id, i) => [id, i])), was = theirs.map(id => at.get(id)), a = NBTour.spent(order, zone, sec), b = NBTour.spent(was, zone, sec); if (was.length !== n || was.includes(undefined) || !(a > 0) || a > b * 1.1) return null;
    return { no, k, cuts: cuts.length === k ? cuts : null, less: Math.round((1 - a / b) * 100), ids: order.map(i => ids[i]), xy: new Float64Array(order.flatMap(i => [pts[i].x, pts[i].y])).buffer, m: NBTour.measure(order, pts, start, end, dis, dur) };
  };
  /** 要交给计算线程的数一交出去这边就没了，先抄一份 */
  const jobOf = m => {
    const p = m?.payload, one = m?.type === 'CALCULATE_PATH' && p?.algorithm === ORDER_ALG && !p.regionPlan; if (!host.isConnected || here.plain || !(m?.type === 'CALCULATE_ALL' || one) || !m.requestId) return null;
    const n = p.coordsCount; if (!p.distancesBuffer || !p.durationsBuffer || p.matN !== n + 2 || p.orderIds?.length !== n) return null;
    const xy = new Float64Array(p.coordsBuffer.slice(0)), dis = new Float32Array(p.distancesBuffer.slice(0)), dur = new Float32Array(p.durationsBuffer.slice(0)); if (dur.length !== (n + 2) ** 2 || dis.length !== dur.length) return null;
    const pts = Array.from({ length: n }, (_, i) => ({ x: xy[2 * i], y: xy[2 * i + 1] })), P = [...pts, p.start, p.end], cos = Math.cos((P[0].y * Math.PI) / 180) * 111195; let holes = 0;
    // 问不到路的那几格，NB 自己也是用直线补。缺得多就是路网没问到，不管
    for (let i = 0; i < P.length; i++) for (let j = 0; j < P.length; j++) if (i !== j && !(dis[i * P.length + j] > 0)) { const d = Math.hypot((P[i].x - P[j].x) * cos, (P[i].y - P[j].y) * 111195); dis[i * P.length + j] = d; if (d > 50) holes++; }
    return holes > dis.length * 0.05 ? null : { id: m.requestId, ids: [...p.orderIds], pts, start: p.start, end: p.end, dis, dur };
  };
  const watchOrder = () => {
    const P = window.Worker?.prototype; if (!P) return; const raw = P.postMessage.raw || P.postMessage;
    P.postMessage = Object.assign(function (m) {
      try {
        if (/^CALCULATE_/.test(m?.type) && !m.payload?.regionPlan) swapped = null; const job = jobOf(m), own = this.onmessage?.own || this.onmessage; if (job && typeof own === 'function') {
          const back = e => {
            let d = e.data; const p = d?.payload;
            if (d?.requestId === job.id && (d.type === 'PATH_RESULT' || (d.type === 'ALGORITHM_RESULT' && p?.algorithm === ORDER_ALG))) try {
              swapped = null; const r = better(job, p.sortedOrderIds || []);
              if (r) { swapped = { no: r.no, k: r.k, less: r.less, cuts: r.cuts, ids: r.ids }; d = { ...d, payload: { ...p, coordsBuffer: r.xy, sortedOrderIds: r.ids, ...(d.type === 'PATH_RESULT' ? { totalDistance: r.m.totalDistance, totalDurationSeconds: r.m.totalDurationSeconds } : { metrics: r.m }) } }; }
            } catch { swapped = null; }
            if (d?.requestId === job.id && /^(ALL_RESULTS_DONE|PATH_RESULT|ERROR)$/.test(d.type) && this.onmessage === back) this.onmessage = own;
            return own.call(this, d === e.data ? e : { data: d });
          };
          this.onmessage = Object.assign(back, { own });
        }
      } catch { /* 看不懂就让 NB 照原来的算 */ }
      return raw.apply(this, arguments);
    }, { raw });
  };
  /** 面板第 2 步下面那一句 */
  const orderNote = (no, now) => el('div', { className: 'dim' },
    swapped?.no === no && swapped.k !== kOf(no) && now === 3 ? el('p', { className: 'warn' }, T(`次序是照分 ${swapped.k} 段排的，段数改过了，再点一次 NB 的「排单」`, `The order was made for ${swapped.k} zone${swapped.k === 1 ? '' : 's'}. You changed the number, so press 「排单」 in NB again`)) :
    swapped?.no === no && !here.plain && now > 1 ? T(`次序是书签排的：每个区从离仓库近的一头开始，到对角结束${swapped.less > 0 ? `，路上比 NB 原来的少开 ${swapped.less}%` : ''}。`, `The bookmark set the order: each zone starts at the end near the warehouse and finishes at the far corner${swapped.less > 0 ? `, ${swapped.less}% less driving than NB's own` : ''}.`) : null,
    now < 3 && el('label', {}, el('input', { type: 'checkbox', checked: !here.plain, onchange: e => { here.plain = !e.target.checked; draw(); } }), T(' 用书签排的次序（换到「深度优先」那张上）', ' Use the bookmark\'s order (put on the 「深度优先」 card)')));
