#!/usr/bin/env node
/**
 * بررسی «اجرای کاملاً آفلاین» — نشان می‌دهد برنامه بعد از نصب اولیه به اینترنت نیازی ندارد.
 *   npm run offline-check
 *
 * چه چیزهایی بررسی می‌شود:
 *   ۱) نبود آدرس اینترنتی (CDN، Google Fonts، unpkg، jsdelivr …) در خروجی build
 *   ۲) نبود آن در فایل‌های CSS/TSX سمت برنامه
 *   ۳) موجود بودن فونت‌های محلی در public/fonts و assets/fonts
 *   ۴) غیرفعال بودن تلمتری Next.js در اسکریپت‌های اجرا/ساخت
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const c = {
  reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m',
  green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m',
};
const ok = (m) => console.log(`${c.green}✔${c.reset} ${m}`);
const bad = (m) => { fails++; console.log(`${c.red}✖ ${m}${c.reset}`); };
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
let fails = 0;

/** آدرس‌هایی که درست‌اند و «وابستگی به اینترنت» نیستند */
const ALLOW = [
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  'schema.org',
  'www.w3.org',
  'w3.org',
  'nextjs.org', // فقط در پیام‌های خطای Next
  'github.com', // فقط در متن پیام‌ها/مستندات
  'ampproject.org', // کد AMP داخلی Next (این پروژه صفحهٔ AMP ندارد)
  '<IP-', // متن نمونهٔ راهنما
];

/** آدرس‌های خطرناک: اینها یعنی برنامه در زمان اجرا از اینترنت چیزی می‌گیرد */
const RISKY = [
  'jsdelivr',
  'unpkg.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'cdnjs.cloudflare.com',
  'ajax.googleapis.com',
  'cdn.',
];

function walk(dir, out = []) {
  let entries = [];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(js|css|html|json|map)$/i.test(e.name)) out.push(p);
  }
  return out;
}

function scan(files, label) {
  const hits = [];
  for (const f of files) {
    let txt = '';
    try {
      txt = fs.readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    for (const risky of RISKY) {
      let i = -1;
      while ((i = txt.indexOf(risky, i + 1)) !== -1) {
        const around = txt.slice(Math.max(0, i - 90), i + 90);
        if (ALLOW.some((a) => around.includes(a))) continue;
        hits.push(`${path.relative(ROOT, f)} → ${risky}`);
        break;
      }
    }
  }
  if (hits.length === 0) ok(`${label}: هیچ ارجاع بیرونی (CDN/فونت آنلاین) پیدا نشد`);
  else {
    bad(`${label}: ${hits.length} ارجاع بیرونی پیدا شد`);
    hits.slice(0, 10).forEach((h) => console.log(`     ${c.dim}${h}${c.reset}`));
  }
}

console.log(`\n${c.bold}${c.cyan}بررسی اجرای آفلاین — انبارداری حرفه‌ای${c.reset}\n`);

/* ۱) خروجی build */
const nextDir = path.join(ROOT, '.next');
if (!fs.existsSync(path.join(nextDir, 'BUILD_ID'))) {
  warn('نسخهٔ ساخت‌شده پیدا نشد (.next/BUILD_ID) — ابتدا npm run build');
} else {
  scan(walk(path.join(nextDir, 'static')), 'خروجی build (static)');
  scan(walk(path.join(nextDir, 'server')), 'خروجی build (server)');
}

/* ۲) سورس برنامه */
const srcDirs = ['app', 'components', 'lib'].map((d) => path.join(ROOT, d));
const srcFiles = [];
for (const d of srcDirs) walk(d, srcFiles);
scan(srcFiles, 'سورس برنامه');

/* ۳) فونت‌های محلی */
const needed = [
  ['public/fonts/Vazirmatn-var.woff2', 'فونت متغیر رابط کاربری'],
  ['assets/fonts/Vazirmatn-Regular.woff2', 'فونت PDF/چاپ (Regular)'],
  ['assets/fonts/Vazirmatn-Bold.woff2', 'فونت PDF/چاپ (Bold)'],
];
for (const [rel, label] of needed) {
  const p = path.join(ROOT, rel);
  if (fs.existsSync(p) && fs.statSync(p).size > 1000) ok(`${label}: ${rel}`);
  else bad(`${label} وجود ندارد یا خالی است: ${rel}`);
}

/* ۴) تلمتری Next.js */
const scripts = ['scripts/serve.mjs', 'scripts/install.mjs', 'scripts/update.mjs'];
for (const rel of scripts) {
  const p = path.join(ROOT, rel);
  const txt = fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '';
  if (txt.includes('NEXT_TELEMETRY_DISABLED')) ok(`${rel}: تلمتری غیرفعال است`);
  else bad(`${rel}: NEXT_TELEMETRY_DISABLED تنظیم نشده (Next ممکن است به اینترنت وصل شود)`);
}

/* ۵) بررسی زندهٔ سرور در حال اجرا (اختیاری) */
const port = process.env.ANB_PORT || 3000;
try {
  const res = await fetch(`http://127.0.0.1:${port}/login`, { signal: AbortSignal.timeout(2000) });
  if (res.ok) {
    const html = await res.text();
    const ext = [...html.matchAll(/(?:src|href)="((?:https?:)?\/\/[^"]+)"/g)]
      .map((m) => m[1])
      .filter((u) => !/^https?:\/\/(localhost|127\.0\.0\.1)/.test(u));
    if (ext.length === 0) ok(`صفحهٔ ورود روی پورت ${port}: همهٔ فایل‌ها از همان سرور می‌آید`);
    else {
      bad(`صفحهٔ ورود ${ext.length} فایل بیرونی می‌خواهد`);
      ext.slice(0, 5).forEach((u) => console.log(`     ${c.dim}${u}${c.reset}`));
    }
  }
} catch {
  warn(`سرور روی پورت ${port} در حال اجرا نیست (بررسی زنده رد شد)`);
}

console.log('');
if (fails === 0) {
  console.log(`${c.green}${c.bold}✔ اجرای آفلاین تأیید شد — بعد از نصب اولیه به اینترنت نیازی نیست.${c.reset}\n`);
  process.exit(0);
} else {
  console.log(`${c.red}${c.bold}✖ ${fails} مورد مشکل دارد (بالا را ببینید).${c.reset}\n`);
  process.exit(1);
}
