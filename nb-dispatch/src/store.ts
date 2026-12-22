import { useEffect, useState } from 'react';
import { DEFAULT_DRIVERS, DEFAULT_MAPPING, type Driver, type Team } from './core/config';
import type { Order, RouteSetting } from './core/plan';

/**
 * 这个站和旧派单工具在同一个域名下，浏览器存储是共用的。
 * 所有键都用 nbd_ 开头，旧工具的 yow_ 键只读不写。
 */
const read = <T,>(s: Storage, key: string, fallback: T): T => {
  try { const v = s.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
};
export function useStored<T>(key: `nbd_${string}`, fallback: T, session = false) {
  const store = session ? sessionStorage : localStorage;
  const [v, set] = useState<T>(() => read(store, key, fallback));
  useEffect(() => { try { store.setItem(key, JSON.stringify(v)); } catch { /* 存不下就只留在内存 */ } }, [v]);
  return [v, set] as const;
}

export interface Today {
  settings: Record<string, RouteSetting>; off: string[]; done: string[]; date: string; batch: string;
}
export const tomorrow = () => {
  const d = new Date(); d.setDate(d.getDate() + 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const freshToday = (): Today => ({ settings: {}, off: [], done: [], date: tomorrow(), batch: '' });

export const useOrders = () => useStored<{ orders: Order[]; notes: string[]; source: string } | null>('nbd_orders', null, true);
export const useToday = () => useStored<Today>('nbd_today', freshToday());
export const useDrivers = () => useStored<Record<string, Driver>>('nbd_drivers', DEFAULT_DRIVERS);
export const useMapping = () => useStored<Record<string, string>>('nbd_mapping', DEFAULT_MAPPING);

const TEAMS = ['Company', 'Alain', 'Alawi', 'Kaneza', 'Parfait', 'Chris', 'Ammar'];
/** 从旧工具同步名册（只读）。Ammar 和 Nada 算 Ammar 的 DSP，不算公司司机 */
export function readOldRoster(current: Record<string, Driver>): Record<string, Driver> | null {
  const old = read<Record<string, { name: string; group: string; maxCapacity?: number }> | null>(localStorage, 'yow_dispatch_registry', null);
  if (!old || !Object.keys(old).length) return null;
  const out = { ...current };
  for (const [id, d] of Object.entries(old)) {
    const team = ['13456', '12572'].includes(id) ? 'Ammar' : TEAMS.includes(d.group) ? d.group : 'Unassigned';
    out[id] = { name: d.name || id, team: team as Team, ...(d.maxCapacity && { cap: d.maxCapacity }), ...(current[id]?.nbId && { nbId: current[id].nbId }) };
  }
  return out;
}
