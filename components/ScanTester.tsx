'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Modal, Space, Tag, Typography, message } from 'antd';
import { ScanOutlined, CheckCircleOutlined } from '@ant-design/icons';
import { useScanner } from '@/components/ScanProvider';
import { apiGet } from '@/lib/client';

const { Text, Paragraph } = Typography;

/**
 * نشانگر بارکدخوان در نوار بالا + پنجرهٔ تست.
 * بارکدخوان‌های USB (Honeywell Voyager و مشابه) مثل کیبورد کار می‌کنند؛
 * در پنجرهٔ تست، بارکد در کادر نوشته می‌شود تا از سالم بودن دستگاه مطمئن شوید.
 */
export default function ScanTester() {
  const { options } = useScanner();
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [hits, setHits] = useState<{ code: string; name: string }[]>([]);
  const [checking, setChecking] = useState(false);
  const [msg, ctx] = message.useMessage();
  const inputRef = useRef<any>(null);

  useEffect(() => {
    if (!open) return;
    setValue('');
    setHits([]);
    setTimeout(() => inputRef.current?.focus(), 80);
  }, [open]);

  async function lookup(raw: string) {
    const code = raw.trim();
    if (!code) return;
    setChecking(true);
    try {
      const d = await apiGet<{ rows: any[] }>(`/api/search/products?q=${encodeURIComponent(code)}`);
      const hit = (d.rows || []).find(
        (p: any) => p.barcode === code || p.code === code || p.serial === code || String(p.id) === code
      );
      if (hit) {
        setHits((prev) => [{ code, name: hit.name }, ...prev].slice(0, 6));
        msg.success(`${hit.name}`);
      } else {
        setHits((prev) => [{ code, name: '— کالایی با این بارکد پیدا نشد' }, ...prev].slice(0, 6));
        msg.warning('کالایی با این بارکد پیدا نشد');
      }
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setChecking(false);
      setValue('');
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }

  return (
    <>
      {ctx}
      <Tag
        color={options.enabled ? 'green' : 'default'}
        style={{ cursor: 'pointer', marginInlineEnd: 0 }}
        onClick={() => setOpen(true)}
        title="بارکدخوان USB — برای تست کلیک کنید"
      >
        <ScanOutlined /> بارکدخوان {options.enabled ? 'آماده' : 'خاموش'}
      </Tag>

      <Modal
        open={open}
        title="بارکدخوان USB"
        onCancel={() => setOpen(false)}
        footer={<Button onClick={() => setOpen(false)}>بستن</Button>}
        width={560}
      >
        <Paragraph className="anb-muted" style={{ fontSize: 12 }}>
          دستگاهی مثل <b>Honeywell Voyager XP 1250g</b> در سیستم مثل کیبورد شناسایی می‌شود؛ کافی است نشانگر
          در کادری باشد که باید پر شود و بارکد را اسکن کنید. در برنامه، اسکن در این بخش‌ها به‌صورت خودکار
          استفاده می‌شود: اقلام سند (ورود/خروج/برگشت/تولید/تجزیه)، خروج سریع، فیلد بارکد کالا و جستجوی کالاهای انبار.
        </Paragraph>

        <Space direction="vertical" style={{ width: '100%' }} size={8}>
          <Text strong>تست بارکدخوان</Text>
          <Input
            ref={inputRef}
            size="large"
            prefix={<ScanOutlined />}
            placeholder="این کادر را کلیک کنید و بارکد را اسکن کنید…"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onPressEnter={() => lookup(value)}
            allowClear
          />
          <div className="anb-muted" style={{ fontSize: 12 }}>
            تشخیص: حداقل {options.minLength} کاراکتر و فاصلهٔ کمتر از {options.maxGap} میلی‌ثانیه بین کلیدها
            (قابل تغییر در تنظیمات ← بارکدخوان). اگر بارکد در کادر نوشته شد، دستگاه درست کار می‌کند.
          </div>

          {hits.length ? (
            <div style={{ marginTop: 4 }}>
              {hits.map((h, i) => (
                <div key={`${h.code}-${i}`} style={{ fontSize: 12, display: 'flex', gap: 8, alignItems: 'center' }}>
                  <CheckCircleOutlined style={{ color: 'var(--anb-primary)' }} />
                  <Text code>{h.code}</Text>
                  <span>{h.name}</span>
                </div>
              ))}
            </div>
          ) : null}

          {checking ? <span className="anb-muted" style={{ fontSize: 12 }}>در حال بررسی…</span> : null}
        </Space>
      </Modal>
    </>
  );
}
