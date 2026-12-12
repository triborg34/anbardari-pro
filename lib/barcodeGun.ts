'use client';

/**
 * پشتیبانی از بارکدخوان‌های USB (HID) مثل Honeywell Voyager XP 1250g.
 *
 * این بارکدخوان‌ها در ویندوز/لینوکس مثل یک کیبورد شناسایی می‌شوند: کاراکترها را
 * با سرعت زیاد تایپ می‌کنند و در پایان یک Enter (یا Tab) می‌فرستند.
 * این ماژول همان الگو را تشخیص می‌دهد و کد خوانده‌شده را به «هدف اسکن» صفحه
 * تحویل می‌دهد؛ اگر هدفی ثبت نشده باشد، رفتار طبیعی کیبورد دست‌نخورده می‌ماند
 * تا کد در همان کادری که فوکوس دارد نوشته شود.
 */

export type ScanOptions = {
  enabled: boolean;
  /** حداقل طول کد برای اینکه «اسکن» شمرده شود */
  minLength: number;
  /** حداکثر فاصلهٔ مجاز بین دو کلید (میلی‌ثانیه) تا اسکن محسوب شود */
  maxGap: number;
  /** اگر بارکدخوان در پایان Enter/Tab نفرستد: خودکار بعد از توقف تایپ، کد را تحویل بده */
  autoFlush: boolean;
};

export const DEFAULT_SCAN_OPTIONS: ScanOptions = { enabled: true, minLength: 4, maxGap: 90, autoFlush: false };

export type ScanTarget = (code: string) => void;

const TEXT_INPUT_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function isTextInput(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return !!(el as HTMLElement).isContentEditable;
  const type = ((el as HTMLInputElement).type || 'text').toLowerCase();
  return ['text', 'search', 'tel', 'number', 'password', 'email', 'url', ''].includes(type);
}

/**
 * شنوندهٔ سراسری بارکدخوان.
 * - اگر تابع `onScan` ثبت شده باشد (صفحهٔ جاری یا مودال باز)، کد به آن داده می‌شود
 *   و کلیدها از تایپ عادی حذف می‌شوند.
 * - در غیر این صورت، اگر فوکوس روی یک کادر متنی باشد، اسکن مثل تایپ معمولی در همان
 *   کادر نوشته می‌شود (رفتار «هرجا که لازم است»).
 * - اگر هیچ‌کدام نبود، `onFallback` صدا زده می‌شود.
 */
export function attachBarcodeGun(
  getOptions: () => ScanOptions,
  getTarget: () => ScanTarget | null,
  onFallback: (code: string) => void
): () => void {
  let buf = '';
  let startedAt = 0;
  let lastAt = 0;
  let lastKeyGap = 0;
  let flushTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = () => {
    if (flushTimer) clearTimeout(flushTimer);
    flushTimer = null;
  };

  const reset = () => {
    clearTimer();
    buf = '';
    startedAt = 0;
    lastAt = 0;
    lastKeyGap = 0;
  };

  const flush = (): { code: string; isScan: boolean } | null => {
    const code = buf;
    const gaps = lastKeyGap;
    const isScan = code.length > 0 && gaps <= getOptions().maxGap && code.length >= getOptions().minLength;
    reset();
    if (!code) return null;
    return { code, isScan };
  };

  /** تحویل کد اسکن‌شده به هدف صفحه یا رفتار پیش‌فرض */
  const deliver = (code: string) => {
    const target = getTarget();
    if (target) {
      target(code);
      return;
    }
    if (isTextInput(document.activeElement)) return;
    onFallback(code);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const opts = getOptions();
    if (!opts.enabled) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;

    const now = performance.now();

    // پایان بارکد: Enter یا Tab
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (!buf) return;
      const res = flush();
      if (!res) return;
      if (!res.isScan) return; // تایپ دستی کاربر — کاری نکن
      if (getTarget() || !isTextInput(document.activeElement)) {
        e.preventDefault();
        e.stopPropagation();
      }
      deliver(res.code);
      return;
    }

    if (e.key === 'Backspace') {
      if (buf) buf = buf.slice(0, -1);
      return;
    }

    if (e.key.length !== 1) return; // Shift, Arrow, … را نادیده بگیر
    if (e.repeat) return;

    // اگر فاصله از کلید قبلی زیاد بود، اسکن جدید شروع شده
    if (lastAt && now - lastAt > opts.maxGap) buf = '';
    if (!buf) startedAt = now;
    lastKeyGap = lastAt ? now - lastAt : 0;
    lastAt = now;
    buf += e.key;

    // بارکدخوان‌هایی که Enter نمی‌فرستند: بعد از توقف تایپ، خودکار تحویل بده
    clearTimer();
    if (opts.autoFlush) {
      flushTimer = setTimeout(() => {
        const res = flush();
        if (res && res.isScan) deliver(res.code);
        else reset();
      }, Math.max(120, opts.maxGap * 2));
    }

    // اگر ردیف خیلی طولانی شد، احتمالاً اسکن نیست
    if (buf.length > 128) reset();
  };

  // اگر کاربر جای دیگری کلیک کرد یا پنجره عوض شد، بافر پاک شود
  const onBlur = () => reset();
  const onFocusIn = (e: FocusEvent) => {
    // فوکوس به کادر متنی جدید → اسکن جدید
    if (isTextInput(e.target as Element)) reset();
  };

  document.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('blur', onBlur);
  document.addEventListener('focusin', onFocusIn, true);
  return () => {
    document.removeEventListener('keydown', onKeyDown, true);
    window.removeEventListener('blur', onBlur);
    document.removeEventListener('focusin', onFocusIn, true);
  };
}

/** خواندن تنظیمات بارکدخوان از تنظیمات سیستم */
export function scanOptionsFrom(settings: Record<string, any> | undefined | null): ScanOptions {
  const s = settings || {};
  const enabled = s.scan_enabled === undefined ? true : String(s.scan_enabled) !== '0';
  const minLength = Math.max(1, Number(s.scan_min_len) || DEFAULT_SCAN_OPTIONS.minLength);
  const maxGap = Math.max(10, Number(s.scan_max_gap) || DEFAULT_SCAN_OPTIONS.maxGap);
  const autoFlush = String(s.scan_auto_flush ?? '0') === '1';
  return { enabled, minLength, maxGap, autoFlush };
}
