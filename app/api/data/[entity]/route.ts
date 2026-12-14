import { NextRequest } from 'next/server';
import bcrypt from 'bcryptjs';
import { all, one, run } from '@/lib/db';
import { entityFor } from '@/lib/entities';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { assignCode, codeAuto, rememberCodeSeq } from '@/lib/autoCode';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ entity: string }> };

export async function GET(req: NextRequest, ctx: Ctx) {
  try {
    const { entity } = await ctx.params;
    const def = entityFor(entity);
    await requireUser(def.module);
    const sp = req.nextUrl.searchParams;
    const filters: Record<string, any> = {};
    sp.forEach((v, k) => (filters[k] = v));
    const { sql, params } = def.list(filters);
    return ok({ rows: all(sql, ...params) });
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}

function pick(body: any, fields: string[]) {
  const out: Record<string, any> = {};
  for (const f of fields) if (body[f] !== undefined) out[f] = body[f];
  return out;
}

export async function POST(req: NextRequest, ctx: Ctx) {
  try {
    const { entity } = await ctx.params;
    const def = entityFor(entity);
    const user = await requireUser(def.module);
    const body = await req.json();
    for (const r of def.required || []) {
      if (body[r] === undefined || body[r] === null || body[r] === '') return fail(`فیلد ${r} الزامی است`);
    }
    const data = pick(body, def.fields);

    if (entity === 'users') {
      if (!body.password) return fail('رمز عبور الزامی است');
      data.password_hash = bcrypt.hashSync(String(body.password), 10);
      data.created_at = new Date().toISOString();
      if (Array.isArray(data.permissions)) data.permissions = JSON.stringify(data.permissions);
      if (data.is_admin !== undefined) data.is_admin = data.is_admin ? 1 : 0;
      // سوییچ «فعال» در فرم کاربر مقدار boolean می‌فرستد و SQLite آن را نمی‌پذیرد
      if (data.active !== undefined) data.active = data.active ? 1 : 0;
      const cols = Object.keys(data);
      const info = run(
        `INSERT INTO users (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
        ...cols.map((c) => data[c])
      );
      logAudit(user, 'ایجاد کاربر', 'users', `کاربر ${data.username}`);
      return ok({ id: Number(info.lastInsertRowid) });
    }

    if (entity === 'products') {
      data.created_at = new Date().toISOString();
      if (data.has_price !== undefined) data.has_price = data.has_price ? 1 : 0;
      if (data.has_price === 0) data.price = 0;
      // کالای جدید در انتهای لیست زیرگروه خود قرار می‌گیرد
      const last = one<any>(
        'SELECT COALESCE(MAX(sort_order), 0) AS m FROM products WHERE subgroup_id IS ?',
        data.subgroup_id ?? null
      );
      data.sort_order = Number(last?.m || 0) + 1;
    }
    if (entity === 'persons') {
      data.created_at = new Date().toISOString();
      if (data.suspended === undefined) data.suspended = 0;
    }
    if (Array.isArray(data.permissions)) data.permissions = JSON.stringify(data.permissions);
    if (typeof data.suspended === 'boolean') data.suspended = data.suspended ? 1 : 0;
    if (typeof data.active === 'boolean') data.active = data.active ? 1 : 0;
    if (entity === 'warehouses' && data.active === undefined) data.active = 1;

    const cols = Object.keys(data);
    const info = run(
      `INSERT INTO ${def.table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
      ...cols.map((c) => data[c])
    );
    const id = Number(info.lastInsertRowid);
    // کالا دیگر خودکار در همهٔ انبارها ساخته نمیشود؛
    // فقط انبارهایی که کاربر در فرم انتخاب کند ردیف انبار میگیرند

    // کد خودکار گروه کالا: اگر کد خالی باشد و تولید خودکار روشن باشد، از الگوی تنظیمات ساخته می‌شود
    if (entity === 'product_groups') {
      const noCode = data.code === undefined || data.code === null || String(data.code).trim() === '';
      const dup = !noCode && !!one('SELECT id FROM product_groups WHERE code = ? AND id <> ?', String(data.code).trim(), id);
      if ((noCode && codeAuto('product_group')) || dup) {
        const code = assignCode('product_group', id);
        if (code) data.code = code;
      } else if (!noCode) {
        rememberCodeSeq('product_group', String(data.code));
      }
    }

    logAudit(user, 'درج رکورد', def.module, `${entity}: ${data.name || data.username || id}`);
    return ok({ id });
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}

export async function PUT(req: NextRequest, ctx: Ctx) {
  try {
    const { entity } = await ctx.params;
    const def = entityFor(entity);
    const user = await requireUser(def.module);
    const body = await req.json();
    const id = Number(body.id);
    if (!id) return fail('شناسه الزامی است');
    const data = pick(body, def.fields);

    if (entity === 'users') {
      if (body.password) data.password_hash = bcrypt.hashSync(String(body.password), 10);
      if (Array.isArray(data.permissions)) data.permissions = JSON.stringify(data.permissions);
      if (data.is_admin !== undefined) data.is_admin = data.is_admin ? 1 : 0;
      if (data.active !== undefined) data.active = data.active ? 1 : 0;
      if (id === 1 && data.is_admin === 0) return fail('مدیر اصلی سیستم را نمی‌توان تغییر داد');
    }
    if (typeof data.suspended === 'boolean') data.suspended = data.suspended ? 1 : 0;
    if (typeof data.active === 'boolean') data.active = data.active ? 1 : 0;
    if (entity === 'products' && data.has_price !== undefined) {
      data.has_price = data.has_price ? 1 : 0;
      if (data.has_price === 0) data.price = 0;
    }
    // کد گروه کالا: خالی → تولید خودکار، تکراری → خطا، وگرنه شمارنده هم‌گام می‌شود
    let autoGroupCode = false;
    if (entity === 'product_groups' && data.code !== undefined) {
      const code = String(data.code).trim();
      if (code === '') {
        autoGroupCode = codeAuto('product_group');
        delete data.code;
      } else {
        if (one('SELECT id FROM product_groups WHERE code = ? AND id <> ?', code, id)) {
          return fail('این کد گروه قبلاً استفاده شده است');
        }
        rememberCodeSeq('product_group', code);
      }
    }

    const cols = Object.keys(data);
    if (!cols.length) {
      if (autoGroupCode) {
        assignCode('product_group', id);
        return ok();
      }
      return fail('داده‌ای برای ویرایش وجود ندارد');
    }
    run(
      `UPDATE ${def.table} SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`,
      ...cols.map((c) => data[c]),
      id
    );
    if (autoGroupCode) assignCode('product_group', id);
    logAudit(user, 'ویرایش رکورد', def.module, `${entity}#${id}: ${data.name || data.username || ''}`);
    return ok();
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
  try {
    const { entity } = await ctx.params;
    const def = entityFor(entity);
    const user = await requireUser(def.module);
    const id = Number(req.nextUrl.searchParams.get('id'));
    if (!id) return fail('شناسه الزامی است');

    if (entity === 'users') {
      if (id === 1) return fail('مدیر اصلی سیستم قابل حذف نیست');
      if (id === user.id) return fail('کاربر جاری قابل حذف نیست');
    }
    if (entity === 'persons') {
      const used = one<any>('SELECT COUNT(*) c FROM documents WHERE person_id = ?', id);
      if (used && used.c > 0) return fail('این شخص در اسناد استفاده شده و قابل حذف نیست (از قطع همکاری استفاده کنید)');
    }
    if (entity === 'warehouses') {
      const used = one<any>(
        `SELECT (SELECT COUNT(*) FROM documents WHERE warehouse_id = ? OR warehouse2_id = ? OR raw_warehouse_id = ? OR product_warehouse_id = ?) AS c`,
        id, id, id, id
      );
      if (used && used.c > 0) return fail('این انبار در اسناد استفاده شده؛ آن را غیرفعال کنید');
    }
    if (entity === 'products') {
      const used = one<any>('SELECT COUNT(*) c FROM document_items WHERE product_id = ?', id);
      if (used && used.c > 0) return fail('این کالا در اسناد استفاده شده و قابل حذف نیست');
      // فرمولهایی که این کالا محصول پایهٔ آنهاست + اقلام فرمولهایreferencing آن پاک میشوند
      // تا فرمولهای یتیم با کالای ناموجود در اسناد تولید باقی نمانند
      const fids = all<any>('SELECT id FROM formulas WHERE product_id = ?', id);
      for (const f of fids) run('DELETE FROM formula_items WHERE formula_id = ?', f.id);
      run('DELETE FROM formulas WHERE product_id = ?', id);
      run('DELETE FROM formula_items WHERE product_id = ?', id);
      // گردشهای یتیم (اسنادی که حذف شدهاند) هم پاک میشوند
      run('DELETE FROM movements WHERE product_id = ?', id);
    }
    if (entity === 'product_groups') {
      const subs = all<any>('SELECT id FROM product_subgroups WHERE group_id = ?', id);
      // ردیف‌های انبارِ کالاهای این گروه هم پاک می‌شوند تا دادهٔ یتیم نماند
      run(
        `DELETE FROM warehouse_items WHERE product_id IN (
           SELECT p.id FROM products p JOIN product_subgroups s ON s.id = p.subgroup_id WHERE s.group_id = ?
         )`,
        id
      );
      for (const s of subs) run('DELETE FROM products WHERE subgroup_id = ?', s.id);
      run('DELETE FROM product_subgroups WHERE group_id = ?', id);
    }
    if (entity === 'product_subgroups') {
      // حذف آبشاری: خودِ زیرگروه + همه زیرگروه‌های تودرتو + کالاها و ردیف‌های انبارشان
      const ids: number[] = [];
      const stack = [id];
      while (stack.length) {
        const cur = stack.pop() as number;
        if (ids.includes(cur)) continue;
        ids.push(cur);
        for (const ch of all<any>('SELECT id FROM product_subgroups WHERE parent_id = ?', cur)) stack.push(Number(ch.id));
      }
      const marks = ids.map(() => '?').join(',');
      run(
        `DELETE FROM warehouse_items WHERE product_id IN (SELECT id FROM products WHERE subgroup_id IN (${marks}))`,
        ...ids
      );
      run(`DELETE FROM products WHERE subgroup_id IN (${marks})`, ...ids);
      run(`DELETE FROM product_subgroups WHERE id IN (${marks})`, ...ids);
      logAudit(user, 'حذف رکورد', def.module, `${entity}#${id} (+${ids.length - 1} زیرگروه تودرتو)`);
      return ok();
    }
    if (entity === 'products') {
      run('DELETE FROM warehouse_items WHERE product_id = ?', id);
    }
    if (entity === 'persons') run('DELETE FROM movements WHERE person_id = ? AND document_id IS NULL', id);
    run(`DELETE FROM ${def.table} WHERE id = ?`, id);
    logAudit(user, 'حذف رکورد', def.module, `${entity}#${id}`);
    return ok();
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}
