/*
 * 仿造的 NB「路径规划」页。真 NB 要登录，测不到；结构、按钮和派单前后的变化照 /yow-nb-dispatch 里的脚本写：
 * Vue 3、OrderPanel 的几个 props、.el-collapse-item 列表、单子展开才加载、「查看路线」后号码晚一点才换、看完停在排单状态。
 * 线头写「总 / 没派 / 已派」，整条派完写「已全部规划」，也没有「查看路线」了。派掉的单刷新后不在「区域」里，
 * 只在「司机」面板看得到，那边也要刷新才是新的。dropNow：不等刷新，一派出去就从列表里消失。
 * 选批次的窗口关掉后还留在页面里，列着别的批次。s.dup：下一次「确认派单」报 Duplicate entry，一单没派，窗口还开着。
 * window.nb 给测试用：圈区、派司机、改号。
 */
window.startMock = ({ lines, zones, driverFormat, dropNow = false }) => {
  const { createApp, h, reactive, shallowReactive, defineComponent } = Vue;
  window.clicks = [];
  const inRing = (x, y, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pointIn = rings => { const r = rings.reduce((a, b) => (b.length > a.length ? b : a)), xs = r.map(p => p[0]), ys = r.map(p => p[1]); for (;;) { const x = Math.min(...xs) + rnd() * (Math.max(...xs) - Math.min(...xs)), y = Math.min(...ys) + rnd() * (Math.max(...ys) - Math.min(...ys)); if (inRing(x, y, r)) return { x, y }; } };
  // 每条线：counts 是圈出来的每区单数。号码按区 1、2、3 连续编
  const all = lines.map(({ no, counts, unscheduled = 0, broken, test }) => {
    const t = zones[`${no}-${counts.length}`], list = []; let n = 0;
    counts.forEach((c, z) => { for (let i = 0; i < c; i++) { n++; list.push({ id: `N26${no}${String(n).padStart(4, '0')}`, stop: n - 1 + (broken && n > 4 ? 1 : 0), zone: z + 1, address: `${n} Main St`, postalCode: ['K2J 1A1', 'K2G 2B2', 'K4A 3C3'][z % 3], coord: t ? pointIn(t[z].rings) : { x: -75.7, y: 45.4 } }); } });
    if (test) list[3].address = 'TEST ORDER';
    list.sort(() => rnd() - 0.5);
    return { no, counts, list, off: new Set(list.slice(0, unscheduled).map(o => o.id)) };
  });
  const lineOf = no => all.find(l => l.no === no), stored = new Set(all.flatMap(l => l.list.filter(o => !l.off.has(o.id)).map(o => o.id)));
  const real = new Map(), drivers = new Map(); let seen = new Map(); // real：服务器上谁拿了哪单；drivers：页面上刚派的；seen：上次刷新时页面看到的
  const s = reactive({ on: {}, top: { YUL: true, YOW: true }, checked: [], session: false, who: '', dialog: '', region: null, tab: '司机', loading: false, dup: false });
  const x = shallowReactive({ v: 0, map: new Map(), panel: [], routes: all.map(l => ({ routeNo: l.no, orderCount: l.list.length, orders: [], virtualRoutes: [] })) });
  const listed = l => l.list.filter(o => !seen.has(o.id)), numbered = l => listed(l).filter(o => !l.off.has(o.id));
  const wrap = id => (!id ? id : driverFormat === 'object' ? { driverId: 8123, driverNo: id, driverName: '某人' } : driverFormat === 'text' ? `某人(${id})` : driverFormat === 'internal' ? 8123 : Number(id));
  const sync = () => { seen = new Map(real); x.routes.forEach(r => { if (r.orders.length) r.orders = listed(lineOf(r.routeNo)); }); };
  const give = (ids, id) => { ids.forEach(i => { if (id) { real.set(i, id); drivers.set(i, wrap(id)); } else { real.delete(i); drivers.delete(i); } }); if (dropNow) sync(); x.v++; };
  const refresh = () => { s.loading = true; s.on = {}; s.checked = []; s.session = false; x.routes.forEach(r => { r.orders = []; r.orderCount = 0; }); x.v++; setTimeout(() => { sync(); x.routes.forEach(r => { r.orderCount = lineOf(r.routeNo).list.length; }); s.loading = false; x.v++; }, 6500); };
  /** 「司机」面板：每人的派送号都从 1 开始。分两批加载出来 */
  const openDrivers = () => {
    s.tab = '司机'; x.panel = []; const by = new Map([['20061', { driverNum: 20061, name: 'Montreal', driverRoutePlans: [{ customerOrders: [{ routeNumber: '55001', deliveryOrderSortNo: 1 }] }] }]]);
    for (const l of all) for (const [i, id] of seen) if (l.list.some(o => o.id === i)) { const d = by.get(id) ?? { driverNum: Number(id), name: `\u200b司机 ${id}`, driverRoutePlans: [{ customerOrders: [] }] }, os = d.driverRoutePlans[0].customerOrders; os.push({ routeNumber: l.no, deliveryOrderSortNo: os.length + 1 }); by.set(id, d); }
    const list = [...by.values()]; setTimeout(() => { x.panel = list.slice(0, Math.ceil(list.length / 2)); }, 700); setTimeout(() => { x.panel = list; }, 1900);
  };
  const b = (t, f) => h('button', { onClick: () => { window.clicks.push(t); f?.(); } }, t);
  const OrderPanel = defineComponent({
    name: 'OrderPanel', props: ['subBatchList', 'storedOrders', 'sortedCoordsMap', 'orderDriverMap', 'checkedOrderIds', 'v'], emits: ['toggleOrder'],
    render() {
      const item = (key, open, title, toggle, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', open && 'is-active'], onClick: toggle }, [h('span', { class: 'el-checkbox' }), ` ${title}`]), open ? h('div', body()) : null]);
      const title = l => { const n = l.list.length, out = n - listed(l).length; return `${l.no} ${s.loading ? '0 / 0 / 0' : out === n ? '已全部规划' : `${n} / ${n - out} / ${out}`}`; };
      return h('div', this.subBatchList.map(sb => { const k = sb.subBatchNo.slice(0, 3); return item(sb.subBatchNo, s.top[k], sb.subBatchNo, () => { s.top[k] = !s.top[k]; }, () => sb.routes.map(r => { const l = lineOf(r.routeNo); return item(r.routeNo, s.on[r.routeNo], l ? title(l) : r.routeNo,
        () => { s.on[r.routeNo] = !s.on[r.routeNo]; if (l && !s.loading) setTimeout(() => { r.orders = listed(l); x.v++; }, 200); },
        () => (l && listed(l).length ? [b('清除排单'), b('查看路线', () => { s.checked = numbered(l).map(o => o.id); s.session = true; setTimeout(() => { x.map = new Map(numbered(l).map(o => [o.id, o.stop])); x.v++; }, 350); })] : [])); })); }));
    },
  });
  const DriverPanel = defineComponent({ name: 'DriverPanel', props: ['driversBySubBatch'], render() { return h('div', this.driversBySubBatch.map(d => h('div', { key: d.driverNum }, `${d.name} ${d.driverNum} · ${d.driverRoutePlans[0].customerOrders.length} 单`))); } });
  const tab = (name, f) => h('div', { onClick: f, style: s.tab === name ? 'font-weight:bold' : '' }, name);
  createApp({ render: () => h('div', [
    h('div', { class: 'el-dialog', style: 'display:none' }, 'THIRD202612241200 THIRD202612231200 THIRD202612221200'),
    h('main', [h('div', '批次 THIRD202612231200'), h('div', [`已选：${s.checked.length} `, s.checked.length ? b('清空', () => { s.checked = []; }) : null, b('刷新', refresh), b('重置'), b('分配司机', () => { s.dialog = '派单'; }), s.session ? b('结束排单并清空', () => { s.dialog = '清空'; }) : null]),
      s.region ? h('div', { class: 'region' }, ['区域顺序 ', ...s.region.rows.map(r => h('div', `${r.name} 改名 ${r.n} 单 号段 ${r.from}–${r.to}`)), h('div', '未分组 0 单'), b('应用区域排单', () => { s.region = null; })]) : null,
      h('div', { style: 'position:absolute;right:20px;top:60px;width:300px;max-height:640px;overflow:auto' }, [tab('区域', () => { s.tab = '区域'; }), tab('司机', openDrivers),
        s.tab === '区域' ? h(OrderPanel, { subBatchList: [{ subBatchNo: 'YULSBT20261223001', routes: [{ routeNo: '55001', orderCount: 9, orders: [] }] }, { subBatchNo: 'YOWSBT20261223003', routes: x.routes }], storedOrders: stored, sortedCoordsMap: x.map, orderDriverMap: drivers, checkedOrderIds: s.checked, v: x.v, onToggleOrder: id => { s.checked = s.checked.includes(id) ? s.checked.filter(i => i !== id) : [...s.checked, id]; } }) : h(DriverPanel, { driversBySubBatch: x.panel })])]),
    s.dialog === '清空' ? h('div', { class: 'el-message-box' }, [b('确定清空', () => { s.dialog = ''; s.session = false; s.checked = []; })]) : null,
    s.dialog === '派单' ? h('div', { class: 'el-dialog' }, [`本次分配 ${s.checked.length} 单 #1 – #${s.checked.length}`, h('input', { placeholder: '司机号', value: s.who, onInput: e => { s.who = e.target.value; } }), b('确认派单', () => { if (s.dup) { s.dup = false; return; } const ids = s.checked; s.dialog = ''; s.checked = []; give(ids, s.who.trim()); s.who = ''; })]) : null,
  ]) }).mount('#app');
  window.nb = {
    s, all, real,
    /** 当作派完以后才打开的页面：派掉的单已经不在「区域」里 */
    reopen() { sync(); x.v++; },
    draw(no, named = true) { const l = lineOf(no); let at = 1; s.region = { rows: l.counts.map((n, i) => { const r = { name: named ? `${no}-${i + 1}NB` : `区域 ${i + 1}`, n, from: at, to: at + n - 1 }; at += n; return r; }) }; },
    assign(no, from, to, id) { give(lineOf(no).list.filter(o => o.stop + 1 >= from && o.stop + 1 <= to).map(o => o.id), id); },
  };
};
