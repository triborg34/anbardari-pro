'use client';

import React, { useState } from 'react';
import { Button, Card, Form, Input, Typography, Alert, Space, Divider } from 'antd';
import { LockOutlined, UserOutlined, InboxOutlined } from '@ant-design/icons';
import { useRouter } from 'next/navigation';

const { Title, Text } = Typography;

export default function LoginPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg,#eff6ff 0%,#f8fafc 45%,#eef2ff 100%)',
        padding: 20,
      }}
    >
      <Card style={{ width: 400, boxShadow: '0 20px 60px rgba(15,23,42,.12)', borderRadius: 16 }} variant="borderless">
        <div style={{ textAlign: 'center', marginBottom: 18 }}>
          <div
            style={{
              width: 56, height: 56, borderRadius: 16, background: '#2563eb', color: '#fff',
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 26, marginBottom: 10,
            }}
          >
            <InboxOutlined />
          </div>
          <Title level={3} style={{ margin: 0 }}>سامانه انبارداری حرفه‌ای</Title>
          <Text type="secondary">برای ورود، نام کاربری و رمز عبور خود را وارد کنید</Text>
        </div>

        {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}

        <Form layout="vertical" onFinish={onFinish} initialValues={{ username: '', password: '' }}>
          <Form.Item name="username" label="نام کاربری" rules={[{ required: true, message: 'نام کاربری را وارد کنید' }]}>
            <Input size="large" prefix={<UserOutlined />} placeholder="admin" autoFocus autoComplete="username" />
          </Form.Item>
          <Form.Item name="password" label="رمز عبور" rules={[{ required: true, message: 'رمز عبور را وارد کنید' }]}>
            <Input.Password size="large" prefix={<LockOutlined />} placeholder="••••••" autoComplete="current-password" />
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
            این نرم‌افزار تحت شبکه اجرا می‌شود؛ از هر رایانه در شبکه با آدرس سرور قابل دسترسی است.
          </Text>
        </Space>
      </Card>
    </div>
  );
}
