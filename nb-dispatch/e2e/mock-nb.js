/*
 * 仿造的 NB「路径规划」页。真 NB 要登录，测不到；结构和按钮照 /yow-nb-dispatch 里验证过的脚本写：
 * Vue 3、OrderPanel 的几个 props、.el-collapse-item 列表、单子展开才加载、「查看路线」后号码晚一点才换、看完停在排单状态。
 * window.nb 给测试用：排线、圈区、派司机、刷新。
 */
window.startMock = ({ lines, zones, driverFormat }) => {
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
  const s = reactive({ on: {}, top: { YUL: true, YOW: true }, checked: [], session: false, who: '', dialog: '', region: null, tab: '司机' });
  const x = shallowReactive({ v: 0, map: new Map(), routes: all.map(l => ({ routeNo: l.no, orderCount: l.list.length, orders: [], virtualRoutes: [] })) });
  const drivers = new Map(), stored = new Set(all.flatMap(l => l.list.filter(o => !l.off.has(o.id)).map(o => o.id)));
  const wrap = id => (!id ? id : driverFormat === 'object' ? { driverId: 8123, driverNo: id, driverName: '某人' } : driverFormat === 'text' ? `某人(${id})` : driverFormat === 'internal' ? 8123 : Number(id));
  const b = (t, f) => h('button', { onClick: () => { window.clicks.push(t); f?.(); } }, t);
  const OrderPanel = defineComponent({
    name: 'OrderPanel', props: ['subBatchList', 'storedOrders', 'sortedCoordsMap', 'orderDriverMap', 'checkedOrderIds', 'v'], emits: ['toggleOrder'],
    render() {
      const item = (key, open, title, toggle, body) => h('div', { class: 'el-collapse-item', key }, [h('div', { class: ['el-collapse-item__header', open && 'is-active'], onClick: toggle }, [h('span', { class: 'el-checkbox' }), ` ${title}`]), open ? h('div', body()) : null]);
      return h('div', this.subBatchList.map(sb => { const k = sb.subBatchNo.slice(0, 3); return item(sb.subBatchNo, s.top[k], sb.subBatchNo, () => { s.top[k] = !s.top[k]; }, () => sb.routes.map(r => item(r.routeNo, s.on[r.routeNo], `${r.routeNo} 订单数: ${r.orderCount}`,
        () => { s.on[r.routeNo] = !s.on[r.routeNo]; const l = all.find(a => a.no === r.routeNo); if (l) setTimeout(() => { r.orders = l.list; }, 200); },
        () => [b('清除排单'), b('查看路线', () => { const l = all.find(a => a.no === r.routeNo); s.checked = l.list.filter(o => !l.off.has(o.id)).map(o => o.id); s.session = true; setTimeout(() => { x.map = new Map(l.list.filter(o => !l.off.has(o.id)).map(o => [o.id, o.stop])); x.v++; }, 350); })])));
      }));
    },
  });
  createApp({ render: () => h('div', [
    h('div', '批次 THIRD202612231200'),
    h('main', [h('div', [`已选：${s.checked.length} `, s.checked.length ? b('清空', () => { s.checked = []; }) : null, b('刷新'), b('重置'), b('分配司机', () => { s.dialog = '派单'; }), s.session ? b('结束排单并清空', () => { s.dialog = '清空'; }) : null]),
      s.region ? h('div', { class: 'region' }, ['区域顺序 ', ...s.region.rows.map(r => h('div', `${r.name} 改名 ${r.n} 单 号段 ${r.from}–${r.to}`)), h('div', '未分组 0 单'), b('应用区域排单', () => { s.region = null; })]) : null,
      h('div', { style: 'position:absolute;right:20px;top:60px;width:300px;max-height:640px;overflow:auto' }, [h('div', { onClick: () => { s.tab = '区域'; } }, '区域'),
        s.tab === '区域' ? h(OrderPanel, { subBatchList: [{ subBatchNo: 'YULSBT20261223001', routes: [{ routeNo: '55001', orderCount: 9, orders: [] }] }, { subBatchNo: 'YOWSBT20261223003', routes: x.routes }], storedOrders: stored, sortedCoordsMap: x.map, orderDriverMap: drivers, checkedOrderIds: s.checked, v: x.v, onToggleOrder: id => { s.checked = s.checked.includes(id) ? s.checked.filter(i => i !== id) : [...s.checked, id]; } }) : h('div', '司机面板')])]),
    s.dialog === '清空' ? h('div', { class: 'el-message-box' }, [b('确定清空', () => { s.dialog = ''; s.session = false; s.checked = []; })]) : null,
    s.dialog === '派单' ? h('div', { class: 'el-dialog' }, [`本次分配 ${s.checked.length} 单`, h('input', { placeholder: '司机号', value: s.who, onInput: e => { s.who = e.target.value; } }), b('确认派单', () => { s.checked.forEach(i => drivers.set(i, wrap(s.who.trim()))); s.dialog = ''; s.checked = []; s.who = ''; x.v++; })]) : null,
  ]) }).mount('#app');
  window.nb = {
    s, all,
    draw(no, named = true) { const l = all.find(a => a.no === no); let at = 1; s.region = { rows: l.counts.map((n, i) => { const r = { name: named ? `${no}-${i + 1}NB` : `区域 ${i + 1}`, n, from: at, to: at + n - 1 }; at += n; return r; }) }; },
    assign(no, from, to, id) { for (const o of all.find(a => a.no === no).list) if (o.stop + 1 >= from && o.stop + 1 <= to) drivers.set(o.id, wrap(id)); x.v++; },
  };
};
