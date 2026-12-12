'use client';

import React, { useEffect, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { useRouter } from 'next/navigation';
import { Button, Card, Input, Popconfirm, Select, Space, Table, Tag, Tooltip, message } from 'antd';
import {
  DeleteOutlined, EditOutlined, FileExcelOutlined, FilePdfOutlined, PlusOutlined, PrinterOutlined, ReloadOutlined, SearchOutlined,
} from '@ant-design/icons';
import ProformaPreview from '@/components/ProformaPreview';
import { apiGet, apiSend } from '@/lib/client';
import { PROFORMA_STATUS, PROFORMA_STATUS_OPTIONS } from '@/lib/proformaMath';
import { faNum, formatJalali, money } from '@/lib/format';

export default function ProformasPage() {
  const router = useRouter();
  const [rows, setRows] = useState<any[]>([]);
  const [q, setQ] = usePageState<string>('proformas:q', '');
  const [status, setStatus] = usePageState<string | undefined>('proformas:status', undefined);
  useScrollRestore('proformas');
  const [loading, setLoading] = useState(false);
  const [previewId, setPreviewId] = useState<number | null>(null);
  const [msg, ctx] = message.useMessage();

  async function load() {
    setLoading(true);
    try {
      const sp = new URLSearchParams();
      if (q.trim()) sp.set('q', q.trim());
      if (status) sp.set('status', status);
      const d = await apiGet<{ rows: any[] }>(`/api/proformas?${sp.toString()}`);
      setRows(d.rows || []);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function download(id: number, kind: 'pdf' | 'xlsx') {
    try {
      const res = await fetch(`/api/proformas/${id}/export?format=${kind}`);
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        msg.warning(d.error || 'خطا در خروجی');
        if (kind === 'pdf') setPreviewId(id);
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proforma-${id}.${kind}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  async function remove(id: number) {
    try {
      await apiSend(`/api/proformas/${id}`, 'DELETE');
      msg.success('پیش فاکتور حذف شد');
      load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  const columns: any[] = [
    { title: 'شماره', dataIndex: 'number', width: 110, render: (v: any) => <b>{v}</b> },
    { title: 'تاریخ', dataIndex: 'date', width: 100, render: (v: any) => formatJalali(v) },
    {
      title: 'خریدار',
      dataIndex: 'buyer_name',
      render: (_: any, r: any) => r.buyer_name || r.person_name || '—',
    },
    { title: 'ردیف‌ها', dataIndex: 'item_count', width: 80, render: (v: any) => faNum(v) },
    {
      title: 'مبلغ قابل پرداخت',
      dataIndex: 'total',
      width: 150,
      render: (v: any) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{faNum(money(v))}</span>,
    },
    {
      title: 'وضعیت',
      dataIndex: 'status',
      width: 110,
      render: (v: any) => {
        const s = PROFORMA_STATUS[v as keyof typeof PROFORMA_STATUS];
        return <Tag color={s?.color || 'default'}>{s?.label || v}</Tag>;
      },
    },
    {
      title: '',
      key: 'ops',
      width: 190,
      render: (_: any, r: any) => (
        <Space size={0}>
          <Tooltip title="ویرایش">
            <Button size="small" type="text" icon={<EditOutlined />} onClick={() => router.push(`/proformas/${r.id}`)} />
          </Tooltip>
          <Tooltip title="پیش‌نمایش / چاپ">
            <Button size="small" type="text" icon={<PrinterOutlined />} onClick={() => setPreviewId(r.id)} />
          </Tooltip>
          <Tooltip title="دانلود PDF">
            <Button size="small" type="text" icon={<FilePdfOutlined />} onClick={() => download(r.id, 'pdf')} />
          </Tooltip>
          <Tooltip title="خروجی اکسل">
            <Button size="small" type="text" icon={<FileExcelOutlined />} onClick={() => download(r.id, 'xlsx')} />
          </Tooltip>
          <Popconfirm title="حذف شود؟" okText="حذف" cancelText="انصراف" onConfirm={() => remove(r.id)}>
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
          <h2>پیش فاکتورها</h2>
          <div className="anb-muted">ساخت پیش فاکتور فروش، چاپ، خروجی PDF و اکسل</div>
        </div>
        <Space wrap>
          <Input
            allowClear
            prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
            placeholder="جستجو: شماره، خریدار، کالا یا شرح کالا…"
            style={{ width: 300 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={load}
          />
          <Select
            allowClear
            placeholder="وضعیت"
            style={{ width: 130 }}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setTimeout(load, 0);
            }}
            options={PROFORMA_STATUS_OPTIONS}
          />
          <Button icon={<ReloadOutlined />} onClick={load}>بازخوانی</Button>
          <Button type="primary" icon={<PlusOutlined />} onClick={() => router.push('/proformas/new')}>
            پیش فاکتور جدید
          </Button>
        </Space>
      </div>

      <Card size="small" className="anb-card" styles={{ body: { padding: 0 } }}>
        <Table
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          columns={columns}
          pagination={{ pageSize: 20, showSizeChanger: false }}
          onRow={(r: any) => ({ onDoubleClick: () => router.push(`/proformas/${r.id}`) })}
          locale={{ emptyText: 'پیش فاکتوری ثبت نشده است' }}
        />
      </Card>

      <ProformaPreview open={!!previewId} proformaId={previewId} onClose={() => setPreviewId(null)} />
    </div>
  );
}
