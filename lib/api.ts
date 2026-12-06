import { NextResponse } from 'next/server';
import { HttpError } from './auth';

export function ok(data: any = { ok: true }) {
  return NextResponse.json(data);
}

export function fail(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export function guard<T extends any[]>(fn: (...args: T) => Promise<any>) {
  return async (...args: T) => {
    try {
      return await fn(...args);
    } catch (e: any) {
      if (e instanceof HttpError) return fail(e.message, e.status);
      console.error('[API ERROR]', e);
      return fail(e?.message || 'خطای داخلی سرور', 500);
    }
  };
}
