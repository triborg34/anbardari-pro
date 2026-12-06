'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Input, Spin, Tag, Empty } from 'antd';
import { SearchOutlined } from '@ant-design/icons';
import { apiGet } from '@/lib/client';
import { DOC_TYPES } from '@/lib/docsClient';
import { faNum, num } from '@/lib/format';

type Result = {
  products: any[];
  persons: any[];
  documents: any[];
  warehouses: any[];
};

const EMPTY: Result = { products: [], persons: [], documents: [], warehouses: [] };

export default function GlobalSearch() {
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [res, setRes] = useState<Result>(EMPTY);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRes(EMPTY);
      return;
    }
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const d = await apiGet<Result>(`/api/search?q=${encodeURIComponent(q.trim())}`);
        setRes({ products: d.products || [], persons: d.persons || [], documents: d.documents || [], warehouses: d.warehouses || [] });
      } catch {
        setRes(EMPTY);
      } finally {
        setLoading(false);
      }
    }, 280);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const go = (href: string) => {
    setOpen(false);
    setQ('');
    router.push(href);
  };

  const total = res.products.length + res.persons.length + res.documents.length + res.warehouses.length;

  return (
    <div ref={boxRef} style={{ position: 'relative', width: 280 }}>
      <Input
        allowClear
        size="small"
        prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
        placeholder="جستجوی سریع: کالا، شخص، شماره سند…"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
      />
      {open && q.trim().length >= 2 && (
        <div
          style={{
            position: 'absolute', top: 34, insetInlineStart: 0, width: 380, maxHeight: 420, overflow: 'auto',
            background: '#fff', border: '1px solid #e5e7eb', borderRadius: 10,
            boxShadow: '0 12px 30px rgba(15,23,42,.14)', zIndex: 1200, padding: 8,
          }}
        >
          {loading && <div style={{ padding: 12, textAlign: 'center' }}><Spin size="small" /></div>}
          {!loading && total === 0 && <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="نتیجه‌ای یافت نشد" />}

          {res.products.length > 0 && (
            <Section title="کالاها">
              {res.products.map((p) => (
                <Item
                  key={`p-${p.id}`}
                  title={p.name}
                  sub={`${p.code ? 'کد: ' + p.code : ''}${p.barcode ? ' — بارکد: ' + p.barcode : ''}${p.group_name ? ' — ' + p.group_name : ''}`}
                  tag={`موجودی: ${faNum(num(p.stock))} ${p.unit_name || ''}`}
                  onClick={() => go(`/manager?q=${encodeURIComponent(p.name)}`)}
                />
              ))}
            </Section>
          )}

          {res.persons.length > 0 && (
            <Section title="اشخاص">
              {res.persons.map((p) => (
                <Item
                  key={`pe-${p.id}`}
                  title={p.name}
                  sub={`${p.mobile || p.phone || ''}${p.code ? ' — کد: ' + p.code : ''}`}
                  tag={p.suspended ? 'قطع همکاری' : 'فعال'}
                  onClick={() => go('/persons')}
                />
              ))}
            </Section>
          )}

          {res.documents.length > 0 && (
            <Section title="اسناد انبار">
              {res.documents.map((d) => (
                <Item
                  key={`d-${d.id}`}
                  title={`${DOC_TYPES[d.type]?.label || d.type} — ${faNum(d.number)}`}
                  sub={`${d.person_name || ''}`}
                  tag={d.date}
                  onClick={() => go(`/documents/${d.type}`)}
                />
              ))}
            </Section>
          )}

          {res.warehouses.length > 0 && (
            <Section title="انبارها">
              {res.warehouses.map((w) => (
                <Item
                  key={`w-${w.id}`}
                  title={w.name}
                  sub={w.code || ''}
                  tag="انبار"
                  onClick={() => go(`/manager?warehouse=${w.id}`)}
                />
              ))}
            </Section>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ fontSize: 11, color: '#94a3b8', padding: '4px 6px' }}>{title}</div>
      {children}
    </div>
  );
}

function Item({ title, sub, tag, onClick }: { title: string; sub?: string; tag?: string; onClick: () => void }) {
  return (
    <div
      className="clickable"
      onClick={onClick}
      style={{ padding: '6px 8px', borderRadius: 8, display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}
      onMouseEnter={(e) => (e.currentTarget.style.background = '#f1f5f9')}
      onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
    >
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{title}</div>
        {sub && <div style={{ fontSize: 11, color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sub}</div>}
      </div>
      {tag && <Tag style={{ marginInlineEnd: 0, fontSize: 10 }}>{tag}</Tag>}
    </div>
  );
}
