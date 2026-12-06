import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { one, run } from '@/lib/db';
import { createSession, logAudit, toSession } from '@/lib/auth';
import { fail, ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const username = String(body.username || '').trim();
    const password = String(body.password || '');
    if (!username || !password) return fail('نام کاربری و رمز عبور الزامی است');
    const row = one<any>('SELECT * FROM users WHERE lower(username) = lower(?)', username);
    if (!row || !row.active) return fail('کاربر یافت نشد یا غیرفعال است', 401);
    if (!bcrypt.compareSync(password, row.password_hash)) return fail('رمز عبور اشتباه است', 401);
    await createSession(row.id);
    const user = toSession(row);
    logAudit(user, 'ورود به سیستم', 'auth', `کاربر ${row.username} وارد شد`);
    run('INSERT INTO audit (user_id, username, action, module, detail, created_at) VALUES (?,?,?,?,?,?)',
      user.id, user.username, 'login', 'auth', 'ورود موفق', new Date().toISOString());
    return ok({ user });
  } catch (e: any) {
    return fail(e.message || 'خطا در ورود', 500);
  }
}
