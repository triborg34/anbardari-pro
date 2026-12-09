/**
 * تبدیل HTML پیش فاکتور به فایل PDF با استفاده از Chrome/Edge نصب‌شده روی سیستم.
 * اگر مرورگری پیدا نشود، null برمی‌گرداند تا برنامه به «چاپ مرورگر / Save as PDF» برگردد.
 */
import fs from 'fs';
import os from 'os';
import path from 'path';

const CANDIDATES = [
  process.env.ANB_CHROME_PATH,
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

export function findChrome(): string | null {
  for (const c of CANDIDATES) {
    if (!c) continue;
    try {
      if (fs.existsSync(c)) return c;
    } catch {
      /* ignore */
    }
  }
  // نسخه‌هایی که puppeteer در کش کاربر دانلود کرده است
  const bases = [
    path.join(os.homedir(), '.cache', 'puppeteer'),
    path.join(os.homedir(), 'AppData', 'Local', 'puppeteer'),
    'C:\\ProgramData\\puppeteer',
  ];
  for (const base of bases) {
    try {
      if (!fs.existsSync(base)) continue;
      for (const dir of fs.readdirSync(base)) {
        const sub = path.join(base, dir);
        const tries = [
          path.join(sub, 'chrome-linux64', 'chrome'),
          path.join(sub, 'chrome-linux', 'chrome'),
          path.join(sub, 'chrome-win64', 'chrome.exe'),
          path.join(sub, 'chrome-win', 'chrome.exe'),
          path.join(sub, 'chrome-mac-x64', 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
          path.join(sub, 'chrome-headless-shell-linux64', 'chrome-headless-shell'),
        ];
        for (const t of tries) if (fs.existsSync(t)) return t;
      }
    } catch {
      /* ignore */
    }
  }
  return null;
}

function loadPuppeteer(): any {
  // createRequire باعث می‌شود باندلر Next این پکیج را داخل خودش نبندد
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { createRequire } = require('module');
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  return req('puppeteer-core');
}

export function pdfCapability(): { ok: boolean; chrome?: string; reason?: string } {
  const exe = findChrome();
  if (!exe) return { ok: false, reason: 'مرورگر Chrome/Edge روی سرور پیدا نشد' };
  try {
    loadPuppeteer();
  } catch (e: any) {
    return { ok: false, chrome: exe, reason: 'پکیج puppeteer-core نصب نیست' };
  }
  return { ok: true, chrome: exe };
}

export async function htmlToPdf(html: string): Promise<Buffer | null> {
  const exe = findChrome();
  if (!exe) return null;
  let puppeteer: any;
  try {
    puppeteer = loadPuppeteer();
  } catch (e: any) {
    console.error('[proforma pdf] puppeteer-core:', e?.message || e);
    return null;
  }
  let browser: any;
  try {
    browser = await puppeteer.launch({
      executablePath: exe,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--font-render-hinting=none'],
    });
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    try {
      await page.evaluate(() => (document as any).fonts?.ready);
    } catch {
      /* ignore */
    }
    const out = await page.pdf({
      format: 'A4',
      landscape: true,
      printBackground: true,
      margin: { top: '6mm', bottom: '6mm', left: '6mm', right: '6mm' },
    });
    return Buffer.from(out);
  } catch (e) {
    console.error('[proforma pdf]', e);
    return null;
  } finally {
    try {
      await browser?.close();
    } catch {
      /* ignore */
    }
  }
}
