#!/usr/bin/env node
/**
 * جادوگر نصب سرور انبارداری
 *   npm run install-wizard
 *   node scripts/install.mjs --yes --port 3000 --host 0.0.0.0 --data data
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import readline from 'node:readline/promises';
import { stdin as input, stdout as output } from 'node:process';
import { DEFAULTS, loadConfig, saveConfig, newSecret, dbPath, localIPs, portFree, pkgVersion, ROOT } from './config.mjs';
import { checkSqlite } from './sqlite-check.mjs';

// بدون تلمتری و بدون هیچ درخواست شبکه‌ای در زمان ساخت/اجرا (اجرای کاملاً آفلاین)
process.env.NEXT_TELEMETRY_DISABLED = '1';
process.env.npm_config_audit = 'false';
process.env.npm_config_fund = 'false';

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const opt = (name, def = '') => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : def;
};
const NON_INTERACTIVE = flag('yes') || flag('y') || !process.stdin.isTTY;

const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m', blue: '\x1b[34m',
};
const ok = (m) => console.log(`${c.green}✔${c.reset} ${m}`);
const info = (m) => console.log(`${c.cyan}ℹ${c.reset} ${m}`);
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
const die = (m) => { console.log(`${c.red}✖ ${m}${c.reset}`); process.exit(1); };
const title = (m) => console.log(`\n${c.blue}${c.bold}${m}${c.reset}\n${c.dim}${'─'.repeat(58)}${c.reset}`);

const rl = readline.createInterface({ input, output });
async function ask(label, def) {
  if (NON_INTERACTIVE) return def ?? '';
  const suffix = def !== undefined && def !== '' ? `${c.dim} [${def}]${c.reset}` : '';
  const a = (await rl.question(`${c.bold}${label}${c.reset}${suffix}: `)).trim();
  return a === '' ? def ?? '' : a;
}
async function askHidden(label, def = '') {
  if (NON_INTERACTIVE) return def;
  const a = await rl.question(`${c.bold}${label}${c.reset}: `);
  return a.trim() === '' ? def : a.trim();
}
async function confirm(label, def = true) {
  if (NON_INTERACTIVE) return def;
  const hint = def ? 'Y/n' : 'y/N';
  const a = (await rl.question(`${c.bold}${label}${c.reset} ${c.dim}(${hint})${c.reset}: `)).trim().toLowerCase();
  if (!a) return def;
  return a === 'y' || a === 'yes' || a === 'b' || a === 'بله' || a === 'ب';
}
async function choose(label, options, defIndex = 0) {
  console.log(`\n${c.bold}${label}${c.reset}`);
  options.forEach((o, i) => console.log(`  ${c.cyan}${i + 1})${c.reset} ${o.label}${o.hint ? ` ${c.dim}— ${o.hint}${c.reset}` : ''}`));
  const a = await ask('انتخاب', String(defIndex + 1));
  const n = Number(a);
  return options[Number.isFinite(n) && n >= 1 && n <= options.length ? n - 1 : defIndex];
}

function step(n, m) {
  console.log(`\n${c.bold}${c.blue}[${n}/8]${c.reset} ${c.bold}${m}${c.reset}`);
}

function run(cmd, label) {
  process.stdout.write(`${c.dim}   ${label || cmd} …${c.reset}\n`);
  const r = spawnSync(cmd, { shell: true, stdio: 'inherit', env: process.env });
  if (r.status !== 0) die(`دستور ناموفق بود: ${cmd}`);
}

async function main() {
  console.log(`\n${c.bold}${c.cyan}╔══════════════════════════════════════════════════════╗`);
  console.log(`║      جادوگر نصب سرور «انبارداری حرفه‌ای»              ║`);
  console.log(`╚══════════════════════════════════════════════════════╝${c.reset}`);
  console.log(`${c.dim}این جادوگر پورت، مسیر داده، کاربر مدیر و سرویس ویندوز/لینوکس را تنظیم می‌کند.${c.reset}`);

  /* ---------- 1) بررسی پیش‌نیازها ---------- */
  step(1, 'بررسی پیش‌نیازها');
  const major = Number(process.versions.node.split('.')[0]);
  if (major < 18) die(`Node.js ${process.versions.node} نصب است؛ حداقل نسخه 18 لازم است.`);
  ok(`Node.js ${process.versions.node}`);
  ok(`مسیر نصب: ${ROOT}`);
  const isWin = process.platform === 'win32';
  info(`سیستم‌عامل: ${isWin ? 'Windows' : process.platform === 'darwin' ? 'macOS' : 'Linux'}`);

  /* ---------- 2) پورت و دسترسی شبکه ---------- */
  step(2, 'پورت و دسترسی شبکه');
  const existing = fs.existsSync(path.join(ROOT, 'server.config.json')) ? loadConfig() : null;
  let port = Number(opt('port', '')) || 0;
  let portAttempts = 0;
  while (!port) {
    const defaultPort = String(existing?.port || DEFAULTS.port);
    const a = NON_INTERACTIVE ? String(opt('port', '') || defaultPort) : await ask('پورت سرور (1-65535)', defaultPort);
    const n = Number(a);
    if (!Number.isInteger(n) || n < 1 || n > 65535) {
      warn('عدد پورت معتبر نیست.');
      if (NON_INTERACTIVE) die('پورت وارد‌شده معتبر نیست.');
      continue;
    }
    if (!(await portFree(n))) {
      warn(`پورت ${n} در حال استفاده است.`);
      if (NON_INTERACTIVE) {
        let alt = 0;
        for (let i = 1; i <= 30; i++) if (await portFree(n + i)) { alt = n + i; break; }
        if (!alt) die(`پورت ${n} اشغال است و پورت آزادی نزدیک آن پیدا نشد؛ با --port پورت دیگری بدهید.`);
        info(`پورت آزاد جایگزین انتخاب شد: ${alt}`);
        port = alt;
        break;
      }
      portAttempts += 1;
      if (portAttempts > 20) die('تعداد تلاش‌های ناموفق زیاد شد؛ پورت آزاد بدهید.');
      if (!(await confirm('پورت دیگری انتخاب کنید؟', true))) { port = n; break; }
      continue;
    }
    port = n;
  }
  ok(`پورت: ${port} ${(await portFree(port)) ? '' : c.yellow + '(اشغال است!)' + c.reset}`);

  const hostMode = await choose('دسترسی از شبکه', [
    { label: 'همه کارت‌های شبکه', hint: '0.0.0.0 — کلاینت‌های شبکه وصل می‌شوند (پیشنهادی)' },
    { label: 'فقط همین رایانه', hint: '127.0.0.1 — امن‌تر، بدون دسترسی شبکه' },
  ], 0);
  const host = hostMode.label === 'همه کارت‌های شبکه' ? '0.0.0.0' : '127.0.0.1';
  ok(`آدرس اتصال: ${host}`);

  /* ---------- 3) محل داده و پشتیبان ---------- */
  step(3, 'محل پایگاه داده و پشتیبان‌گیری');
  const dataDirIn = opt('data', '') || (await ask('پوشه داده‌ها (نسبی یا مطلق)', existing?.dataDir?.replace(ROOT + path.sep, '') || 'data'));
  const dataDir = path.isAbsolute(dataDirIn) ? dataDirIn : path.join(ROOT, dataDirIn);
  fs.mkdirSync(dataDir, { recursive: true });
  ok(`پایگاه داده: ${path.join(dataDir, 'inventory.db')}`);

  const backupIn = await ask('پشتیبان خودکار هر چند ساعت (0 = خاموش)', String(existing?.autoBackupHours ?? 0));
  const autoBackupHours = Math.max(0, Number(backupIn) || 0);
  ok(`پشتیبان خودکار: ${autoBackupHours ? `هر ${autoBackupHours} ساعت` : 'خاموش'}`);

  /* ---------- 4) کاربر مدیر ---------- */
  step(4, 'کاربر مدیر سیستم');
  const adminUser = opt('admin-user', '') || (await ask('نام کاربری مدیر', 'admin'));
  const adminPass = opt('admin-pass', '') || (await askHidden('رمز عبور مدیر (خالی = admin)', 'admin'));
  if (adminPass.length < 4) warn('رمز کوتاه است؛ حداقل ۴ کاراکتر پیشنهاد می‌شود.');
  ok(`کاربر مدیر: ${adminUser}`);

  /* ---------- 5) مشخصات شرکت ---------- */
  step(5, 'مشخصات شرکت / فروشگاه (روی سربرگ چاپ‌ها می‌آید)');
  const companyName = opt('company', '') || (await ask('نام شرکت', existing?.company?.name || 'شرکت نمونه'));
  const companyPhone = opt('company-phone', '') || (await ask('تلفن', existing?.company?.phone || ''));
  const companyAddress = opt('company-address', '') || (await ask('آدرس', existing?.company?.address || ''));
  ok(`مشخصات: ${companyName}`);

  /* ---------- 6) وابستگی‌ها و موتور SQLite ---------- */
  step(6, 'نصب وابستگی‌ها و انتخاب موتور SQLite');
  const needInstall = !fs.existsSync(path.join(ROOT, 'node_modules', 'next')) || flag('reinstall');
  if (flag('skip-install')) info('نصب وابستگی‌ها رد شد (--skip-install)');
  else if (needInstall) run('npm install --no-audit --no-fund', 'npm install');
  else ok('وابستگی‌ها از قبل نصب شده‌اند (برای اجبار: --reinstall)');

  let sq = checkSqlite();
  console.log(`  ${c.dim}Node ${sq.node} | ${sq.glibc}${c.reset}`);
  if (sq.better) ok('better-sqlite3 قابل استفاده است (سریع‌ترین موتور)');
  else warn(`better-sqlite3 بارگذاری نشد: ${sq.error.slice(0, 110)}`);
  sq.nodeSqlite ? ok('موتور داخلی node:sqlite در دسترس است') : warn('موتور داخلی node:sqlite در دسترس نیست (Node < 22.5)');

  let sqliteChoice = String(opt('sqlite', '') || existing?.sqlite || '').toLowerCase();
  if (!sqliteChoice) {
    if (sq.better && sq.nodeSqlite) {
      const pick = await choose('موتور پایگاه داده (SQLite)', [
        { label: 'خودکار', hint: 'بهترین موتور در دسترس — پیشنهادی' },
        { label: 'better-sqlite3', hint: 'سریع‌ترین، نیازمند باینری بومی سالم' },
        { label: 'node:sqlite (داخلی Node)', hint: 'بدون کامپایل و مستقل از GLIBC' },
      ], 0);
      sqliteChoice = pick.label === 'better-sqlite3' ? 'better' : pick.label.startsWith('node:sqlite') ? 'node' : 'auto';
    } else if (sq.better) {
      sqliteChoice = 'better';
    } else if (sq.nodeSqlite) {
      sqliteChoice = 'node';
    } else {
      die('هیچ موتور SQLite در دسترس نیست. Node.js 22.5+ نصب کنید یا: npm run fix-sqlite');
    }
  }

  if (!sq.better && sqliteChoice === 'better') {
    if (await confirm('کامپایل better-sqlite3 از سورس تلاش شود؟ (نیازمند gcc/make/python3)', true)) {
      try {
        run('npm rebuild better-sqlite3 --build-from-source', 'npm rebuild better-sqlite3');
        sq = checkSqlite();
        if (sq.better) ok('better-sqlite3 با موفقیت کامپایل شد');
        else {
          warn('کامپایل ناموفق بود؛ به موتور داخلی node:sqlite سوییچ می‌کنم.');
          sqliteChoice = sq.nodeSqlite ? 'node' : 'auto';
        }
      } catch {
        warn('کامپایل ناموفق بود؛ به موتور داخلی node:sqlite سوییچ می‌کنم.');
        sqliteChoice = sq.nodeSqlite ? 'node' : 'auto';
      }
    } else if (sq.nodeSqlite) {
      sqliteChoice = 'node';
    }
  }
  if (sqliteChoice === 'better' && !sq.better) sqliteChoice = sq.nodeSqlite ? 'node' : 'auto';
  if (sqliteChoice === 'node' && !sq.nodeSqlite) {
    warn('node:sqlite در دسترس نیست؛ خودکار انتخاب می‌شود.');
    sqliteChoice = 'auto';
  }
  ok(`موتور SQLite انتخاب‌شده: ${sqliteChoice === 'auto' ? 'خودکار' : sqliteChoice === 'node' ? 'node:sqlite (داخلی)' : 'better-sqlite3'}`);

  /* ---------- 7) ساخت برنامه ---------- */
  step(7, 'ساخت برنامه');
  if (flag('skip-build')) {
    if (fs.existsSync(path.join(ROOT, '.next', 'BUILD_ID'))) info('ساخت برنامه رد شد (--skip-build)');
    else die('ساخت برنامه وجود ندارد؛ --skip-build را بردارید.');
  } else {
    run(`"${process.execPath}" "${path.join(ROOT, 'node_modules', 'next', 'dist', 'bin', 'next')}" build`, 'next build');
    ok('ساخت برنامه انجام شد');
  }

  /* ---------- 8) پایگاه داده و تنظیمات ---------- */
  step(8, 'ایجاد پایگاه داده و ثبت تنظیمات');
  const secret = existing?.secret || newSecret();
  const cfg = {
    ...DEFAULTS,
    ...(existing || {}),
    port,
    host,
    dataDir,
    secret,
    autoBackupHours,
    sqlite: sqliteChoice,
    company: { name: companyName, phone: companyPhone, address: companyAddress },
    version: pkgVersion(),
    installedAt: existing?.installedAt || new Date().toISOString(),
  };
  saveConfig(cfg);
  ok(`فایل تنظیمات: server.config.json`);

  process.env.ANB_DATA_DIR = dataDir;
  if (sqliteChoice === 'node') process.env.ANB_SQLITE = 'node:sqlite';
  const { default: bcrypt } = await import('bcryptjs');
  const { openSqlite } = await import('./sqlite-open.mjs');
  const db = openSqlite(dbPath(cfg), sqliteChoice);
  ok(`پایگاه داده با موتور ${db.engine} باز شد`);
  db.exec(fs.readFileSync(path.join(ROOT, 'lib', 'schema.sql'), 'utf8'));
  const now = new Date().toISOString();
  const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(adminUser);
  const hash = bcrypt.hashSync(adminPass, 10);
  if (existingUser) {
    db.prepare('UPDATE users SET password_hash = ?, is_admin = 1, active = 1 WHERE id = ?').run(hash, existingUser.id);
    info(`رمز کاربر «${adminUser}» به‌روزرسانی شد.`);
  } else {
    const count = db.prepare('SELECT COUNT(*) c FROM users').get().c;
    db.prepare(
      'INSERT INTO users (username, full_name, password_hash, is_admin, permissions, active, created_at) VALUES (?,?,?,1,?,1,?)'
    ).run(adminUser, 'مدیر سیستم', hash, '[]', now);
    info(count === 0 ? 'کاربر مدیر ساخته شد.' : `کاربر «${adminUser}» به کاربران اضافه شد.`);
  }
  const upsert = db.prepare('INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value');
  upsert.run('company_name', companyName);
  upsert.run('company_phone', companyPhone);
  upsert.run('company_address', companyAddress);
  upsert.run('network_mode', 'server');
  upsert.run('auto_backup_hours', String(autoBackupHours));
  db.walCheckpoint();
  db.close();
  ok('پایگاه داده آماده است');

  /* ---------- سرویس ---------- */
  const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
  const serviceDefault = flag('service') ? true : flag('no-service') ? false : !isWin && isRoot;
  const wantService = await confirm('\nآیا سرویس سیستم‌عامل ساخته شود تا خودکار در بوت بالا بیاید؟', serviceDefault);
  let serviceNote = '';
  if (wantService) {
    if (isWin) {
      const nssm = spawnSync('where', ['nssm'], { shell: true });
      if (nssm.status === 0) {
        run(`nssm install ${cfg.serviceName} "${process.execPath}" "scripts/serve.mjs"`, 'ثبت سرویس با NSSM');
        run(`nssm set ${cfg.serviceName} AppDirectory "${ROOT}"`, 'تنظیم مسیر سرویس');
        run(`nssm set ${cfg.serviceName} Start SERVICE_AUTO_START`, 'شروع خودکار در بوت');
        run(`nssm start ${cfg.serviceName}`, 'اجرای سرویس');
        serviceNote = `سرویس ویندوز «${cfg.serviceName}» ساخته و در بوت فعال شد.`;
        ok(serviceNote);
      } else {
        warn('NSSM نصب نیست. دستورهای زیر را در PowerShell با دسترسی Administrator اجرا کنید:');
        console.log(`\n  nssm install ${cfg.serviceName} "${process.execPath}" "scripts\\serve.mjs"`);
        console.log(`  nssm set ${cfg.serviceName} AppDirectory "${ROOT}"`);
        console.log(`  nssm set ${cfg.serviceName} Start SERVICE_AUTO_START`);
        console.log(`  nssm start ${cfg.serviceName}\n`);
      }
    } else {
      const { installService, unitPath } = await import('./systemd.mjs');
      const res = installService(cfg, { enable: true });
      if (res.ok) {
        serviceNote = `سرویس systemd «${cfg.serviceName}» نصب و فعال شد (شروع خودکار در بوت).`;
        ok(serviceNote);
      } else if (res.needsRoot) {
        warn('دسترسی root نبود؛ فایل سرویس ساخته شد. این دستورها را اجرا کنید:');
        console.log(`\n  sudo cp ${res.tmp} ${res.file}`);
        console.log(`  sudo systemctl daemon-reload`);
        console.log(`  sudo systemctl enable --now ${cfg.serviceName}\n`);
      } else {
        warn('نصب سرویس ناموفق بود: ' + (res.stderr || ''));
        console.log(`  فایل سرویس: ${unitPath(cfg.serviceName)}`);
        console.log(`  اجرای دستی: npm start\n`);
      }
    }
  } else if (!isWin) {
    info('سرویس ساخته نشد؛ برای ساخت بعدی: node scripts/service.mjs install');
  }

  /* ---------- خلاصه ---------- */
  console.log(`\n${c.green}${c.bold}✔ نصب با موفقیت انجام شد${c.reset}`);
  console.log(`\n  نسخه            : ${pkgVersion()}`);
  console.log(`  پورت            : ${port}`);
  console.log(`  پایگاه داده     : ${dbPath(cfg)}`);
  console.log(`  کاربر مدیر      : ${adminUser}`);
  console.log(`  پشتیبان خودکار  : ${autoBackupHours ? `هر ${autoBackupHours} ساعت` : 'خاموش'}`);
  console.log(`  موتور SQLite    : ${db.engine}`);
  if (serviceNote) console.log(`  سرویس           : ${serviceNote}`);
  console.log(`\n  ${c.bold}آدرس دسترسی:${c.reset}`);
  console.log(`    http://localhost:${port}`);
  if (host === '0.0.0.0') for (const ip of localIPs()) console.log(`    http://${ip}:${port}   ${c.dim}(از کلاینت‌های شبکه)${c.reset}`);
  console.log(`\n${c.dim}برای اجرا:${c.reset} npm start        ${c.dim}(یا سرویس ساخته‌شده)${c.reset}`);
  console.log(`${c.dim}برای به‌روزرسانی:${c.reset} npm run update-wizard\n`);

  if (!NON_INTERACTIVE && !serviceNote) {
    if (await confirm('همین حالا سرور اجرا شود؟', true)) {
      rl.close();
      const { spawn } = await import('node:child_process');
      const child = spawn(process.execPath, [path.join(ROOT, 'scripts', 'serve.mjs')], { stdio: 'inherit', env: process.env });
      child.on('exit', (code) => process.exit(code ?? 0));
      return;
    }
  }
  rl.close();
}

main().catch((e) => {
  rl.close();
  die(e?.message || String(e));
});
