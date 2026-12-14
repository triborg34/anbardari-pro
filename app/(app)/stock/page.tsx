'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { useScanTarget } from '@/components/ScanProvider';
import { Button, Card, Form, Input, InputNumber, Modal, Select, Space, Table, Tag, Tooltip, message } from 'antd';
import { EditOutlined, ReloadOutlined, SearchOutlined, FileExcelOutlined, WarningOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';
import { useLookups } from '@/lib/lookupsClient';
import { addToCart } from '@/lib/proformaCart';
import { useCan } from '@/lib/perm';
import { faNum, num } from '@/lib/format';

/** فهرست زیرگروه‌ها با تورفتگی برای نمایش تودرتو در Select */
function subgroupOptions(list: any[]): Array<{ value: number; label: string }> {
  const byParent = new Map<string, any[]>();
  for (const s of list) {
    const key = s.parent_id == null ? '__root__' : String(s.parent_id);
    if (!byParent.has(key)) byParent.set(key, []);
    (byParent.get(key) as any[]).push(s);
  }
  const out: Array<{ value: number; label: string }> = [];
  const seen = new Set<number>();
  const walk = (key: string, depth: number) => {
    for (const s of byParent.get(key) || []) {
      if (seen.has(Number(s.id))) continue;
      seen.add(Number(s.id));
      out.push({ value: s.id, label: `${'—'.repeat(depth)} ${s.name}`.trim() });
      walk(String(s.id), depth + 1);
    }
  };
  walk('__root__', 0);
  for (const s of list) if (!seen.has(Number(s.id))) out.push({ value: s.id, label: s.name });
  return out;
}

export default function StockPage() {
  const lookups = useLookups();
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  /** 0 = همهٔ انبارها */
  const [warehouseId, setWarehouseId] = usePageState<number>('stock:warehouseId', 0);
  /** 0 = همهٔ گروه‌ها */
  const [groupId, setGroupId] = usePageState<number>('stock:groupId', 0);
  /** 0 = همهٔ زیرگروه‌ها */
  const [subgroupId, setSubgroupId] = usePageState<number>('stock:subgroupId', 0);
  const [q, setQ] = useState('');
  // بارکدخوان: کد اسکن‌شده در کادر جستجو گذاشته می‌شود
  useScanTarget((code: string) => setQ(code));
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const [msg, ctx] = message.useMessage();
  const canProforma = useCan('proformas');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      // انبار صفر را هم صریح می‌فرستیم؛ نبودنش در API به «اولین انبار» تفسیر می‌شود
      sp.set('warehouse_id', String(warehouseId || 0));
      if (groupId) sp.set('group_id', String(groupId));
      if (subgroupId) sp.set('subgroup_id', String(subgroupId));
      if (q) sp.set('q', q);
      const d = await apiGet<{ rows: any[] }>(`/api/stock?${sp.toString()}`);
      setRows(d.rows || []);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [warehouseId, groupId, subgroupId, q]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    const v = await form.validateFields();
    try {
      await apiSend('/api/stock', 'PUT', {
        warehouse_id: editing.warehouse_id,
        product_id: editing.product_id,
        ...v,
      });
      msg.success('ذخیره شد');
      setEditing(null);
      await load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  /** افزودن کالاهای انبار به سبد پیش فاکتور */
  function addToProforma(list: any[]) {
    if (!list.length) return;
    addToCart(
      list.map((r) => ({
        product_id: r.product_id,
        code: r.product_code || '',
        name: r.product_name,
        description: r.description || '',
        unit_name: r.unit_name || '',
        qty: 1,
        price: Number(r.has_price) === 1 ? Number(r.price) || 0 : 0,
      }))
    );
    msg.success(`${faNum(list.length)} کالا به سبد پیش فاکتور اضافه شد`);
  }

  function exportCsv() {
    const head = ['گروه', 'زیرگروه', 'کد کالا', 'کالا', 'واحد', 'موجودی اولیه', 'ورودی', 'خروجی', 'موجودی', 'حداقل', 'حداکثر', 'قفسه'];
    const body = rows.map((r) => [
      r.group_name, r.subgroup_name, r.product_code, r.product_name, r.unit_name,
      r.initial_qty, r.total_in, r.total_out, r.stock, r.min_qty, r.max_qty, r.location,
    ].map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\ufeff' + head.join(',') + '\n' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const totals = useMemo(() => ({
    stock: rows.reduce((s, r) => s + Number(r.stock || 0), 0),
    low: rows.filter((r) => Number(r.min_qty) > 0 && Number(r.stock) < Number(r.min_qty)).length,
  }), [rows]);

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>کالاهای انبار</h2>
          <div className="anb-muted">
            موجودی هر کالا در انبار انتخابی؛ موجودی اولیه، حداقل و قفسه قابل ویرایش است —
            «حداکثر» اختیاری است و کنار حداقل به‌صورت hint دیده می‌شود
          </div>
        </div>
        <Space>
          <Tag color="blue">مجموع موجودی: {faNum(num(totals.stock))}</Tag>
          <Tag color={totals.low ? 'red' : 'green'} icon={<WarningOutlined />}>زیر حداقل: {faNum(totals.low)}</Tag>
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap>
          <span className="anb-muted">انبار</span>
          <Select style={{ width: 175 }} value={warehouseId} onChange={setWarehouseId} showSearch optionFilterProp="label"
            options={[{ value: 0, label: 'همه انبارها' }, ...lookups.warehouses.map((w: any) => ({ value: w.id, label: w.name }))]} />
          <Select style={{ width: 155 }} value={groupId} onChange={(v) => { setGroupId(v); setSubgroupId(0); }}
            options={[{ value: 0, label: 'همه گروه‌ها' }, ...lookups.product_groups.map((g: any) => ({ value: g.id, label: g.name }))]}
            showSearch optionFilterProp="label" />
          <Select style={{ width: 175 }} value={subgroupId} onChange={setSubgroupId}
            options={[
              { value: 0, label: 'همه زیرگروه‌ها' },
              ...subgroupOptions(lookups.subgroups.filter((s: any) => !groupId || s.group_id === groupId)),
            ]}
            showSearch optionFilterProp="label" />
          <Input allowClear prefix={<SearchOutlined />} placeholder="جستجوی نام/شرح/کد/بارکد" style={{ width: 230 }} value={q}
            onChange={(e) => setQ(e.target.value)} onPressEnter={load} />
          <Button icon={<ReloadOutlined />} onClick={() => { setWarehouseId(0); setGroupId(0); setSubgroupId(0); setQ(''); }}>همه</Button>
          <Button icon={<FileExcelOutlined />} onClick={exportCsv}>Excel</Button>
          {canProforma ? (
            <Tooltip title="همه ردیف‌های این جدول به سبد پیش فاکتور">
              <Button icon={<ShoppingCartOutlined />} disabled={!rows.length} onClick={() => addToProforma(rows)}>
                همه به پیش فاکتور
              </Button>
            </Tooltip>
          ) : null}
        </Space>
      </Card>

      <Table
        size="small"
        rowKey={(r: any) => `${r.warehouse_id}-${r.product_id}`}
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 25, showTotal: (t) => `${t} ردیف` }}
        scroll={{ x: 'max-content' }}
        columns={[
          // در حالت «همه انبارها» ستون انبار لازم است تا ردیف‌ها قابل تفکیک باشند
          ...(warehouseId === 0 ? [{ title: 'انبار', dataIndex: 'warehouse_name', width: 130 }] : []),
          { title: 'گروه', dataIndex: 'group_name', width: 120 },
          { title: 'زیرگروه', dataIndex: 'subgroup_name', width: 120 },
          { title: 'کد', dataIndex: 'product_code', width: 90 },
          { title: 'کالا', dataIndex: 'product_name' },
          { title: 'واحد', dataIndex: 'unit_name', width: 70 },
          { title: 'موجودی اولیه', dataIndex: 'initial_qty', width: 110, render: (v: any) => faNum(num(v)) },
          { title: 'ورودی', dataIndex: 'total_in', width: 90, render: (v: any) => faNum(num(v)) },
          { title: 'خروجی', dataIndex: 'total_out', width: 90, render: (v: any) => faNum(num(v)) },
          {
            title: 'موجودی', dataIndex: 'stock', width: 100,
            render: (v: any, r: any) => {
              const low = Number(r.min_qty) > 0 && Number(v) < Number(r.min_qty);
              return <Tag color={low ? 'red' : Number(v) > 0 ? 'green' : 'default'}>{faNum(num(v))}</Tag>;
            },
          },
          {
            // «حداکثر» به‌صورت hint کنار حداقل نشان داده می‌شود (ستون جدا حذف شد)
            title: 'حداقل',
            dataIndex: 'min_qty',
            width: 140,
            render: (v: any, r: any) => (
              <Tooltip title={Number(r.max_qty) > 0 ? `حداکثر موجودی: ${faNum(num(r.max_qty))}` : 'حداکثر موجودی تنظیم نشده'}>
                <span>
                  {faNum(num(v))}
                  {Number(r.max_qty) > 0 ? (
                    <span className="anb-muted" style={{ fontSize: 11, marginInlineStart: 4 }}>
                      (حداکثر: {faNum(num(r.max_qty))})
                    </span>
                  ) : null}
                </span>
              </Tooltip>
            ),
          },
          { title: 'قفسه', dataIndex: 'location', width: 100 },
          {
            title: '', key: 'ops', width: canProforma ? 84 : 50,
            render: (_: any, r: any) => (
              <Space size={0}>
                {canProforma ? (
                  <Tooltip title="افزودن به پیش فاکتور">
                    <Button size="small" type="text" icon={<ShoppingCartOutlined />} onClick={() => addToProforma([r])} />
                  </Tooltip>
                ) : null}
                <Tooltip title="ویرایش">
                  <Button size="small" type="text" icon={<EditOutlined />} onClick={() => {
                    setEditing(r);
                    form.setFieldsValue({ initial_qty: r.initial_qty, min_qty: r.min_qty, max_qty: r.max_qty, location: r.location });
                  }} />
                </Tooltip>
              </Space>
            ),
          },
        ]}
      />

      <Modal open={!!editing} title={`ویرایش کالای انبار — ${editing?.product_name || ''}`} onCancel={() => setEditing(null)} onOk={save} okText="ذخیره" cancelText="انصراف">
        <Form form={form} layout="vertical">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 12px' }}>
            <Form.Item name="initial_qty" label="موجودی اولیه"><InputNumber style={{ width: '100%' }} /></Form.Item>
            <Form.Item name="location" label="محل قفسه"><Input placeholder="مثلاً A-12" /></Form.Item>
            <Form.Item name="min_qty" label="حداقل موجودی"><InputNumber style={{ width: '100%' }} min={0} /></Form.Item>
            <Form.Item name="max_qty" label="حداکثر موجودی"><InputNumber style={{ width: '100%' }} min={0} /></Form.Item>
          </div>
        </Form>
      </Modal>
    </div>
  );
}
