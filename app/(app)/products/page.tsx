'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Button, Card, Form, Input, InputNumber, Modal, Popconfirm, Space, Table, Tag, Tooltip, message, Select, Alert, Divider,
} from 'antd';
import {
  PlusOutlined, EditOutlined, DeleteOutlined, BarcodeOutlined, NumberOutlined, PrinterOutlined, AppstoreOutlined,
} from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';
import { invalidateLookups, useLookups } from '@/lib/lookupsClient';
import { faNum } from '@/lib/format';
import ExcelImportButton from '@/components/ExcelImportButton';
import BarcodeView from '@/components/BarcodeView';
import { printArea } from '@/lib/printClient';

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
};

function Panel({ title, rows, columns, selectedId, onSelect, onAdd, onEdit, onDelete, loading, disabled, hint, extra }: PanelProps) {
  const cols = [
    ...columns,
    {
      title: '',
      key: 'ops',
      width: 76,
      render: (_: any, r: any) => (
        <Space size={0}>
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
      <Table
        size="small"
        loading={loading}
        rowKey="id"
        dataSource={rows}
        columns={cols}
        pagination={{ pageSize: 12, size: 'small' }}
        onRow={(r) => ({ onClick: () => onSelect(r) })}
        rowClassName={(r) => (selectedId === r.id ? 'anb-row-selected clickable' : 'clickable')}
        locale={{ emptyText: 'موردی ثبت نشده' }}
        scroll={{ y: 380 }}
      />
    </Card>
  );
}

export default function ProductsPage() {
  const [groups, setGroups] = useState<any[]>([]);
  const [subgroups, setSubgroups] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [selGroup, setSelGroup] = useState<any>(null);
  const [selSg, setSelSg] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [msg, ctx] = message.useMessage();
  const lookups = useLookups();

  const [groupModal, setGroupModal] = useState<{ open: boolean; row?: any }>({ open: false });
  const [sgModal, setSgModal] = useState<{ open: boolean; row?: any }>({ open: false });
  const [prodModal, setProdModal] = useState<{ open: boolean; row?: any }>({ open: false });
  const [labelModal, setLabelModal] = useState<{ open: boolean; ids: number[]; mode: 'spec' | 'label' }>({
    open: false, ids: [], mode: 'label',
  });
  const [fGroup] = Form.useForm();
  const [fSg] = Form.useForm();
  const [fProd] = Form.useForm();

  const loadGroups = useCallback(async () => {
    const d = await apiGet<{ rows: any[] }>('/api/data/product_groups');
    setGroups(d.rows);
  }, []);

  const loadSubgroups = useCallback(async (gid?: number) => {
    if (!gid) return setSubgroups([]);
    const d = await apiGet<{ rows: any[] }>(`/api/data/product_subgroups?group_id=${gid}`);
    setSubgroups(d.rows);
  }, []);

  const loadProducts = useCallback(async (sid?: number) => {
    if (!sid) return setProducts([]);
    const d = await apiGet<{ rows: any[] }>(`/api/data/products?subgroup_id=${sid}`);
    setProducts(d.rows);
  }, []);

  useEffect(() => { loadGroups(); }, [loadGroups]);
  useEffect(() => { loadSubgroups(selGroup?.id); setSelSg(null); setProducts([]); }, [selGroup?.id, loadSubgroups]);
  useEffect(() => { loadProducts(selSg?.id); }, [selSg?.id, loadProducts]);

  async function saveGroup() {
    const v = await fGroup.validateFields();
    try {
      if (groupModal.row) await apiSend('/api/data/product_groups', 'PUT', { ...v, id: groupModal.row.id });
      else await apiSend('/api/data/product_groups', 'POST', v);
      setGroupModal({ open: false });
      invalidateLookups();
      await loadGroups();
      msg.success('ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function saveSg() {
    const v = await fSg.validateFields();
    try {
      if (sgModal.row) await apiSend('/api/data/product_subgroups', 'PUT', { ...v, id: sgModal.row.id, group_id: selGroup.id });
      else await apiSend('/api/data/product_subgroups', 'POST', { ...v, group_id: selGroup.id });
      setSgModal({ open: false });
      invalidateLookups();
      await loadSubgroups(selGroup.id);
      msg.success('ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function saveProduct() {
    const v = await fProd.validateFields();
    try {
      const payload = { ...v, subgroup_id: selSg.id };
      if (prodModal.row) await apiSend('/api/data/products', 'PUT', { ...payload, id: prodModal.row.id });
      else await apiSend('/api/data/products', 'POST', payload);
      setProdModal({ open: false });
      invalidateLookups();
      await loadProducts(selSg.id);
      msg.success('ذخیره شد');
    } catch (e: any) { msg.error(e.message); }
  }

  async function del(entity: string, row: any, after: () => Promise<void> | void) {
    try {
      await apiSend(`/api/data/${entity}?id=${row.id}`, 'DELETE');
      invalidateLookups();
      await after();
      msg.success('حذف شد');
    } catch (e: any) { msg.error(e.message); }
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
          <div className="anb-muted">ساختار سه سطحی: گروه ← زیرگروه ← کالا (برای افزودن زیرگروه ابتدا گروه و برای کالا ابتدا زیرگروه را انتخاب کنید)</div>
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
          selectedId={selGroup?.id}
          onSelect={(r) => setSelGroup(r)}
          onAdd={() => { fGroup.resetFields(); setGroupModal({ open: true }); }}
          onEdit={(r) => { fGroup.setFieldsValue(r); setGroupModal({ open: true, row: r }); }}
          onDelete={(r) => del('product_groups', r, async () => { if (selGroup?.id === r.id) setSelGroup(null); await loadGroups(); })}
          columns={[
            { title: 'نام گروه', dataIndex: 'name' },
            { title: 'کد', dataIndex: 'code', width: 80 },
            { title: 'زیرگروه', dataIndex: 'subgroup_count', width: 80, render: (v: any) => faNum(v) },
          ]}
        />
        <Panel
          title="۲) زیرگروه‌ها"
          rows={subgroups}
          loading={loading}
          selectedId={selSg?.id}
          disabled={!selGroup}
          hint="ابتدا یک گروه را از ستون سمت راست انتخاب کنید"
          onSelect={(r) => setSelSg(r)}
          onAdd={() => { fSg.resetFields(); setSgModal({ open: true }); }}
          onEdit={(r) => { fSg.setFieldsValue(r); setSgModal({ open: true, row: r }); }}
          onDelete={(r) => del('product_subgroups', r, async () => { if (selSg?.id === r.id) setSelSg(null); await loadSubgroups(selGroup.id); })}
          columns={[
            { title: 'نام زیرگروه', dataIndex: 'name' },
            { title: 'کالا', dataIndex: 'product_count', width: 70, render: (v: any) => faNum(v) },
          ]}
        />
        <Panel
          title="۳) کالاها"
          rows={products}
          loading={loading}
          disabled={!selSg}
          hint="ابتدا یک زیرگروه را انتخاب کنید"
          selectedId={null}
          onSelect={() => {}}
          onAdd={() => { fProd.resetFields(); setProdModal({ open: true }); }}
          onEdit={(r) => { fProd.setFieldsValue(r); setProdModal({ open: true, row: r }); }}
          onDelete={(r) => del('products', r, async () => { await loadProducts(selSg.id); await loadSubgroups(selGroup.id); })}
          extra={
            <Tooltip title="چاپ کالاهای این زیرگروه">
              <Button size="small" icon={<PrinterOutlined />} disabled={!products.length}
                onClick={() => setLabelModal({ open: true, ids: products.map((p) => p.id), mode: 'spec' })} />
            </Tooltip>
          }
          columns={[
            { title: 'نام کالا', dataIndex: 'name' },
            { title: 'کد', dataIndex: 'code', width: 80 },
            { title: 'سریال', dataIndex: 'serial', width: 110 },
            { title: 'بارکد', dataIndex: 'barcode', width: 110 },
            { title: 'واحد', dataIndex: 'unit_name', width: 70 },
            {
              title: 'موجودی', dataIndex: 'total_stock', width: 80,
              render: (v: any) => <Tag color={Number(v) > 0 ? 'green' : 'default'}>{faNum(v || 0)}</Tag>,
            },
          ]}
        />
      </div>

      {/* ---------- modals ---------- */}
      <Modal open={groupModal.open} title={groupModal.row ? 'ویرایش گروه' : 'گروه جدید'} onCancel={() => setGroupModal({ open: false })} onOk={saveGroup} okText="ذخیره" cancelText="انصراف">
        <Form form={fGroup} layout="vertical">
          <Form.Item name="name" label="نام گروه" rules={[{ required: true }]}><Input /></Form.Item>
          <Form.Item name="code" label="کد گروه"><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal open={sgModal.open} title={sgModal.row ? 'ویرایش زیرگروه' : 'زیرگروه جدید'} onCancel={() => setSgModal({ open: false })} onOk={saveSg} okText="ذخیره" cancelText="انصراف">
        <Form form={fSg} layout="vertical">
          <Form.Item label="گروه"><Input value={selGroup?.name} disabled /></Form.Item>
          <Form.Item name="name" label="نام زیرگروه" rules={[{ required: true }]}><Input /></Form.Item>
        </Form>
      </Modal>

      <Modal open={prodModal.open} title={prodModal.row ? 'ویرایش کالا' : 'کالای جدید'} onCancel={() => setProdModal({ open: false })} onOk={saveProduct} okText="ذخیره" cancelText="انصراف" width={720}>
        <Form form={fProd} layout="vertical">
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
            <Form.Item label="گروه / زیرگروه"><Input value={`${selGroup?.name || ''} / ${selSg?.name || ''}`} disabled /></Form.Item>
            <Form.Item name="name" label="نام کالا" rules={[{ required: true }]}><Input /></Form.Item>
            <Form.Item name="code" label="کد کالا"><Input /></Form.Item>
            <Form.Item name="unit_id" label="واحد">
              <Select showSearch optionFilterProp="label" options={lookups.units.map((u) => ({ value: u.id, label: u.name }))} allowClear />
            </Form.Item>
            <Form.Item name="serial" label="سریال / شرح فنی" tooltip="کد، شماره سریال یا توضیح فنی کالا">
              <Input placeholder="مثلاً SN-1001" />
            </Form.Item>
            <Form.Item name="barcode" label="بارکد"><Input placeholder="مثلاً 200000000001" /></Form.Item>
            <Form.Item name="min_qty" label="حداقل موجودی"><InputNumber style={{ width: '100%' }} min={0} /></Form.Item>
            <Form.Item name="max_qty" label="حداکثر موجودی"><InputNumber style={{ width: '100%' }} min={0} /></Form.Item>
            <Form.Item name="price" label="قیمت"><InputNumber style={{ width: '100%' }} min={0} /></Form.Item>
          </div>
        </Form>
      </Modal>

      <Modal
        open={labelModal.open}
        title="چاپ مشخصات کالا و بارکد"
        onCancel={() => setLabelModal({ open: false })}
        footer={[
          <Button key="c" onClick={() => setLabelModal({ open: false })}>بستن</Button>,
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
