/**
 * پوستهٔ کاربری (روشن/تیره + رنگ اصلی).
 * این فایل هم در سرور و هم در کلاینت استفاده می‌شود، پس نباید به کتابخانه‌های
 * سروری وابستگی داشته باشد.
 */

export type ThemeMode = 'light' | 'dark';

export type ThemePreference = {
  mode: ThemeMode;
  /** رنگ اصلی؛ رشتهٔ خالی یعنی رنگ پیش‌فرض سیستم */
  color: string;
};

export const DEFAULT_THEME: ThemePreference = { mode: 'light', color: '#2563eb' };

/** رنگ‌های آماده برای تعویض سریع پوسته */
export const THEME_COLORS: { label: string; value: string }[] = [
  { label: 'آبی', value: '#2563eb' },
  { label: 'سبز', value: '#16a34a' },
  { label: 'فیروزه‌ای', value: '#0d9488' },
  { label: 'قرمز', value: '#dc2626' },
  { label: 'نارنجی', value: '#ea580c' },
  { label: 'بنفش', value: '#7c3aed' },
  { label: 'صورتی', value: '#db2777' },
  { label: 'خاکستری', value: '#475569' },
];

export function normalizeMode(v: any): ThemeMode {
  return v === 'dark' ? 'dark' : 'light';
}

/** فقط رنگ‌های HEX معتبر پذیرفته می‌شوند (جلوگیری از تزریق CSS) */
export function normalizeColor(v: any, fallback = ''): string {
  const s = String(v ?? '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    const [, r, g, b] = s;
    return `#${r}${r}${g}${g}${b}${b}`.toLowerCase();
  }
  return fallback;
}

/**
 * رنگ‌های مشتق‌شده برای حالت تیره/روشن.
 * از آن‌ها هم در توکن‌های antd و هم در متغیرهای CSS استفاده می‌شود.
 */
export function themePalette(mode: ThemeMode) {
  return mode === 'dark'
    ? {
        bg: '#0b1220',
        panel: '#131c2e',
        panelSoft: '#182238',
        border: '#25324a',
        popupBorder: '#46587a',
        text: '#e6edf6',
        muted: '#94a3b8',
        header: '#131c2e',
        zebra: '#16203460',
        hover: '#1d2b44',
      }
    : {
        bg: '#f5f7fb',
        panel: '#ffffff',
        panelSoft: '#f8fafc',
        border: '#e5e7eb',
        popupBorder: '#bcc7d8',
        text: '#1f2937',
        muted: '#6b7280',
        header: '#ffffff',
        zebra: '#f1f5f9',
        hover: '#e8f1ff',
      };
}

/** یک رنگ روشن‌تر/تیره‌تر برای حالت hover و پس‌زمینهٔ انتخاب‌شده */
export function tint(hex: string, amount: number): string {
  const c = normalizeColor(hex, '#2563eb');
  const n = parseInt(c.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const f = (v: number) => {
    const out = amount >= 0 ? v + (255 - v) * amount : v * (1 + amount);
    return Math.max(0, Math.min(255, Math.round(out)));
  };
  return `#${[f(r), f(g), f(b)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}
