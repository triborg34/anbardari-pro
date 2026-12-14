import { all } from './db';
import { stockRows } from './stock';
import { searchClause } from './search';
import { moduleLabel } from './modules';

export type ReportFilters = {
  from?: string;
  to?: string;
  person_id?: number | string;
  warehouse_id?: number | string;
  group_id?: number | string;
  subgroup_id?: number | string;
  product_id?: number | string;
  mode?: string;
  q?: string;
  sort?: string;
  dir?: 'asc' | 'desc';
  /** فیلترهای تاریخچهٔ عملیات */
  username?: string;
  module?: string;
};

export type Column = { key: string; label: string; align?: 'left' | 'right' | 'center' };

export type ReportDef = {
  key: string;
  title: string;
  group: 'پایه' | 'اصلی' | 'مدیریت';
  columns: Column[];
  run: (f: ReportFilters) => any[];
  needs?: string[];
};

const MOVEMENT_COLUMNS: Column[] = [
  { key: 'date', label: 'تاریخ' },
  { key: 'number', label: 'شماره سند' },
  { key: 'person_name', label: 'شخص' },
  { key: 'warehouse_name', label: 'انبار' },
  { key: 'group_name', label: 'گروه' },
  { key: 'subgroup_name', label: 'زیرگروه' },
  { key: 'product_code', label: 'کد کالا' },
  { key: 'product_name', label: 'کالا' },
  { key: 'unit_name', label: 'واحد' },
  { key: 'qty_in', label: 'ورود', align: 'left' },
  { key: 'qty_out', label: 'خروج', align: 'left' },
  { key: 'note', label: 'توضیحات' },
];

function movementRows(types: string[], f: ReportFilters, noteFilter?: string[]) {
  const where: string[] = [`m.type IN (${types.map(() => '?').join(',')})`];
  const params: any[] = [...types];
  if (f.from) { where.push('m.date >= ?'); params.push(f.from); }
  if (f.to) { where.push('m.date <= ?'); params.push(f.to); }
  if (f.person_id) { where.push('m.person_id = ?'); params.push(Number(f.person_id)); }
  if (f.warehouse_id) { where.push('m.warehouse_id = ?'); params.push(Number(f.warehouse_id)); }
  if (f.group_id) { where.push('pg.id = ?'); params.push(Number(f.group_id)); }
  if (f.subgroup_id) { where.push('psg.id = ?'); params.push(Number(f.subgroup_id)); }
  if (f.product_id) { where.push('m.product_id = ?'); params.push(Number(f.product_id)); }
  if (noteFilter && noteFilter.length) {
    where.push(`m.note IN (${noteFilter.map(() => '?').join(',')})`);
    params.push(...noteFilter);
  }
  if (f.q) {
    const s = searchClause(['p.name', 'p.code', 'p.serial', 'p.description', 'm.number', 'm.note'], f.q);
    if (s.clause) {
      where.push(s.clause.replace(/^\s*AND\s*/, ''));
      params.push(...s.params);
    }
  }
  return all<any>(
    `SELECT m.date, m.number, m.type, m.note, m.qty_in, m.qty_out,
            p.name AS product_name, p.code AS product_code, p.serial,
            u.name AS unit_name, pg.name AS group_name, psg.name AS subgroup_name,
            w.name AS warehouse_name, per.name AS person_name, m.product_id, m.warehouse_id
     FROM movements m
     LEFT JOIN products p ON p.id = m.product_id
     LEFT JOIN units u ON u.id = p.unit_id
     LEFT JOIN product_subgroups psg ON psg.id = p.subgroup_id
     LEFT JOIN product_groups pg ON pg.id = psg.group_id
     LEFT JOIN warehouses w ON w.id = m.warehouse_id
     LEFT JOIN persons per ON per.id = m.person_id
     WHERE ${where.join(' AND ')}
     ORDER BY m.date ASC, m.id ASC`,
    ...params
  );
}

export const REPORTS: ReportDef[] = [
  {
    key: 'persons',
    title: 'گزارش اشخاص',
    group: 'پایه',
    columns: [
      { key: 'code', label: 'کد' },
      { key: 'name', label: 'نام' },
      { key: 'group_name', label: 'گروه' },
      { key: 'phone', label: 'تلفن' },
      { key: 'mobile', label: 'موبایل' },
      { key: 'address', label: 'آدرس' },
      { key: 'status', label: 'وضعیت' },
    ],
    run: (f) => {
      const where: string[] = [];
      const params: any[] = [];
      if (f.q) {
        const s = searchClause(['p.name', 'p.code', 'p.mobile', 'p.phone', 'p.note'], f.q);
        if (s.clause) { where.push(s.clause.replace(/^\s*AND\s*/, '')); params.push(...s.params); }
      }
      return all<any>(
        `SELECT p.id, p.code, p.name, pg.name AS group_name, p.phone, p.mobile, p.address,
                CASE WHEN p.suspended = 1 THEN 'قطع همکاری' ELSE 'فعال' END AS status
         FROM persons p LEFT JOIN person_groups pg ON pg.id = p.group_id
         ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY p.name`,
        ...params
      );
    },
  },
  {
    key: 'goods_stock',
    title: 'گزارش موجودی کالاها',
    group: 'پایه',
    columns: [
      { key: 'group_name', label: 'گروه' },
      { key: 'subgroup_name', label: 'زیرگروه' },
      { key: 'product_code', label: 'کد کالا' },
      { key: 'product_name', label: 'کالا' },
      { key: 'warehouse_name', label: 'انبار' },
      { key: 'unit_name', label: 'واحد' },
      { key: 'initial_qty', label: 'موجودی اولیه', align: 'left' },
      { key: 'total_in', label: 'ورودی', align: 'left' },
      { key: 'total_out', label: 'خروجی', align: 'left' },
      { key: 'stock', label: 'موجودی', align: 'left' },
      { key: 'location', label: 'قفسه' },
    ],
    run: (f) => stockRows(f),
  },
  {
    key: 'cardex',
    title: 'گزارش کاردکس کالاها',
    group: 'پایه',
    columns: [
      { key: 'date', label: 'تاریخ' },
      { key: 'number', label: 'شماره سند' },
      { key: 'type_label', label: 'نوع سند' },
      { key: 'warehouse_name', label: 'انبار' },
      { key: 'product_code', label: 'کد کالا' },
      { key: 'product_name', label: 'کالا' },
      { key: 'qty_in', label: 'ورود', align: 'left' },
      { key: 'qty_out', label: 'خروج', align: 'left' },
      { key: 'balance', label: 'مانده', align: 'left' },
      { key: 'note', label: 'توضیحات' },
    ],
    needs: ['from', 'to'],
    run: (f) => {
      const types = ['receipt', 'issue', 'return_in', 'return_out', 'transfer', 'production', 'decomposition'];
      const rows = movementRows(types, f);
      const opening = all<any>(
        `SELECT product_id, warehouse_id, SUM(qty_in) - SUM(qty_out) AS q
         FROM movements WHERE date < ? GROUP BY product_id, warehouse_id`,
        f.from || '0000-01-01'
      );
      const openMap = new Map<string, number>();
      for (const o of opening) openMap.set(`${o.product_id}-${o.warehouse_id}`, Number(o.q || 0));
      const running = new Map<string, number>();
      return rows.map((r) => {
        const k = `${r.product_id}-${r.warehouse_id}`;
        if (!running.has(k)) running.set(k, openMap.get(k) || 0);
        const bal = (running.get(k) || 0) + Number(r.qty_in || 0) - Number(r.qty_out || 0);
        running.set(k, bal);
        return { ...r, type_label: typeLabel(r.type), opening: openMap.get(k) || 0, balance: bal };
      });
    },
  },
  {
    key: 'warehouse_stock',
    title: 'گزارش موجودی انبارها',
    group: 'پایه',
    columns: [
      { key: 'warehouse_name', label: 'انبار' },
      { key: 'product_count', label: 'تعداد کالا', align: 'left' },
      { key: 'total_qty', label: 'مجموع موجودی', align: 'left' },
      { key: 'min_alerts', label: 'کالاهای زیر حداقل', align: 'left' },
    ],
    run: () => {
      const rows = stockRows();
      const map = new Map<string, any>();
      for (const r of rows) {
        const k = r.warehouse_name;
        const cur = map.get(k) || { warehouse_name: k, product_count: 0, total_qty: 0, min_alerts: 0 };
        cur.product_count += 1;
        cur.total_qty = Number(cur.total_qty) + Number(r.stock || 0);
        if (r.min_qty && Number(r.stock) < Number(r.min_qty)) cur.min_alerts += 1;
        map.set(k, cur);
      }
      return Array.from(map.values());
    },
  },
  {
    key: 'receipt',
    title: 'گزارش ورود کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) => movementRows(['receipt', 'return_out', 'transfer', 'production'], f).map((r) => ({ ...r, type_label: typeLabel(r.type) })),
  },
  {
    key: 'issue',
    title: 'گزارش خروج کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) => movementRows(['issue', 'return_in', 'transfer', 'production'], f).map((r) => ({ ...r, type_label: typeLabel(r.type) })),
  },
  {
    key: 'return_in',
    title: 'گزارش برگشت از ورود کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) => movementRows(['return_in'], f),
  },
  {
    key: 'return_out',
    title: 'گزارش برگشت از خروج کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) => movementRows(['return_out'], f),
  },
  {
    key: 'transfer',
    title: 'گزارش انتقال کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) => movementRows(['transfer'], f),
  },
  {
    key: 'production',
    title: 'گزارش تولید کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) =>
      f.mode === 'consumption'
        ? movementRows(['production'], f, ['مصرف تولید'])
        : movementRows(['production'], f, ['تولید']),
  },
  {
    key: 'decomposition',
    title: 'گزارش تجزیه کالا',
    group: 'اصلی',
    columns: MOVEMENT_COLUMNS,
    needs: ['from', 'to'],
    run: (f) =>
      f.mode === 'consumption'
        ? movementRows(['decomposition'], f, ['خروجی تجزیه'])
        : movementRows(['decomposition'], f, ['تجزیه']),
  },
  {
    key: 'purchase_request',
    title: 'گزارش درخواست خرید کالا',
    group: 'اصلی',
    columns: [
      { key: 'date', label: 'تاریخ' },
      { key: 'number', label: 'شماره' },
      { key: 'person_name', label: 'شخص' },
      { key: 'warehouse_name', label: 'انبار' },
      { key: 'product_name', label: 'کالا' },
      { key: 'unit_name', label: 'واحد' },
      { key: 'qty', label: 'مقدار', align: 'left' },
      { key: 'note', label: 'توضیحات' },
    ],
    needs: ['from', 'to'],
    run: (f) => {
      const where: string[] = ["d.type = 'purchase_request'"];
      const params: any[] = [];
      if (f.from) { where.push('d.date >= ?'); params.push(f.from); }
      if (f.to) { where.push('d.date <= ?'); params.push(f.to); }
      if (f.person_id) { where.push('d.person_id = ?'); params.push(Number(f.person_id)); }
      if (f.warehouse_id) { where.push('d.warehouse_id = ?'); params.push(Number(f.warehouse_id)); }
      return all<any>(
        `SELECT d.date, d.number, d.note, per.name AS person_name, w.name AS warehouse_name,
                p.name AS product_name, u.name AS unit_name, di.qty, di.price
         FROM documents d
         JOIN document_items di ON di.document_id = d.id
         LEFT JOIN persons per ON per.id = d.person_id
         LEFT JOIN warehouses w ON w.id = d.warehouse_id
         LEFT JOIN products p ON p.id = di.product_id
         LEFT JOIN units u ON u.id = p.unit_id
         WHERE ${where.join(' AND ')}
         ORDER BY d.date, d.id`,
        ...params
      );
    },
  },
  {
    key: 'circulation',
    title: 'گزارش گردش کالا',
    group: 'اصلی',
    columns: [
      { key: 'date', label: 'تاریخ' },
      { key: 'number', label: 'شماره سند' },
      { key: 'type_label', label: 'نوع سند' },
      { key: 'person_name', label: 'شخص' },
      { key: 'warehouse_name', label: 'انبار' },
      { key: 'product_name', label: 'کالا' },
      { key: 'qty_in', label: 'ورود', align: 'left' },
      { key: 'qty_out', label: 'خروج', align: 'left' },
      { key: 'note', label: 'توضیحات' },
    ],
    needs: ['from', 'to'],
    run: (f) =>
      movementRows(
        ['receipt', 'issue', 'return_in', 'return_out', 'transfer', 'production', 'decomposition'],
        f
      ).map((r) => ({ ...r, type_label: typeLabel(r.type) })),
  },
  {
    key: 'audit',
    title: 'تاریخچه عملیات کاربران',
    group: 'مدیریت',
    columns: [
      { key: 'created_at', label: 'زمان' },
      { key: 'username', label: 'کاربر' },
      { key: 'action', label: 'عملیات' },
      { key: 'module', label: 'بخش' },
      { key: 'detail', label: 'جزئیات' },
    ],
    run: (f) => {
      const where: string[] = [];
      const params: any[] = [];
      if (f.from) { where.push('created_at >= ?'); params.push(f.from); }
      if (f.to) { where.push('created_at <= ?'); params.push(f.to + 'T23:59:59'); }
      if (f.q) {
        where.push('(username LIKE ? OR detail LIKE ? OR action LIKE ?)');
        params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
      }
      // فیلتر کاربر و بخش (ماژول)
      if (f.username) { where.push('username = ?'); params.push(f.username); }
      if (f.module) { where.push('module = ?'); params.push(f.module); }
      const rows = all<any>(
        `SELECT * FROM audit ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
         ORDER BY id DESC LIMIT 2000`,
        ...params
      );
      // نام فارسی بخش (module) جای کلید خام نمایش داده می‌شود
      return rows.map((r) => ({ ...r, module: moduleLabel(r.module) || r.module || '' }));
    },
  },
  {
    key: 'backup_history',
    title: 'تاریخچه پشتیبان‌گیری',
    group: 'مدیریت',
    columns: [
      { key: 'created_at', label: 'زمان' },
      { key: 'kind', label: 'نوع' },
      { key: 'action', label: 'عملیات' },
      { key: 'file', label: 'فایل' },
      { key: 'size', label: 'حجم (بایت)', align: 'left' },
      { key: 'user', label: 'کاربر' },
    ],
    run: () => all<any>('SELECT * FROM backups ORDER BY id DESC LIMIT 500'),
  },
];

const TYPE_LABELS: Record<string, string> = {
  receipt: 'ورود کالا',
  issue: 'خروج کالا',
  return_in: 'برگشت از ورود',
  return_out: 'برگشت از خروج',
  transfer: 'انتقال',
  production: 'تولید',
  decomposition: 'تجزیه',
  purchase_request: 'درخواست خرید',
};

export function typeLabel(t: string) {
  return TYPE_LABELS[t] || t;
}

export function getReport(key: string) {
  return REPORTS.find((r) => r.key === key);
}

export function runReport(key: string, f: ReportFilters) {
  const def = getReport(key);
  if (!def) throw new Error('گزارش یافت نشد');
  let rows = def.run(f);
  if (f.sort) {
    const dir = f.dir === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => {
      const av = a[f.sort!];
      const bv = b[f.sort!];
      if (av === bv) return 0;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      const an = Number(av);
      const bn = Number(bv);
      if (!isNaN(an) && !isNaN(bn) && String(av).trim() !== '' && String(bv).trim() !== '') {
        return (an - bn) * dir;
      }
      return String(av).localeCompare(String(bv), 'fa') * dir;
    });
  }
  const totals: Record<string, number> = {};
  for (const col of def.columns) {
    if (col.align === 'left') {
      totals[col.key] = rows.reduce((s, r) => s + Number(r[col.key] || 0), 0);
    }
  }
  return { def, rows, totals };
}
