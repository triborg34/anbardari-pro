import { all, one, run } from './db';

export function getSettings(): Record<string, string> {
  const rows = all<{ key: string; value: string }>('SELECT key, value FROM settings');
  const out: Record<string, string> = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function setSettings(patch: Record<string, any>) {
  const st = getDbSafe();
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue;
    st.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
      k,
      typeof v === 'string' ? v : JSON.stringify(v)
    );
  }
}

function getDbSafe() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { getDb } = require('./db');
  return getDb();
}

export function getSetting(key: string, fallback = ''): string {
  const row = one<{ value: string }>('SELECT value FROM settings WHERE key = ?', key);
  return row?.value ?? fallback;
}

export function boolSetting(key: string, fallback = false): boolean {
  const v = getSetting(key, fallback ? '1' : '0');
  return v === '1' || v === 'true';
}

export function logBackup(action: string, file: string, kind: string, size: number, user: string) {
  run(
    'INSERT INTO backups (file, kind, action, size, user, created_at) VALUES (?,?,?,?,?,?)',
    file,
    kind,
    action,
    size,
    user,
    new Date().toISOString()
  );
}
