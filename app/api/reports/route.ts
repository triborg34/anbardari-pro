import { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { runReport } from '@/lib/reports';

export const dynamic = 'force-dynamic';

export function parseFilters(req: NextRequest) {
  const f: Record<string, any> = {};
  req.nextUrl.searchParams.forEach((v, k) => {
    if (v !== '') f[k] = v;
  });
  return f;
}

export async function GET(req: NextRequest) {
  try {
    await requireUser('reports');
    const sp = req.nextUrl.searchParams;
    const key = sp.get('key') || '';
    if (!key) return fail('گزارش انتخاب نشده است');
    const filters = parseFilters(req);
    const res = runReport(key, filters);
    return ok({
      title: res.def.title,
      columns: res.def.columns,
      rows: res.rows,
      totals: res.totals,
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
