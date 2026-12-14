'use client';

import React, { useState } from 'react';
import { Button, Card, Checkbox, Form, Input, Typography, Alert, Space, Divider } from 'antd';
import { LockOutlined, UserOutlined, InboxOutlined, SafetyOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';
import { faNum } from '@/lib/format';

const { Title, Text } = Typography;

export type LoginBranding = {
  /** لوگوی صفحهٔ ورود (data URL)؛ خالی یعنی مثل قبل آیکن پیش‌فرض */
  logo: string;
  /** تصویر پس‌زمینهٔ blur شده (data URL) */
  bg: string;
  /** میزان بلور پس‌زمینه (px) */
  blur: number;
  /** تیرگی لایهٔ روی پس‌زمینه (۰ تا ۱) */
  overlay: number;
  title: string;
  company: string;
};

export default function LoginForm({ branding }: { branding: LoginBranding }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const { logo, bg, blur, overlay, title, company } = branding;

  async function onFinish(values: any) {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'ورود ناموفق');
        return;
      }
      router.push('/dashboard');
      router.refresh();
    } catch (e: any) {
      setError('خطا در ارتباط با سرور');
    } finally {
      setLoading(false);
    }
  }

  const hasBg = !!bg;

  return (
    <div style={{ position: 'relative', minHeight: '100vh', overflow: 'hidden' }}>
      {/* پس‌زمینه: تصویر انتخابی با بلور، یا گرادیان پیش‌فرض */}
      <div style={{ position: 'fixed', inset: 0, zIndex: 0, overflow: 'hidden' }}>
        {hasBg ? (
          <div
            style={{
              position: 'absolute',
              inset: -30, // لبه‌های اضافه تا بلور، سفیدی گوشه‌ها را نشان ندهد
              backgroundImage: `url("${bg}")`,
              backgroundSize: 'cover',
              backgroundPosition: 'center',
              filter: `blur(${blur}px)`,
            }}
          />
        ) : null}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: hasBg
              ? `linear-gradient(135deg, rgba(15,23,42,${overlay}) 0%, rgba(15,23,42,${Math.min(1, overlay + 0.18)}) 100%)`
              : 'linear-gradient(135deg,#eff6ff 0%,#f8fafc 45%,#eef2ff 100%)',
          }}
        />
      </div>

      <div
        style={{
          position: 'relative',
          zIndex: 1,
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: 20,
        }}
      >
        <Card
          style={{
            width: 400,
            boxShadow: '0 20px 60px rgba(15,23,42,.28)',
            borderRadius: 16,
            background: 'rgba(255,255,255,.97)',
            backdropFilter: 'blur(2px)',
          }}
          variant="borderless"
        >
          <div style={{ textAlign: 'center', marginBottom: 18 }}>
            <div
              style={{
                minHeight: 64,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 8,
              }}
            >
              {logo ? (
                <img
                  src={logo}
                  alt="لوگو"
                  style={{ maxHeight: 64, maxWidth: 220, objectFit: 'contain', display: 'block' }}
                />
              ) : (
                <div
                  style={{
                    width: 56, height: 56, borderRadius: 16, background: '#2563eb', color: '#fff',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 26,
                  }}
                >
                  <InboxOutlined />
                </div>
              )}
            </div>
            <Title level={3} style={{ margin: 0 }}>{title || 'سامانه انبارداری حرفه‌ای'}</Title>
            {company ? (
              <Text type="secondary" style={{ fontSize: 12 }}>{company}</Text>
            ) : null}
            <div>
              <Text type="secondary">برای ورود، نام کاربری و رمز عبور خود را وارد کنید</Text>
            </div>
          </div>

          {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}

          <Form layout="vertical" onFinish={onFinish} initialValues={{ username: '', password: '', remember: false }}>
            <Form.Item name="username" label="نام کاربری" rules={[{ required: true, message: 'نام کاربری را وارد کنید' }]}>
              <Input size="large" prefix={<UserOutlined />} placeholder="admin" autoFocus autoComplete="username" />
            </Form.Item>
            <Form.Item name="password" label="رمز عبور" rules={[{ required: true, message: 'رمز عبور را وارد کنید' }]}>
              <Input.Password size="large" prefix={<LockOutlined />} placeholder="••••••" autoComplete="current-password" />
            </Form.Item>
            <Form.Item name="remember" valuePropName="checked" style={{ marginBottom: 14 }}>
              <Checkbox>
                <Space size={4}>
                  <span>مرا به خاطر داشته باش</span>
                  <Text type="secondary" style={{ fontSize: 11 }}>
                    ({faNum(30)} روز روی این دستگاه وارد بمانید)
                  </Text>
                </Space>
              </Checkbox>
            </Form.Item>
            <Button type="primary" htmlType="submit" size="large" block loading={loading}>
              ورود به سیستم
            </Button>
          </Form>

          <Divider style={{ margin: '16px 0 10px' }} />
          <Space direction="vertical" size={2} style={{ width: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12 }}>
              کاربر پیش‌فرض: <b>admin</b> — رمز: <b>admin</b>
            </Text>
            <Text type="secondary" style={{ fontSize: 11 }}>
              <SafetyOutlined /> این نرم‌افزار تحت شبکه اجرا می‌شود؛ از هر رایانه در شبکه با آدرس سرور قابل دسترسی است.
            </Text>
          </Space>
        </Card>
      </div>
    </div>
  );
}
