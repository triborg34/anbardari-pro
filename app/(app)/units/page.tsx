'use client';

import React from 'react';
import EntityPage from '@/components/EntityPage';

export default function UnitsPage() {
  return (
    <EntityPage
      entity="units"
      title="واحدهای اندازه‌گیری"
      subtitle="واحدهایی مانند عدد، کیلوگرم، بسته و متر برای کالاها"
      columns={[{ title: 'نام واحد', dataIndex: 'name', sorter: true }]}
      fields={[{ name: 'name', label: 'نام واحد', required: true, span: 2 }]}
    />
  );
}
