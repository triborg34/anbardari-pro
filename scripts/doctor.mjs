#!/usr/bin/env node
/** بررسی سلامت نصب: node scripts/doctor.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig, dbPath, localIPs, portFree, pkgVersion, ROOT, CONFIG_FILE } from './config.mjs';
import { checkSqlite } from './sqlite-check.mjs';

const c = { reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m', green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m' };
const ok = (m) => console.log(`${c.green}✔${c.reset} ${m}`);
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
const bad = (m) => console.log(`${c.red}✖${c.reset} ${m}`);
const info = (m) => console.log(`${c.cyan}ℹ${c.reset} ${m}`);

console.log(`\n${c.bold}بررسی سلامت نصب انبارداری${c.reset}\n${c.dim}${'─'.repeat(50)}${c.reset}`);

const major = Number(process.versions.node.split('.')[0]);
major >= 18 ? ok(`Node.js ${process.versions.node}`) : bad(`Node.js ${process.versions.node} — حداقل 18 لازم است`);

const cfg = loadConfig();
if (fs.existsSync(CONFIG_FILE)) ok(`تنظیمات: server.config.json`);
else warn('server.config.json وجود ندارد — با «npm run install-wizard» ساخته می‌شود');

console.log(`  نسخه: ${pkgVersion()}`);
console.log(`  پورت: ${cfg.port}   آدرس: ${cfg.host}`);
console.log(`  داده‌ها: ${dbPath(cfg)}`);

fs.existsSync(path.join(ROOT, 'node_modules', 'next')) ? ok('وابستگی‌ها نصب هستند') : bad('node_modules ناقص است — npm install');
fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID')) ? ok('نسخه ساخت‌شده (build) موجود است') : bad('build وجود ندارد — npm run build');

if (fs.existsSync(dbPath(cfg))) {
  const size = (fs.statSync(dbPath(cfg)).size / 1024).toFixed(0);
  ok(`پایگاه داده موجود است (${size} KB)`);
  try {
    const { default: Database } = await import('better-sqlite3');
    const db = new Database(dbPath(cfg), { readonly: true });
    const users = db.prepare('SELECT COUNT(*) c FROM users').get().c;
    const docs = db.prepare('SELECT COUNT(*) c FROM documents').get().c;
    const products = db.prepare('SELECT COUNT(*) c FROM products').get().c;
    info(`کاربران: ${users} — کالاها: ${products} — اسناد: ${docs}`);
    db.close();
  } catch (e) {
    bad('خواندن پایگاه داده ناموفق: ' + e.message);
  }
} else {
  warn('پایگاه داده ساخته نشده (در اولین اجرا خودکار ساخته می‌شود)');
}

const free = await portFree(cfg.port, cfg.host);
if (free) ok(`پورت ${cfg.port} آزاد است (سرور در حال اجرا نیست)`);
else info(`پورت ${cfg.port} در حال استفاده است (احتمالاً سرور در حال اجراست)`);

const sq = checkSqlite();
console.log(`  GLIBC: ${sq.glibc}`);
console.log(`  موتور انتخاب‌شده در تنظیمات: ${cfg.sqlite === 'node' ? 'node:sqlite' : cfg.sqlite === 'better' ? 'better-sqlite3' : 'خودکار'}`);
const configured = cfg.sqlite === 'node' ? 'node' : cfg.sqlite === 'better' ? 'better' : 'auto';
const effective =
  configured === 'node' && sq.nodeSqlite
    ? 'node:sqlite'
    : configured !== 'node' && sq.better
      ? 'better-sqlite3'
      : sq.nodeSqlite
        ? 'node:sqlite (جایگزین)'
        : 'ندارد';
ok(`موتور مؤثر: ${effective}`);
if (sq.better) info('better-sqlite3 در دسترس است');
else if (sq.nodeSqlite) {
  warn('better-sqlite3 بارگذاری نشد — برنامه از موتور داخلی node:sqlite استفاده می‌کند');
  console.log(`  ${c.dim}${sq.error || ''}${c.reset}`);
} else {
  bad('هیچ موتور SQLite در دسترس نیست!');
  console.log(`  ${c.dim}${sq.error || ''}${c.reset}`);
  console.log('  راه‌حل: Node.js 22.5+ نصب کنید یا: npm rebuild better-sqlite3 --build-from-source');
}

const isWin = process.platform === 'win32';
if (!isWin) {
  const unit = `/etc/systemd/system/${cfg.serviceName}.service`;
  fs.existsSync(unit) ? ok(`سرویس systemd: ${cfg.serviceName}`) : info('سرویس systemd ساخته نشده است');
} else {
  const r = spawnSync('where', ['nssm'], { shell: true, encoding: 'utf8' });
  if (r.status === 0) {
    const q = spawnSync('nssm', ['status', cfg.serviceName], { shell: true, encoding: 'utf8' });
    info(`سرویس ویندوز: ${(q.stdout || '').trim() || 'نامشخص'}`);
  } else {
    info('NSSM نصب نیست (برای سرویس ویندوز لازم است)');
  }
}

const bk = path.join(ROOT, 'backup');
if (fs.existsSync(bk)) {
  const files = fs.readdirSync(bk).filter((f) => f.endsWith('.zip'));
  files.length ? ok(`${files.length} فایل پشتیبان`) : warn('هیچ پشتیبانی وجود ندارد');
} else {
  warn('پوشه backup وجود ندارد');
}

console.log(`\n${c.bold}آدرس‌های دسترسی:${c.reset}`);
console.log(`  http://localhost:${cfg.port}`);
if (cfg.host === '0.0.0.0') for (const ip of localIPs()) console.log(`  http://${ip}:${cfg.port}`);
console.log('');
