'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Button, Card, Input, Select, Space, Table, Tag, Tooltip, message } from 'antd';
import { FileExcelOutlined, FilterOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import { apiGet, downloadUrl } from '@/lib/client';
import { faNum, formatDateTime } from '@/lib/format';
import { usePageState, useScrollRestore } from '@/lib/pageState';

type Row = {
  id: number;
  created_at: string;
  username: string | null;
  action: string;
  module: string;
  detail: string;
};

type Options = {
  users: { username: string; count: number }[];
  modules: { key: string; label: string; count: number }[];
  actions: { action: string; count: number }[];
  totals: { total: number; today: number };
};

/** رنگ برچسب «عملیات» بر اساس نوع کار، برای خوانایی سریع لاگ */
function actionColor(action: string) {
  if (/حذف/.test(action)) return 'red';
  if (/ایجاد|درج|ساخت/.test(action)) return 'green';
  if (/ویرایش|تغییر/.test(action)) return 'blue';
  if (/بازیابی/.test(action)) return 'orange';
  if (/ورود/.test(action)) return 'cyan';
  if (/خروج/.test(action)) return 'default';
  return 'purple';
}

export default function AuditPage() {
  const [msg, ctx] = message.useMessage();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [opts, setOpts] = useState<Options | null>(null);
  const [from, setFrom] = usePageState<string>('audit:from', '');
  const [to, setTo] = usePageState<string>('audit:to', '');
  const [username, setUsername] = usePageState<string>('audit:user', '');
  const [moduleKey, setModuleKey] = usePageState<string>('audit:module', '');
  const [q, setQ] = usePageState<string>('audit:q', '');
  useScrollRestore('audit');

  const query = useCallback(
    (extra: Record<string, string> = {}) => {
      const sp = new URLSearchParams({ key: 'audit', ...extra });
      if (from) sp.set('from', from);
      if (to) sp.set('to', to);
      if (username) sp.set('username', username);
      if (moduleKey) sp.set('module', moduleKey);
      if (q) sp.set('q', q);
      return sp.toString();
    },
    [from, to, username, moduleKey, q]
  );

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, o] = await Promise.all([
        apiGet<any>(`/api/reports?${query()}`),
        apiGet<Options>('/api/audit/options').catch(() => null),
      ]);
      setRows(d.rows || []);
      if (o) setOpts(o);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [query]);

  // با تغییر تاریخ/کاربر/بخش، فهرست خودکار بازخوانی می‌شود
  // (کادر جستجو با Enter یا دکمهٔ «اعمال فیلتر» اعمال می‌شود)
  const filterSig = `${from}|${to}|${username}|${moduleKey}`;
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filterSig]);

  function exportExcel() {
    downloadUrl(`/api/reports/export?${query()}`);
  }

  function clearFilters() {
    setFrom('');
    setTo('');
    setUsername('');
    setModuleKey('');
    setQ('');
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>لاگ تغییرات کاربران</h2>
          <div className="anb-muted">
            همهٔ درج، ویرایش، حذف، اسناد، پیش‌فاکتور، تنظیمات، پشتیبان‌گیری و ورود/خروج کاربران
            {opts ? (
              <span>
                {' '}
                — مجموع {faNum(opts.totals.total)} رکورد، امروز {faNum(opts.totals.today)} رکورد
              </span>
            ) : null}
          </div>
        </div>
        <Space>
          <Button icon={<FileExcelOutlined />} onClick={exportExcel}>Excel</Button>
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>بازخوانی</Button>
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap size={8}>
          <span className="anb-muted">از تاریخ</span>
          <JalaliDate value={from} onChange={setFrom} />
          <span className="anb-muted">تا تاریخ</span>
          <JalaliDate value={to} onChange={setTo} />

          <span className="anb-muted">کاربر</span>
          <Select
            allowClear
            showSearch
            placeholder="همهٔ کاربران"
            style={{ width: 170 }}
            value={username || undefined}
            onChange={(v) => setUsername(v || '')}
            options={(opts?.users || []).map((u) => ({
              value: u.username,
              label: `${u.username} (${faNum(u.count)})`,
            }))}
          />

          <span className="anb-muted">بخش</span>
          <Select
            allowClear
            showSearch
            placeholder="همهٔ بخش‌ها"
            style={{ width: 190 }}
            value={moduleKey || undefined}
            onChange={(v) => setModuleKey(v || '')}
            options={(opts?.modules || []).map((m) => ({
              value: m.key,
              label: `${m.label} (${faNum(m.count)})`,
            }))}
          />

          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="کاربر، عملیات یا جزئیات"
            style={{ width: 220 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={load}
          />

          <Button type="primary" icon={<FilterOutlined />} onClick={load} loading={loading}>
            اعمال فیلتر
          </Button>
          <Button type="text" onClick={clearFilters}>پاک کردن فیلترها</Button>
        </Space>
      </Card>

      <Card size="small" className="anb-card">
        <Table
          size="small"
          rowKey="id"
          loading={loading}
          dataSource={rows}
          pagination={{ pageSize: 30, showSizeChanger: false, showTotal: (t) => `${faNum(t)} ردیف` }}
          columns={[
            { title: '#', dataIndex: 'id', width: 70, render: (v: any) => faNum(v) },
            {
              title: 'زمان',
              dataIndex: 'created_at',
              width: 180,
              render: (v: string) => <span style={{ fontVariantNumeric: 'tabular-nums' }}>{formatDateTime(v)}</span>,
            },
            {
              title: 'کاربر',
              dataIndex: 'username',
              width: 140,
              render: (v: string) => (v ? <Tag color="blue">{v}</Tag> : <span className="anb-muted">—</span>),
            },
            {
              title: 'عملیات',
              dataIndex: 'action',
              width: 190,
              render: (v: string) => <Tag color={actionColor(v)}>{v}</Tag>,
            },
            { title: 'بخش', dataIndex: 'module', width: 160 },
            {
              title: 'جزئیات',
              dataIndex: 'detail',
              render: (v: string) => (
                <Tooltip title={v}>
                  <span style={{ wordBreak: 'break-word' }}>{v}</span>
                </Tooltip>
              ),
            },
          ]}
        />
        <div className="anb-muted" style={{ marginTop: 8, fontSize: 12 }}>
          برای پایداری سرور، حداکثر ۲۰۰۰ رکورد آخر نمایش داده می‌شود؛ برای آرشیو کامل از «Excel» استفاده کنید
          (با همان فیلترها).
        </div>
      </Card>
    </div>
  );
}
