import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { createDocument, getDocument } from '@/lib/docs';
import { all, one, run } from '@/lib/db';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const doc = getDocument(Number(id));
    if (doc.type !== 'purchase_request') return fail('فقط درخواست خرید قابل تبدیل است');
    const user = await requireUser('receipt');
    const body = await req.json().catch(() => ({}));

    const items = (doc.items || []).map((i: any) => ({
      product_id: i.product_id,
      qty: Number(i.qty),
      price: Number(i.price || 0),
      note: i.note || '',
    }));

    const res = createDocument(
      {
        type: 'receipt',
        date: body.date || new Date().toISOString().slice(0, 10),
        person_id: doc.person_id,
        warehouse_id: body.warehouse_id || doc.warehouse_id,
        note: `تبدیل از درخواست خرید ${doc.number}`,
        items,
      },
      user
    );
    run('UPDATE documents SET converted_from = ? WHERE id = ?', doc.id, res.id);
    if (!res.number) {
      const created = one<any>('SELECT number FROM documents WHERE id = ?', res.id);
      res.number = created?.number || '';
    }
    logAudit(user, 'تبدیل درخواست خرید به ورود', 'purchase_request', `${doc.number} → ${res.number}`);
    return ok(res);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
