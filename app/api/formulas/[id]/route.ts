import { NextRequest } from 'next/server';
import { all, one, run, tx } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await requireUser('formulas');
    const { id } = await ctx.params;
    const formula = one<any>(
      `SELECT f.*, p.name AS product_name FROM formulas f LEFT JOIN products p ON p.id = f.product_id WHERE f.id = ?`,
      Number(id)
    );
    if (!formula) return fail('فرمول یافت نشد', 404);
    const items = all<any>(
      `SELECT fi.*, p.name AS product_name, p.code AS product_code, u.name AS unit_name
       FROM formula_items fi LEFT JOIN products p ON p.id = fi.product_id
       LEFT JOIN units u ON u.id = p.unit_id WHERE fi.formula_id = ? ORDER BY fi.id`,
      Number(id)
    );
    return ok({ formula, items });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireUser('formulas');
    const { id } = await ctx.params;
    const body = await req.json();
    const items = (body.items || []).filter((i: any) => i.product_id && Number(i.qty) > 0);
    tx(() => {
      run('DELETE FROM formula_items WHERE formula_id = ?', Number(id));
      for (const it of items) {
        run('INSERT INTO formula_items (formula_id, product_id, qty) VALUES (?,?,?)', Number(id), Number(it.product_id), Number(it.qty));
      }
    });
    logAudit(user, 'ثبت اقلام فرمول', 'formulas', `فرمول#${id} با ${items.length} قلم`);
    return ok({ count: items.length });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
