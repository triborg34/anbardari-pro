'use client';

import React, { useState } from 'react';
import { Button, Modal, Upload, Space, Typography, message, Alert } from 'antd';
import { UploadOutlined, FileExcelOutlined, DownloadOutlined } from '@ant-design/icons';

const { Text } = Typography;

export default function ExcelImportButton({
  entity,
  title,
  headers,
  sample,
  onDone,
  size = 'middle',
}: {
  entity: 'persons' | 'products' | 'receipt' | 'issue';
  title: string;
  headers: string[];
  sample: any[];
  onDone?: () => void;
  size?: 'small' | 'middle';
}) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<any[]>([]);
  const [fileName, setFileName] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, ctx] = message.useMessage();

  async function parse(file: File) {
    try {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });
      if (!json.length) {
        msg.warning('فایل خالی است');
        return;
      }
      setRows(json);
      setFileName(file.name);
    } catch (e: any) {
      msg.error('خواندن فایل ناموفق بود: ' + e.message);
    }
  }

  async function submit() {
    setBusy(true);
    try {
      const res = await fetch('/api/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ entity, rows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'خطا');
      msg.success(`${data.added} رکورد وارد شد`);
      setOpen(false);
      setRows([]);
      onDone?.();
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setBusy(false);
    }
  }

  function template() {
    const head = headers.join(',');
    const body = sample.map((s) => headers.map((h) => s[h] ?? '').join(',')).join('\n');
    const blob = new Blob(['\ufeff' + head + '\n' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `template-${entity}.csv`;
    a.click();
  }

  return (
    <>
      {ctx}
      <Button size={size} icon={<FileExcelOutlined />} onClick={() => setOpen(true)}>
        ورود از اکسل
      </Button>
      <Modal
        open={open}
        title={title}
        onCancel={() => setOpen(false)}
        onOk={submit}
        okText={rows.length ? `ورود ${rows.length} ردیف` : 'ورود'}
        cancelText="انصراف"
        confirmLoading={busy}
        okButtonProps={{ disabled: !rows.length }}
        width={640}
      >
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="ستون‌های مورد انتظار"
          description={<Text style={{ fontSize: 12 }}>{headers.join(' | ')}</Text>}
        />
        <Upload.Dragger
          accept=".xlsx,.xls,.csv"
          beforeUpload={(file) => {
            parse(file as File);
            return false;
          }}
          maxCount={1}
          showUploadList={false}
        >
          <p className="ant-upload-drag-icon"><UploadOutlined /></p>
          <p className="ant-upload-text">فایل اکسل را اینجا رها کنید یا کلیک کنید</p>
          <p className="ant-upload-hint">پسوندهای xlsx، xls و csv پشتیبانی می‌شوند</p>
        </Upload.Dragger>

        <Space style={{ marginTop: 12 }}>
          <Button size="small" icon={<DownloadOutlined />} onClick={template}>دانلود قالب نمونه</Button>
          {fileName && <Text type="success">{fileName} — {rows.length} ردیف آماده ورود</Text>}
        </Space>

        {rows.length > 0 && (
          <div style={{ marginTop: 12, maxHeight: 160, overflow: 'auto', fontSize: 12, border: '1px solid #eee', borderRadius: 6, padding: 8 }}>
            {rows.slice(0, 5).map((r, i) => (
              <div key={i}>{headers.map((h) => `${h}: ${r[h] ?? ''}`).join(' — ')}</div>
            ))}
            {rows.length > 5 && <div className="anb-muted">… و {rows.length - 5} ردیف دیگر</div>}
          </div>
        )}
      </Modal>
    </>
  );
}
