import { DEFAULT_SPLITS, ROUTES, ROUTE_NAMES, SUB_NAMES, TEMPLATES, type Driver } from './config';
import { coord, lineEnds, zoneName, type Plan } from './plan';

export interface Preset { key: string; route: string; name: string; driverId: string; start: string; end: string }

/** NB「批量规划 → 预设模板」要填的内容，一条子线一行 */
export function presets(mapping: Record<string, string>): Preset[] {
  return ROUTES.flatMap(r => {
    const k = DEFAULT_SPLITS[r];
    return TEMPLATES[`${r}-${k}`].map((t, i) => {
      const key = `${r}-${k}-${i + 1}`;
      return { key, route: `${r}-${i + 1}`, name: `${r.slice(3)}-${i + 1} ${SUB_NAMES[key] ?? ROUTE_NAMES[r]}`, driverId: mapping[key] ?? '', start: coord(t.start), end: coord(t.end) };
    });
  });
}

const csv = (rows: (string | number)[][]) =>
  '\ufeff' + rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(',')).join('\n');

export const presetsCsv = (mapping: Record<string, string>, drivers: Record<string, Driver>) =>
  csv([['模板名称', '应用口岸', '路线号', 'Uni司机号', '司机', 'NB司机', '起始点', '结束点'],
    ...presets(mapping).map(p => [p.name, 'YOW', p.route, p.driverId, drivers[p.driverId]?.name ?? '', drivers[p.driverId]?.nbId ?? '', p.start, p.end])]);

/** 给 NB 建路线号用：每个子区一个多边形 */
export const subZonesGeojson = () => JSON.stringify({
  type: 'FeatureCollection',
  features: ROUTES.flatMap(r => {
    const k = DEFAULT_SPLITS[r];
    return TEMPLATES[`${r}-${k}`].map((t, i) => ({
      type: 'Feature',
      properties: { route_id: `${r}-${i + 1}`, parent: r, name: SUB_NAMES[`${r}-${k}-${i + 1}`] ?? '' },
      geometry: { type: 'MultiPolygon', coordinates: t.rings.map(ring => [ring]) },
    }));
  }),
});

export const runCsv = (plan: Plan, drivers: Record<string, Driver>) =>
  csv([['路线号', '起点', '终点', '区域名', '怎么圈', '单量', '司机号', '司机', 'NB司机'],
    ...plan.routes.flatMap(r => r.units.map((u, i) => {
      const { start, end } = lineEnds(r.route);
      const how = r.units.length === 1 && r.lassos === 0 ? '整条线' : r.lassos === 0 ? '自动划分' : i < r.lassos ? `第${i + 1}笔` : '未分组新建';
      return [r.route, coord(start), coord(end), zoneName(u, drivers), how, u.orders.length, u.driverId, drivers[u.driverId]?.name ?? '', drivers[u.driverId]?.nbId ?? ''];
    }))]);
