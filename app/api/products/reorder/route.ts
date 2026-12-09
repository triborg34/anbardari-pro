import { NextRequest } from 'next/server';
import { run, tx } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

/**
 * ذخیره‌سازی ترتیب جدید کالاها پس از Drag & Drop.
 * بدنه: { ids: number[] } — شناسه‌ها به ترتیب نمایش جدید (از بالا به پایین).
 */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('products');
    const body = await req.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body.ids)
      ? body.ids.map(Number).filter((n: number) => Number.isFinite(n) && n > 0)
      : [];
    if (!ids.length) return fail('ترتیب ارسالی نامعتبر است');

    tx(() => {
      ids.forEach((id, i) => {
        run('UPDATE products SET sort_order = ? WHERE id = ?', i + 1, id);
      });
    });
    logAudit(user, 'تغییر ترتیب کالاها', 'products', `تعداد ${ids.length} کالا`);
    return ok({ count: ids.length });
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}
