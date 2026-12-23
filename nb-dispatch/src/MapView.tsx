import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { ROUTE_RINGS } from './core/config';
import { DEPOT, type LatLng, type Ring } from './core/geo';
import type { RoutePlan } from './core/plan';

export const COLORS = ['#1f77b4', '#e07a1f', '#2a9d5c', '#b8447f', '#7a5cc4', '#b59410', '#0f9aa8', '#c0392b'];

interface Props {
  routes: RoutePlan[]; focus: string | null; onPick: (r: string) => void;
  zones?: { rings: Ring[]; color: string; tag: string }[]; colorOf?: Map<string, string>; start?: LatLng; end?: LatLng; fitKey: string;
}

export default function MapView({ routes, focus, onPick, zones, colorOf, start, end, fitKey }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const layer = useRef<L.LayerGroup | null>(null);
  const pick = useRef(onPick); pick.current = onPick;

  useEffect(() => {
    const m = L.map(el.current!, { preferCanvas: true, zoomSnap: 0.5 }).setView([45.36, -75.72], 10);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; OpenStreetMap' }).addTo(m);
    layer.current = L.layerGroup().addTo(m);
    map.current = m;
    const ro = new ResizeObserver(() => m.invalidateSize());
    ro.observe(el.current!);
    return () => { ro.disconnect(); m.remove(); };
  }, []);

  useEffect(() => {
    const g = layer.current!; g.clearLayers();
    const shown = focus ? routes.filter(r => r.route === focus) : routes;
    for (const r of shown) {
      for (const ring of ROUTE_RINGS[r.route]) {
        const p = L.polygon(ring.map(([x, y]) => [y, x] as LatLng), { color: '#26404a', weight: focus ? 2 : 1.2, fillOpacity: focus ? 0 : 0.04, dashArray: focus ? '5 5' : undefined, interactive: !focus });
        if (!focus) p.on('click', () => pick.current(r.route)).bindTooltip(`${r.route} ${r.name} · ${r.orders.length} 单`, { sticky: true });
        p.addTo(g);
      }
      for (const s of r.subs) for (const o of s.orders) {
        L.circleMarker([o.lat, o.lng], {
          radius: focus ? 4.5 : 2.2, weight: focus ? 1 : 0, color: '#fff', fillColor: s.held ? '#8b979c' : colorOf?.get(s.key) ?? COLORS[s.index % COLORS.length],
          fillOpacity: s.held ? 0.45 : 0.9, interactive: false,
        }).addTo(g);
      }
    }
    zones?.forEach(({ rings, color, tag }) => {
      for (const ring of rings) L.polygon(ring.map(([x, y]) => [y, x] as LatLng), { color, weight: 3.5, fillColor: color, fillOpacity: 0.12, interactive: false }).addTo(g);
      const big = [...rings].sort((a, b) => b.length - a.length)[0];
      if (big) L.marker(L.polygon(big.map(([x, y]) => [y, x] as LatLng)).getBounds().getCenter(), { interactive: false, icon: L.divIcon({ className: 'zone', html: `<b style="background:${color}">${tag}</b>`, iconSize: [0, 0] }) }).addTo(g);
    });
    const flag = (p: LatLng, t: string, c: string) => L.marker(p, { interactive: false, icon: L.divIcon({ className: `flag ${c}`, html: t, iconSize: [22, 22], iconAnchor: [11, 11] }) }).addTo(g);
    if (start) flag(start, '起', 'go');
    if (end) flag(end, '终', 'stop');
    L.marker(DEPOT, { icon: L.divIcon({ className: 'flag depot', html: '仓', iconSize: [22, 22], iconAnchor: [11, 11] }) }).bindTooltip('1400 Ages Dr').addTo(g);
  }, [routes, focus, zones, colorOf, start, end]);

  useEffect(() => {
    const pts: LatLng[] = focus ? ROUTE_RINGS[focus].flat().map(([x, y]) => [y, x]) : [[45.2, -76.0], [45.55, -75.4]];
    map.current!.fitBounds(L.latLngBounds(pts), { padding: [36, 36], maxZoom: 15, animate: false });
  }, [fitKey]);

  return <div ref={el} className="map" role="region" aria-label="线路地图" />;
}
