/*
 * 仿造的 NB「路径规划」页。真 NB 要登录，测不到；结构、按钮和派单前后的变化照 /yow-nb-dispatch 里的脚本写：
 * Vue 3、OrderPanel 的几个 props、.el-collapse-item 列表、单子展开才加载、「查看路线」后号码晚一点才换、看完停在排单状态。
 * 线头写「总 / 没派 / 已派」，整条派完写「已全部规划」，也没有「查看路线」了。派掉的单刷新后不在「区域」里，
 * 只在「司机」面板看得到，那边也要刷新才是新的。dropNow：不等刷新，一派出去就从列表里消失。
 * 选批次的窗口关掉后还留在页面里，列着别的批次。s.dup：下一次「确认派单」报 Duplicate entry，一单没派，窗口还开着。
 * auto：另外仿造排单、地图选点、区域框选、清除排单、虚拟路线，给试用书签用。地图是假的，只有位置换算是真的（和真 Google 地图对过，差不到 1 像素）。
 * 页面上另有两张小地图，认错了就圈歪。 还有单没分进区时「确认并入库」是灰的。
 * 12/25 起的新界面：「排单」先弹「选择排单模式」；结果卡片写着算法名；存区要在弹窗里再确认一次，存完面板留着、写「已锁定」；「司机」面板能展开到规划号，「全选」「转单」。
 * 规划号展开后一单一张卡片，能单独勾。真 NB 上单独勾一单的样子只看过截图，没点过，所以几种可能都仿：s.tap 是点哪里才算数
 * （box 勾选框，input 里面的小方块，card 整张卡片，none 都没反应，pair 会多带上前一单），s.long 单子多时只画看得见的。
 * 转单也只看过窗口：s.lazy 转完「司机」面板不变，要刷新才看得到；s.refuse 点了「确定」没转成；s.all 没勾的也一起转走；s.stay 转完勾还留着。s.names 给司机起名字。
 * 「应用此结果」以后先有一套临时的号，「确认并入库」过 1 秒才换成照区编的，storedOrders 也晚这一下；不圈区就点「应用路径」存。s.late 存好以后号一直没换，要「查看路线」才有。
 * s.slow 路网降级几次；s.skew 圈歪多少像素；s.flaky 前几次圈歪；s.deaf 改名按回车没反应；s.mute：lost 点了确认没存上，quiet 存上了但没提示。
 * nb.deliver 送掉几单：从「司机」面板消失，线头不变（2026-12-27 真 NB 就是这样）。nb.swap 换批次：批次号先变，单子 3 秒后才换；second 传 false，新批次没有 YOW。
 * window.nb 给测试用：圈区、派司机、改号。
 */
window.startMock = ({ lines, zones, driverFormat, dropNow = false, auto = false }) => {
  const { createApp, h, reactive, shallowReactive, defineComponent } = Vue;
  window.clicks = []; document.head.insertAdjacentHTML('beforeend', '<style>.el-dialog,.el-message-box{position:fixed;left:240px;top:300px;z-index:2000;max-width:640px;padding:14px 18px;background:#fff;border-radius:8px;box-shadow:0 0 0 1px #cdd3dc,0 10px 40px rgba(0,0,0,.25)}.foot{position:fixed;left:0;right:0;bottom:0;z-index:20;box-sizing:border-box;height:46px;padding:10px 12px;background:#fff;border-top:1px solid #cdd3dc}.el-message{position:fixed;left:50%;top:14px;z-index:2100;padding:8px 14px;background:#ecfdf3;border-radius:6px}</style>'); // 真 NB 的窗口浮在最上面，「分配司机」那一排在屏幕最下面
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pointIn = rings => { const r = rings.reduce((a, b) => (b.length > a.length ? b : a)), xs = r.map(p => p[0]), ys = r.map(p => p[1]); for (;;) { const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys)); if (inRing(x, y, r)) return { x, y }; } };
  // 每条线：counts 是圈出来的每区单数。号码按区 1、2、3 连续编
  const all = lines.map(({ no, counts, unscheduled = 0, broken, test, far, away, virtual = 0 }) => {
    const t = zones[`${no}-${counts.length}`], list = []; let n = 0;
    counts.forEach((c, z) => { for (let i = 0; i < c; i++) { n++; list.push({ id: `N26${no}${String(n).padStart(4, '0')}`, stop: n - 1 + (broken && n > 4 ? 1 : 0), zone: z + 1, address: `${n} Main St`, postalCode: ['K2J 1A1', 'K2G 2B2', 'K4A 3C3'][z % 3], coord: t ? pointIn(t[z].rings) : { x: -75.7, y: 45.4 } }); } });
    if (test) list[3].address = 'TEST ORDER';
    if (far) { const y = Math.min(...list.map(o => o.coord.y)); list[5].coord = { x: list[5].coord.x, y: y - 0.1 }; list[5].address = '9 Wrong Pin Rd'; } // 往南 11 公里
    if (away) { list[7].coord = { x: 2.35, y: 48.86 }; list[7].address = '7 Rue de Paris'; } // 定位到法国去了
    list.sort(() => rnd() - 0.5);
    return { no, counts, list, virtual, off: new Set(list.slice(0, unscheduled).map(o => o.id)) };
  });
  const lineOf = no => all.find(l => l.no === no), stored = new Set(all.flatMap(l => l.list.filter(o => !l.off.has(o.id)).map(o => o.id)));
  const real = new Map(), drivers = new Map(); let seen = new Map(); // real：服务器上谁拿了哪单；drivers：页面上刚派的；seen：上次刷新时页面看到的
  const s = reactive({ on: {}, top: { YUL: true, YOW: true }, checked: [], session: false, who: '', sel: '', rows: [], toSel: '', drop: false, nobody: false, dialog: '', region: null, tab: '司机', loading: false, dup: false, spot: -1, from: ['', ''], cards: null, mode: false, open: {}, picks: [], long: false, roll: {}, tap: 'box', lazy: false, refuse: false, all: false, stay: false, names: {}, plan: null, to: '', draw: null, msg: '', ask: '', slow: 0, late: false, route: false, skew: 0, flaky: 0, deaf: false, mute: '', batch: 'THIRD202612231200', sub: 'YOWSBT20261223003' }), sent = new Set();
  const x = shallowReactive({ v: 0, map: new Map(), panel: [], routes: all.map(l => ({ routeNo: l.no, orderCount: l.list.length, orders: [], virtualRoutes: Array(l.virtual).fill({}) })) });
  const listed = l => l.list.filter(o => !seen.has(o.id)), numbered = l => listed(l).filter(o => !l.off.has(o.id));
  const wrap = id => (!id ? id : driverFormat === 'object' ? { driverId: 8123, driverNo: id, driverName: '某人' } : driverFormat === 'text' ? `某人(${id})` : driverFormat === 'internal' ? 8123 : Number(id));
  const sync = () => { seen = new Map(real); x.routes.forEach(r => { r.virtualRoutes = Array(lineOf(r.routeNo).virtual).fill({}); if (r.orders.length) r.orders = listed(lineOf(r.routeNo)); }); };
  const plans = new Map(); let made = 0; // 每派一次一个规划号
  const give = (ids, id) => { const rp = `RP26${String(++made).padStart(6, '0')}`; ids.forEach(i => { if (id) { plans.set(i, rp); real.set(i, id); drivers.set(i, wrap(id)); } else { real.delete(i); drivers.delete(i); } }); if (dropNow) sync(); x.v++; };
  const refresh = () => { s.loading = true; s.on = {}; s.checked = []; s.session = false; x.routes.forEach(r => { r.orders = []; r.orderCount = 0; }); x.v++; setTimeout(() => { sync(); x.routes.forEach(r => { r.orderCount = lineOf(r.routeNo).list.length; }); s.loading = false; x.v++; }, 6500); };
  /** 两个窗口里查司机：打几个字，名单晚一点才出来。大号会连着他家的一起出来。s.nobody：查不到 */
  const nameFor = id => s.names[id] || `司机 ${id}`, search = text => setTimeout(() => { const q = text.trim(); s.rows = s.nobody || !q ? [] : [...new Set([...(/^\d{5}(\d{3})?$/.test(q) ? [q] : []), ...Object.keys(s.names).filter(i => `${i} ${s.names[i]}`.includes(q))])]; }, 400);
  /** 「司机」面板：每人的派送号都从 1 开始。分两批加载出来 */
  const openDrivers = () => {
    s.tab = '司机'; x.panel = []; const by = new Map([['20061', { driverNum: 20061, name: 'Montreal', driverRoutePlans: [{ customerOrders: [{ routeNumber: '55001', deliveryOrderSortNo: 1 }] }] }]]);
    for (const l of all) for (const [i, id] of seen) if (!sent.has(i) && l.list.some(o => o.id === i)) { const d = by.get(id) ?? { driverNum: Number(id), name: s.names[id] || `\u200b司机 ${id}`, driverRoutePlans: [] }, z = plans.get(i) || 'RP1', pl = d.driverRoutePlans.find(p => p.planName === z) || (d.driverRoutePlans.push({ planName: z, customerOrders: [] }), d.driverRoutePlans[d.driverRoutePlans.length - 1]), os = pl.customerOrders; os.push({ id: i, entrustedOrderNumber: i, routeNumber: l.no, deliveryOrderSortNo: s.whole ? l.list.find(o => o.id === i).stop + 1 : os.length + 1 }); by.set(id, d); } // s.whole：12/25 起真 NB 留着整条线的号
    const list = [...by.values()]; setTimeout(() => { x.panel = list.slice(0, Math.ceil(list.length / 2)); }, 700); setTimeout(() => { x.panel = list; }, 1900);
  };
  const b = (t, f, off = false) => h('button', { disabled: off, onClick: () => { window.clicks.push(t); f?.(); } }, t);
  const OrderPanel = defineComponent({
    name: 'OrderPanel', props: ['subBatchList', 'storedOrders', 'sortedCoordsMap', 'orderDriverMap', 'checkedOrderIds', 'v'], emits: ['toggleOrder'],
    render() {
      const item = (key, open, title, toggle, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', open && 'is-active'], onClick: toggle }, [h('span', { class: 'el-checkbox', onClick: e => { if (!auto) return; e.stopPropagation(); s.checked = listed(lineOf(key)).map(o => o.id); } }), ` ${title}`]), open ? h('div', body()) : null]);
      const title = l => { const n = l.list.length, out = n - listed(l).length; return `${l.no} ${s.loading ? '0 / 0 / 0' : out === n ? '已全部规划' : `${n} / ${n - out} / ${out}`}`; };
      return h('div', this.subBatchList.map(sb => { const k = sb.subBatchNo.slice(0, 3); return item(sb.subBatchNo, s.top[k], sb.subBatchNo, () => { s.top[k] = !s.top[k]; }, () => sb.routes.map(r => { const l = lineOf(r.routeNo); return item(r.routeNo, s.on[r.routeNo], l ? title(l) : r.routeNo,
        () => { s.on[r.routeNo] = !s.on[r.routeNo]; if (l && !s.loading) setTimeout(() => { r.orders = listed(l); x.v++; }, 200); },
        () => (l && listed(l).length ? [b('清除排单', () => { s.ask = r.routeNo; }), ...(r.virtualRoutes || []).map(() => h('span', { onClick: () => { s.ask = 'v' + r.routeNo; } }, '撤销')), b('查看路线', () => { s.checked = numbered(l).map(o => o.id); s.session = true; setTimeout(() => { x.map = new Map(numbered(l).map(o => [o.id, o.stop])); x.v++; }, 350); })] : [])); })); }));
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
  const DriverPanel = defineComponent({ name: 'DriverPanel', props: ['driversBySubBatch', 'checkedOrderIds'], render() {
    const item = (key, title, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', s.open[key] && 'is-active'], onClick: () => { s.open[key] = !s.open[key]; } }, title), s.open[key] ? h('div', body()) : null]);
    return h('div', this.driversBySubBatch.length ? [item('YOW', `YOWSBT20261223003 (${this.driversBySubBatch.length})`, () => this.driversBySubBatch.map(d => item(String(d.driverNum), `${d.name} (${d.driverNum}) 0 / ${d.driverRoutePlans.reduce((n, p) => n + p.customerOrders.length, 0)}`, () => d.driverRoutePlans.map(p => item(p.planName || 'x', `${p.planName} 待完成：${p.customerOrders.length}`, () => { const ids = p.customerOrders.map(o => o.entrustedOrderNumber), on = ids.every(i => s.picks.includes(i)); return [b(on ? '取消全选' : '全选', () => { s.picks = on ? [] : ids; }), b('撤销'), b('转单', () => { s.dialog = '转单'; s.to = s.toSel = ''; s.rows = []; s.drop = false; }), cards(p.customerOrders, p.planName)]; })))))] : []);
  } });
  // ---- 排单、选点、框选（auto）
  const say = m => { s.msg = m; setTimeout(() => { s.msg = ''; }, 3000); };
  const byId = new Map(all.flatMap(l => l.list.map(o => [o.id, o]))), world = (lng, lat) => { const q = Math.sin(lat * Math.PI / 180); return [(lng + 180) / 360, 0.5 - Math.log((1 + q) / (1 - q)) / (4 * Math.PI)]; };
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
    pane.addEventListener('pointerup', () => { if (!trail) return; const dx = d.flaky > 0 ? 60 : d.skew, ring = trail.map(p => [p[0] + dx, p[1]]), z = d.draw.zones, had = new Set(z.flatMap(q => [...q.ids])); trail = null; if (d.flaky) d.flaky--; if (d.draw.pen === '新建') z.push({ name: `区域 ${z.length + 1}`, ids: new Set(), edit: null }); const to = z[z.length - 1]; for (const i of d.checked) if (!had.has(i)) { const p = at(byId.get(i)); if (inRing(p[0], p[1], ring)) to.ids.add(i); } d.draw.pen = ''; x.v++; paint(); });
    setInterval(() => { if (!s.draw) paint(); }, 1000);
  }
  const free = () => { const had = new Set(s.draw.zones.flatMap(q => [...q.ids])); return s.checked.filter(i => !had.has(i)); };
  const MapBox = defineComponent({ name: 'PlanMap', setup(_, { expose }) { const mapObj = shallowReactive({ value: map }); expose({ mapObj: map }); return { mapObj }; }, render() { return h('div', { ref: 'el' }); }, mounted() { this.$refs.el.append(mapDiv); } });
  /** 页面上别的小地图，比如订单详情里的 */
  const Mini = defineComponent({ name: 'MiniMap', setup() { const d = document.createElement('div'); d.style.cssText = 'width:60px;height:40px'; d.className = 'gm-mini'; const small = { getZoom: () => 3, getCenter: () => ({ lat: () => 0, lng: () => 0 }), getDiv: () => d, fitBounds() {}, onclick() {} }; return { small: shallowReactive({ value: small }).value, d }; }, render() { return h('div', { ref: 'el' }); }, mounted() { this.$refs.el.append(this.d); } });
  const tools = () => [h(Mini), h(MapBox), h(Mini), h('div', { style: 'position:relative;z-index:2;width:880px;background:#fff' }, [0, 1].flatMap(i => [h('input', { placeholder: i ? '终点经纬度' : '起点经纬度', value: s.from[i] }), b('地图选点', () => { s.spot = i; })]).concat(b('排单', () => { const bad = s.slow > 0; if (bad) s.slow--; s.mode = true; s.bad = bad; }),
    s.mode ? h('div', { class: 'el-dialog' }, ['选择排单模式 单区域排单 多区域独立排单', b('取消', () => { s.mode = false; }), b('开始排单', () => { s.mode = false; setTimeout(() => { s.cards = ['走廊扫描', '广度优先', '扇形扫描', '深度优先', '最近邻+2opt'].map((name, i) => ({ name, km: (i === 3 ? 71 : i === 4 ? 60 : 80 + i * 7).toFixed(1), bad: s.bad })); }, 900); })]) : [],
    s.cards ? h('div', { class: 'el-dialog', style: 'width:640px' }, [`排单结果对比 路线 ${all.find(l => l.list.some(o => o.id === s.checked[0]))?.no} · 参与排单 ${s.checked.length} 单（仅当前勾选）`, b('关闭', () => { s.cards = null; }), h('div', { style: 'display:flex;gap:8px' }, s.cards.map(c => h('div', [`${c.name} 总里程 ${c.km} km ${c.bad ? '直线估算' : ''}`, b('应用此结果', () => { window.used = `${c.name} ${c.km}`; s.cards = null; s.session = s.route = true; x.map = new Map([...s.checked].sort((a, c) => (a.slice(-2) + a < c.slice(-2) + c ? -1 : 1)).map((i, n) => [i, n])); x.v++; })])))]) : [],
    s.session && !s.draw ? b('区域框选', () => { setTimeout(() => { s.draw ??= { zones: [], pen: '' }; }, 300); }) : [],
    s.session && s.route && !s.draw ? b('应用路径', () => { const m = x.map; setTimeout(() => { for (const [i, n] of m) { byId.get(i).stop = n; stored.add(i); all.forEach(l => l.off.delete(i)); } s.route = false; say(`已入库 ${m.size} 单`); x.v++; }, 600); }) : [],
    s.draw ? [b('新建', () => { s.draw.pen = '新建'; }), b('加选', () => { s.draw.pen = '加选'; }), b('退出框选', () => { s.draw = null; }), h('div', { class: 'region', 'data-v': x.v }, [s.draw.locked ? '区域顺序（已锁定） ' : '区域顺序 ', ...(() => { let n = 1; return s.draw.zones.map(z => { const from = n; n += z.ids.size; return h('div', [z.edit === null ? z.name : h('input', { value: z.edit, onInput: e => { z.edit = e.target.value; }, onKeydown: e => { if (e.key === 'Enter' && !s.deaf) { z.name = z.edit; z.edit = null; } } }), ' ', h('button', { class: 'mini-link', onClick: () => { z.edit = z.name; } }, '改名'), ` ${z.ids.size} 单 号段 ${from}–${n - 1}`]); }); })(), h('div', `未分组 ${free().length} 单`), b('自动分配未分组', () => { for (const i of free()) { let q = [Infinity]; for (const z of s.draw.zones) for (const j of z.ids) { const a = byId.get(i).coord, c = byId.get(j).coord, d = Math.hypot(a.x - c.x, a.y - c.y); if (d < q[0]) q = [d, z]; } q[1].ids.add(i); } x.v++; say('分好了'); }),
      b('确认并入库', () => { s.ask = 'save'; }, free().length > 0 || !!s.draw.locked)])] : []))];
  const saveZones = () => { const zs = s.draw.zones.map(z => [...z.ids]); let n = 0; const l = all.find(a => a.list.some(o => o.id === zs[0][0])); if (s.mute === 'lost') return; zs.forEach((ids, z) => ids.forEach(i => { const o = byId.get(i); o.stop = n++; o.drawn = z + 1; }));
    setTimeout(() => { zs.flat().forEach(i => { stored.add(i); l.off.delete(i); }); if (!s.late) x.map = new Map(zs.flat().map((i, k) => [i, k])); x.v++; }, 1000); window.applied = [...(window.applied || []), [l.no, ...zs.map(z => z.length)]]; s.draw.locked = true; if (s.mute === 'quiet') s.draw = null; else say(`已入库并锁定，共 ${n} 单`); x.v++; };
  const tab = (name, f) => h('div', { onClick: f, style: s.tab === name ? 'font-weight:bold' : '' }, name);
  createApp({ render: () => h('div', [
    h('div', { class: 'el-dialog', style: 'display:none' }, 'THIRD202612241200 THIRD202612231200 THIRD202612221200'),
    h('main', [h('div', ['批次 ' + s.batch, h('span', { style: 'margin-left:260px' }, '分配司机')]), h('div', { class: 'foot' }, [`已选：${s.checked.length} `, s.checked.length ? b('清空', () => { s.checked = []; }) : null, b('刷新', refresh), b('重置'), b('分配司机', () => { if (!s.checked.length) s.checked = all.flatMap(l => l.list).map(o => o.id); s.dialog = '派单'; s.who = s.sel = ''; s.rows = []; }), s.session ? b('结束排单并清空', () => { s.dialog = '清空'; }) : null]),
      auto ? tools() : null,
      s.region ? h('div', { class: 'region' }, ['区域顺序 ', ...s.region.rows.map(r => h('div', `${r.name} 改名 ${r.n} 单 号段 ${r.from}–${r.to}`)), h('div', '未分组 0 单'), b('确认并入库', () => { s.region = null; })]) : null,
      h('div', { style: 'position:absolute;right:20px;top:60px;width:300px;max-height:640px;overflow:auto' }, [tab('区域', () => { s.tab = '区域'; }), tab('司机', openDrivers),
        s.tab === '区域' ? h(OrderPanel, { subBatchList: [{ subBatchNo: 'YULSBT20261223001', routes: [{ routeNo: '55001', orderCount: 9, orders: [] }] }, ...(s.sub ? [{ subBatchNo: s.sub, routes: x.routes }] : [])], storedOrders: stored, sortedCoordsMap: x.map, orderDriverMap: drivers, checkedOrderIds: s.checked, v: x.v, onToggleOrder: id => { s.checked = s.checked.includes(id) ? s.checked.filter(i => i !== id) : [...s.checked, id]; } }) : h(DriverPanel, { driversBySubBatch: x.panel, checkedOrderIds: s.picks })])]),
    s.ask === 'save' ? h('div', { class: 'el-message-box' }, [`确认并入库 共 ${s.draw.zones.reduce((n, z) => n + z.ids.size, 0)} 单，整条路线保存`, b('再检查一下', () => { s.ask = ''; }), b('确认并入库', () => { s.ask = ''; saveZones(); })]) : s.ask ? h('div', { class: 'el-message-box' }, s.ask[0] === 'v' ? ['撤销这条虚拟路线？', b('取消', () => { s.ask = ''; }), b('确定撤销', () => { lineOf(s.ask.slice(1)).virtual--; s.ask = ''; say('已撤销虚拟路线'); })] : [`确定清除该路线的排单吗？${s.ask}`, b('取消', () => { s.ask = ''; }), b('确定', () => { const l = lineOf(s.ask); s.ask = ''; setTimeout(() => { l.list.forEach(o => { stored.delete(o.id); l.off.add(o.id); }); x.v++; }, 600); })]) : null,
    s.msg ? h('div', { class: 'el-message' }, s.msg) : null,
    s.dialog === '清空' ? h('div', { class: 'el-message-box' }, [b('确定清空', () => { s.dialog = ''; s.session = s.route = false; s.checked = []; s.draw = null; s.from = ['', '']; })]) : null,
    s.dialog === '转单' ? h('div', { class: 'el-dialog' }, ['快速转单 选择司机号转移至此司机名下', h('div', { class: 'el-select__wrapper', onClick: () => { s.drop = true; } }, [s.toSel && `${s.toSel}（${nameFor(s.toSel)}）`, h('input', { placeholder: '请选择司机号', value: s.to, onInput: e => { s.to = e.target.value; s.toSel = ''; search(s.to); } })]), b('取消', () => { s.dialog = ''; }), b('确定', () => { const ids = s.all ? [...plans].filter(([, z]) => z === plans.get(s.picks[0])).map(([i]) => i) : s.picks; if (!s.refuse) give(ids, s.toSel || s.to.trim()); if (!s.stay) s.picks = []; s.dialog = ''; if (!s.lazy && !s.refuse) { sync(); openDrivers(); } })]) : null,
    s.dialog === '转单' && s.drop ? h('div', s.rows.map(id => h('div', { class: 'el-select-dropdown__item', key: id, onClick: () => { s.toSel = id; s.to = ''; s.drop = false; } }, `${id}（${nameFor(id)}）`))) : null,
    s.dialog === '派单' ? h('div', { class: 'el-dialog' }, [`本次分配 ${s.checked.length} 单 #1 – #${s.checked.length}`, h('input', { placeholder: '司机号', value: s.who, onInput: e => { s.who = e.target.value; s.sel = ''; search(s.who); } }), h('div', '选择子批次号'), ...s.rows.map(id => h('div', { class: 'el-table-v2__row', key: id }, [h('label', { class: ['el-radio', s.sel === id && 'is-checked'], onClick: () => { s.sel = id; } }, [h('i', { style: `display:inline-block;width:10px;height:10px;border-radius:50%;border:${s.sel === id ? 4 : 1}px solid #0b62b8` })]), ` ${nameFor(id)} (${id})`])), b('取消', () => { s.dialog = ''; }), b('确认派单', () => { if (s.dup) { s.dup = false; return; } const ids = s.checked; s.dialog = ''; s.checked = []; give(ids, s.sel || s.who.trim()); s.who = s.sel = ''; })]) : null,
  ]) }).mount('#app');
  window.nb = {
    s, all, real,
    deliver(no, from, to) { lineOf(no).list.forEach(o => { if (o.stop + 1 >= from && o.stop + 1 <= to) sent.add(o.id); }); },
    swap(batch, sub, drop) { s.batch = batch; setTimeout(() => { s.sub = sub; if (drop) x.routes = x.routes.filter(r => r.routeNo !== drop); x.v++; }, 3000); },
    /** 当作这条线排好、入库了 */
    schedule(no) { const l = lineOf(no); l.off.clear(); l.list.forEach(o => stored.add(o.id)); x.v++; },
    /** 又进来 n 单，还没排。线头的数字马上变 */
    grow(no, n) { const l = lineOf(no); for (let i = 0; i < n; i++) { const o = { ...l.list[i], id: `N26${no}9${String(l.list.length + 1).padStart(3, '0')}`, stop: l.list.length }; l.list.push(o); l.off.add(o.id); byId.set(o.id, o); } l.counts[l.counts.length - 1] += n; const r = x.routes.find(a => a.routeNo === no); r.orderCount = l.list.length; if (r.orders.length) r.orders = listed(l); x.v++; },
    /** 先单独派掉几单飞单（号从 1 起），剩下的再从 1 排一遍。飞单从最后一区里拿 */
    strays(no, n, id) { const l = lineOf(no), by = [...l.list].sort((a, b) => a.stop - b.stop), out = by.filter(o => o.zone === l.counts.length).slice(0, n), rest = by.filter(o => !out.includes(o)); rest.forEach(o => { o.stop = 9999; }); out.forEach((o, i) => { o.stop = i; }); give(out.map(o => o.id), id); rest.forEach((o, i) => { o.stop = i; }); l.counts = l.counts.map((c, z) => (z === l.counts.length - 1 ? c - n : c)); },
    /** 派掉一部分以后，把没派的重排了一遍：号又从 1 起 */
    redo(no) { lineOf(no).list.filter(o => !real.has(o.id)).sort((a, b) => a.stop - b.stop).forEach((o, i) => { o.stop = i; }); x.v++; },
    /** 当作派完以后才打开的页面：派掉的单已经不在「区域」里 */
    reopen() { sync(); x.v++; },
    draw(no, named = true) { const l = lineOf(no); let at = 1; s.region = { rows: l.counts.map((n, i) => { const r = { name: named ? `${no}-${i + 1}NB` : `区域 ${i + 1}`, n, from: at, to: at + n - 1 }; at += n; return r; }) }; },
    assign(no, from, to, id) { give(lineOf(no).list.filter(o => o.stop + 1 >= from && o.stop + 1 <= to).map(o => o.id), id); },
  };
};
