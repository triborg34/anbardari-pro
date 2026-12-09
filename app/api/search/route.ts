import { NextRequest } from 'next/server';
import { all } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { searchClause, searchTerms } from '@/lib/search';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    if (q.length < 2 || searchTerms(q).length === 0)
      return ok({ products: [], persons: [], documents: [], warehouses: [], q });

    // جستجو در کالا: نام، کد، بارکد، سریال و «شرح کالا»
    const p = searchClause(['p.name', 'p.code', 'p.barcode', 'p.serial', 'p.description'], q);
    const products = all<any>(
      `SELECT p.id, p.name, p.code, p.barcode, p.serial, p.description, p.price, p.has_price,
              COALESCE((SELECT SUM(wi.initial_qty) FROM warehouse_items wi WHERE wi.product_id = p.id),0)
              + COALESCE((SELECT SUM(m.qty_in) - SUM(m.qty_out) FROM movements m WHERE m.product_id = p.id),0) AS stock,
              u.name AS unit_name, g.name AS group_name, s.name AS subgroup_name
       FROM products p
       LEFT JOIN units u ON u.id = p.unit_id
       LEFT JOIN product_subgroups s ON s.id = p.subgroup_id
       LEFT JOIN product_groups g ON g.id = s.group_id
       WHERE 1=1 ${p.clause}
       ORDER BY p.name LIMIT 8`,
      ...p.params
    );

    const per = searchClause(['name', 'code', 'mobile', 'phone', 'note'], q);
    const persons = all<any>(
      `SELECT id, name, code, mobile, phone, suspended FROM persons
       WHERE 1=1 ${per.clause}
       ORDER BY name LIMIT 6`,
      ...per.params
    );

    const doc = searchClause(['d.number', 'd.note', 'p.name', 'p.mobile'], q);
    const documents = all<any>(
      `SELECT d.id, d.type, d.number, d.date, p.name AS person_name
       FROM documents d LEFT JOIN persons p ON p.id = d.person_id
       WHERE 1=1 ${doc.clause}
       ORDER BY d.id DESC LIMIT 8`,
      ...doc.params
    );

    const wh = searchClause(['name', 'code', 'address'], q);
    const warehouses = all<any>(
      `SELECT id, name, code FROM warehouses WHERE 1=1 ${wh.clause} LIMIT 5`,
      ...wh.params
    );

    return ok({ products, persons, documents, warehouses, q });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
