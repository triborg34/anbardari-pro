import { cookies } from 'next/headers';
import { SignJWT, jwtVerify } from 'jose';
import { one, run } from './db';

const COOKIE = 'anb_session';
const SECRET = new TextEncoder().encode(
  process.env.ANB_SECRET || 'anbardari-pro-secret-key-please-change-2026'
);

export type SessionUser = {
  id: number;
  username: string;
  full_name: string;
  is_admin: boolean;
  permissions: string[];
  /** پوستهٔ کاربر: 'light' | 'dark' */
  theme_mode: string;
  /** رنگ دلخواه کاربر؛ خالی یعنی رنگ پیش‌فرض سیستم */
  theme_color: string;
};

export { MODULES, MODULE_KEYS } from './modules';

export function toSession(row: any): SessionUser {
  let perms: string[] = [];
  try {
    perms = JSON.parse(row.permissions || '[]');
  } catch {
    perms = [];
  }
  return {
    id: row.id,
    username: row.username,
    full_name: row.full_name || row.username,
    is_admin: !!row.is_admin,
    permissions: perms,
    theme_mode: row.theme_mode === 'dark' ? 'dark' : 'light',
    theme_color: typeof row.theme_color === 'string' ? row.theme_color : '',
  };
}

/** مدت نشست: عادی ۱۲ ساعت، با «مرا به خاطر داشته باش» ۳۰ روز */
export const SESSION_HOURS = 12;
export const REMEMBER_DAYS = 30;

/**
 * ساخت نشست کاربر.
 * remember=true → کوکی ماندگار ۳۰ روزه (روی همین دستگاه وارد می‌مانید).
 * remember=false → نشست ۱۲ ساعته مثل قبل.
 */
export async function createSession(userId: number, remember = false) {
  const maxAge = remember ? 60 * 60 * 24 * REMEMBER_DAYS : 60 * 60 * SESSION_HOURS;
  const token = await new SignJWT({ uid: userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(remember ? `${REMEMBER_DAYS}d` : `${SESSION_HOURS}h`)
    .sign(SECRET);
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });
}

export async function destroySession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUser(): Promise<SessionUser | null> {
  try {
    const jar = await cookies();
    const token = jar.get(COOKIE)?.value;
    if (!token) return null;
    const { payload } = await jwtVerify(token, SECRET);
    const uid = Number(payload.uid);
    if (!uid) return null;
    const row = one<any>('SELECT * FROM users WHERE id = ? AND active = 1', uid);
    if (!row) return null;
    return toSession(row);
  } catch {
    return null;
  }
}

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function requireUser(moduleKey?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, 'ابتدا وارد سیستم شوید');
  if (moduleKey && !can(user, moduleKey)) {
    throw new HttpError(403, 'دسترسی به این بخش برای شما مجاز نیست');
  }
  return user;
}

export function can(user: SessionUser | null, moduleKey: string): boolean {
  if (!user) return false;
  if (user.is_admin) return true;
  return user.permissions.includes(moduleKey);
}

export function logAudit(
  user: { id: number; username: string } | null,
  action: string,
  moduleKey: string,
  detail: string
) {
  run(
    'INSERT INTO audit (user_id, username, action, module, detail, created_at) VALUES (?,?,?,?,?,?)',
    user?.id ?? null,
    user?.username ?? 'system',
    action,
    moduleKey,
    detail,
    new Date().toISOString()
  );
}
