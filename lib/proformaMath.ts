/**
 * محاسبات و ثابت‌های پیش فاکتور.
 * این فایل «خالص» است (بدون دیتابیس) تا هم در سرور و هم در مرورگر قابل استفاده باشد.
 */

export type ProformaStatus = 'draft' | 'sent' | 'accepted' | 'rejected' | 'invoiced';

export const PROFORMA_STATUS: Record<ProformaStatus, { label: string; color: string }> = {
  draft: { label: 'پیش‌نویس', color: 'default' },
  sent: { label: 'ارسال شده', color: 'blue' },
  accepted: { label: 'تأیید خریدار', color: 'green' },
  rejected: { label: 'رد شده', color: 'red' },
  invoiced: { label: 'فاکتور شده', color: 'purple' },
};

export const PROFORMA_STATUS_OPTIONS = (Object.keys(PROFORMA_STATUS) as ProformaStatus[]).map((k) => ({
  value: k,
  label: PROFORMA_STATUS[k].label,
}));

export type ProformaItem = {
  id?: number;
  product_id?: number | null;
  code?: string;
  name: string;
  description?: string;
  unit_name?: string;
  qty: number;
  price: number;
  discount: number;
  tax_rate: number;
  sort_order?: number;
};

export type ProformaTotals = {
  subtotal: number;       // جمع مبلغ کل ردیف‌ها (قبل از تخفیف)
  itemsDiscount: number;  // جمع تخفیف ردیف‌ها
  headerDiscount: number; // تخفیف کل فاکتور
  totalDiscount: number;  // جمع همه تخفیف‌ها
  tax: number;            // جمع مالیات و عوارض
  taxable: number;        // مبلغ پس از تخفیف (مشمول مالیات)
  grandTotal: number;     // مبلغ قابل پرداخت
  totalQty: number;       // جمع مقدار
};

function rnd(v: number, digits: number) {
  const f = Math.pow(10, digits);
  return Math.round((Number(v) || 0) * f) / f;
}

/**
 * جمع‌های پیش فاکتور.
 * نرخ مالیات هر ردیف اگر تعیین نشده باشد از نرخ پیش‌فرض فاکتور استفاده می‌شود.
 */
export function computeTotals(
  items: ProformaItem[],
  headerDiscount = 0,
  defaultTaxRate = 0,
  digits = 2
): ProformaTotals {
  let subtotal = 0;
  let itemsDiscount = 0;
  let tax = 0;
  let afterAll = 0;
  let totalQty = 0;

  for (const it of items) {
    const qty = Number(it.qty) || 0;
    const price = Number(it.price) || 0;
    const line = rnd(qty * price, digits);
    const disc = Math.min(rnd(Number(it.discount) || 0, digits), line);
    const rate =
      it.tax_rate === undefined || it.tax_rate === null || (it.tax_rate as any) === ''
        ? Number(defaultTaxRate) || 0
        : Number(it.tax_rate) || 0;
    const after = line - disc;
    subtotal += line;
    itemsDiscount += disc;
    afterAll += after;
    totalQty += qty;
    tax += rnd((after * rate) / 100, digits);
  }

  const afterRound = rnd(afterAll, digits);
  const hd = Math.min(Math.max(0, rnd(Number(headerDiscount) || 0, digits)), Math.max(0, afterRound));
  return {
    subtotal: rnd(subtotal, digits),
    itemsDiscount: rnd(itemsDiscount, digits),
    headerDiscount: hd,
    totalDiscount: rnd(itemsDiscount + hd, digits),
    tax: rnd(tax, digits),
    taxable: rnd(afterRound - hd, digits),
    grandTotal: rnd(afterRound - hd + tax, digits),
    totalQty: rnd(totalQty, 3),
  };
}
