import { NextRequest } from 'next/server';
import { all, run } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { stockRows } from '@/lib/stock';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser('stock');
    const sp = req.nextUrl.searchParams;
    const f: any = {};
    sp.forEach((v, k) => (f[k] = v));
    // warehouse_id = 0 یعنی «همهٔ انبارها» → فیلتر انبار اعمال نشود
    const allWarehouses = String(f.warehouse_id) === '0' || String(f.warehouse_id) === 'all';
    if (allWarehouses) delete f.warehouse_id;
    // برای یک کالای مشخص، همهٔ انبارها برگردد (فرم ویرایش کالا به همهٔ ردیف‌ها نیاز دارد)
    if (f.product_id) delete f.warehouse_id;
    if (!f.warehouse_id && !allWarehouses && !f.product_id) {
      const first = all<any>('SELECT id FROM warehouses ORDER BY id LIMIT 1')[0];
      if (first) f.warehouse_id = first.id;
    }
    // 0 در گروه/زیرگروه هم یعنی «همه»
    if (String(f.group_id) === '0') delete f.group_id;
    if (String(f.subgroup_id) === '0') delete f.subgroup_id;
    return ok({ rows: stockRows(f) });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser('stock');
    const body = await req.json();
    const { warehouse_id, product_id, initial_qty, min_qty, max_qty, location } = body;
    if (!warehouse_id || !product_id) return fail('انبار و کالا الزامی است');
    run(
      `INSERT INTO warehouse_items (warehouse_id, product_id, initial_qty, min_qty, max_qty, location)
       VALUES (?,?,?,?,?,?)
       ON CONFLICT(warehouse_id, product_id) DO UPDATE SET
         initial_qty = excluded.initial_qty, min_qty = excluded.min_qty,
         max_qty = excluded.max_qty, location = excluded.location`,
      Number(warehouse_id),
      Number(product_id),
      Number(initial_qty || 0),
      Number(min_qty || 0),
      Number(max_qty || 0),
      location || ''
    );
    logAudit(user, 'ویرایش کالای انبار', 'stock', `انبار#${warehouse_id} کالا#${product_id}`);
    return ok();
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
