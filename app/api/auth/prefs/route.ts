import { NextRequest } from 'next/server';
import { requireUser, toSession, logAudit } from '@/lib/auth';
import { one, run } from '@/lib/db';
import { fail, ok } from '@/lib/api';
import { normalizeColor, normalizeMode } from '@/lib/theme';

export const dynamic = 'force-dynamic';

/** پوستهٔ کاربر جاری (روشن/تیره + رنگ) */
export async function GET() {
  try {
    const user = await requireUser();
    return ok({ theme: { mode: user.theme_mode, color: user.theme_color } });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

/**
 * تغییر پوستهٔ همان کاربر جاری.
 * هر کاربر فقط پوستهٔ خودش را عوض می‌کند؛ رنگ خالی یعنی «رنگ پیش‌فرض سیستم».
 */
export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json().catch(() => ({}));
    const patch: Record<string, any> = {};
    if (body.mode !== undefined) patch.theme_mode = normalizeMode(body.mode);
    if (body.color !== undefined) patch.theme_color = normalizeColor(body.color, '');
    if (!Object.keys(patch).length) return fail('چیزی برای ذخیره نیست');

    const cols = Object.keys(patch);
    run(
      `UPDATE users SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      ...cols.map((c) => patch[c]),
      user.id
    );
    const row = one<any>('SELECT * FROM users WHERE id = ?', user.id);
    // تغییر پوستهٔ خود کاربر هم در لاگ ثبت می‌شود
    logAudit(
      user,
      'تغییر پوستهٔ کاربری',
      'settings',
      `حالت: ${patch.theme_mode ?? user.theme_mode} — رنگ: ${patch.theme_color || 'پیش‌فرض'}`
    );
    return ok({ theme: { mode: row?.theme_mode || 'light', color: row?.theme_color || '' }, user: row ? toSession(row) : null });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
