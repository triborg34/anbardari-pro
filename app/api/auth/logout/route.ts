import { destroySession, getSessionUser, logAudit } from '@/lib/auth';
import { ok } from '@/lib/api';

export const dynamic = 'force-dynamic';

export async function POST() {
  const user = await getSessionUser();
  if (user) logAudit(user, 'خروج از سیستم', 'auth', '');
  await destroySession();
  return ok();
}
