'use client';

import React from 'react';
import { faNum, formatJalali, money, num } from '@/lib/format';

export type VoucherProps = {
  doc: any;
  settings: Record<string, string>;
  paper: 'A4' | 'A5' | 'thermal';
};

export default function Voucher({ doc, settings, paper }: VoucherProps) {
  if (!doc) return null;
  const thermal = paper === 'thermal';
  const fs = Number(thermal ? settings.print_thermal_font || 9 : settings.print_font_size || 12);
  const showGroup = settings.print_show_group === '1';
  const showSub = settings.print_show_subgroup === '1';
  const showSerial = settings.print_show_serial === '1';
  const showCode = settings.print_show_code === '1';
  // ستون «شرح کالا» فقط وقتی نمایش داده می‌شود که کالاها شرح داشته باشند (یا در تنظیمات خاموش نشده باشد)
  const showDesc = settings.print_show_description !== '0'
    && (doc.items || []).some((i: any) => String(i.description || '').trim() !== '');
  const signatures = settings.print_show_signatures === '1';
  const logoSize = Number(thermal ? 34 : settings.print_logo_size || 64);
  const bg = settings.print_show_background === '1' ? settings.bg_color || '#ffffff' : '#ffffff';
  const borderColor = settings.border_color || '#cbd5e1';
  const borderStyle = settings.border_style || 'solid';
  const total = (doc.items || []).reduce((s: number, i: any) => s + Number(i.qty || 0) * Number(i.price || 0), 0);
  const totalQty = (doc.items || []).reduce((s: number, i: any) => s + Number(i.qty || 0), 0);

  const cell: React.CSSProperties = {
    border: `1px ${borderStyle} ${borderColor}`,
    padding: thermal ? '2px 3px' : '4px 6px',
    fontSize: fs,
  };

  return (
    <div
      className="anb-print-root"
      style={{ width: thermal ? '72mm' : paper === 'A5' ? '138mm' : '190mm', margin: '0 auto', background: '#fff', color: '#111' }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, borderBottom: `2px solid ${borderColor}`, paddingBottom: 6 }}>
        {settings.company_logo ? (
          <img src={settings.company_logo} alt="logo" style={{ width: logoSize, height: logoSize, objectFit: 'contain' }} />
        ) : (
          <div
            style={{
              width: logoSize, height: logoSize, borderRadius: 8, border: `1px ${borderStyle} ${borderColor}`,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: fs, color: '#64748b',
            }}
          >
            لوگو
          </div>
        )}
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: fs + 4 }}>{settings.company_name || 'نام شرکت'}</div>
          <div style={{ fontSize: fs - 1 }}>
            {settings.company_address || ''} {settings.company_phone ? `— تلفن: ${faNum(settings.company_phone)}` : ''}
          </div>
          {(settings.seller_name || settings.postal_code || settings.economic_code) && (
            <div style={{ fontSize: fs - 2, color: '#475569' }}>
              {settings.seller_name && <>فروشنده: {settings.seller_name} </>}
              {settings.postal_code && <>| کد پستی: {faNum(settings.postal_code)} </>}
              {settings.economic_code && <>| شناسه اقتصادی: {faNum(settings.economic_code)}</>}
            </div>
          )}
        </div>
        <div style={{ textAlign: 'center', minWidth: thermal ? 70 : 130 }}>
          <div style={{ fontWeight: 800, fontSize: fs + 3 }}>{doc.meta?.title || 'سند'}</div>
          <div style={{ fontSize: fs }}>شماره: {faNum(doc.number)}</div>
          <div style={{ fontSize: fs }}>تاریخ: {formatJalali(doc.date)}</div>
        </div>
      </div>

      <table style={{ width: '100%', marginTop: 6, fontSize: fs }}>
        <tbody>
          <tr>
            {doc.person_name && (
              <td style={{ ...cell, textAlign: 'right', width: '50%' }}>شخص: <b>{doc.person_name}</b></td>
            )}
            {doc.warehouse_name && (
              <td style={{ ...cell, textAlign: 'right' }}>انبار: <b>{doc.warehouse_name}</b></td>
            )}
            {doc.warehouse2_name && (
              <td style={{ ...cell, textAlign: 'right' }}>انبار مقصد: <b>{doc.warehouse2_name}</b></td>
            )}
          </tr>
          {doc.formula_name && (
            <tr>
              <td style={{ ...cell, textAlign: 'right' }} colSpan={3}>
                فرمول: <b>{doc.formula_name}</b>
                {doc.raw_warehouse_name && <> | انبار مواد اولیه: {doc.raw_warehouse_name}</>}
                {doc.product_warehouse_name && <> | انبار محصول: {doc.product_warehouse_name}</>}
              </td>
            </tr>
          )}
        </tbody>
      </table>

      <table style={{ width: '100%', marginTop: 4, borderCollapse: 'collapse', background: bg }}>
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            <th style={{ ...cell, width: 26 }}>#</th>
            {showCode && <th style={cell}>کد</th>}
            {showGroup && !thermal && <th style={cell}>گروه</th>}
            {showSub && !thermal && <th style={cell}>زیرگروه</th>}
            <th style={cell}>کالا</th>
            {showSerial && !thermal && <th style={cell}>شرح فنی</th>}
            {showDesc && !thermal && <th style={cell}>شرح کالا</th>}
            <th style={cell}>واحد</th>
            <th style={cell}>مقدار</th>
            {!thermal && <th style={cell}>قیمت</th>}
            {!thermal && <th style={cell}>مبلغ</th>}
          </tr>
        </thead>
        <tbody>
          {(doc.items || []).map((it: any, idx: number) => (
            <tr key={it.id}>
              <td style={cell}>{faNum(idx + 1)}</td>
              {showCode && <td style={cell}>{it.product_code || ''}</td>}
              {showGroup && !thermal && <td style={cell}>{it.group_name || ''}</td>}
              {showSub && !thermal && <td style={cell}>{it.subgroup_name || ''}</td>}
              <td style={{ ...cell, textAlign: 'right' }}>{it.product_name}</td>
              {showSerial && !thermal && <td style={cell}>{it.serial || ''}</td>}
              {showDesc && !thermal && (
                <td style={{ ...cell, textAlign: 'right', fontSize: Math.max(fs - 1, 7), whiteSpace: 'pre-wrap' }}>
                  {it.description || ''}
                </td>
              )}
              <td style={cell}>{it.unit_name || ''}</td>
              <td style={cell}>{faNum(num(it.qty))}</td>
              {!thermal && <td style={cell}>{money(it.price, true)}</td>}
              {!thermal && <td style={cell}>{money(Number(it.qty) * Number(it.price || 0), true)}</td>}
            </tr>
          ))}
          <tr style={{ fontWeight: 700, background: '#f8fafc' }}>
            {thermal ? (
              <>
                <td style={cell} colSpan={2 + (showCode ? 1 : 0)}>جمع کل</td>
                <td style={cell}>{faNum(num(totalQty))}</td>
              </>
            ) : (
              <>
                <td style={cell} colSpan={2 + (showCode ? 1 : 0) + (showGroup ? 1 : 0) + (showSub ? 1 : 0) + (showSerial ? 1 : 0) + (showDesc ? 1 : 0) + 1}>
                  جمع کل
                </td>
                <td style={cell}>{faNum(num(totalQty))}</td>
                <td style={cell}></td>
                <td style={cell}>{money(total, true)}</td>
              </>
            )}
          </tr>
        </tbody>
      </table>

      {doc.note && (
        <div style={{ marginTop: 6, fontSize: fs, border: `1px ${borderStyle} ${borderColor}`, padding: 4 }}>
          توضیحات: {doc.note}
        </div>
      )}

      {settings.print_footer && (
        <div style={{ marginTop: 6, fontSize: fs - 2, textAlign: 'center', color: '#475569' }}>{settings.print_footer}</div>
      )}

      {signatures && (
        <div style={{ display: 'flex', gap: 6, marginTop: thermal ? 10 : 18 }}>
          {['امضای انباردار', 'امضای تحویل‌دهنده', 'امضای تحویل‌گیرنده', 'امضای مدیر', 'مهر و امضا'].map((t) => (
            <div
              key={t}
              style={{
                flex: 1, height: thermal ? 34 : 60, border: `1px ${borderStyle} ${borderColor}`,
                display: 'flex', alignItems: 'flex-end', justifyContent: 'center', fontSize: fs - 2, color: '#64748b',
                paddingBottom: 2,
              }}
            >
              {t}
            </div>
          ))}
        </div>
      )}

      <div style={{ marginTop: 4, fontSize: fs - 3, textAlign: 'left', color: '#94a3b8' }}>
        {doc.user_name ? `ثبت‌کننده: ${doc.user_name}` : ''} — {settings.set_title || ''}
      </div>
    </div>
  );
}
