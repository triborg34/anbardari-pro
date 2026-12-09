import { NextRequest } from 'next/server';
import { all, one, run } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { createDocument, DocType } from '@/lib/docs';

export const dynamic = 'force-dynamic';

const norm = (s: any) => String(s ?? '').trim();

function findOrCreate(table: string, name: string): number | null {
  if (!name) return null;
  const row = one<any>(`SELECT id FROM ${table} WHERE name = ?`, name);
  if (row) return row.id;
  return Number(run(`INSERT INTO ${table} (name) VALUES (?)`, name).lastInsertRowid);
}

export async function POST(req: NextRequest) {
  try {
    await requireUser();
    const body = await req.json();
    const entity = body.entity;
    const rows: any[] = body.rows || [];
    if (!rows.length) return fail('داده‌ای برای ورود وجود ندارد');
    const user = await requireUser(entity === 'persons' ? 'persons' : 'products');

    if (entity === 'persons') {
      let added = 0;
      for (const r of rows) {
        const name = norm(r['نام'] || r['name'] || r['نام شخص']);
        if (!name) continue;
        const groupName = norm(r['گروه'] || r['گروه شخص'] || r['group']);
        const gid = findOrCreate('person_groups', groupName);
        run(
          `INSERT INTO persons (code, name, group_id, phone, mobile, email, address, national_id, note, suspended, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,0,?)`,
          norm(r['کد'] || r['code']),
          name,
          gid,
          norm(r['تلفن'] || r['phone']),
          norm(r['موبایل'] || r['mobile']),
          norm(r['ایمیل'] || r['email']),
          norm(r['آدرس'] || r['address']),
          norm(r['کد ملی'] || r['national_id']),
          norm(r['توضیحات'] || r['note']),
          new Date().toISOString()
        );
        added++;
      }
      logAudit(user, 'ورود گروهی اشخاص از اکسل', 'persons', `${added} رکورد`);
      return ok({ added });
    }

    if (entity === 'products') {
      let added = 0;
      for (const r of rows) {
        const name = norm(r['نام کالا'] || r['کالا'] || r['name']);
        if (!name) continue;
        const gName = norm(r['گروه'] || r['گروه کالا']);
        const sName = norm(r['زیرگروه'] || r['زیر گروه']);
        const gid = findOrCreate('product_groups', gName);
        let sid: number | null = null;
        if (gid) {
          const sg = one<any>('SELECT id FROM product_subgroups WHERE name = ? AND group_id = ?', sName || 'عمومی', gid);
          sid = sg ? sg.id : Number(run('INSERT INTO product_subgroups (group_id, name) VALUES (?,?)', gid, sName || 'عمومی').lastInsertRowid);
        }
        const unitName = norm(r['واحد'] || r['unit']) || 'عدد';
        const uid = findOrCreate('units', unitName);
        const price = Number(r['قیمت'] || r['price'] || 0);
        const seq = Number(
          one<any>('SELECT COALESCE(MAX(sort_order), 0) AS m FROM products WHERE subgroup_id IS ?', sid)?.m || 0
        ) + 1;
        const info = run(
          `INSERT INTO products (subgroup_id, name, code, serial, barcode, unit_id, min_qty, max_qty, price,
                                 has_price, description, sort_order, active, created_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
          sid,
          name,
          norm(r['کد کالا'] || r['کد'] || r['code']),
          norm(r['سریال'] || r['serial']),
          norm(r['بارکد'] || r['barcode']),
          uid,
          Number(r['حداقل'] || 0),
          Number(r['حداکثر'] || 0),
          price,
          price > 0 ? 1 : 0,
          norm(r['شرح کالا'] || r['توضیحات'] || r['description']),
          seq,
          new Date().toISOString()
        );
        const pid = Number(info.lastInsertRowid);
        for (const w of all<any>('SELECT id FROM warehouses')) {
          run('INSERT OR IGNORE INTO warehouse_items (warehouse_id, product_id) VALUES (?,?)', w.id, pid);
        }
        added++;
      }
      logAudit(user, 'ورود گروهی کالاها از اکسل', 'products', `${added} رکورد`);
      return ok({ added });
    }

    if (entity === 'receipt' || entity === 'issue') {
      let added = 0;
      const groups = new Map<string, any[]>();
      for (const r of rows) {
        const key = norm(r['شماره سند'] || r['number']) || 'IMPORT';
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(r);
      }
      for (const [num, items] of groups) {
        const first = items[0];
        const whName = norm(first['انبار'] || first['warehouse']);
        const wh = whName ? one<any>('SELECT id FROM warehouses WHERE name = ?', whName) : null;
        const pName = norm(first['شخص'] || first['person']);
        const per = pName ? one<any>('SELECT id FROM persons WHERE name = ?', pName) : null;
        const mapped = items
          .map((r) => {
            const nm = norm(r['کالا'] || r['نام کالا']);
            const p = nm ? one<any>('SELECT id FROM products WHERE name = ?', nm) : null;
            return { product_id: p?.id, qty: Number(r['مقدار'] || r['تعداد'] || 0) };
          })
          .filter((x) => x.product_id && x.qty > 0);
        if (!mapped.length) continue;
        createDocument(
          {
            type: entity as DocType,
            date: norm(first['تاریخ']) || new Date().toISOString().slice(0, 10),
            number: num === 'IMPORT' ? undefined : num,
            person_id: per?.id ?? null,
            warehouse_id: wh?.id ?? all<any>('SELECT id FROM warehouses LIMIT 1')[0]?.id,
            items: mapped,
          },
          user as any
        );
        added++;
      }
      logAudit(user, 'ورود گروهی اسناد از اکسل', entity, `${added} سند`);
      return ok({ added });
    }

    return fail('نوع ورود پشتیبانی نمی‌شود');
  } catch (e: any) {
    return fail(e.message, e.status || 500);
  }
}
