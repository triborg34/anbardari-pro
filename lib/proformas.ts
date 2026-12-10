import { all, one, run, tx } from './db';
import { HttpError } from './auth';
import { getSetting, getSettings } from './settings';
import { isoToJalali } from './format';
import { searchClause } from './search';

import { PROFORMA_STATUS, computeTotals } from './proformaMath';
import type { ProformaItem, ProformaTotals, ProformaStatus } from './proformaMath';

export type { ProformaItem, ProformaTotals, ProformaStatus };
export { PROFORMA_STATUS };

export type ProformaHeader = {
  id?: number;
  number?: string;
  date: string;
  valid_until?: string | null;
  person_id?: number | null;
  buyer_name?: string;
  buyer_economic_code?: string;
  buyer_national_id?: string;
  buyer_phone?: string;
  buyer_mobile?: string;
  buyer_address?: string;
  seller_name?: string;
  seller_economic_code?: string;
  seller_national_id?: string;
  seller_phone?: string;
  seller_address?: string;
  discount?: number;
  tax_rate?: number;
  payment_terms?: string;
  note?: string;
  status?: ProformaStatus;
  signature_user_id?: number | null;
  show_signature?: number;
  has_discount?: number;
};

export function roundDigits(): number {
  const d = Number(getSetting('round_numbers', '3'));
  return Number.isFinite(d) && d >= 0 && d <= 6 ? d : 2;
}

/** جمع‌های پیش فاکتور با در نظر گرفتن تعداد رقم اعشار تنظیمات */
export function totalsOf(items: ProformaItem[], headerDiscount = 0, defaultTaxRate = 0): ProformaTotals {
  return computeTotals(items, headerDiscount, defaultTaxRate, roundDigits());
}

function pad(n: number, len: number) {
  return String(n).padStart(len, '0');
}

function numberWindow(dateISO: string): string {
  const reset = getSetting('num_reset', 'year');
  const { jy, jm } = isoToJalali(dateISO);
  if (reset === 'month') return `${jy}-${jm}`;
  if (reset === 'none') return 'all';
  return String(jy);
}

export function nextProformaNumber(dateISO: string): string {
  const pattern = getSetting('num_pattern_proforma', 'PF[N4]') || 'PF[N4]';
  const win = numberWindow(dateISO);
  const stored = Number(getSetting(`seq_proforma_${win}`, '0')) + 1;
  const count = one<{ c: number }>('SELECT COUNT(*) c FROM proformas')?.c || 0;
  const seq = Math.max(stored, count + 1);
  const { jy, jm, jd } = isoToJalali(dateISO);
  return pattern
    .replace(/\[N(\d*)\]/g, (_m, len) => pad(seq, len ? Number(len) : 4))
    .replace(/\[Y\]/g, String(jy))
    .replace(/\[M\]/g, pad(jm, 2))
    .replace(/\[D\]/g, pad(jd, 2));
}

function bumpSequence(dateISO: string) {
  const win = numberWindow(dateISO);
  const key = `seq_proforma_${win}`;
  const cur = Number(getSetting(key, '0'));
  run(
    'INSERT INTO settings (key, value) VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    key,
    String(cur + 1)
  );
}

const ITEM_COLUMNS =
  'id, proforma_id, product_id, code, name, description, unit_name, qty, price, discount, tax_rate, sort_order';

export function getProforma(id: number) {
  const head = one<any>('SELECT * FROM proformas WHERE id = ?', id);
  if (!head) return null;
  const items = all<any>(
    `SELECT ${ITEM_COLUMNS} FROM proforma_items WHERE proforma_id = ? ORDER BY sort_order, id`,
    id
  );
  const totals = totalsOf(items, Number(head.discount) || 0, Number(head.tax_rate) || 0);
  return { ...head, items, totals };
}

export function listProformas(filters: { q?: string; status?: string; from?: string; to?: string; limit?: number } = {}) {
  const where: string[] = ['1=1'];
  const params: any[] = [];
  if (filters.status) { where.push('p.status = ?'); params.push(filters.status); }
  if (filters.from) { where.push('p.date >= ?'); params.push(filters.from); }
  if (filters.to) { where.push('p.date <= ?'); params.push(filters.to); }
  if (filters.q) {
    const s = searchClause(
      [
        'p.number', 'p.buyer_name', 'p.note', 'per.name', 'per.mobile',
        '(SELECT GROUP_CONCAT(it.name || \' \' || COALESCE(it.description, \'\'), \' \') FROM proforma_items it WHERE it.proforma_id = p.id)',
      ],
      filters.q
    );
    if (s.clause) { where.push(s.clause.replace(/^\s*AND\s*/, '')); params.push(...s.params); }
  }
  params.push(Math.min(Number(filters.limit) || 500, 2000));
  const rows = all<any>(
    `SELECT p.*, per.name AS person_name,
            (SELECT COUNT(*) FROM proforma_items it WHERE it.proforma_id = p.id) AS item_count,
            (SELECT COALESCE(SUM(it.qty * it.price - it.discount), 0) FROM proforma_items it WHERE it.proforma_id = p.id) AS items_total,
            (SELECT COALESCE(SUM((it.qty * it.price - it.discount) * it.tax_rate / 100.0), 0)
               FROM proforma_items it WHERE it.proforma_id = p.id) AS items_tax
     FROM proformas p
     LEFT JOIN persons per ON per.id = p.person_id
     WHERE ${where.join(' AND ')}
     ORDER BY p.date DESC, p.id DESC LIMIT ?`,
    ...params
  );
  return rows.map((r) => ({
    ...r,
    total:
      Math.max(0, Number(r.items_total) || 0) -
      Math.min(Number(r.discount) || 0, Math.max(0, Number(r.items_total) || 0)) +
      (Number(r.items_tax) || 0),
  }));
}

export type SaveProformaInput = ProformaHeader & { items: ProformaItem[] };

export function saveProforma(input: SaveProformaInput, user: { id: number; username: string }) {
  if (!input.date) throw new HttpError(400, 'تاریخ پیش فاکتور الزامی است');
  if (!input.items || !input.items.length) throw new HttpError(400, 'حداقل یک ردیف کالا لازم است');
  const now = new Date().toISOString();
  const st = getSettings();
  const validUntil = input.valid_until || defaultValidUntil(input.date);
  const taxRate = Number(input.tax_rate ?? st.proforma_tax_rate ?? 0) || 0;

  return tx(() => {
    let id = Number(input.id) || 0;
    const values = [
      input.person_id ?? null,
      input.buyer_name ?? '',
      input.buyer_economic_code ?? '',
      input.buyer_national_id ?? '',
      input.buyer_phone ?? '',
      input.buyer_mobile ?? '',
      input.buyer_address ?? '',
      input.seller_name ?? st.company_name ?? '',
      input.seller_economic_code ?? st.economic_code ?? '',
      input.seller_national_id ?? st.national_id ?? '',
      input.seller_phone ?? st.company_phone ?? '',
      input.seller_address ?? st.company_address ?? '',
      Number(input.discount) || 0,
      taxRate,
      input.payment_terms ?? st.proforma_payment_terms ?? 'نقدی',
      input.note ?? '',
      input.status && PROFORMA_STATUS[input.status as ProformaStatus] ? input.status : 'draft',
      input.signature_user_id ?? user.id,
      input.show_signature === undefined ? 1 : Number(input.show_signature) ? 1 : 0,
      input.has_discount === undefined ? 1 : Number(input.has_discount) ? 1 : 0,
    ];

    if (id) {
      run(
        `UPDATE proformas SET person_id=?, buyer_name=?, buyer_economic_code=?, buyer_national_id=?,
           buyer_phone=?, buyer_mobile=?, buyer_address=?, seller_name=?, seller_economic_code=?, seller_national_id=?,
           seller_phone=?, seller_address=?, discount=?, tax_rate=?, payment_terms=?, note=?, status=?,
           signature_user_id=?, show_signature=?, has_discount=?, date=?, valid_until=?, updated_at=?
         WHERE id=?`,
        ...values,
        input.date,
        validUntil,
        now,
        id
      );
      run('DELETE FROM proforma_items WHERE proforma_id = ?', id);
    } else {
      const number = (input.number || '').trim() || nextProformaNumber(input.date);
      const res = run(
        `INSERT INTO proformas (person_id, buyer_name, buyer_economic_code, buyer_national_id,
           buyer_phone, buyer_mobile, buyer_address, seller_name, seller_economic_code, seller_national_id,
           seller_phone, seller_address, discount, tax_rate, payment_terms, note, status,
           signature_user_id, show_signature, has_discount, date, valid_until, number, user_id, created_at, updated_at)
         VALUES (${Array(values.length).fill('?').join(',')}, ?, ?, ?, ?, ?, ?)`,
        ...values,
        input.date,
        validUntil,
        number,
        user.id,
        now,
        now
      );
      id = Number(res.lastInsertRowid);
      bumpSequence(input.date);
    }

    const insItem = (it: ProformaItem, idx: number) =>
      run(
        `INSERT INTO proforma_items (proforma_id, product_id, code, name, description, unit_name, qty, price, discount, tax_rate, sort_order)
         VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        id,
        it.product_id ?? null,
        it.code ?? '',
        (it.name || '').trim() || '—',
        it.description ?? '',
        it.unit_name ?? '',
        Number(it.qty) || 0,
        Number(it.price) || 0,
        Number(it.discount) || 0,
        Number(it.tax_rate) || 0,
        Number(it.sort_order ?? idx)
      );

    input.items.forEach(insItem);
    return getProforma(id);
  });
}

export function deleteProforma(id: number) {
  return tx(() => {
    run('DELETE FROM proforma_items WHERE proforma_id = ?', id);
    run('DELETE FROM proformas WHERE id = ?', id);
  });
}

export function defaultValidUntil(dateISO: string): string {
  const days = Number(getSetting('proforma_valid_days', '7')) || 0;
  const d = new Date(dateISO + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** مهر و امضای کاربر (برای چاپ روی پیش فاکتور) */
export function getUserSignature(userId: number) {
  const row = one<any>('SELECT * FROM user_signatures WHERE user_id = ?', userId);
  const u = one<any>('SELECT id, username, full_name FROM users WHERE id = ?', userId);
  return {
    user_id: userId,
    full_name: u?.full_name || u?.username || '',
    signature: row?.signature || '',
    stamp: row?.stamp || '',
    title: row?.title || '',
  };
}

export function setUserSignature(userId: number, patch: { signature?: string; stamp?: string; title?: string }) {
  const now = new Date().toISOString();
  const cur = one<any>('SELECT * FROM user_signatures WHERE user_id = ?', userId);
  if (!cur) {
    run(
      'INSERT INTO user_signatures (user_id, signature, stamp, title, updated_at) VALUES (?,?,?,?,?)',
      userId,
      patch.signature || '',
      patch.stamp || '',
      patch.title || '',
      now
    );
  } else {
    run(
      'UPDATE user_signatures SET signature = ?, stamp = ?, title = ?, updated_at = ? WHERE user_id = ?',
      patch.signature === undefined ? cur.signature || '' : patch.signature,
      patch.stamp === undefined ? cur.stamp || '' : patch.stamp,
      patch.title === undefined ? cur.title || '' : patch.title,
      now,
      userId
    );
  }
  return getUserSignature(userId);
}

export function listSignatureUsers() {
  return all<any>(
    `SELECT u.id, u.username, u.full_name, s.title,
            CASE WHEN COALESCE(s.signature,'') <> '' OR COALESCE(s.stamp,'') <> '' THEN 1 ELSE 0 END AS has_sign
     FROM users u LEFT JOIN user_signatures s ON s.user_id = u.id
     WHERE u.active = 1 ORDER BY u.full_name, u.username`
  );
}
