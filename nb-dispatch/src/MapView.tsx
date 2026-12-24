import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ROUTE_RINGS } from './core/config';
import { DEPOT, type LatLng, type Ring } from './core/geo';
import { t } from './i18n';

export const COLORS = ['#2563eb', '#dc2626', '#16a34a', '#c026d3', '#d97706', '#0891b2', '#7c3aed', '#475569'];
interface Props { base: string; zones: { rings: Ring[]; color: string; tag: string }[]; start?: LatLng; end?: LatLng }

/** 一条线原来的分区长什么样，和 NB 地图上的颜色对着看 */
export default function MapView({ base, zones, start, end }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  useEffect(() => {
    const m = L.map(el.current!, { zoomSnap: 0.5, scrollWheelZoom: false }).setView([45.36, -75.72], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); m.remove(); };
  }, []);
  useEffect(() => {
    const g = layer.current!; g.clearLayers();
    const ll = (r: Ring) => r.map(([x, y]) => [y, x] as LatLng);
    for (const r of ROUTE_RINGS[base] ?? []) L.polygon(ll(r), { color: '#334155', weight: 1.5, fillOpacity: 0, dashArray: '5 5', interactive: false }).addTo(g);
    for (const { rings, color, tag } of zones) {
      for (const r of rings) L.polygon(ll(r), { color, weight: 2.5, fillColor: color, fillOpacity: 0.16, interactive: false }).addTo(g);
      const big = [...rings].sort((a, b) => b.length - a.length)[0];
      if (big) {
        const b = document.createElement('b'); b.textContent = tag; b.style.background = color;
        L.marker(L.polygon(ll(big)).getBounds().getCenter(), { interactive: false, icon: L.divIcon({ className: 'zone-tag', html: b, iconSize: [0, 0] }) }).addTo(g);
      }
    }
    const flag = (p: LatLng, t: string, c: string) => L.marker(p, { interactive: false, icon: L.divIcon({ className: `map-flag ${c}`, html: t, iconSize: [24, 24] }) }).addTo(g);
    flag(DEPOT, t('仓', 'W'), 'depot');
    if (start) flag(start, t('起', 'S'), 'go');
    if (end) flag(end, t('终', 'E'), 'stop');
    const pts = (ROUTE_RINGS[base] ?? []).flatMap(ll);
    if (pts.length) map.current!.fitBounds(L.latLngBounds(pts), { padding: [24, 24], animate: false });
  }, [base, zones, start, end]);
  return <div ref={el} className="h-80 rounded-2xl overflow-hidden border border-slate-200 z-0" role="region" aria-label={t('这条线的分区图', 'Zone map of this line')} />;
}
