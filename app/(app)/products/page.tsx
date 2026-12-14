'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Button, Card, Divider, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tag,
  Tooltip, message,
} from 'antd';
import {
  BarcodeOutlined, DeleteOutlined, DownOutlined, EditOutlined, EyeOutlined, HolderOutlined,
  InfoCircleOutlined, LeftOutlined, NodeCollapseOutlined, NodeExpandOutlined, NumberOutlined,
  PlusOutlined, PrinterOutlined, ShoppingCartOutlined, SubnodeOutlined,
} from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';
import { invalidateLookups, useLookups } from '@/lib/lookupsClient';
import { faNum, money } from '@/lib/format';
import ExcelImportButton from '@/components/ExcelImportButton';
import BarcodeView from '@/components/BarcodeView';
import { printArea } from '@/lib/printClient';
import { addToCart } from '@/lib/proformaCart';
import { useCan } from '@/lib/perm';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { useScanTarget } from '@/components/ScanProvider';

type PanelProps = {
  title: string;
  rows: any[];
  columns: any[];
  selectedId?: number | null;
  onSelect: (r: any) => void;
  onAdd: () => void;
  onEdit?: (r: any) => void;
  onDelete?: (r: any) => void;
  loading?: boolean;
  disabled?: boolean;
  hint?: string;
  extra?: React.ReactNode;
  /** فعال‌سازی انتخاب ردیف + جابه‌جایی با ماوس (Drag & Drop) */
  sortable?: boolean;
  onReorder?: (from: number, to: number) => void;
  /** رنگ‌بندی متناوب ردیف‌ها */
  zebra?: boolean;
  paginate?: boolean;
  /** افزودن ردیف به سبد پیش فاکتور (اگر کاربر دسترسی داشته باشد) */
  onProforma?: (r: any) => void;
  /** باز کردن صفحهٔ جزئیات ردیف */
  onDetail?: (r: any) => void;
};

function Panel({
  title, rows, columns, selectedId, onSelect, onAdd, onEdit, onDelete, loading, disabled, hint, extra,
  sortable, onReorder, zebra, paginate = true, onProforma, onDetail,
}: PanelProps) {
  const dragFrom = useRef<number | null>(null);
  const rowsRef = useRef<any[]>(rows);
  rowsRef.current = rows;
  const [overKey, setOverKey] = useState<string | null>(null);

  // ردیف هدف/مبدأ را از همان ردیف جدول (data-row-key) پیدا می‌کنیم تا Drag دقیق باشد
  const keyOf = (el: Element | null) => (el as HTMLElement | null)?.closest('tr')?.getAttribute('data-row-key') ?? null;
  const indexOfKey = (key: string | null) =>
    key === null ? -1 : rowsRef.current.findIndex((r) => String(r.id) === key);

  const handleCol = sortable
    ? {
        title: '',
        key: 'drag',
        width: 36,
        align: 'center' as const,
        render: () => (
          <span
            className="anb-drag-handle"
            draggable
            title="برای جابه‌جایی، این دستگیره را بکشید"
            onClick={(e) => e.stopPropagation()}
            onDragStart={(e: any) => {
              dragFrom.current = indexOfKey(keyOf(e.target as Element));
              e.dataTransfer.effectAllowed = 'move';
              try { e.dataTransfer.setData('text/plain', String(dragFrom.current)); } catch { /* ignore */ }
            }}
            onDragEnd={() => { dragFrom.current = null; setOverKey(null); }}
          >
            <HolderOutlined />
          </span>
        ),
      }
    : null;

  const cols = [
    ...(handleCol ? [handleCol] : []),
    ...columns,
    {
      title: '',
      key: 'ops',
      width: (onProforma ? 104 : 76) + (onDetail ? 30 : 0),
      render: (_: any, r: any) => (
        <Space size={0}>
          {onDetail ? (
            <Tooltip title="جزئیات">
              <Button
                size="small"
                type="text"
                icon={<EyeOutlined />}
                onClick={(e) => { e.stopPropagation(); onDetail(r); }}
              />
            </Tooltip>
          ) : null}
          {onProforma ? (
            <Tooltip title="افزودن به پیش فاکتور">
              <Button
                size="small"
                type="text"
                icon={<ShoppingCartOutlined />}
                onClick={(e) => { e.stopPropagation(); onProforma(r); }}
              />
            </Tooltip>
          ) : null}
          <Tooltip title="ویرایش">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={(e) => { e.stopPropagation(); onEdit?.(r); }} />
          </Tooltip>
          <Popconfirm title="حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={() => onDelete?.(r)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={(e) => e.stopPropagation()} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <Card
      size="small"
      title={<span style={{ fontSize: 13 }}>{title}</span>}
      extra={
        <Space size={4}>
          {extra}
          <Tooltip title={disabled ? hint : 'افزودن'}>
            <Button size="small" type="primary" icon={<PlusOutlined />} onClick={onAdd} disabled={disabled} />
          </Tooltip>
        </Space>
      }
      styles={{ body: { padding: 0 } }}
    >
      {disabled && hint && <Alert type="info" showIcon message={hint} style={{ margin: 8, fontSize: 12 }} />}
      <div
        onDragOver={(e) => {
          if (!sortable || dragFrom.current === null) return;
          e.preventDefault(); // اجازه‌ی رهاکردن (drop)
          const key = keyOf(e.target as Element);
          if (key && key !== overKey) setOverKey(key);
        }}
        onDragLeave={(e) => {
          if (!sortable) return;
          if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setOverKey(null);
        }}
        onDrop={(e) => {
          if (!sortable || dragFrom.current === null) return;
          e.preventDefault();
          const from = dragFrom.current;
          const to = indexOfKey(keyOf(e.target as Element));
          dragFrom.current = null;
          setOverKey(null);
          if (from >= 0 && to >= 0 && from !== to) onReorder?.(from, to);
        }}
      >
        <Table
          size="small"
          loading={loading}
          rowKey="id"
          dataSource={rows}
          columns={cols}
          className={['anb-rows-table', zebra ? 'anb-zebra-table' : '', sortable ? 'anb-sortable-table' : ''].join(' ').trim()}
          pagination={paginate ? { pageSize: 12, size: 'small' } : false}
          onRow={(r) => ({ onClick: () => onSelect(r) })}
          rowClassName={(r: any) =>
            [
              'clickable',
              selectedId != null && selectedId === r.id ? 'anb-row-selected' : '',
              sortable && overKey !== null && String(r.id) === overKey ? 'anb-drag-over' : '',
            ].filter(Boolean).join(' ')
          }
          locale={{ emptyText: 'موردی ثبت نشده' }}
          scroll={{ y: 420 }}
        />
      </div>
    </Card>
  );
}

export default function ProductsPage() {
  const router = useRouter();
  const [groups, setGroups] = useState<any[]>([]);
  const [subgroups, setSubgroups] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selGroup, setSelGroup] = useState<any>(null);
  const [selSg, setSelSg] = useState<any>(null);
  const [selProd, setSelProd] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [msg, ctx] = message.useMessage();
  const lookups = useLookups();

  const [groupModal, setGroupModal] = useState<{ open: boolean; row?: any }>({ open: false });
  /** زیرگروه‌هایی که همراه گروه جدید/ویرایش‌شده تعریف می‌شوند (اختیاری، هر تعداد) */
  const [sgDraft, setSgDraft] = useState<string[]>([]);
  const [sgDraftInput, setSgDraftInput] = useState('');
  const [sgModal, setSgModal] = useState<{ open: boolean; row?: any; parent?: any }>({ open: false });
  /** نمایش کالاهای زیرگروه‌های تودرتو هم */
  const [deepProducts, setDeepProducts] = usePageState<boolean>('products:deep', true);
  /** شناسه زیرگروه‌هایی که شاخهشان بسته است */
  /** شاخه‌های بسته‌شده (به‌صورت آرایه ذخیره می‌شود تا با تعویض تب از دست نرود) */
  const [collapsedIds, setCollapsedIds] = usePageState<number[]>('products:collapsed', []);
  const collapsed = useMemo(() => new Set<number>(collapsedIds), [collapsedIds]);
  /** گروه/زیرگروه انتخاب‌شده هم در تب همین صفحه می‌ماند */
  const [savedGroupId, setSavedGroupId] = usePageState<number | null>('products:groupId', null);
  const [savedSgId, setSavedSgId] = usePageState<number | null>('products:sgId', null);
  useScrollRestore('products');
  const [prodModal, setProdModal] = useState<{ open: boolean; row?: any }>({ open: false });
  /** انبارهایی که کالا همزمان با ثبت در آن‌ها تعریف می‌شود */
  const [whDraft, setWhDraft] = useState<Array<{ warehouse_id?: number; qty: number; min_qty: number; max_qty: number; location: string }>>([]);
  const [labelModal, setLabelModal] = useState<{ open: boolean; ids: number[]; mode: 'spec' | 'label' }>({
    open: false, ids: [], mode: 'label',
  });
  const [fGroup] = Form.useForm();
  const [fSg] = Form.useForm();
  const [fProd] = Form.useForm();
  const hasPrice = Form.useWatch('has_price', fProd);

  // بارکدخوان: در فرم کالا، کد خوانده‌شده در فیلد بارکد نوشته می‌شود
  useScanTarget(
    prodModal.open
      ? (code: string) => {
          fProd.setFieldValue('barcode', code);
          msg.success(`بارکد ثبت شد: ${code}`);
        }
      : null
  );

  const loadGroups = useCallback(async () => {
    const d = await apiGet<{ rows: any[] }>('/api/data/product_groups');
    setGroups(d.rows);
  }, []);

  const loadSubgroups = useCallback(async (gid?: number) => {
    if (!gid) return setSubgroups([]);
    const d = await apiGet<{ rows: any[] }>(`/api/data/product_subgroups?group_id=${gid}`);
    setSubgroups(d.rows);
  }, []);

  const loadProducts = useCallback(async (sid?: number, deep = false) => {
    if (!sid) return setProducts([]);
    const d = await apiGet<{ rows: any[] }>(
      `/api/data/products?subgroup_id=${sid}${deep ? '&include_children=1' : ''}`
    );
    setProducts(d.rows);
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  // بازگرداندن انتخاب قبلی از تب ذخیره‌شده
  useEffect(() => {
    if (selGroup || !savedGroupId || !groups.length) return;
    const g = groups.find((x: any) => Number(x.id) === Number(savedGroupId));
    if (g) setSelGroup(g);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, savedGroupId, selGroup]);

  useEffect(() => {
    if (selSg || !savedSgId || !subgroups.length) return;
    const s = subgroups.find((x: any) => Number(x.id) === Number(savedSgId));
    if (s) setSelSg(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subgroups, savedSgId, selSg]);
  useEffect(() => { loadSubgroups(selGroup?.id); setSelSg(null); setProducts([]); }, [selGroup?.id, loadSubgroups]);
  useEffect(() => { loadProducts(selSg?.id, deepProducts); setSelProd(null); }, [selSg?.id, deepProducts, loadProducts]);

  /**
   * درخت زیرگروه‌ها را به یک فهرست تخت با عمق تبدیل می‌کند تا در جدول با تورفتگی نمایش داده شود.
   * زیرشاخه‌های والدِ بسته‌شده نمایش داده نمی‌شوند (باز/بسته کردن با فلش کنار نام).
   * اگر parent_id وجود نداشته باشد (داده‌های قدیمی) همه در سطح اول می‌مانند.
   */
  const subgroupTree = useMemo(() => {
    const byParent = new Map<string, any[]>();
    for (const s of subgroups) {
      const key = s.parent_id == null ? '__root__' : String(s.parent_id);
      if (!byParent.has(key)) byParent.set(key, []);
      (byParent.get(key) as any[]).push(s);
    }
    const ids = new Set(subgroups.map((s) => Number(s.id)));
    // «یتیم» = زیرگروهی که والدش دیگر وجود ندارد؛ باید در سطح اول دیده شود
    const isOrphan = (s: any) => s.parent_id != null && !ids.has(Number(s.parent_id));
    for (const s of subgroups) if (isOrphan(s)) {
      const key = '__root__';
      if (!byParent.has(key)) byParent.set(key, []);
      if (!(byParent.get(key) as any[]).some((x) => Number(x.id) === Number(s.id))) {
        (byParent.get(key) as any[]).push(s);
      }
    }

    const out: any[] = [];
    const seen = new Set<number>();     // نمایش‌داده‌شده
    const hidden = new Set<number>();   // زیرشاخهٔ بسته‌شده (عمداً پنهان)
    const markHidden = (key: string) => {
      for (const k of byParent.get(key) || []) {
        if (hidden.has(Number(k.id)) || seen.has(Number(k.id))) continue;
        hidden.add(Number(k.id));
        markHidden(String(k.id));
      }
    };
    const walk = (key: string, depth: number) => {
      for (const s of byParent.get(key) || []) {
        if (seen.has(Number(s.id))) continue; // محافظت از حلقه در دادهٔ خراب
        seen.add(Number(s.id));
        const kids = byParent.get(String(s.id)) || [];
        const open = !collapsed.has(Number(s.id));
        out.push({ ...s, _depth: depth, _childCount: kids.length, _open: open });
        if (!kids.length) continue;
        if (open) walk(String(s.id), depth + 1);
        else markHidden(String(s.id)); // بچه‌های بسته‌شده نباید در انتها ظاهر شوند
      }
    };
    walk('__root__', 0);
    // فقط زیرگروه‌هایی که واقعاً دیده نشدند و پنهان هم نیستند (یعنی یتیم/حلقهٔ خراب)
    for (const s of subgroups) {
      const sId = Number(s.id);
      if (!seen.has(sId) && !hidden.has(sId)) {
        seen.add(sId);
        out.push({ ...s, _depth: 0, _childCount: 0, _open: true });
      }
    }
    return out;
  }, [subgroups, collapsed]);

  /** باز/بسته کردن یک شاخه */
  const toggleCollapsed = useCallback((id: number) => {
    setCollapsedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }, [setCollapsedIds]);

  /** همه والدها را ببند یا باز کن */
  const setAllCollapsed = useCallback(
    (close: boolean) => {
      if (!close) return setCollapsedIds([]);
      const parents = new Set<number>();
      for (const s of subgroups) {
        for (const c of subgroups) {
          if (Number(c.parent_id) === Number(s.id)) parents.add(Number(s.id));
        }
      }
      setCollapsedIds([...parents]);
    },
    [subgroups, setCollapsedIds]
  );

  async function saveGroup() {
    const v = await fGroup.validateFields();
    try {
      let gid = groupModal.row?.id as number | undefined;
      if (groupModal.row) {
        await apiSend('/api/data/product_groups', 'PUT', { ...v, id: groupModal.row.id });
      } else {
        const res = await apiSend<any>('/api/data/product_groups', 'POST', v);
        gid = Number(res?.id || res?.row?.id) || undefined;
        if (!gid) {
          const g = await apiGet<{ rows: any[] }>('/api/data/product_groups');
          gid = g.rows.find((x: any) => x.name === v.name)?.id;
        }
      }
      // زیرگروه‌های اختیاری که همراه گروه تعریف می‌شوند
      if (gid) {
        for (const name of sgDraft) {
          await apiSend('/api/data/product_subgroups', 'POST', { group_id: gid, name });
        }
      }
      const added = sgDraft.length;
      setSgDraft([]);
      setSgDraftInput('');
      setGroupModal({ open: false });
      invalidateLookups();
      const g = await apiGet<{ rows: any[] }>('/api/data/product_groups');
      setGroups(g.rows);
      if (gid) {
        const picked = g.rows.find((x: any) => x.id === gid) || null;
        if (picked) setSelGroup(picked);
      } else {
        await loadSubgroups(selGroup?.id);
      }
      msg.success(added ? `ذخیره شد — ${faNum(added)} زیرگروه اضافه شد` : 'ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  /** افزودن نام زیرگروه به فهرست پیش‌نویس (هنگام ساخت/ویرایش گروه) */
  function addSgDraft() {
    const name = sgDraftInput.trim();
    if (!name) return;
    setSgDraft((prev) => (prev.includes(name) ? prev : [...prev, name]));
    setSgDraftInput('');
  }

  async function saveSg() {
    const v = await fSg.validateFields();
    try {
      const parentId = v.parent_id ?? null;
      // جلوگیری از حلقه: یک زیرگروه نمی‌تواند خودش یا زیرمجموعهٔ خودش را والد بگیرد
      if (sgModal.row?.id && parentId) {
        let cur = Number(parentId);
        let guard = 0;
        while (cur && guard++ < 50) {
          if (cur === Number(sgModal.row.id)) return msg.error('یک زیرگروه نمی‌تواند زیرگروهِ خودش باشد');
          const parent = subgroups.find((s: any) => Number(s.id) === cur);
          cur = parent?.parent_id ? Number(parent.parent_id) : 0;
        }
      }
      const body = { name: v.name, parent_id: parentId, group_id: selGroup.id };
      if (sgModal.row) await apiSend('/api/data/product_subgroups', 'PUT', { ...body, id: sgModal.row.id });
      else await apiSend('/api/data/product_subgroups', 'POST', body);
      setSgModal({ open: false });
      invalidateLookups();
      await loadSubgroups(selGroup.id);
      msg.success('ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function saveProduct() {
    const v = await fProd.validateFields();
    const withPrice = !!v.has_price;
    try {
      const payload: any = {
        subgroup_id: selSg.id,
        name: v.name,
        code: v.code ?? '',
        unit_id: v.unit_id ?? null,
        serial: v.serial ?? '',
        barcode: v.barcode ?? '',
        description: v.description ?? '',
        has_price: withPrice ? 1 : 0,
        price: withPrice ? Number(v.price || 0) : 0,
      };
      let productId: number | undefined = prodModal.row?.id;
      if (prodModal.row) {
        await apiSend('/api/data/products', 'PUT', { ...payload, id: prodModal.row.id });
      } else {
        const res = await apiSend<any>('/api/data/products', 'POST', payload);
        productId = Number(res?.id) || undefined;
      }
      // افزودن مستقیم کالا به انبارهای انتخاب‌شده (اختیاری)
      const additions = whDraft.filter((w) => w.warehouse_id);
      if (productId) {
        for (const w of additions) {
          await apiSend('/api/stock', 'PUT', {
            warehouse_id: w.warehouse_id,
            product_id: productId,
            initial_qty: Number(w.qty) || 0,
            min_qty: Number(w.min_qty) || 0,
            max_qty: Number(w.max_qty) || 0,
            location: w.location || '',
          });
        }
      }
      setProdModal({ open: false });
      setWhDraft([]);
      invalidateLookups();
      await loadProducts(selSg.id);
      msg.success(additions.length ? `ذخیره شد — کالا به ${faNum(additions.length)} انبار اضافه شد` : 'ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  type WhRow = { warehouse_id?: number; qty: number; min_qty: number; max_qty: number; location: string };

  /**
   * ردیف پیش‌فرض انبار/موجودی — بدون انبار انتخاب‌شده؛
   * کالا فقط به انبارهایی اضافه می‌شود که کاربر خودش انتخاب کند.
   */
  function defaultWhRow(): WhRow {
    return { warehouse_id: undefined, qty: 0, min_qty: 0, max_qty: 0, location: '' };
  }

  /** یک ردیف «انبار و موجودی» به فرم کالا اضافه می‌کند */
  function addWhRow() {
    setWhDraft((prev) => [...prev, { ...defaultWhRow(), warehouse_id: undefined }]);
  }

  /** در حالت ویرایش، موجودی فعلی کالا در انبارها را در فرم نشان می‌دهد */
  async function loadWhRows(productId: number) {
    setWhDraft([defaultWhRow()]);
    try {
      const d = await apiGet<{ rows: any[] }>(`/api/stock?product_id=${productId}`);
      const rows = (d.rows || []).map((r: any) => ({
        warehouse_id: Number(r.warehouse_id),
        qty: Number(r.initial_qty) || 0,
        min_qty: Number(r.min_qty) || 0,
        max_qty: Number(r.max_qty) || 0,
        location: r.location || '',
      }));
      if (rows.length) setWhDraft(rows);
    } catch {
      /* اگر دسترسی انبار نبود، فرم با ردیف پیش‌فرض باز می‌شود */
    }
  }

  function patchWhRow(i: number, patch: Partial<{ warehouse_id?: number; qty: number; min_qty: number; max_qty: number; location: string }>) {
    setWhDraft((prev) => prev.map((w, ix) => (ix === i ? { ...w, ...patch } : w)));
  }

  async function del(entity: string, row: any, after: () => Promise<void> | void) {
    try {
      await apiSend(`/api/data/${entity}?id=${row.id}`, 'DELETE');
      invalidateLookups();
      await after();
      msg.success('حذف شد');
    } catch (e: any) { msg.error(e.message); }
  }

  /** جابه‌جایی ردیف‌ها: ابتدا در صفحه، سپس ذخیره ترتیب در دیتابیس */
  function reorderProducts(from: number, to: number) {
    const arr = [...products];
    const [moved] = arr.splice(from, 1);
    if (!moved) return;
    arr.splice(to, 0, moved);
    setProducts(arr);
    apiSend('/api/products/reorder', 'POST', { ids: arr.map((p) => p.id) })
      .then(() => msg.success('ترتیب ذخیره شد'))
      .catch((e: any) => { msg.error(e.message); loadProducts(selSg?.id); });
  }

  /** کد پیشنهادی بعدی گروه کالا (بر اساس الگوی تنظیمات) */
  async function suggestGroupCode(): Promise<string> {
    try {
      const d = await apiGet<{ code: string }>('/api/product-groups/code');
      return d.code || '';
    } catch {
      return '';
    }
  }

  /** تولید کد برای گروه‌های بدون کد */
  async function generateGroupCodes() {
    try {
      setLoading(true);
      const res = await apiSend<{ count: number }>('/api/product-groups/code', 'POST', {});
      await loadGroups();
      msg.success(res.count ? `کد برای ${faNum(res.count)} گروه تولید شد` : 'همهٔ گروه‌ها کد دارند');
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  async function generate(kind: 'serial' | 'barcode') {
    if (!products.length) return msg.warning('کالایی در این زیرگروه وجود ندارد');
    try {
      setLoading(true);
      const res = await apiSend<{ count: number }>('/api/products/generate', 'POST', {
        kind,
        ids: products.map((p) => p.id),
      });
      await loadProducts(selSg.id);
      msg.success(`${kind === 'serial' ? 'سریال' : 'بارکد'} برای ${res.count} کالا تولید شد`);
    } catch (e: any) { msg.error(e.message); } finally { setLoading(false); }
  }

  const canProforma = useCan('proformas');

  /** افزودن کالا/کالاها به سبد پیش فاکتور (قیمت فقط اگر کالا قیمت داشته باشد) */
  function addToProforma(list: any[]) {
    if (!list.length) return;
    addToCart(
      list.map((p) => ({
        product_id: p.id,
        code: p.code || '',
        name: p.name,
        description: p.description || '',
        unit_name: p.unit_name || '',
        qty: 1,
        price: Number(p.has_price) === 1 ? Number(p.price) || 0 : 0,
      }))
    );
    msg.success(`${faNum(list.length)} کالا به سبد پیش فاکتور اضافه شد`);
  }

  const labelRows = useMemo(
    () => products.filter((p) => labelModal.ids.includes(p.id)),
    [products, labelModal.ids]
  );

  function doPrint() {
    printArea(document.getElementById('labels-print'), 'A4');
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>کالاها و گروه‌ها</h2>
          <div className="anb-muted">
            ساختار گروه ← زیرگروه ← کالا: زیرگروه‌های داخلی با فلش کنار نام باز و بسته می‌شوند و کد گروه‌ها
            خودکار ساخته می‌شود. در پنل کالاها ردیف‌ها را با دستگیرهٔ کنار هر ردیف جابه‌جا کنید؛ ترتیب ذخیره می‌شود.
          </div>
        </div>
        <Space wrap>
          <ExcelImportButton
            entity="products"
            title="ورود گروهی کالاها از اکسل"
            headers={['نام کالا', 'کد کالا', 'گروه', 'زیرگروه', 'واحد', 'سریال', 'بارکد', 'حداقل', 'حداکثر', 'قیمت']}
            sample={[{ 'نام کالا': 'پیچ ۸', 'کد کالا': 'P-100', گروه: 'یراق', زیرگروه: 'پیچ', واحد: 'عدد', سریال: '', بارکد: '', 'حداقل': 10, 'حداکثر': 100, قیمت: 2500 }]}
            onDone={() => { loadGroups(); invalidateLookups(); }}
          />
          <Button icon={<NumberOutlined />} onClick={() => generate('serial')}>تولید سریال</Button>
          <Button icon={<BarcodeOutlined />} onClick={() => generate('barcode')}>تولید بارکد</Button>
          <Button icon={<PrinterOutlined />} disabled={!products.length}
            onClick={() => setLabelModal({ open: true, ids: products.map((p) => p.id), mode: 'label' })}>
            چاپ کالا / برچسب
          </Button>
        </Space>
      </div>

      <div className="anb-3col">
        <Panel
          title="۱) گروه کالاها"
          rows={groups}
          loading={loading}
          zebra
          selectedId={selGroup?.id}
          onSelect={(r) => { setSelGroup(r); setSavedGroupId(Number(r.id)); }}
          onAdd={async () => {
            fGroup.resetFields();
            const code = await suggestGroupCode();
            fGroup.setFieldsValue({ code });
            setSgDraft([]);
            setSgDraftInput('');
            setGroupModal({ open: true });
          }}
          extra={
            <Tooltip title="تولید کد برای گروه‌های بدون کد">
              <Button size="small" type="primary" ghost icon={<NumberOutlined />} onClick={generateGroupCodes} />
            </Tooltip>
          }
          onEdit={(r) => { fGroup.setFieldsValue(r); setSgDraft([]); setSgDraftInput(''); setGroupModal({ open: true, row: r }); loadSubgroups(r.id); }}
          onDelete={(r) => del('product_groups', r, async () => { if (selGroup?.id === r.id) setSelGroup(null); await loadGroups(); })}
          columns={[
            { title: 'نام گروه', dataIndex: 'name' },
            { title: 'کد', dataIndex: 'code', width: 80 },
            { title: 'زیرگروه', dataIndex: 'subgroup_count', width: 80, render: (v: any) => faNum(v) },
          ]}
        />
        <Panel
          title="۲) زیرگروه‌ها"
          rows={subgroupTree}
          loading={loading}
          zebra
          paginate={false}
          selectedId={selSg?.id}
          disabled={!selGroup}
          hint="ابتدا یک گروه را از ستون سمت راست انتخاب کنید"
          onSelect={(r) => { setSelSg(r); setSavedSgId(Number(r.id)); }}
          onAdd={() => { fSg.resetFields(); fSg.setFieldValue('parent_id', undefined); setSgModal({ open: true }); }}
          onEdit={(r) => { fSg.setFieldsValue({ name: r.name, parent_id: r.parent_id ?? undefined }); setSgModal({ open: true, row: r }); }}
          onDelete={(r) => del('product_subgroups', r, async () => { if (selSg?.id === r.id) setSelSg(null); await loadSubgroups(selGroup.id); })}
          extra={
            <Space size={4}>
              <Tooltip title="باز کردن همه شاخه‌ها">
                <Button
                  size="small"
                  icon={<NodeExpandOutlined />}
                  disabled={!subgroups.length}
                  onClick={() => setAllCollapsed(false)}
                />
              </Tooltip>
              <Tooltip title="بستن همه شاخه‌ها">
                <Button
                  size="small"
                  icon={<NodeCollapseOutlined />}
                  disabled={!subgroups.some((x: any) => x.child_count > 0)}
                  onClick={() => setAllCollapsed(true)}
                />
              </Tooltip>
              <Tooltip title="افزودن زیرگروه به زیرگروه انتخاب‌شده">
                <Button
                  size="small"
                  icon={<SubnodeOutlined />}
                  disabled={!selSg}
                  onClick={() => {
                    fSg.resetFields();
                    fSg.setFieldValue('parent_id', selSg.id);
                    setSgModal({ open: true, parent: selSg });
                  }}
                >
                  زیرگروه داخلی
                </Button>
              </Tooltip>
            </Space>
          }
          columns={[
            {
              title: 'نام زیرگروه',
              dataIndex: 'name',
              render: (v: any, r: any) => (
                <span
                  style={{ paddingInlineStart: (r._depth || 0) * 18, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                  title={r.parent_name ? `داخل: ${r.parent_name}` : undefined}
                >
                  {r._childCount > 0 ? (
                    <Tooltip title={r._open ? 'بستن زیرگروه‌های داخلی' : 'باز کردن زیرگروه‌های داخلی'}>
                      <Button
                        size="small"
                        type="text"
                        aria-label={r._open ? 'بستن' : 'باز کردن'}
                        icon={r._open ? <DownOutlined /> : <LeftOutlined />}
                        style={{ width: 20, height: 20, minWidth: 20, padding: 0, fontSize: 10 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCollapsed(Number(r.id));
                        }}
                      />
                    </Tooltip>
                  ) : (
                    <span style={{ width: 20, display: 'inline-block' }} />
                  )}
                  {(r._depth || 0) > 0 ? <span className="anb-muted">↳</span> : null}
                  <span className={r._childCount > 0 ? 'anb-sg-parent' : undefined}>{v}</span>
                  {r._childCount > 0 ? (
                    <Tag style={{ marginInlineStart: 4, fontSize: 10, lineHeight: '16px' }}>{faNum(r._childCount)}</Tag>
                  ) : null}
                </span>
              ),
            },
            { title: 'کالا', dataIndex: 'product_count', width: 64, render: (v: any) => faNum(v) },
            {
              title: 'داخلی',
              dataIndex: 'child_count',
              width: 64,
              render: (v: any) => (Number(v) > 0 ? <Tag color="blue">{faNum(v)}</Tag> : <span className="anb-muted">—</span>),
            },
          ]}
        />
        <Panel
          title="۳) کالاها"
          rows={products}
          loading={loading}
          disabled={!selSg}
          hint="ابتدا یک زیرگروه را انتخاب کنید"
          selectedId={selProd?.id ?? null}
          onSelect={(r) => setSelProd(r)}
          sortable
          zebra
          paginate={false}
          onReorder={reorderProducts}
          onAdd={() => {
            fProd.resetFields();
            fProd.setFieldsValue({ has_price: false });
            setWhDraft([defaultWhRow()]);
            setProdModal({ open: true });
          }}
          onEdit={(r) => {
            fProd.resetFields();
            fProd.setFieldsValue({
              name: r.name,
              code: r.code || '',
              unit_id: r.unit_id ?? undefined,
              serial: r.serial || '',
              barcode: r.barcode || '',
              description: r.description || '',
              has_price: Number(r.has_price) === 1,
              price: Number(r.price) || 0,
            });
            void loadWhRows(r.id);
            setProdModal({ open: true, row: r });
          }}
          onDelete={(r) => del('products', r, async () => { await loadProducts(selSg.id); await loadSubgroups(selGroup.id); })}
          onProforma={canProforma ? (r) => addToProforma([r]) : undefined}
          onDetail={(r) => router.push(`/products/${r.id}`)}
          extra={
            <Space size={4}>
              <Tooltip title="با روشن بودن، کالاهای زیرگروه‌های داخلی هم نمایش داده می‌شوند">
                <Button
                  size="small"
                  type={deepProducts ? 'primary' : 'default'}
                  ghost={deepProducts}
                  onClick={() => setDeepProducts((v) => !v)}
                >
                  همه سطوح
                </Button>
              </Tooltip>
              {canProforma ? (
                <Tooltip title="افزودن کالاهای این زیرگروه به پیش فاکتور">
                  <Button size="small" icon={<ShoppingCartOutlined />} disabled={!products.length}
                    onClick={() => addToProforma(products)} />
                </Tooltip>
              ) : null}
              <Tooltip title="چاپ کالاهای این زیرگروه">
                <Button size="small" icon={<PrinterOutlined />} disabled={!products.length}
                  onClick={() => setLabelModal({ open: true, ids: products.map((p) => p.id), mode: 'spec' })} />
              </Tooltip>
            </Space>
          }
          columns={[
            {
              // جای ستون «شرح فنی» بازتر است تا متن‌های بلند خوانا بمانند
              title: 'شرح فنی', dataIndex: 'serial',
              render: (v: any) => (v
                ? <div className="anb-serial-cell">{v}</div>
                : <span className="anb-muted">—</span>),
            },
            {
              title: 'موجودی',
              dataIndex: 'total_stock',
              width: 82,
              // کلیک روی سرستون: مرتب‌سازی بر اساس موجودی
              sorter: (a: any, b: any) => (Number(a.total_stock) || 0) - (Number(b.total_stock) || 0),
              sortDirections: ['descend', 'ascend'],
              showSorterTooltip: { title: 'مرتب‌سازی بر اساس موجودی' },
              render: (v: any) => <Tag color={Number(v) > 0 ? 'green' : 'default'}>{faNum(v || 0)}</Tag>,
            },
            {
              title: 'قیمت',
              dataIndex: 'price',
              width: 100,
              // کلیک روی سرستون: مرتب‌سازی بر اساس قیمت
              sorter: (a: any, b: any) => {
                const pa = Number(a.has_price) === 1 ? Number(a.price) || 0 : -1;
                const pb = Number(b.has_price) === 1 ? Number(b.price) || 0 : -1;
                return pa - pb;
              },
              sortDirections: ['descend', 'ascend'],
              showSorterTooltip: { title: 'مرتب‌سازی بر اساس قیمت (کالاهای بدون قیمت آخر)' },
              render: (v: any, r: any) => (Number(r.has_price) === 1
                ? <span>{money(v, true)}</span>
                : <span className="anb-muted">—</span>),
            },
            {
              // ستون «کالا» در انتهای جدول (پس از شرح فنی)
              title: 'کالا', dataIndex: 'name',
              render: (v: any, r: any) => (
                <Space size={4} align="start">
                  <span style={{ whiteSpace: 'normal', wordBreak: 'break-word' }}>{v}</span>
                  {r.description
                    ? (
                      <Tooltip title={<div style={{ whiteSpace: 'pre-wrap' }}>{r.description}</div>}>
                        <InfoCircleOutlined style={{ color: '#2563eb', cursor: 'help' }} />
                      </Tooltip>
                    )
                    : null}
                </Space>
              ),
            },
          ]}
        />
      </div>

      {/* ---------- modals ---------- */}
      <Modal open={groupModal.open} title={groupModal.row ? 'ویرایش گروه' : 'گروه جدید'} onCancel={() => setGroupModal({ open: false })} onOk={saveGroup} okText="ذخیره" cancelText="انصراف" width={560}>
        <Form form={fGroup} layout="vertical">
          <Form.Item name="name" label="نام گروه" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item
            name="code"
            label="کد گروه"
            tooltip="اگر خالی بماند، هنگام ذخیره به‌صورت خودکار از الگوی تنظیمات ساخته می‌شود (مثلاً 001)"
          >
            <Input placeholder="خودکار (مثلاً 001)" />
          </Form.Item>
        </Form>

        <Divider style={{ margin: '4px 0 10px' }}>زیرگروه‌ها (اختیاری — هر تعداد بخواهید)</Divider>

        {groupModal.row ? (
          <div style={{ marginBottom: 8 }}>
            {(subgroups.length ? subgroups : []).map((s: any) => (
              <Tag key={s.id} color="blue" style={{ marginBottom: 4 }}>{s.name}</Tag>
            ))}
            {!subgroups.length && <span className="anb-muted" style={{ fontSize: 12 }}>این گروه هنوز زیرگروهی ندارد.</span>}
          </div>
        ) : null}

        <Space.Compact style={{ width: '100%' }}>
          <Input
            placeholder="نام زیرگروه جدید، مثلاً «کاغذ» — با Enter اضافه کنید"
            value={sgDraftInput}
            onChange={(e) => setSgDraftInput(e.target.value)}
            onPressEnter={() => addSgDraft()}
          />
          <Button icon={<PlusOutlined />} onClick={addSgDraft}>افزودن</Button>
        </Space.Compact>

        <div style={{ marginTop: 8 }}>
          {sgDraft.map((name, i) => (
            <Tag
              key={`${name}-${i}`}
              closable
              color="green"
              style={{ marginBottom: 4 }}
              onClose={() => setSgDraft((prev) => prev.filter((_x, ix) => ix !== i))}
            >
              {name}
            </Tag>
          ))}
          {!sgDraft.length && (
            <span className="anb-muted" style={{ fontSize: 12 }}>
              می‌توانید هنگام ساخت گروه، چند زیرگروه هم اضافه کنید یا بعداً از ستون «۲) زیرگروه‌ها» اضافه کنید.
            </span>
          )}
        </div>
      </Modal>

      <Modal open={sgModal.open} title={sgModal.row ? 'ویرایش زیرگروه' : 'زیرگروه جدید'} onCancel={() => setSgModal({ open: false })} onOk={saveSg} okText="ذخیره" cancelText="انصراف">
        <Form form={fSg} layout="vertical">
          <Form.Item label="گروه"><Input value={selGroup?.name} disabled /></Form.Item>
          <Form.Item name="name" label="نام زیرگروه" rules={[{ required: true }]}>
            <Input onPressEnter={saveSg} />
          </Form.Item>
          <Form.Item
            name="parent_id"
            label="داخل زیرگروه (اختیاری)"
            tooltip="خالی بگذارید تا زیرگروه سطح اول این گروه بسازد؛ یا یک زیرگروه انتخاب کنید تا داخل آن ساخته شود"
          >
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder="سطح اول (بدون والد)"
              options={subgroupTree
                .filter((s: any) => !sgModal.row || Number(s.id) !== Number(sgModal.row.id))
                .map((s: any) => ({ value: s.id, label: `${'—'.repeat(s._depth || 0)} ${s.name}`.trim() }))}
            />
          </Form.Item>
          <div className="anb-muted" style={{ fontSize: 12 }}>
            با انتخاب یک زیرگروه به‌عنوان والد، زیرگروه جدید داخل آن ساخته می‌شود؛ هر تعداد سطح که بخواهید.
          </div>
        </Form>
      </Modal>

      <Modal open={prodModal.open} title={prodModal.row ? 'ویرایش کالا' : 'کالای جدید'} onCancel={() => setProdModal({ open: false })} onOk={saveProduct} okText="ذخیره" cancelText="انصراف" width={760}>
        <Form form={fProd} layout="vertical">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
            <Form.Item label="گروه / زیرگروه"><Input value={`${selGroup?.name || ''} / ${selSg?.name || ''}`} disabled /></Form.Item>
            <Form.Item name="name" label="نام کالا" rules={[{ required: true, message: 'نام کالا را وارد کنید' }]}><Input /></Form.Item>
            <Form.Item name="serial" label="شرح فنی" tooltip="مشخصات فنی، شماره سریال یا توضیح فنی کالا (جدا از شرح کالا)">
              <Input.TextArea autoSize={{ minRows: 1, maxRows: 4 }} placeholder="مثلاً SN-1001 یا مشخصات فنی" />
            </Form.Item>
            <Form.Item name="has_price" label="این کالا دارای قیمت است؟" valuePropName="checked"
              tooltip="اگر خیر، کالا بدون قیمت ثبت و نگهداری می‌شود">
              <Switch checkedChildren="بله" unCheckedChildren="خیر" />
            </Form.Item>
            {hasPrice ? (
              <Form.Item name="price" label="قیمت کالا" rules={[{ required: true, message: 'مبلغ قیمت را وارد کنید' }]}>
                <InputNumber style={{ width: '100%' }} min={0} step={1000} placeholder="مثلاً 25000" />
              </Form.Item>
            ) : null}
          </div>

          <Form.Item name="description" label="شرح کالا" tooltip="توضیحات تکمیلی درباره کالا؛ با «شرح فنی» یکی نیست">
            <Input.TextArea rows={3} placeholder="توضیحات تکمیلی، شرایط نگهداری، نکات خرید…" />
          </Form.Item>

          <Divider style={{ margin: '2px 0 12px' }}>اطلاعات تکمیلی کالا</Divider>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0 14px' }}>
            <Form.Item name="code" label="کد کالا"><Input /></Form.Item>
            <Form.Item name="unit_id" label="واحد">
              <Select showSearch optionFilterProp="label" options={lookups.units.map((u) => ({ value: u.id, label: u.name }))} allowClear />
            </Form.Item>
            <Form.Item name="barcode" label="بارکد"><Input placeholder="مثلاً 200000000001" /></Form.Item>
          </div>
          <Divider style={{ margin: '2px 0 12px' }}>انبار و موجودی</Divider>
          <div className="anb-muted" style={{ fontSize: 12, marginBottom: 8 }}>
            کالا فقط به انبارهایی اضافه می‌شود که خودتان انتخاب کنید؛ با دکمهٔ «افزودن انبار دیگر»
            می‌توانید کالا را در چند انبار تعریف کنید.
          </div>

          {/* سرستون ردیفها تا کاربر بداند هر کادر چیست (موجودی/حداقل) */}
          {whDraft.length > 0 ? (
            <div
              className="anb-muted"
              style={{
                display: 'grid', gridTemplateColumns: '1.4fr .8fr .7fr 1fr 32px', gap: 6,
                marginBottom: 2, fontSize: 12,
              }}
            >
              <span>انبار</span>
              <span>موجودی</span>
              <span>حداقل</span>
              <span>قفسه</span>
              <span />
            </div>
          ) : null}

          {whDraft.map((w, i) => (
            <div
              key={i}
              style={{ display: 'grid', gridTemplateColumns: '1.4fr .8fr .7fr 1fr 32px', gap: 6, marginBottom: 6 }}
            >
              <Select
                showSearch
                optionFilterProp="label"
                placeholder="انتخاب انبار"
                value={w.warehouse_id}
                onChange={(v) => patchWhRow(i, { warehouse_id: Number(v) })}
                options={lookups.warehouses.map((x: any) => ({ value: x.id, label: x.name }))}
              />
              <InputNumber
                min={0}
                style={{ width: '100%' }}
                placeholder="موجودی"
                value={w.qty}
                onChange={(v) => patchWhRow(i, { qty: Number(v) || 0 })}
              />
              <InputNumber
                min={0}
                style={{ width: '100%' }}
                placeholder="حداقل"
                value={w.min_qty}
                onChange={(v) => patchWhRow(i, { min_qty: Number(v) || 0 })}
              />
              {/* «حداکثر» از فرم حذف شد و به‌صورت hint در «کالاهای انبار» نشان داده می‌شود؛
                  مقدار قبلی حفظ می‌شود تا با ذخیره از بین نرود */}
              <Input
                placeholder="قفسه"
                value={w.location}
                onChange={(e) => patchWhRow(i, { location: e.target.value })}
              />
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                onClick={() => setWhDraft((prev) => prev.filter((_x, ix) => ix !== i))}
              />
            </div>
          ))}

          <Button size="small" icon={<PlusOutlined />} onClick={addWhRow} disabled={!lookups.warehouses.length}>
            افزودن انبار دیگر
          </Button>
          {!lookups.warehouses.length ? (
            <span className="anb-muted" style={{ fontSize: 12, marginInlineStart: 8 }}>ابتدا در بخش «انبارها» یک انبار تعریف کنید.</span>
          ) : null}
        </Form>
      </Modal>

      <Modal
        open={labelModal.open}
        title="چاپ مشخصات کالا و بارکد"
        onCancel={() => setLabelModal({ open: false, ids: [], mode: 'label' })}
        footer={[
          <Button key="c" onClick={() => setLabelModal({ open: false, ids: [], mode: 'label' })}>بستن</Button>,
          <Button key="p" type="primary" icon={<PrinterOutlined />} onClick={doPrint}>چاپ</Button>,
        ]}
        width={820}
      >
        <div id="labels-print" className="anb-print-root" style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 8 }}>
          {labelRows.map((p) => (
            <div key={p.id} style={{ border: '1px dashed #94a3b8', borderRadius: 6, padding: 6, textAlign: 'center' }}>
              <div style={{ fontWeight: 700, fontSize: 11 }}>{p.name}</div>
              <div style={{ fontSize: 10 }}>کد: {p.code || '—'} {p.serial ? `| سریال: ${p.serial}` : ''}</div>
              <BarcodeView value={p.barcode || p.code || String(p.id)} height={34} fontSize={9} />
            </div>
          ))}
        </div>
        <Divider />
        <span className="anb-muted">برای چاپ صحیح: در تنظیمات چاپ مرورگر، Headers/Footers را خالی و «Print Background Colors and Images» را فعال کنید.</span>
      </Modal>
    </div>
  );
}
