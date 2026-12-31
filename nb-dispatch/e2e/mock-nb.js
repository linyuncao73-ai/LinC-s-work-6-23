/*
 * 仿造的 NB「路径规划」页。真 NB 要登录，测不到；结构、按钮和派单前后的变化照 /yow-nb-dispatch 里的脚本写，2026-12-29 又照真 NB 当天的程序对过一遍：
 * Vue 3、OrderPanel 的几个 props、.el-collapse-item 列表。单子跟着批次一起来，不用展开；刚打开时每条线存过的号都在 sortedCoordsMap 里，
 * 「刷新」以后只有排单变过才再放一遍，没变就是空的；点「查看路线」要先去问，过一会儿号和勾一起换成那一条的，不会停在排单状态。
 * 「应用此结果」只是预览（s.route）：有「应用路径」「区域框选」，没存。存了才锁定（s.session，scheduleLocked），才有「结束排单并清空」，「排单」变灰。「清空」只去掉勾，预览还在。
 * 「刷新」时 batchLoading 是 true，单子、司机都好了才变回 false。「区域」「司机」两边一直都在页面里，没显示的只是藏着；去「司机」时「区域」勾的先收起来，回来再放上。
 * 「已选」「清空」「刷新」都在「区域」那边，停在「司机」就看不到；最下面的「分配司机」是个 div，要有勾着的、排过的才出来。一单没勾就点，存过没派的全算上。
 * 「清除排单」后面带着单数，有勾着的只清勾着的；窗口是「确认清除排单」。
 * 派完以后自己解锁，勾和圈的区都留着，每条线的号又都放回 sortedCoordsMap。orderDriverMap 里记的是内部编号，不是司机号；「司机」名单里两个都有，派完晚一下才换成新的。
 * 线头写「总 / 没派 / 已派」，点过「查看路线」的那条换成「没排 / 排好 / 已派」（s.view）；整条派完多一个「已全部规划」，也没有「查看路线」了。派掉的单刷新后不在「区域」里，
 * 只在「司机」面板看得到，那边也要刷新才是新的。dropNow：不等刷新，一派出去就从列表里消失。s.hide 这几条线没有线头（NB 上面的「隐藏已全部规划」「过滤路线号」）。
 * s.sync：页面最上面那一条（syncing 先给看旧的、正在同步；conflict 有更新，因为勾着单没换；error 没同步上），点「刷新」就没了。s.cover：整页盖着「正在加载路线…」。s.sub 空着：批次正在换，渥太华那份还没来。
 * back：12/31 的 NB。派掉的单刷新后又回到线里（只有单号和位置，没有地址、邮编），带着号和司机；勾整条线、点「查看路线」会把它们一起勾上。传 false 是 12/30 的样子，刷新后就没有了。
 * older：12/29 以前的 NB。单子展开才加载，两边切到哪边才有哪边，司机分批出来，刷新没有结束的信号，用上结果就算排单状态。
 * 选批次的窗口关掉后还留在页面里，列着别的批次。s.dup：下一次「确认派单」报 Duplicate entry，一单没派，窗口还开着。s.wrong：派成了别人。
 * 派司机：先记上派给了谁，等单子和司机重新读完才弹「已分配给」、关窗口。这个人已经有规划号，就再弹一个「确认派单」问一遍（s.twin）。
 * auto：另外仿造排单、地图选点、区域框选、清除排单、虚拟路线，给试用书签用。地图是假的，只有位置换算是真的（和真 Google 地图对过，差不到 1 像素）。
 * 页面上另有两张小地图，认错了就圈歪。 还有单没分进区时「确认并入库」是灰的。
 * 12/29 起「排单」前面可能多一个「检测到疑似飞单」：s.fly 写要报几单。它不是 .el-dialog，不挡后面的页面，两个「继续排单」都接着弹「选择排单模式」。
 * 12/25 起的新界面：「排单」先弹「选择排单模式」（s.multi 停在「多区域独立排单」上，s.from1 编号停在「每区从 1 起」）；结果卡片写着算法名；存区要在弹窗里再确认一次，存完面板留着、写「已锁定」；「司机」面板能展开到规划号，「全选」「转单」。
 * 规划号展开后一单一张卡片，能单独勾。真 NB 上单独勾一单的样子只看过截图，没点过，所以几种可能都仿：s.tap 是点哪里才算数
 * （box 勾选框，input 里面的小方块，card 整张卡片，none 都没反应，pair 会多带上前一单），s.long 单子多时只画看得见的。
 * 转单：点「确定」以后再弹一个「确认转单」，写着几单、从谁转给谁，再点一次才转。s.odd 让它写错单数；s.lazy 转完「司机」面板不变，要刷新才看得到；s.refuse 点了「确定」没转成；s.all 没勾的也一起转走；s.stay 转完勾还留着。s.names 给司机起名字。
 * 「司机」面板一次只列 20 个人，最下面有「加载更多」；上面的「过滤司机号/姓名」（s.sift）里有字，就只列对得上的。
 * 「应用此结果」以后先有一套临时的号，「确认并入库」过 1 秒才换成照区编的，storedOrders 也晚这一下；不圈区就点「应用路径」存。s.late 存好以后号一直没换，要「查看路线」才有。
 * s.slow 路网降级几次；s.geo 页面上另外有一个也叫「关闭」的按钮；s.skew 圈歪多少像素；s.flaky 前几次圈歪；s.deaf 改名按回车没反应；s.mute：lost 点了确认没存上，quiet 存上了，页面却没反应，刷新才看得到。
 * nb.deliver 送掉几单：从「司机」面板消失，线头不变（2026-12-27 真 NB 就是这样）。nb.swap 换批次：批次号先变，单子 3 秒后才换；second 传 false，新批次没有 YOW。
 * window.nb 给测试用：圈区、派司机、改号。
 */
/** 计算线程里跑的。和真 NB 用一样的消息：收 CALCULATE_ALL，一种算法回一份 ALGORITHM_RESULT，最后 ALL_RESULTS_DONE。算法是随手写的，只有「深度优先」像真的：每次挑最近的下一单 */
const mockThread = self => {
  self.onmessage = ({ data: { type, payload: p, requestId } }) => {
    const n = p.coordsCount, N = n + 2, xy = new Float64Array(p.coordsBuffer), pts = p.orderIds.map((id, i) => ({ id, i, x: xy[2 * i], y: xy[2 * i + 1] })), road = !!p.distancesBuffer, dis = road && new Float32Array(p.distancesBuffer), dur = road && new Float32Array(p.durationsBuffer), P = [...pts, p.start, p.end];
    const far = (a, b) => (road ? dis[a * N + b] : Math.hypot((P[a].x - P[b].x) * 78300, (P[a].y - P[b].y) * 111200)), greedy = () => { const left = new Set(pts), out = []; let u = n; while (left.size) { let m = null; for (const q of left) if (!m || far(u, q.i) < far(u, m.i)) m = q; left.delete(m); out.push(m); u = m.i; } return out; };
    const by = f => () => [...pts].sort((a, b) => f(a) - f(b)), all = { corridorScan: by(q => q.x), bfs: by(q => far(n, q.i)), sectorScan: by(q => q.y), dfs: greedy, nearestTwoOpt: by(q => q.x + q.y) };
    const pack = name => { const o = all[name](), seq = [n, ...o.map(q => q.i), n + 1], sum = m => Math.round(seq.slice(1).reduce((t, v, i) => t + m(seq[i], v), 0)), buf = new Float64Array(o.flatMap(q => [q.x, q.y])).buffer; return { algorithm: name, coordsBuffer: buf, coordsCount: n, sortedOrderIds: o.map(q => q.id), totalDistance: sum(far), totalDurationSeconds: road ? sum((a, b) => dur[a * N + b]) : 0 }; };
    if (type === 'CALCULATE_PATH') { const r = pack(p.algorithm); return self.postMessage({ type: 'PATH_RESULT', requestId, payload: { ...r, roadUsed: road } }, [r.coordsBuffer]); }
    for (const name of Object.keys(all)) { const { totalDistance, totalDurationSeconds, ...r } = pack(name); self.postMessage({ type: 'ALGORITHM_RESULT', requestId, payload: { ...r, metrics: { totalDistance, totalDurationSeconds }, roadUsed: road } }, [r.coordsBuffer]); self.postMessage({ type: 'PROGRESS', requestId, payload: { percentage: 20 } }); }
    self.postMessage({ type: 'ALL_RESULTS_DONE', requestId });
  };
};
/** 测试的钟是假的，真的计算线程不跟着它走。平常用这个顶替：一样把数交出去、一样抄一份回来，只是时间听测试的 */
class MockWorker { constructor() { const self = { postMessage: (m, t = []) => { const data = structuredClone(m, { transfer: t }); setTimeout(() => this.onmessage?.({ data }), 0); } }; mockThread(self); this.self = self; } postMessage(m, t = []) { const data = structuredClone(m, { transfer: t }); setTimeout(() => this.self.onmessage({ data }), 100); } }
/** thread：真的开一个计算线程 */
window.startMock = ({ lines, zones, driverFormat, dropNow = false, auto = false, older = false, oldNames = false, thread = false, back = !older }) => {
  const { createApp, h, reactive, shallowReactive, defineComponent, watch } = Vue;
  window.clicks = []; document.head.insertAdjacentHTML('beforeend', '<style>.flying-order-dialog{position:fixed;right:20px;top:60px;width:580px;box-sizing:border-box;z-index:2100;padding:14px 18px;background:#fff;border-radius:8px;box-shadow:0 0 0 1px #cdd3dc,0 10px 40px rgba(0,0,0,.25)}.region-mode-card{display:block;margin:6px 0}.region-mode-card.is-active{outline:2px solid #409eff}.bottom-bar__assign-btn{display:inline-block;margin:0 8px;padding:2px 10px;background:#409eff;color:#fff;cursor:pointer}.el-dialog,.el-message-box{position:fixed;left:240px;top:300px;z-index:2000;max-width:640px;padding:14px 18px;background:#fff;border-radius:8px;box-shadow:0 0 0 1px #cdd3dc,0 10px 40px rgba(0,0,0,.25)}.foot{position:fixed;left:0;right:0;bottom:0;z-index:20;box-sizing:border-box;height:46px;padding:10px 12px;background:#fff;border-top:1px solid #cdd3dc}.el-message{position:fixed;left:50%;top:14px;z-index:2100;padding:8px 14px;background:#ecfdf3;border-radius:6px}</style>'); // 真 NB 的窗口浮在最上面，「分配司机」那一排在屏幕最下面
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pointIn = rings => { const r = rings.reduce((a, b) => (b.length > a.length ? b : a)), xs = r.map(p => p[0]), ys = r.map(p => p[1]); for (;;) { const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys)); if (inRing(x, y, r)) return { x, y }; } };
  // 每条线：counts 是圈出来的每区单数。号码按区 1、2、3 连续编
  const all = lines.map(({ no, counts, unscheduled = 0, broken, test, far, away, virtual = 0 }) => {
    const t = zones[`${no}-${counts.length}`], list = []; let n = 0;
    counts.forEach((c, z) => { for (let i = 0; i < c; i++) { n++; list.push({ id: `N26${no}${String(n).padStart(4, '0')}`, no, stop: n - 1 + (broken && n > 4 ? 1 : 0), zone: z + 1, address: `${n} Main St`, postalCode: ['K2J 1A1', 'K2G 2B2', 'K4A 3C3'][z % 3], coord: t ? pointIn(t[z].rings) : { x: -75.7, y: 45.4 } }); } });
    if (test) list[3].address = 'TEST ORDER';
    if (far) { const y = Math.min(...list.map(o => o.coord.y)); list[5].coord = { x: list[5].coord.x, y: y - 0.1 }; list[5].address = '9 Wrong Pin Rd'; } // 往南 11 公里
    if (away) { list[7].coord = { x: 2.35, y: 48.86 }; list[7].address = '7 Rue de Paris'; } // 定位到法国去了
    list.sort(() => rnd() - 0.5);
    return { no, counts, list, virtual, off: new Set(list.slice(0, unscheduled).map(o => o.id)) };
  });
  // 2026-12-30 起真 NB 把 33014 改叫 YOW-OTT-014
  const nm = no => (older || oldNames ? no : `YOW-OTT-0${no.slice(3)}`), lineOf = no => all.find(l => l.no === no || nm(l.no) === no), byId = new Map(all.flatMap(l => l.list.map(o => [o.id, o]))), stored = new Set(all.flatMap(l => l.list.filter(o => !l.off.has(o.id)).map(o => o.id))); // stored：服务器上存过的
  const real = new Map(), drivers = new Map(); let seen = new Map(); // real：服务器上谁拿了哪单；drivers：页面上刚派的；seen：上次刷新时页面看到的
  const s = reactive({ on: {}, top: { YUL: true, YOW: true }, checked: [], session: false, who: '', sel: '', rows: [], toSel: '', drop: false, nobody: false, dialog: '', give: [], region: null, tab: '司机', loading: false, dup: false, twin: false, giving: false, spot: -1, from: ['', ''], cards: null, mode: false, open: {}, picks: [], long: false, roll: {}, tap: 'box', cap: 20, sift: '', again: 0, odd: 0, en: false, lazy: false, refuse: false, all: false, stay: false, names: {}, plan: null, to: '', draw: null, msg: '', ask: '', slow: 0, late: false, route: false, view: '', ids: [], fly: 0, flying: null, multi: false, from1: false, geo: false, hide: [], ready: false, skew: 0, flaky: 0, deaf: false, mute: '', sync: '', cover: false, batch: 'THIRD202612231200', sub: 'YOWSBT20261223003' }), sent = new Set();
  const listed = l => (back ? l.list : l.list.filter(o => !seen.has(o.id))), numbered = l => listed(l).filter(o => !l.off.has(o.id)), untaken = l => listed(l).filter(o => older || back || !drivers.has(o.id)), taken = l => l.list.filter(o => seen.has(o.id));
  /** 「清除排单」清的是哪些：派掉的不动；有勾着的，只清勾着的 */
  const toDrop = l => { const os = listed(l).filter(o => x.page.has(o.id) && !drivers.has(o.id)), on = os.filter(o => s.checked.includes(o.id)); return !older && on.length ? on : os; };
  const row = l => { const off = taken(l), os = back ? [...l.list.filter(o => !seen.has(o.id)), ...off.map(o => ({ id: o.id, coord: o.coord, status: '已派单', address: '', postalCode: '' }))] : listed(l), n = l.list.length; return { routeNo: nm(l.no), orderCount: n, ...(older ? {} : { routedOrderCount: off.length, unRoutedOrderCount: n - off.length }), orders: older ? [] : os, virtualRoutes: Array(l.virtual).fill({}) }; };
  /** page：页面知道存过的；map：页面手里的号 */
  const x = shallowReactive({ v: 0, map: new Map(), page: new Set(stored), panel: [], routes: all.map(row) });
  const inner = id => `18${String(id).padStart(15, '0')}`, wrap = id => (!id ? id : driverFormat === 'object' ? { driverId: 8123, driverNo: id, driverName: '某人' } : driverFormat === 'text' ? `某人(${id})` : driverFormat === 'internal' ? 8123 : older ? Number(id) : inner(id)); // older 那时候还不知道是什么格式，几种都仿
  const sync = () => { seen = new Map(real); if (back) { drivers.clear(); real.forEach((id, i) => drivers.set(i, wrap(id))); } x.page = new Set(stored); x.routes.forEach(r => { const l = lineOf(r.routeNo), had = r.orders.length; Object.assign(r, row(l)); if (older && had) r.orders = listed(l); }); if (!older) x.panel = people(); };
  /** 存过的号放进页面。和上次一样，就不再放，是空的 */
  if (!thread) window.Worker = MockWorker; const crew = thread ? new Worker(URL.createObjectURL(new Blob([`(${mockThread})(self)`], { type: 'application/javascript' }))) : new MockWorker(), ALGS = { corridorScan: '走廊扫描', bfs: '广度优先', sectorScan: '扇形扫描', dfs: '深度优先', nearestTwoOpt: '最近邻+2opt' }; let req = 0, got = [], waits = null; window.crew = crew;
  // 和真 NB 一样：线程一开就挂好 onmessage，只看 data
  crew.onmessage = t => { const { type, payload, requestId } = t.data; if (requestId !== `req-${req}`) return; if (type === 'ALGORITHM_RESULT') got.push(payload); else if (type === 'ALL_RESULTS_DONE') waits(got); else if (type === 'PATH_RESULT') waits(payload); };
  /** 排一次。路网忙的时候没有距离表，和真 NB 一样 */
  const solve = (ids, bad, extra) => new Promise(ok => {
    if (!ids.length) return ok([]); const os = ids.map(i => byId.get(i)), pin = (t, o) => { const [y, x] = (t || '').split(',').map(Number); return x ? { x, y } : { ...o.coord }; }, start = pin(s.from[0], os[0]), end = pin(s.from[1], os[os.length - 1]), P = [...os.map(o => o.coord), start, end], N = P.length, dis = new Float32Array(N * N), dur = new Float32Array(N * N);
    P.forEach((a, i) => P.forEach((c, j) => { const d = Math.hypot((a.x - c.x) * 78300, (a.y - c.y) * 111200) * 1.3; dis[i * N + j] = d; dur[i * N + j] = d / (8 + ((i * 7 + j) % 3)); })); window.roads = bad ? null : { ids, P, dis: dis.slice(), dur: dur.slice() };
    got = []; waits = ok; const m = { type: extra ? 'CALCULATE_PATH' : 'CALCULATE_ALL', payload: { coordsBuffer: new Float64Array(os.flatMap(o => [o.coord.x, o.coord.y])).buffer, coordsCount: os.length, orderIds: ids, start, end, k: 3, lambda: 0.5, sectors: 30, ...(bad ? {} : { distancesBuffer: dis.buffer, durationsBuffer: dur.buffer, matN: N, sortMetric: 'duration' }), ...extra } };
    crew.postMessage({ ...m, requestId: `req-${++req}` }, [m.payload.coordsBuffer, ...(bad ? [] : [dis.buffer, dur.buffer])]);
  });
  let last = ''; const fill = () => { const os = all.flatMap(l => l.list.filter(o => stored.has(o.id))), now = os.map(o => [o.id, o.stop, real.get(o.id)].join()).sort().join(); x.map = new Map(older || now === last ? [] : os.map(o => [o.id, o.stop])); last = now; };
  const plans = new Map(); let made = 0; // 每派一次一个规划号
  const give = (ids, id, here = true) => { const rp = `RP26${String(++made).padStart(6, '0')}`; ids.forEach(i => { if (id) { plans.set(i, rp); real.set(i, id); if (here) drivers.set(i, wrap(id)); } else { real.delete(i); drivers.delete(i); } }); if (dropNow) sync(); x.v++; };
  const refresh = () => { Object.assign(s, { sync: '', loading: true, on: {}, checked: [], session: false, route: false, draw: null, view: '', ids: [], from: ['', ''] }); aside = []; x.map = new Map(); x.routes.forEach(r => { r.orders = []; r.orderCount = 0; if (!older) r.routedOrderCount = r.unRoutedOrderCount = 0; }); x.v++; setTimeout(() => { sync(); fill(); s.loading = false; x.v++; }, older ? 6500 : 4200); };
  /** 两个窗口里查司机：打几个字，名单晚一点才出来。大号会连着他家的一起出来。s.nobody：查不到 */
  let rolls = [], rollKey = ''; const roll = () => { const k = JSON.stringify(s.names); if (k !== rollKey) { rollKey = k; rolls = Object.entries({ 20061: 'Montreal', ...s.names }).map(([id, name]) => ({ id: inner(id), driverNum: id, name: `\u200b${name}`, subBatch: '', orders: [] })); } return rolls; };
  const nameFor = id => s.names[id] || `司机 ${id}`, search = (text, full) => setTimeout(() => { const q = text.trim(), id = /^\d{5}(\d{3})?$/.test(q); s.rows = s.nobody || !q ? [] : full && id ? [q] : [...new Set([...(id ? [q] : []), ...Object.keys(s.names).filter(i => `${i} ${s.names[i]}`.includes(q))])]; }, 400);
  /** 「司机」面板：每人的派送号都从 1 开始。以前的 NB 切过去才加载，分两批出来 */
  const people = (from = seen) => {
    const by = new Map([['20061', { id: inner(20061), driverNum: 20061, name: 'Montreal', driverRoutePlans: [{ customerOrders: [{ routeNumber: '55001', deliveryOrderSortNo: 1 }] }] }]]);
    for (const l of all) for (const [i, id] of from) if (!sent.has(i) && byId.get(i)?.no === l.no) { const d = by.get(id) ?? { id: inner(id), driverNum: Number(id), name: s.names[id] || `\u200b司机 ${id}`, driverRoutePlans: [] }, z = plans.get(i) || 'RP1', pl = d.driverRoutePlans.find(p => p.planName === z) || (d.driverRoutePlans.push({ planName: z, customerOrders: [] }), d.driverRoutePlans[d.driverRoutePlans.length - 1]), os = pl.customerOrders; os.push({ id: i, entrustedOrderNumber: i, routeNumber: nm(l.no), deliveryOrderSortNo: s.whole ? byId.get(i).stop + 1 : os.length + 1 }); by.set(id, d); } // s.whole：12/25 起真 NB 留着整条线的号
    return [...by.values()];
  };
  const openDrivers = () => { s.tab = '司机'; if (!older) return; const list = people(); x.panel = []; setTimeout(() => { x.panel = list.slice(0, Math.ceil(list.length / 2)); }, 700); setTimeout(() => { x.panel = list; }, 1900); };
  let aside = []; if (!older) watch(() => s.tab, t => { if (t === '司机') { aside = s.checked; s.checked = []; } else { s.checked = aside; aside = []; s.picks = []; } }, { flush: 'sync' });
  const b = (t, f, off = false) => h('button', { disabled: off, onClick: () => { window.clicks.push(t); f?.(); } }, t);
  const OrderPanel = defineComponent({
    name: 'OrderPanel', props: ['subBatchList', 'storedOrders', 'sortedCoordsMap', 'orderDriverMap', 'checkedOrderIds', 'batchLoading', 'scheduleLocked', 'v'], emits: ['toggleOrder'],
    render() {
      const item = (key, open, title, toggle, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', open && 'is-active'], onClick: toggle }, [h('span', { class: 'el-checkbox', onClick: e => { if (!auto) return; e.stopPropagation(); const ids = untaken(lineOf(key)).map(o => o.id); s.checked = ids.every(i => s.checked.includes(i)) ? s.checked.filter(i => !ids.includes(i)) : [...new Set([...s.checked, ...ids])]; } }), ` ${title}`]), open ? h('div', body()) : null]);
      const title = l => {
        const n = l.list.length, os = listed(l), out = older || os.length < n ? n - os.length : os.filter(o => drivers.has(o.id)).length; if (s.loading) return `${nm(l.no)} 0 / 0 / 0`; if (older && out === n) return `${nm(l.no)} 已全部规划`;
        const a = s.view === l.no ? [os.filter(o => !x.page.has(o.id)).length, os.filter(o => x.page.has(o.id) && !drivers.has(o.id)).length, os.filter(o => drivers.has(o.id)).length] : [n, n - out, out]; return `${nm(l.no)} ${a.join(' / ')}${out === n ? ' 已全部规划' : ''}`;
      };
      return h('div', this.subBatchList.map(sb => { const k = sb.subBatchNo.slice(0, 3); return item(sb.subBatchNo, s.top[k], sb.subBatchNo, () => { s.top[k] = !s.top[k]; }, () => sb.routes.filter(r => !s.hide.includes(lineOf(r.routeNo)?.no)).map(r => { const l = lineOf(r.routeNo), on = l?.no ?? r.routeNo; return item(r.routeNo, s.on[on], l ? title(l) : r.routeNo,
        () => { s.on[on] = !s.on[on]; if (l && !s.loading && older) setTimeout(() => { r.orders = listed(l); x.v++; }, 200); },
        () => (l && listed(l).length ? [b(older ? '清除排单' : `清除排单(${toDrop(l).length})`, () => { s.ask = r.routeNo; }, !toDrop(l).length), ...(r.virtualRoutes || []).map(() => h('span', { onClick: () => { s.ask = 'v' + r.routeNo; } }, '撤销')), b('查看路线', () => {
          if (older) { s.checked = numbered(l).map(o => o.id); s.session = true; setTimeout(() => { x.map = new Map(numbered(l).map(o => [o.id, o.stop])); x.v++; }, 350); return; }
          setTimeout(() => { const os = numbered(l); if (s.loading || !os.length) return; x.map = new Map(os.map(o => [o.id, o.stop])); s.checked = os.filter(o => back || !drivers.has(o.id)).map(o => o.id); Object.assign(s, { view: l.no, route: false, from: ['', ''] }); x.v++; }, 700);
        })] : [])); })); }));
    },
  });
  /** 一单一张卡片，勾选框在左边，照 Element Plus 的样子写。单子多时只画看得见的（120 高一张） */
  const cards = (os, key) => {
    const flip = i => { window.clicks.push('勾 ' + i); s.picks = s.picks.includes(i) ? s.picks.filter(q => q !== i) : [...s.picks, i]; };
    const card = o => { const i = o.entrustedOrderNumber, stop = e => { e.preventDefault(); e.stopPropagation(); };
      return h('div', { class: 'order-card', key: o.id, style: 'height:120px;overflow:hidden', onClick: () => { if (s.tap === 'card') flip(i); } }, [
        h('label', { class: ['el-checkbox', s.picks.includes(i) && 'is-checked'], onClick: e => { if (s.tap === 'none' || s.tap === 'card' || (s.tap === 'input' && e.target.tagName !== 'INPUT')) stop(e); else e.stopPropagation(); } }, [h('span', { class: 'el-checkbox__input' }, [h('input', { class: 'el-checkbox__original', type: 'checkbox', checked: s.picks.includes(i), onClick: e => { if (s.tap === 'input') { stop(e); flip(i); } }, onChange: () => { if (s.tap === 'box') flip(i); if (s.tap === 'pair') { flip(i); const j = os[os.findIndex(q => q.entrustedOrderNumber === i) - 1]?.entrustedOrderNumber; if (j && !s.picks.includes(j)) flip(j); } } }), h('span', { class: 'el-checkbox__inner' })])]),
        h('div', [h('div', o.routeNumber), h('span', '系统单号'), h('span', i), h('span', '客户单号'), h('span', 'JY26')]), h('b', String(o.deliveryOrderSortNo))]); };
    if (!s.long) return h('div', os.map(card)); const at = Math.max(0, Math.floor((s.roll[key] || 0) / 120) - 1);
    return h('div', { class: 'virtual-scroller', style: 'height:400px;overflow-y:auto', onScroll: e => { s.roll[key] = e.target.scrollTop; } }, [h('div', { style: `height:${os.length * 120}px;padding-top:${at * 120}px;box-sizing:border-box` }, os.slice(at, at + 6).map(card))]);
  };
  const AssignDriverDialog = defineComponent({ name: 'AssignDriverDialog', props: ['drivers', 'visible'], render: () => null }); // 真 NB 的派单窗口没开时也在页面里，手里拿着整张名单
  const DriverPanel = defineComponent({ name: 'DriverPanel', props: ['driversBySubBatch', 'checkedOrderIds'], render() {
    const item = (key, title, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', s.open[key] && 'is-active'], onClick: () => { s.open[key] = !s.open[key]; } }, title), s.open[key] ? h('div', body()) : null]);
    const all = this.driversBySubBatch.filter(d => older || `${d.driverNum} ${d.name}`.includes(s.sift.trim())), rest = !older && all.length > s.cap;
    return h('div', all.length || s.sift ? [older ? null : h('input', { placeholder: '过滤司机号/姓名（空格/逗号分隔）', value: s.sift, onInput: e => { s.sift = e.target.value; } }), !all.length ? null : item('YOW', `YOWSBT20261223003 (${all.length})`, () => [...all.slice(0, older ? all.length : s.cap).map(d => item(String(d.driverNum), (n => (back ? `${d.name} 0 / ${n} (${d.driverNum})` : `${d.name} (${d.driverNum}) 0 / ${n}`))(d.driverRoutePlans.reduce((n, p) => n + p.customerOrders.length, 0)), () => d.driverRoutePlans.map(p => item(p.planName || 'x', `${p.planName} 待完成：${p.customerOrders.length}`, () => { const ids = p.customerOrders.map(o => o.entrustedOrderNumber), on = ids.every(i => s.picks.includes(i)); return [b(on ? '取消全选' : '全选', () => { s.picks = on ? [] : ids; }), b('撤销'), b('转单', () => { s.dialog = '转单'; s.to = s.toSel = ''; s.rows = []; s.drop = false; }), cards(p.customerOrders, p.planName)]; })))), rest ? h('div', { class: 'driver-list-footer' }, [`已显示 ${s.cap} / ${all.length} 名司机`, b('加载更多', () => { s.cap += 20; })]) : null])] : []);
  } });
  // ---- 排单、选点、框选（auto）
  const say = m => { s.msg = m; setTimeout(() => { s.msg = ''; }, 3000); };
  const world = (lng, lat) => { const q = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360, 0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)]; };
  const mapDiv = document.createElement('div'); mapDiv.style.cssText = 'position:absolute;left:0;top:200px;width:900px;height:640px;background:#e8eef0'; mapDiv.innerHTML = '<div class="gm-style"><div style="width:100%;height:640px"></div></div>';
  let view = { zoom: 10, lat: 45.4, lng: -75.7 }, trail = null; const polys = window.polys = [];
  const map = { getZoom: () => view.zoom, getCenter: () => ({ lat: () => view.lat, lng: () => view.lng }), getDiv: () => mapDiv, onclick: e => { if (s.spot >= 0) { s.from[s.spot] = `${e.latLng.lat().toFixed(6)}, ${e.latLng.lng().toFixed(6)}`; s.spot = -1; } },
    fitBounds: (bd, pad) => { const a = world(bd.w, bd.n), c = world(bd.e, bd.s); let z = 18; while (z > 4 && ((c[0] - a[0]) * 256 * 2 ** z > 900 - 2 * pad || (c[1] - a[1]) * 256 * 2 ** z > 640 - 2 * pad)) z--; const my = (a[1] + c[1]) / 2; view = { zoom: z, lng: (bd.w + bd.e) / 2, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * my))) * 180 / Math.PI }; paint(); } };
  const at = o => { const r = mapDiv.getBoundingClientRect(), k = 256 * 2 ** view.zoom, p = world(o.coord.x, o.coord.y), c = world(view.lng, view.lat); return [r.x + 450 + (p[0] - c[0]) * k, r.y + 320 + (p[1] - c[1]) * k]; };
  const COLOR = ['#8a8f98', '#0b62b8', '#c2410c', '#0f766e', '#7c3aed', '#be185d'], paint = () => { const pane = mapDiv.querySelector('.gm-style > div'), r = mapDiv.getBoundingClientRect(); pane.replaceChildren(...s.checked.filter(i => byId.has(i)).map(i => { const o = byId.get(i), p = at(o), d = document.createElement('i'), z = s.draw ? s.draw.zones.findIndex(q => q.ids.has(i)) + 1 : (o.drawn || 0); d.style.cssText = `position:absolute;left:${p[0] - r.x - 4}px;top:${p[1] - r.y - 4}px;width:8px;height:8px;border-radius:9px;background:${COLOR[z]}`; return d; }));
    if (polys.length) pane.insertAdjacentHTML('beforeend', `<svg width="900" height="640" style="position:absolute;left:0;top:0;pointer-events:none">${polys.map(({ o }) => `<polygon points="${o.paths.map(q => { const [a, c] = at({ coord: { x: q.lng, y: q.lat } }); return `${a - r.x},${c - r.y}`; }).join(' ')}" fill="${o.fillColor}" fill-opacity="${o.fillOpacity}" stroke="${o.strokeColor}" stroke-width="${o.strokeWeight}"/>`).join('')}</svg>`); };
  if (auto) {
    window.google = { maps: { LatLng: class { constructor(a, o) { this.a = a; this.o = o; } lat() { return this.a; } lng() { return this.o; } }, LatLngBounds: class { constructor() { this.n = -90; this.s = 90; this.e = -180; this.w = 180; } extend(p) { this.n = Math.max(this.n, p.lat); this.s = Math.min(this.s, p.lat); this.e = Math.max(this.e, p.lng); this.w = Math.min(this.w, p.lng); } }, event: { trigger: (m, t, e) => m['on' + t](e) }, Polygon: class { constructor(o) { this.o = o; this.setMap(o.map); } setMap(m) { this.map = m; const i = polys.indexOf(this); if (m && i < 0) polys.push(this); else if (!m && i >= 0) polys.splice(i, 1); paint(); } } } };
    const pane = mapDiv.querySelector('.gm-style > div'), d = s;
    pane.addEventListener('pointerdown', e => { if (d.draw?.pen) trail = [[e.clientX, e.clientY]]; }); pane.addEventListener('pointermove', e => { trail?.push([e.clientX, e.clientY]); });
    pane.addEventListener('pointerup', () => { if (!trail) return; const dx = d.flaky > 0 ? 60 : d.skew, ring = trail.map(p => [p[0] + dx, p[1]]), z = d.draw.zones, had = new Set(z.flatMap(q => [...q.ids])); trail = null; if (d.flaky) d.flaky--; if (d.draw.pen === '新建') z.push({ name: `区域 ${z.length + 1}`, ids: new Set(), edit: null }); const to = z[z.length - 1]; for (const i of d.ids) if (!had.has(i)) { const p = at(byId.get(i)); if (inRing(p[0], p[1], ring)) to.ids.add(i); } d.draw.pen = ''; x.v++; paint(); });
    setInterval(() => { if (!s.draw) paint(); }, 1000);
  }
  const free = () => { const had = new Set(s.draw.zones.flatMap(q => [...q.ids])); return s.ids.filter(i => !had.has(i)); };
  /** 勾着的单里离中间最远的 n 单 */
  const farthest = n => { const os = s.checked.filter(i => byId.has(i)).map(i => byId.get(i)), mid = k => os.map(o => o.coord[k]).sort((a, b) => a - b)[os.length >> 1], a = mid('x'), c = mid('y'); return os.sort((p, q) => Math.hypot(q.coord.x - a, q.coord.y - c) - Math.hypot(p.coord.x - a, p.coord.y - c)).slice(0, n).map(o => o.id); };
  /** 存好了：页面锁定。quiet：服务器存了，页面没反应 */
  const lock = n => { if (s.mute === 'quiet') return; s.route = false; s.session = true; say(`已入库并锁定，共 ${n} 单`); };
  const MapBox = defineComponent({ name: 'PlanMap', setup(_, { expose }) { const mapObj = shallowReactive({ value: map }); expose({ mapObj: map }); return { mapObj }; }, render() { return h('div', { ref: 'el' }); }, mounted() { this.$refs.el.append(mapDiv); } });
  /** 页面上别的小地图，比如订单详情里的 */
  const Mini = defineComponent({ name: 'MiniMap', setup() { const d = document.createElement('div'); d.style.cssText = 'width:60px;height:40px'; d.className = 'gm-mini'; const small = { getZoom: () => 3, getCenter: () => ({ lat: () => 0, lng: () => 0 }), getDiv: () => d, fitBounds() {}, onclick() {} }; return { small: shallowReactive({ value: small }).value, d }; }, render() { return h('div', { ref: 'el' }); }, mounted() { this.$refs.el.append(this.d); } });
  const tools = () => [h(Mini), h(MapBox), h(Mini), h('div', { style: 'position:relative;z-index:2;width:880px;background:#fff' }, [0, 1].flatMap(i => [h('input', { placeholder: '经纬度坐标', readonly: true, value: s.from[i] }), b('地图选点', () => { s.spot = i; })]).concat(b('排单', () => { s.bad = s.slow > 0; if (s.bad) s.slow--; if (s.fly && s.checked.length >= 8) s.flying = farthest(s.fly); else s.mode = true; }, s.session || !s.checked.length),
    s.geo ? h('p', ['部分路段用直线补上了。', h('button', { onClick: () => { window.clicks.push('关掉提示'); s.geo = false; } }, '关闭')]) : [],
    s.mode ? h('div', { class: 'el-dialog' }, ['选择排单模式', h('p', '排单只是先看看，点「确认并入库」才存'), ...['单区域排单', '多区域独立排单'].map((t, i) => h('button', { class: ['region-mode-card', s.multi === !!i && 'is-active'], onClick: () => { window.clicks.push(t); s.multi = !!i; } }, [h('span', t), h('span', i ? ' 按区聚团' : ' 现有流程')])), b('取消', () => { s.mode = false; }), b('开始排单', () => { s.mode = false; if (s.multi) window.wrong = true; const bad = s.bad; setTimeout(() => solve(s.checked.filter(i => !stored.has(i)), bad).then(rs => { x.solved = rs; s.cards = rs.map(r => ({ name: ALGS[r.algorithm], km: (r.metrics.totalDistance / 1000).toFixed(1), bad, ids: r.sortedOrderIds })); }), 800); })]) : [],
    s.cards ? h('div', { class: 'el-dialog', style: 'width:640px' }, [`排单结果对比 路线 ${all.find(l => l.list.some(o => o.id === s.checked[0]))?.no} · 参与排单 ${s.checked.length} 单（仅当前勾选）`, b('关闭', () => { s.cards = null; }), h('div', { style: 'display:flex;gap:8px' }, s.cards.map(c => h('div', [`${c.name} 总里程 ${c.km} km ${c.bad ? '直线估算' : ''}`, b('应用此结果', () => { window.used = `${c.name} ${c.km}`; s.cards = null; s.route = true; if (older) s.session = true; s.ids = s.checked.filter(i => !stored.has(i)); x.map = new Map(c.ids.map((i, n) => [i, n])); /* 真 NB 圈区以后，每个区里还是照这个次序 */ x.v++; })])))]) : [],
    s.draw ? [] : b('区域框选', () => { setTimeout(() => { s.draw ??= { zones: [], pen: '' }; }, 300); }, !s.route),
    s.route ? b('应用路径', () => { const m = x.map; setTimeout(() => { for (const [i, n] of m) { byId.get(i).stop = n; stored.add(i); all.forEach(l => l.off.delete(i)); } if (s.mute !== 'quiet') x.page = new Set(stored); lock(m.size); x.v++; }, 600); }) : [],
    s.draw ? [b('新建', () => { s.draw.pen = '新建'; }), b('加选', () => { s.draw.pen = '加选'; }), b('退出框选', () => { s.draw = null; }), h('div', { class: 'region', 'data-v': x.v }, [s.draw.locked ? '区域顺序（已锁定） ' : s.from1 ? '编号方式：每区从 1 起（顺序已锁定） ' : '区域顺序（拖拽调整号段顺序） ', '编号方式 ', ...['每区从 1 起', '各区域连续'].map((t, i) => h('button', { class: ['region-panel__numbering-option', s.from1 === !i && 'is-active'], onClick: () => { window.clicks.push(t); s.from1 = !i; } }, t)), ...(() => { let n = 1; return s.draw.zones.map(z => { const from = n; n += z.ids.size; return h('div', [z.edit === null ? z.name : h('input', { value: z.edit, onInput: e => { z.edit = e.target.value; }, onKeydown: e => { if (e.key === 'Enter' && !s.deaf) { z.name = z.edit; z.edit = null; } } }), ' ', h('button', { class: 'mini-link', onClick: () => { z.edit = z.name; } }, '改名'), ` ${z.ids.size} 单 ${s.from1 ? `序号 1–${z.ids.size}` : `号段 ${from}–${n - 1}`}`]); }); })(), h('div', `未分组 ${free().length} 单`), b('自动分配未分组', () => { for (const i of free()) { let q = [Infinity]; for (const z of s.draw.zones) for (const j of z.ids) { const a = byId.get(i).coord, c = byId.get(j).coord, d = Math.hypot(a.x - c.x, a.y - c.y); if (d < q[0]) q = [d, z]; } q[1].ids.add(i); } x.v++; say('分好了'); }),
      b('确认并入库', () => { s.ask = 'save'; }, free().length > 0 || !!s.draw.locked)])] : []))];
  const saveZones = () => { const zs = s.draw.zones.map(z => [...z.ids].sort((a, c) => (x.map.get(a) ?? 0) - (x.map.get(c) ?? 0))); let n = 0; const l = all.find(a => a.list.some(o => o.id === zs[0][0])); if (s.mute === 'lost') return; zs.forEach((ids, z) => ids.forEach(i => { const o = byId.get(i); o.stop = n++; o.drawn = z + 1; }));
    setTimeout(() => { zs.flat().forEach(i => { stored.add(i); l.off.delete(i); }); if (s.mute !== 'quiet') { x.page = new Set(stored); if (!s.late) x.map = new Map(zs.flat().map((i, k) => [i, k])); } x.v++; }, 1000); window.applied = [...(window.applied || []), [l.no, ...zs.map(z => z.length)]]; if (s.mute !== 'quiet') s.draw.locked = true; lock(n); x.v++; };
  const transfer = () => { const ids = s.all ? [...plans].filter(([, z]) => z === plans.get(s.picks[0])).map(([i]) => i) : s.picks; if (!s.refuse) give(ids, s.toSel || s.to.trim()); if (!s.stay) s.picks = []; s.dialog = ''; if (!s.lazy && !s.refuse) { sync(); openDrivers(); } };
  /** 派出去：先记上派给了谁，等单子、司机重新读完，才弹「已分配给」、关窗口。没派成窗口留着 */
  const assign = () => { s.giving = true; const id = s.sel || s.who.trim(); setTimeout(() => { if (s.dup) { s.dup = s.giving = false; return say("派单失败: Duplicate entry 'RP' for key 'uk_plan'"); } give(s.give, s.wrong || id); fill(); x.v++; setTimeout(() => { x.panel = people(real); s.giving = s.session = s.route = false; if (s.draw) s.draw.locked = false; s.dialog = s.who = s.sel = ''; x.v++; say(`已分配给 ${nameFor(id)}`); }, 600); }, 300); };
  const tab = (name, f) => h('div', { onClick: f, style: s.tab === name ? 'font-weight:bold' : '' }, name);
  const ticksRow = () => h('div', [`已选: ${s.checked.length} `, s.checked.length || !older ? b('清空', () => { s.checked = []; }) : null, b('刷新', refresh, s.loading)]);
  const assignBtn = () => h(older ? 'button' : 'div', { class: 'bottom-bar__assign-btn', onClick: () => { window.clicks.push('分配司机'); const any = all.flatMap(l => l.list).map(o => o.id); if (older && !s.checked.length) s.checked = any; s.give = older ? s.checked : (s.checked.length ? s.checked : any).filter(i => x.page.has(i) && !drivers.has(i)); if (!s.give.length) return say('请先勾选已入库的订单'); s.dialog = '派单'; s.who = s.sel = ''; s.rows = []; } }, ' 分配司机 ');
  createApp({ render: () => h('div', [
    h('div', { class: 'el-dialog', style: 'display:none' }, 'THIRD202612241200 THIRD202612231200 THIRD202612221200'),
    s.cover ? h('div', { class: 'fullscreen-loading' }, '正在加载路线…') : null,
    h('main', [s.sync ? h('div', { class: `batch-sync-banner batch-sync-banner--${s.sync}` }, { syncing: '当前显示缓存数据，正在同步最新数据…', conflict: '后台数据有更新，当前排单现场已保留；应用最新会清空并重载', error: '同步失败，当前可能不是最新数据' }[s.sync]) : null, h('div', ['批次 ' + s.batch, h('span', { style: 'margin-left:260px' }, '分配司机')]), h('div', { class: 'foot' }, [older ? ticksRow() : null, b('重置', null, s.session), older || (s.tab === '区域' && (s.checked.length || s.route || s.session)) ? assignBtn() : null, s.session ? b('结束排单并清空', () => { s.dialog = '清空'; }) : null]),
      auto ? tools() : null,
      s.region ? h('div', { class: 'region' }, ['区域顺序 ', ...s.region.rows.map(r => h('div', `${r.name} 改名 ${r.n} 单 号段 ${r.from}–${r.to}`)), h('div', '未分组 0 单'), b('确认并入库', () => { s.region = null; })]) : null,
      h('div', { style: 'position:absolute;right:20px;top:60px;width:300px;max-height:640px;overflow:auto' }, [tab('区域', () => { s.tab = '区域'; }), tab('司机', openDrivers),
        s.tab === '区域' || !older ? h('div', { style: s.tab === '区域' ? '' : 'display:none' }, [older ? null : ticksRow(), h(OrderPanel, { subBatchList: [{ subBatchNo: 'YULSBT20261223001', routes: [{ routeNo: '55001', orderCount: 9, orders: [] }] }, ...(s.sub ? [{ subBatchNo: s.sub, routes: x.routes }] : [])], storedOrders: x.page, sortedCoordsMap: x.map, orderDriverMap: drivers, checkedOrderIds: older ? s.checked : new Set(s.tab === '区域' ? s.checked : []), ...(older ? {} : { batchLoading: s.loading, scheduleLocked: s.session }), v: x.v, onToggleOrder: id => { s.checked = s.checked.includes(id) ? s.checked.filter(i => i !== id) : [...s.checked, id]; } })]) : null,
        s.tab === '司机' || (!older && s.ready) ? h('div', { style: s.tab === '司机' ? '' : 'display:none' }, [h(DriverPanel, { driversBySubBatch: x.panel, checkedOrderIds: s.tab === '司机' ? s.picks : [] })]) : null])]),
    s.flying ? h('div', { class: 'flying-order-overlay' }, [h('div', { class: 'flying-order-dialog', role: 'dialog' }, [h('header', ['检测到疑似飞单', h('button', { onClick: () => { s.flying = null; } }, '×')]), h('p', `勾着的 ${s.checked.length} 单里，有 ${s.flying.length} 单离得远`), h('div', { class: 'flying-dialog__row flying-dialog__row--head' }, ['订单号', '地址', '状态', '距主区域'].map(t => h('span', t))), ...s.flying.map(i => h('div', { class: 'flying-dialog__row is-selected' }, [i, byId.get(i).address, '仓库收件', '27.7 km'].map(t => h('span', { style: 'margin-right:12px' }, t)))), b('取消', () => { s.flying = null; }), b('保留全部并继续排单', () => { s.flying = null; s.mode = true; }), b(`排除 ${s.flying.length} 单并继续排单`, () => { s.checked = s.checked.filter(i => !s.flying.includes(i)); s.flying = null; s.mode = true; })])]) : null,
    s.ask === 'save' ? h('div', { class: 'el-message-box' }, [`确认并入库 共 ${s.draw.zones.reduce((n, z) => n + z.ids.size, 0)} 单，整条路线保存`, b('再检查一下', () => { s.ask = ''; }), b('确认并入库', () => { s.ask = ''; saveZones(); })]) : s.ask ? h('div', { class: s.ask[0] === 'v' || older ? 'el-message-box' : 'el-dialog' }, s.ask[0] === 'v' ? ['撤销这条虚拟路线？', b('取消', () => { s.ask = ''; }), b('确定撤销', () => { lineOf(s.ask.slice(1)).virtual--; s.ask = ''; say('已撤销虚拟路线'); })] : [older ? `确定清除该路线的排单吗？${s.ask}` : h('p', `将清除 ${toDrop(lineOf(s.ask)).length} 单排单，这些订单将变回未排单，原顺序和分区作废。确定清除？`), b('取消', () => { s.ask = ''; }), b('确定', () => { const os = toDrop(lineOf(s.ask)), l = lineOf(s.ask); s.ask = ''; setTimeout(() => { os.forEach(o => { stored.delete(o.id); l.off.add(o.id); }); x.page = new Set(stored); x.v++; }, 600); })]) : null,
    s.msg ? h('div', { class: 'el-message' }, s.msg) : null,
    s.dialog === '清空' ? h('div', { class: 'el-message-box' }, [b('确定清空', () => { s.dialog = ''; s.session = s.route = false; s.checked = []; s.draw = null; s.from = ['', '']; if (!older) { x.map = new Map(); s.ids = []; s.view = ''; } })]) : null,
    s.dialog === '转单' ? h('div', { class: 'el-dialog' }, [s.en ? 'Quick Transfer Select a driver number to transfer to' : '快速转单 选择司机号转移至此司机名下', h('div', { class: 'el-select__wrapper', onClick: () => { s.drop = true; } }, [s.toSel && `${s.toSel}（${nameFor(s.toSel)}）`, h('input', { placeholder: s.en ? 'Please select driver number' : '请选择司机号', value: s.to, onInput: e => { s.to = e.target.value; s.toSel = ''; search(s.to); } })]), b(s.en ? 'Cancel' : '取消', () => { s.dialog = ''; }), b(s.en ? 'Confirm' : '确定', () => { if (older) transfer(); else s.again = s.picks.length + s.odd; })]) : null,
    s.again ? h('div', { class: 'el-dialog', style: 'top:220px' }, [h('header', '确认转单'), h('p', `${s.again} 单将从司机 ${nameFor(real.get(s.picks[0]))} 转给司机 ${nameFor(s.toSel || s.to.trim())}。确定转单？`), b('取消', () => { s.again = 0; }), b('确定', () => { s.again = 0; setTimeout(transfer, 400); })]) : null,
    s.dialog === '转单' && s.drop ? h('div', s.rows.map(id => h('div', { class: 'el-select-dropdown__item', key: id, onClick: () => { s.toSel = id; s.to = ''; s.drop = false; } }, `${id}（${nameFor(id)}）`))) : null,
    older ? null : h(AssignDriverDialog, { drivers: roll() }),
    s.dialog === '派单' ? h('div', { class: 'el-dialog' }, [`本次分配 ${s.give.length} 单 · ${s.draw?.zones.length ? `涉及 ${new Set(s.give.map(i => s.draw.zones.findIndex(z => z.ids.has(i)))).size} 个区域` : `来自${[...new Set(s.give.map(i => byId.get(i).no))].join('、')}区域`} 排单号区间 #1 – #${s.give.length} · 子路线里程 12.3 km`, h('input', { placeholder: older ? '司机号' : '搜索司机姓名或完整司机号', value: s.who, onInput: e => { s.who = e.target.value; s.sel = ''; search(s.who, true); } }), h('div', '选择子批次号'), ...s.rows.map(id => h('div', { class: 'el-table-v2__row', key: id }, [h('label', { class: ['el-radio', s.sel === id && 'is-checked'], onClick: () => { s.sel = id; } }, [h('i', { style: `display:inline-block;width:10px;height:10px;border-radius:50%;border:${s.sel === id ? 4 : 1}px solid #0b62b8` })]), ` ${nameFor(id)} (${id})${older ? '' : ' Cargo Van 今日 30 / 容量 160 正常'}`])), b('取消', () => { s.dialog = ''; }), b('确认派单', () => { if (older) { if (s.dup) { s.dup = false; return; } s.dialog = ''; give(s.give, s.sel || s.who.trim()); s.who = s.sel = ''; s.checked = []; } else if ([...real.values()].includes(s.sel || s.who.trim())) s.twin = true; else assign(); }, s.giving)]) : null,
    s.twin ? h('div', { class: 'el-dialog' }, ['确认派单', h('p', `该司机在本批次已有规划号 ${[...new Set([...real].filter(([, v]) => v === (s.sel || s.who.trim())).map(([i]) => plans.get(i)))].slice(0, 2).join('、')}（${[...real.values()].filter(v => v === (s.sel || s.who.trim())).length} 单），本次将新建规划号，原任务不变。确定派单？`), b('取消', () => { s.twin = false; }), b('确定', () => { s.twin = false; assign(); })]) : null,
  ]) }).mount('#app');
  if (!older) { x.panel = people(); fill(); setTimeout(() => { s.ready = true; }, 300); }
  window.nb = {
    s, all, real, solve, solved: () => x.solved, map: () => [...x.map].sort((a, c) => a[1] - c[1]).map(a => a[0]),
    deliver(no, from, to) { lineOf(no).list.forEach(o => { if (o.stop + 1 >= from && o.stop + 1 <= to) sent.add(o.id); }); if (!older) x.panel = people(); },
    swap(batch, sub, drop) { s.batch = batch; setTimeout(() => { s.sub = sub; if (drop) x.routes = x.routes.filter(r => lineOf(r.routeNo)?.no !== drop); x.v++; }, 3000); },
    /** 当作点过「刷新」、排单没变：手里没有号了，要一条一条点「查看路线」 */
    forget() { x.map = new Map(); x.v++; },
    /** 当作这条线排好、入库了 */
    schedule(no) { const l = lineOf(no); l.off.clear(); l.list.forEach(o => stored.add(o.id)); x.page = new Set(stored); x.v++; },
    /** 又进来 n 单，还没排。线头的数字马上变 */
    grow(no, n) { const l = lineOf(no); for (let i = 0; i < n; i++) { const o = { ...l.list[i], id: `N26${no}9${String(l.list.length + 1).padStart(3, '0')}`, stop: l.list.length }; l.list.push(o); l.off.add(o.id); byId.set(o.id, o); } l.counts[l.counts.length - 1] += n; const r = x.routes.find(a => lineOf(a.routeNo)?.no === no), had = r.orders.length; Object.assign(r, row(l)); if (older && had) r.orders = listed(l); x.v++; },
    /** 先单独派掉几单飞单（号从 1 起），剩下的再从 1 排一遍。飞单从最后一区里拿 */
    strays(no, n, id) { const l = lineOf(no), by = [...l.list].sort((a, b) => a.stop - b.stop), out = by.filter(o => o.zone === l.counts.length).slice(0, n), rest = by.filter(o => !out.includes(o)); rest.forEach(o => { o.stop = 9999; }); out.forEach((o, i) => { o.stop = i; }); give(out.map(o => o.id), id); rest.forEach((o, i) => { o.stop = i; }); l.counts = l.counts.map((c, z) => (z === l.counts.length - 1 ? c - n : c)); },
    /** 派掉一部分以后，把没派的重排了一遍：号又从 1 起 */
    redo(no) { lineOf(no).list.filter(o => !real.has(o.id)).sort((a, b) => a.stop - b.stop).forEach((o, i) => { o.stop = i; }); x.v++; },
    /** 当作派完以后才打开的页面：派掉的单已经不在「区域」里 */
    reopen() { sync(); last = ''; fill(); x.v++; },
    draw(no, named = true) { const l = lineOf(no); let at = 1; s.region = { rows: l.counts.map((n, i) => { const r = { name: named ? `${no}-${i + 1}NB` : `区域 ${i + 1}`, n, from: at, to: at + n - 1 }; at += n; return r; }) }; },
    assign(no, from, to, id, here = true) { give(lineOf(no).list.filter(o => !lineOf(no).off.has(o.id) && o.stop + 1 >= from && o.stop + 1 <= to).map(o => o.id), id, here); if (!older && here) x.panel = people(real); }, // here 传 false：在别的电脑上派的，这一页要刷新才知道
  };
};
