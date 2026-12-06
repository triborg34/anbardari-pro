import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { DOC_TYPES, deleteDocument, getDocument, isDocType } from '@/lib/docs';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await requireUser();
    const { id } = await ctx.params;
    return ok(getDocument(Number(id)));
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
