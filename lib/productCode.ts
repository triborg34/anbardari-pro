import { all, one, run } from './db';
import { getSetting } from './settings';

/**
 * تولید کد خودکار کالا.
 * الگو در تنظیمات (`product_code_pattern`) قابل تغییر است و از همان نشانه‌های
 * الگوی شمارهٔ اسناد استفاده می‌کند:
 *   [N3] → شمارهٔ ترتیبی ۳ رقمی (001، 002، …)
 *   [Y]  → سال شمسی، [M] ماه، [D] روز
 * پیش‌فرض: [N3]  →  001, 002, …, 010, 100
 */
export const DEFAULT_CODE_PATTERN = '[N3]';

export function pad(n: number, len: number) {
  return String(n).padStart(Math.max(1, len), '0');
}

export function codePattern(): string {
  const p = (getSetting('product_code_pattern', DEFAULT_CODE_PATTERN) || '').trim();
  return p || DEFAULT_CODE_PATTERN;
}

function jalaliNow() {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const j = require('jalaali-js');
    const now = new Date();
    return j.toJalaali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  } catch {
    const now = new Date();
    return { jy: now.getFullYear(), jm: now.getMonth() + 1, jd: now.getDate() };
  }
}

/** الگو را به کد نهایی تبدیل می‌کند */
export function renderCode(pattern: string, seq: number): string {
  const { jy, jm, jd } = jalaliNow();
  return pattern
    .replace(/\[N(\d*)\]/g, (_m, len) => pad(seq, len ? Number(len) : 3))
    .replace(/\[Y\]/g, String(jy))
    .replace(/\[M\]/g, pad(jm, 2))
    .replace(/\[D\]/g, pad(jd, 2));
}

/** از یک الگو، عبارت باقاعده با گروه «شمارهٔ ترتیبی» می‌سازد */
function patternToRegex(pattern: string): RegExp {
  let src = '^';
  const re = /\[(N(\d*)|Y|M|D)\]/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(pattern))) {
    src += pattern.slice(last, m.index).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (m[1].startsWith('N')) src += '(\\d+)';
    else src += '\\d+'; // Y/M/D
    last = m.index + m[0].length;
  }
  src += pattern.slice(last).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$';
  return new RegExp(src);
}

function maxExistingSeq(pattern: string): number {
  const rx = patternToRegex(pattern);
  const rows = all<{ code: string }>(
    "SELECT code FROM products WHERE code IS NOT NULL AND code <> ''"
  );
  let max = 0;
  for (const r of rows) {
    const m = rx.exec(String(r.code).trim());
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}

/** شمارهٔ ترتیبی بعدی (بدون مصرف کردن آن) */
export function peekProductSeq(): number {
  const pattern = codePattern();
  const stored = Number(getSetting('seq_product_code', '0')) || 0;
  return Math.max(stored, maxExistingSeq(pattern)) + 1;
}

/** کد بعدی کالا (فقط پیشنهاد)؛ کدی که قبلاً استفاده شده پیشنهاد نمی‌شود */
export function nextProductCode(): string {
  const pattern = codePattern();
  let seq = peekProductSeq();
  let code = renderCode(pattern, seq);
  let guard = 0;
  while (one<{ id: number }>('SELECT id FROM products WHERE code = ?', code) && guard++ < 10000) {
    seq += 1;
    code = renderCode(pattern, seq);
  }
  return code;
}

/**
 * شمارندهٔ کد را با کد دستی/وارد‌شده هم‌گام می‌کند تا شماره‌های بعدی تکراری نشوند.
 */
export function rememberCodeSeq(code: string) {
  const m = patternToRegex(codePattern()).exec(String(code || '').trim());
  if (!m) return;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return;
  const stored = Number(getSetting('seq_product_code', '0')) || 0;
  if (n <= stored) return;
  run(
    "INSERT INTO settings (key, value) VALUES ('seq_product_code', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    String(n)
  );
}

/**
 * یک کد یکتا برای کالا تولید و در دیتابیس ثبت می‌کند.
 * اگر کد تکراری بود، شمارنده جلو می‌رود تا کد آزاد پیدا شود.
 */
export function assignCode(productId: number): string | null {
  const pattern = codePattern();
  const exists = (code: string) =>
    !!one<{ id: number }>('SELECT id FROM products WHERE code = ? AND id <> ?', code, productId);

  let seq = peekProductSeq();
  let code = renderCode(pattern, seq);
  let guard = 0;
  while (exists(code) && guard++ < 10000) {
    seq += 1;
    code = renderCode(pattern, seq);
  }
  run('UPDATE products SET code = ? WHERE id = ?', code, productId);
  run(
    "INSERT INTO settings (key, value) VALUES ('seq_product_code', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    String(seq)
  );
  return code;
}

/** برای کالاهایی که کد ندارند کد تولید می‌کند؛ خروجی: تعداد کالاهای کدگذاری‌شده */
export function assignMissingCodes(ids?: number[]): number {
  const rows = ids && ids.length
    ? all<{ id: number }>(
        `SELECT id FROM products WHERE (code IS NULL OR code = '') AND id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
        ...ids
      )
    : all<{ id: number }>("SELECT id FROM products WHERE code IS NULL OR code = '' ORDER BY id");
  let n = 0;
  for (const r of rows) {
    if (assignCode(r.id)) n += 1;
  }
  return n;
}
