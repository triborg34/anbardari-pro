'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import {
  Button, Card, Checkbox, Col, Divider, Dropdown, Form, Input, Radio, Row, Select, Space, Table, Tag, Tooltip, message,
} from 'antd';
import {
  FileExcelOutlined, FilePdfOutlined, PrinterOutlined, ReloadOutlined, FilterOutlined, TableOutlined, ArrowUpOutlined, ArrowDownOutlined,
} from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import { apiGet, downloadUrl } from '@/lib/client';
import { useLookups } from '@/lib/lookupsClient';
import { faNum, formatJalali, money, num } from '@/lib/format';
import { printArea } from '@/lib/printClient';

const REPORT_GROUPS = [
  {
    label: 'گزارشات پایه',
    options: [
      { value: 'persons', label: 'گزارش اشخاص' },
      { value: 'goods_stock', label: 'گزارش موجودی کالاها' },
      { value: 'cardex', label: 'گزارش کاردکس کالاها' },
      { value: 'warehouse_stock', label: 'گزارش موجودی انبارها' },
    ],
  },
  {
    label: 'گزارشات اصلی',
    options: [
      { value: 'receipt', label: 'گزارش ورود کالا' },
      { value: 'issue', label: 'گزارش خروج کالا' },
      { value: 'return_in', label: 'گزارش برگشت از ورود کالا' },
      { value: 'return_out', label: 'گزارش برگشت از خروج کالا' },
      { value: 'transfer', label: 'گزارش انتقال کالا' },
      { value: 'production', label: 'گزارش تولید کالا' },
      { value: 'decomposition', label: 'گزارش تجزیه کالا' },
      { value: 'purchase_request', label: 'گزارش درخواست خرید کالا' },
      { value: 'circulation', label: 'گزارش گردش کالا' },
    ],
  },
  {
    label: 'مدیریت',
    options: [
      { value: 'audit', label: 'تاریخچه عملیات کاربران' },
      { value: 'backup_history', label: 'تاریخچه پشتیبان‌گیری' },
    ],
  },
];

const REPORTS_WITH_DATE = new Set([
  'cardex', 'receipt', 'issue', 'return_in', 'return_out', 'transfer', 'production', 'decomposition', 'purchase_request', 'circulation',
]);

export default function ReportsPage() {
  const lookups = useLookups();
  const [key, setKey] = usePageState<string>('reports:key', 'goods_stock');
  const [filters, setFilters] = usePageState<any>('reports:filters', { from: '', to: '' });
  const [data, setData] = useState<{ columns: any[]; rows: any[]; totals: any; title: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [hidden, setHidden] = usePageState<string[]>('reports:hidden', []);
  useScrollRestore('reports');
  const [sort, setSort] = useState<string>('');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const [paper, setPaper] = useState<'A4' | 'A5'>('A4');
  const [company, setCompany] = useState<any>({});
  const [msg, ctx] = message.useMessage();

  useEffect(() => {
    apiGet<{ settings: any }>('/api/settings').then((d) => setCompany(d.settings || {})).catch(() => {});
  }, []);

  const hasDate = REPORTS_WITH_DATE.has(key);
  const hasPerson = ['cardex', 'receipt', 'issue', 'return_in', 'return_out', 'circulation', 'purchase_request'].includes(key);
  const hasWarehouse = ['goods_stock', 'cardex', 'receipt', 'issue', 'return_in', 'return_out', 'transfer', 'production', 'decomposition', 'circulation', 'purchase_request'].includes(key);
  const hasProductTree = ['goods_stock', 'cardex', 'receipt', 'issue', 'circulation', 'production', 'decomposition'].includes(key);
  const hasMode = key === 'production' || key === 'decomposition';

  function params() {
    const sp = new URLSearchParams({ key });
    for (const [k, v] of Object.entries(filters)) {
      if (v !== '' && v !== undefined && v !== null) sp.set(k, String(v));
    }
    if (sort) { sp.set('sort', sort); sp.set('dir', dir); }
    return sp;
  }

  async function generate() {
    setLoading(true);
    try {
      const d = await apiGet<any>(`/api/reports?${params().toString()}`);
      setData(d);
      setHidden([]);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { generate(); /* eslint-disable-next-line */ }, [key]);

  const cols = useMemo(() => {
    if (!data) return [];
    return data.columns
      .filter((c) => !hidden.includes(c.key))
      .map((c) => ({
        title: c.label,
        dataIndex: c.key,
        key: c.key,
        align: (c.align === 'left' ? 'left' : 'right') as 'left' | 'right',
        sorter: (a: any, b: any) => {
          const av = a[c.key], bv = b[c.key];
          const an = Number(av), bn = Number(bv);
          if (!isNaN(an) && !isNaN(bn) && av !== '' && bv !== '') return an - bn;
          return String(av ?? '').localeCompare(String(bv ?? ''), 'fa');
        },
        render: (v: any, r: any) => {
          if (v === null || v === undefined || v === '') return '';
          if (c.key === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return formatJalali(String(v));
          if (c.key === 'created_at') return String(v).slice(0, 16).replace('T', ' ');
          if (typeof v === 'number' || (c.align === 'left' && !isNaN(Number(v)))) return faNum(num(v));
          return String(v);
        },
      }));
  }, [data, hidden]);

  function exportExcel() {
    downloadUrl(`/api/reports/export?${params().toString()}`);
    msg.success('فایل اکسل دانلود شد');
  }

  function printReport() {
    printArea(document.getElementById('report-print'), paper);
  }

  const visibleRows = useMemo(() => {
    if (!data) return [];
    return data.rows.map((r, i) => ({ ...r, __key: i }));
  }, [data]);

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>گزارشات</h2>
          <div className="anb-muted">فیلترها را انتخاب کنید، سپس گزارش را تهیه کنید؛ خروجی اکسل و PDF در دسترس است</div>
        </div>
        <Space>
          <Radio.Group value={paper} onChange={(e) => setPaper(e.target.value)} optionType="button" buttonStyle="solid"
            options={[{ label: 'A4', value: 'A4' }, { label: 'A5', value: 'A5' }]} />
          <Button icon={<PrinterOutlined />} onClick={printReport} disabled={!data?.rows?.length}>چاپ / PDF</Button>
          <Button icon={<FileExcelOutlined />} onClick={exportExcel} disabled={!data?.rows?.length}>Excel</Button>
          <Button type="primary" icon={<TableOutlined />} onClick={generate}>تهیه گزارش</Button>
        </Space>
      </div>

      <Card size="small" className="anb-card" style={{ marginBottom: 12 }}>
        <Row gutter={[10, 10]} align="bottom">
          <Col xs={24} md={8} lg={5}>
            <div className="anb-muted" style={{ marginBottom: 4 }}>نوع گزارش</div>
            <Select
              style={{ width: '100%' }}
              value={key}
              onChange={(v) => { setKey(v); setData(null); setSort(''); setFilters({ from: '', to: '' }); }}
              options={REPORT_GROUPS}
              showSearch
              optionFilterProp="label"
            />
          </Col>

          {hasDate && (
            <>
              <Col xs={12} md={4} lg={3}>
                <div className="anb-muted" style={{ marginBottom: 4 }}>از تاریخ</div>
                <JalaliDate value={filters.from} onChange={(v) => setFilters((f: any) => ({ ...f, from: v }))} style={{ width: '100%' }} />
              </Col>
              <Col xs={12} md={4} lg={3}>
                <div className="anb-muted" style={{ marginBottom: 4 }}>تا تاریخ</div>
                <JalaliDate value={filters.to} onChange={(v) => setFilters((f: any) => ({ ...f, to: v }))} style={{ width: '100%' }} />
              </Col>
            </>
          )}

          {hasPerson && (
            <Col xs={12} md={4} lg={3}>
              <div className="anb-muted" style={{ marginBottom: 4 }}>شخص</div>
              <Select allowClear showSearch optionFilterProp="label" style={{ width: '100%' }} value={filters.person_id}
                onChange={(v) => setFilters((f: any) => ({ ...f, person_id: v }))}
                options={lookups.persons.map((p: any) => ({ value: p.id, label: p.name }))} />
            </Col>
          )}

          {hasWarehouse && (
            <Col xs={12} md={4} lg={3}>
              <div className="anb-muted" style={{ marginBottom: 4 }}>انبار</div>
              <Select allowClear showSearch optionFilterProp="label" style={{ width: '100%' }} value={filters.warehouse_id}
                onChange={(v) => setFilters((f: any) => ({ ...f, warehouse_id: v }))}
                options={lookups.warehouses.map((w: any) => ({ value: w.id, label: w.name }))} />
            </Col>
          )}

          {hasProductTree && (
            <>
              <Col xs={12} md={4} lg={3}>
                <div className="anb-muted" style={{ marginBottom: 4 }}>گروه</div>
                <Select allowClear showSearch optionFilterProp="label" style={{ width: '100%' }} value={filters.group_id}
                  onChange={(v) => setFilters((f: any) => ({ ...f, group_id: v, subgroup_id: undefined }))}
                  options={lookups.product_groups.map((g: any) => ({ value: g.id, label: g.name }))} />
              </Col>
              <Col xs={12} md={4} lg={3}>
                <div className="anb-muted" style={{ marginBottom: 4 }}>زیرگروه</div>
                <Select allowClear showSearch optionFilterProp="label" style={{ width: '100%' }} value={filters.subgroup_id}
                  onChange={(v) => setFilters((f: any) => ({ ...f, subgroup_id: v }))}
                  options={lookups.subgroups.filter((s: any) => !filters.group_id || s.group_id === filters.group_id)
                    .map((s: any) => ({ value: s.id, label: s.name }))} />
              </Col>
            </>
          )}

          {hasMode && (
            <Col xs={12} md={4} lg={3}>
              <div className="anb-muted" style={{ marginBottom: 4 }}>حالت گزارش</div>
              <Select style={{ width: '100%' }} value={filters.mode || 'product'}
                onChange={(v) => setFilters((f: any) => ({ ...f, mode: v }))}
                options={[
                  { value: 'product', label: key === 'production' ? 'گزارش تولید' : 'گزارش تجزیه' },
                  { value: 'consumption', label: 'گزارش مصرف' },
                ]} />
            </Col>
          )}

          <Col xs={24} md={6} lg={4}>
            <div className="anb-muted" style={{ marginBottom: 4 }}>جستجو</div>
            <Input allowClear value={filters.q} onChange={(e) => setFilters((f: any) => ({ ...f, q: e.target.value }))} onPressEnter={generate} />
          </Col>

          <Col>
            <Space>
              <Select placeholder="مرتب‌سازی بر اساس" style={{ width: 190 }} allowClear value={sort || undefined} onChange={(v) => setSort(v || '')}
                options={(data?.columns || []).map((c: any) => ({ value: c.key, label: c.label }))} />
              <Radio.Group value={dir} onChange={(e) => setDir(e.target.value)} optionType="button"
                options={[{ label: <ArrowUpOutlined />, value: 'asc' }, { label: <ArrowDownOutlined />, value: 'desc' }]} />
              <Dropdown
                menu={{
                  items: [{
                    key: 'cols', label: (
                      <Checkbox.Group
                        value={(data?.columns || []).filter((c: any) => !hidden.includes(c.key)).map((c: any) => c.key)}
                        onChange={(vals) => setHidden((data?.columns || []).filter((c: any) => !vals.includes(c.key)).map((c: any) => c.key))}
                        style={{ display: 'flex', flexDirection: 'column', gap: 4 }}
                        options={(data?.columns || []).map((c: any) => ({ value: c.key, label: c.label }))}
                      />
                    ),
                  }],
                }}
                trigger={['click']}
              >
                <Button icon={<FilterOutlined />}>ستون‌ها</Button>
              </Dropdown>
              <Button icon={<ReloadOutlined />} onClick={() => { setFilters({ from: '', to: '' }); setSort(''); setHidden([]); generate(); }}>بازخوانی</Button>
            </Space>
          </Col>
        </Row>
      </Card>

      <Card size="small" className="anb-card" styles={{ body: { padding: 0 } }}>
        <Table
          size="small"
          rowKey="__key"
          loading={loading}
          dataSource={visibleRows}
          columns={cols}
          scroll={{ x: 'max-content' }}
          pagination={{ pageSize: 25, showTotal: (t) => `${t} ردیف` }}
          locale={{ emptyText: 'داده‌ای برای نمایش وجود ندارد' }}
          footer={() =>
            data && Object.keys(data.totals || {}).length > 0 ? (
              <Space size={18} wrap>
                <b>جمع کل:</b>
                {data.columns.filter((c: any) => c.align === 'left' && !hidden.includes(c.key)).map((c: any) => (
                  <span key={c.key}>{c.label}: <b>{faNum(num(data.totals[c.key]))}</b></span>
                ))}
              </Space>
            ) : null
          }
        />
      </Card>

      {/* ---------- print area ---------- */}
      <div style={{ position: 'absolute', left: -99999, top: 0 }}>
        <div id="report-print" className="anb-print-root" style={{ background: '#fff', padding: 8, width: paper === 'A5' ? '140mm' : '195mm' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '2px solid #cbd5e1', paddingBottom: 4, marginBottom: 6 }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>{company.company_name || ''}</div>
              <div style={{ fontSize: 10 }}>{company.company_address || ''} {company.company_phone ? `— ${faNum(company.company_phone)}` : ''}</div>
            </div>
            <div style={{ textAlign: 'left' }}>
              <div style={{ fontWeight: 700, fontSize: 13 }}>{data?.title || ''}</div>
              <div style={{ fontSize: 10 }}>تاریخ تهیه: {formatJalali(new Date().toISOString().slice(0, 10))}</div>
              <div style={{ fontSize: 10 }}>تعداد ردیف: {faNum(visibleRows.length)}</div>
            </div>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ background: '#f1f5f9' }}>
                {cols.map((c: any) => (
                  <th key={c.key} style={{ border: '1px solid #cbd5e1', padding: '3px 4px', fontSize: 9 }}>{c.title}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleRows.slice(0, 500).map((r: any, i: number) => (
                <tr key={i}>
                  {cols.map((c: any) => (
                    <td key={c.key} style={{ border: '1px solid #cbd5e1', padding: '2px 4px', fontSize: 9, textAlign: c.align }}>
                      {c.render ? c.render(r[c.dataIndex], r) : r[c.dataIndex]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div style={{ marginTop: 6, fontSize: 9, textAlign: 'center', color: '#475569' }}>{company.print_footer || ''}</div>
        </div>
      </div>

      <Divider />
      <div className="anb-muted" style={{ fontSize: 11 }}>
        خروجی PDF: روی «چاپ / PDF» بزنید و در پنجره چاپ، چاپگر «Microsoft Print to PDF» یا «Save as PDF» را انتخاب کنید.
        تنظیم پیشنهادی: کاغذ A4/A5، Headers و Footers خالی، «Print Background Colors and Images» فعال.
      </div>
    </div>
  );
}
