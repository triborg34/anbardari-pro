import { all, one, run } from './db';
import { getSetting } from './settings';

/**
 * کد خودکار (برای گروه‌های کالا).
 * الگو در تنظیمات قابل تغییر است و از همان نشانه‌های الگوی شمارهٔ اسناد استفاده می‌کند:
 *   [N3] → شمارهٔ ترتیبی ۳ رقمی (001، 002، …)
 *   [Y]  → سال شمسی، [M] ماه، [D] روز
 * پیش‌فرض: [N3]  →  001, 002, …, 010, 100
 */
export const DEFAULT_CODE_PATTERN = '[N3]';

/** دفترهای کدگذاری خودکار */
export type CodeScope = 'product_group';

type ScopeDef = {
  /** جدول دارای ستون code */
  table: string;
  /** کلید تنظیم الگو */
  patternKey: string;
  /** کلید تنظیم روشن/خاموش بودن تولید خودکار */
  autoKey: string;
  /** کلید شمارنده در جدول settings */
  seqKey: string;
};

const SCOPES: Record<CodeScope, ScopeDef> = {
  product_group: {
    table: 'product_groups',
    patternKey: 'group_code_pattern',
    autoKey: 'group_code_auto',
    seqKey: 'seq_group_code',
  },
};

export function pad(n: number, len: number) {
  return String(n).padStart(Math.max(1, len), '0');
}

function scopeDef(scope: CodeScope): ScopeDef {
  return SCOPES[scope];
}

export function codePattern(scope: CodeScope): string {
  const key = scopeDef(scope).patternKey;
  const p = (getSetting(key, DEFAULT_CODE_PATTERN) || '').trim();
  return p || DEFAULT_CODE_PATTERN;
}

export function codeAuto(scope: CodeScope): boolean {
  return getSetting(scopeDef(scope).autoKey, '1') === '1';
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
export function patternToRegex(pattern: string): RegExp {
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

function maxExistingSeq(scope: CodeScope, pattern: string): number {
  const def = scopeDef(scope);
  const rx = patternToRegex(pattern);
  const rows = all<{ code: string }>(`SELECT code FROM ${def.table} WHERE code IS NOT NULL AND code <> ''`);
  let max = 0;
  for (const r of rows) {
    const m = rx.exec(String(r.code).trim());
    if (!m) continue;
    const n = Number(m[1]);
    if (Number.isFinite(n) && n > max) max = n;
  }
  return max;
}

function nextSeq(scope: CodeScope, pattern: string): number {
  const stored = Number(getSetting(scopeDef(scope).seqKey, '0')) || 0;
  return Math.max(stored, maxExistingSeq(scope, pattern)) + 1;
}

/** کد بعدی (پیشنهادی)؛ کدی که قبلاً استفاده شده پیشنهاد نمی‌شود */
export function nextCode(scope: CodeScope): string {
  const def = scopeDef(scope);
  const pattern = codePattern(scope);
  let seq = nextSeq(scope, pattern);
  let code = renderCode(pattern, seq);
  let guard = 0;
  while (one<{ id: number }>(`SELECT id FROM ${def.table} WHERE code = ?`, code) && guard++ < 10000) {
    seq += 1;
    code = renderCode(pattern, seq);
  }
  return code;
}

/** شمارنده را با کد دستیِ واردشده هم‌گام می‌کند تا شماره‌های بعدی تکراری نشوند */
export function rememberCodeSeq(scope: CodeScope, code: string) {
  const def = scopeDef(scope);
  const m = patternToRegex(codePattern(scope)).exec(String(code || '').trim());
  if (!m) return;
  const n = Number(m[1]);
  if (!Number.isFinite(n)) return;
  const stored = Number(getSetting(def.seqKey, '0')) || 0;
  if (n <= stored) return;
  run(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    def.seqKey,
    String(n)
  );
}

/** کد یکتا برای یک ردیف تولید و ذخیره می‌کند */
export function assignCode(scope: CodeScope, id: number): string | null {
  const def = scopeDef(scope);
  const pattern = codePattern(scope);
  const taken = (code: string) =>
    !!one<{ id: number }>(`SELECT id FROM ${def.table} WHERE code = ? AND id <> ?`, code, id);

  let seq = nextSeq(scope, pattern);
  let code = renderCode(pattern, seq);
  let guard = 0;
  while (taken(code) && guard++ < 10000) {
    seq += 1;
    code = renderCode(pattern, seq);
  }
  run(`UPDATE ${def.table} SET code = ? WHERE id = ?`, code, id);
  run(
    `INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    def.seqKey,
    String(seq)
  );
  return code;
}

/** برای ردیف‌های بدون کد، کد تولید می‌کند؛ خروجی: تعداد ردیف‌های کدگذاری‌شده */
export function assignMissingCodes(scope: CodeScope, ids?: number[]): number {
  const def = scopeDef(scope);
  const rows = ids && ids.length
    ? all<{ id: number }>(
        `SELECT id FROM ${def.table} WHERE (code IS NULL OR code = '') AND id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
        ...ids
      )
    : all<{ id: number }>(`SELECT id FROM ${def.table} WHERE code IS NULL OR code = '' ORDER BY id`);
  let n = 0;
  for (const r of rows) {
    if (assignCode(scope, r.id)) n += 1;
  }
  return n;
}
