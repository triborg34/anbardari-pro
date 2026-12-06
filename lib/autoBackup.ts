import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { one, getDb, DB_FILE } from './db';
import { loadConfig } from './serverConfig';

const BACKUP_DIR = path.join(process.cwd(), 'backup');
let lastCheck = 0;

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** اگر پشتیبان خودکار فعال باشد و موعدش رسیده باشد، یک پشتیبان می‌سازد. */
export function ensureAutoBackup() {
  const now = Date.now();
  if (now - lastCheck < 60_000) return;
  lastCheck = now;
  try {
    const cfg = loadConfig();
    const hours = Number(cfg.autoBackupHours || 0);
    if (!hours || hours <= 0) return;
    if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const last = one<any>("SELECT created_at FROM backups WHERE action = 'backup' ORDER BY id DESC LIMIT 1");
    const lastTs = last ? new Date(last.created_at).getTime() : 0;
    if (now - lastTs < hours * 3600_000) return;
    const db = getDb();
    db.pragma('wal_checkpoint(TRUNCATE)');
    const name = `EasyInventory_${stamp()}_A_auto.zip`;
    const zip = new AdmZip();
    zip.addLocalFile(DB_FILE, '', 'InventoryDB.db');
    zip.writeZip(path.join(BACKUP_DIR, name));
    const size = fs.statSync(path.join(BACKUP_DIR, name)).size;
    getDb()
      .prepare("INSERT INTO backups (file, kind, action, size, user, created_at) VALUES (?,?,?,?,?,?)")
      .run(name, 'auto', 'backup', size, 'system', new Date().toISOString());
  } catch {
    /* پشتیبان خودکار نباید درخواست کاربر را متوقف کند */
  }
}
