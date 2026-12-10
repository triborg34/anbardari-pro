'use client';

// سازگاری antd v5 با React 19؛ باید پیش از هر استفاده‌ای از antd ایمپورت شود
import '@ant-design/v5-patch-for-react-19';

import React from 'react';
import { ConfigProvider, App as AntApp } from 'antd';
import faIR from 'antd/locale/fa_IR';

export default function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ConfigProvider
      direction="rtl"
      locale={faIR}
      theme={{
        token: {
          colorPrimary: '#2563eb',
          borderRadius: 8,
          fontFamily: "Vazirmatn, 'Segoe UI', Tahoma, sans-serif",
          colorBgLayout: '#f5f7fb',
          colorBorderSecondary: '#eef1f6',
          fontSize: 13,
        },
        components: {
          Layout: { headerBg: '#ffffff', siderBg: '#0f172a', bodyBg: '#f5f7fb' },
          Menu: { darkItemBg: '#0f172a', darkSubMenuItemBg: '#0b1220', darkItemSelectedBg: '#2563eb' },
          Table: { headerBg: '#f8fafc', headerColor: '#334155' },
          Card: { paddingLG: 16 },
        },
      }}
    >
      <AntApp>{children}</AntApp>
    </ConfigProvider>
  );
}
