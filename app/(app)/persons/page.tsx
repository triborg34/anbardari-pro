'use client';

import React, { useState } from 'react';
import { Button, Tag, Space, Tooltip, message } from 'antd';
import { StopOutlined, UndoOutlined } from '@ant-design/icons';
import EntityPage from '@/components/EntityPage';
import ExcelImportButton from '@/components/ExcelImportButton';
import { apiSend } from '@/lib/client';
import { invalidateLookups } from '@/lib/lookupsClient';

export default function PersonsPage() {
  const [reload, setReload] = useState(0);
  const [msg, ctx] = message.useMessage();

  async function toggleSuspend(row: any) {
    try {
      await apiSend('/api/data/persons', 'PUT', { id: row.id, suspended: row.suspended ? 0 : 1 });
      msg.success(row.suspended ? 'همکاری این شخص از سر گرفته شد' : 'همکاری این شخص قطع شد');
      invalidateLookups();
      setReload((r) => r + 1);
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  return (
    <div key={reload}>
      {ctx}
      <EntityPage
        entity="persons"
        title="اشخاص"
        subtitle="فهرست کامل اشخاص با امکان افزودن، ویرایش، حذف، قطع/وصل همکاری و ورود گروهی از اکسل"
        columns={[
          { title: 'کد', dataIndex: 'code', width: 90 },
          { title: 'نام', dataIndex: 'name', sorter: true },
          { title: 'گروه', dataIndex: 'group_name', width: 130 },
          { title: 'تلفن', dataIndex: 'phone', width: 130 },
          { title: 'موبایل', dataIndex: 'mobile', width: 130 },
          { title: 'آدرس', dataIndex: 'address' },
          {
            title: 'وضعیت',
            dataIndex: 'suspended',
            width: 120,
            render: (v: any) => (v ? <Tag color="red">قطع همکاری</Tag> : <Tag color="green">فعال</Tag>),
          },
        ]}
        fields={[
          { name: 'name', label: 'نام شخص', required: true },
          { name: 'code', label: 'کد' },
          { name: 'group_id', label: 'گروه', type: 'select', optionsFrom: 'person_groups' },
          { name: 'phone', label: 'تلفن' },
          { name: 'mobile', label: 'موبایل' },
          { name: 'national_id', label: 'کد ملی' },
          { name: 'email', label: 'ایمیل' },
          { name: 'address', label: 'آدرس', span: 2 },
          { name: 'note', label: 'توضیحات', type: 'textarea', span: 2 },
          { name: 'suspended', label: 'قطع همکاری', type: 'switch' },
        ]}
        toolbarExtra={
          <ExcelImportButton
            entity="persons"
            title="ورود گروهی اشخاص از اکسل"
            headers={['نام', 'کد', 'گروه', 'تلفن', 'موبایل', 'ایمیل', 'آدرس', 'کد ملی', 'توضیحات']}
            sample={[{ نام: 'علی رضایی', کد: '1001', گروه: 'مشتریان', تلفن: '02155555555', موبایل: '09120000000', ایمیل: '', آدرس: 'تهران', 'کد ملی': '0012345678', توضیحات: '' }]}
            onDone={() => { invalidateLookups(); setReload((r) => r + 1); }}
          />
        }
        rowActions={(row) => (
          <Space size={2}>
            <Tooltip title={row.suspended ? 'این شخص دوباره فعال می‌شود' : 'همکاری این شخص با ما قطع می‌شود'}>
              <Button
                size="small"
                type="text"
                danger={!row.suspended}
                icon={row.suspended ? <UndoOutlined /> : <StopOutlined />}
                onClick={(e) => { e.stopPropagation(); toggleSuspend(row); }}
              >
                {row.suspended ? 'وصل همکاری' : 'قطع همکاری'}
              </Button>
            </Tooltip>
          </Space>
        )}
      />
    </div>
  );
}
