'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Card, Col, Row, Table, Tag, Progress, Spin, Space, Button } from 'antd';
import {
  TeamOutlined, AppstoreOutlined, ShopOutlined, InboxOutlined, ExportOutlined, WarningOutlined,
} from '@ant-design/icons';
import { apiGet } from '@/lib/client';
import { faNum, formatJalali, money, num } from '@/lib/format';
import { DOC_TYPES } from '@/lib/docsClient';
import { moduleLabel } from '@/lib/modules';

export default function DashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiGet('/api/dashboard').then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) return <div style={{ padding: 60, textAlign: 'center' }}><Spin size="large" /></div>;
  if (!data) return null;

  const c = data.counts || {};
  const stats = [
    { label: 'اشخاص', value: c.persons, icon: <TeamOutlined />, color: '#2563eb', href: '/persons' },
    { label: 'کالاها', value: c.products, icon: <AppstoreOutlined />, color: '#0d9488', href: '/products' },
    { label: 'انبارها', value: c.warehouses, icon: <ShopOutlined />, color: '#7c3aed', href: '/warehouses' },
    { label: 'رسیدهای ورود', value: c.receipts, icon: <InboxOutlined />, color: '#16a34a', href: '/documents/receipt' },
    { label: 'حواله‌های خروج', value: c.issues, icon: <ExportOutlined />, color: '#dc2626', href: '/documents/issue' },
    { label: 'مجموع موجودی', value: c.totalStock, icon: <WarningOutlined />, color: '#f59e0b', href: '/stock' },
  ];

  return (
    <div>
      <div className="anb-page-title">
        <div>
          <h2>داشبورد مدیریت انبار</h2>
          <div className="anb-muted">نمای کلی وضعیت انبار، موجودی‌ها و آخرین اسناد</div>
        </div>
        <Space>
          <Link href="/documents/receipt"><Button type="primary" icon={<InboxOutlined />}>ثبت ورود کالا</Button></Link>
          <Link href="/documents/issue"><Button icon={<ExportOutlined />}>ثبت خروج کالا</Button></Link>
        </Space>
      </div>

      <Row gutter={[12, 12]}>
        {stats.map((s) => (
          <Col xs={12} md={8} xl={4} key={s.label}>
            <Link href={s.href}>
              <div className="anb-stat clickable">
                <div className="label">{s.label}</div>
                <div className="value" style={{ color: s.color }}>
                  <Space size={6}>
                    {s.icon}
                    {s.label === 'مجموع موجودی' ? money(s.value) : faNum(s.value || 0)}
                  </Space>
                </div>
              </div>
            </Link>
          </Col>
        ))}
      </Row>

      <Row gutter={[12, 12]} style={{ marginTop: 12 }}>
        <Col xs={24} lg={14}>
          <Card title="آخرین اسناد" size="small" className="anb-card" styles={{ body: { padding: 0 } }}>
            <Table
              size="small"
              pagination={false}
              rowKey="id"
              dataSource={data.recent || []}
              columns={[
                {
                  title: 'نوع',
                  dataIndex: 'type',
                  render: (t: string) => <Tag color="blue">{DOC_TYPES[t]?.label || t}</Tag>,
                },
                { title: 'شماره', dataIndex: 'number' },
                { title: 'تاریخ', dataIndex: 'date', render: (d: string) => formatJalali(d) },
                { title: 'شخص', dataIndex: 'person_name' },
                {
                  title: 'انبار',
                  key: 'wh',
                  render: (_: any, r: any) =>
                    r.warehouse_name || r.warehouse2_name || r.product_warehouse_name || '—',
                },
              ]}
              locale={{ emptyText: 'سندی ثبت نشده است' }}
            />
          </Card>
        </Col>
        <Col xs={24} lg={10}>
          <Card title="کالاهای زیر حداقل موجودی" size="small" className="anb-card">
            {(data.lowStock || []).length === 0 && <div className="anb-muted">همه کالاها در حد مطلوب هستند.</div>}
            {(data.lowStock || []).map((r: any) => (
              <div key={`${r.product_id}-${r.warehouse_id}`} style={{ marginBottom: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>{r.product_name} <span className="anb-muted">({r.warehouse_name})</span></span>
                  <span>{faNum(r.stock)} / {faNum(r.min_qty)}</span>
                </div>
                <Progress
                  percent={Math.min(100, Math.round((Number(r.stock) / Math.max(1, Number(r.min_qty))) * 100))}
                  status="exception"
                  showInfo={false}
                  size="small"
                />
              </div>
            ))}
          </Card>
          <Card title="فعالیت ۳۰ روز گذشته" size="small" className="anb-card" style={{ marginTop: 12 }}>
            {(data.byModule || []).map((m: any) => (
              <div key={m.module} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, padding: '3px 0' }}>
                <span>{moduleLabel(m.module)}</span>
                <b>{faNum(m.c)}</b>
              </div>
            ))}
          </Card>
        </Col>
      </Row>

      {data.canManage && (
        <Row gutter={[12, 12]} style={{ marginTop: 12 }}>
          <Col span={24}>
            <Card
              size="small"
              className="anb-card"
              title="خلاصه همه انبارها (نمای مدیریت)"
              extra={<Link href="/manager"><Button size="small" type="primary">گزارش کامل و جستجو</Button></Link>}
              styles={{ body: { padding: 0 } }}
            >
              <Table
                size="small"
                rowKey="warehouse_id"
                pagination={false}
                dataSource={data.warehouses || []}
                locale={{ emptyText: 'انباری تعریف نشده است' }}
                columns={[
                  { title: 'انبار', dataIndex: 'warehouse_name' },
                  { title: 'اقلام کالا', dataIndex: 'product_count', width: 110, render: (v: any) => faNum(v) },
                  { title: 'مجموع موجودی', dataIndex: 'total_qty', width: 140, render: (v: any) => <b>{faNum(num(v))}</b> },
                  {
                    title: 'زیر حداقل', dataIndex: 'low_count', width: 110,
                    render: (v: any) => (Number(v) ? <Tag color="red">{faNum(v)}</Tag> : <Tag color="green">۰</Tag>),
                  },
                  { title: 'ناموجود', dataIndex: 'zero_count', width: 110, render: (v: any) => faNum(v) },
                  {
                    title: '',
                    key: 'go',
                    width: 90,
                    render: (_: any, r: any) => (
                      <Link href={`/manager/?warehouse=${r.warehouse_id}`}>
                        <Button size="small" type="link">مشاهده</Button>
                      </Link>
                    ),
                  },
                ]}
              />
            </Card>
          </Col>
        </Row>
      )}
    </div>
  );
}
