import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/api';
import { getProforma, getUserSignature } from '@/lib/proformas';
import { getSettings } from '@/lib/settings';
import { renderProformaHtml } from '@/lib/proformaHtml';
import { htmlToPdf } from '@/lib/proformaPdf';
import { formatJalali } from '@/lib/format';
import { PROFORMA_STATUS } from '@/lib/proformaMath';
import { numberToWordsFa } from '@/lib/words';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

function xlsxBuffer(pf: any, st: Record<string, string>, user: any): Buffer {
  const cur = st.proforma_currency || 'ریال';
  const terms = pf.payment_terms || 'نقدی';
  const t = pf.totals || {};
  const aoa: any[][] = [];

  aoa.push([st.proforma_title || 'پیش فاکتور فروش']);
  aoa.push(['شماره', pf.number || '', 'تاریخ', pf.date ? formatJalali(pf.date) : '', 'اعتبار تا', pf.valid_until ? formatJalali(pf.valid_until) : '']);
  aoa.push(['وضعیت', PROFORMA_STATUS[pf.status as keyof typeof PROFORMA_STATUS]?.label || '', 'شرایط پرداخت', terms, '', '']);
  aoa.push([]);
  aoa.push(['مشخصات خریدار']);
  aoa.push(['نام شخص حقیقی / حقوقی', pf.buyer_name || '', 'شماره اقتصادی', pf.buyer_economic_code || '', 'شناسه ملی', pf.buyer_national_id || '']);
  aoa.push(['تلفن', pf.buyer_phone || '', 'شماره همراه', pf.buyer_mobile || '', 'نشانی', pf.buyer_address || '']);
  aoa.push([]);
  aoa.push(['مشخصات فروشنده']);
  aoa.push(['نام شخص حقیقی / حقوقی', pf.seller_name || st.company_name || '', 'شماره اقتصادی', pf.seller_economic_code || st.economic_code || '', 'شناسه ملی', pf.seller_national_id || st.national_id || '']);
  aoa.push(['تلفن', pf.seller_phone || st.company_phone || '', 'نشانی', pf.seller_address || st.company_address || '', '', '']);
  aoa.push([]);

  const hasDiscount = String(pf.has_discount ?? '1') !== '0';
  const head = ['ردیف', 'نام کالا', 'شرح کالا یا خدمات', 'مقدار', 'واحد', `مبلغ واحد (${cur})`];
  if (hasDiscount) head.push(`تخفیف (${cur})`);
  head.push(`مبلغ کل (${cur})`, `مبلغ کل پس از مالیات ارزش افزوده (${cur})`);
  aoa.push(head);

  (pf.items || []).forEach((it: any, i: number) => {
    const line = (Number(it.qty) || 0) * (Number(it.price) || 0);
    const disc = Number(it.discount) || 0;
    const after = line - disc;
    const tax = (after * (Number(it.tax_rate) || 0)) / 100;
    const row: any[] = [
      i + 1,
      it.name || '',
      it.description || '',
      Number(it.qty) || 0,
      it.unit_name || '',
      Number(it.price) || 0,
    ];
    if (hasDiscount) row.push(disc);
    row.push(after, after + tax);
    aoa.push(row);
  });

  aoa.push([]);
  const totalRow: any[] = ['جمع کل پیش فاکتور', '', '', t.totalQty ?? '', '', '' ];
  if (hasDiscount) totalRow.push(t.totalDiscount ?? 0);
  totalRow.push(t.taxable ?? 0, t.grandTotal ?? 0);
  aoa.push(totalRow);
  const grandRow: any[] = ['جمع مبلغ کل پس از مالیات', '', '', '', '', ''];
  if (hasDiscount) grandRow.push('');
  grandRow.push('', t.grandTotal ?? 0);
  aoa.push(grandRow);
  aoa.push(['به حروف', numberToWordsFa(Math.round(Number(t.grandTotal) || 0), 'rial')]);
  if (pf.note) aoa.push(['توضیحات', pf.note]);
  aoa.push(['مهر و امضای خریدار', '', '', 'مهر و امضای فروشنده خدمات', user?.full_name || '', user?.title || '']);
  aoa.push([st.proforma_footer || '']);

  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = [
    { wch: 6 }, { wch: 24 }, { wch: 34 }, { wch: 8 }, { wch: 8 },
    { wch: 16 }, { wch: 14 }, { wch: 18 }, { wch: 26 },
  ];
  const wb = XLSX.utils.book_new();
  (wb as any).Workbook = { Views: [{ RTL: true }] };
  XLSX.utils.book_append_sheet(wb, ws, 'پیش فاکتور');
  return XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
}

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const sessionUser = await requireUser('proformas');
    const { id } = await ctx.params;
    const pf = getProforma(Number(id));
    if (!pf) return fail('پیش فاکتور یافت نشد', 404);
    const st = getSettings();
    const sp = req.nextUrl.searchParams;
    const format = (sp.get('format') || 'xlsx').toLowerCase();
    const sigUser = Number(sp.get('signature_user_id') || pf.signature_user_id || sessionUser.id);
    const signature = getUserSignature(sigUser);
    const base = `proforma-${(pf.number || pf.id).toString().replace(/[^\w\-]+/g, '_')}`;
    const fifa8 = encodeURIComponent(`${base}`);

    if (format === 'pdf') {
      const html = renderProformaHtml({
        proforma: pf,
        settings: st,
        signature: pf.show_signature === 0 ? null : signature,
      });
      const buf = await htmlToPdf(html);
      if (!buf) {
        return NextResponse.json(
          {
            error: 'ساخت PDF در سرور ممکن نشد (Chrome/Edge پیدا نشد). از دکمه «پیش‌نمایش و چاپ» و گزینه Save as PDF استفاده کنید.',
            fallback: 'print',
          },
          { status: 501 }
        );
      }
      return new NextResponse(buf, {
        headers: {
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename*=UTF-8''${fifa8}.pdf`,
        },
      });
    }

    if (format === 'html') {
      const html = renderProformaHtml({
        proforma: pf,
        settings: st,
        signature: pf.show_signature === 0 ? null : signature,
      });
      return new NextResponse(html, {
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Disposition': `attachment; filename*=UTF-8''${fifa8}.html`,
        },
      });
    }

    const buf = xlsxBuffer(pf, st, signature);
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename*=UTF-8''${fifa8}.xlsx`,
      },
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
