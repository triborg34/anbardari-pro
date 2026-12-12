import { searchClause } from './search';

export type EntityDef = {
  table: string;
  module: string;
  fields: string[];
  required?: string[];
  list: (f: Record<string, any>) => { sql: string; params: any[] };
  order?: string;
};

function searchable(q: string | undefined, cols: string[]) {
  return searchClause(cols, q);
}

export const ENTITIES: Record<string, EntityDef> = {
  persons: {
    table: 'persons',
    module: 'persons',
    fields: ['code', 'name', 'group_id', 'phone', 'mobile', 'email', 'address', 'national_id', 'note', 'suspended'],
    required: ['name'],
    list: (f) => {
      const s = searchable(f.q, ['p.name', 'p.code', 'p.mobile', 'p.phone']);
      const where: string[] = ['1=1'];
      const params: any[] = [];
      if (f.group_id) { where.push('p.group_id = ?'); params.push(Number(f.group_id)); }
      if (f.suspended !== undefined && f.suspended !== '') {
        where.push('p.suspended = ?'); params.push(Number(f.suspended));
      }
      return {
        sql: `SELECT p.*, pg.name AS group_name FROM persons p
              LEFT JOIN person_groups pg ON pg.id = p.group_id
              WHERE ${where.join(' AND ')} ${s.clause.replace(/^ AND /, ' AND ')}
              ORDER BY p.name`,
        params: [...params, ...s.params],
      };
    },
  },
  person_groups: {
    table: 'person_groups',
    module: 'person_groups',
    fields: ['name'],
    required: ['name'],
    list: (f) => {
      const s = searchable(f.q, ['g.name']);
      return {
        sql: `SELECT g.*, (SELECT COUNT(*) FROM persons p WHERE p.group_id = g.id) AS person_count
              FROM person_groups g WHERE 1=1 ${s.clause} ORDER BY g.name`,
        params: s.params,
      };
    },
  },
  warehouses: {
    table: 'warehouses',
    module: 'warehouses',
    fields: ['name', 'code', 'address', 'phone', 'active'],
    required: ['name'],
    list: (f) => {
      const s = searchable(f.q, ['w.name', 'w.code']);
      return {
        sql: `SELECT w.*, (SELECT COUNT(*) FROM warehouse_items wi WHERE wi.warehouse_id = w.id) AS item_count
              FROM warehouses w WHERE 1=1 ${s.clause} ORDER BY w.name`,
        params: s.params,
      };
    },
  },
  units: {
    table: 'units',
    module: 'units',
    fields: ['name'],
    required: ['name'],
    list: (f) => {
      const s = searchable(f.q, ['u.name']);
      return { sql: `SELECT u.* FROM units u WHERE 1=1 ${s.clause} ORDER BY u.name`, params: s.params };
    },
  },
  users: {
    table: 'users',
    module: 'users',
    fields: ['username', 'full_name', 'is_admin', 'permissions', 'active'],
    required: ['username'],
    list: (f) => {
      const s = searchable(f.q, ['u.username', 'u.full_name']);
      return {
        sql: `SELECT u.id, u.username, u.full_name, u.is_admin, u.permissions, u.active, u.created_at
              FROM users u WHERE 1=1 ${s.clause} ORDER BY u.username`,
        params: s.params,
      };
    },
  },
  product_groups: {
    table: 'product_groups',
    module: 'products',
    fields: ['name', 'code'],
    required: ['name'],
    list: (f) => {
      const s = searchable(f.q, ['g.name', 'g.code']);
      return {
        // ترتیب گروه‌ها بر اساس «کد گروه» (عددی) و سپس نام است
        sql: `SELECT g.*, (SELECT COUNT(*) FROM product_subgroups s WHERE s.group_id = g.id) AS subgroup_count
              FROM product_groups g WHERE 1=1 ${s.clause}
              ORDER BY (g.code IS NULL OR g.code = ''),
                       CASE WHEN g.code GLOB '[0-9]*' THEN 0 ELSE 1 END,
                       LENGTH(g.code), g.code COLLATE NOCASE, g.name`,
        params: s.params,
      };
    },
  },
  product_subgroups: {
    table: 'product_subgroups',
    module: 'products',
    fields: ['group_id', 'parent_id', 'name'],
    required: ['name', 'group_id'],
    list: (f) => {
      const where: string[] = ['1=1'];
      const params: any[] = [];
      if (f.group_id) { where.push('s.group_id = ?'); params.push(Number(f.group_id)); }
      // فیلتر بر اساس والد: 'null' یعنی فقط زیرگروه‌های سطح اول
      if (f.parent_id !== undefined && f.parent_id !== '') {
        if (String(f.parent_id) === 'null' || String(f.parent_id) === '0') {
          where.push('s.parent_id IS NULL');
        } else {
          where.push('s.parent_id = ?');
          params.push(Number(f.parent_id));
        }
      }
      const s = searchable(f.q, ['s.name']);
      return {
        sql: `SELECT s.*, g.name AS group_name, par.name AS parent_name,
                     (SELECT COUNT(*) FROM products p WHERE p.subgroup_id = s.id) AS product_count,
                     (SELECT COUNT(*) FROM product_subgroups c WHERE c.parent_id = s.id) AS child_count
              FROM product_subgroups s
              LEFT JOIN product_groups g ON g.id = s.group_id
              LEFT JOIN product_subgroups par ON par.id = s.parent_id
              WHERE ${where.join(' AND ')} ${s.clause} ORDER BY s.name`,
        params: [...params, ...s.params],
      };
    },
  },
  products: {
    table: 'products',
    module: 'products',
    fields: ['subgroup_id', 'name', 'code', 'serial', 'barcode', 'unit_id', 'min_qty', 'max_qty', 'price', 'has_price', 'description', 'active'],
    required: ['name'],
    list: (f) => {
      const where: string[] = ['1=1'];
      const params: any[] = [];
      if (f.subgroup_id) {
        if (f.include_children === '1' || f.include_children === 1) {
          // زیرگروه انتخاب‌شده + همه زیرگروه‌های تودرتوی آن
          where.push(
            `p.subgroup_id IN (WITH RECURSIVE tree(id) AS (SELECT ? UNION ALL SELECT s2.id FROM product_subgroups s2 JOIN tree t ON s2.parent_id = t.id) SELECT id FROM tree)`
          );
          params.push(Number(f.subgroup_id));
        } else {
          where.push('p.subgroup_id = ?');
          params.push(Number(f.subgroup_id));
        }
      }
      if (f.group_id) { where.push('g.id = ?'); params.push(Number(f.group_id)); }
      // جستجو در نام، کد، بارکد، سریال و «شرح کالا»
      const s = searchable(f.q, ['p.name', 'p.code', 'p.barcode', 'p.serial', 'p.description']);
      /** ترتیب: 'code' بر اساس کد کالا (عددی)، در غیر این صورت ترتیب دستی (Drag & Drop) */
      const byCode = String(f.sort || '') === 'code';
      const order = byCode
        ? `ORDER BY (p.code IS NULL OR p.code = ''),
                   CASE WHEN p.code GLOB '[0-9]*' THEN 0 ELSE 1 END,
                   LENGTH(p.code), p.code COLLATE NOCASE, p.name`
        : 'ORDER BY COALESCE(p.sort_order, 0), p.name';
      return {
        sql: `SELECT p.*, s.name AS subgroup_name, g.id AS group_id, g.name AS group_name,
                     u.name AS unit_name,
                     COALESCE((SELECT SUM(wi.initial_qty) FROM warehouse_items wi WHERE wi.product_id = p.id),0)
                     + COALESCE((SELECT SUM(m.qty_in)-SUM(m.qty_out) FROM movements m WHERE m.product_id = p.id),0) AS total_stock
              FROM products p
              LEFT JOIN product_subgroups s ON s.id = p.subgroup_id
              LEFT JOIN product_groups g ON g.id = s.group_id
              LEFT JOIN units u ON u.id = p.unit_id
              WHERE ${where.join(' AND ')} ${s.clause}
              ${order}`,
        params: [...params, ...s.params],
      };
    },
  },
  formulas: {
    table: 'formulas',
    module: 'formulas',
    fields: ['type', 'name', 'product_id', 'qty', 'note'],
    required: ['name', 'type'],
    list: (f) => {
      const where: string[] = ['1=1'];
      const params: any[] = [];
      if (f.type) { where.push('f.type = ?'); params.push(f.type); }
      const s = searchable(f.q, ['f.name']);
      return {
        sql: `SELECT f.*, p.name AS product_name, u.name AS unit_name,
                     (SELECT COUNT(*) FROM formula_items fi WHERE fi.formula_id = f.id) AS item_count
              FROM formulas f
              LEFT JOIN products p ON p.id = f.product_id
              LEFT JOIN units u ON u.id = p.unit_id
              WHERE ${where.join(' AND ')} ${s.clause} ORDER BY f.name`,
        params: [...params, ...s.params],
      };
    },
  },
};

export function entityFor(key: string): EntityDef {
  const def = ENTITIES[key];
  if (!def) throw new Error('موجودیت نامعتبر: ' + key);
  return def;
}
