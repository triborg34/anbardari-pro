import { all, one, run, tx } from './db';
import { getSetting, getSettings } from './settings';
import { HttpError } from './auth';
import { isoToJalali } from './format';
import { searchClause } from './search';

export type DocType =
  | 'receipt'
  | 'issue'
  | 'return_in'
  | 'return_out'
  | 'transfer'
  | 'production'
  | 'decomposition'
  | 'purchase_request';

export type DocMeta = {
  key: DocType;
  label: string;
  title: string;
  module: string;
  party: 'person' | 'none';
  warehouses: 'single' | 'double' | 'production';
  stock: boolean;
  color: string;
  /** سند پس از ثبت قابل ویرایش است (گردش‌های انبار از نو ساخته می‌شود) */
  editable?: boolean;
};

export const DOC_TYPES: Record<DocType, DocMeta> = {
  receipt: {
    key: 'receipt', label: 'ورود کالا', title: 'رسید ورود کالا', module: 'receipt',
    party: 'person', warehouses: 'single', stock: true, color: '#16a34a',
    editable: true,
  },
  issue: {
    key: 'issue', label: 'خروج کالا', title: 'حواله خروج کالا', module: 'issue',
    party: 'person', warehouses: 'single', stock: true, color: '#dc2626',
    editable: true,
  },
  return_in: {
    key: 'return_in', label: 'برگشت از ورود کالا', title: 'برگشت از ورود کالا', module: 'return_in',
    party: 'person', warehouses: 'single', stock: true, color: '#f59e0b',
    editable: true,
  },
  return_out: {
    key: 'return_out', label: 'برگشت از خروج کالا', title: 'برگشت از خروج کالا', module: 'return_out',
    party: 'person', warehouses: 'single', stock: true, color: '#0ea5e9',
    editable: true,
  },
  transfer: {
    key: 'transfer', label: 'انتقال کالا بین انبارها', title: 'برگه انتقال کالا', module: 'transfer',
    party: 'none', warehouses: 'double', stock: true, color: '#7c3aed',
  },
  production: {
    key: 'production', label: 'تولید کالا', title: 'برگه تولید کالا', module: 'production',
    party: 'none', warehouses: 'production', stock: true, color: '#0d9488',
    editable: true,
  },
  decomposition: {
    key: 'decomposition', label: 'تجزیه کالا', title: 'برگه تجزیه کالا', module: 'decomposition',
    party: 'none', warehouses: 'production', stock: true, color: '#ea580c',
    editable: true,
  },
  purchase_request: {
    key: 'purchase_request', label: 'درخواست خرید کالا', title: 'برگه درخواست خرید کالا', module: 'purchase_request',
    party: 'person', warehouses: 'single', stock: false, color: '#64748b',
  },
};

export function isDocType(t: string): t is DocType {
  return Object.prototype.hasOwnProperty.call(DOC_TYPES, t);
}

function pad(n: number, len: number) {
  return String(n).padStart(len, '0');
}

export function numberWindow(dateISO: string): string {
  const reset = getSetting('num_reset', 'year');
  const { jy, jm } = isoToJalali(dateISO);
  if (reset === 'month') return `${jy}-${jm}`;
  if (reset === 'none') return 'all';
  return String(jy);
}

export function nextNumber(type: DocType, dateISO: string): string {
  const pattern = getSetting(`num_pattern_${type}`, 'X[N4]') || 'X[N4]';
  const win = numberWindow(dateISO);
  const key = `seq_${type}_${win}`;
  const stored = Number(getSetting(key, '0')) + 1;
  const count = (one<{ c: number }>(
    'SELECT COUNT(*) c FROM documents WHERE type = ?',
    type
  )?.c || 0);
  const seq = Math.max(stored, count + 1);
  const { jy, jm, jd } = isoToJalali(dateISO);
  let out = pattern
    .replace(/\[N(\d*)\]/g, (_m, len) => pad(seq, len ? Number(len) : 4))
    .replace(/\[Y\]/g, String(jy))
    .replace(/\[M\]/g, pad(jm, 2))
    .replace(/\[D\]/g, pad(jd, 2));
  return out;
}

function bumpSequence(type: DocType, dateISO: string) {
  const win = numberWindow(dateISO);
  const key = `seq_${type}_${win}`;
  const cur = Number(getSetting(key, '0'));
  const db = getDbRef();
  db.prepare(
    'INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, String(cur + 1));
}

function getDbRef() {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require('./db').getDb();
}

export type DocInput = {
  type: DocType;
  date: string;
  number?: string;
  person_id?: number | null;
  warehouse_id?: number | null;
  warehouse2_id?: number | null;
  raw_warehouse_id?: number | null;
  product_warehouse_id?: number | null;
  formula_id?: number | null;
  note?: string;
  items: { product_id: number; qty: number; price?: number; note?: string }[];
};

/* ------------------------------------------------------------------ *
 * نوشتن اقلام و گردش‌های یک سند
 * هم برای «ثبت سند جدید» و هم برای «ویرایش سند» استفاده می‌شود تا منطق
 * موجودی در یک جا بماند و سند ویرایش‌شده دقیقاً مثل سند جدید حساب شود.
 * ------------------------------------------------------------------ */
function writeDocumentBody(docId: number, input: DocInput, number: string) {
  const insItem = getDbRef().prepare(
    'INSERT INTO document_items (document_id, product_id, qty, price, note) VALUES (?,?,?,?,?)'
  );
  const insMov = getDbRef().prepare(
    `INSERT INTO movements (document_id, type, number, date, product_id, warehouse_id, qty_in, qty_out, person_id, note)
     VALUES (?,?,?,?,?,?,?,?,?,?)`
  );

  for (const it of input.items) {
    const qty = Number(it.qty || 0);
    if (!it.product_id || qty <= 0) throw new HttpError(400, 'ردیف کالا نامعتبر است (کالا و مقدار)');
    insItem.run(docId, it.product_id, qty, Number(it.price || 0), it.note || '');
  }

  const ensureWhItem = getDbRef().prepare(
    'INSERT OR IGNORE INTO warehouse_items (warehouse_id, product_id) VALUES (?,?)'
  );

  const push = (pid: number, whId: number | null, qtyIn: number, qtyOut: number, note = '') => {
    if (!whId) throw new HttpError(400, 'انبار انتخاب نشده است');
    // اگر کالا هنوز ردیفی در این انبار ندارد، خودکار ساخته می‌شود تا در صفحات موجودی دیده شود
    ensureWhItem.run(whId, pid);
    insMov.run(docId, input.type, number, input.date, pid, whId, qtyIn, qtyOut, input.person_id || null, note);
  };

  if (input.type === 'receipt') {
    for (const it of input.items) push(it.product_id, input.warehouse_id!, Number(it.qty), 0);
  } else if (input.type === 'issue') {
    for (const it of input.items) push(it.product_id, input.warehouse_id!, 0, Number(it.qty));
  } else if (input.type === 'return_in') {
    for (const it of input.items) push(it.product_id, input.warehouse_id!, 0, Number(it.qty));
  } else if (input.type === 'return_out') {
    for (const it of input.items) push(it.product_id, input.warehouse_id!, Number(it.qty), 0);
  } else if (input.type === 'transfer') {
    if (!input.warehouse2_id) throw new HttpError(400, 'انبار مقصد را انتخاب کنید');
    if (input.warehouse_id === input.warehouse2_id) throw new HttpError(400, 'انبار مبدأ و مقصد یکسان است');
    for (const it of input.items) {
      push(it.product_id, input.warehouse_id!, 0, Number(it.qty), 'خروج انتقال');
      push(it.product_id, input.warehouse2_id!, Number(it.qty), 0, 'ورود انتقال');
    }
  } else if (input.type === 'production' || input.type === 'decomposition') {
    const formula = one<any>('SELECT * FROM formulas WHERE id = ?', input.formula_id);
    if (!formula) throw new HttpError(400, 'فرمول انتخاب نشده است');
    const components = all<any>('SELECT * FROM formula_items WHERE formula_id = ?', formula.id);
    const base = Number(formula.qty || 1) || 1;
    const sign = input.type === 'production' ? 1 : -1;

    const totalOut = input.items.reduce((s, i) => s + Number(i.qty), 0);
    const ratio = totalOut / base;
    for (const it of input.items) {
      if (sign === 1) push(it.product_id, input.product_warehouse_id!, Number(it.qty), 0, 'تولید');
      else push(it.product_id, input.product_warehouse_id!, 0, Number(it.qty), 'تجزیه');
    }
    for (const c of components) {
      const q = Number(c.qty) * ratio;
      if (q <= 0) continue;
      if (sign === 1) push(c.product_id, input.raw_warehouse_id!, 0, q, 'مصرف تولید');
      else push(c.product_id, input.raw_warehouse_id!, q, 0, 'خروجی تجزیه');
    }
  } else if (input.type === 'purchase_request') {
    // درخواست خرید موجودی را تغییر نمی‌دهد
  } else {
    throw new HttpError(400, 'نوع سند نامعتبر است');
  }
}

function assertDocInput(input: DocInput) {
  if (!DOC_TYPES[input.type]) throw new HttpError(400, 'نوع سند نامعتبر است');
  if (!input.date) throw new HttpError(400, 'تاریخ سند الزامی است');
  if (!input.items || input.items.length === 0) throw new HttpError(400, 'حداقل یک ردیف کالا لازم است');
}

export function createDocument(input: DocInput, user: { id: number; username: string }) {
  const meta = DOC_TYPES[input.type];
  if (!meta) throw new HttpError(400, 'نوع سند نامعتبر است');
  assertDocInput(input);

  return tx(() => {
    const number = input.number && input.number.trim() ? input.number.trim() : nextNumber(input.type, input.date);
    const now = new Date().toISOString();
    const info = run(
      `INSERT INTO documents (type, number, date, person_id, warehouse_id, warehouse2_id,
        raw_warehouse_id, product_warehouse_id, formula_id, note, user_id, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      input.type,
      number,
      input.date,
      input.person_id || null,
      input.warehouse_id || null,
      input.warehouse2_id || null,
      input.raw_warehouse_id || null,
      input.product_warehouse_id || null,
      input.formula_id || null,
      input.note || '',
      user.id,
      now
    );
    const docId = Number(info.lastInsertRowid);
    writeDocumentBody(docId, input, number);
    bumpSequence(input.type, input.date);
    return { id: docId, number };
  });
}

/** آیا سند قابل ویرایش است؟ (سندهای تبدیل‌شده و انواع غیرمجاز قابل ویرایش نیستند) */
export function canEditDocument(doc: any): boolean {
  if (!doc) return false;
  const meta = DOC_TYPES[doc.type as DocType];
  if (!meta || !meta.editable) return false;
  if (doc.converted_from) return false;
  return true;
}

/**
 * ویرایش سند موجود: سربرگ سند به‌روزرسانی و اقلام و گردش‌های انبار کامل از نو
 * ساخته می‌شوند تا موجودی درست بماند (سند و شمارهٔ آن حفظ می‌شود).
 */
export function updateDocument(id: number, input: DocInput, user: { id: number; username: string }) {
  return tx(() => {
    const doc = one<any>('SELECT * FROM documents WHERE id = ?', id);
    if (!doc) throw new HttpError(404, 'سند یافت نشد');
    if (!isDocType(doc.type)) throw new HttpError(400, 'نوع سند نامعتبر است');
    if (!canEditDocument(doc)) throw new HttpError(400, 'این سند قابل ویرایش نیست');
    if (input.type !== doc.type) throw new HttpError(400, 'نوع سند قابل تغییر نیست');
    assertDocInput(input);

    const number = input.number && input.number.trim() ? input.number.trim() : doc.number;
    const dup = one<any>('SELECT id FROM documents WHERE type = ? AND number = ? AND id <> ?', doc.type, number, id);
    if (dup) throw new HttpError(400, 'شمارهٔ سند تکراری است');

    run('DELETE FROM movements WHERE document_id = ?', id);
    run('DELETE FROM document_items WHERE document_id = ?', id);

    run(
      `UPDATE documents SET number = ?, date = ?, person_id = ?, warehouse_id = ?, warehouse2_id = ?,
        raw_warehouse_id = ?, product_warehouse_id = ?, formula_id = ?, note = ?,
        edited_at = ?, edited_by = ?
       WHERE id = ?`,
      number,
      input.date,
      input.person_id || null,
      input.warehouse_id || null,
      input.warehouse2_id || null,
      input.raw_warehouse_id || null,
      input.product_warehouse_id || null,
      input.formula_id || null,
      input.note || '',
      new Date().toISOString(),
      user.username || '',
      id
    );

    writeDocumentBody(id, input, number);
    return { id, number };
  });
}

export function deleteDocument(id: number) {
  return tx(() => {
    const doc = one<any>('SELECT * FROM documents WHERE id = ?', id);
    if (!doc) throw new HttpError(404, 'سند یافت نشد');
    const child = one<any>('SELECT id FROM documents WHERE converted_from = ?', id);
    if (child) throw new HttpError(400, 'این درخواست خرید به سند ورود تبدیل شده و قابل حذف نیست');
    run('DELETE FROM movements WHERE document_id = ?', id);
    run('DELETE FROM document_items WHERE document_id = ?', id);
    run('DELETE FROM documents WHERE id = ?', id);
    return { ok: true };
  });
}

export function getDocument(id: number) {
  const doc = one<any>(
    `SELECT d.*, p.name AS person_name, w.name AS warehouse_name, w2.name AS warehouse2_name,
            rw.name AS raw_warehouse_name, pw.name AS product_warehouse_name, f.name AS formula_name,
            u.full_name AS user_name
     FROM documents d
     LEFT JOIN persons p ON p.id = d.person_id
     LEFT JOIN warehouses w ON w.id = d.warehouse_id
     LEFT JOIN warehouses w2 ON w2.id = d.warehouse2_id
     LEFT JOIN warehouses rw ON rw.id = d.raw_warehouse_id
     LEFT JOIN warehouses pw ON pw.id = d.product_warehouse_id
     LEFT JOIN formulas f ON f.id = d.formula_id
     LEFT JOIN users u ON u.id = d.user_id
     WHERE d.id = ?`,
    id
  );
  if (!doc) throw new HttpError(404, 'سند یافت نشد');
  const items = all<any>(
    `SELECT di.*, p.name AS product_name, p.code AS product_code, p.serial AS serial,
            p.description AS description, p.barcode AS barcode,
            u.name AS unit_name, pg.name AS group_name, psg.name AS subgroup_name
     FROM document_items di
     LEFT JOIN products p ON p.id = di.product_id
     LEFT JOIN units u ON u.id = p.unit_id
     LEFT JOIN product_subgroups psg ON psg.id = p.subgroup_id
     LEFT JOIN product_groups pg ON pg.id = psg.group_id
     WHERE di.document_id = ? ORDER BY di.id`,
    id
  );
  return { ...doc, items, meta: DOC_TYPES[doc.type as DocType] };
}

export function listDocuments(type: string, filters: Record<string, any>, limit = 500) {
  const where: string[] = ['d.type = ?'];
  const params: any[] = [type];
  if (filters.from) { where.push('d.date >= ?'); params.push(filters.from); }
  if (filters.to) { where.push('d.date <= ?'); params.push(filters.to); }
  if (filters.person_id) { where.push('d.person_id = ?'); params.push(Number(filters.person_id)); }
  if (filters.warehouse_id) {
    where.push('(d.warehouse_id = ? OR d.warehouse2_id = ? OR d.raw_warehouse_id = ? OR d.product_warehouse_id = ?)');
    params.push(Number(filters.warehouse_id), Number(filters.warehouse_id), Number(filters.warehouse_id), Number(filters.warehouse_id));
  }
  if (filters.q) {
    // شماره سند، توضیح سند، نام/موبایل شخص و نام/شرح کالاهای داخل سند
    const s = searchClause([
      'd.number', 'd.note', 'p.name', 'p.mobile',
      '(SELECT GROUP_CONCAT(pp.name || \' \' || COALESCE(pp.description, \'\'), \' \') FROM document_items ii LEFT JOIN products pp ON pp.id = ii.product_id WHERE ii.document_id = d.id)',
    ], filters.q);
    if (s.clause) {
      where.push(s.clause.replace(/^\s*AND\s*/, ''));
      params.push(...s.params);
    }
  }
  params.push(limit);
  return all<any>(
    `SELECT d.*, p.name AS person_name, w.name AS warehouse_name, w2.name AS warehouse2_name,
            (SELECT COUNT(*) FROM document_items di WHERE di.document_id = d.id) AS item_count,
            (SELECT COALESCE(SUM(qty),0) FROM document_items di WHERE di.document_id = d.id) AS total_qty,
            u.full_name AS user_name
     FROM documents d
     LEFT JOIN persons p ON p.id = d.person_id
     LEFT JOIN warehouses w ON w.id = d.warehouse_id
     LEFT JOIN warehouses w2 ON w2.id = d.warehouse2_id
     LEFT JOIN users u ON u.id = d.user_id
     WHERE ${where.join(' AND ')}
     ORDER BY d.date DESC, d.id DESC LIMIT ?`,
    ...params
  );
}
