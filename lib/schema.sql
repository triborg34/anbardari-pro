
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
  theme_mode TEXT NOT NULL DEFAULT 'light',   -- 'light' | 'dark'
  theme_color TEXT NOT NULL DEFAULT '',       -- رنگ دلخواه کاربر (خالی = رنگ پیش‌فرض سیستم)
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
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  group_id INTEGER NOT NULL,          -- گروه والد (همیشه پر است، حتی برای زیرِ زیرگروه)
  parent_id INTEGER,                  -- زیرگروه والد؛ NULL = زیرگروه سطح اول گروه
  name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subgroup_id INTEGER, name TEXT NOT NULL, code TEXT, serial TEXT, barcode TEXT,
  unit_id INTEGER, min_qty REAL DEFAULT 0, max_qty REAL DEFAULT 0, price REAL DEFAULT 0,
  has_price INTEGER NOT NULL DEFAULT 0, description TEXT, sort_order INTEGER NOT NULL DEFAULT 0,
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
  converted_from INTEGER,
  edited_at TEXT, edited_by TEXT      -- آخرین ویرایش سند (چه کسی و چه زمانی)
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

-- ───────────────────────── پیش فاکتور (پیش‌فاکتور فروش) ─────────────────────────
CREATE TABLE IF NOT EXISTS proformas (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  number TEXT, date TEXT NOT NULL, valid_until TEXT,
  person_id INTEGER,
  buyer_name TEXT, buyer_economic_code TEXT, buyer_national_id TEXT,
  buyer_phone TEXT, buyer_mobile TEXT, buyer_address TEXT,
  seller_name TEXT, seller_economic_code TEXT, seller_national_id TEXT,
  seller_phone TEXT, seller_address TEXT,
  discount REAL NOT NULL DEFAULT 0,      -- تخفیف کل (مبلغ)
  tax_rate REAL NOT NULL DEFAULT 0,      -- درصد مالیات و عوارض پیش‌فرض
  payment_terms TEXT DEFAULT 'نقدی',
  note TEXT,
  status TEXT NOT NULL DEFAULT 'draft',  -- draft | sent | accepted | rejected | invoiced
  signature_user_id INTEGER,             -- کاربری که مهر و امضایش چاپ می‌شود
  show_signature INTEGER NOT NULL DEFAULT 1,
  has_discount INTEGER NOT NULL DEFAULT 1, -- ستون تخفیف در چاپ نمایش داده شود؟
  user_id INTEGER, created_at TEXT NOT NULL, updated_at TEXT
);
CREATE TABLE IF NOT EXISTS proforma_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  proforma_id INTEGER NOT NULL,
  product_id INTEGER,
  code TEXT, name TEXT NOT NULL, description TEXT, unit_name TEXT,
  qty REAL NOT NULL DEFAULT 1, price REAL NOT NULL DEFAULT 0,
  discount REAL NOT NULL DEFAULT 0, tax_rate REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_pf_date ON proformas(date);
CREATE INDEX IF NOT EXISTS idx_pfi_pf ON proforma_items(proforma_id);

-- مهر و امضای هر کاربر (تصویر base64) برای چاپ روی پیش فاکتور
CREATE TABLE IF NOT EXISTS user_signatures (
  user_id INTEGER PRIMARY KEY,
  signature TEXT,   -- تصویر امضا
  stamp TEXT,       -- تصویر مهر
  title TEXT,       -- سمت / عنوان
  updated_at TEXT
);
