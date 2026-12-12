'use client';

import React, { useEffect, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { useRouter, useSearchParams } from 'next/navigation';
import { Button, Card, Empty, Input, Space, Spin, Switch, Table, Tag, Tooltip, message } from 'antd';
import { ArrowRightOutlined, EyeOutlined, PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { apiGet } from '@/lib/client';
import { addToCart } from '@/lib/proformaCart';
import { useCan } from '@/lib/perm';
import { faNum, money } from '@/lib/format';

export default function SearchResultsPage() {
  const router = useRouter();
  const sp = useSearchParams();
  const [msg, ctx] = message.useMessage();
  const canProforma = useCan('proformas');

  const qParam = sp.get('q') || '';
  const [q, setQ] = useState(qParam);
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [inStock, setInStock] = usePageState<boolean>('search:inStock', false);
  useScrollRestore('search');

  async function run(term: string, stockOnly = inStock) {
    if (!term.trim()) {
      setRows([]);
      return;
    }
    setLoading(true);
    try {
      const d = await apiGet<{ rows: any[] }>(
        `/api/search/products?q=${encodeURIComponent(term.trim())}${stockOnly ? '&in_stock=1' : ''}`
      );
      setRows(d.rows || []);
    } catch (e: any) {
      msg.error(e.message || 'خطا در جستجو');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setQ(qParam);
    run(qParam);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qParam]);

  function submit(term: string) {
    const t = term.trim();
    if (!t) return;
    // آدرس را به‌روز می‌کند تا لینک قابل اشتراک باشد
    router.replace(`/search?q=${encodeURIComponent(t)}`);
    run(t);
  }

  function addOne(r: any) {
    addToCart([
      {
        product_id: r.id,
        code: r.code || '',
        name: r.name,
        description: r.description || '',
        unit_name: r.unit_name || '',
        qty: 1,
        price: Number(r.has_price) === 1 ? Number(r.price) || 0 : 0,
      },
    ]);
    msg.success(`«${r.name}» به سبد پیش‌فاکتور اضافه شد`);
  }

  function addAll() {
    if (!rows.length) return;
    addToCart(
      rows.map((r) => ({
        product_id: r.id,
        code: r.code || '',
        name: r.name,
        description: r.description || '',
        unit_name: r.unit_name || '',
        qty: 1,
        price: Number(r.has_price) === 1 ? Number(r.price) || 0 : 0,
      }))
    );
    msg.success(`${faNum(rows.length)} کالا به سبد پیش‌فاکتور اضافه شد`);
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>نتایج جستجوی کالا</h2>
          <div className="anb-muted">
            {qParam ? (
              <>
                جستجو برای «<b>{qParam}</b>» — {faNum(rows.length)} کالا یافت شد
              </>
            ) : (
              'عبارت جستجو را وارد کنید'
            )}
          </div>
        </div>
        <Space wrap>
          <Button icon={<ArrowRightOutlined />} onClick={() => router.push('/products')}>
            کالاها و گروه‌ها
          </Button>
          {canProforma ? (
            <Button icon={<PlusOutlined />} disabled={!rows.length} onClick={addAll}>
              همه به پیش‌فاکتور
            </Button>
          ) : null}
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 10 }}>
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="نام، کد، بارکد، سریال یا شرح کالا…"
            style={{ width: 380 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={() => submit(q)}
          />
          <Button type="primary" icon={<SearchOutlined />} onClick={() => submit(q)}>
            جستجو
          </Button>
          <Button icon={<ReloadOutlined />} onClick={() => run(qParam)}>
            بازخوانی
          </Button>
          <Space size={6}>
            <Switch
              size="small"
              checked={inStock}
              onChange={(v) => {
                setInStock(v);
                run(q, v);
              }}
            />
            <span className="anb-muted">فقط کالاهای موجود</span>
          </Space>
        </Space>
      </Card>

      <Card size="small" className="anb-card" styles={{ body: { padding: 0 } }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <Spin />
          </div>
        ) : (
          <Table
            size="small"
            rowKey="id"
            dataSource={rows}
            pagination={{ pageSize: 25, showSizeChanger: false }}
            locale={{
              emptyText: (
                <Empty
                  image={Empty.PRESENTED_IMAGE_SIMPLE}
                  description={qParam ? 'کالایی با این عبارت یافت نشد' : 'عبارتی برای جستجو وارد کنید'}
                />
              ),
            }}
            onRow={(r: any) => ({ onDoubleClick: () => router.push(`/products/${r.id}`) })}
            columns={[
              {
                title: 'نام کالا',
                dataIndex: 'name',
                render: (v: any, r: any) => (
                  <a onClick={() => router.push(`/products/${r.id}`)} style={{ fontWeight: 600 }}>
                    {v}
                  </a>
                ),
              },
              { title: 'کد', dataIndex: 'code', width: 110, render: (v: any) => v || '—' },
              { title: 'بارکد', dataIndex: 'barcode', width: 130, render: (v: any) => v || '—' },
              {
                title: 'گروه / زیرگروه',
                width: 190,
                render: (_: any, r: any) => [r.group_name, r.subgroup_name].filter(Boolean).join(' / ') || '—',
              },
              { title: 'واحد', dataIndex: 'unit_name', width: 80, render: (v: any) => v || '—' },
              {
                title: 'موجودی',
                dataIndex: 'stock',
                width: 90,
                sorter: (a: any, b: any) => (Number(a.stock) || 0) - (Number(b.stock) || 0),
                render: (v: any) => <Tag color={Number(v) > 0 ? 'green' : 'default'}>{faNum(v || 0)}</Tag>,
              },
              {
                title: 'قیمت',
                dataIndex: 'price',
                width: 120,
                render: (v: any, r: any) =>
                  Number(r.has_price) === 1 ? faNum(money(v)) : <span className="anb-muted">—</span>,
              },
              {
                title: 'وضعیت',
                dataIndex: 'active',
                width: 90,
                render: (v: any) => (Number(v) === 0 ? <Tag color="red">غیرفعال</Tag> : <Tag color="green">فعال</Tag>),
              },
              {
                title: '',
                width: 90,
                render: (_: any, r: any) => (
                  <Space size={0}>
                    <Tooltip title="جزئیات کالا">
                      <Button size="small" type="text" icon={<EyeOutlined />} onClick={() => router.push(`/products/${r.id}`)} />
                    </Tooltip>
                    {canProforma ? (
                      <Tooltip title="افزودن به پیش‌فاکتور">
                        <Button size="small" type="text" icon={<PlusOutlined />} onClick={() => addOne(r)} />
                      </Tooltip>
                    ) : null}
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>

      <div className="anb-muted" style={{ fontSize: 12, marginTop: 8 }}>
        نکته: روی هر ردیف دوبار کلیک کنید تا صفحهٔ جزئیات آن کالا باز شود.
      </div>
    </div>
  );
}
