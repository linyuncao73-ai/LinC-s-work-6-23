import { RouteData, BatchInfo, DriverRegistry, EbinderData, rowsWithoutNames, withoutNames } from "../types";
import { encryptJson, decryptJson, isEncryptedPayload } from "./snapshotCrypto";

// Filled in once the team's Supabase project details are provided.
// The publishable (anon) key is safe to ship in frontend code when RLS is on.
const SUPABASE_URL = 'https://cwsgulevgcwgcerudnjr.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImN3c2d1bGV2Z2N3Z2NlcnVkbmpyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODExNDQ2NjgsImV4cCI6MjA5NjcyMDY2OH0.O3a0tZF1Y2ikuoNUoyNIS1_qTbw__5MCHmzNuT9L4Do';

const SNAPSHOT_ID = 'nb-main';

export interface DispatchSnapshot {
  routes: RouteData[];
  batchInfo: BatchInfo;
  registry: DriverRegistry;
  ebinderData: EbinderData | null;
  ebinderManualOverrides: Record<string, boolean>;
  deletedDriverIds?: string[];
  savedAt: string;
}

// 新旧网站同一个域名，本机存储要分开。没单独设过口令时读旧网站的，只读不写
const PASSCODE_KEY = 'nb_team_passcode';

export function getTeamPasscode(): string {
  try { return localStorage.getItem(PASSCODE_KEY) ?? localStorage.getItem('team_passcode') ?? ''; } catch { return ''; }
}

export function setTeamPasscode(code: string): void {
  try {
    const trimmed = code.trim();
    if (trimmed) localStorage.setItem(PASSCODE_KEY, trimmed);
    else localStorage.setItem(PASSCODE_KEY, '');
  } catch { /* non-fatal */ }
}

function getConfig(): { url: string; key: string } {
  // localStorage override lets us configure without a redeploy
  try {
    const saved = localStorage.getItem('supabase_config');
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed.url && parsed.key) return { url: parsed.url, key: parsed.key };
    }
  } catch { /* fall through to constants */ }
  if (SUPABASE_URL && SUPABASE_ANON_KEY) return { url: SUPABASE_URL, key: SUPABASE_ANON_KEY };
  throw new Error('云同步还未配置。请联系管理员设置 Supabase 项目信息。');
}

export async function saveSnapshot(data: DispatchSnapshot): Promise<void> {
  const { url, key } = getConfig();
  const passcode = getTeamPasscode();
  const body = passcode ? await encryptJson(data, passcode) : { ...data, registry: withoutNames(data.registry), routes: rowsWithoutNames(data.routes) };
  const res = await fetch(`${url}/rest/v1/dispatch_snapshots`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: SNAPSHOT_ID, data: body, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`保存失败（HTTP ${res.status}）。${text.slice(0, 200)}`);
  }
}

/** Cheap check of the cloud snapshot's last-saved time (no data payload). */
export async function fetchCloudUpdatedAt(): Promise<string | null> {
  const { url, key } = getConfig();
  const res = await fetch(
    `${url}/rest/v1/dispatch_snapshots?id=eq.${SNAPSHOT_ID}&select=updated_at`,
    { headers: { 'apikey': key, 'Authorization': `Bearer ${key}` } }
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) && rows.length > 0 ? rows[0].updated_at : null;
}

async function loadRowById(id: string): Promise<{ data: any; updatedAt: string } | null> {
  const { url, key } = getConfig();
  const res = await fetch(
    `${url}/rest/v1/dispatch_snapshots?id=eq.${id}&select=data,updated_at`,
    { headers: { 'apikey': key, 'Authorization': `Bearer ${key}` } }
  );
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`加载失败（HTTP ${res.status}）。${text.slice(0, 200)}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let data = rows[0].data;
  if (isEncryptedPayload(data)) {
    const passcode = getTeamPasscode();
    if (!passcode) throw new Error('云端数据已加密。请先在右上角设置里填入团队口令（需与保存者一致）。');
    data = await decryptJson(data, passcode);
  }
  return { data, updatedAt: rows[0].updated_at };
}

export async function loadSnapshot(): Promise<{ data: DispatchSnapshot; updatedAt: string } | null> {
  return loadRowById(SNAPSHOT_ID);
}

// ---- Daily archives: one row per dispatch date so past schedules stay
// ---- recoverable for audits and rollbacks.

/** "07/10/2026" → "nb-day-2026-07-10" (sortable, one row per dispatch day) */
export function archiveIdFromBatchDate(batchDate: string): string | null {
  const parts = String(batchDate).split('/').map(Number);
  if (parts.length !== 3 || parts.some(isNaN)) return null;
  const [m, d, y] = parts;
  return `nb-day-${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export async function saveArchive(data: DispatchSnapshot, batchDate: string): Promise<void> {
  const id = archiveIdFromBatchDate(batchDate);
  if (!id) return;
  const { url, key } = getConfig();
  const passcode = getTeamPasscode();
  const body = passcode ? await encryptJson(data, passcode) : { ...data, registry: withoutNames(data.registry), routes: rowsWithoutNames(data.routes) };
  const res = await fetch(`${url}/rest/v1/dispatch_snapshots`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id, data: body, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`历史存档失败（HTTP ${res.status}）`);
}

export interface ArchiveEntry { id: string; dateLabel: string; updatedAt: string }

export async function listArchives(): Promise<ArchiveEntry[]> {
  const { url, key } = getConfig();
  const res = await fetch(
    `${url}/rest/v1/dispatch_snapshots?id=like.nb-day-*&select=id,updated_at&order=id.desc&limit=60`,
    { headers: { 'apikey': key, 'Authorization': `Bearer ${key}` } }
  ).catch(() => null);
  if (!res || !res.ok) return [];
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows)) return [];
  return rows
    .filter((r: any) => typeof r.id === 'string' && r.id.startsWith('nb-day-'))
    .map((r: any) => ({
      id: r.id,
      dateLabel: r.id.slice('nb-day-'.length), // YYYY-MM-DD
      updatedAt: r.updated_at || '',
    }));
}

export async function loadArchive(id: string): Promise<DispatchSnapshot | null> {
  const row = await loadRowById(id);
  return row ? (row.data as DispatchSnapshot) : null;
}

// ---- Roster row: the driver registry has its own cloud row so it syncs
// ---- independently of the daily dispatch snapshot.

const ROSTER_ID = 'nb-roster';
/** 旧网站的名册。新网站还没存过自己的名册时拿它当起点，只读 */
const OLD_ROSTER_ID = 'yow-roster';

export interface RosterPayload {
  registry: DriverRegistry;
  deletedDriverIds: string[];
  /** Broker team → WhatsApp group invite link */
  teamContacts?: Record<string, string>;
  savedAt: string;
}

export async function saveRoster(payload: RosterPayload): Promise<void> {
  const { url, key } = getConfig();
  const passcode = getTeamPasscode();
  const body = passcode ? await encryptJson(payload, passcode) : payload;
  const res = await fetch(`${url}/rest/v1/dispatch_snapshots`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: ROSTER_ID, data: body, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`名册上传失败（HTTP ${res.status}）。${text.slice(0, 200)}`);
  }
}

// ---- Pending (temp) drivers: their own row, separate from the approved
// ---- roster, so provisional additions sync automatically and can be
// ---- reviewed/approved in one place.

const PENDING_ID = 'nb-pending';

export async function savePending(pending: DriverRegistry, deletedIds: string[] = []): Promise<void> {
  const { url, key } = getConfig();
  const passcode = getTeamPasscode();
  // "deleted" are tombstones: temp drivers removed on one machine must be
  // removed everywhere, or another machine's copy re-uploads them forever.
  const payload = { pending: passcode ? pending : withoutNames(pending), deleted: deletedIds, savedAt: new Date().toISOString() };
  const body = passcode ? await encryptJson(payload, passcode) : payload;
  const res = await fetch(`${url}/rest/v1/dispatch_snapshots`, {
    method: 'POST',
    headers: {
      'apikey': key,
      'Authorization': `Bearer ${key}`,
      'Content-Type': 'application/json',
      'Prefer': 'resolution=merge-duplicates',
    },
    body: JSON.stringify({ id: PENDING_ID, data: body, updated_at: new Date().toISOString() }),
  });
  if (!res.ok) throw new Error(`临时司机同步失败（HTTP ${res.status}）`);
}

export async function loadPending(): Promise<{ pending: DriverRegistry; deleted: string[] } | null> {
  const { url, key } = getConfig();
  const res = await fetch(
    `${url}/rest/v1/dispatch_snapshots?id=eq.${PENDING_ID}&select=data`,
    { headers: { 'apikey': key, 'Authorization': `Bearer ${key}` } }
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let data = rows[0].data;
  if (isEncryptedPayload(data)) {
    const passcode = getTeamPasscode();
    if (!passcode) return null;
    data = await decryptJson(data, passcode);
  }
  if (!data || typeof data.pending !== 'object') return null;
  return {
    pending: data.pending as DriverRegistry,
    deleted: Array.isArray(data.deleted) ? data.deleted.map(String) : [],
  };
}

export async function loadRoster(): Promise<{ data: RosterPayload; updatedAt: string } | null> {
  return (await loadRosterRow(ROSTER_ID)) ?? loadRosterRow(OLD_ROSTER_ID);
}

async function loadRosterRow(id: string): Promise<{ data: RosterPayload; updatedAt: string } | null> {
  const { url, key } = getConfig();
  const res = await fetch(
    `${url}/rest/v1/dispatch_snapshots?id=eq.${id}&select=data,updated_at`,
    { headers: { 'apikey': key, 'Authorization': `Bearer ${key}` } }
  );
  if (!res.ok) return null;
  const rows = await res.json().catch(() => []);
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let data = rows[0].data;
  if (isEncryptedPayload(data)) {
    const passcode = getTeamPasscode();
    if (!passcode) return null; // can't decrypt yet — keep local roster
    data = await decryptJson(data, passcode);
  }
  if (!data || typeof data.registry !== 'object') return null;
  return { data, updatedAt: rows[0].updated_at };
}
