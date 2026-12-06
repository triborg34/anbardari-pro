import { NextRequest, NextResponse } from 'next/server';
import * as XLSX from 'xlsx';
import { requireUser } from '@/lib/auth';
import { fail } from '@/lib/api';
import { runReport } from '@/lib/reports';
import { getSettings } from '@/lib/settings';
import { faNum } from '@/lib/format';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    await requireUser('reports');
    const sp = req.nextUrl.searchParams;
    const key = sp.get('key') || '';
    const filters: Record<string, any> = {};
    sp.forEach((v, k) => { if (v !== '') filters[k] = v; });
    const res = runReport(key, filters);
    if (!res.def) return fail('گزارش یافت نشد');
    const s = getSettings();
    const cols: { key: string; label: string }[] = res.def.columns;
    const data = res.rows.map((r) => {
      const o: Record<string, any> = {};
      for (const c of cols) o[c.label] = s.show_persian_numbers === '1' ? faNum(r[c.key] ?? '') : r[c.key] ?? '';
      return o;
    });
    const ws = XLSX.utils.json_to_sheet(data, { header: cols.map((c) => c.label) });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
    return new NextResponse(buf, {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="report-${key}.xlsx"`,
      },
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
