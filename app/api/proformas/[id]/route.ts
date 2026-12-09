import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { deleteProforma, getProforma, saveProforma } from '@/lib/proformas';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, ctx: Ctx) {
  try {
    await requireUser('proformas');
    const { id } = await ctx.params;
    const pf = getProforma(Number(id));
    if (!pf) return fail('پیش فاکتور یافت نشد', 404);
    return ok(pf);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireUser('proformas');
    const { id } = await ctx.params;
    const body = await req.json();
    const saved = saveProforma({ ...body, id: Number(id) }, user);
    logAudit(user, 'ویرایش پیش فاکتور', 'proformas', `پیش فاکتور ${saved?.number || id}`);
    return ok(saved);
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

export async function DELETE(_req: NextRequest, ctx: Ctx) {
  try {
    const user = await requireUser('proformas');
    const { id } = await ctx.params;
    const pf = getProforma(Number(id));
    deleteProforma(Number(id));
    logAudit(user, 'حذف پیش فاکتور', 'proformas', `پیش فاکتور ${pf?.number || id}`);
    return ok();
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
