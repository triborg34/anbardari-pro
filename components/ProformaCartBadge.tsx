'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge, Button, Drawer, Empty, InputNumber, Popconfirm, Space, Table, Tag, Tooltip, Typography, message } from 'antd';
import { ClearOutlined, DeleteOutlined, FileDoneOutlined, PlusOutlined, ShoppingCartOutlined } from '@ant-design/icons';
import { useProformaCart } from '@/lib/proformaCart';
import ProductPickerModal from '@/components/ProductPickerModal';
import { faNum, money } from '@/lib/format';

const { Text } = Typography;

/**
 * دکمه «سبد پیش فاکتور» در نوار بالای برنامه.
 * از هر صفحه‌ای می‌توان کالا (با جستجو یا انتخاب زیرگروه) به سبد اضافه کرد و در پایان
 * همه را یک‌جا به یک پیش فاکتور تبدیل کرد.
 */
export default function ProformaCartBadge({ canUse }: { canUse: boolean }) {
  const cart = useProformaCart();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [picker, setPicker] = useState(false);
  const [msg, ctx] = message.useMessage();

  if (!canUse) return null;

  const total = cart.lines.reduce((s, l) => s + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);

  return (
    <>
      {ctx}
      <Tooltip title="سبد پیش فاکتور">
        <Badge count={cart.count} size="small" offset={[-2, 4]}>
          <Button
            type="text"
            style={{ color: 'inherit' }}
            icon={<ShoppingCartOutlined style={{ fontSize: 17 }} />}
            onClick={() => setOpen(true)}
          />
        </Badge>
      </Tooltip>

      <Drawer
        open={open}
        onClose={() => setOpen(false)}
        width={620}
        title={
          <Space>
            <FileDoneOutlined />
            <span>سبد پیش فاکتور</span>
            <Tag color="blue">{faNum(cart.count)} ردیف</Tag>
          </Space>
        }
        extra={
          <Space>
            <Button size="small" icon={<PlusOutlined />} onClick={() => setPicker(true)}>
              افزودن کالا
            </Button>
            <Popconfirm title="سبد خالی شود؟" okText="خالی کن" cancelText="انصراف" onConfirm={cart.clear}>
              <Button size="small" icon={<ClearOutlined />} disabled={!cart.count} />
            </Popconfirm>
          </Space>
        }
      >
        {!cart.count ? (
          <Empty description="سبد خالی است؛ از دکمه «افزودن کالا» یا آیکن + در نتایج جستجو استفاده کنید" />
        ) : (
          <>
            <Table
              size="small"
              rowKey="key"
              pagination={false}
              dataSource={cart.lines}
              columns={[
                {
                  title: 'کالا',
                  dataIndex: 'name',
                  render: (_: any, r: any) => (
                    <div>
                      <div style={{ fontSize: 12.5, fontWeight: 600 }}>{r.name}</div>
                      {r.description ? (
                        <Text type="secondary" style={{ fontSize: 10.5 }}>{r.description}</Text>
                      ) : null}
                    </div>
                  ),
                },
                {
                  title: 'مقدار',
                  key: 'qty',
                  width: 82,
                  render: (_: any, r: any) => (
                    <InputNumber
                      size="small"
                      min={0.001}
                      value={r.qty}
                      style={{ width: '100%' }}
                      onChange={(v) => cart.update(r.key, { qty: Number(v) || 0 })}
                    />
                  ),
                },
                {
                  title: 'قیمت واحد',
                  key: 'price',
                  width: 110,
                  render: (_: any, r: any) => (
                    <InputNumber
                      size="small"
                      min={0}
                      value={r.price}
                      style={{ width: '100%' }}
                      onChange={(v) => cart.update(r.key, { price: Number(v) || 0 })}
                    />
                  ),
                },
                {
                  title: '',
                  key: 'del',
                  width: 40,
                  render: (_: any, r: any) => (
                    <Button size="small" type="text" danger icon={<DeleteOutlined />} onClick={() => cart.remove(r.key)} />
                  ),
                },
              ]}
            />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
              <Text type="secondary" style={{ fontSize: 12 }}>
                جمع کل ردیف‌ها: <b>{faNum(money(total))}</b> ریال
              </Text>
              <Space>
                <Button onClick={() => setOpen(false)}>بعداً</Button>
                <Button
                  type="primary"
                  onClick={() => {
                    setOpen(false);
                    router.push('/proformas/new');
                  }}
                >
                  ساخت پیش فاکتور
                </Button>
              </Space>
            </div>
          </>
        )}
      </Drawer>

      <ProductPickerModal
        open={picker}
        onClose={() => setPicker(false)}
        onAdd={(items) => {
          cart.add(items);
          msg.success(`${faNum(items.length)} کالا به سبد پیش فاکتور اضافه شد`);
        }}
      />
    </>
  );
}
