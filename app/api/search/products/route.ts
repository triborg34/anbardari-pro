import { NextRequest } from 'next/server';
import { all } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { searchClause, searchTerms } from '@/lib/search';

export const dynamic = 'force-dynamic';

/**
 * جستجوی کامل کالاها برای صفحهٔ نتایج (بدون محدودیت ۸ ردیف جستجوی سریع).
 * با Enter در کادر جستجو، این صفحه باز می‌شود و همهٔ نتایج را با صفحه‌بندی نشان می‌دهد.
 */
export async function GET(req: NextRequest) {
  try {
    await requireUser('products');
    const sp = req.nextUrl.searchParams;
    const q = (sp.get('q') || '').trim();
    const groupId = sp.get('group_id');
    const subgroupId = sp.get('subgroup_id');
    const onlyStock = sp.get('in_stock') === '1';

    if (!q || searchTerms(q).length === 0) {
      return ok({ rows: [], q, total: 0 });
    }

    const where: string[] = ['1=1'];
    const params: any[] = [];

    // جستجو در نام، کد، بارکد، سریال، شرح کالا و نیز نام گروه/زیرگروه
    const s = searchClause(
      ['p.name', 'p.code', 'p.barcode', 'p.serial', 'p.description', 'g.name', 'sg.name'],
      q
    );
    if (s.clause) {
      where.push(s.clause.replace(/^\s*AND\s*/, ''));
      params.push(...s.params);
    }
    if (groupId) {
      where.push('g.id = ?');
      params.push(Number(groupId));
    }
    if (subgroupId) {
      where.push(
        'p.subgroup_id IN (WITH RECURSIVE tree(id) AS (SELECT ? UNION ALL SELECT s2.id FROM product_subgroups s2 JOIN tree t ON s2.parent_id = t.id) SELECT id FROM tree)'
      );
      params.push(Number(subgroupId));
    }

    const rows = all<any>(
      `SELECT p.id, p.name, p.code, p.barcode, p.serial, p.description, p.price, p.has_price, p.active,
              u.name AS unit_name, sg.name AS subgroup_name, g.name AS group_name,
              COALESCE((SELECT SUM(wi.initial_qty) FROM warehouse_items wi WHERE wi.product_id = p.id), 0)
              + COALESCE((SELECT SUM(m.qty_in) - SUM(m.qty_out) FROM movements m WHERE m.product_id = p.id), 0) AS stock
       FROM products p
       LEFT JOIN units u ON u.id = p.unit_id
       LEFT JOIN product_subgroups sg ON sg.id = p.subgroup_id
       LEFT JOIN product_groups g ON g.id = sg.group_id
       WHERE ${where.join(' AND ')}
       ORDER BY p.name
       LIMIT 1000`,
      ...params
    );

    const filtered = onlyStock ? rows.filter((r: any) => Number(r.stock) > 0) : rows;
    return ok({ rows: filtered, q, total: filtered.length });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
