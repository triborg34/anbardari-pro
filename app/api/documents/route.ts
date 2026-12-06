import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { DOC_TYPES, createDocument, isDocType, listDocuments } from '@/lib/docs';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const type = req.nextUrl.searchParams.get('type') || '';
    if (!isDocType(type)) return fail('نوع سند نامعتبر است');
    const meta = DOC_TYPES[type];
    await requireUser(meta.module);
    const filters: Record<string, any> = {};
    req.nextUrl.searchParams.forEach((v, k) => (filters[k] = v));
    return ok({ rows: listDocuments(type, filters) });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const type = body.type;
    if (!isDocType(type)) return fail('نوع سند نامعتبر است');
    const user = await requireUser(DOC_TYPES[type].module);
    const res = createDocument({ ...body, type }, user);
    logAudit(user, 'ثبت سند', DOC_TYPES[type].module, `${DOC_TYPES[type].label} شماره ${res.number}`);
    return ok(res);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
