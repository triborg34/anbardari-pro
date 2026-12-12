'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Table, Tabs, Tag, Tooltip, message } from 'antd';
import { PlusOutlined, EditOutlined, DeleteOutlined, AppstoreAddOutlined } from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';
import { useLookups } from '@/lib/lookupsClient';
import { faNum } from '@/lib/format';

export default function FormulasPage() {
  const lookups = useLookups();
  const [type, setType] = usePageState<'production' | 'decomposition'>('formulas:type', 'production');
  useScrollRestore('formulas');
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState<{ open: boolean; row?: any }>({ open: false });
  const [itemsModal, setItemsModal] = useState<{ open: boolean; formula?: any; items: any[] }>({ open: false, items: [] });
  const [form] = Form.useForm();
  const [msg, ctx] = message.useMessage();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiGet<{ rows: any[] }>(`/api/data/formulas?type=${type}`);
      setRows(d.rows);
    } catch (e: any) { msg.error(e.message); } finally { setLoading(false); }
  }, [type]);

  useEffect(() => { load(); }, [load]);

  async function save() {
    const v = await form.validateFields();
    try {
      if (modal.row) await apiSend('/api/data/formulas', 'PUT', { ...v, id: modal.row.id, type });
      else await apiSend('/api/data/formulas', 'POST', { ...v, type });
      setModal({ open: false });
      await load();
      msg.success('ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function remove(row: any) {
    try {
      await apiSend(`/api/data/formulas?id=${row.id}`, 'DELETE');
      await load();
      msg.success('حذف شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function openItems(row: any) {
    try {
      const d = await apiGet<any>(`/api/formulas/${row.id}`);
      setItemsModal({
        open: true,
        formula: d.formula,
        items: (d.items || []).map((i: any) => ({ key: i.id, product_id: i.product_id, qty: i.qty })),
      });
    } catch (e: any) { msg.error(e.message); }
  }

  async function saveItems() {
    try {
      await apiSend(`/api/formulas/${itemsModal.formula.id}`, 'POST', {
        items: itemsModal.items.filter((i) => i.product_id && Number(i.qty) > 0),
      });
      setItemsModal({ open: false, items: [] });
      await load();
      msg.success('اقلام فرمول ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  const productOptions = lookups.products.map((p: any) => ({ value: p.id, label: `${p.name}${p.code ? ' — ' + p.code : ''}` }));

  const columns = [
    { title: 'نام فرمول', dataIndex: 'name' },
    { title: 'محصول', dataIndex: 'product_name' },
    { title: 'مقدار پایه', dataIndex: 'qty', width: 110, render: (v: any) => faNum(v) },
    { title: 'تعداد اجزا', dataIndex: 'item_count', width: 110, render: (v: any) => <Tag>{faNum(v)}</Tag> },
    { title: 'توضیحات', dataIndex: 'note', ellipsis: true },
    {
      title: 'عملیات', key: 'ops', width: 170,
      render: (_: any, r: any) => (
        <Space size={2}>
          <Tooltip title="اقلام فرمول">
            <Button size="small" icon={<AppstoreAddOutlined />} onClick={() => openItems(r)}>اقلام</Button>
          </Tooltip>
          <Button size="small" type="text" icon={<EditOutlined />} onClick={() => { form.setFieldsValue(r); setModal({ open: true, row: r }); }} />
          <Popconfirm title="حذف فرمول؟" okText="حذف" cancelText="انصراف" onConfirm={() => remove(r)}>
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
          <h2>فرمول تولید و تجزیه</h2>
          <div className="anb-muted">فرمول‌ها در عملیات تولید و تجزیه قابل استفاده مجدد هستند (لیست مواد / BOM)</div>
        </div>
        <Button type="primary" icon={<PlusOutlined />} onClick={() => { form.resetFields(); setModal({ open: true }); }}>
          فرمول جدید
        </Button>
      </div>

      <Tabs
        activeKey={type}
        onChange={(k) => setType(k as any)}
        items={[
          { key: 'production', label: 'فرمول تولید' },
          { key: 'decomposition', label: 'فرمول تجزیه' },
        ]}
      />

      <Table size="small" rowKey="id" loading={loading} dataSource={rows} columns={columns} pagination={{ pageSize: 20 }}
        locale={{ emptyText: 'فرمولی تعریف نشده است' }} />

      <Modal open={modal.open} title={modal.row ? 'ویرایش فرمول' : 'فرمول جدید'} onCancel={() => setModal({ open: false })} onOk={save} okText="ذخیره" cancelText="انصراف">
        <Form form={form} layout="vertical">
          <Form.Item name="name" label="نام فرمول" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="product_id" label={type === 'production' ? 'محصول خروجی' : 'محصول ورودی (تجزیه‌شونده)'} rules={[{ required: true }]}>
            <Select showSearch optionFilterProp="label" options={productOptions} />
          </Form.Item>
          <Form.Item name="qty" label="مقدار پایه فرمول" initialValue={1}><InputNumber style={{ width: '100%' }} min={0.001} /></Form.Item>
          <Form.Item name="note" label="توضیحات"><Input.TextArea rows={2} /></Form.Item>
        </Form>
      </Modal>

      <Modal
        open={itemsModal.open}
        title={`اقلام فرمول — ${itemsModal.formula?.name || ''}`}
        onCancel={() => setItemsModal({ open: false, items: [] })}
        onOk={saveItems}
        okText="ذخیره"
        cancelText="انصراف"
        width={760}
      >
        <div className="anb-muted" style={{ marginBottom: 8 }}>
          محصول پایه: <b>{itemsModal.formula?.product_name}</b> — مقدار پایه: {faNum(itemsModal.formula?.qty || 1)}
        </div>
        <Table
          size="small"
          rowKey="key"
          pagination={false}
          dataSource={itemsModal.items}
          locale={{ emptyText: 'جزئی اضافه نشده است' }}
          columns={[
            {
              title: 'کالا/ماده اولیه',
              render: (_: any, r: any) => (
                <Select
                  showSearch optionFilterProp="label" style={{ width: '100%' }} options={productOptions} value={r.product_id}
                  onChange={(v) => setItemsModal((s) => ({ ...s, items: s.items.map((x) => (x.key === r.key ? { ...x, product_id: v } : x)) }))}
                />
              ),
            },
            {
              title: 'مقدار', width: 130,
              render: (_: any, r: any) => (
                <InputNumber min={0} value={r.qty} style={{ width: '100%' }}
                  onChange={(v) => setItemsModal((s) => ({ ...s, items: s.items.map((x) => (x.key === r.key ? { ...x, qty: Number(v || 0) } : x)) }))} />
              ),
            },
            {
              title: '', width: 50,
              render: (_: any, r: any) => (
                <Button size="small" type="text" danger icon={<DeleteOutlined />}
                  onClick={() => setItemsModal((s) => ({ ...s, items: s.items.filter((x) => x.key !== r.key) }))} />
              ),
            },
          ]}
        />
        <Button style={{ marginTop: 8 }} icon={<PlusOutlined />}
          onClick={() => setItemsModal((s) => ({ ...s, items: [...s.items, { key: Date.now(), product_id: undefined, qty: 1 }] }))}>
          افزودن جزء
        </Button>
      </Modal>
    </div>
  );
}
