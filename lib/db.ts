import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';

const DATA_DIR = process.env.ANB_DATA_DIR || path.join(process.cwd(), 'data');
export const DB_FILE = path.join(DATA_DIR, 'inventory.db');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT UNIQUE NOT NULL,
  full_name TEXT,
  password_hash TEXT NOT NULL,
  is_admin INTEGER NOT NULL DEFAULT 0,
  permissions TEXT NOT NULL DEFAULT '[]',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER, username TEXT, action TEXT, module TEXT, detail TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT);

CREATE TABLE IF NOT EXISTS person_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS persons (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT, name TEXT NOT NULL, group_id INTEGER,
  phone TEXT, mobile TEXT, email TEXT, address TEXT, national_id TEXT, note TEXT,
  suspended INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS warehouses (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT,
  address TEXT, phone TEXT, active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS units (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS product_groups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, code TEXT
);
CREATE TABLE IF NOT EXISTS product_subgroups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, group_id INTEGER NOT NULL, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subgroup_id INTEGER, name TEXT NOT NULL, code TEXT, serial TEXT, barcode TEXT,
  unit_id INTEGER, min_qty REAL DEFAULT 0, max_qty REAL DEFAULT 0, price REAL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS warehouse_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL, product_id INTEGER NOT NULL,
  initial_qty REAL NOT NULL DEFAULT 0, min_qty REAL NOT NULL DEFAULT 0,
  max_qty REAL NOT NULL DEFAULT 0, location TEXT,
  UNIQUE (warehouse_id, product_id)
);

CREATE TABLE IF NOT EXISTS formulas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL, name TEXT NOT NULL, product_id INTEGER, qty REAL DEFAULT 1, note TEXT
);
CREATE TABLE IF NOT EXISTS formula_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, formula_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL, qty REAL NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  type TEXT NOT NULL, number TEXT, date TEXT NOT NULL,
  person_id INTEGER, warehouse_id INTEGER, warehouse2_id INTEGER,
  raw_warehouse_id INTEGER, product_warehouse_id INTEGER, formula_id INTEGER,
  note TEXT, user_id INTEGER, created_at TEXT NOT NULL,
  converted_from INTEGER
);
CREATE TABLE IF NOT EXISTS document_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT, document_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL, qty REAL NOT NULL, price REAL DEFAULT 0, note TEXT
);

CREATE TABLE IF NOT EXISTS movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT, document_id INTEGER, type TEXT, number TEXT,
  date TEXT, product_id INTEGER, warehouse_id INTEGER,
  qty_in REAL DEFAULT 0, qty_out REAL DEFAULT 0, person_id INTEGER, note TEXT
);

CREATE TABLE IF NOT EXISTS reminders (
  id INTEGER PRIMARY KEY AUTOINCREMENT, title TEXT NOT NULL, date TEXT,
  done INTEGER DEFAULT 0, note TEXT
);

CREATE TABLE IF NOT EXISTS backups (
  id INTEGER PRIMARY KEY AUTOINCREMENT, file TEXT, kind TEXT, action TEXT,
  size INTEGER, user TEXT, created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_mov_prod ON movements(product_id, date);
CREATE INDEX IF NOT EXISTS idx_mov_wh ON movements(warehouse_id, date);
CREATE INDEX IF NOT EXISTS idx_doc_type ON documents(type, date);
CREATE INDEX IF NOT EXISTS idx_dit_doc ON document_items(document_id);
`;

const DEFAULT_SETTINGS: Record<string, string> = {
  company_name: 'شرکت نمونه پارس',
  company_phone: '021-00000000',
  company_address: 'تهران، خیابان آزادی، پلاک ۱',
  company_logo: '',
  seller_name: '',
  postal_code: '',
  national_id: '',
  economic_code: '',
  set_title: 'مجموعه انبارداری',
  show_persian_numbers: '1',
  show_persian_dates: '1',
  round_numbers: '3',
  print_paper: 'A4',
  print_logo_size: '64',
  print_font_size: '12',
  print_thermal_width: '80',
  print_thermal_font: '10',
  print_show_group: '1',
  print_show_subgroup: '1',
  print_show_serial: '0',
  print_show_code: '1',
  print_show_signatures: '1',
  print_show_background: '1',
  print_footer: 'با تشکر از همکاری شما — این سند به صورت سیستمی صادر شده است.',
  border_style: 'solid',
  border_color: '#cbd5e1',
  bg_color: '#ffffff',
  theme_color: '#2563eb',
  theme_dark: '0',
  show_search: '1',
  font_family: 'Vazirmatn',
  toolbar_size: 'large',
  network_mode: 'server',
  network_db_path: '',
  num_pattern_receipt: 'R[N4]',
  num_pattern_issue: 'I[N4]',
  num_pattern_return_in: 'RI[N4]',
  num_pattern_return_out: 'RO[N4]',
  num_pattern_transfer: 'T[N4]',
  num_pattern_production: 'P[N4]',
  num_pattern_decomposition: 'D[N4]',
  num_pattern_purchase_request: 'PR[N4]',
  num_reset: 'year',
  sms_enabled: '0',
  sms_provider: '',
  sms_sender: '',
  sms_username: '',
  auto_backup_hours: '0',
};

function seed(db: Database.Database) {
  const now = new Date().toISOString();
  const count = (db.prepare('SELECT COUNT(*) c FROM users').get() as any).c;
  if (count === 0) {
    db.prepare(
      `INSERT INTO users (username, full_name, password_hash, is_admin, permissions, active, created_at)
       VALUES (?,?,?,?,?,1,?)`
    ).run('admin', 'مدیر سیستم', bcrypt.hashSync('admin', 10), 1, '[]', now);
  }
  const ins = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?,?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) ins.run(k, v);

  const unitCount = (db.prepare('SELECT COUNT(*) c FROM units').get() as any).c;
  if (unitCount === 0) {
    for (const u of ['عدد', 'کیلوگرم', 'بسته', 'متر', 'لیتر', 'کارتن']) {
      db.prepare('INSERT INTO units (name) VALUES (?)').run(u);
    }
  }
  const whCount = (db.prepare('SELECT COUNT(*) c FROM warehouses').get() as any).c;
  if (whCount === 0) {
    db.prepare('INSERT INTO warehouses (name, code, active) VALUES (?,?,1)').run('انبار مرکزی', 'W1');
    db.prepare('INSERT INTO warehouses (name, code, active) VALUES (?,?,1)').run('انبار فروشگاه', 'W2');
  }
  const pgCount = (db.prepare('SELECT COUNT(*) c FROM person_groups').get() as any).c;
  if (pgCount === 0) {
    for (const g of ['مشتریان', 'تامین کنندگان', 'همکاران']) {
      db.prepare('INSERT INTO person_groups (name) VALUES (?)').run(g);
    }
  }
}

let cached: Database.Database | null = null;

export function getDb(): Database.Database {
  if (cached) return cached;
  const g = globalThis as any;
  if (g.__anb_db) {
    cached = g.__anb_db;
    return cached;
  }
  const db = new Database(DB_FILE);
  db.exec(SCHEMA);
  seed(db);
  g.__anb_db = db;
  cached = db;
  return db;
}

export function closeDb() {
  const g = globalThis as any;
  try {
    if (cached) cached.close();
    if (g.__anb_db) g.__anb_db.close();
  } catch {
    /* ignore */
  }
  cached = null;
  g.__anb_db = null;
}

export function all<T = any>(sql: string, ...params: any[]): T[] {
  return getDb().prepare(sql).all(...params) as T[];
}

export function one<T = any>(sql: string, ...params: any[]): T | undefined {
  return getDb().prepare(sql).get(...params) as T | undefined;
}

export function run(sql: string, ...params: any[]) {
  return getDb().prepare(sql).run(...params);
}

export function tx<T>(fn: () => T): T {
  const db = getDb();
  return db.transaction(fn)();
}
