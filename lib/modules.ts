export const MODULES: { key: string; label: string; group: string }[] = [
  { key: 'dashboard', label: 'داشبورد', group: 'عمومی' },
  { key: 'persons', label: 'اشخاص', group: 'تعاریف' },
  { key: 'person_groups', label: 'گروه اشخاص', group: 'تعاریف' },
  { key: 'warehouses', label: 'انبارها', group: 'تعاریف' },
  { key: 'units', label: 'واحدها', group: 'تعاریف' },
  { key: 'products', label: 'محصولات', group: 'محصولات' },
  { key: 'formulas', label: 'فرمول تولید/تجزیه', group: 'محصولات' },
  { key: 'stock', label: 'کالاهای انبار', group: 'انبارگردانی' },
  { key: 'receipt', label: 'ورود کالا', group: 'انبارگردانی' },
  { key: 'issue', label: 'خروج کالا', group: 'انبارگردانی' },
  { key: 'return_in', label: 'برگشت از ورود', group: 'انبارگردانی' },
  { key: 'return_out', label: 'برگشت از خروج', group: 'انبارگردانی' },
  { key: 'transfer', label: 'انتقال بین انبارها', group: 'انبارگردانی' },
  { key: 'production', label: 'تولید کالا', group: 'انبارگردانی' },
  { key: 'decomposition', label: 'تجزیه کالا', group: 'انبارگردانی' },
  { key: 'purchase_request', label: 'درخواست خرید', group: 'انبارگردانی' },
  { key: 'quick_issue', label: 'خروج سریع (بارکد)', group: 'انبارگردانی' },
  { key: 'proformas', label: 'پیش فاکتورها', group: 'فروش' },
  { key: 'reports', label: 'گزارشات', group: 'گزارشات' },
  { key: 'manager', label: 'نمای مدیریت انبارها', group: 'گزارشات' },
  { key: 'users', label: 'کاربران', group: 'مدیریت' },
  { key: 'audit', label: 'تاریخچه عملیات', group: 'مدیریت' },
  { key: 'backup', label: 'پشتیبان‌گیری', group: 'مدیریت' },
  { key: 'settings', label: 'تنظیمات', group: 'مدیریت' },
  { key: 'tools', label: 'امکانات', group: 'امکانات' },
];

export const MODULE_KEYS = MODULES.map((m) => m.key);

/** برچسب بخش‌های غیرماژولی که در تاریخچهٔ عملیات ثبت می‌شوند */
const EXTRA_LABELS: Record<string, string> = {
  auth: 'ورود و خروج کاربران',
  guide: 'آموزش سیستم',
};

export function moduleLabel(key: string) {
  return MODULES.find((m) => m.key === key)?.label || EXTRA_LABELS[key] || key;
}
