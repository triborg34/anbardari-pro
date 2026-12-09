'use client';

/**
 * دسترسی کاربر جاری به یک ماژول.
 * نتیجه یک بار از /api/auth/me خوانده و بین کامپوننت‌ها به اشتراک گذاشته می‌شود
 * تا برای هر دکمه، درخواست تازه‌ای به سرور نرود.
 */
import { useEffect, useState } from 'react';

type Session = { id: number; is_admin?: boolean; permissions?: string[] } | null;

let cache: Session | undefined;
let pending: Promise<Session> | null = null;

function fetchSession(): Promise<Session> {
  if (cache !== undefined) return Promise.resolve(cache);
  if (!pending) {
    pending = fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { user: null }))
      .then((d: any) => {
        const u = d?.user;
        cache = u ? { id: u.id, is_admin: !!u.is_admin, permissions: u.permissions || [] } : null;
        return cache;
      })
      .catch(() => {
        cache = null;
        return null;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

function allowed(session: Session, mod: string) {
  return !!(session && (session.is_admin || (session.permissions || []).includes(mod)));
}

export function useCan(mod: string): boolean {
  const [ok, setOk] = useState<boolean>(() => allowed(cache ?? null, mod));
  useEffect(() => {
    let alive = true;
    fetchSession().then((s) => {
      if (alive) setOk(allowed(s, mod));
    });
    return () => {
      alive = false;
    };
  }, [mod]);
  return ok;
}
