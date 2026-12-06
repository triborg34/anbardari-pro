import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { one, run } from '@/lib/db';
import { logAudit, requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUser();
    const body = await req.json();
    const current = String(body.current || '');
    const next = String(body.next || '');
    if (next.length < 4) return fail('رمز جدید باید حداقل ۴ کاراکتر باشد');
    const row = one<any>('SELECT * FROM users WHERE id = ?', user.id);
    if (!row) return fail('کاربر یافت نشد', 404);
    if (!bcrypt.compareSync(current, row.password_hash)) return fail('رمز فعلی اشتباه است', 400);
    run('UPDATE users SET password_hash = ? WHERE id = ?', bcrypt.hashSync(next, 10), user.id);
    logAudit(user, 'تغییر رمز عبور', 'users', 'تغییر رمز توسط خود کاربر');
    return ok();
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
