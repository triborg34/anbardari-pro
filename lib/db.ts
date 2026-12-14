import type Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import bcrypt from 'bcryptjs';
import { openDatabase } from './sqlite';
import type { Driver } from './sqlite';

const DATA_DIR = process.env.ANB_DATA_DIR || path.join(process.cwd(), 'data');
export const DB_FILE = path.join(DATA_DIR, 'inventory.db');
export function dbDriver(): Driver | string {
  try {
    return (getDb() as any).driver || 'better-sqlite3';
  } catch {
    return 'unknown';
  }
}

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const SCHEMA = fs.readFileSync(path.join(process.cwd(), 'lib', 'schema.sql'), 'utf8');

const DEFAULT_SETTINGS: Record<string, string> = {
  company_name: 'شرکت نمونه پارس',
  company_phone: '021-00000000',
  company_mobile: '',
  company_address: 'تهران، خیابان آزادی، پلاک ۱',
  company_logo: '',
  // ── صفحهٔ ورود (قابل تعویض) ──
  login_logo: '',          // لوگوی صفحهٔ ورود (خای = company_logo)
  login_bg: '',            // تصویر پس‌زمینهٔ صفحهٔ ورود (blur می‌شود)
  login_bg_blur: '10',     // میزان بلور پس‌زمینه (px)
  login_bg_overlay: '0.55',// تیرگی لایهٔ روی تصویر (۰ تا ۱)
  login_title: '',         // عنوان روی کارت ورود (خای = set_title)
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
  print_show_description: '1',
  print_show_signatures: '1',
  print_show_background: '1',
  print_footer: 'با تشکر از همکاری شما — این سند به صورت سیستمی صادر شده است.',
  border_style: 'solid',
  border_color: '#cbd5e1',
  bg_color: '#ffffff',
  theme_color: '#2563eb',
  theme_dark: '0',
  show_search: '1',
  // سند تولید: «one» = یک انبار برای همهٔ سند، «two» = انبار محصول و انبار مواد اولیه جدا
  production_warehouse_mode: 'one',
  // بارکدخوان USB (HID): فعال بودن + آستانهٔ تشخیص اسکن
  scan_enabled: '1',
  scan_min_len: '4',
  scan_max_gap: '90',
  scan_auto_flush: '0',
  // الگوی کد خودکار «گروه کالا»؛ [N3] = شماره ترتیبی ۳ رقمی → 001, 002, …
  group_code_pattern: '[N3]',
  group_code_auto: '1',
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
  // ── پیش فاکتور ──
  num_pattern_proforma: 'PF[N4]',
  proforma_title: 'پیش فاکتور فروش',
  proforma_tax_rate: '9',
  proforma_payment_terms: 'نقدی',
  proforma_valid_days: '7',
  proforma_footer: 'این فاکتور تا تاریخ {valid_until} معتبر است و پس از تأیید خریدار قابل تبدیل به فاکتور رسمی می‌باشد.',
  proforma_show_signatures: '1',
  proforma_currency: 'ریال',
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

/**
 * مهاجرت‌های سبک و idempotent (بدون حذف داده).
 * schema.sql با CREATE TABLE IF NOT EXISTS فقط جدول‌های جدید را می‌سازد؛
 * ستون‌های اضافه‌شده به جدول‌های موجود باید با ALTER TABLE اضافه شوند.
 */
function migrate(db: Database.Database) {
  const columns = (db.prepare('PRAGMA table_info(products)').all() as any[]).map((c) => String(c.name));
  const missing: string[] = [];
  const add = (name: string, ddl: string) => {
    if (columns.includes(name)) return;
    db.exec(`ALTER TABLE products ADD COLUMN ${ddl}`);
    missing.push(name);
  };

  // ۱) قیمت اختیاری کالا
  add('has_price', 'has_price INTEGER NOT NULL DEFAULT 0');
  // ۲) شرح کالا (جدا از شرح فنی/سریال)
  add('description', 'description TEXT');
  // ۳) ترتیب دستی ردیف‌ها (Drag & Drop)
  add('sort_order', 'sort_order INTEGER NOT NULL DEFAULT 0');

  // کالاهای قدیمی که قیمت دارند، «دارای قیمت» علامت می‌خورند
  db.exec('UPDATE products SET has_price = 1 WHERE has_price = 0 AND price > 0');
  // ترتیب اولیه برای داده‌های قبلی (بر اساس شناسه)
  db.exec('UPDATE products SET sort_order = id WHERE sort_order = 0');
  if (missing.length) console.log('[db] migrated products columns:', missing.join(', '));

  // ── پیش فاکتور: شماره همراه خریدار + گزینه «تخفیف دارد» ──
  const pfCols = (db.prepare('PRAGMA table_info(proformas)').all() as any[]).map((c) => String(c.name));
  const addPf = (name: string, ddl: string) => {
    if (pfCols.includes(name)) return;
    db.exec(`ALTER TABLE proformas ADD COLUMN ${ddl}`);
  };
  addPf('buyer_mobile', 'buyer_mobile TEXT');
  addPf('has_discount', 'has_discount INTEGER NOT NULL DEFAULT 1');

  // ── زیرگروه‌های تودرتو: هر زیرگروه می‌تواند زیرگروه داشته باشد ──
  const sgCols = (db.prepare('PRAGMA table_info(product_subgroups)').all() as any[]).map((c) => String(c.name));
  if (!sgCols.includes('parent_id')) {
    db.exec('ALTER TABLE product_subgroups ADD COLUMN parent_id INTEGER');
    console.log('[db] added product_subgroups.parent_id');
  }
  db.exec('CREATE INDEX IF NOT EXISTS idx_psg_group ON product_subgroups(group_id)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_psg_parent ON product_subgroups(parent_id)');

  // ── «مقدار پایه» فرمول حذف شد: همهٔ فرمولها برای ۱ عدد محصول نرمال می‌شوند ──
  // اجزای فرمولهای با پایهٔ غیر ۱ تقسیم بر پایه میشوند تا حاصل تولید دقیقاً همان بماند
  db.exec(
    `UPDATE formula_items
     SET qty = qty / (SELECT f.qty FROM formulas f WHERE f.id = formula_items.formula_id)
     WHERE (SELECT COALESCE(f.qty,0) FROM formulas f WHERE f.id = formula_items.formula_id) > 0
       AND (SELECT f.qty FROM formulas f WHERE f.id = formula_items.formula_id) <> 1`
  );
  db.exec('UPDATE formulas SET qty = 1 WHERE COALESCE(qty,1) <> 1 OR qty IS NULL');

  // ── بارکدخوان: کلیدهای تنظیم برای پایگاه‌های قدیمی هم ساخته شوند ──
  for (const [k, v] of [
    ['scan_enabled', '1'],
    ['scan_min_len', '4'],
    ['scan_max_gap', '90'],
    ['scan_auto_flush', '0'],
  ]) {
    db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?,?)').run(k, v);
  }

  // ── ویرایش اسناد: ثبت زمان و کاربر ویرایش ──
  const docCols = (db.prepare('PRAGMA table_info(documents)').all() as any[]).map((c) => String(c.name));
  if (!docCols.includes('edited_at')) {
    db.exec('ALTER TABLE documents ADD COLUMN edited_at TEXT');
    console.log('[db] added documents.edited_at');
  }
  if (!docCols.includes('edited_by')) {
    db.exec('ALTER TABLE documents ADD COLUMN edited_by TEXT');
    console.log('[db] added documents.edited_by');
  }

  // ── پوستهٔ کاربری: هر کاربر حالت روشن/تیره و رنگ دلخواه خودش را دارد ──
  const userCols = (db.prepare('PRAGMA table_info(users)').all() as any[]).map((c) => String(c.name));
  if (!userCols.includes('theme_mode')) {
    db.exec("ALTER TABLE users ADD COLUMN theme_mode TEXT NOT NULL DEFAULT 'light'");
    console.log('[db] added users.theme_mode');
  }
  if (!userCols.includes('theme_color')) {
    db.exec("ALTER TABLE users ADD COLUMN theme_color TEXT NOT NULL DEFAULT ''");
    console.log('[db] added users.theme_color');
  }

  // ── کالاها دیگر در همهٔ انبارها وجود ندارند ──
  // ردیفهای انبار که هیچ اطلاعاتی ندارند (موجودی/حداقل/حداکثر صفر، بدون قفسه و بدون گردش)
  // حذف میشوند تا کالا فقط در انبارهایی که واقعاً به آن اضافه شده دیده شود
  db.exec(
    `DELETE FROM warehouse_items
     WHERE COALESCE(initial_qty,0) = 0 AND COALESCE(min_qty,0) = 0 AND COALESCE(max_qty,0) = 0
       AND COALESCE(location,'') = ''
       AND NOT EXISTS (
         SELECT 1 FROM movements m
         WHERE m.product_id = warehouse_items.product_id AND m.warehouse_id = warehouse_items.warehouse_id
       )`
  );

  // پانویس قدیمی که تاریخ اعتبار را نشان نمی‌داد → نسخهٔ دارای متغیر تاریخ
  db.exec(
    `UPDATE settings SET value = 'این فاکتور تا تاریخ {valid_until} معتبر است و پس از تأیید خریدار قابل تبدیل به فاکتور رسمی می‌باشد.'
     WHERE key = 'proforma_footer'
       AND value = 'این پیش فاکتور تا تاریخ اعتبار و پس از تأیید خریدار قابل تبدیل به فاکتور رسمی است.'`
  );
}

let cached: Database.Database | null = null;

export function getDb(): Database.Database {
  if (cached) return cached;
  const g = globalThis as any;
  if (g.__anb_db) {
    cached = g.__anb_db;
    return cached;
  }
  const db = openDatabase(DB_FILE);
  db.exec(SCHEMA);
  migrate(db);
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
