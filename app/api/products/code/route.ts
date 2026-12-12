import { NextRequest } from 'next/server';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { assignMissingCodes, codePattern, nextProductCode } from '@/lib/productCode';

export const dynamic = 'force-dynamic';

/** کد پیشنهادی بعدی + الگوی فعال (برای پیش‌پر کردن فرم کالای جدید) */
export async function GET() {
  try {
    await requireUser('products');
    return ok({ code: nextProductCode(), pattern: codePattern() });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}

/** تولید کد برای کالاهای بدون کد (همه یا فقط شناسه‌های داده‌شده) */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('products');
    const body = await req.json().catch(() => ({}));
    const ids: number[] = Array.isArray(body.ids) ? body.ids.map(Number).filter(Boolean) : [];
    const count = assignMissingCodes(ids);
    if (count) logAudit(user, 'تولید کد کالا', 'products', `تعداد ${count} کالا — الگو ${codePattern()}`);
    return ok({ count });
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
