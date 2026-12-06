'use client';

import React from 'react';
import { Tag } from 'antd';
import EntityPage from '@/components/EntityPage';

export default function WarehousesPage() {
  return (
    <EntityPage
      entity="warehouses"
      title="انبارها"
      subtitle="انبارها را تعریف، ویرایش و در صورت نیاز غیرفعال کنید (انبار غیرفعال در اسناد جدید نمایش داده نمی‌شود)"
      columns={[
        { title: 'نام انبار', dataIndex: 'name', sorter: true },
        { title: 'کد', dataIndex: 'code', width: 100 },
        { title: 'آدرس', dataIndex: 'address' },
        { title: 'تلفن', dataIndex: 'phone', width: 130 },
        {
          title: 'وضعیت',
          dataIndex: 'active',
          width: 110,
          render: (v: any) => (v ? <Tag color="green">فعال</Tag> : <Tag color="red">غیرفعال</Tag>),
        },
      ]}
      fields={[
        { name: 'name', label: 'نام انبار', required: true },
        { name: 'code', label: 'کد انبار' },
        { name: 'phone', label: 'تلفن' },
        { name: 'address', label: 'آدرس' },
        { name: 'active', label: 'فعال', type: 'switch', span: 2 },
      ]}
    />
  );
}
