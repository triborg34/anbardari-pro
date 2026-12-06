'use client';

import React, { useMemo, useState } from 'react';
import { Button, Input, Popover, Select, Space } from 'antd';
import { CalendarOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons';
import * as jalaaliNs from 'jalaali-js';
const jalaali: any = (jalaaliNs as any).default ?? jalaaliNs;
import { J_MONTHS, enNum, faNum, isoToJalali, jalaliToISO } from '@/lib/format';

const WEEK = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

export default function JalaliDate({
  value,
  onChange,
  placeholder = '۱۴۰۳/۰۱/۰۱',
  allowClear = true,
  style,
  disabled,
}: {
  value?: string;
  onChange?: (iso: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  style?: React.CSSProperties;
  disabled?: boolean;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const base = value || today;
  const j = isoToJalali(base);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState({ jy: j.jy || 1403, jm: j.jm || 1 });
  const [text, setText] = useState('');

  const display = value ? faNum(value ? `${j.jy}/${String(j.jm).padStart(2, '0')}/${String(j.jd).padStart(2, '0')}` : '') : '';
  const shown = text !== '' ? text : display;

  const grid = useMemo(() => {
    const len = jalaali.jalaaliMonthLength(view.jy, view.jm);
    const g = jalaali.toGregorian(view.jy, view.jm, 1);
    const startCol = (new Date(g.gy, g.gm - 1, g.gd).getDay() + 1) % 7;
    const cells: { day: number | null; col: number }[] = [];
    for (let i = 0; i < startCol; i++) cells.push({ day: null, col: i });
    for (let d = 1; d <= len; d++) cells.push({ day: d, col: (startCol + d - 1) % 7 });
    return cells;
  }, [view.jy, view.jm]);

  const years = useMemo(() => {
    const now = isoToJalali(today).jy;
    return Array.from({ length: 21 }, (_, i) => now - 10 + i);
  }, [today]);

  function commit(t: string) {
    const clean = enNum(t).replace(/[^\d/]/g, '');
    const parts = clean.split('/').map(Number);
    if (parts.length === 3 && parts[0] > 1200 && parts[1] >= 1 && parts[1] <= 12 && parts[2] >= 1 && parts[2] <= 31) {
      onChange?.(jalaliToISO(parts[0], parts[1], parts[2]));
    }
  }

  const selected = j;

  const content = (
    <div style={{ width: 268 }}>
      <Space style={{ marginBottom: 8, justifyContent: 'space-between', width: '100%' }}>
        <Button size="small" type="text" icon={<RightOutlined />} onClick={() => setView((v) => (v.jm === 1 ? { jy: v.jy - 1, jm: 12 } : { ...v, jm: v.jm - 1 }))} />
        <Select
          size="small"
          value={view.jm}
          style={{ width: 100 }}
          onChange={(jm) => setView((v) => ({ ...v, jm }))}
          options={J_MONTHS.map((m, i) => ({ value: i + 1, label: m }))}
        />
        <Select
          size="small"
          value={view.jy}
          style={{ width: 84 }}
          onChange={(jy) => setView((v) => ({ ...v, jy }))}
          options={years.map((y) => ({ value: y, label: faNum(y) }))}
        />
        <Button size="small" type="text" icon={<LeftOutlined />} onClick={() => setView((v) => (v.jm === 12 ? { jy: v.jy + 1, jm: 1 } : { ...v, jm: v.jm + 1 }))} />
      </Space>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 2, textAlign: 'center' }}>
        {WEEK.map((w) => (
          <div key={w} style={{ fontSize: 11, color: '#94a3b8', padding: '2px 0' }}>{w}</div>
        ))}
        {grid.map((c, i) => (
          <div key={i}>
            {c.day ? (
              <Button
                size="small"
                type={selected.jy === view.jy && selected.jm === view.jm && selected.jd === c.day ? 'primary' : 'text'}
                style={{ width: '100%', height: 28, padding: 0 }}
                onClick={() => {
                  onChange?.(jalaliToISO(view.jy, view.jm, c.day!));
                  setText('');
                  setOpen(false);
                }}
              >
                {faNum(c.day)}
              </Button>
            ) : null}
          </div>
        ))}
      </div>
      <div style={{ marginTop: 8, display: 'flex', justifyContent: 'space-between' }}>
        <Button size="small" onClick={() => { onChange?.(today); setText(''); setOpen(false); }}>امروز</Button>
        {allowClear && <Button size="small" danger onClick={() => { onChange?.(''); setText(''); setOpen(false); }}>پاک کردن</Button>}
      </div>
    </div>
  );

  return (
    <Popover open={open} onOpenChange={setOpen} trigger="click" content={content} placement="bottomRight">
      <Input
        value={shown}
        placeholder={placeholder}
        disabled={disabled}
        style={{ width: 160, ...style }}
        suffix={<CalendarOutlined style={{ color: '#94a3b8' }} />}
        onChange={(e) => { setText(e.target.value); commit(e.target.value); }}
        onBlur={() => { setText(''); if (value) { const jj = isoToJalali(value); setView({ jy: jj.jy, jm: jj.jm }); } }}
        onFocus={() => { if (value) { const jj = isoToJalali(value); setView({ jy: jj.jy, jm: jj.jm }); } }}
      />
    </Popover>
  );
}
