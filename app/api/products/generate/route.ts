import { NextRequest } from 'next/server';
import { all, run } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

function randDigits(n: number) {
  let s = '';
  for (let i = 0; i < n; i++) s += Math.floor(Math.random() * 10);
  return s;
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('products');
    const body = await req.json();
    const kind = body.kind as 'serial' | 'barcode';
    const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number) : [];
    if (!ids.length) return fail('کالایی انتخاب نشده است');

    const rows = all<any>(
      `SELECT * FROM products WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
      ...ids
    );
    let seq = Number(
      (all<any>('SELECT COUNT(*) c FROM products WHERE barcode IS NOT NULL AND barcode <> ""')[0] as any)?.c || 0
    );
    const counters = new Map<string, number>();
    for (const r of rows) {
      if (kind === 'serial') {
        const key = r.code || `P${r.id}`;
        const c = (counters.get(key) || 0) + 1;
        counters.set(key, c);
        const serial = `${key}-${String(c).padStart(3, '0')}-${randDigits(4)}`;
        run('UPDATE products SET serial = ? WHERE id = ?', serial, r.id);
      } else {
        seq += 1;
        const prefix = String(body.prefix || '200');
        const barcode = `${prefix}${String(seq).padStart(6, '0')}${randDigits(2)}`;
        run('UPDATE products SET barcode = ? WHERE id = ?', barcode, r.id);
      }
    }
    logAudit(user, kind === 'serial' ? 'تولید سریال' : 'تولید بارکد', 'products', `تعداد ${rows.length} کالا`);
    return ok({ count: rows.length });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
