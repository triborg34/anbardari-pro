#!/usr/bin/env node
/**
 * جادوگر به‌روزرسانی انبارداری
 *   npm run update-wizard
 *   node scripts/update.mjs --yes
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { loadConfig, dbPath, saveConfig, pkgVersion, ROOT } from './config.mjs';
import { checkSqlite } from './sqlite-check.mjs';

process.env.NEXT_TELEMETRY_DISABLED = '1'; // ساخت و اجرای کاملاً آفلاین

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const NON_INTERACTIVE = flag('yes') || flag('y') || !process.stdin.isTTY;

const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m', blue: '\x1b[34m',
};
const ok = (m) => console.log(`${c.green}✔${c.reset} ${m}`);
const info = (m) => console.log(`${c.cyan}ℹ${c.reset} ${m}`);
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
const die = (m) => { console.log(`${c.red}✖ ${m}${c.reset}`); process.exit(1); };
const step = (n, m) => console.log(`\n${c.bold}${c.blue}[${n}/6]${c.reset} ${c.bold}${m}${c.reset}`);

const rl = readline.createInterface({ input, output });
async function ask(label, def = '') {
  if (NON_INTERACTIVE) return def;
  const s = def !== '' ? `${c.dim} [${def}]${c.reset}` : '';
  const a = (await rl.question(`${c.bold}${label}${c.reset}${s}: `)).trim();
  return a === '' ? def : a;
}
async function confirm(label, def = true) {
  if (NON_INTERACTIVE) return def;
  const a = (await rl.question(`${c.bold}${label}${c.reset} ${c.dim}(${def ? 'Y/n' : 'y/N'})${c.reset}: `)).trim().toLowerCase();
  if (!a) return def;
  return ['y', 'yes', 'b', 'بله', 'ب'].includes(a);
}

function sh(cmd, label, quiet = false) {
  if (!quiet) process.stdout.write(`${c.dim}   ${label || cmd} …${c.reset}\n`);
  const r = spawnSync(cmd, { shell: true, stdio: quiet ? 'pipe' : 'inherit', encoding: 'utf8' });
  return r;
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

async function main() {
  console.log(`\n${c.bold}${c.cyan}╔══════════════════════════════════════════════════════╗`);
  console.log(`║     جادوگر به‌روزرسانی «انبارداری حرفه‌ای»              ║`);
  console.log(`╚══════════════════════════════════════════════════════╝${c.reset}`);

  const cfg = loadConfig();
  const isGit = fs.existsSync(path.join(ROOT, '.git'));
  let currentCommit = '';
  if (isGit) {
    const r = sh('git rev-parse --short HEAD', '', true);
    currentCommit = (r.stdout || '').trim();
  }

  console.log(`\n  نسخه فعلی        : ${pkgVersion()}`);
  if (isGit) console.log(`  کامیت فعلی       : ${currentCommit}`);
  console.log(`  پورت             : ${cfg.port}`);
  console.log(`  پایگاه داده      : ${dbPath(cfg)}`);
  console.log(`  محل نصب          : ${ROOT}`);

  if (!(await confirm('\nادامه می‌دهید؟ (ابتدا از داده‌ها پشتیبان گرفته می‌شود)', true))) {
    rl.close();
    console.log('لغو شد.');
    return;
  }

  /* ---------- 1) پشتیبان ---------- */
  step(1, 'پشتیبان‌گیری از پایگاه داده');
  const backupDir = path.join(ROOT, 'backup');
  fs.mkdirSync(backupDir, { recursive: true });
  let backupFile = '';
  if (fs.existsSync(dbPath(cfg))) {
    const { default: AdmZip } = await import('adm-zip');
    const zip = new AdmZip();
    zip.addLocalFile(dbPath(cfg), '', 'InventoryDB.db');
    backupFile = path.join(backupDir, `EasyInventory_${stamp()}_A_preupdate.zip`);
    zip.writeZip(backupFile);
    ok(`پشتیبان: ${path.basename(backupFile)}`);
  } else {
    warn('پایگاه داده‌ای یافت نشد؛ از این مرحله عبور شد.');
  }

  /* ---------- 2) دریافت نسخه جدید ---------- */
  step(2, 'دریافت نسخه جدید');
  if (isGit) {
    const before = currentCommit;
    const pull = sh('git pull --ff-only', 'git pull');
    if (pull.status !== 0) {
      warn('دریافت خودکار ناموفق بود (تغییرات محلی یا نبود اینترنت). می‌توانید فایل‌های نسخه جدید را دستی جای‌گذاری و سپس این جادوگر را دوباره اجرا کنید.');
    } else {
      const after = (sh('git rev-parse --short HEAD', '', true).stdout || '').trim();
      ok(before === after ? 'نسخه از قبل به‌روز است.' : `کامیت جدید: ${after}`);
      const log = sh('git log --oneline -5', '', true).stdout || '';
      if (log.trim()) console.log(`${c.dim}${log.trim().split('\n').map((l) => '   ' + l).join('\n')}${c.reset}`);
    }
  } else {
    info('این پوشه مخزن گیت نیست؛ از مرحله دریافت نسخه عبور شد.');
    warn('برای به‌روزرسانی، فایل‌های نسخه جدید را روی همین پوشه کپی کنید (پوشه‌های data و backup را نگه دارید) و سپس:');
    console.log(`   npm run update-wizard -- --yes\n`);
  }

  /* ---------- 3) وابستگی‌ها و موتور SQLite ---------- */
  step(3, 'نصب وابستگی‌ها و بررسی موتور SQLite');
  sh('npm install --no-audit --no-fund', 'npm install');
  ok('وابستگی‌ها به‌روز شد');

  let sqliteChoice = cfg.sqlite || 'auto';
  let sq = checkSqlite();
  console.log(`  ${c.dim}Node ${sq.node} | ${sq.glibc}${c.reset}`);
  if (sq.better) ok('better-sqlite3 سالم است');
  else {
    warn(`better-sqlite3 بارگذاری نشد: ${(sq.error || '').slice(0, 110)}`);
    if (sq.nodeSqlite) {
      info('موتور داخلی node:sqlite استفاده می‌شود (بدون کامپایل).');
      sqliteChoice = 'node';
    } else if (await confirm('کامپایل better-sqlite3 از سورس تلاش شود؟ (نیازمند gcc/make/python3)', true)) {
      sh('npm rebuild better-sqlite3 --build-from-source', 'npm rebuild better-sqlite3');
      sq = checkSqlite();
      if (sq.better) ok('better-sqlite3 با موفقیت کامپایل شد');
      else die('کامپایل ناموفق بود و node:sqlite هم در دسترس نیست. Node.js 22.5+ نصب کنید.');
    } else {
      die('هیچ موتور SQLite سالمی وجود ندارد. Node.js 22.5+ نصب کنید یا npm run fix-sqlite را اجرا کنید.');
    }
  }
  if (sqliteChoice === 'better' && !sq.better) sqliteChoice = sq.nodeSqlite ? 'node' : 'auto';
  if (sqliteChoice === 'node' && !sq.nodeSqlite) sqliteChoice = 'auto';
  info(`موتور SQLite: ${sqliteChoice === 'auto' ? 'خودکار' : sqliteChoice === 'node' ? 'node:sqlite (داخلی)' : 'better-sqlite3'}`);

  /* ---------- 4) ساخت ---------- */
  step(4, 'ساخت نسخه جدید');
  const build = spawnSync(
    `"${process.execPath}" "${path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next')}" build`,
    { shell: true, stdio: 'inherit', env: process.env },
  );
  if (build.status !== 0) {
    console.log('');
    die(`ساخت ناموفق بود. داده‌ها تغییر نکرده‌اند. پشتیبان: ${backupFile || '—'}\n   برای بازگشت: git reset --hard و دوباره npm run build`);
  }
  ok('ساخت انجام شد');

  /* ---------- 5) همگام‌سازی پایگاه داده ---------- */
  step(5, 'همگام‌سازی ساختار پایگاه داده');
  try {
    process.env.ANB_DATA_DIR = cfg.dataDir;
    if (sqliteChoice === 'node') process.env.ANB_SQLITE = 'node:sqlite';
    const { openSqlite } = await import('./sqlite-open.mjs');
    const sql = fs.readFileSync(path.join(ROOT, 'lib', 'schema.sql'), 'utf8');
    if (fs.existsSync(dbPath(cfg))) {
      const db = openSqlite(dbPath(cfg), sqliteChoice);
      db.exec(sql);
      db.walCheckpoint();
      db.close();
      ok(`ساختار پایگاه داده با موتور ${db.engine} همگام شد (بدون حذف داده)`);
    } else {
      info('پایگاه داده‌ای موجود نیست؛ در اجرای بعدی خودکار ساخته می‌شود.');
    }
  } catch (e) {
    warn('همگام‌سازی خودکار انجام نشد: ' + e.message);
  }

  saveConfig({ ...cfg, sqlite: sqliteChoice, version: pkgVersion() });

  /* ---------- 6) اجرای مجدد ---------- */
  step(6, 'اجرای مجدد سرور');
  const isWin = process.platform === 'win32';
  let restarted = false;

  if (!isWin) {
    const { serviceStatus } = await import('./systemd.mjs');
    const st = serviceStatus(cfg);
    if (fs.existsSync(st.unit)) {
      const en = spawnSync('sudo', ['-n', 'systemctl', 'enable', cfg.serviceName], { encoding: 'utf8' });
      const r = spawnSync('sudo', ['-n', 'systemctl', 'restart', cfg.serviceName], { encoding: 'utf8' });
      if (r.status === 0) {
        ok(`سرویس «${cfg.serviceName}» بازراه‌اندازی شد (بوت: ${(en.stdout || '').trim() || 'فعال'}).`);
        restarted = true;
      } else {
        warn(`برای بازراه‌اندازی: sudo systemctl restart ${cfg.serviceName}`);
      }
    } else {
      info(`سرویس systemd نصب نیست؛ برای نصب: node scripts/service.mjs install`);
    }
  } else {
    const r = spawnSync('where', ['nssm'], { shell: true, encoding: 'utf8' });
    if (r.status === 0) {
      const s = spawnSync('nssm', ['restart', cfg.serviceName], { shell: true, stdio: 'inherit' });
      if (s.status === 0) { ok('سرویس ویندوز بازراه‌اندازی شد.'); restarted = true; }
    }
  }
  if (!restarted) warn(`سرور را دستی متوقف و دوباره اجرا کنید: ${c.bold}npm start${c.reset}`);

  if (!restarted && !NON_INTERACTIVE && (await confirm('همین حالا سرور را در این پنجره اجرا کنم؟', true))) {
    rl.close();
    const { spawn } = await import('node:child_process');
    const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs')], { stdio: 'inherit', env: process.env });
    child.on('exit', (code) => process.exit(code ?? 0));
    return;
  }

  console.log(`\n${c.green}${c.bold}✔ به‌روزرسانی انجام شد${c.reset}  (نسخه ${pkgVersion()})`);
  console.log(`  آدرس: http://localhost:${cfg.port}`);
  if (backupFile) console.log(`  ${c.dim}در صورت نیاز به بازگشت، پشتیبان ${path.basename(backupFile)} را از صفحه «پشتیبان‌گیری» بازیابی کنید.${c.reset}\n`);
  rl.close();
}

main().catch((e) => {
  rl.close();
  die(e?.message || String(e));
});
