'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button, Modal, Space, Spin, message } from 'antd';
import { FileExcelOutlined, FilePdfOutlined, PrinterOutlined } from '@ant-design/icons';

/**
 * پیش‌نمایش و چاپ پیش فاکتور.
 * HTML از سرور گرفته می‌شود (همان قالبی که PDF از آن ساخته می‌شود) تا خروجی چاپ/PDF یکسان باشد.
 */
export default function ProformaPreview({
  open,
  proformaId,
  onClose,
}: {
  open: boolean;
  proformaId?: number | null;
  onClose: () => void;
}) {
  const [html, setHtml] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [msg, ctx] = message.useMessage();

  useEffect(() => {
    if (!open || !proformaId) return;
    setLoading(true);
    fetch(`/api/proformas/${proformaId}/html`, { cache: 'no-store' })
      .then((r) => r.text())
      .then((t) => setHtml(t))
      .catch(() => msg.error('خطا در دریافت پیش‌نمایش'))
      .finally(() => setLoading(false));
  }, [open, proformaId]);

  function printFrame() {
    const f = frameRef.current;
    if (!f?.contentWindow) return;
    f.contentWindow.focus();
    f.contentWindow.print();
  }

  async function download(kind: 'pdf' | 'xlsx') {
    if (!proformaId) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/proformas/${proformaId}/export?format=${kind}`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        if (kind === 'pdf') {
          msg.warning(data.error || 'ساخت PDF در سرور ممکن نشد؛ از پنجره چاپ گزینه «Save as PDF» را انتخاب کنید.');
          printFrame();
        } else {
          msg.error(data.error || 'خطا در خروجی اکسل');
        }
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `proforma-${proformaId}.${kind}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (e: any) {
      msg.error(e.message || 'خطا در دانلود خروجی');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width={1100}
      destroyOnHidden
      title="پیش‌نمایش پیش فاکتور"
      footer={
        <Space>
          <Button onClick={onClose}>بستن</Button>
          <Button icon={<FileExcelOutlined />} loading={busy} onClick={() => download('xlsx')}>
            خروجی اکسل
          </Button>
          <Button icon={<FilePdfOutlined />} loading={busy} onClick={() => download('pdf')}>
            دانلود PDF
          </Button>
          <Button type="primary" icon={<PrinterOutlined />} onClick={printFrame}>
            چاپ / ذخیره PDF
          </Button>
        </Space>
      }
    >
      {ctx}
      <div style={{ height: '68vh', background: '#f1f5f9', borderRadius: 8, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        {loading ? (
          <div style={{ padding: 40, textAlign: 'center' }}>
            <Spin />
          </div>
        ) : (
          <iframe
            ref={frameRef}
            title="پیش‌فاکتور"
            srcDoc={html}
            style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
          />
        )}
      </div>
    </Modal>
  );
}
