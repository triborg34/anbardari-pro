'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Button, Form, Input, InputNumber, Modal, Popconfirm, Select, Space, Switch, Table, Tooltip, Tag, message,
} from 'antd';
import {
  DeleteOutlined, EditOutlined, PlusOutlined, ReloadOutlined, SearchOutlined, FileExcelOutlined,
} from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { invalidateLookups, useLookups } from '@/lib/lookupsClient';

export type FieldDef = {
  name: string;
  label: string;
  type?: 'text' | 'number' | 'textarea' | 'select' | 'switch' | 'password' | 'multi';
  options?: { value: any; label: string }[];
  optionsFrom?: 'person_groups' | 'units' | 'warehouses' | 'product_groups' | 'subgroups' | 'products';
  required?: boolean;
  span?: number;
  placeholder?: string;
  disabled?: boolean;
  help?: string;
};

type Props = {
  entity: string;
  title: string;
  subtitle?: string;
  columns: any[];
  fields: FieldDef[];
  params?: Record<string, any>;
  toolbarExtra?: React.ReactNode;
  rowActions?: (row: any) => React.ReactNode;
  onRowDblClick?: (row: any) => void;
  createDisabled?: boolean;
  createHint?: string;
  canCreate?: boolean;
  canEdit?: boolean;
  canDelete?: boolean;
  extraFooter?: React.ReactNode;
  hideSearch?: boolean;
  onData?: (rows: any[]) => void;
  rowSelection?: 'none' | 'checkbox';
  selectedKeys?: React.Key[];
  onSelectedChange?: (keys: React.Key[], rows: any[]) => void;
  exportName?: string;
  tableSize?: 'small' | 'middle';
  pageSize?: number;
};

export default function EntityPage({
  entity, title, subtitle, columns, fields, params, toolbarExtra, rowActions,
  onRowDblClick, createDisabled, createHint, canCreate = true, canEdit = true, canDelete = true,
  extraFooter, hideSearch, onData, rowSelection = 'none', selectedKeys, onSelectedChange,
  exportName, tableSize = 'small', pageSize = 20,
}: Props) {
  const [rows, setRows] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [q, setQ] = usePageState<string>(`entity:${entity}:q`, '');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form] = Form.useForm();
  const [msg, ctx] = message.useMessage();
  const [innerSel, setInnerSel] = useState<React.Key[]>([]);
  const lookups = useLookups();
  const tblRef = useRef<any>(null);

  const extraQuery = useMemo(() => {
    const sp = new URLSearchParams();
    if (params) for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
    return sp.toString();
  }, [JSON.stringify(params)]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const sp = new URLSearchParams(extraQuery);
      if (q) sp.set('q', q);
      const data = await apiGet<{ rows: any[] }>(`/api/data/${entity}?${sp.toString()}`);
      setRows(data.rows || []);
      onData?.(data.rows || []);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }, [entity, extraQuery, q]);

  useEffect(() => { load(); }, [load]);

  const optionsFor = (f: FieldDef) => {
    if (f.options) return f.options;
    if (!f.optionsFrom) return [];
    const src = (lookups as any)[f.optionsFrom] || [];
    if (f.optionsFrom === 'subgroups') {
      return src.map((s: any) => ({ value: s.id, label: `${s.group_name ? s.group_name + ' / ' : ''}${s.name}` }));
    }
    if (f.optionsFrom === 'products') {
      return src.map((p: any) => ({ value: p.id, label: `${p.name}${p.code ? ' - ' + p.code : ''}` }));
    }
    return src.map((s: any) => ({ value: s.id, label: s.name }));
  };

  function openNew() {
    setEditing(null);
    form.resetFields();
    setOpen(true);
  }

  function openEdit(row: any) {
    setEditing(row);
    const init: any = { ...row };
    for (const f of fields) {
      if (f.type === 'switch') init[f.name] = !!row[f.name];
    }
    if (entity === 'users' && row.permissions) {
      try { init.permissions = JSON.parse(row.permissions); } catch { init.permissions = []; }
    }
    form.setFieldsValue(init);
    setOpen(true);
  }

  async function submit() {
    const values = await form.validateFields();
    try {
      if (editing) {
        await apiSend(`/api/data/${entity}`, 'PUT', { ...editing, ...values, id: editing.id });
        msg.success('تغییرات ذخیره شد');
      } else {
        await apiSend(`/api/data/${entity}`, 'POST', values);
        msg.success('رکورد ثبت شد');
      }
      setOpen(false);
      invalidateLookups();
      await load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  async function remove(row: any) {
    try {
      await apiSend(`/api/data/${entity}?id=${row.id}`, 'DELETE');
      msg.success('حذف شد');
      invalidateLookups();
      await load();
    } catch (e: any) {
      msg.error(e.message);
    }
  }

  const currentSel = selectedKeys ?? innerSel;
  const selectedRows = rows.filter((r) => currentSel.includes(r.id));

  function refresh() {
    setQ('');
    load();
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.key === 'n' || e.key === 'N') { e.preventDefault(); if (!createDisabled) openNew(); }
      if (e.key === 'e' || e.key === 'E') { e.preventDefault(); if (selectedRows[0]) openEdit(selectedRows[0]); }
      if (e.key === 'd' || e.key === 'D') { e.preventDefault(); if (selectedRows[0]) remove(selectedRows[0]); }
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [selectedRows, createDisabled, entity]);

  function exportCsv() {
    const cols = columns.filter((c: any) => c.dataIndex && c.title);
    const head = cols.map((c: any) => (typeof c.title === 'string' ? c.title : c.dataIndex)).join(',');
    const body = rows
      .map((r) => cols.map((c: any) => `"${String(r[c.dataIndex] ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob(['\ufeff' + head + '\n' + body], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${exportName || entity}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  }

  const mergedColumns = useMemo(() => {
    const base = columns.map((c: any, i: number) => ({
      ...c,
      sorter: c.sorter === undefined ? undefined : c.sorter,
      ellipsis: c.ellipsis ?? true,
      width: c.width,
      key: c.key || c.dataIndex || String(i),
    }));
    if (rowActions) {
      base.push({
        title: 'عملیات',
        key: '__actions',
        width: 178,
        render: (_: any, r: any) => <Space size={4}>{rowActions(r)}</Space>,
      });
    }
    return base;
  }, [columns, rowActions]);

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>{title}</h2>
          {subtitle && <div className="anb-muted">{subtitle}</div>}
        </div>
        <Space wrap>
          {toolbarExtra}
        </Space>
      </div>

      <div className="anb-toolbar">
        {!hideSearch && (
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder="جستجو…"
            style={{ width: 220 }}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onPressEnter={() => load()}
          />
        )}
        <Tooltip title="جدید (Ctrl+N)">
          <Button type="primary" icon={<PlusOutlined />} onClick={openNew} disabled={createDisabled || !canCreate}>
            جدید
          </Button>
        </Tooltip>
        <Tooltip title="ویرایش (Ctrl+E)">
          <Button icon={<EditOutlined />} disabled={!selectedRows[0] || !canEdit} onClick={() => selectedRows[0] && openEdit(selectedRows[0])}>
            ویرایش
          </Button>
        </Tooltip>
        <Tooltip title="حذف (Ctrl+D)">
          <Popconfirm
            title="حذف رکورد"
            description="آیا مطمئن هستید؟ این عمل بازگشت‌پذیر نیست."
            okText="حذف"
            cancelText="انصراف"
            onConfirm={() => selectedRows[0] && remove(selectedRows[0])}
          >
            <Button danger icon={<DeleteOutlined />} disabled={!selectedRows[0] || !canDelete}>حذف</Button>
          </Popconfirm>
        </Tooltip>
        <Tooltip title="بازخوانی و پاک کردن جستجو">
          <Button icon={<ReloadOutlined />} onClick={refresh}>بازخوانی</Button>
        </Tooltip>
        <Button icon={<FileExcelOutlined />} onClick={exportCsv}>Excel</Button>
        {createDisabled && createHint && <span className="anb-muted">{createHint}</span>}
      </div>

      <Table
        ref={tblRef}
        size={tableSize}
        loading={loading}
        rowKey="id"
        dataSource={rows}
        columns={mergedColumns}
        pagination={{ pageSize, showSizeChanger: true, showTotal: (t) => `${t} ردیف` }}
        rowSelection={
          rowSelection === 'checkbox'
            ? {
                selectedRowKeys: currentSel,
                onChange: (keys, rws) => {
                  setInnerSel(keys);
                  onSelectedChange?.(keys, rws);
                },
              }
            : undefined
        }
        onRow={(r) => ({
          onClick: () => {
            if (rowSelection === 'checkbox') {
              const has = currentSel.includes(r.id);
              const next = has ? currentSel.filter((k) => k !== r.id) : [...currentSel, r.id];
              setInnerSel(next);
              onSelectedChange?.(next, rows.filter((x) => next.includes(x.id)));
            } else {
              setInnerSel([r.id]);
              onSelectedChange?.([r.id], [r]);
            }
          },
          onDoubleClick: () => (onRowDblClick ? onRowDblClick(r) : openEdit(r)),
        })}
        rowClassName={(r) => (currentSel.includes(r.id) ? 'anb-row-selected clickable' : 'clickable')}
        scroll={{ x: 'max-content' }}
        footer={extraFooter ? () => extraFooter : undefined}
        locale={{ emptyText: 'رکوردی یافت نشد' }}
      />

      <Modal
        open={open}
        title={editing ? `ویرایش — ${title}` : `جدید — ${title}`}
        onCancel={() => setOpen(false)}
        onOk={submit}
        okText="ذخیره"
        cancelText="انصراف"
        width={720}
        destroyOnHidden
      >
        <Form form={form} layout="vertical" style={{ marginTop: 8 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0 14px' }}>
            {fields.map((f) => (
              <Form.Item
                key={f.name}
                name={f.name}
                label={f.label}
                rules={[{ required: f.required, message: `${f.label} الزامی است` }]}
                style={{ gridColumn: `span ${f.span || 1}` }}
                tooltip={f.help}
                valuePropName={f.type === 'switch' ? 'checked' : undefined}
              >
                {f.type === 'number' ? (
                  <InputNumber style={{ width: '100%' }} placeholder={f.placeholder} />
                ) : f.type === 'textarea' ? (
                  <Input.TextArea rows={3} placeholder={f.placeholder} />
                ) : f.type === 'password' ? (
                  <Input.Password placeholder={f.placeholder} />
                ) : f.type === 'switch' ? (
                  <Switch />
                ) : f.type === 'multi' ? (
                  <Select mode="multiple" options={optionsFor(f)} placeholder={f.placeholder} />
                ) : f.type === 'select' ? (
                  <Select
                    options={optionsFor(f)}
                    showSearch
                    allowClear
                    optionFilterProp="label"
                    placeholder={f.placeholder}
                    disabled={f.disabled}
                  />
                ) : (
                  <Input placeholder={f.placeholder} disabled={f.disabled} />
                )}
              </Form.Item>
            ))}
          </div>
        </Form>
      </Modal>
    </div>
  );
}
