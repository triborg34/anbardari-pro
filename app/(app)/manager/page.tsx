'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Badge, Button, Card, Col, Drawer, Empty, Input, Row, Select, Space, Spin, Statistic, Switch, Table, Tag,
  Tooltip, message,
} from 'antd';
import {
  AppstoreOutlined, DatabaseOutlined, FileExcelOutlined, HistoryOutlined, ReloadOutlined, SearchOutlined,
  ShopOutlined, WarningOutlined, FundOutlined, ShoppingCartOutlined,
} from '@ant-design/icons';
import { apiGet } from '@/lib/client';
import { addToCart } from '@/lib/proformaCart';
import { useCan } from '@/lib/perm';
import { useLookups } from '@/lib/lookupsClient';
import { faNum, formatJalali, num } from '@/lib/format';
import { DOC_TYPES } from '@/lib/docsClient';

export default function ManagerPage() {
  const lookups = useLookups();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [warehouseId, setWarehouseId] = useState<number | undefined>();
  const [groupId, setGroupId] = useState<number | undefined>();
  const [subgroupId, setSubgroupId] = useState<number | undefined>();
  const [lowOnly, setLowOnly] = useState(false);
  const [hideZero, setHideZero] = useState(false);
  const [cardex, setCardex] = useState<{ open: boolean; row?: any; rows: any[]; loading: boolean }>({
    open: false, rows: [], loading: false,
  });
  const [msg, ctx] = message.useMessage();
  const canProforma = useCan('proformas');

  /** افزودن کالای این انبار به سبد پیش فاکتور */
  function addRowToProforma(r: any) {
    addToCart([
      {
        product_id: r.product_id,
        code: r.product_code || '',
        name: r.product_name,
        unit_name: r.unit_name || '',
        qty: 1,
        price: 0,
      },
    ]);
    msg.success(`«${r.product_name}» به سبد پیش فاکتور اضافه شد`);
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q) sp.set('q', q);
      if (warehouseId) sp.set('warehouse_id', String(warehouseId));
      if (groupId) sp.set('group_id', String(groupId));
      if (subgroupId) sp.set('subgroup_id', String(subgroupId));
      if (lowOnly) sp.set('low', '1');
      if (hideZero) sp.set('hide_zero', '1');
      const d = await apiGet<any>(`/api/manager?${sp.toString()}`);
      setData(d);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [q, warehouseId, groupId, subgroupId, lowOnly, hideZero]);

  useEffect(() => { load(); }, [load]);

  // خواندن پارامترهای آدرس (از داشبورد یا جستجوی سراسری)
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    const qp = sp.get('q');
    const wp = sp.get('warehouse');
    if (qp) setQ(qp);
    if (wp) setWarehouseId(Number(wp));
  }, []);

  async function openCardex(row: any) {
    setCardex({ open: true, row, rows: [], loading: true });
    try {
      const sp = new URLSearchParams({ key: 'cardex', product_id: String(row.product_id), warehouse_id: String(row.warehouse_id) });
      const d = await apiGet<any>(`/api/reports?${sp.toString()}`);
      setCardex({ open: true, row, rows: d.rows || [], loading: false });
    } catch (e: any) {
      msg.error(e.message);
      setCardex((s) => ({ ...s, loading: false }));
    }
  }

  const rows = data?.rows || [];
  const kpis = data?.kpis || {};

  const totals = useMemo(
    () => ({
      stock: rows.reduce((s: number, r: any) => s + Number(r.stock || 0), 0),
      initial: rows.reduce((s: number, r: any) => s + Number(r.initial_qty || 0), 0),
      in: rows.reduce((s: number, r: any) => s + Number(r.total_in || 0), 0),
      out: rows.reduce((s: number, r: any) => s + Number(r.total_out || 0), 0),
    }),
    [rows]
  );

  function exportCsv() {
    const head = ['انبار', 'گروه', 'زیرگروه', 'کد کالا', 'کالا', 'واحد', 'موجودی اولیه', 'ورودی', 'خروجی', 'موجودی', 'حداقل', 'حداکثر', 'قفسه'];
    const body = rows
      .map((r: any) =>
        [r.warehouse_name, r.group_name, r.subgroup_name, r.product_code, r.product_name, r.unit_name,
          r.initial_qty, r.total_in, r.total_out, r.stock, r.min_qty, r.max_qty, r.location]
          .map((x) => `"${String(x ?? '').replace(/"/g, '""')}"`).join(',')
      )
      .join('\n');
    const blob = new Blob(['\ufeff' + head.join(',') + '\n' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `manager-stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>نمای مدیریت — همه انبارها</h2>
          <div className="anb-muted">
            دید کامل مدیر روی موجودی همه انبارها با جستجو، فیلتر کالا/گروه، هشدار حداقل موجودی و کاردکس هر ردیف
          </div>
        </div>
        <Space>
          <Button icon={<FileExcelOutlined />} onClick={exportCsv} disabled={!rows.length}>Excel</Button>
          <Button icon={<ReloadOutlined />} onClick={() => { setQ(''); setWarehouseId(undefined); setGroupId(undefined); setSubgroupId(undefined); setLowOnly(false); setHideZero(false); }}>
            بازخوانی
          </Button>
          <Button type="primary" icon={<SearchOutlined />} onClick={load}>اعمال جستجو</Button>
        </Space>
      </div>

      <Row gutter={[12, 12]}>
        {[
          { label: 'انبارها', value: kpis.warehouses, icon: <ShopOutlined />, color: '#7c3aed' },
          { label: 'کالاهای دارای موجودی', value: kpis.products, icon: <AppstoreOutlined />, color: '#2563eb' },
          { label: 'مجموع موجودی', value: kpis.total_qty, icon: <DatabaseOutlined />, color: '#0d9488' },
          { label: 'زیر حداقل موجودی', value: kpis.low_count, icon: <WarningOutlined />, color: '#dc2626' },
          { label: 'ناموجود', value: kpis.zero_count, icon: <FundOutlined />, color: '#f59e0b' },
        ].map((k) => (
          <Col xs={12} md={8} xl={4} key={k.label}>
            <div className="anb-stat">
              <div className="label">{k.label}</div>
              <div className="value" style={{ color: k.color }}>
                <Space size={6}>{k.icon}{faNum(num(k.value || 0))}</Space>
              </div>
            </div>
          </Col>
        ))}
        <Col xs={12} md={8} xl={4}>
          <div className="anb-stat">
            <div className="label">ردیف‌های نمایش‌داده‌شده</div>
            <div className="value" style={{ color: '#475569' }}>{faNum(kpis.filtered_rows || 0)}</div>
          </div>
        </Col>
      </Row>

      <Card size="small" className="anb-card" style={{ margin: '12px 0' }} title="انبارها (برای فیلتر روی هر کارت کلیک کنید)">
        <Row gutter={[10, 10]}>
          {(data?.warehouses || []).map((w: any) => {
            const active = String(warehouseId) === String(w.warehouse_id);
            return (
              <Col xs={24} sm={12} lg={8} xl={6} key={w.warehouse_id}>
                <div
                  className="anb-stat clickable"
                  onClick={() => setWarehouseId(active ? undefined : w.warehouse_id)}
                  style={{
                    borderColor: active ? '#2563eb' : undefined,
                    background: active ? '#eff6ff' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <b style={{ fontSize: 13 }}>{w.warehouse_name}</b>
                    {active && <Tag color="blue">انتخاب‌شده</Tag>}
                  </div>
                  <div className="anb-muted" style={{ marginTop: 4, fontSize: 11 }}>
                    {faNum(w.product_count)} قلم کالا — ورودی {faNum(num(w.in_qty))} / خروجی {faNum(num(w.out_qty))}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
                    <span style={{ fontWeight: 700, color: '#0d9488' }}>{faNum(num(w.total_qty))}</span>
                    <Space size={4}>
                      {w.low_count > 0 && <Badge count={faNum(w.low_count)} size="small" style={{ background: '#dc2626' }} title="زیر حداقل" />}
                      {w.zero_count > 0 && <Tag color="orange">ناموجود {faNum(w.zero_count)}</Tag>}
                    </Space>
                  </div>
                </div>
              </Col>
            );
          })}
          {(data?.warehouses || []).length === 0 && <Col span={24}><Empty description="انباری یافت نشد" /></Col>}
        </Row>
      </Card>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="جستجوی نام کالا، شرح، کد یا بارکد…"
            style={{ width: 260 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={load}
          />
          <Select
            allowClear showSearch optionFilterProp="label" placeholder="انبار" style={{ width: 160 }}
            value={warehouseId} onChange={setWarehouseId}
            options={(data?.warehouses || []).map((w: any) => ({ value: w.warehouse_id, label: w.warehouse_name }))}
          />
          <Select
            allowClear showSearch optionFilterProp="label" placeholder="گروه" style={{ width: 150 }}
            value={groupId} onChange={(v) => { setGroupId(v); setSubgroupId(undefined); }}
            options={lookups.product_groups.map((g: any) => ({ value: g.id, label: g.name }))}
          />
          <Select
            allowClear showSearch optionFilterProp="label" placeholder="زیرگروه" style={{ width: 160 }}
            value={subgroupId} onChange={setSubgroupId}
            options={lookups.subgroups.filter((s: any) => !groupId || s.group_id === groupId).map((s: any) => ({ value: s.id, label: s.name }))}
          />
          <Space size={6}>
            <Switch checked={lowOnly} onChange={setLowOnly} size="small" />
            <span className="anb-muted">فقط زیر حداقل</span>
          </Space>
          <Space size={6}>
            <Switch checked={hideZero} onChange={setHideZero} size="small" />
            <span className="anb-muted">پنهان‌کردن موجودی صفر</span>
          </Space>
        </Space>
      </Card>

      <Card size="small" className="anb-card" styles={{ body: { padding: 0 } }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center' }}><Spin /></div>
        ) : (
          <Table
            size="small"
            rowKey={(r: any) => `${r.warehouse_id}-${r.product_id}`}
            dataSource={rows}
            pagination={{ pageSize: 25, showTotal: (t) => `${faNum(t)} ردیف` }}
            scroll={{ x: 'max-content' }}
            locale={{ emptyText: 'داده‌ای با این فیلترها یافت نشد' }}
            columns={[
              { title: 'انبار', dataIndex: 'warehouse_name', width: 140, sorter: (a: any, b: any) => String(a.warehouse_name).localeCompare(String(b.warehouse_name), 'fa') },
              { title: 'گروه', dataIndex: 'group_name', width: 110 },
              { title: 'زیرگروه', dataIndex: 'subgroup_name', width: 110 },
              { title: 'کد', dataIndex: 'product_code', width: 90 },
              { title: 'کالا', dataIndex: 'product_name', sorter: (a: any, b: any) => String(a.product_name).localeCompare(String(b.product_name), 'fa') },
              { title: 'بارکد', dataIndex: 'barcode', width: 120 },
              { title: 'واحد', dataIndex: 'unit_name', width: 70 },
              { title: 'اولیه', dataIndex: 'initial_qty', width: 85, render: (v: any) => faNum(num(v)) },
              { title: 'ورودی', dataIndex: 'total_in', width: 85, render: (v: any) => faNum(num(v)) },
              { title: 'خروجی', dataIndex: 'total_out', width: 85, render: (v: any) => faNum(num(v)) },
              {
                title: 'موجودی', dataIndex: 'stock', width: 100,
                sorter: (a: any, b: any) => Number(a.stock) - Number(b.stock),
                render: (v: any, r: any) => {
                  const low = Number(r.min_qty) > 0 && Number(v) < Number(r.min_qty);
                  return <Tag color={low ? 'red' : Number(v) > 0 ? 'green' : 'default'}>{faNum(num(v))}</Tag>;
                },
              },
              { title: 'حداقل', dataIndex: 'min_qty', width: 80, render: (v: any) => faNum(num(v)) },
              { title: 'قفسه', dataIndex: 'location', width: 90 },
              {
                title: 'کاردکس', key: 'cardex', width: canProforma ? 128 : 90,
                render: (_: any, r: any) => (
                  <Space size={0}>
                    <Tooltip title="گردش این کالا در این انبار">
                      <Button size="small" type="text" icon={<HistoryOutlined />} onClick={() => openCardex(r)}>مشاهده</Button>
                    </Tooltip>
                    {canProforma ? (
                      <Tooltip title="افزودن به سبد پیش فاکتور">
                        <Button size="small" type="text" icon={<ShoppingCartOutlined />} onClick={() => addRowToProforma(r)} />
                      </Tooltip>
                    ) : null}
                  </Space>
                ),
              },
            ]}
            footer={() => (
              <Space size={18} wrap>
                <b>جمع کل:</b>
                <span>اولیه: {faNum(num(totals.initial))}</span>
                <span>ورودی: {faNum(num(totals.in))}</span>
                <span>خروجی: {faNum(num(totals.out))}</span>
                <span style={{ color: '#0d9488' }}>موجودی: <b>{faNum(num(totals.stock))}</b></span>
              </Space>
            )}
          />
        )}
      </Card>

      <Card size="small" className="anb-card" style={{ marginTop: 12 }} title="آخرین گردش‌های ثبت‌شده در همه انبارها">
        <Table
          size="small"
          rowKey={(r: any, i?: number) => `${r.number}-${i}`}
          dataSource={data?.recent || []}
          pagination={false}
          locale={{ emptyText: 'گردشی ثبت نشده است' }}
          columns={[
            { title: 'نوع', dataIndex: 'type', width: 130, render: (t: string) => <Tag color="blue">{DOC_TYPES[t]?.label || t}</Tag> },
            { title: 'شماره', dataIndex: 'number', width: 110, render: (v: any) => faNum(v) },
            { title: 'تاریخ', dataIndex: 'date', width: 110, render: (v: string) => formatJalali(v) },
            { title: 'کالا', dataIndex: 'product_name' },
            { title: 'انبار', dataIndex: 'warehouse_name', width: 140 },
            { title: 'شخص', dataIndex: 'person_name', width: 140 },
            { title: 'ورود', dataIndex: 'qty_in', width: 80, render: (v: any) => (Number(v) ? faNum(num(v)) : '') },
            { title: 'خروج', dataIndex: 'qty_out', width: 80, render: (v: any) => (Number(v) ? faNum(num(v)) : '') },
            { title: 'توضیح', dataIndex: 'note', width: 160 },
          ]}
        />
      </Card>

      <Drawer
        width={760}
        open={cardex.open}
        onClose={() => setCardex({ open: false, rows: [], loading: false })}
        title={`کاردکس — ${cardex.row?.product_name || ''} / ${cardex.row?.warehouse_name || ''}`}
      >
        {cardex.loading ? (
          <div style={{ padding: 30, textAlign: 'center' }}><Spin /></div>
        ) : cardex.rows.length === 0 ? (
          <Empty description="گردشی برای این کالا در این انبار ثبت نشده است" />
        ) : (
          <>
            <div style={{ marginBottom: 10 }} className="anb-muted">
              موجودی فعلی: <b>{faNum(num(cardex.row?.stock))}</b> {cardex.row?.unit_name || ''} — حداقل: {faNum(num(cardex.row?.min_qty))}
            </div>
            <Table
              size="small"
              rowKey={(r: any, i?: number) => `${r.number}-${i}`}
              dataSource={cardex.rows}
              pagination={false}
              columns={[
                { title: 'تاریخ', dataIndex: 'date', width: 100, render: (v: string) => formatJalali(v) },
                { title: 'شماره', dataIndex: 'number', width: 100, render: (v: any) => faNum(v) },
                { title: 'نوع سند', dataIndex: 'type_label', width: 120 },
                { title: 'ورود', dataIndex: 'qty_in', width: 80, render: (v: any) => (Number(v) ? faNum(num(v)) : '') },
                { title: 'خروج', dataIndex: 'qty_out', width: 80, render: (v: any) => (Number(v) ? faNum(num(v)) : '') },
                { title: 'مانده', dataIndex: 'balance', width: 90, render: (v: any) => <b>{faNum(num(v))}</b> },
                { title: 'توضیح', dataIndex: 'note' },
              ]}
            />
          </>
        )}
      </Drawer>
    </div>
  );
}
