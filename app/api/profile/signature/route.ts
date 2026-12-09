import { NextRequest } from 'next/server';
import { can, getSessionUser, logAudit, requireUser } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { getUserSignature, listSignatureUsers, setUserSignature } from '@/lib/proformas';

export const dynamic = 'force-dynamic';

const MAX_LEN = 1_600_000; // ≈ 1.2MB تصویر base64

function checkImage(value: any, field: string) {
  if (value === undefined) return null;
  const v = String(value || '');
  if (v === '') return '';
  if (!/^data:image\/(png|jpe?g|webp|gif|svg\+xml);base64,/i.test(v)) return `${field} باید تصویر باشد`;
  if (v.length > MAX_LEN) return `حجم ${field} بیش از حد مجاز است (حداکثر ۱ مگابایت)`;
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) return fail('ابتدا وارد شوید', 401);
    const sp = req.nextUrl.searchParams;
    const userId = Number(sp.get('user_id') || user.id);
    const allowed = userId === user.id || user.is_admin;
    if (!allowed) return fail('دسترسی ندارید', 403);
    return ok({
      me: getUserSignature(user.id),
      user: getUserSignature(userId),
      users: can(user, 'users') || user.is_admin ? listSignatureUsers() : [],
      can_edit_others: user.is_admin,
    });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const user = await requireUser('proformas');
    const body = await req.json();
    const target = Number(body.user_id || user.id);
    if (target !== user.id && !user.is_admin) return fail('فقط می‌توانید مهر و امضای خودتان را تنظیم کنید', 403);

    for (const [field, label] of [['signature', 'تصویر امضا'], ['stamp', 'تصویر مهر']] as const) {
      const err = checkImage(body[field], label);
      if (err) return fail(err);
    }

    const saved = setUserSignature(target, {
      signature: body.signature,
      stamp: body.stamp,
      title: body.title === undefined ? undefined : String(body.title).slice(0, 120),
    });
    logAudit(user, 'تنظیم مهر و امضا', 'proformas', target === user.id ? 'مهر و امضای خود' : `کاربر #${target}`);
    return ok({ me: getUserSignature(user.id), user: saved });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
