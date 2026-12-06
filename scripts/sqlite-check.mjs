/** بررسی موتور SQLite قابل استفاده روی این سرور (بدون کرش) */
import { createRequire } from 'node:module';
import { execSync } from 'node:child_process';

export function checkSqlite() {
  const out = { better: false, nodeSqlite: false, glibc: '', error: '', node: process.versions.node };
  try {
    out.glibc = execSync('ldd --version 2>&1 | head -1', { encoding: 'utf8' }).trim();
  } catch {
    out.glibc = 'نامشخص';
  }
  try {
    const require = createRequire(import.meta.url);
    require('better-sqlite3');
    out.better = true;
  } catch (e) {
    out.error = String(e?.message || e).split('\n')[0].slice(0, 200);
  }
  try {
    const require = createRequire(import.meta.url);
    require('node:sqlite');
    out.nodeSqlite = true;
  } catch {
    out.nodeSqlite = false;
  }
  return out;
}

if (process.argv[1] && process.argv[1].endsWith('sqlite-check.mjs')) {
  const r = checkSqlite();
  console.log(JSON.stringify(r, null, 2));
}
