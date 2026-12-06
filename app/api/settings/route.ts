import { NextRequest } from 'next/server';
import { requireUser, getSessionUser, logAudit, can } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { getSettings, setSettings } from '@/lib/settings';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return fail('ابتدا وارد شوید', 401);
    return ok({ settings: getSettings() });
  } catch (e: any) {
    return fail(e.message, 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const body = await req.json();
    const user = await requireUser();
    const allowedPublic = new Set(['print_paper', 'print_font_size', 'theme_color', 'theme_dark', 'show_search']);
    const keys = Object.keys(body);
    const needsAdmin = keys.some((k) => !allowedPublic.has(k));
    if (needsAdmin && !can(user, 'settings')) return fail('دسترسی به تنظیمات ندارید', 403);
    setSettings(body);
    logAudit(user, 'ویرایش تنظیمات', 'settings', keys.join(', ').slice(0, 300));
    return ok({ settings: getSettings() });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
