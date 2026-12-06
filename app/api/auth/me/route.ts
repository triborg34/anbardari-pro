import { getSessionUser, MODULES, toSession } from '@/lib/auth';
import { getSettings } from '@/lib/settings';
import { one } from '@/lib/db';
import { ok } from '@/lib/api';
import { ensureAutoBackup } from '@/lib/autoBackup';

export const dynamic = 'force-dynamic';

export async function GET() {
  ensureAutoBackup();
  const user = await getSessionUser();
  const raw = user ? one<any>('SELECT * FROM users WHERE id = ?', user.id) : null;
  const settings = getSettings();
  delete settings.seq_dummy;
  return ok({
    user: raw ? toSession(raw) : null,
    modules: MODULES,
    settings,
  });
}
