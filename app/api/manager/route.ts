import { NextRequest } from 'next/server';
import { all } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { stockRows } from '@/lib/stock';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser('manager');
    const sp = req.nextUrl.searchParams;
    const q = sp.get('q') || '';
    const warehouseId = sp.get('warehouse_id') || '';
    const groupId = sp.get('group_id') || '';
    const subgroupId = sp.get('subgroup_id') || '';
    const lowOnly = sp.get('low') === '1';
    const hideZero = sp.get('hide_zero') === '1';

    const allRows = stockRows({ q, group_id: groupId, subgroup_id: subgroupId });
    const filtered = warehouseId ? allRows.filter((r) => String(r.warehouse_id) === String(warehouseId)) : allRows;

    let rows = filtered;
    if (lowOnly) rows = rows.filter((r) => Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty));
    if (hideZero) rows = rows.filter((r) => Number(r.stock) !== 0);

    const byWarehouse = new Map<string, any>();
    for (const r of allRows) {
      const k = String(r.warehouse_id);
      const cur =
        byWarehouse.get(k) ||
        { warehouse_id: r.warehouse_id, warehouse_name: r.warehouse_name, product_count: 0, total_qty: 0, low_count: 0, zero_count: 0, in_qty: 0, out_qty: 0 };
      cur.product_count += 1;
      cur.total_qty += Number(r.stock || 0);
      cur.in_qty += Number(r.total_in || 0);
      cur.out_qty += Number(r.total_out || 0);
      if (Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty)) cur.low_count += 1;
      if (Number(r.stock) === 0) cur.zero_count += 1;
      byWarehouse.set(k, cur);
    }
    const warehouses = [...byWarehouse.values()].sort((a, b) => String(a.warehouse_name).localeCompare(String(b.warehouse_name), 'fa'));

    const kpis = {
      warehouses: warehouses.length,
      products: new Set(allRows.map((r) => r.product_id)).size,
      total_qty: allRows.reduce((s, r) => s + Number(r.stock || 0), 0),
      low_count: allRows.filter((r) => Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty)).length,
      zero_count: allRows.filter((r) => Number(r.stock) === 0).length,
      filtered_rows: rows.length,
    };

    const recent = all<any>(
      `SELECT m.date, m.type, m.number, m.note, m.qty_in, m.qty_out,
              p.name AS product_name, w.name AS warehouse_name, per.name AS person_name
       FROM movements m
       LEFT JOIN products p ON p.id = m.product_id
       LEFT JOIN warehouses w ON w.id = m.warehouse_id
       LEFT JOIN persons per ON per.id = m.person_id
       ORDER BY m.id DESC LIMIT 12`
    );

    return ok({ kpis, warehouses, rows, recent });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
