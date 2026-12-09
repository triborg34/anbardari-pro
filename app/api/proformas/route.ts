import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { listProformas, saveProforma, nextProformaNumber, listSignatureUsers, getUserSignature } from '@/lib/proformas';
import { getSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUser('proformas');
    const sp = req.nextUrl.searchParams;
    const filters = {
      q: sp.get('q') || '',
      status: sp.get('status') || '',
      from: sp.get('from') || '',
      to: sp.get('to') || '',
      limit: Number(sp.get('limit') || 500),
    };
    const st = getSettings();
    return ok({
      rows: listProformas(filters),
      meta: {
        next_number: nextProformaNumber(sp.get('date') || new Date().toISOString().slice(0, 10)),
        tax_rate: st.proforma_tax_rate || '0',
        payment_terms: st.proforma_payment_terms || 'نقدی',
        signature_users: listSignatureUsers(),
        my_signature: getUserSignature(user.id),
        company: {
          name: st.company_name || '',
          phone: st.company_phone || '',
          address: st.company_address || '',
          economic_code: st.economic_code || '',
          national_id: st.national_id || '',
        },
      },
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('proformas');
    const body = await req.json();
    const saved = saveProforma(body, user);
    logAudit(user, 'ثبت پیش فاکتور', 'proformas', `پیش فاکتور ${saved?.number || ''}`);
    return ok(saved);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
