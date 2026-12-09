import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/api';
import { getProforma, getUserSignature } from '@/lib/proformas';
import { getSettings } from '@/lib/settings';
import { renderProformaHtml } from '@/lib/proformaHtml';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireUser('proformas');
    const { id } = await ctx.params;
    const pf = getProforma(Number(id));
    if (!pf) return fail('پیش فاکتور یافت نشد', 404);
    const st = getSettings();
    const sp = req.nextUrl.searchParams;
    const sigUser = Number(sp.get('signature_user_id') || pf.signature_user_id || user.id);
    const html = renderProformaHtml({
      proforma: pf,
      settings: st,
      signature: pf.show_signature === 0 ? null : getUserSignature(sigUser),
      autoPrint: sp.get('print') === '1',
    });
    const download = sp.get('download') === '1';
    return new NextResponse(html, {
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        ...(download
          ? { 'Content-Disposition': `attachment; filename="proforma-${pf.number || pf.id}.html"` }
          : {}),
      },
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
