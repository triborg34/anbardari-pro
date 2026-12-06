/**
 * باز کردن پایگاه داده برای اسکریپت‌های جادوگر (نصب/به‌روزرسانی)
 * بدون وابستگی اجباری به باینری better-sqlite3
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export function openSqlite(file, pref = 'auto') {
  const wantNode = pref === 'node' || pref === 'node:sqlite' || process.env.ANB_SQLITE === 'node:sqlite';
  if (!wantNode) {
    try {
      const Database = require('better-sqlite3');
      const db = new Database(file);
      return {
        engine: 'better-sqlite3',
        exec: (sql) => db.exec(sql),
        prepare: (sql) => db.prepare(sql),
        walCheckpoint: () => {
          try {
            db.pragma('wal_checkpoint(TRUNCATE)');
          } catch {
            /* ignore */
          }
        },
        close: () => db.close(),
      };
    } catch (e) {
      if (pref === 'better' || pref === 'better-sqlite3') {
        console.warn('[sqlite] better-sqlite3 لود نشد، موتور داخلی Node استفاده می‌شود.');
      }
    }
  }
  const { DatabaseSync } = require('node:sqlite');
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA journal_mode = WAL;');
  } catch {
    /* ignore */
  }
  return {
    engine: 'node:sqlite',
    exec: (sql) => db.exec(sql),
    prepare: (sql) => {
      const st = db.prepare(sql);
      return {
        run: (...args) => {
          const r = st.run(...args.map((v) => (v === undefined ? null : typeof v === 'boolean' ? Number(v) : v)));
          return { changes: Number(r?.changes ?? 0), lastInsertRowid: Number(r?.lastInsertRowid ?? 0) };
        },
        get: (...args) => st.get(...args.map((v) => (v === undefined ? null : v))),
        all: (...args) => st.all(...args.map((v) => (v === undefined ? null : v))),
      };
    },
    walCheckpoint: () => {
      try {
        db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
      } catch {
        /* ignore */
      }
    },
    close: () => db.close(),
  };
}
