import { NextRequest } from 'next/server';
import { all, one } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

/** جزئیات کامل یک کالا: مشخصات، موجودی هر انبار، آخرین گردش‌ها و فرمول‌های مرتبط */
export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await requireUser('products');
    const { id } = await ctx.params;
    const productId = Number(id);
    if (!productId) return fail('شناسه کالا نامعتبر است', 400);

    const product = one<any>(
      `SELECT p.*, s.name AS subgroup_name, s.parent_id AS subgroup_parent_id,
              g.id AS group_id, g.name AS group_name, u.name AS unit_name
       FROM products p
       LEFT JOIN product_subgroups s ON s.id = p.subgroup_id
       LEFT JOIN product_groups g ON g.id = s.group_id
       LEFT JOIN units u ON u.id = p.unit_id
       WHERE p.id = ?`,
      productId
    );
    if (!product) return fail('کالا یافت نشد', 404);

    // زنجیرهٔ والدها تا سطح گروه (برای نمایش مسیر)
    const path: string[] = [];
    let curParent = product.subgroup_parent_id ? Number(product.subgroup_parent_id) : null;
    let guard = 0;
    while (curParent && guard++ < 20) {
      const s = one<any>('SELECT id, name, parent_id FROM product_subgroups WHERE id = ?', curParent);
      if (!s) break;
      path.unshift(String(s.name));
      curParent = s.parent_id ? Number(s.parent_id) : null;
    }
    if (product.subgroup_name) path.push(String(product.subgroup_name));

    // موجودی به تفکیک انبار
    const stock = all<any>(
      `SELECT w.id AS warehouse_id, w.name AS warehouse_name, w.code AS warehouse_code,
              COALESCE(wi.initial_qty, 0) AS initial_qty,
              COALESCE(wi.min_qty, 0) AS min_qty,
              COALESCE(wi.max_qty, 0) AS max_qty,
              wi.location,
              COALESCE((SELECT SUM(m.qty_in) FROM movements m WHERE m.product_id = ? AND m.warehouse_id = w.id), 0) AS qty_in,
              COALESCE((SELECT SUM(m.qty_out) FROM movements m WHERE m.product_id = ? AND m.warehouse_id = w.id), 0) AS qty_out
       FROM warehouses w
       LEFT JOIN warehouse_items wi ON wi.warehouse_id = w.id AND wi.product_id = ?
       ORDER BY w.name`,
      productId,
      productId,
      productId
    ).map((r: any) => ({
      ...r,
      on_hand: (Number(r.initial_qty) || 0) + (Number(r.qty_in) || 0) - (Number(r.qty_out) || 0),
    }));

    const totalStock = stock.reduce((sum: number, r: any) => sum + (Number(r.on_hand) || 0), 0);

    // آخرین گردش‌های این کالا
    const movements = all<any>(
      `SELECT m.id, m.date, m.qty_in, m.qty_out, m.note, w.name AS warehouse_name,
              d.type AS doc_type, d.number AS doc_number
       FROM movements m
       LEFT JOIN warehouses w ON w.id = m.warehouse_id
       LEFT JOIN documents d ON d.id = m.document_id
       WHERE m.product_id = ?
       ORDER BY m.date DESC, m.id DESC
       LIMIT 30`,
      productId
    );

    // فرمول‌هایی که این کالا در آن‌ها نقش دارد (هم به‌عنوان جزء، هم محصول اصلی)
    const inFormulas = all<any>(
      `SELECT f.id, f.name, f.type, fi.qty AS item_qty, 'component' AS role, NULL AS item_product_name
       FROM formula_items fi
       JOIN formulas f ON f.id = fi.formula_id
       WHERE fi.product_id = ?
       UNION ALL
       SELECT f.id, f.name, f.type, f.qty AS item_qty, 'output' AS role, NULL AS item_product_name
       FROM formulas f
       WHERE f.product_id = ?
       ORDER BY name`,
      productId,
      productId
    );

    // سندهایی که این کالا در آن‌ها آمده (۵ مورد آخر)
    const documents = all<any>(
      `SELECT d.id, d.type, d.number, d.date, di.qty, di.price, p.name AS person_name
       FROM document_items di
       JOIN documents d ON d.id = di.document_id
       LEFT JOIN persons p ON p.id = d.person_id
       WHERE di.product_id = ?
       ORDER BY d.date DESC, d.id DESC
       LIMIT 10`,
      productId
    );

    return ok({ product, path, stock, totalStock, movements, inFormulas, documents });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
