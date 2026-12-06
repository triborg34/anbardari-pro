import { NextRequest } from 'next/server';
import { all } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser();
    const q = (req.nextUrl.searchParams.get('q') || '').trim();
    if (q.length < 2) return ok({ products: [], persons: [], documents: [], warehouses: [], q });
    const like = `%${q}%`;

    const products = all<any>(
      `SELECT p.id, p.name, p.code, p.barcode, p.serial,
              COALESCE((SELECT SUM(wi.initial_qty) FROM warehouse_items wi WHERE wi.product_id = p.id),0)
              + COALESCE((SELECT SUM(m.qty_in) - SUM(m.qty_out) FROM movements m WHERE m.product_id = p.id),0) AS stock,
              u.name AS unit_name, g.name AS group_name, s.name AS subgroup_name
       FROM products p
       LEFT JOIN units u ON u.id = p.unit_id
       LEFT JOIN product_subgroups s ON s.id = p.subgroup_id
       LEFT JOIN product_groups g ON g.id = s.group_id
       WHERE p.name LIKE ? OR p.code LIKE ? OR p.barcode LIKE ? OR p.serial LIKE ?
       ORDER BY p.name LIMIT 8`,
      like, like, like, like
    );

    const persons = all<any>(
      `SELECT id, name, code, mobile, phone, suspended FROM persons
       WHERE name LIKE ? OR code LIKE ? OR mobile LIKE ? OR phone LIKE ?
       ORDER BY name LIMIT 6`,
      like, like, like, like
    );

    const documents = all<any>(
      `SELECT d.id, d.type, d.number, d.date, p.name AS person_name
       FROM documents d LEFT JOIN persons p ON p.id = d.person_id
       WHERE d.number LIKE ? OR d.note LIKE ? OR p.name LIKE ?
       ORDER BY d.id DESC LIMIT 8`,
      like, like, like
    );

    const warehouses = all<any>(
      `SELECT id, name, code FROM warehouses WHERE name LIKE ? OR code LIKE ? LIMIT 5`,
      like, like
    );

    return ok({ products, persons, documents, warehouses, q });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
