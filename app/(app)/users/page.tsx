'use client';

import React from 'react';
import { Tag } from 'antd';
import EntityPage from '@/components/EntityPage';
import { MODULES } from '@/lib/modules';

const opts = MODULES.map((m) => ({ value: m.key, label: `${m.group} — ${m.label}` }));

export default function UsersPage() {
  return (
    <EntityPage
      entity="users"
      title="کاربران"
      subtitle="ایجاد، ویرایش و حذف کاربران؛ تعیین سطح دسترسی هر کاربر به بخش‌های مختلف نرم‌افزار"
      hideSearch={false}
      columns={[
        { title: 'نام کاربری', dataIndex: 'username', sorter: true, width: 150 },
        { title: 'نام و نام خانوادگی', dataIndex: 'full_name', sorter: true },
        {
          title: 'مدیر کل',
          dataIndex: 'is_admin',
          width: 100,
          render: (v: any) => (v ? <Tag color="gold">مدیر</Tag> : '—'),
        },
        {
          title: 'دسترسی‌ها',
          dataIndex: 'permissions',
          render: (v: any) => {
            if (!v) return '—';
            let arr: string[] = [];
            try { arr = JSON.parse(v); } catch { arr = []; }
            if (!arr.length) return <span className="anb-muted">بدون دسترسی</span>;
            return <span>{arr.length} بخش</span>;
          },
        },
        {
          title: 'وضعیت',
          dataIndex: 'active',
          width: 100,
          render: (v: any) => (v ? <Tag color="green">فعال</Tag> : <Tag color="red">غیرفعال</Tag>),
        },
      ]}
      fields={[
        { name: 'username', label: 'نام کاربری', required: true },
        { name: 'full_name', label: 'نام و نام خانوادگی' },
        { name: 'password', label: 'رمز عبور (در ویرایش خالی بگذارید تا تغییر نکند)', type: 'password', placeholder: '••••••' },
        { name: 'is_admin', label: 'مدیر کل سیستم', type: 'switch' },
        { name: 'active', label: 'فعال', type: 'switch' },
        { name: 'permissions', label: 'دسترسی به بخش‌ها', type: 'multi', options: opts, span: 2 },
      ]}
    />
  );
}
