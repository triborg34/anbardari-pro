import { all, one } from '@/lib/db';
import { requireUser, can } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { stockRows } from '@/lib/stock';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await requireUser('dashboard');
    const counts = {
      persons: one<any>('SELECT COUNT(*) c FROM persons')?.c || 0,
      products: one<any>('SELECT COUNT(*) c FROM products')?.c || 0,
      warehouses: one<any>('SELECT COUNT(*) c FROM warehouses')?.c || 0,
      receipts: one<any>("SELECT COUNT(*) c FROM documents WHERE type = 'receipt'")?.c || 0,
      issues: one<any>("SELECT COUNT(*) c FROM documents WHERE type = 'issue'")?.c || 0,
      today: one<any>("SELECT COUNT(*) c FROM documents WHERE date = date('now')")?.c || 0,
    };
    const rows = stockRows();
    const totalStock = rows.reduce((s, r) => s + Number(r.stock || 0), 0);
    const lowStock = rows
      .filter((r) => Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty))
      .slice(0, 8);

    const recent = all<any>(
      `SELECT d.id, d.type, d.number, d.date, p.name AS person_name,
              w.name AS warehouse_name, w2.name AS warehouse2_name,
              pw.name AS product_warehouse_name, rw.name AS raw_warehouse_name
       FROM documents d LEFT JOIN persons p ON p.id = d.person_id
       LEFT JOIN warehouses w ON w.id = d.warehouse_id
       LEFT JOIN warehouses w2 ON w2.id = d.warehouse2_id
       LEFT JOIN warehouses pw ON pw.id = d.product_warehouse_id
       LEFT JOIN warehouses rw ON rw.id = d.raw_warehouse_id
       ORDER BY d.id DESC LIMIT 8`
    );

    const byModule = all<any>(
      `SELECT module, COUNT(*) AS c FROM audit WHERE created_at > datetime('now','-30 day')
       GROUP BY module ORDER BY c DESC LIMIT 10`
    );

    let warehouses: any[] = [];
    if (can(user, 'manager')) {
      const map = new Map<string, any>();
      for (const r of rows) {
        const k = String(r.warehouse_id);
        const cur = map.get(k) || { warehouse_id: r.warehouse_id, warehouse_name: r.warehouse_name, product_count: 0, total_qty: 0, low_count: 0, zero_count: 0 };
        cur.product_count += 1;
        cur.total_qty += Number(r.stock || 0);
        if (Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty)) cur.low_count += 1;
        if (Number(r.stock) === 0) cur.zero_count += 1;
        map.set(k, cur);
      }
      warehouses = [...map.values()].sort((a, b) => String(a.warehouse_name).localeCompare(String(b.warehouse_name), 'fa'));
    }

    return ok({
      counts: { ...counts, totalStock, stockRows: rows.length },
      lowStock, recent, byModule, warehouses,
      canManage: can(user, 'manager'),
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
