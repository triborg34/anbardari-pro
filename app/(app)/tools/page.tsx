'use client';

import React, { useMemo, useState } from 'react';
import { Button, Card, Col, Divider, Input, InputNumber, Row, Select, Space, Statistic, Tabs, Tag, Typography, message } from 'antd';
import { SwapOutlined, CalculatorOutlined, ClockCircleOutlined, BankOutlined } from '@ant-design/icons';
import JalaliDate from '@/components/JalaliDate';
import * as jalaaliNs from 'jalaali-js';
const jalaali: any = (jalaaliNs as any).default ?? jalaaliNs;
import { faNum, isoToJalali, jalaliToISO, J_MONTHS, formatJalaliLong, enNum } from '@/lib/format';
import { numberToWordsAr, numberToWordsEn, numberToWordsFa, toPersianLetters, accountToSheba, validateSheba } from '@/lib/words';

const { Text } = Typography;

const UNITS: Record<string, Record<string, number>> = {
  طول: { میلی‌متر: 0.001, سانتی‌متر: 0.01, متر: 1, کیلومتر: 1000, اینچ: 0.0254, فوت: 0.3048, مایل: 1609.34 },
  وزن: { گرم: 0.001, کیلوگرم: 1, تن: 1000, پوند: 0.453592, اونس: 0.0283495 },
  سطح: { 'سانتی‌متر مربع': 0.0001, 'متر مربع': 1, هکتار: 10000, 'کیلومتر مربع': 1000000 },
  حجم: { میلی‌لیتر: 0.001, لیتر: 1, 'متر مکعب': 1000, گالن: 3.78541 },
  سرعت: { 'کیلومتر بر ساعت': 1, 'متر بر ثانیه': 3.6, 'مایل بر ساعت': 1.60934 },
  زمان: { ثانیه: 1, دقیقه: 60, ساعت: 3600, روز: 86400, هفته: 604800 },
  دما: { سلسیوس: 1, فارنهایت: 1, کلوین: 1 },
};

export default function ToolsPage() {
  const [msg, ctx] = message.useMessage();

  // number to words
  const [numVal, setNumVal] = useState<number | null>(128500);
  const [wordsLang, setWordsLang] = useState<'fa' | 'ar' | 'en'>('fa');
  const [currency, setCurrency] = useState<'none' | 'rial' | 'toman'>('toman');

  // letters
  const [letters, setLetters] = useState('علي كريمي');

  // calendar
  const [gDate, setGDate] = useState(new Date().toISOString().slice(0, 10));
  const [jDate, setJDate] = useState(new Date().toISOString().slice(0, 10));

  // sheba
  const [account, setAccount] = useState('');
  const [sheba, setSheba] = useState('');
  const [shebaInput, setShebaInput] = useState('');

  // units
  const [category, setCategory] = useState('طول');
  const [fromUnit, setFromUnit] = useState('متر');
  const [toUnit, setToUnit] = useState('سانتی‌متر');
  const [unitVal, setUnitVal] = useState<number | null>(1);

  // age
  const [birth, setBirth] = useState('');

  const words = useMemo(() => {
    if (numVal === null) return '';
    if (wordsLang === 'en') return numberToWordsEn(numVal);
    if (wordsLang === 'ar') return numberToWordsAr(numVal);
    return numberToWordsFa(numVal, currency === 'none' ? undefined : currency);
  }, [numVal, wordsLang, currency]);

  const converted = useMemo(() => {
    if (unitVal === null) return 0;
    if (category === 'دما') {
      if (fromUnit === 'سلسیوس' && toUnit === 'فارنهایت') return (unitVal * 9) / 5 + 32;
      if (fromUnit === 'فارنهایت' && toUnit === 'سلسیوس') return ((unitVal - 32) * 5) / 9;
      if (fromUnit === 'سلسیوس' && toUnit === 'کلوین') return unitVal + 273.15;
      if (fromUnit === 'کلوین' && toUnit === 'سلسیوس') return unitVal - 273.15;
      if (fromUnit === 'فارنهایت' && toUnit === 'کلوین') return ((unitVal - 32) * 5) / 9 + 273.15;
      if (fromUnit === 'کلوین' && toUnit === 'فارنهایت') return ((unitVal - 273.15) * 9) / 5 + 32;
      return unitVal;
    }
    const map = UNITS[category];
    return (Number(unitVal) * map[fromUnit]) / map[toUnit];
  }, [category, fromUnit, toUnit, unitVal]);

  const ageText = useMemo(() => {
    if (!birth) return '';
    const today = new Date();
    const b = new Date(birth);
    let years = today.getFullYear() - b.getFullYear();
    let months = today.getMonth() - b.getMonth();
    let days = today.getDate() - b.getDate();
    if (days < 0) { months -= 1; days += new Date(today.getFullYear(), today.getMonth(), 0).getDate(); }
    if (months < 0) { years -= 1; months += 12; }
    return `${faNum(years)} سال و ${faNum(months)} ماه و ${faNum(days)} روز`;
  }, [birth]);

  const todayJ = isoToJalali(new Date().toISOString().slice(0, 10));
  const gNow = new Date();
  const hijriQamari = new Intl.DateTimeFormat('fa-u-ca-islamic', { year: 'numeric', month: 'long', day: 'numeric' }).format(gNow);

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>امکانات و ابزارها</h2>
          <div className="anb-muted">تبدیل عدد به حروف، حروف عربی، تاریخ، شبا، واحدها و محاسبه سن</div>
        </div>
      </div>

      <Tabs
        items={[
          {
            key: 'words',
            label: 'تبدیل اعداد به حروف',
            children: (
              <Card size="small" className="anb-card">
                <Row gutter={12}>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>عدد</div>
                    <InputNumber style={{ width: '100%' }} value={numVal} onChange={(v) => setNumVal(Number(v) || 0)} />
                  </Col>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>زبان</div>
                    <Select style={{ width: '100%' }} value={wordsLang} onChange={setWordsLang}
                      options={[{ value: 'fa', label: 'فارسی' }, { value: 'ar', label: 'عربی' }, { value: 'en', label: 'انگلیسی' }]} />
                  </Col>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>واحد پول</div>
                    <Select style={{ width: '100%' }} value={currency} onChange={setCurrency} disabled={wordsLang !== 'fa'}
                      options={[{ value: 'none', label: 'بدون واحد' }, { value: 'rial', label: 'ریال' }, { value: 'toman', label: 'تومان' }]} />
                  </Col>
                </Row>
                <Divider />
                <div style={{ fontSize: 16, fontWeight: 600 }}>{words}</div>
              </Card>
            ),
          },
          {
            key: 'letters',
            label: 'تبدیل حروف',
            children: (
              <Card size="small" className="anb-card">
                <Input.TextArea rows={3} value={letters} onChange={(e) => setLetters(e.target.value)} />
                <Divider />
                <div style={{ marginBottom: 10 }}>
                  <span className="anb-muted">حروف فارسی‌شده: </span>
                  <Text strong>{toPersianLetters(letters)}</Text>
                </div>
                <div>
                  <span className="anb-muted">تبدیل اعداد داخل متن به حروف: </span>
                  <Text strong>
                    {letters.replace(/\d+/g, (m) => numberToWordsFa(Number(m)))}
                  </Text>
                </div>
              </Card>
            ),
          },
          {
            key: 'date',
            label: 'تاریخ و زمان',
            children: (
              <Card size="small" className="anb-card">
                <Row gutter={12}>
                  <Col xs={24} md={8}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>میلادی</div>
                    <JalaliDate value={gDate} onChange={(v) => { setGDate(v); setJDate(v); }} />
                    <div style={{ marginTop: 8 }}>{gDate}</div>
                  </Col>
                  <Col xs={24} md={8}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>شمسی (هجری شمسی)</div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{formatJalaliLong(gDate)}</div>
                  </Col>
                  <Col xs={24} md={8}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>قمری</div>
                    <div style={{ fontSize: 15, fontWeight: 600 }}>{hijriQamari}</div>
                  </Col>
                </Row>
                <Divider />
                <Row gutter={12}>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>سال</div>
                    <InputNumber style={{ width: '100%' }} value={todayJ.jy}
                      onChange={(v) => setJDate(jalaliToISO(Number(v), todayJ.jm, todayJ.jd))} />
                  </Col>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>ماه</div>
                    <Select style={{ width: '100%' }} value={isoToJalali(jDate).jm}
                      onChange={(m) => setJDate(jalaliToISO(isoToJalali(jDate).jy, m, isoToJalali(jDate).jd))}
                      options={J_MONTHS.map((m, i) => ({ value: i + 1, label: m }))} />
                  </Col>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>روز</div>
                    <InputNumber style={{ width: '100%' }} value={isoToJalali(jDate).jd} min={1} max={31}
                      onChange={(v) => setJDate(jalaliToISO(isoToJalali(jDate).jy, isoToJalali(jDate).jm, Number(v)))} />
                  </Col>
                  <Col xs={24} md={6}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>میلادی معادل</div>
                    <div style={{ paddingTop: 6 }}>{jDate}</div>
                  </Col>
                </Row>
                <Divider />
                <Row gutter={12}>
                  <Col xs={24} md={10}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>محاسبه سن (تاریخ تولد)</div>
                    <JalaliDate value={birth} onChange={setBirth} style={{ width: '100%' }} />
                  </Col>
                  <Col xs={24} md={14}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>سن</div>
                    <div style={{ paddingTop: 6, fontWeight: 600 }}>{ageText || '—'}</div>
                  </Col>
                </Row>
              </Card>
            ),
          },
          {
            key: 'sheba',
            label: 'محاسبه شبا',
            children: (
              <Card size="small" className="anb-card">
                <Row gutter={16}>
                  <Col xs={24} md={12}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>شماره حساب (شروع با کد ۳ رقمی بانک)</div>
                    <Space.Compact style={{ width: '100%' }}>
                      <Input value={account} onChange={(e) => setAccount(e.target.value)} placeholder="مثلاً 0540102680020817909002" />
                      <Button type="primary" icon={<BankOutlined />} onClick={() => {
                        const r = accountToSheba(account);
                        if (r.error) return msg.error(r.error);
                        setSheba(`${r.sheba} (${r.bank})`);
                      }}>محاسبه</Button>
                    </Space.Compact>
                    <div style={{ marginTop: 10 }}><b>{sheba}</b></div>
                  </Col>
                  <Col xs={24} md={12}>
                    <div className="anb-muted" style={{ marginBottom: 4 }}>اعتبارسنجی شبا</div>
                    <Input value={shebaInput} onChange={(e) => setShebaInput(e.target.value)} placeholder="IR..." />
                    <div style={{ marginTop: 8 }}>
                      {shebaInput && (() => {
                        const r = validateSheba(shebaInput);
                        return <Tag color={r.valid ? 'green' : 'red'}>{r.message}{r.bank ? ` — ${r.bank}` : ''}</Tag>;
                      })()}
                    </div>
                  </Col>
                </Row>
              </Card>
            ),
          },
          {
            key: 'units',
            label: 'تبدیل واحد',
            children: (
              <Card size="small" className="anb-card">
                <Space wrap>
                  <Select style={{ width: 140 }} value={category} onChange={(c) => { setCategory(c); const k = Object.keys(UNITS[c]); setFromUnit(k[0]); setToUnit(k[1] || k[0]); }}
                    options={Object.keys(UNITS).map((c) => ({ value: c, label: c }))} />
                  <InputNumber value={unitVal} onChange={(v) => setUnitVal(Number(v) || 0)} style={{ width: 160 }} />
                  <Select style={{ width: 150 }} value={fromUnit} onChange={setFromUnit} options={Object.keys(UNITS[category]).map((u) => ({ value: u, label: u }))} />
                  <SwapOutlined />
                  <Select style={{ width: 150 }} value={toUnit} onChange={setToUnit} options={Object.keys(UNITS[category]).map((u) => ({ value: u, label: u }))} />
                  <Tag color="blue" style={{ fontSize: 14 }}>{faNum(Number(converted).toFixed(4))} {toUnit}</Tag>
                </Space>
              </Card>
            ),
          },
        ]}
      />
    </div>
  );
}
