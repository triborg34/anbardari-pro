'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Spin, Tag, Empty, Tooltip, message } from 'antd';
import { PlusOutlined, SearchOutlined } from '@ant-design/icons';
import { addToCart } from '@/lib/proformaCart';
import { apiGet } from '@/lib/client';
import { DOC_TYPES } from '@/lib/docsClient';
import { faNum, num } from '@/lib/format';
import { normalizeText, searchTerms } from '@/lib/search';

type Result = {
  products: any[];
  persons: any[];
  documents: any[];
  warehouses: any[];
};

const EMPTY: Result = { products: [], persons: [], documents: [], warehouses: [] };

export default function GlobalSearch({ canAddToProforma = false }: { canAddToProforma?: boolean }) {
  const router = useRouter();
  const [msg, ctx] = message.useMessage();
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
      {ctx}
      <Input
        allowClear
        size="small"
        prefix={<SearchOutlined style={{ color: '#94a3b8' }} />}
        placeholder="جستجوی سریع: نام/شرح کالا، شخص، شماره سند…"
        value={q}
        onChange={(e) => { setQ(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onPressEnter={() => {
          const term = q.trim();
          if (term.length < 2) return;
          setOpen(false);
          router.push(`/search?q=${encodeURIComponent(term)}`);
        }}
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
                  sub={productSub(p, q)}
                  tag={`موجودی: ${faNum(num(p.stock))} ${p.unit_name || ''}`}
                  onClick={() => go(`/manager?q=${encodeURIComponent(p.name)}`)}
                  extra={
                    canAddToProforma ? (
                      <Tooltip title="افزودن به سبد پیش فاکتور">
                        <Button
                          size="small"
                          type="text"
                          icon={<PlusOutlined />}
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart([
                              {
                                product_id: p.id,
                                code: p.code || '',
                                name: p.name,
                                description: p.description || '',
                                unit_name: p.unit_name || '',
                                qty: 1,
                                price: Number(p.has_price) ? Number(p.price) || 0 : 0,
                              },
                            ]);
                            msg.success(`«${p.name}» به سبد پیش فاکتور اضافه شد`);
                          }}
                        />
                      </Tooltip>
                    ) : undefined
                  }
                />
              ))}
              <div
                className="clickable"
                onClick={() => go(`/search?q=${encodeURIComponent(q.trim())}`)}
                style={{
                  padding: '6px 8px', borderRadius: 8, marginTop: 2, textAlign: 'center',
                  fontSize: 12, fontWeight: 600, color: '#2563eb',
                }}
              >
                نمایش همهٔ نتایج «{q.trim()}» در یک صفحه ←
              </div>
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

/** زیرنویس نتیجهٔ کالا: اگر جستجو در «شرح کالا» بوده، همان‌جا نشان داده می‌شود */
function productSub(p: any, q: string) {
  const desc = String(p.description || '').trim();
  const terms = searchTerms(q);
  const hay = normalizeText(desc);
  const descHit = desc && terms.some((t) => hay.includes(t));
  if (descHit) {
    const short = desc.length > 60 ? desc.slice(0, 60) + '…' : desc;
    return `شرح: ${short}`;
  }
  return `${p.code ? 'کد: ' + p.code : ''}${p.barcode ? ' — بارکد: ' + p.barcode : ''}${p.group_name ? ' — ' + p.group_name : ''}`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 6 }}>
      <div style={{ fontSize: 11, color: '#94a3b8', padding: '4px 6px' }}>{title}</div>
      {children}
    </div>
  );
}

function Item({ title, sub, tag, onClick, extra }: { title: string; sub?: string; tag?: string; onClick: () => void; extra?: React.ReactNode }) {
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
      {extra}
      {tag && <Tag style={{ marginInlineEnd: 0, fontSize: 10 }}>{tag}</Tag>}
    </div>
  );
}
