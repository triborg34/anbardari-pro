'use client';

import React from 'react';
import EntityPage from '@/components/EntityPage';
import { faNum } from '@/lib/format';

export default function PersonGroupsPage() {
  return (
    <EntityPage
      entity="person_groups"
      title="گروه اشخاص"
      subtitle="گروه‌ها هنگام ایجاد شخص قابل انتخاب هستند و در فرم‌ها به صورت فهرست بازشو استفاده می‌شوند"
      columns={[
        { title: 'نام گروه', dataIndex: 'name', sorter: true },
        { title: 'تعداد اشخاص', dataIndex: 'person_count', width: 130, render: (v: any) => faNum(v || 0), sorter: true },
      ]}
      fields={[{ name: 'name', label: 'نام گروه', required: true, span: 2 }]}
    />
  );
}
