'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, Card, Col, DatePicker, Divider, Form, Input, InputNumber, Modal, Popconfirm, Row, Select, Space, Table,
  Tag, Tooltip, message, Radio, Alert, Empty,
} from 'antd';
import {
  DeleteOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, SearchOutlined, SwapOutlined,
  ControlOutlined, SwapRightOutlined, ScanOutlined, ExportOutlined, CheckCircleOutlined, HolderOutlined,
  EditOutlined,
} from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import Voucher from '@/components/Voucher';
import { apiGet, apiSend } from '@/lib/client';
import { useLookups } from '@/lib/lookupsClient';
import { normalizeText, searchTerms } from '@/lib/search';
import { DOC_TYPES } from '@/lib/docsClient';
import { faNum, formatJalali, money, num } from '@/lib/format';
import { printArea } from '@/lib/printClient';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { useScanTarget } from '@/components/ScanProvider';

type Props = { type: string };

type Item = { key: number; product_id?: number; qty?: number; price?: number; note?: string };

let itemKey = 1;
const newItem = (): Item => ({ key: itemKey++, qty: 0 });

export default function DocumentPage({ type }: Props) {
  const meta = DOC_TYPES[type];
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [filters, setFilters] = usePageState<any>(`doc:${type}:filters`, { from: '', to: '', person_id: undefined, warehouse_id: undefined, q: '' });
  useScrollRestore(`doc:${type}`);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  /** سند در حال ویرایش (null = ثبت سند جدید) */
  const [editing, setEditing] = useState<{ id: number; number: string } | null>(null);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [saving, setSaving] = useState(false);
  const [items, setItems] = useState<Item[]>([newItem()]);
  const [form] = Form.useForm();
  const [msg, ctx] = message.useMessage();
  const lookups = useLookups();
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [printDoc, setPrintDoc] = useState<any>(null);
  const [paper, setPaper] = useState<'A4' | 'A5' | 'thermal'>('A4');
  const scanRef = useRef<any>(null);

  // --- انتخاب و جابه‌جایی ردیف‌های اقلام سند با ماوس ---
  const [selItemKey, setSelItemKey] = useState<number | null>(null);
  const [dragOverKey, setDragOverKey] = useState<number | null>(null);
  const dragFrom = useRef<number | null>(null);
  const itemsRef = useRef<Item[]>(items);
  itemsRef.current = items;

  const keyOfRow = (el: Element | null): number | null => {
    const raw = (el as HTMLElement | null)?.closest('tr')?.getAttribute('data-row-key');
    return raw ? Number(raw) : null;
  };
  const indexOfItem = (key: number | null) =>
    key === null ? -1 : itemsRef.current.findIndex((i) => i.key === key);

  function moveItem(from: number, to: number) {
    setItems((prev) => {
      const arr = [...prev];
      const [moved] = arr.splice(from, 1);
      if (!moved) return prev;
      arr.splice(to, 0, moved);
      return arr;
    });
  }

  const warehouses = useMemo(() => lookups.warehouses.filter((w: any) => w.active !== 0), [lookups.warehouses]);
  // حالت انتخاب انبار در سند تولید: «یک انبار» یا «انبار محصول و مواد اولیه جدا» (از تنظیمات)
  const [prodMode, setProdMode] = useState<'one' | 'two'>('one');
  useEffect(() => {
    if (meta.warehouses !== 'production') return;
    apiGet<any>('/api/settings')
      .then((d) => setProdMode(d?.settings?.production_warehouse_mode === 'two' ? 'two' : 'one'))
      .catch(() => {});
  }, [meta.warehouses]);
  const persons = useMemo(() => lookups.persons.filter((p: any) => !p.suspended), [lookups.persons]);

  useEffect(() => {
    apiGet<{ settings: Record<string, string> }>('/api/settings').then((d) => {
      setSettings(d.settings || {});
      const p = (d.settings?.print_paper || 'A4') as any;
      setPaper(p === 'A5' ? 'A5' : p === 'thermal' ? 'thermal' : 'A4');
    }).catch(() => {});
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ type });
      for (const [k, v] of Object.entries(filters)) if (v !== '' && v !== undefined && v !== null) sp.set(k, String(v));
      const d = await apiGet<{ rows: any[] }>(`/api/documents?${sp.toString()}`);
      setRows(d.rows || []);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [type, JSON.stringify(filters)]);

  useEffect(() => { load(); }, [load]);

  function openNew() {
    form.resetFields();
    setEditing(null);
    setItems([newItem()]);
    const initial: any = { date: new Date().toISOString().slice(0, 10) };
    if (meta.warehouses === 'single') initial.warehouse_id = warehouses[0]?.id;
    if (meta.warehouses === 'production' && prodMode === 'one') initial.warehouse_id = warehouses[0]?.id;
    form.setFieldsValue(initial);
    setOpen(true);
  }

  /** باز کردن سند موجود در فرم برای ویرایش */
  async function openEdit(id: number) {
    setLoadingDoc(true);
    try {
      const doc = await apiGet<any>(`/api/documents/${id}`);
      if (doc.canEdit === false) return msg.error('این سند قابل ویرایش نیست');
      form.resetFields();
      form.setFieldsValue({
        date: doc.date,
        number: doc.number || '',
        person_id: doc.person_id ?? undefined,
        warehouse_id: doc.warehouse_id ?? undefined,
        warehouse2_id: doc.warehouse2_id ?? undefined,
        raw_warehouse_id: doc.raw_warehouse_id ?? undefined,
        product_warehouse_id: doc.product_warehouse_id ?? undefined,
        formula_id: doc.formula_id ?? undefined,
        note: doc.note || '',
      });
      if (meta.warehouses === 'production' && prodMode === 'one') {
        form.setFieldValue('warehouse_id', doc.product_warehouse_id ?? doc.raw_warehouse_id ?? undefined);
      }
      setItems(
        (doc.items || []).map((i: any) => ({
          key: itemKey++,
          product_id: Number(i.product_id),
          qty: Number(i.qty) || 0,
          price: Number(i.price) || 0,
          note: i.note || '',
        }))
      );
      setEditing({ id: doc.id, number: doc.number || '' });
      setOpen(true);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoadingDoc(false);
    }
  }

  async function save() {
    const v = await form.validateFields();
    const clean = items.filter((i) => i.product_id && Number(i.qty) > 0);
    if (!clean.length) return msg.warning('حداقل یک ردیف کالا با مقدار وارد کنید');
    setSaving(true);
    try {
      const payload: any = {
        type,
        ...v,
        items: clean.map((i) => ({ product_id: i.product_id, qty: Number(i.qty), price: Number(i.price || 0), note: i.note || '' })),
      };
      // حالت «یک انبار»: همان انبار برای محصول و مواد اولیه ثبت می‌شود
      if (meta.warehouses === 'production' && prodMode === 'one') {
        payload.product_warehouse_id = v.warehouse_id;
        payload.raw_warehouse_id = v.warehouse_id;
      }
      if (editing) {
        await apiSend(`/api/documents/${editing.id}`, 'PUT', payload);
        msg.success('تغییرات سند ذخیره شد');
        // اگر پیش‌نمایش چاپ همین سند باز است، نسخهٔ تازه بارگذاری شود
        if (printDoc && Number(printDoc.id) === editing.id) {
          apiGet<any>(`/api/documents/${editing.id}`).then(setPrintDoc).catch(() => {});
        }
      } else {
        await apiSend('/api/documents', 'POST', payload);
        msg.success('سند ثبت شد');
      }
      setOpen(false);
      setEditing(null);
      await load();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(id: number) {
    try {
      await apiSend(`/api/documents/${id}`, 'DELETE');
      msg.success('سند حذف شد');
      await load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  async function convert(id: number) {
    try {
      const res = await apiSend<any>(`/api/documents/${id}/convert`, 'POST', {});
      msg.success(`درخواست خرید به سند ورود ${res.number} تبدیل شد`);
      await load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  async function openPrint(id: number) {
    try {
      const doc = await apiGet<any>(`/api/documents/${id}`);
      setPrintDoc(doc);
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  function doPrint() {
    printArea(document.getElementById('voucher-print'), paper);
  }

  function updateItem(key: number, patch: Partial<Item>) {
    setItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  }

  function onScan(value: string) {
    const code = value.trim();
    if (!code) return;
    const p = lookups.products.find((x: any) => x.barcode === code || x.code === code || x.serial === code);
    if (!p) {
      msg.warning(`کالایی با بارکد/کد «${code}» یافت نشد`);
      return;
    }
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.product_id === p.id);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = { ...copy[idx], qty: Number(copy[idx].qty || 0) + 1 };
        return copy;
      }
      const base = prev.filter((i) => i.product_id);
      return [...(base.length ? base : []), { key: itemKey++, product_id: p.id, qty: 0, price: Number(p.price || 0) }];
    });
    msg.success(`${p.name} اضافه شد`);
  }

  // متن جستجوی هر کالا: نام + کد + بارکد + سریال + شرح کالا
  const productOptions = lookups.products.map((p: any) => ({
    value: p.id,
    label: `${p.name}${p.code ? ' — ' + p.code : ''}${p.barcode ? ' [' + p.barcode + ']' : ''}`,
    sText: normalizeText(`${p.name || ''} ${p.code || ''} ${p.barcode || ''} ${p.serial || ''} ${p.description || ''}`),
  }));

  const filterProduct = (input: string, option: any) => {
    const terms = searchTerms(input);
    if (!terms.length) return true;
    const hay = String(option?.sText || '');
    return terms.every((t) => hay.includes(t));
  };

  // بارکدخوان: وقتی فرم سند باز است، اسکن کالا را به اقلام اضافه می‌کند
  useScanTarget(open ? (code: string) => onScan(code) : null);

  const totalQty = items.reduce((s, i) => s + Number(i.qty || 0), 0);
  const totalPrice = items.reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0), 0);
  const formulaType = type === 'production' ? 'production' : type === 'decomposition' ? 'decomposition' : null;
  const selectedFormula = Form.useWatch('formula_id', form);
  const formula = lookups.formulas.find((f: any) => f.id === selectedFormula);

  const columns: any[] = [
    {
      title: 'شماره سند', dataIndex: 'number', width: 130,
      render: (v: string) => <b>{faNum(v)}</b>,
    },
    { title: 'تاریخ', dataIndex: 'date', width: 110, render: (v: string) => formatJalali(v), sorter: (a: any, b: any) => a.date.localeCompare(b.date) },
    { title: 'شخص', dataIndex: 'person_name', width: 160 },
    {
      title: 'انبار', dataIndex: 'warehouse_name', width: 160,
      render: (_: any, r: any) =>
        meta.warehouses === 'double' ? (
          <Space size={4}>
            {r.warehouse_name} <SwapRightOutlined /> {r.warehouse2_name}
          </Space>
        ) : meta.warehouses === 'production' ? (
          <Space size={4} direction="vertical" style={{ fontSize: 11 }}>
            <span>محصول: {r.product_warehouse_id ? '—' : ''}</span>
          </Space>
        ) : (
          r.warehouse_name
        ),
    },
    { title: 'تعداد ردیف', dataIndex: 'item_count', width: 90, render: (v: any) => faNum(v) },
    { title: 'مجموع مقدار', dataIndex: 'total_qty', width: 110, render: (v: any) => faNum(num(v)) },
    { title: 'توضیحات', dataIndex: 'note', ellipsis: true },
    { title: 'کاربر', dataIndex: 'user_name', width: 110 },
    {
      title: 'عملیات', key: 'ops', width: 190, fixed: 'left',
      render: (_: any, r: any) => (
        <Space size={2}>
          <Tooltip title="چاپ"><Button size="small" type="text" icon={<PrinterOutlined />} onClick={(e) => { e.stopPropagation(); openPrint(r.id); }} /></Tooltip>
          {meta.editable && !r.converted_from ? (
            <Tooltip title="ویرایش سند">
              <Button
                size="small"
                type="text"
                loading={loadingDoc}
                icon={<EditOutlined />}
                onClick={(e) => { e.stopPropagation(); openEdit(r.id); }}
              />
            </Tooltip>
          ) : null}
          {type === 'purchase_request' && (
            <Popconfirm title="تبدیل به سند ورود کالا؟" okText="تبدیل" cancelText="انصراف" onConfirm={() => convert(r.id)}>
              <Button size="small" type="text" icon={<CheckCircleOutlined />} disabled={!!r.converted_from} title="تبدیل به ورود کالا" />
            </Popconfirm>
          )}
          <Popconfirm title="حذف سند؟" okText="حذف" cancelText="انصراف" onConfirm={() => remove(r.id)}>
            <Button size="small" type="text" danger icon={<DeleteOutlined />} />
          </Popconfirm>
        </Space>
      ),
    },
  ];

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>{meta.label}</h2>
          <div className="anb-muted">
            {type === 'receipt' && 'ثبت رسید ورود کالا به انبار؛ قابل چاپ گرافیکی و فیلتر بر اساس ستون‌ها'}
            {type === 'issue' && 'ثبت حواله خروج کالا از انبار؛ قابل چاپ گرافیکی و فیلتر'}
            {type === 'return_in' && 'برگشت کالای وارد شده به تامین‌کننده (کاهش موجودی)'}
            {type === 'return_out' && 'برگشت کالای خارج شده به انبار (افزایش موجودی)'}
            {type === 'transfer' && 'انتقال کالا از یک انبار به انبار دیگر'}
            {type === 'production' && 'ثبت تولید با فرمول؛ محصول به انبار محصول اضافه و مواد اولیه از انبار مواد کسر می‌شود'}
            {type === 'decomposition' && 'ثبت تجزیه با فرمول؛ محصول تجزیه‌شده کسر و اجزای حاصل اضافه می‌شوند'}
            {type === 'purchase_request' && 'ثبت درخواست خرید و تبدیل یک‌کلیکی آن به سند ورود کالا'}
          </div>
        </div>
        <Space>
          <Button type="primary" icon={<PlusOutlined />} onClick={openNew}>سند جدید (Ctrl+N)</Button>
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap>
          <span className="anb-muted">از تاریخ</span>
          <JalaliDate value={filters.from} onChange={(v) => setFilters({ ...filters, from: v })} />
          <span className="anb-muted">تا تاریخ</span>
          <JalaliDate value={filters.to} onChange={(v) => setFilters({ ...filters, to: v })} />
          <Select
            allowClear showSearch optionFilterProp="label" placeholder="شخص" style={{ width: 170 }}
            options={lookups.persons.map((p: any) => ({ value: p.id, label: p.name }))}
            value={filters.person_id}
            onChange={(v) => setFilters({ ...filters, person_id: v })}
          />
          <Select
            allowClear showSearch optionFilterProp="label" placeholder="انبار" style={{ width: 150 }}
            options={lookups.warehouses.map((w: any) => ({ value: w.id, label: w.name }))}
            value={filters.warehouse_id}
            onChange={(v) => setFilters({ ...filters, warehouse_id: v })}
          />
          <Input
            allowClear prefix={<SearchOutlined />} placeholder="شماره یا توضیحات" style={{ width: 180 }}
            value={filters.q} onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            onPressEnter={load}
          />
          <Button icon={<ReloadOutlined />} onClick={() => { setFilters({ from: '', to: '', person_id: undefined, warehouse_id: undefined, q: '' }); }}>
            بازخوانی
          </Button>
        </Space>
      </Card>

      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={rows}
        columns={columns}
        scroll={{ x: 'max-content' }}
        pagination={{ pageSize: 20, showTotal: (t) => `${t} سند` }}
        locale={{ emptyText: 'سندی ثبت نشده است' }}
        rowClassName={(r) => (r.id === selectedId ? 'anb-row-selected clickable' : 'clickable')}
        onRow={(r) => ({ onClick: () => setSelectedId(r.id), onDoubleClick: () => openPrint(r.id) })}
      />

      {/* ---------- new document modal ---------- */}
      <Modal
        open={open}
        title={editing ? `${meta.title} — ویرایش سند ${faNum(editing.number)}` : `${meta.title} — سند جدید`}
        onCancel={() => { setOpen(false); setEditing(null); }}
        onOk={save}
        confirmLoading={saving}
        okText={editing ? 'ذخیره تغییرات' : 'ثبت سند'}
        cancelText="انصراف"
        width={1050}
        destroyOnHidden
      >
        <Form form={form} layout="vertical">
          {editing ? (
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 10 }}
              message="این سند ویرایش می‌شود"
              description="با ذخیره، اقلام و گردش‌های انبار این سند از نو محاسبه می‌شوند؛ موجودی سایر اسناد تغییری نمی‌کند."
            />
          ) : null}
          <Row gutter={10}>
            <Col span={5}>
              <Form.Item name="date" label="تاریخ" rules={[{ required: true, message: 'تاریخ الزامي' }]}>
                <JalaliDate style={{ width: '100%' }} onChange={(v) => form.setFieldValue('date', v)} />
              </Form.Item>
            </Col>
            <Col span={5}>
              <Form.Item name="number" label="شماره سند" tooltip="خالی بگذارید تا به صورت خودکار تولید شود">
                <Input placeholder="خودکار" />
              </Form.Item>
            </Col>
            {meta.party === 'person' && (
              <Col span={6}>
                <Form.Item name="person_id" label="شخص" rules={type === 'receipt' || type === 'issue' ? [{ required: true, message: 'شخص را انتخاب کنید' }] : []}>
                  <Select showSearch optionFilterProp="label" options={persons.map((p: any) => ({ value: p.id, label: p.name }))} allowClear />
                </Form.Item>
              </Col>
            )}
            {meta.warehouses === 'single' && (
              <Col span={6}>
                <Form.Item name="warehouse_id" label="انبار" rules={[{ required: true, message: 'انبار را انتخاب کنید' }]}>
                  <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                </Form.Item>
              </Col>
            )}
            {meta.warehouses === 'double' && (
              <>
                <Col span={5}>
                  <Form.Item name="warehouse_id" label="انبار مبدأ" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                  </Form.Item>
                </Col>
                <Col span={5}>
                  <Form.Item name="warehouse2_id" label="انبار مقصد" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                  </Form.Item>
                </Col>
              </>
            )}
            {meta.warehouses === 'production' && prodMode === 'one' && (
              <Col span={5}>
                <Form.Item name="warehouse_id" label="انبار" rules={[{ required: true, message: 'انبار را انتخاب کنید' }]}>
                  <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                </Form.Item>
              </Col>
            )}
            {meta.warehouses === 'production' && prodMode === 'two' && (
              <>
                <Col span={5}>
                  <Form.Item name="product_warehouse_id" label="انبار محصول" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                  </Form.Item>
                </Col>
                <Col span={5}>
                  <Form.Item name="raw_warehouse_id" label="انبار مواد اولیه" rules={[{ required: true }]}>
                    <Select showSearch optionFilterProp="label" options={warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
                  </Form.Item>
                </Col>
              </>
            )}
          </Row>

          {formulaType && (
            <Form.Item name="formula_id" label={`فرمول ${formulaType === 'production' ? 'تولید' : 'تجزیه'}`} rules={[{ required: true, message: 'فرمول را انتخاب کنید' }]}>
              <Select
                showSearch optionFilterProp="label"
                placeholder="یک فرمول انتخاب کنید"
                options={lookups.formulas.filter((f: any) => f.type === formulaType).map((f: any) => ({ value: f.id, label: f.name }))}
                onChange={(v) => {
                  const f = lookups.formulas.find((x: any) => x.id === v);
                  // مقدار تولید را کاربر خودش وارد می‌کند؛ از ۰ شروع می‌شود نه ۱
                  if (f) setItems([{ key: itemKey++, product_id: f.product_id, qty: 0, price: 0 }]);
                }}
              />
            </Form.Item>
          )}

          <Divider style={{ margin: '4px 0 12px' }}>اقلام سند</Divider>

          <Space style={{ marginBottom: 8 }} wrap>
            <Input
              ref={scanRef}
              prefix={<ScanOutlined />}
              placeholder="اسکن بارکد و Enter (برای افزودن سریع کالا)"
              style={{ width: 320 }}
              onPressEnter={(e: any) => { onScan(e.target.value); e.target.value = ''; }}
            />
            <Button icon={<PlusOutlined />} onClick={() => setItems((p) => [...p, newItem()])}>ردیف جدید</Button>
            <span className="anb-muted">مجموع مقدار: {faNum(num(totalQty))} — مبلغ: {money(totalPrice, true)}</span>
          </Space>

          <div
            onDragOver={(e) => {
              if (dragFrom.current === null) return;
              e.preventDefault();
              const k = keyOfRow(e.target as Element);
              if (k !== null && k !== dragOverKey) setDragOverKey(k);
            }}
            onDragLeave={(e) => {
              if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) setDragOverKey(null);
            }}
            onDrop={(e) => {
              if (dragFrom.current === null) return;
              e.preventDefault();
              const from = dragFrom.current;
              const to = indexOfItem(keyOfRow(e.target as Element));
              dragFrom.current = null;
              setDragOverKey(null);
              if (from >= 0 && to >= 0 && from !== to) moveItem(from, to);
            }}
          >
          <Table
            size="small"
            rowKey="key"
            dataSource={items}
            pagination={false}
            scroll={{ y: 240 }}
            className="anb-rows-table anb-zebra-table anb-sortable-table"
            rowClassName={(r: Item) => [
              'clickable',
              selItemKey === r.key ? 'anb-row-selected' : '',
              dragFrom.current !== null && dragOverKey === r.key ? 'anb-drag-over' : '',
            ].filter(Boolean).join(' ')}
            onRow={(r: Item) => ({ onClick: () => setSelItemKey(r.key) })}
            columns={[
              {
                title: '', key: 'drag', width: 34, align: 'center' as const,
                render: (_: any, r: Item) => (
                  <span
                    className="anb-drag-handle"
                    draggable
                    title="برای جابه‌جایی ردیف، این دستگیره را بکشید"
                    onClick={(e) => e.stopPropagation()}
                    onDragStart={(e: any) => {
                      dragFrom.current = indexOfItem(r.key);
                      e.dataTransfer.effectAllowed = 'move';
                      try { e.dataTransfer.setData('text/plain', String(r.key)); } catch { /* ignore */ }
                    }}
                    onDragEnd={() => { dragFrom.current = null; setDragOverKey(null); }}
                  >
                    <HolderOutlined />
                  </span>
                ),
              },
              { title: '#', width: 40, render: (_: any, __: any, i: number) => faNum(i + 1) },
              {
                title: 'کالا', width: 380,
                render: (_: any, r: Item) => (
                  <Select
                    showSearch filterOption={filterProduct}
                    style={{ width: '100%' }}
                    options={productOptions}
                    value={r.product_id}
                    onChange={(v) => {
                      const p = lookups.products.find((x: any) => x.id === v);
                      updateItem(r.key, { product_id: v, price: Number(p?.price || 0) });
                    }}
                    placeholder="انتخاب کالا"
                  />
                ),
              },
              {
                title: 'مقدار', width: 110,
                render: (_: any, r: Item) => (
                  <InputNumber min={0} value={r.qty} style={{ width: '100%' }} onChange={(v) => updateItem(r.key, { qty: Number(v || 0) })} />
                ),
              },
              {
                title: 'قیمت', width: 120,
                render: (_: any, r: Item) => (
                  <InputNumber min={0} value={r.price} style={{ width: '100%' }} onChange={(v) => updateItem(r.key, { price: Number(v || 0) })} />
                ),
              },
              {
                title: 'توضیح', width: 160,
                render: (_: any, r: Item) => (
                  <Input value={r.note} onChange={(e) => updateItem(r.key, { note: e.target.value })} />
                ),
              },
              {
                title: '', width: 46,
                render: (_: any, r: Item) => (
                  <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => setItems((p) => p.filter((x) => x.key !== r.key))} />
                ),
              },
            ]}
          />
          </div>

          {formula && (
            <Alert
              style={{ marginTop: 10 }}
              type="info"
              showIcon
              message={`اجزای فرمول «${formula.name}» به نسبت مقدار انتخاب‌شده به‌صورت خودکار از انبار مواد اولیه کسر/اضافه می‌شود.`}
            />
          )}

          <Form.Item name="note" label="توضیحات سند" style={{ marginTop: 12 }}>
            <Input.TextArea rows={2} />
          </Form.Item>
        </Form>
      </Modal>

      {/* ---------- print preview ---------- */}
      <Modal
        open={!!printDoc}
        title="پیش‌نمایش چاپ"
        onCancel={() => setPrintDoc(null)}
        width={900}
        footer={[
          <Radio.Group key="p" value={paper} onChange={(e) => setPaper(e.target.value)} optionType="button" buttonStyle="solid"
            options={[{ label: 'A4', value: 'A4' }, { label: 'A5', value: 'A5' }, { label: 'حرارتی', value: 'thermal' }]} />,
          <Button key="c" onClick={() => setPrintDoc(null)}>بستن</Button>,
          <Button key="p2" type="primary" icon={<PrinterOutlined />} onClick={doPrint}>چاپ</Button>,
        ]}
      >
        <div style={{ background: '#f1f5f9', padding: 12, maxHeight: '60vh', overflow: 'auto' }}>
          <div id="voucher-print" style={{ background: '#fff', padding: 16, boxShadow: '0 2px 10px rgba(0,0,0,.08)' }}>
            <Voucher doc={printDoc} settings={settings} paper={paper} />
          </div>
        </div>
        <div className="anb-muted" style={{ marginTop: 8 }}>
          تنظیمات پیشنهادی چاپ: کاغذ A4 یا A5، Headers/Footers = Empty و «Print Background Colors and Images» فعال باشد.
        </div>
      </Modal>
    </div>
  );
}
