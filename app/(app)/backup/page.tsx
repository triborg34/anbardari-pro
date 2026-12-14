'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Button, Card, Empty, Input, Popconfirm, Space, Table, Tabs, Tag, Tooltip, Upload, message,
} from 'antd';
import {
  CloudDownloadOutlined, CloudUploadOutlined, DatabaseOutlined, DeleteOutlined,
  HistoryOutlined, InboxOutlined, ReloadOutlined, SaveOutlined, SwapOutlined, WarningOutlined,
} from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import { apiGet, apiSend, downloadUrl } from '@/lib/client';
import { faNum, formatJalali } from '@/lib/format';
import { usePageState, useScrollRestore } from '@/lib/pageState';

type BackupRow = {
  file: string;
  size: number;
  created_at: string;
  kind: string;
  user: string;
};

const KIND_LABEL: Record<string, string> = {
  manual: 'دستی',
  auto: 'خودکار',
  upload: 'بارگذاری‌شده',
  before_restore: 'قبل از بازیابی',
  safety: 'ایمن',
};

function sizeText(bytes: number) {
  const n = Number(bytes || 0);
  if (n >= 1024 * 1024) return `${faNum((n / (1024 * 1024)).toFixed(1))} مگابایت`;
  if (n >= 1024) return `${faNum((n / 1024).toFixed(1))} کیلوبایت`;
  return `${faNum(n)} بایت`;
}

export default function BackupPage() {
  const [msg, ctx] = message.useMessage();
  const [rows, setRows] = useState<BackupRow[]>([]);
  const [dir, setDir] = useState('');
  const [totalSize, setTotalSize] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState('');
  const [label, setLabel] = useState('');
  const [fiscalEnd, setFiscalEnd] = useState('');
  const [clearLevel, setClearLevel] = useState<1 | 2 | 3>(1);
  const [tab, setTab] = usePageState<string>('backup:tab', 'list');
  const [picked, setPicked] = usePageState<string>('backup:picked', '');
  useScrollRestore('backup');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiGet<{ rows: BackupRow[]; totalSize: number; dir: string }>('/api/backup');
      setRows(d.rows || []);
      setTotalSize(Number(d.totalSize || 0));
      setDir(d.dir || '');
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pickedRow = useMemo(() => rows.find((r) => r.file === picked), [rows, picked]);

  async function createBackup() {
    setBusy('create');
    try {
      const r = await apiSend<{ file: string }>('/api/backup', 'POST', { action: 'create', label });
      msg.success(`نسخهٔ پشتیبان ساخته شد: ${r.file}`);
      setLabel('');
      await load();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy('');
    }
  }

  async function remove(file: string) {
    setBusy('delete:' + file);
    try {
      await apiSend('/api/backup', 'POST', { action: 'delete', file });
      msg.success('نسخهٔ پشتیبان حذف شد');
      if (picked === file) setPicked('');
      await load();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy('');
    }
  }

  async function restore() {
    if (!picked) return;
    setBusy('restore');
    try {
      const r = await apiSend<{ restored: string; safety: string }>('/api/backup', 'POST', {
        action: 'restore',
        file: picked,
      });
      msg.success(`بازیابی انجام شد: ${r.restored}`);
      setPicked('');
      await load();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy('');
    }
  }

  async function upload(file: File) {
    setBusy('upload');
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/backup', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any).error || 'خطا در بارگذاری فایل');
      msg.success(`فایل بارگذاری شد: ${(data as any).file}`);
      await load();
      setPicked(String((data as any).file || ''));
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy('');
    }
  }

  async function maintenance(action: string, extra: Record<string, any> = {}, text = 'انجام شد') {
    setBusy(action);
    try {
      await apiSend('/api/maintenance', 'POST', { action, ...extra });
      msg.success(text);
      await load();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy('');
    }
  }

  const fileCell = (v: string) => (
    <Space size={6}>
      <DatabaseOutlined style={{ color: 'var(--anb-muted)' }} />
      <span style={{ wordBreak: 'break-all' }}>{v}</span>
    </Space>
  );

  const kindCell = (v: string) => (
    <Tag color={v === 'auto' ? 'blue' : v === 'before_restore' ? 'orange' : v === 'upload' ? 'purple' : 'default'}>
      {KIND_LABEL[v] || v}
    </Tag>
  );

  /* ───────────── تب ۱: نسخه‌های پشتیبان ───────────── */
  const listColumns = [
    { title: 'فایل', dataIndex: 'file', render: fileCell },
    { title: 'نوع', dataIndex: 'kind', width: 120, render: kindCell },
    { title: 'حجم', dataIndex: 'size', width: 130, align: 'left' as const, render: (v: number) => sizeText(v) },
    {
      title: 'تاریخ ساخت',
      dataIndex: 'created_at',
      width: 190,
      render: (v: string) => (v ? formatJalali(v) : '—'),
    },
    { title: 'کاربر', dataIndex: 'user', width: 110, render: (v: string) => v || '—' },
    {
      title: 'عملیات',
      width: 220,
      render: (_: any, r: BackupRow) => (
        <Space size={4}>
          <Tooltip title="دانلود">
            <Button
              size="small"
              icon={<CloudDownloadOutlined />}
              onClick={() => downloadUrl(`/api/backup?download=${encodeURIComponent(r.file)}`)}
            />
          </Tooltip>
          <Tooltip title="انتخاب برای بازیابی">
            <Button
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => {
                setPicked(r.file);
                setTab('restore');
              }}
            />
          </Tooltip>
          <Popconfirm
            title="حذف این فایل پشتیبان؟"
            okText="حذف"
            cancelText="انصراف"
            okButtonProps={{ danger: true }}
            onConfirm={() => remove(r.file)}
          >
            <Tooltip title="حذف">
              <Button size="small" danger icon={<DeleteOutlined />} loading={busy === 'delete:' + r.file} />
            </Tooltip>
          </Popconfirm>
        </Space>
      ),
    },
  ];

  /* ───────────── تب ۲: بازیابی ───────────── */
  const pickColumns = [
    {
      title: 'انتخاب',
      width: 70,
      render: (_: any, r: BackupRow) => (
        <Tag color={picked === r.file ? 'blue' : 'default'}>{picked === r.file ? 'انتخاب‌شده' : '—'}</Tag>
      ),
    },
    { title: 'فایل', dataIndex: 'file', render: fileCell },
    { title: 'نوع', dataIndex: 'kind', width: 120, render: kindCell },
    { title: 'حجم', dataIndex: 'size', width: 130, align: 'left' as const, render: (v: number) => sizeText(v) },
    {
      title: 'تاریخ ساخت',
      dataIndex: 'created_at',
      width: 190,
      render: (v: string) => (v ? formatJalali(v) : '—'),
    },
  ];

  const restoreTab = (
    <div>
      <Alert
        type="warning"
        showIcon
        icon={<WarningOutlined />}
        style={{ marginBottom: 12 }}
        message="بازیابی، اطلاعات فعلی را با محتوای نسخهٔ انتخابی جایگزین می‌کند"
        description="پیش از بازیابی به‌صورت خودکار یک نسخهٔ ایمن با برچسب «قبل از بازیابی» ساخته می‌شود؛ اگر پشیمان شدید، همان نسخه را بازیابی کنید."
      />

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Space wrap size={10} align="center">
          <span>
            نسخهٔ انتخاب‌شده:{' '}
            {pickedRow ? (
              <b style={{ wordBreak: 'break-all' }}>{pickedRow.file}</b>
            ) : (
              <span className="anb-muted">از جدول پایین یک نسخه انتخاب کنید</span>
            )}
          </span>
          <Popconfirm
            title="بازیابی نسخهٔ انتخاب‌شده؟"
            description={
              pickedRow
                ? `اطلاعات فعلی با «${pickedRow.file}» جایگزین می‌شود. یک نسخهٔ ایمن هم ساخته می‌شود.`
                : ''
            }
            okText="بازیابی کن"
            cancelText="انصراف"
            okButtonProps={{ danger: true }}
            disabled={!picked}
            onConfirm={restore}
          >
            <Button type="primary" danger icon={<HistoryOutlined />} disabled={!picked} loading={busy === 'restore'}>
              بازیابی نسخهٔ انتخاب‌شده
            </Button>
          </Popconfirm>
          {picked ? (
            <Button type="text" onClick={() => setPicked('')}>
              لغو انتخاب
            </Button>
          ) : null}
        </Space>
        <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--anb-border)' }}>
          <Space wrap size={10}>
            <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
              بازخوانی فهرست
            </Button>
            <Upload showUploadList={false} accept=".zip" beforeUpload={(f) => { upload(f as File); return false; }}>
              <Button icon={<CloudUploadOutlined />} loading={busy === 'upload'}>
                بارگذاری فایل زیپ از کامپیوتر
              </Button>
            </Upload>
            <span className="anb-muted" style={{ fontSize: 12 }}>
              فایل زیپ نسخه‌ای که قبلاً دانلود کرده‌اید را اینجا بارگذاری و بعد بازیابی کنید.
            </span>
          </Space>
        </div>
      </Card>

      <Card size="small" className="anb-card">
        <Table
          size="small"
          rowKey="file"
          loading={loading}
          dataSource={rows}
          columns={pickColumns as any}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          rowSelection={{
            type: 'radio',
            selectedRowKeys: picked ? [picked] : [],
            onChange: (keys) => setPicked(String(keys[0] || '')),
          }}
          onRow={(r) => ({ onClick: () => setPicked(r.file), style: { cursor: 'pointer' } })}
          locale={{ emptyText: <Empty description="نسخه‌ای برای بازیابی موجود نیست" /> }}
        />
      </Card>
    </div>
  );

  /* ───────────── تب ۳: نگهداری ───────────── */
  const maintenanceTab = (
    <Card size="small" className="anb-card" title="نگهداری پایگاه داده">
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        message="این عملیات روی داده‌های واقعی انجام می‌شود"
        description="پیش از «سال مالی جدید» یا «پاک کردن اطلاعات» حتماً یک نسخهٔ پشتیبان بسازید."
      />
      <Space wrap size={10} align="start">
        <Popconfirm
          title="بهینه‌سازی پایگاه داده (VACUUM)؟"
          okText="اجرا"
          cancelText="انصراف"
          onConfirm={() => maintenance('optimize', {}, 'بهینه‌سازی انجام شد')}
        >
          <Button icon={<SwapOutlined />} loading={busy === 'optimize'}>
            بهینه‌سازی (VACUUM)
          </Button>
        </Popconfirm>

        <Space size={6} wrap>
          <span className="anb-muted">پایان سال مالی تا</span>
          <JalaliDate value={fiscalEnd} onChange={setFiscalEnd} />
          <Popconfirm
            title="سال مالی جدید؟"
            description="موجودی همهٔ انبارها تا این تاریخ به «موجودی اولیه» منتقل و اسناد قبلی پاک می‌شوند."
            okText="اجرا"
            cancelText="انصراف"
            okButtonProps={{ danger: true }}
            disabled={!fiscalEnd}
            onConfirm={() => maintenance('new_fiscal_year', { end_date: fiscalEnd }, 'سال مالی جدید ثبت شد')}
          >
            <Button danger icon={<CloudUploadOutlined />} disabled={!fiscalEnd} loading={busy === 'new_fiscal_year'}>
              سال مالی جدید
            </Button>
          </Popconfirm>
        </Space>

        <Space size={6} wrap>
          <Space.Compact>
            {([1, 2, 3] as const).map((l) => (
              <Button key={l} size="small" type={clearLevel === l ? 'primary' : 'default'} onClick={() => setClearLevel(l)}>
                {l === 1 ? 'انبارگردانی' : l === 2 ? '+ کالاها' : 'همه'}
              </Button>
            ))}
          </Space.Compact>
          <Popconfirm
            title="پاک کردن اطلاعات؟"
            description={
              clearLevel === 1
                ? 'همهٔ اسناد و گردش‌های انبار پاک می‌شوند (تعاریف و کالاها می‌مانند).'
                : clearLevel === 2
                  ? 'اسناد + کالاها + گروه‌ها + فرمول‌ها + ردیف‌های انبار پاک می‌شوند.'
                  : 'همهٔ اطلاعات (کالاها، اشخاص، انبارها، واحدها، اسناد و کاربران به‌جز مدیر اصلی) پاک می‌شود.'
            }
            okText="پاک کن"
            cancelText="انصراف"
            okButtonProps={{ danger: true }}
            onConfirm={() => maintenance('clear', { level: clearLevel }, 'اطلاعات پاک شد')}
          >
            <Button danger loading={busy === 'clear'}>
              پاک کردن اطلاعات — سطح {faNum(clearLevel)}
            </Button>
          </Popconfirm>
        </Space>
      </Space>
    </Card>
  );

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>پشتیبان‌گیری و نگهداری</h2>
          <div className="anb-muted">
            ساخت، دانلود و حذف نسخه‌های پشتیبان، بازیابی نسخه‌ها و ابزارهای نگهداری پایگاه داده
          </div>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load} loading={loading}>
            بازخوانی
          </Button>
        </Space>
      </div>

      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          {
            key: 'list',
            label: (
              <Space size={6}>
                <InboxOutlined />
                <span>نسخه‌های پشتیبان</span>
                <Tag color="default">{faNum(rows.length)}</Tag>
              </Space>
            ),
            children: (
              <div>
                <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
                  <Space wrap size={10}>
                    <Input
                      placeholder="برچسب نسخهٔ پشتیبان (اختیاری) — مثلاً پایان‌ماه"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                      style={{ width: 320 }}
                      onPressEnter={createBackup}
                    />
                    <Button type="primary" icon={<SaveOutlined />} onClick={createBackup} loading={busy === 'create'}>
                      ساخت نسخهٔ پشتیبان
                    </Button>
                    <span className="anb-muted">
                      مجموع {faNum(rows.length)} نسخه — {sizeText(totalSize)}
                    </span>
                  </Space>
                  {dir ? (
                    <div className="anb-muted" style={{ marginTop: 8, fontSize: 12, wordBreak: 'break-all' }}>
                      محل نگهداری فایل‌ها روی سرور: <code>{dir}</code>
                    </div>
                  ) : null}
                </Card>

                <Card size="small" className="anb-card">
                  <Table
                    size="small"
                    rowKey="file"
                    loading={loading}
                    dataSource={rows}
                    columns={listColumns as any}
                    pagination={{ pageSize: 20, showSizeChanger: false }}
                    locale={{ emptyText: <Empty description="هنوز نسخهٔ پشتیبانی ساخته نشده است" /> }}
                  />
                </Card>
              </div>
            ),
          },
          {
            key: 'restore',
            label: (
              <Space size={6}>
                <HistoryOutlined />
                <span>بازیابی</span>
              </Space>
            ),
            children: restoreTab,
          },
          {
            key: 'maint',
            label: (
              <Space size={6}>
                <DatabaseOutlined />
                <span>نگهداری</span>
              </Space>
            ),
            children: maintenanceTab,
          },
        ]}
      />
    </div>
  );
}
