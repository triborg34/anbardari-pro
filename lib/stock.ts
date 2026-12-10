import { all, one } from './db';
import { searchClause } from './search';

export type StockFilters = {
  warehouse_id?: number | string;
  group_id?: number | string;
  subgroup_id?: number | string;
  product_id?: number | string;
  q?: string;
};

export function stockRows(f: StockFilters = {}) {
  const where: string[] = [];
  const params: any[] = [];
  if (f.warehouse_id) { where.push('wi.warehouse_id = ?'); params.push(Number(f.warehouse_id)); }
  if (f.group_id) { where.push('pg.id = ?'); params.push(Number(f.group_id)); }
  if (f.subgroup_id) {
    // زیرگروه انتخاب‌شده + همه زیرگروه‌های تودرتوی آن
    where.push(
      'p.subgroup_id IN (WITH RECURSIVE tree(id) AS (SELECT ? UNION ALL SELECT s2.id FROM product_subgroups s2 JOIN tree t ON s2.parent_id = t.id) SELECT id FROM tree)'
    );
    params.push(Number(f.subgroup_id));
  }
  if (f.product_id) { where.push('p.id = ?'); params.push(Number(f.product_id)); }
  if (f.q) {
    // جستجو در نام، کد، بارکد، سریال و شرح کالا (چند کلمه‌ای)
    const s = searchClause(['p.name', 'p.code', 'p.barcode', 'p.serial', 'p.description'], f.q);
    if (s.clause) {
      where.push(s.clause.replace(/^\s*AND\s*/, ''));
      params.push(...s.params);
    }
  }
  const w = where.length ? 'WHERE ' + where.join(' AND ') : '';

  const rows = all<any>(
    `SELECT p.id AS product_id, p.name AS product_name, p.code AS product_code, p.barcode,
            p.serial, p.description, p.price, p.has_price,
            u.name AS unit_name, pg.name AS group_name, psg.name AS subgroup_name,
            w.id AS warehouse_id, w.name AS warehouse_name,
            COALESCE(wi.initial_qty,0) AS initial_qty, COALESCE(wi.min_qty,0) AS min_qty,
            COALESCE(wi.max_qty,0) AS max_qty, COALESCE(wi.location,'') AS location,
            COALESCE(mv.qin,0) AS total_in, COALESCE(mv.qout,0) AS total_out
     FROM products p
     LEFT JOIN units u ON u.id = p.unit_id
     LEFT JOIN product_subgroups psg ON psg.id = p.subgroup_id
     LEFT JOIN product_groups pg ON pg.id = psg.group_id
     JOIN warehouse_items wi ON wi.product_id = p.id
     JOIN warehouses w ON w.id = wi.warehouse_id
     LEFT JOIN (
        SELECT product_id, warehouse_id, SUM(qty_in) qin, SUM(qty_out) qout
        FROM movements GROUP BY product_id, warehouse_id
     ) mv ON mv.product_id = p.id AND mv.warehouse_id = wi.warehouse_id
     ${w}
     ORDER BY pg.name, psg.name, p.name, w.name`,
    ...params
  );
  return rows.map((r) => ({
    ...r,
    stock: Number(r.initial_qty) + Number(r.total_in) - Number(r.total_out),
  }));
}

export function productStock(productId: number, warehouseId?: number): number {
  const row = warehouseId
    ? one<any>(
        `SELECT COALESCE(wi.initial_qty,0) + COALESCE((SELECT SUM(qty_in)-SUM(qty_out) FROM movements WHERE product_id = ? AND warehouse_id = ?),0) AS s
         FROM warehouse_items wi WHERE wi.product_id = ? AND wi.warehouse_id = ?`,
        productId, warehouseId, productId, warehouseId
      )
    : one<any>(
        `SELECT COALESCE(SUM(wi.initial_qty),0) + COALESCE((SELECT SUM(qty_in)-SUM(qty_out) FROM movements WHERE product_id = ?),0) AS s
         FROM warehouse_items wi WHERE wi.product_id = ?`,
        productId, productId
      );
  return Number(row?.s || 0);
}

export function ensureWarehouseItems(warehouseId?: number) {
  const whs = warehouseId
    ? all<any>('SELECT id FROM warehouses WHERE id = ?', warehouseId)
    : all<any>('SELECT id FROM warehouses');
  const products = all<any>('SELECT id FROM products');
  const ins = one;
  // use raw run for insert ignore
  const { run } = require('./db');
  for (const w of whs) {
    for (const p of products) {
      run('INSERT OR IGNORE INTO warehouse_items (warehouse_id, product_id) VALUES (?,?)', w.id, p.id);
    }
  }
}
