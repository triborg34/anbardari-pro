import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { DOC_TYPES, canEditDocument, deleteDocument, getDocument, isDocType, updateDocument } from '@/lib/docs';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await requireUser();
    const { id } = await ctx.params;
    const doc = getDocument(Number(id));
    return ok({ ...doc, canEdit: canEditDocument(doc) });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

/** ویرایش سند: اقلام و گردش‌های انبار از نو ساخته می‌شوند */
export async function PUT(req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const docId = Number(id);
    if (!docId) return fail('شناسهٔ سند نامعتبر است');
    const doc = getDocument(docId);
    if (!isDocType(doc.type)) return fail('نوع سند نامعتبر است');
    const meta = DOC_TYPES[doc.type];
    const user = await requireUser(meta.module);
    const body = await req.json();
    const res = updateDocument(docId, { ...body, type: doc.type }, user);
    logAudit(user, 'ویرایش سند', meta.module, `${meta.label} شماره ${res.number}`);
    return ok(res);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const { id } = await ctx.params;
    const doc = getDocument(Number(id));
    if (!isDocType(doc.type)) return fail('نوع سند نامعتبر');
    const user = await requireUser(DOC_TYPES[doc.type].module);
    deleteDocument(Number(id));
    logAudit(user, 'حذف سند', DOC_TYPES[doc.type].module, `${DOC_TYPES[doc.type].label} شماره ${doc.number}`);
    return ok();
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
