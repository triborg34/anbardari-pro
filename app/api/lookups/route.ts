import { all } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await requireUser();
    return ok({
      persons: all(
        `SELECT id, name, code, suspended, group_id, phone, mobile, email, address, national_id
         FROM persons ORDER BY name`
      ),
      person_groups: all('SELECT id, name FROM person_groups ORDER BY name'),
      warehouses: all('SELECT id, name, code, active FROM warehouses ORDER BY name'),
      units: all('SELECT id, name FROM units ORDER BY name'),
      product_groups: all(
        `SELECT id, name, code FROM product_groups
         ORDER BY (code IS NULL OR code = ''), CASE WHEN code GLOB '[0-9]*' THEN 0 ELSE 1 END,
                  LENGTH(code), code COLLATE NOCASE, name`
      ),
      subgroups: all(
        `SELECT s.id, s.name, s.group_id, s.parent_id, g.name AS group_name, par.name AS parent_name
         FROM product_subgroups s
         LEFT JOIN product_groups g ON g.id = s.group_id
         LEFT JOIN product_subgroups par ON par.id = s.parent_id
         ORDER BY s.name`
      ),
      products: all(
        `SELECT p.id, p.name, p.code, p.barcode, p.serial, p.description, p.unit_id, p.price,
                s.id AS subgroup_id, s.name AS subgroup_name, g.id AS group_id, g.name AS group_name,
                u.name AS unit_name
         FROM products p
         LEFT JOIN product_subgroups s ON s.id = p.subgroup_id
         LEFT JOIN product_groups g ON g.id = s.group_id
         LEFT JOIN units u ON u.id = p.unit_id
         ORDER BY p.name`
      ),
      formulas: all(
        `SELECT f.id, f.name, f.type, f.product_id, f.qty, p.name AS product_name
         FROM formulas f LEFT JOIN products p ON p.id = f.product_id ORDER BY f.name`
      ),
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
