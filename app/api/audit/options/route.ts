import { all, one } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { moduleLabel } from '@/lib/modules';

export const dynamic = 'force-dynamic';

/**
 * گزینه‌های فیلتر تاریخچهٔ عملیات: کاربران، بخش‌ها (با نام فارسی)، عملیات‌ها و شمارش کلی.
 * فقط برای کاربران دارای دسترسی «تاریخچه عملیات» قابل خواندن است.
 */
export async function GET() {
  try {
    await requireUser('audit');

    const users = all<any>(
      `SELECT username, COUNT(*) AS c FROM audit
       WHERE username IS NOT NULL AND username <> '' GROUP BY username ORDER BY c DESC`
    );
    const mods = all<any>('SELECT module, COUNT(*) AS c FROM audit GROUP BY module ORDER BY c DESC');
    const actions = all<any>('SELECT action, COUNT(*) AS c FROM audit GROUP BY action ORDER BY c DESC LIMIT 80');
    const today = new Date().toISOString().slice(0, 10);
    const totals = one<any>(
      'SELECT COUNT(*) AS total, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today FROM audit',
      today
    );

    return ok({
      users: users.map((u) => ({ username: String(u.username), count: Number(u.c || 0) })),
      modules: mods.map((m) => ({
        key: String(m.module || ''),
        label: moduleLabel(String(m.module || '')) || String(m.module || '—'),
        count: Number(m.c || 0),
      })),
      actions: actions.map((a) => ({ action: String(a.action || ''), count: Number(a.c || 0) })),
      totals: { total: Number(totals?.total || 0), today: Number(totals?.today || 0) },
    });
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}
