'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Input, InputNumber, Modal, Select, Space, Table, Tag, Typography } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { useLookups } from '@/lib/lookupsClient';
import { normalizeText, searchTerms } from '@/lib/search';
import { faNum, money } from '@/lib/format';

const { Text } = Typography;

export type PickedItem = {
  product_id?: number | null;
  code?: string;
  name: string;
  description?: string;
  unit_name?: string;
  qty: number;
  price: number;
};

/**
 * انتخاب کالا برای پیش فاکتور:
 *  - جستجو در نام / کد / بارکد / سریال / شرح کالا (چند کلمه‌ای)
 *  - یا انتخاب با گروه و زیرگروه
 */
export default function ProductPickerModal({
  open,
  onClose,
  onAdd,
  defaultTaxRate,
}: {
  open: boolean;
  onClose: () => void;
  onAdd: (items: PickedItem[]) => void;
  defaultTaxRate?: number;
}) {
  const lookups = useLookups();
  const [q, setQ] = useState('');
  const [groupId, setGroupId] = useState<number | undefined>();
  const [subgroupId, setSubgroupId] = useState<number | undefined>();
  const [qtys, setQtys] = useState<Record<number, number>>({});
  const [selected, setSelected] = useState<number[]>([]);

  useEffect(() => {
    if (!open) {
      setSelected([]);
      setQ('');
    }
  }, [open]);

  const groups = lookups.product_groups || [];
  const subgroups = (lookups.subgroups || []).filter((s: any) => !groupId || s.group_id === groupId);

  const rows = useMemo(() => {
    const terms = searchTerms(q);
    return (lookups.products || []).filter((p: any) => {
      if (groupId && p.group_id !== groupId) return false;
      if (subgroupId && p.subgroup_id !== subgroupId) return false;
      if (!terms.length) return true;
      const hay = normalizeText(
        `${p.name || ''} ${p.code || ''} ${p.barcode || ''} ${p.serial || ''} ${p.description || ''} ${p.subgroup_name || ''} ${p.group_name || ''}`
      );
      return terms.every((t) => hay.includes(t));
    });
  }, [lookups.products, q, groupId, subgroupId]);

  const toItem = (p: any): PickedItem => ({
    product_id: p.id,
    code: p.code || '',
    name: p.name,
    description: p.description || '',
    unit_name: p.unit_name || '',
    qty: Number(qtys[p.id] || 1),
    price: Number(p.price || 0),
  });

  function addSelected() {
    if (!selected.length) return;
    onAdd(selected.map((id) => toItem(rows.find((r: any) => r.id === id) || lookups.products.find((x: any) => x.id === id))));
    setSelected([]);
    onClose();
  }

  function addOne(p: any) {
    onAdd([toItem(p)]);
    onClose();
  }

  const columns = [
    {
      title: 'کالا',
      dataIndex: 'name',
      render: (_: any, r: any) => (
        <div style={{ minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{r.name}</div>
          {r.description ? (
            <Text type="secondary" style={{ fontSize: 11 }} ellipsis={{ tooltip: r.description }}>
              {r.description}
            </Text>
          ) : null}
          {r.group_name ? <Tag style={{ fontSize: 10, marginInlineStart: 4 }}>{r.group_name}{(r.subgroup_name ? ' / ' + r.subgroup_name : '')}</Tag> : null}
        </div>
      ),
    },
    { title: 'کد', dataIndex: 'code', width: 90 },
    { title: 'واحد', dataIndex: 'unit_name', width: 70 },
    {
      title: 'قیمت',
      dataIndex: 'price',
      width: 100,
      render: (v: any) => <span style={{ fontSize: 11.5 }}>{faNum(money(v))}</span>,
    },
    {
      title: 'مقدار',
      key: 'qty',
      width: 92,
      render: (_: any, r: any) => (
        <InputNumber
          size="small"
          min={0.001}
          step={1}
          style={{ width: '100%' }}
          value={qtys[r.id] ?? 1}
          onChange={(v) => setQtys((prev) => ({ ...prev, [r.id]: Number(v) || 1 }))}
        />
      ),
    },
    {
      title: '',
      key: 'add',
      width: 48,
      render: (_: any, r: any) => (
        <Button size="small" type="text" icon={<PlusOutlined />} onClick={() => addOne(r)} title="افزودن به پیش فاکتور" />
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onCancel={onClose}
      title="افزودن کالا به پیش فاکتور"
      width={900}
      destroyOnHidden
      footer={
        <Space>
          <Button onClick={onClose}>بستن</Button>
          <Button type="primary" icon={<PlusOutlined />} disabled={!selected.length} onClick={addSelected}>
            افزودن انتخاب‌شده‌ها ({faNum(selected.length)})
          </Button>
        </Space>
      }
    >
      <Space wrap style={{ marginBottom: 10 }}>
        <Input
          allowClear
          autoFocus
          prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
          placeholder="جستجو در نام، کد، بارکد یا شرح کالا… (مثلاً «کیس بزرگ»)"
          style={{ width: 330 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="گروه کالا"
          style={{ width: 170 }}
          value={groupId}
          onChange={(v) => {
            setGroupId(v);
            setSubgroupId(undefined);
          }}
          options={groups.map((g: any) => ({ value: g.id, label: g.name }))}
        />
        <Select
          allowClear
          showSearch
          optionFilterProp="label"
          placeholder="زیرگروه"
          style={{ width: 170 }}
          value={subgroupId}
          onChange={setSubgroupId}
          options={subgroups.map((s: any) => ({ value: s.id, label: s.name }))}
        />
        <Tag color="blue" style={{ marginInlineStart: 4 }}>
          {faNum(rows.length)} کالا
        </Tag>
      </Space>

      <Table
        size="small"
        rowKey="id"
        dataSource={rows}
        columns={columns as any}
        pagination={{ pageSize: 8, showSizeChanger: false }}
        rowSelection={{ selectedRowKeys: selected, onChange: (keys) => setSelected(keys as number[]) }}
        locale={{ emptyText: 'کالایی با این مشخصات پیدا نشد' }}
        onRow={(r: any) => ({
          onDoubleClick: () => addOne(r),
        })}
      />
      <Text type="secondary" style={{ fontSize: 11 }}>
        برای افزودن سریع، روی ردیف دوبار کلیک کنید. جمع‌های فاکتور در صفحه ویرایش قابل تغییر است.
      </Text>
    </Modal>
  );
}
