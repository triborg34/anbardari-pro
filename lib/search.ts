/**
 * جستجوی متنی مشترک بین لیست‌ها، گزارش‌ها و جستجوی سراسری.
 *
 * ویژگی‌ها:
 *  - چند کلمه‌ای: هر کلمه باید جایی در ردیف پیدا شود (ترتیب کلمات مهم نیست)
 *    مثلاً «بزرگ کیس» هم ردیفی با «دوربین کیس بزرگ» را پیدا می‌کند.
 *  - نرمال‌سازی حروف عربی/فارسی و نیم‌فاصله: «ي→ی»، «ك→ک»، «نیم‌فاصله→فاصله»، «ـ→حذف»
 *    پس نه‌فاصله/فاصله و کیبورد عربی باعث از دست رفتن نتیجه نمی‌شود.
 */

const NORMALIZE: Array<[string, string]> = [
  ['\u064A', '\u06CC'], // ي عربی → ی فارسی
  ['\u0649', '\u06CC'], // ى → ی
  ['\u0643', '\u06A9'], // ك عربی → ک فارسی
  ['\u0629', '\u0647'], // ة → ه
  ['\u0640', ''], // کشیده (ـ) حذف
  ['\u200C', ' '], // نیم‌فاصله → فاصله
  ['\u200D', ''], // اتصال‌دهنده حذف
  ['\u200E', ''],
  ['\u200F', ''],
];

/** نرمال‌سازی عبارت جستجو (برای نمایش/مقایسه در سمت کلاینت هم قابل استفاده است) */
export function normalizeText(input: string): string {
  let out = String(input || '');
  for (const [from, to] of NORMALIZE) out = out.split(from).join(to);
  return out.replace(/[\s\u00A0]+/g, ' ').trim();
}

/** عبارت کلمه‌های جستجو بعد از نرمال‌سازی */
export function searchTerms(q?: string | null): string[] {
  return normalizeText(q || '')
    .split(' ')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);
}

/** ستون را با همان قواعد نرمال‌سازی، داخل SQL آماده می‌کند */
function normalizedColumn(col: string): string {
  let expr = col;
  for (const [from, to] of NORMALIZE) {
    if (!from) continue;
    expr = `replace(${expr}, '${from}', '${to}')`;
  }
  return expr;
}

/**
 * ساخت شرط جستجو برای چند ستون.
 * خروجی: { clause, params } که clause با ' AND ' شروع می‌شود و می‌تواند
 * مستقیم به شرط‌های قبلی چسبانده شود (اگر جستجو خالی باشد، رشته خالی است).
 */
export function searchClause(cols: string[], q?: string | null): { clause: string; params: any[] } {
  const terms = searchTerms(q);
  if (!terms.length || !cols.length) return { clause: '', params: [] };
  const params: any[] = [];
  const parts = terms.map((term) => {
    const ors = cols.map((c) => `${normalizedColumn(c)} LIKE ?`);
    for (let i = 0; i < cols.length; i++) params.push(`%${term}%`);
    return '(' + ors.join(' OR ') + ')';
  });
  return { clause: ' AND ' + parts.join(' AND '), params };
}
