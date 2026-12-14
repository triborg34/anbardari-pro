'use client';

import React, { useEffect, useState } from 'react';
import { useTabTitle } from '@/components/TabBar';
import { useParams, useRouter } from 'next/navigation';
import {
  Alert, Button, Card, Col, Descriptions, Divider, Empty, Row, Space, Spin, Statistic, Table, Tag, message,
} from 'antd';
import { ArrowRightOutlined, EditOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import BarcodeView from '@/components/BarcodeView';
import { apiGet } from '@/lib/client';
import { addToCart } from '@/lib/proformaCart';
import { useCan } from '@/lib/perm';
import { faNum, formatJalali, money } from '@/lib/format';

const DOC_LABELS: Record<string, string> = {
  receipt: 'ورود کالا',
  issue: 'خروج کالا',
  return_in: 'برگشت از ورود',
  return_out: 'برگشت از خروج',
  transfer: 'انتقال بین انبارها',
  production: 'تولید کالا',
  decomposition: 'تجزیه کالا',
  purchase_request: 'درخواست خرید',
};

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [msg, ctx] = message.useMessage();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<any>(null);
  useTabTitle(data?.product?.name ? `کالا: ${data.product.name}` : null);
  const canProforma = useCan('proformas');

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const d = await apiGet<any>(`/api/products/${params.id}`);
        if (alive) setData(d);
      } catch (e: any) {
        msg.error(e.message || 'خطا در دریافت جزئیات کالا');
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <Spin />
      </div>
    );
  }

  if (!data?.product) {
    return (
      <div style={{ padding: 40 }}>
        {ctx}
        <Empty description="کالا یافت نشد" />
        <div style={{ textAlign: 'center', marginTop: 12 }}>
          <Button icon={<ArrowRightOutlined />} onClick={() => router.push('/products')}>
            بازگشت به کالاها
          </Button>
        </div>
      </div>
    );
  }

  const p = data.product;
  const hasPrice = Number(p.has_price) === 1;
  const pathText = [p.group_name, ...(data.path || [])].filter(Boolean).join(' ← ');
  const total = Number(data.totalStock) || 0;
  const minTotal = (data.stock || []).reduce((s: number, r: any) => s + (Number(r.min_qty) || 0), 0);
  const belowMin = minTotal > 0 && total < minTotal;

  function addToProforma() {
    addToCart([
      {
        product_id: p.id,
        code: p.code || '',
        name: p.name,
        description: p.description || '',
        unit_name: p.unit_name || '',
        qty: 1,
        price: hasPrice ? Number(p.price) || 0 : 0,
      },
    ]);
    msg.success(`«${p.name}» به سبد پیش‌فاکتور اضافه شد`);
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>
            {p.name}{' '}
            {Number(p.active) === 0 ? <Tag color="red">غیرفعال</Tag> : <Tag color="green">فعال</Tag>}
            {belowMin ? <Tag color="orange">زیر حداقل موجودی</Tag> : null}
          </h2>
          <div className="anb-muted">{pathText || 'بدون گروه'} — شناسهٔ کالا: {faNum(p.id)}</div>
        </div>
        <Space wrap>
          <Button icon={<ArrowRightOutlined />} onClick={() => router.push('/products')}>
            فهرست کالاها
          </Button>
          {canProforma ? (
            <Button icon={<ShoppingCartOutlined />} onClick={addToProforma}>
              افزودن به پیش‌فاکتور
            </Button>
          ) : null}
          <Button icon={<EditOutlined />} onClick={() => router.push('/products')}>
            ویرایش در فهرست
          </Button>
        </Space>
      </div>

      <Row gutter={[10, 10]}>
        <Col xs={12} md={6}>
          <Card size="small" className="anb-card">
            <Statistic title="موجودی کل" value={total} formatter={(v) => faNum(v)} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="anb-card">
            <Statistic
              title="قیمت"
              value={hasPrice ? Number(p.price) || 0 : 0}
              formatter={(v) => (hasPrice ? faNum(money(v)) : '—')}
            />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="anb-card">
            <Statistic title="تعداد انبارها" value={(data.stock || []).filter((r: any) => Number(r.on_hand) !== 0).length} formatter={(v) => faNum(v)} />
          </Card>
        </Col>
        <Col xs={12} md={6}>
          <Card size="small" className="anb-card">
            <Statistic title="گردش‌های ثبت‌شده" value={(data.movements || []).length} formatter={(v) => faNum(v)} />
          </Card>
        </Col>
      </Row>

      <Card size="small" className="anb-card" title="مشخصات کالا" style={{ marginTop: 10 }}>
        <Descriptions bordered size="small" column={{ xs: 1, md: 2, lg: 3 }}>
          <Descriptions.Item label="نام کالا">{p.name}</Descriptions.Item>
          <Descriptions.Item label="کد کالا">{p.code || '—'}</Descriptions.Item>
          <Descriptions.Item label="بارکد">{p.barcode || '—'}</Descriptions.Item>
          <Descriptions.Item label="واحد">{p.unit_name || '—'}</Descriptions.Item>
          <Descriptions.Item label="گروه">{p.group_name || '—'}</Descriptions.Item>
          <Descriptions.Item label="زیرگروه">{p.subgroup_name || '—'}</Descriptions.Item>
          <Descriptions.Item label="قیمت">
            {hasPrice ? <b>{faNum(money(p.price))} ریال</b> : <span className="anb-muted">بدون قیمت</span>}
          </Descriptions.Item>
          <Descriptions.Item label="موجودی کل">
            <Tag color={total > 0 ? 'green' : 'default'}>{faNum(total)}</Tag>
          </Descriptions.Item>
          <Descriptions.Item label="شرح فنی / سریال">
            <div style={{ whiteSpace: 'pre-wrap' }}>{p.serial || '—'}</div>
          </Descriptions.Item>
          <Descriptions.Item label="شرح کالا" span={3}>
            <div style={{ whiteSpace: 'pre-wrap' }}>{p.description || '—'}</div>
          </Descriptions.Item>
        </Descriptions>

        {(p.barcode || p.code) && (
          <>
            <Divider style={{ margin: '10px 0' }}>بارکد کالا</Divider>
            <div style={{ textAlign: 'center' }}>
              <BarcodeView value={p.barcode || p.code} height={54} fontSize={11} />
            </div>
          </>
        )}
      </Card>

      <Card size="small" className="anb-card" title="موجودی به تفکیک انبار" style={{ marginTop: 10 }}>
        <Table
          size="small"
          rowKey="warehouse_id"
          dataSource={data.stock || []}
          pagination={false}
          locale={{ emptyText: 'انباری تعریف نشده است' }}
          columns={[
            { title: 'انبار', dataIndex: 'warehouse_name', render: (v: any, r: any) => `${v || '—'}${r.warehouse_code ? ` (${r.warehouse_code})` : ''}` },
            { title: 'موجودی اولیه', dataIndex: 'initial_qty', width: 110, render: (v: any) => faNum(v || 0) },
            { title: 'ورود', dataIndex: 'qty_in', width: 90, render: (v: any) => faNum(v || 0) },
            { title: 'خروج', dataIndex: 'qty_out', width: 90, render: (v: any) => faNum(v || 0) },
            {
              title: 'موجودی فعلی',
              dataIndex: 'on_hand',
              width: 110,
              render: (v: any) => <Tag color={Number(v) > 0 ? 'green' : 'default'}>{faNum(v || 0)}</Tag>,
            },
            {
              // «حداکثر» به‌صورت hint کنار حداقل نمایش داده می‌شود (ستون جدا حذف شد)
              title: 'حداقل',
              dataIndex: 'min_qty',
              width: 130,
              render: (v: any, r: any) => (
                <span>
                  {faNum(v || 0)}
                  {Number(r.max_qty) > 0 ? (
                    <span className="anb-muted" style={{ fontSize: 11, marginInlineStart: 4 }}>
                      (حداکثر: {faNum(r.max_qty)})
                    </span>
                  ) : null}
                </span>
              ),
            },
            { title: 'قفسه', dataIndex: 'location', width: 110, render: (v: any) => v || '—' },
          ]}
        />
      </Card>

      <Row gutter={[10, 10]} style={{ marginTop: 10 }}>
        <Col xs={24} lg={12}>
          <Card size="small" className="anb-card" title="آخرین گردش‌های کالا">
            <Table
              size="small"
              rowKey="id"
              dataSource={data.movements || []}
              pagination={{ pageSize: 8, size: 'small' }}
              locale={{ emptyText: 'گردشی ثبت نشده است' }}
              columns={[
                { title: 'تاریخ', dataIndex: 'date', width: 96, render: (v: any) => formatJalali(v) },
                { title: 'انبار', dataIndex: 'warehouse_name', render: (v: any) => v || '—' },
                {
                  title: 'نوع',
                  width: 90,
                  render: (_: any, r: any) =>
                    Number(r.qty_in) > 0 ? <Tag color="green">ورود</Tag> : <Tag color="red">خروج</Tag>,
                },
                {
                  title: 'مقدار',
                  width: 90,
                  render: (_: any, r: any) => faNum(Number(r.qty_in) || Number(r.qty_out) || 0),
                },
                {
                  title: 'سند',
                  render: (_: any, r: any) =>
                    r.doc_type ? `${DOC_LABELS[r.doc_type] || r.doc_type} ${r.doc_number ? faNum(r.doc_number) : ''}` : '—',
                },
              ]}
            />
          </Card>
        </Col>

        <Col xs={24} lg={12}>
          <Card size="small" className="anb-card" title="اسناد مرتبط">
            <Table
              size="small"
              rowKey="id"
              dataSource={data.documents || []}
              pagination={{ pageSize: 8, size: 'small' }}
              locale={{ emptyText: 'سندی برای این کالا ثبت نشده است' }}
              columns={[
                { title: 'تاریخ', dataIndex: 'date', width: 96, render: (v: any) => formatJalali(v) },
                {
                  title: 'نوع',
                  width: 120,
                  render: (_: any, r: any) => DOC_LABELS[r.type] || r.type || '—',
                },
                { title: 'شماره', dataIndex: 'number', width: 90, render: (v: any) => faNum(v || '—') },
                { title: 'شخص', dataIndex: 'person_name', render: (v: any) => v || '—' },
                { title: 'مقدار', dataIndex: 'qty', width: 80, render: (v: any) => faNum(v || 0) },
              ]}
            />
          </Card>
        </Col>
      </Row>

      {(data.inFormulas || []).length > 0 && (
        <Card size="small" className="anb-card" title="فرمول‌های مرتبط" style={{ marginTop: 10 }}>
          <Table
            size="small"
            rowKey={(r: any) => `${r.id}-${r.role}`}
            dataSource={data.inFormulas}
            pagination={false}
            columns={[
              { title: 'فرمول', dataIndex: 'name' },
              {
                title: 'نوع',
                dataIndex: 'type',
                width: 120,
                render: (v: any) => (v === 'production' ? 'تولید' : v === 'decomposition' ? 'تجزیه' : v),
              },
              {
                title: 'نقش این کالا',
                dataIndex: 'role',
                width: 140,
                render: (v: any) => (v === 'output' ? <Tag color="blue">محصول اصلی</Tag> : <Tag>جزء تشکیل‌دهنده</Tag>),
              },
              { title: 'مقدار', dataIndex: 'item_qty', width: 90, render: (v: any) => faNum(v || 0) },
            ]}
          />
        </Card>
      )}

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 10, fontSize: 12 }}
        message="برای تغییر مشخصات، ویرایش را از فهرست کالاها انجام دهید؛ برای دیدن موجودی لحظه‌ای، صفحه «کالاهای انبار» را ببینید."
      />
    </div>
  );
}
