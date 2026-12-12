'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useTabTitle } from '@/components/TabBar';
import { useParams, useRouter } from 'next/navigation';
import {
  Button, Card, Col, Divider, Empty, Form, Input, InputNumber, Popconfirm, Row, Select, Space, Switch, Table, Tag,
  Tooltip, message,
} from 'antd';
import {
  ArrowRightOutlined, DeleteOutlined, FileExcelOutlined, FilePdfOutlined, PlusOutlined, PrinterOutlined,
  SaveOutlined, ShoppingCartOutlined,
} from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import ProductPickerModal from '@/components/ProductPickerModal';
import ProformaPreview from '@/components/ProformaPreview';
import { useLookups } from '@/lib/lookupsClient';
import { apiGet, apiSend } from '@/lib/client';
import { computeTotals, PROFORMA_STATUS_OPTIONS, type ProformaItem } from '@/lib/proformaMath';
import { cartLines, useProformaCart } from '@/lib/proformaCart';
import { faNum, money, todayISO } from '@/lib/format';

const moneyProps = {
  min: 0,
  style: { width: '100%' as const },
  formatter: (v: any) => (v === '' || v === undefined || v === null ? '' : Number(v).toLocaleString('en-US')),
  parser: (v: any) => Number(String(v).replace(/[^\d.-]/g, '')) || 0,
};

const emptyItem = (): ProformaItem => ({ name: '', code: '', description: '', unit_name: '', qty: 1, price: 0, discount: 0, tax_rate: 0 });

export default function ProformaEditorPage() {
  const params = useParams<{ id: string }>();
  const idParam = String((params as any)?.id || 'new');
  const isNew = idParam === 'new';
  const router = useRouter();
  const lookups = useLookups();
  const cart = useProformaCart();
  const [form] = Form.useForm();
  const [msg, ctx] = message.useMessage();

  const [pfId, setPfId] = useState<number | undefined>(isNew ? undefined : Number(idParam));
  const [number, setNumber] = useState<string>('');
  useTabTitle(number ? `پیش‌فاکتور ${number}` : null);
  const [meta, setMeta] = useState<any>(null);
  const [items, setItems] = useState<ProformaItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [taxRate, setTaxRate] = useState(0);
  const [status, setStatus] = useState<string>('draft');
  const [signatureUserId, setSignatureUserId] = useState<number | undefined>();
  const [showSignature, setShowSignature] = useState(true);
  const [hasDiscount, setHasDiscount] = useState(true);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState(false);
  const [preview, setPreview] = useState(false);

  const totals = useMemo(() => computeTotals(items, discount, taxRate, 3), [items, discount, taxRate]);

  // ── بارگذاری ──────────────────────────────────────────────
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (!isNew) {
          const pf = await apiGet<any>(`/api/proformas/${idParam}`);
          if (!alive) return;
          setPfId(pf.id);
          setNumber(pf.number || '');
          setItems((pf.items || []).map((it: any) => ({ ...it, qty: Number(it.qty) || 0, price: Number(it.price) || 0, discount: Number(it.discount) || 0, tax_rate: Number(it.tax_rate) || 0 })));
          setDiscount(Number(pf.discount) || 0);
          setTaxRate(Number(pf.tax_rate) || 0);
          setStatus(pf.status || 'draft');
          setSignatureUserId(pf.signature_user_id || undefined);
          setShowSignature(Number(pf.show_signature) !== 0);
          setHasDiscount(Number(pf.has_discount ?? 1) !== 0);
          form.setFieldsValue({
            date: pf.date,
            valid_until: pf.valid_until,
            person_id: pf.person_id || undefined,
            buyer_name: pf.buyer_name,
            buyer_economic_code: pf.buyer_economic_code,
            buyer_national_id: pf.buyer_national_id,
            buyer_phone: pf.buyer_phone,
            buyer_mobile: pf.buyer_mobile,
            buyer_address: pf.buyer_address,
            seller_name: pf.seller_name,
            seller_economic_code: pf.seller_economic_code,
            seller_national_id: pf.seller_national_id,
            seller_phone: pf.seller_phone,
            seller_address: pf.seller_address,
            payment_terms: pf.payment_terms,
            note: pf.note,
          });
        } else {
          const d = await apiGet<any>('/api/proformas');
          if (!alive) return;
          const m = d.meta || {};
          setMeta(m);
          const rate = Number(m.tax_rate) || 0;
          setTaxRate(rate);
          setSignatureUserId(m.my_signature?.user_id);
          setNumber(m.next_number || '');
          form.setFieldsValue({
            date: todayISO(),
            valid_until: undefined,
            seller_name: m.company?.name || '',
            seller_economic_code: m.company?.economic_code || '',
            seller_national_id: m.company?.national_id || '',
            seller_phone: m.company?.phone || '',
            seller_address: m.company?.address || '',
            payment_terms: m.payment_terms || 'نقدی',
          });
          // کالاهای سبد پیش فاکتور → ردیف‌های فاکتور
          // (از localStorage خوانده می‌شود، نه از state قلاب، تا در اولین رندر هم درست باشد)
          const lines = cartLines();
          if (lines.length) {
            setItems(
              lines.map((l) => ({
                product_id: l.product_id ?? null,
                code: l.code || '',
                name: l.name,
                description: l.description || '',
                unit_name: l.unit_name || '',
                qty: Number(l.qty) || 1,
                price: Number(l.price) || 0,
                discount: Number(l.discount) || 0,
                tax_rate: rate,
              }))
            );
          }
        }
      } catch (e: any) {
        msg.error(e.message);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idParam]);

  function patchItem(idx: number, patch: Partial<ProformaItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function addPicked(list: any[]) {
    setItems((prev) => [
      ...prev,
      ...list.map((p) => ({
        product_id: p.product_id ?? null,
        code: p.code || '',
        name: p.name,
        description: p.description || '',
        unit_name: p.unit_name || '',
        qty: Number(p.qty) || 1,
        price: Number(p.price) || 0,
        discount: 0,
        tax_rate: taxRate,
      })),
    ]);
  }

  /** با انتخاب شخص، مشخصات و شماره‌های تماس او خودکار پر می‌شود */
  function onPickPerson(personId?: number) {
    if (!personId) return;
    const p = (lookups.persons || []).find((x: any) => x.id === personId);
    if (!p) return;
    form.setFieldsValue({
      person_id: personId,
      buyer_name: p.name || '',
      buyer_phone: String(p.phone || '').trim(),
      // شماره همراه جدا از تلفن ثابت، از پروندهٔ شخص خوانده می‌شود
      buyer_mobile: String(p.mobile || '').trim(),
      buyer_address: p.address || '',
      buyer_economic_code: p.economic_code || '',
      buyer_national_id: p.national_id || '',
    });
  }

  async function save(then?: 'preview' | 'pdf' | 'xlsx') {
    if (!items.length) return msg.warning('حداقل یک ردیف کالا اضافه کنید');
    const values = await form.validateFields();
    const body = {
      ...values,
      discount,
      tax_rate: taxRate,
      status,
      signature_user_id: signatureUserId,
      show_signature: showSignature ? 1 : 0,
      has_discount: hasDiscount ? 1 : 0,
      items: items.map((it, i) => ({ ...it, sort_order: i })),
    };
    setSaving(true);
    try {
      const saved = pfId
        ? await apiSend<any>(`/api/proformas/${pfId}`, 'PUT', body)
        : await apiSend<any>('/api/proformas', 'POST', body);
      setPfId(saved.id);
      setNumber(saved.number || '');
      if (!pfId && cart.lines.length) cart.clear();
      if (!pfId) router.replace(`/proformas/${saved.id}`);
      msg.success(`پیش فاکتور ${saved.number} ذخیره شد`);
      if (then === 'preview') setPreview(true);
      if (then === 'pdf') downloadFile(saved.id, 'pdf');
      if (then === 'xlsx') downloadFile(saved.id, 'xlsx');
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function downloadFile(id: number | undefined, kind: 'pdf' | 'xlsx') {
    if (!id) return;
    try {
      const res = await fetch(`/api/proformas/${id}/export?format=${kind}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        msg.warning(kind === 'pdf' ? d.error || 'ساخت PDF ممکن نشد؛ از پیش‌نمایش چاپ استفاده کنید' : d.error || 'خطا');
        if (kind === 'pdf') setPreview(true);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proforma-${number || id}.${kind}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  async function remove() {
    if (!pfId) return router.push('/proformas');
    await apiSend(`/api/proformas/${pfId}`, 'DELETE');
    msg.success('پیش فاکتور حذف شد');
    router.push('/proformas');
  }

  const itemColumns: any[] = [
    { title: '#', width: 34, render: (_: any, __: any, i: number) => faNum(i + 1) },
    {
      title: 'نام کالا / شرح',
      dataIndex: 'name',
      render: (v: any, r: any, i: number) => (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Input size="small" value={v} onChange={(e) => patchItem(i, { name: e.target.value })} />
          <Input
            size="small"
            style={{ fontSize: 11 }}
            value={r.description || ''}
            onChange={(e) => patchItem(i, { description: e.target.value })}
          />
        </div>
      ),
    },
    {
      title: 'کد',
      dataIndex: 'code',
      width: 90,
      render: (v: any, _r: any, i: number) => (
        <Input size="small" value={v || ''} onChange={(e) => patchItem(i, { code: e.target.value })} />
      ),
    },
    {
      title: 'مقدار',
      dataIndex: 'qty',
      width: 82,
      render: (v: any, _r: any, i: number) => (
        <InputNumber size="small" min={0} value={v} style={{ width: '100%' }} onChange={(x) => patchItem(i, { qty: Number(x) || 0 })} />
      ),
    },
    {
      title: 'واحد',
      dataIndex: 'unit_name',
      width: 76,
      render: (v: any, _r: any, i: number) => (
        <Input size="small" value={v || ''} onChange={(e) => patchItem(i, { unit_name: e.target.value })} />
      ),
    },
    {
      title: 'قیمت واحد',
      dataIndex: 'price',
      width: 120,
      render: (v: any, _r: any, i: number) => (
        <InputNumber size="small" {...moneyProps} value={v} onChange={(x) => patchItem(i, { price: Number(x) || 0 })} />
      ),
    },
    ...(hasDiscount
      ? [
          {
            title: 'تخفیف',
            dataIndex: 'discount',
            width: 105,
            render: (v: any, _r: any, i: number) => (
              <InputNumber size="small" {...moneyProps} value={v} onChange={(x) => patchItem(i, { discount: Number(x) || 0 })} />
            ),
          },
        ]
      : []),
    {
      title: 'مالیات %',
      dataIndex: 'tax_rate',
      width: 82,
      render: (v: any, _r: any, i: number) => (
        <InputNumber size="small" min={0} max={100} value={v} style={{ width: '100%' }} onChange={(x) => patchItem(i, { tax_rate: Number(x) || 0 })} />
      ),
    },
    {
      title: 'جمع',
      width: 112,
      render: (_: any, r: any) => {
        const line = (Number(r.qty) || 0) * (Number(r.price) || 0) - (Number(r.discount) || 0);
        return <span style={{ fontSize: 11.5, fontVariantNumeric: 'tabular-nums' }}>{faNum(money(line))}</span>;
      },
    },
    {
      title: '',
      width: 38,
      render: (_: any, __: any, i: number) => (
        <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => setItems((prev) => prev.filter((_x, ix) => ix !== i))} />
      ),
    },
  ];

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>
            {isNew ? 'پیش فاکتور جدید' : `پیش فاکتور ${faNum(number)}`}{' '}
            <Tag color={PROFORMA_STATUS_OPTIONS.find((s) => s.value === status)?.value === 'draft' ? 'default' : 'blue'}>
              {PROFORMA_STATUS_OPTIONS.find((s) => s.value === status)?.label}
            </Tag>
          </h2>
          <div className="anb-muted">
            {faNum(items.length)} ردیف — جمع قابل پرداخت: <b>{faNum(money(totals.grandTotal))}</b> ریال
          </div>
        </div>
        <Space wrap>
          <Button icon={<ArrowRightOutlined />} onClick={() => router.push('/proformas')}>فهرست</Button>
          {pfId ? (
            <>
              <Tooltip title="پیش‌نمایش، چاپ و PDF">
                <Button icon={<PrinterOutlined />} onClick={() => setPreview(true)}>پیش‌نمایش / چاپ</Button>
              </Tooltip>
              <Button icon={<FilePdfOutlined />} onClick={() => downloadFile(pfId, 'pdf')}>PDF</Button>
              <Button icon={<FileExcelOutlined />} onClick={() => downloadFile(pfId, 'xlsx')}>اکسل</Button>
              <Popconfirm title="این پیش فاکتور حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={remove}>
                <Button danger icon={<DeleteOutlined />} />
              </Popconfirm>
            </>
          ) : null}
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={() => save()}>ذخیره</Button>
        </Space>
      </div>

      <Form form={form} layout="vertical">
        <Row gutter={12}>
          <Col xs={24} lg={15}>
            <Card size="small" className="anb-card" title="ردیف‌های پیش فاکتور"
              extra={
                <Space size={4}>
                  <Button size="small" icon={<ShoppingCartOutlined />} onClick={() => setPicker(true)}>افزودن کالا (جستجو/گروه)</Button>
                  <Button size="small" icon={<PlusOutlined />} onClick={() => setItems((p) => [...p, { ...emptyItem(), tax_rate: taxRate }])}>ردیف دستی</Button>
                </Space>
              }
              styles={{ body: { padding: 0 } }}
            >
              <Table
                size="small"
                rowKey={(_r: any, i?: number) => String(i)}
                dataSource={items}
                columns={itemColumns}
                pagination={false}
                locale={{ emptyText: <Empty description="کالایی اضافه نشده است" /> }}
                scroll={{ x: 900 }}
              />
              <div style={{ padding: 10 }}>
                <Space wrap>
                  <Space size={6}>
                    <Switch
                      size="small"
                      checked={hasDiscount}
                      onChange={(v) => {
                        setHasDiscount(v);
                        // با خاموش شدن تخفیف، تخفیف‌ها صفر می‌شوند تا جمع‌ها با چاپ هم‌خوان بماند
                        if (!v) {
                          setDiscount(0);
                          setItems((prev) => prev.map((it) => ({ ...it, discount: 0 })));
                        }
                      }}
                    />
                    <span className="anb-muted">این فاکتور تخفیف دارد</span>
                  </Space>
                  {hasDiscount ? (
                    <>
                      <span className="anb-muted">تخفیف کل:</span>
                      <InputNumber {...moneyProps} style={{ width: 130 }} value={discount} onChange={(v) => setDiscount(Number(v) || 0)} />
                    </>
                  ) : null}
                  <span className="anb-muted">نرخ مالیات و عوارض (%):</span>
                  <InputNumber min={0} max={100} style={{ width: 90 }} value={taxRate} onChange={(v) => setTaxRate(Number(v) || 0)} />
                  <Button size="small" onClick={() => setItems((prev) => prev.map((it) => ({ ...it, tax_rate: taxRate })))}>
                    اعمال نرخ به همه ردیف‌ها
                  </Button>
                </Space>
                <Divider style={{ margin: '10px 0' }} />
                <Row gutter={[8, 4]}>
                  <Col xs={12} md={6}>جمع کل: <b>{faNum(money(totals.subtotal))}</b></Col>
                  {hasDiscount ? (
                    <Col xs={12} md={6}>تخفیف: <b>{faNum(money(totals.totalDiscount))}</b></Col>
                  ) : null}
                  <Col xs={12} md={5}>مالیات: <b>{faNum(money(totals.tax))}</b></Col>
                  <Col xs={12} md={7}>قابل پرداخت: <b style={{ color: '#1f3f77' }}>{faNum(money(totals.grandTotal))} ریال</b></Col>
                </Row>
              </div>
            </Card>
          </Col>

          <Col xs={24} lg={9}>
            <Card size="small" className="anb-card" title="مشخصات پیش فاکتور">
              <Row gutter={8}>
                <Col span={12}>
                  <Form.Item name="date" label="تاریخ" rules={[{ required: true }]}>
                    <JalaliDate allowClear={false} />
                  </Form.Item>
                </Col>
                <Col span={12}>
                  <Form.Item name="valid_until" label="اعتبار تا"><JalaliDate /></Form.Item>
                </Col>
                <Col span={12}>
                  <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>شماره</div>
                  <div style={{ fontWeight: 700, marginBottom: 12 }}>{number || '—'}</div>
                </Col>
                <Col span={12}>
                  <Form.Item label="وضعیت">
                    <Select value={status} onChange={setStatus} options={PROFORMA_STATUS_OPTIONS} />
                  </Form.Item>
                </Col>
              </Row>
            </Card>

            <Card size="small" className="anb-card" title="مشخصات خریدار" style={{ marginTop: 10 }}>
              <Form.Item name="person_id" label="انتخاب از اشخاص">
                <Select
                  allowClear
                  showSearch
                  optionFilterProp="label"
                  placeholder="جستجوی نام / موبایل"
                  onChange={onPickPerson}
                  options={(lookups.persons || []).map((p: any) => ({ value: p.id, label: `${p.name}${p.mobile ? ' — ' + p.mobile : ''}` }))}
                />
              </Form.Item>
              <Form.Item name="buyer_name" label="نام شخص حقیقی / حقوقی"><Input /></Form.Item>
              <Row gutter={8}>
                <Col span={12}><Form.Item name="buyer_phone" label="تلفن"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="buyer_mobile" label="شماره همراه"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="buyer_economic_code" label="شماره اقتصادی"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="buyer_national_id" label="شناسه ملی"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="payment_terms" label="شرایط پرداخت"><Input placeholder="نقدی / غیرنقدی / چک ۳۰ روزه" /></Form.Item></Col>
              </Row>
              <Form.Item name="buyer_address" label="نشانی"><Input.TextArea rows={2} /></Form.Item>
            </Card>

            <Card size="small" className="anb-card" title="فروشنده و مهر و امضا" style={{ marginTop: 10 }}>
              <Row gutter={8}>
                <Col span={12}><Form.Item name="seller_name" label="نام فروشنده"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="seller_phone" label="تلفن"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="seller_economic_code" label="شماره اقتصادی"><Input /></Form.Item></Col>
                <Col span={12}><Form.Item name="seller_national_id" label="شناسه ملی"><Input /></Form.Item></Col>
              </Row>
              <Form.Item name="seller_address" label="نشانی"><Input.TextArea rows={2} /></Form.Item>
              <Form.Item label="مهر و امضا از طرف" style={{ marginBottom: 8 }}>
                <Select
                  showSearch
                  optionFilterProp="label"
                  value={signatureUserId}
                  onChange={setSignatureUserId}
                  placeholder="کاربر"
                  options={(meta?.signature_users || []).map((u: any) => ({
                    value: u.id,
                    label: `${u.full_name || u.username}${u.title ? ' — ' + u.title : ''}${u.has_sign ? ' ✓' : ''}`,
                  }))}
                />
              </Form.Item>
              <Space>
                <Switch checked={showSignature} onChange={setShowSignature} size="small" />
                <span className="anb-muted">نمایش مهر و امضا روی چاپ</span>
              </Space>
              <div className="anb-muted" style={{ fontSize: 11, marginTop: 8 }}>
                تصویر مهر و امضا را در «تنظیمات → مهر و امضا» بارگذاری کنید.
              </div>
              <Form.Item name="note" label="توضیحات" style={{ marginTop: 10, marginBottom: 0 }}>
                <Input.TextArea rows={2} placeholder="یادداشت روی پیش فاکتور" />
              </Form.Item>
            </Card>
          </Col>
        </Row>
      </Form>

      <ProductPickerModal open={picker} onClose={() => setPicker(false)} onAdd={addPicked} defaultTaxRate={taxRate} />
      <ProformaPreview open={preview} proformaId={pfId} onClose={() => setPreview(false)} />
    </div>
  );
}
