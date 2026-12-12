import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { assignMissingCodes, codePattern, nextCode } from '@/lib/autoCode';

export const dynamic = 'force-dynamic';

/** کد پیشنهادی بعدی گروه + الگوی فعال (برای پیش‌پر کردن فرم گروه) */
export async function GET() {
  try {
    await requireUser('products');
    return ok({ code: nextCode('product_group'), pattern: codePattern('product_group') });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

/** تولید کد برای گروه‌های بدون کد (همه یا فقط شناسه‌های داده‌شده) */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('products');
    const body = await req.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
    const count = assignMissingCodes('product_group', ids);
    if (count) {
      logAudit(user, 'تولید کد گروه', 'products', `تعداد ${count} گروه — الگو ${codePattern('product_group')}`);
    }
    return ok({ count });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
