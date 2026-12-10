/**
 * تولید HTML مستقل «پیش فاکتور» با قالب A4 افقی.
 * همین خروجی هم برای پیش‌نمایش/چاپ در مرورگر و هم برای ساخت فایل PDF در سرور استفاده می‌شود،
 * پس ظاهر چاپ و PDF دقیقاً یکسان است.
 */
import fs from 'fs';
import path from 'path';
import { formatJalali } from './format';
import { numberToWordsFa } from './words';

export type ProformaHtmlInput = {
  proforma: any;
  settings: Record<string, string>;
  signature?: { full_name?: string; signature?: string; stamp?: string; title?: string } | null;
  autoPrint?: boolean;
  title?: string;
};

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

function esc(v: any): string {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function faDigits(s: string) {
  return s.replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

function makeFmt(persianNumbers: boolean) {
  // مبلغ دقیقاً همان مقدار ذخیره‌شده است؛ هیچ گرد کردنی انجام نمی‌شود.
  // اعشار فقط اگر وجود داشته باشد نمایش داده می‌شود (بدون صفرهای اضافی).
  const money = (v: any) => {
    const n = Number(v);
    const val = Number.isFinite(n) ? n : 0;
    const s = val.toLocaleString('en-US', { maximumFractionDigits: 10, useGrouping: true });
    return persianNumbers ? faDigits(s) : s;
  };
  const qty = (v: any) => {
    const n = Number(v);
    const val = Number.isFinite(n) ? n : 0;
    const s = val.toLocaleString('en-US', { maximumFractionDigits: 10, useGrouping: false });
    return persianNumbers ? faDigits(s) : s;
  };
  const num = (v: any) => (persianNumbers ? faDigits(String(v ?? '')) : String(v ?? ''));
  return { money, qty, num };
}

/** فونت وزیرمتن به صورت base64 تا خروجی PDF و چاپ مستقل از فونت‌های نصب‌شده باشد */
let fontCache: { regular: string; bold: string } | null = null;
function fontCss(): string {
  try {
    if (!fontCache) {
      const dir = path.join(process.cwd(), 'assets', 'fonts');
      const read = (f: string) => {
        try {
          return `data:font/woff2;base64,${fs.readFileSync(path.join(dir, f)).toString('base64')}`;
        } catch {
          return '';
        }
      };
      fontCache = { regular: read('Vazirmatn-Regular.woff2'), bold: read('Vazirmatn-Bold.woff2') };
    }
    const src = fontCache;
    if (!src.regular && !src.bold) return '';
    return `
  @font-face { font-family: 'VazirPF'; font-weight: 400; font-style: normal; src: url('${src.regular}') format('woff2'); }
  @font-face { font-family: 'VazirPF'; font-weight: 700; font-style: normal; src: url('${src.bold}') format('woff2'); }`;
  } catch {
    return '';
  }
}

const CSS = (borderColor: string) => `
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; background: #f1f5f9; }
  body {
    font-family: 'VazirPF', Vazirmatn, Tahoma, 'Segoe UI', sans-serif;
    color: #0f172a; font-size: 10.5px; direction: rtl;
  }
  .sheet {
    width: 281mm; min-height: 194mm; margin: 8mm auto; background: #fff; padding: 0;
    display: flex; flex-direction: column; direction: rtl;
  }
  table { width: 100%; border-collapse: collapse; }
  td, th { border: 1px solid ${borderColor}; padding: 2.5px 5px; vertical-align: middle; }
  .head { border: none; margin-bottom: 3mm; }
  .head td { border: none; padding: 0; vertical-align: top; }
  .head .r-col { width: 30%; font-size: 10px; line-height: 1.9; }
  .head .c-col { text-align: center; }
  .head .l-col { width: 30%; text-align: left; }
  .doc-title { color: #0b6b35; font-size: 20px; font-weight: 700; letter-spacing: .2px; }
  .doc-sub { font-size: 11px; font-weight: 700; margin-top: 2px; }
  .logo-img { max-height: 17mm; max-width: 40mm; object-fit: contain; }
  .logo-cell { width: 42mm; text-align: center; vertical-align: middle; background: #fff; }
  .logo-cell .logo-img { max-height: 20mm; max-width: 38mm; }
  .logo-cell-empty .logo-hint { color: #cbd5e1; font-size: 8.5px; }
  .logo-cell-empty { background: #f8fafc; }
  /* ستون خالی هم‌عرض لوگو؛ قاب شفاف تا محاسبهٔ عرض ستون‌ها عیناً مثل بلوک فروشنده باشد */
  .logo-spacer { width: 42mm; border: 1px solid transparent !important; background: transparent; }
  .bar {
    background: #1f3f77; color: #fff; text-align: center; font-weight: 700; font-size: 10.5px;
    padding: 2.5px 0; border: 1px solid #16233c;
  }
  .info { table-layout: fixed; }
  .info .lbl { background: #dbe4f5; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .info td { height: 17px; overflow: hidden; }
  .items th { background: #dbe4f5; font-weight: 700; font-size: 9.5px; line-height: 1.5; text-align: center; }
  .items td { height: 17px; font-size: 10px; }
  .items td.c { text-align: center; }
  .items td.m { text-align: left; font-variant-numeric: tabular-nums; }
  .items td.desc { line-height: 1.45; }
  .items .sub-desc { color: #475569; font-size: 8.5px; margin-top: 1px; }
  .items tbody tr:nth-child(even) td { background: #f4f7fd; }
  .items tfoot td { background: #dbe4f5; font-weight: 700; }
  .row-index { color: #64748b; }
  .terms td { background: #eef2fb; }
  .terms .lbl { background: #dbe4f5; font-weight: 700; white-space: nowrap; }
  /*
   * جدول با border-collapse کار می‌کند؛ لبه‌های مشترک با سلول‌های مجاور
   * بلعیده می‌شوند و border عادی روی یک سمت نازک می‌ماند.
   * outline (با آفست منفی) روی borderها کشیده می‌شود و هر چهار طرف یکسان می‌شود.
   */
  /*
   * جدول با border-collapse کار می‌کند و border خانهٔ مشترک با سلول مجاور
   * روی یک سمت نازک بلعیده می‌شود. بنابراین قاب ضخیم را روی یک div داخلی
   * می‌کشیم تا مستقل از جدول باشد و هر چهار طرف دقیقاً یکسان دیده شود.
   */
  .grand-box { background: #fff; padding: 0; }
  .grand-inner {
    border: 1.8px solid #0f172a; background: #fff; color: #000; text-align: center;
    padding: 3px 4px; height: 100%; box-sizing: border-box;
  }
  .grand-box .grand-label { font-size: 9px; font-weight: 700; color: #000; }
  .grand-box .amount { font-size: 15px; font-weight: 800; color: #000; line-height: 1.5; }
  .words { font-size: 9px; color: #000; line-height: 1.6; }
  .words .amount { font-size: 12.5px; font-weight: 800; color: #000; }
  .sign { margin-top: 3mm; }
  .sign td { height: 30mm; vertical-align: top; font-size: 9.5px; color: #334155; }
  .sign .sign-label { font-weight: 700; color: #0f172a; }
  .sign .area { position: relative; height: 26mm; margin-top: 1mm; }
  .sign .area .stamp { position: absolute; inset-inline-start: 4mm; bottom: 0; max-height: 24mm; max-width: 34mm; opacity: .95; }
  .sign .area .signature { position: absolute; inset-inline-end: 6mm; bottom: 2mm; max-height: 17mm; max-width: 40mm; }
  .sign .who { position: absolute; inset-inline-end: 6mm; bottom: 0; font-size: 8.5px; color: #475569; }
  .foot { margin-top: 2mm; font-size: 8.5px; color: #475569; text-align: center; line-height: 1.7; }
  .placeholder { color: #b6c2d6; }
  @page { size: A4 landscape; margin: 6mm; }
  @media print {
    html, body { background: #fff; }
    .sheet { margin: 0; width: auto; min-height: auto; }
    .no-print { display: none !important; }
  }
`;

/** یک ردیف خالی برای پرکردن جدول تا شش ردیف (شبیه فرم چاپی) */
function emptyRows(count: number, min: number, cols: number) {
  let out = '';
  for (let i = count + 1; i <= min; i++) {
    out += `<tr><td class="c row-index">${i}</td>${'<td></td>'.repeat(cols - 1)}</tr>`;
  }
  return out;
}

/** نمایش مقدار خالی با خط تیره کم‌رنگ */
function val(v: any) {
  const s = String(v ?? '').trim();
  return s ? esc(s) : '<span class="placeholder">—</span>';
}

/**
 * جدول مشخصات یک طرف (خریدار یا فروشنده) — برای هر دو طرف دقیقاً یک شکل است.
 * ساختار: سطر ۱: نام | تلفن | شناسه ملی   /   سطر ۲: شماره همراه | نشانی
 * در صورت وجود لوگو، یک خانهٔ لوگو در ستون آخر با rowspan=2 قرار می‌گیرد.
 */
function partyTable(opts: {
  name: string;
  phone: string;
  mobile: string;
  nationalId: string;
  address: string;
  logo?: string;
  /**
   * خانهٔ ستون آخر (با rowspan=2):
   *  'logo'  → تصویر لوگو (یا کادر خالی با راهنما اگر لوگو نباشد)
   *  'spacer'→ خانهٔ بی‌قاب و شفاف، فقط برای هم‌تراز ماندن ستون‌ها با بلوک مقابل
   */
  logoSlot?: 'logo' | 'spacer';
}) {
  const logoCell =
    opts.logoSlot === 'spacer'
      ? `<td class="logo-spacer" rowspan="2"></td>`
      : opts.logo
        ? `<td class="logo-cell" rowspan="2"><img class="logo-img" src="${esc(opts.logo)}" alt="" /></td>`
        : opts.logoSlot === 'logo'
          ? `<td class="logo-cell logo-cell-empty" rowspan="2"><span class="logo-hint">لوگوی شرکت</span></td>`
          : '';
  // عرض ستون‌ها ثابت است تا بلوک خریدار و فروشنده دقیقاً یک شکل دربیایند
  const cols = `<colgroup>
      <col style="width:13%" /><col style="width:11%" /><col style="width:11%" />
      <col style="width:7%" /><col style="width:10%" /><col style="width:10%" />
      <col style="width:9%" /><col style="width:9%" /><col style="width:7%" />
      <col style="width:13%" />
    </colgroup>`;
  return `<table class="info">${cols}
    <tr>
      <td class="lbl">نام شخص حقیقی / حقوقی :</td><td colspan="2">${val(opts.name)}</td>
      <td class="lbl">تلفن :</td><td colspan="2">${val(opts.phone)}</td>
      <td class="lbl">شناسه ملی :</td><td colspan="2">${val(opts.nationalId)}</td>
      ${logoCell}
    </tr>
    <tr>
      <td class="lbl">شماره همراه :</td><td colspan="2">${val(opts.mobile)}</td>
      <td class="lbl">نشانی :</td><td colspan="5">${val(opts.address)}</td>
    </tr>
  </table>`;
}

export function renderProformaHtml(input: ProformaHtmlInput): string {
  const p = input.proforma || {};
  const st = input.settings || {};
  const persian = st.show_persian_numbers !== '0';
  const f = makeFmt(persian);
  const currency = st.proforma_currency || 'ریال';
  const totals = p.totals || {};
  const items: any[] = Array.isArray(p.items) ? p.items : [];
  const docTitle = input.title || st.proforma_title || 'پیش فاکتور فروش';

  const dateStr = p.date ? formatJalali(p.date, persian) : '';
  const validStr = p.valid_until ? formatJalali(p.valid_until, persian) : '';
  const terms = p.payment_terms || st.proforma_payment_terms || 'نقدی';
  const cash = /نقد/.test(terms);
  const logo = st.company_logo || '';
  const showSign = String(p.show_signature ?? st.proforma_show_signatures ?? '1') !== '0';
  // آیا این فاکتور تخفیف دارد؟ اگر خیر، ستون تخفیف در چاپ ساخته نمی‌شود
  const hasDiscount = String(p.has_discount ?? '1') !== '0';
  const colCount = hasDiscount ? 9 : 8;

  const rows = items
    .map((it, i) => {
      const line = (Number(it.qty) || 0) * (Number(it.price) || 0);
      const disc = Number(it.discount) || 0;
      const rate = Number(it.tax_rate) || 0;
      const after = line - disc;
      const tax = (after * rate) / 100;
      const final = after + tax;
      // ستون «مبلغ کل» = مبلغ پس از تخفیف (قبل از مالیات) و ستون آخر = پس از مالیات
      return `<tr>
        <td class="c row-index">${f.num(i + 1)}</td>
        <td class="desc">${esc(it.name)}</td>
        <td class="desc">${esc(it.description || '')}</td>
        <td class="c">${f.qty(it.qty)}</td>
        <td class="c">${esc(it.unit_name || '')}</td>
        <td class="m">${f.money(it.price)}</td>
        ${hasDiscount ? `<td class="m">${disc ? f.money(disc) : ''}</td>` : ''}
        <td class="m">${f.money(after)}</td>
        <td class="m">${f.money(final)}</td>
      </tr>`;
    })
    .join('');

  const itemsDiscount = Number(totals.itemsDiscount) || 0;
  const headerDiscount = Number(totals.headerDiscount) || 0;
  const totalDiscount = Number(totals.totalDiscount) || 0;
  const grand = Number(totals.grandTotal) || 0;
  const taxable = Number(totals.taxable) || 0;
  const taxTotal = Number(totals.tax) || 0;
  const words = (() => {
    try {
      return numberToWordsFa(Math.round(grand), 'rial');
    } catch {
      return '';
    }
  })();

  // ── پانویس: جایگزینی متغیرهای تاریخ ──
  // در متن «پانویس پیش‌فاکتور» می‌توان از {valid_until} و {date} استفاده کرد.
  const footerRaw = String(st.proforma_footer || '');
  const footerText = footerRaw
    .replace(/\{valid_until\}/g, validStr || '—')
    .replace(/\{date\}/g, dateStr || '—');

  const stampImg = input.signature?.stamp
    ? `<img class="stamp" src="${esc(input.signature.stamp)}" alt="" />`
    : '';
  const signImg = input.signature?.signature
    ? `<img class="signature" src="${esc(input.signature.signature)}" alt="" />`
    : '';
  const who = [input.signature?.full_name, input.signature?.title].filter(Boolean).join(' — ');

  return `<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${esc(docTitle)} ${esc(p.number || '')}</title>
<style>${fontCss()}${CSS(st.border_color || '#c7d2e4')}</style>
</head>
<body>
<div class="sheet">

  <table class="head"><tr>
    <td class="r-col">
      <div>تاریخ: <b>${esc(dateStr || '—')}</b></div>
      <div>شماره سریال: <b>${esc(p.number || '—')}</b></div>
      <div>اعتبار تا: <b>${esc(validStr || '—')}</b></div>
    </td>
    <td class="c-col">
      <div class="doc-title">${esc(docTitle)}</div>
      <div class="doc-sub">شرکت ${esc(p.seller_name || st.company_name || '')}</div>
    </td>
    <td class="l-col">&nbsp;</td>
  </tr></table>

  <div class="bar">مشخصات خریدار</div>
  ${partyTable({
    name: p.buyer_name || '',
    phone: p.buyer_phone || '',
    mobile: p.buyer_mobile || '',
    nationalId: p.buyer_national_id || '',
    address: p.buyer_address || '',
    // خانهٔ خالی هم‌عرض لوگو، تا ستون‌های دو بلوک دقیقاً هم‌تراز باشند
    logoSlot: 'spacer',
  })}

  <div class="bar" style="margin-top:2mm">مشخصات فروشنده</div>
  ${partyTable({
    name: p.seller_name || st.company_name || '',
    phone: p.seller_phone || st.company_phone || '',
    mobile: st.company_mobile || '',
    nationalId: p.seller_national_id || st.national_id || '',
    address: p.seller_address || st.company_address || '',
    logo,
    logoSlot: 'logo',
  })}

  <div class="bar" style="margin-top:2mm">مشخصات کالا یا خدمات</div>
  <table class="items">
    <thead><tr>
      <th style="width:5%">ردیف</th>
      <th style="width:22%">نام کالا</th>
      <th>شرح کالا یا خدمات</th>
      <th style="width:7%">مقدار</th>
      <th style="width:7%">واحد</th>
      <th style="width:12%">مبلغ واحد (${esc(currency)})</th>
      ${hasDiscount ? `<th style="width:10%">مبلغ تخفیف (${esc(currency)})</th>` : ''}
      <th style="width:12%">مبلغ کل (${esc(currency)})</th>
      <th style="width:13%">مبلغ کل پس از مالیات ارزش افزوده (${esc(currency)})</th>
    </tr></thead>
    <tbody>${rows}${emptyRows(items.length, 6, colCount)}</tbody>
    <tfoot>
      <tr>
        <td colspan="3" style="text-align:center">جمع کل پیش فاکتور</td>
        <td class="c">${f.qty(totals.totalQty ?? items.reduce((s, i) => s + (Number(i.qty) || 0), 0))}</td>
        <td></td>
        <td></td>
        ${hasDiscount ? `<td class="m">${totalDiscount ? f.money(totalDiscount) : ''}</td>` : ''}
        <td class="m">${f.money(taxable)}</td>
        <td class="m">${f.money(grand)}</td>
      </tr>
    </tfoot>
  </table>

  <table class="terms" style="margin-top:2mm">
    <tr>
      <td class="lbl" style="width:16%">شرایط و نحوه فروش :</td>
      <td style="width:24%">${esc(terms)}</td>
      <td class="c" style="width:9%">${cash ? '☑' : '☐'} نقدی</td>
      <td class="c" style="width:9%">${cash ? '☐' : '☑'} غیرنقدی</td>
      <td class="words">جمع کل به حروف : <span class="amount">${esc(words)}</span></td>
      <td class="grand-box" style="width:17%;padding:0;border:none">
        <div class="grand-inner">
          <div class="grand-label">جمع مبلغ کل پس از مالیات</div>
          <div class="amount">${f.money(grand)} ${esc(currency)}</div>
        </div>
      </td>
    </tr>
    ${
      hasDiscount
        ? `<tr>
      <td class="lbl">تخفیف کل :</td>
      <td class="m">${f.money(headerDiscount)}</td>
      <td class="lbl">تخفیف ردیف‌ها :</td>
      <td class="m">${f.money(itemsDiscount)}</td>
      <td class="lbl">جمع تخفیف :</td>
      <td class="m" style="text-align:center"><b>${f.money(totalDiscount)} ${esc(currency)}</b></td>
    </tr>
    <tr>
      <td class="lbl">مبلغ مشمول مالیات :</td>
      <td class="m" colspan="2">${f.money(taxable)} ${esc(currency)}</td>
      <td class="lbl">جمع مالیات و عوارض :</td>
      <td class="m" colspan="2">${f.money(taxTotal)} ${esc(currency)}</td>
    </tr>`
        : `<tr>
      <td class="lbl">مبلغ مشمول مالیات :</td>
      <td class="m" colspan="2">${f.money(taxable)} ${esc(currency)}</td>
      <td class="lbl">جمع مالیات و عوارض :</td>
      <td class="m" colspan="2">${f.money(taxTotal)} ${esc(currency)}</td>
    </tr>`
    }
    ${
      p.note
        ? `<tr><td class="lbl">توضیحات :</td><td colspan="5">${esc(p.note)}</td></tr>`
        : ''
    }
  </table>

  <table class="sign">
    <tr>
      <td style="width:50%">
        <div class="sign-label">مهر و امضای خریدار :</div>
        <div class="area"></div>
      </td>
      <td style="width:50%">
        <div class="sign-label">مهر و امضای فروشنده :</div>
        <div class="area">
          ${showSign ? stampImg + signImg : ''}
          ${showSign && who ? `<div class="who">${esc(who)}</div>` : ''}
        </div>
      </td>
    </tr>
  </table>

  <div class="foot">${esc(footerText)}</div>
</div>
${input.autoPrint ? '<script>window.addEventListener("load",function(){setTimeout(function(){window.print();},250);});</script>' : ''}
</body>
</html>`;
}
