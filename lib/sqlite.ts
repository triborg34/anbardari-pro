/**
 * لایه دسترسی به SQLite با پشتیبانی از دو موتور:
 *   ۱) better-sqlite3 (سریع‌ترین) — اگر باینری بومی روی سرور بالا بیاید
 *   ۲) node:sqlite (داخلی Node.js 22.5+) — بدون نیاز به کامپایل/GLIBC
 *
 * اگر better-sqlite3 به دلیل قدیمی بودن GLIBC یا نبود build tools لود نشود،
 * برنامه به‌صورت خودکار به موتور داخلی Node سوییچ می‌کند.
 */
import fs from 'node:fs';
import path from 'node:path';

export type Driver = 'better-sqlite3' | 'node:sqlite';

/** بارگذاری تنبل ماژول داخلی SQLite (بدون اینکه bundler آن را در شروع برنامه لود کند) */
function loadNodeSqlite(): any {
  const proc: any = (globalThis as any).process;
  if (typeof proc?.getBuiltinModule === 'function') {
    const mod = proc.getBuiltinModule('node:sqlite');
    if (mod) return mod;
  }
  // eslint-disable-next-line no-eval
  const runtimeRequire = eval('require');
  return runtimeRequire('node:sqlite');
}

const norm = (v: any) => {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  return v;
};

class NodeSqliteAdapter {
  private db: any;
  driver: Driver = 'node:sqlite';

  constructor(file: string) {
    const { DatabaseSync } = loadNodeSqlite();
    this.db = new DatabaseSync(file);
    try {
      this.db.exec('PRAGMA journal_mode = WAL;');
    } catch {
      /* ignore */
    }
    try {
      this.db.exec('PRAGMA foreign_keys = ON;');
    } catch {
      /* ignore */
    }
  }

  prepare(sql: string) {
    const st = this.db.prepare(sql);
    return {
      run: (...args: any[]) => {
        const r = st.run(...args.map(norm));
        return { changes: Number(r?.changes ?? 0), lastInsertRowid: Number(r?.lastInsertRowid ?? 0) };
      },
      get: (...args: any[]) => st.get(...args.map(norm)),
      all: (...args: any[]) => st.all(...args.map(norm)),
    };
  }

  exec(sql: string) {
    this.db.exec(sql);
  }

  pragma(expr: string, opts?: { simple?: boolean }) {
    const stmt = this.db.prepare(`PRAGMA ${expr}`);
    if (opts?.simple) {
      const row = stmt.get();
      return row ? Number(Object.values(row)[0]) : undefined;
    }
    try {
      return stmt.all();
    } catch {
      return undefined;
    }
  }

  transaction(fn: (...args: any[]) => any) {
    return (...args: any[]) => {
      this.db.exec('BEGIN');
      try {
        const out = fn(...args);
        this.db.exec('COMMIT');
        return out;
      } catch (e) {
        try {
          this.db.exec('ROLLBACK');
        } catch {
          /* ignore */
        }
        throw e;
      }
    };
  }

  close() {
    try {
      this.db.close();
    } catch {
      /* ignore */
    }
  }
}

type Preference = 'auto' | 'better' | 'node';

/** ترجیح موتور SQLite: از متغیر محیطی یا server.config.json */
export function sqlitePreference(): Preference {
  const env = String(process.env.ANB_SQLITE || '').toLowerCase();
  if (env === 'node:sqlite' || env === 'node') return 'node';
  if (env === 'better-sqlite3' || env === 'better') return 'better';
  try {
    const file = path.join(process.cwd(), 'server.config.json');
    if (fs.existsSync(file)) {
      const cfg = JSON.parse(fs.readFileSync(file, 'utf8'));
      const v = String(cfg.sqlite || 'auto').toLowerCase();
      if (v === 'node' || v === 'node:sqlite') return 'node';
      if (v === 'better' || v === 'better-sqlite3') return 'better';
    }
  } catch {
    /* ignore */
  }
  return 'auto';
}

export function openDatabase(file: string, forceDriver?: Driver): any {
  const pref = sqlitePreference();
  const want: string =
    forceDriver || (pref === 'node' ? 'node:sqlite' : pref === 'better' ? 'better-sqlite3' : 'auto');
  if (want !== 'node:sqlite') {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const Database = require('better-sqlite3');
      const db = new Database(file);
      db.driver = 'better-sqlite3';
      return db;
    } catch (e: any) {
      const msg = String(e?.message || e);
      console.warn(
        `[sqlite] better-sqlite3 قابل بارگذاری نیست (${msg.slice(0, 120)}) — استفاده از موتور داخلی node:sqlite`
      );
      if (pref === 'better') {
        console.warn('[sqlite] ترجیح تنظیم‌شده better-sqlite3 بود؛ برای اجرای برنامه موتور داخلی انتخاب شد.');
      }
      if (!fs.existsSync(path.dirname(file))) fs.mkdirSync(path.dirname(file), { recursive: true });
    }
  }
  try {
    const adapter = new NodeSqliteAdapter(file);
    console.warn('[sqlite] driver = node:sqlite (بدون باینری بومی)');
    return adapter;
  } catch (e: any) {
    throw new Error(
      `هیچ موتور SQLite قابل استفاده نیست. better-sqlite3 بالا نمی‌آید و node:sqlite هم در دسترس نیست (${e?.message}). ` +
        `راه‌حل: Node.js را به نسخه 22.5 یا بالاتر ارتقا دهید، یا روی سرور دستور «npm rebuild better-sqlite3 --build-from-source» را اجرا کنید.`
    );
  }
}
