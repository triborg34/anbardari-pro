#!/usr/bin/env node
/**
 * اجراکننده سرور انبارداری — پورت و تنظیمات را از server.config.json می‌خواند.
 * استفاده: node scripts/serve.mjs   (یا npm start)
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
import { loadConfig, localIPs, pkgVersion } from './config.mjs';

const cfg = loadConfig();
const nextBin = path.join(process.cwd(), 'node_modules', 'next', 'dist', 'bin', 'next');

if (!fs.existsSync(nextBin)) {
  console.error('\n❌ Next.js نصب نشده است. ابتدا «npm install» یا «npm run setup» را اجرا کنید.\n');
  process.exit(1);
}
if (!fs.existsSync(path.join(process.cwd(), '.next', 'BUILD_ID'))) {
  console.error('\n❌ نسخه ساخت‌شده وجود ندارد. ابتدا «npm run build» یا «npm run install-wizard» را اجرا کنید.\n');
  process.exit(1);
}

process.env.NEXT_TELEMETRY_DISABLED = '1'; // اجرای کاملاً آفلاین (هیچ درخواست بیرونی)
process.env.ANB_DATA_DIR = cfg.dataDir;
process.env.ANB_SECRET = cfg.secret;
process.env.PORT = String(cfg.port);
process.env.HOSTNAME = cfg.host;
process.env.NODE_ENV = 'production';
if (cfg.sqlite === 'node' || cfg.sqlite === 'node:sqlite') process.env.ANB_SQLITE = 'node:sqlite';
else if (cfg.sqlite === 'better' || cfg.sqlite === 'better-sqlite3') process.env.ANB_SQLITE = 'better-sqlite3';

const engineLabel =
  cfg.sqlite === 'node' || cfg.sqlite === 'node:sqlite'
    ? 'SQLite داخلی Node (node:sqlite)'
    : cfg.sqlite === 'better' || cfg.sqlite === 'better-sqlite3'
      ? 'better-sqlite3 (باینری بومی)'
      : 'خودکار (بهترین موتور در دسترس)';

console.log('');
console.log(`  انبارداری حرفه‌ای — نسخه ${pkgVersion()}`);
console.log(`  پایگاه داده: ${path.join(cfg.dataDir, 'inventory.db')}`);
console.log(`  موتور SQLite: ${engineLabel}`);
console.log('  ─────────────────────────────────────────────');
console.log(`  آدرس محلی    : http://localhost:${cfg.port}`);
for (const ip of localIPs()) console.log(`  آدرس شبکه    : http://${ip}:${cfg.port}`);
console.log('  ─────────────────────────────────────────────');
console.log('  برای توقف: Ctrl+C');
console.log('');

const child = spawn(process.execPath, [nextBin, 'start', '-H', cfg.host, '-p', String(cfg.port)], {
  stdio: 'inherit',
  env: process.env,
});

child.on('exit', (code) => process.exit(code ?? 0));
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    child.kill(sig);
    setTimeout(() => process.exit(0), 1500);
  });
}
