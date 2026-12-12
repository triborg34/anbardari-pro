'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, Col, Empty, Input, InputNumber, Row, Select, Space, Table, Tag, message, Modal, Radio } from 'antd';
import { ScanOutlined, PrinterOutlined, DeleteOutlined, CheckCircleOutlined } from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import Voucher from '@/components/Voucher';
import { apiGet, apiSend } from '@/lib/client';
import { useLookups } from '@/lib/lookupsClient';
import { faNum, money, num } from '@/lib/format';
import { printArea } from '@/lib/printClient';
import { useScanTarget } from '@/components/ScanProvider';

type CartItem = { product_id: number; name: string; code?: string; barcode?: string; qty: number; price: number };

export default function QuickIssuePage() {
  const lookups = useLookups();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [code, setCode] = useState('');
  const [warehouseId, setWarehouseId] = useState<number | undefined>();
  const [personId, setPersonId] = useState<number | undefined>();
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [doc, setDoc] = useState<any>(null);
  const [settings, setSettings] = useState<Record<string, string>>({});
  const [msg, ctx] = message.useMessage();
  const inputRef = useRef<any>(null);

  useEffect(() => {
    apiGet<{ settings: Record<string, string> }>('/api/settings').then((d) => setSettings(d.settings || {})).catch(() => {});
  }, []);

  useEffect(() => {
    if (!warehouseId && lookups.warehouses.length) setWarehouseId(lookups.warehouses[0].id);
  }, [lookups.warehouses]);

  useEffect(() => { inputRef.current?.focus(); }, []);

  // بارکدخوان: هر اسکن یک قلم به سبد خروج اضافه می‌کند
  useScanTarget((value: string) => { setCode(value); scan(value); });

  const cartTotalQty = cart.reduce((s, i) => s + Number(i.qty || 0), 0);
  const cartTotalPrice = cart.reduce((s, i) => s + Number(i.qty || 0) * Number(i.price || 0), 0);

  function scan(value: string) {
    const c = value.trim();
    if (!c) return;
    const p = lookups.products.find((x: any) => x.barcode === c || x.code === c || x.serial === c || String(x.id) === c);
    if (!p) {
      msg.warning(`کالایی با کد «${c}» یافت نشد`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product_id === p.id);
      if (idx >= 0) {
        const cp = [...prev];
        cp[idx] = { ...cp[idx], qty: cp[idx].qty + 1 };
        return cp;
      }
      return [...prev, { product_id: p.id, name: p.name, code: p.code, barcode: p.barcode, qty: 1, price: Number(p.price || 0) }];
    });
    msg.success(`${p.name} — افزوده شد`);
  }

  async function submit() {
    if (!cart.length) return msg.warning('ابتدا کالا اسکن کنید');
    if (!warehouseId) return msg.warning('انبار را انتخاب کنید');
    setSaving(true);
    try {
      const res = await apiSend<any>('/api/documents', 'POST', {
        type: 'issue',
        date,
        warehouse_id: warehouseId,
        person_id: personId,
        note: 'خروج سریع با بارکدخوان',
        items: cart.map((c) => ({ product_id: c.product_id, qty: c.qty, price: c.price })),
      });
      const full = await apiGet<any>(`/api/documents/${res.id}`);
      setDoc(full);
      setCart([]);
      msg.success(`حواله خروج ${res.number} ثبت شد`);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>خروج سریع (بارکدخوان)</h2>
          <div className="anb-muted">کالا را با بارکدخوان اسکن کنید؛ سند خروج ثبت و برای چاپ حرارتی آماده می‌شود</div>
        </div>
        <Tag color="blue" icon={<ScanOutlined />}>حالت اسکن فعال</Tag>
      </div>

      <Row gutter={12}>
        <Col xs={24} lg={16}>
          <Card size="small" className="anb-card">
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Input
                ref={inputRef}
                size="large"
                prefix={<ScanOutlined />}
                placeholder="بارکد یا کد کالا را اسکن/وارد کنید و Enter بزنید"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                onPressEnter={() => { scan(code); setCode(''); inputRef.current?.focus(); }}
                allowClear
              />
              <Space wrap>
                <span className="anb-muted">انبار</span>
                <Select style={{ width: 170 }} value={warehouseId} onChange={setWarehouseId} showSearch optionFilterProp="label"
                  options={lookups.warehouses.filter((w: any) => w.active !== 0).map((w: any) => ({ value: w.id, label: w.name }))} />
                <span className="anb-muted">تحویل‌گیرنده</span>
                <Select style={{ width: 190 }} allowClear value={personId} onChange={setPersonId} showSearch optionFilterProp="label"
                  options={lookups.persons.filter((p: any) => !p.suspended).map((p: any) => ({ value: p.id, label: p.name }))} />
                <span className="anb-muted">تاریخ</span>
                <JalaliDate value={date} onChange={(v) => setDate(v)} allowClear={false} />
              </Space>
            </Space>
          </Card>

          <Card size="small" className="anb-card" style={{ marginTop: 12 }} styles={{ body: { padding: 0 } }}>
            <Table
              size="small"
              rowKey="product_id"
              dataSource={cart}
              pagination={false}
              locale={{ emptyText: <Empty description="هنوز کالایی اسکن نشده است" /> }}
              columns={[
                { title: 'کالا', dataIndex: 'name' },
                { title: 'کد', dataIndex: 'code', width: 100 },
                {
                  title: 'مقدار', width: 130,
                  render: (_: any, r: CartItem) => (
                    <InputNumber min={1} value={r.qty} style={{ width: '100%' }}
                      onChange={(v) => setCart((prev) => prev.map((x) => (x.product_id === r.product_id ? { ...x, qty: Number(v || 0) } : x)))} />
                  ),
                },
                {
                  title: 'قیمت', width: 130,
                  render: (_: any, r: CartItem) => (
                    <InputNumber min={0} value={r.price} style={{ width: '100%' }}
                      onChange={(v) => setCart((prev) => prev.map((x) => (x.product_id === r.product_id ? { ...x, price: Number(v || 0) } : x)))} />
                  ),
                },
                {
                  title: '', width: 50,
                  render: (_: any, r: CartItem) => (
                    <Button type="text" danger size="small" icon={<DeleteOutlined />}
                      onClick={() => setCart((prev) => prev.filter((x) => x.product_id !== r.product_id))} />
                  ),
                },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} lg={8}>
          <Card size="small" className="anb-card" title="خلاصه حواله">
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="anb-muted">تعداد اقلام</span>
              <b>{faNum(cart.length)}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span className="anb-muted">مجموع مقدار</span>
              <b>{faNum(num(cartTotalQty))}</b>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 12 }}>
              <span className="anb-muted">مبلغ کل</span>
              <b>{money(cartTotalPrice, true)}</b>
            </div>
            <Button type="primary" block size="large" icon={<CheckCircleOutlined />} loading={saving} onClick={submit}>
              ثبت خروج کالا
            </Button>
            <div className="anb-muted" style={{ marginTop: 8, fontSize: 11 }}>
              پس از ثبت، می‌توانید سند را روی پرینتر حرارتی چاپ کنید. عرض کاغذ حرارتی در تنظیمات قابل تغییر است.
            </div>
          </Card>
        </Col>
      </Row>

      <Modal
        open={!!doc}
        title="سند ثبت شد — چاپ حرارتی"
        onCancel={() => setDoc(null)}
        width={480}
        footer={[
          <Button key="c" onClick={() => setDoc(null)}>بستن</Button>,
          <Button key="p" type="primary" icon={<PrinterOutlined />} onClick={() => printArea(document.getElementById('thermal-print'), 'thermal')}>
            چاپ حرارتی
          </Button>,
        ]}
      >
        <div style={{ background: '#f8fafc', padding: 8, maxHeight: '60vh', overflow: 'auto' }}>
          <div id="thermal-print" style={{ background: '#fff', padding: 8, width: 300, margin: '0 auto' }}>
            <Voucher doc={doc} settings={settings} paper="thermal" />
          </div>
        </div>
      </Modal>
    </div>
  );
}
