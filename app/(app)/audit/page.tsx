'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { Button, Card, Input, Space, Table, Tag, message } from 'antd';
import { FileExcelOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import { apiGet, downloadUrl } from '@/lib/client';
import { faNum } from '@/lib/format';

export default function AuditPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [from, setFrom] = usePageState<string>('audit:from', '');
  const [to, setTo] = usePageState<string>('audit:to', '');
  const [q, setQ] = usePageState<string>('audit:q', '');
  useScrollRestore('audit');
  const [msg, ctx] = message.useMessage();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams({ key: 'audit' });
      if (from) sp.set('from', from);
      if (to) sp.set('to', to);
      if (q) sp.set('q', q);
      const d = await apiGet<any>(`/api/reports?${sp.toString()}`);
      setRows(d.rows || []);
    } catch (e: any) { msg.error(e.message); } finally { setLoading(false); }
  }, [from, to, q]);

  useEffect(() => { load(); }, [load]);

  function exportExcel() {
    const sp = new URLSearchParams({ key: 'audit' });
    if (from) sp.set('from', from);
    if (to) sp.set('to', to);
    if (q) sp.set('q', q);
    downloadUrl(`/api/reports/export?${sp.toString()}`);
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>تاریخچه عملیات کاربران</h2>
          <div className="anb-muted">گزارش کامل همه درج و ویرایش‌های انجام‌شده توسط کاربران</div>
        </div>
        <Space>
          <Button icon={<FileExcelOutlined />} onClick={exportExcel}>Excel</Button>
          <Button icon={<ReloadOutlined />} onClick={load}>بازخوانی</Button>
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap>
          <span className="anb-muted">از تاریخ</span>
          <JalaliDate value={from} onChange={setFrom} />
          <span className="anb-muted">تا تاریخ</span>
          <JalaliDate value={to} onChange={setTo} />
          <Input allowClear prefix={<SearchOutlined />} placeholder="کاربر یا جزئیات" style={{ width: 220 }} value={q}
            onChange={(e) => setQ(e.target.value)} onPressEnter={load} />
        </Space>
      </Card>

      <Table
        size="small"
        rowKey="id"
        loading={loading}
        dataSource={rows}
        pagination={{ pageSize: 30, showTotal: (t) => `${t} ردیف` }}
        columns={[
          { title: '#', dataIndex: 'id', width: 70, render: (v: any) => faNum(v) },
          { title: 'زمان', dataIndex: 'created_at', width: 170, render: (v: string) => String(v).replace('T', ' ').slice(0, 19) },
          { title: 'کاربر', dataIndex: 'username', width: 130, render: (v: string) => <Tag color="blue">{v}</Tag> },
          { title: 'عملیات', dataIndex: 'action', width: 160 },
          { title: 'بخش', dataIndex: 'module', width: 130 },
          { title: 'جزئیات', dataIndex: 'detail' },
        ]}
      />
    </div>
  );
}
