import { NextRequest } from 'next/server';
import { all, one, run, tx, getDb } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('backup');
    const body = await req.json();
    const action = body.action;

    if (action === 'optimize') {
      const before = getDb().pragma('page_count', { simple: true }) as number;
      getDb().exec('VACUUM');
      logAudit(user, 'بهینه‌سازی پایگاه داده', 'backup', 'VACUUM');
      return ok({ before });
    }

    if (action === 'new_fiscal_year') {
      const endDate: string = body.end_date;
      if (!endDate) return fail('تاریخ پایان سال مالی الزامی است');
      const res = tx(() => {
        const rows = all<any>(
          `SELECT wi.warehouse_id, wi.product_id,
                  COALESCE(wi.initial_qty,0) + COALESCE((
                    SELECT SUM(qty_in) - SUM(qty_out) FROM movements m
                    WHERE m.warehouse_id = wi.warehouse_id AND m.product_id = wi.product_id AND m.date <= ?
                  ),0) AS stock
           FROM warehouse_items wi`,
          endDate
        );
        for (const r of rows) {
          run('UPDATE warehouse_items SET initial_qty = ? WHERE warehouse_id = ? AND product_id = ?',
            Number(r.stock || 0), r.warehouse_id, r.product_id);
        }
        run('DELETE FROM movements WHERE date <= ?', endDate);
        run('DELETE FROM document_items WHERE document_id IN (SELECT id FROM documents WHERE date <= ?)', endDate);
        run('DELETE FROM documents WHERE date <= ?', endDate);
        return rows.length;
      });
      logAudit(user, 'سال مالی جدید', 'backup', `پایان سال تا ${endDate} — ${res} ردیف`);
      return ok({ rows: res });
    }

    if (action === 'clear') {
      const level = Number(body.level || 1);
      tx(() => {
        run('DELETE FROM movements');
        run('DELETE FROM document_items');
        run('DELETE FROM documents');
        if (level >= 2) {
          run('DELETE FROM products');
          run('DELETE FROM product_subgroups');
          run('DELETE FROM product_groups');
          run('DELETE FROM warehouse_items');
          run('DELETE FROM formula_items');
          run('DELETE FROM formulas');
        }
        if (level >= 3) {
          run('DELETE FROM persons');
          run('DELETE FROM person_groups');
          run('DELETE FROM warehouses');
          run('DELETE FROM units');
          run('DELETE FROM reminders');
          run('DELETE FROM users WHERE id <> 1');
          run('DELETE FROM audit');
        }
      });
      logAudit(user, 'پاک کردن اطلاعات', 'backup', `سطح ${level}`);
      return ok();
    }

    return fail('دستور نامعتبر است');
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
