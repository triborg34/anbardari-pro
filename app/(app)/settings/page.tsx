'use client';

import React, { useEffect, useState } from 'react';
import {
  Button, Card, Checkbox, Col, ColorPicker, Divider, Form, Input, InputNumber, Radio, Row, Segmented, Select, Slider, Space, Switch, Tabs, Tag, Tooltip, Upload, message, Alert, Typography,
} from 'antd';
import {
  SaveOutlined, UploadOutlined, ReloadOutlined, SunOutlined, MoonOutlined, CheckOutlined,
  DeleteOutlined, PictureOutlined,
} from '@ant-design/icons';
import { useThemePref } from '@/components/Providers';
import { usePageState, useScrollRestore } from '@/lib/pageState';
import { THEME_COLORS } from '@/lib/theme';
import { apiGet, apiSend } from '@/lib/client';
import { DOC_TYPES } from '@/lib/docsClient';
import SignatureSettings from '@/components/SignatureSettings';

const { Text, Paragraph } = Typography;

const THEMES = [
  { label: 'آبی روشن', value: '#2563eb' },
  { label: 'سبز', value: '#16a34a' },
  { label: 'قرمز', value: '#dc2626' },
  { label: 'نارنجی', value: '#ea580c' },
  { label: 'بنفش', value: '#7c3aed' },
  { label: 'صورتی', value: '#db2777' },
  { label: 'قهوه‌ای', value: '#92400e' },
  { label: 'خاکستری', value: '#475569' },
];

/**
 * پوستهٔ همین کاربر: روشن/تیره + رنگ، با ذخیرهٔ فوری روی حساب کاربر
 * (همان چیزی که دکمهٔ «پوسته» در نوار بالای برنامه انجام می‌دهد).
 */
function UserThemePanel() {
  const { mode, color, userColor, setTheme, saving } = useThemePref();
  const [busy, setBusy] = React.useState(false);
  const pick = async (patch: { mode?: 'light' | 'dark'; color?: string }) => {
    setBusy(true);
    try { await setTheme(patch); } finally { setBusy(false); }
  };
  return (
    <div>
      <Divider orientation="right" style={{ fontSize: 12 }}>پوستهٔ من</Divider>
      <Row gutter={16} align="middle">
        <Col xs={24} md={8}>
          <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>حالت روشن / تیره</div>
          <Segmented
            block
            value={mode}
            disabled={busy || saving}
            onChange={(v) => pick({ mode: v as 'light' | 'dark' })}
            options={[
              { label: 'روشن', value: 'light', icon: <SunOutlined /> },
              { label: 'تیره', value: 'dark', icon: <MoonOutlined /> },
            ]}
          />
        </Col>
        <Col xs={24} md={16}>
          <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>رنگ اصلی</div>
          <Space wrap>
            {THEME_COLORS.map((c) => (
              <Tooltip key={c.value} title={c.label}>
                <span
                  onClick={() => pick({ color: c.value })}
                  style={{
                    width: 26, height: 26, borderRadius: 8, background: c.value, cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
                    outline: color === c.value ? `2px solid ${c.value}` : 'none', outlineOffset: 1,
                    border: '1px solid rgba(0,0,0,.12)',
                  }}
                >
                  {color === c.value ? <CheckOutlined /> : null}
                </span>
              </Tooltip>
            ))}
            {userColor ? <Button size="small" onClick={() => pick({ color: '' })}>رنگ پیش‌فرض</Button> : null}
          </Space>
        </Col>
      </Row>
      <div className="anb-muted" style={{ fontSize: 12, marginTop: 8 }}>
        این تنظیم برای حساب شما ذخیره می‌شود و بلافاصله اعمال می‌گردد.
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [activeTab, setActiveTab] = usePageState<string>('settings:tab', 'company');
  useScrollRestore('settings');
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [msg, ctx] = message.useMessage();

  async function load() {
    const d = await apiGet<{ settings: any }>('/api/settings');
    setSettings(d.settings || {});
    form.setFieldsValue({
      ...d.settings,
      show_persian_numbers: d.settings?.show_persian_numbers === '1',
      show_persian_dates: d.settings?.show_persian_dates === '1',
      show_search: d.settings?.show_search === '1',
      print_show_group: d.settings?.print_show_group === '1',
      print_show_subgroup: d.settings?.print_show_subgroup === '1',
      print_show_serial: d.settings?.print_show_serial === '1',
      print_show_description: d.settings?.print_show_description !== '0',
      print_show_code: d.settings?.print_show_code === '1',
      print_show_signatures: d.settings?.print_show_signatures === '1',
      print_show_background: d.settings?.print_show_background === '1',
      proforma_show_signatures: d.settings?.proforma_show_signatures !== '0',
      theme_dark: d.settings?.theme_dark === '1',
      scan_enabled: d.settings?.scan_enabled !== '0',
      scan_auto_flush: d.settings?.scan_auto_flush === '1',
      group_code_auto: d.settings?.group_code_auto !== '0',
      sms_enabled: d.settings?.sms_enabled === '1',
      // اسلایدرها عدد می‌خواهند ولی تنظیمات به‌صورت رشته ذخیره می‌شوند
      login_bg_blur: Number(d.settings?.login_bg_blur ?? 10),
      login_bg_overlay: Number(d.settings?.login_bg_overlay ?? 0.55),
    });
  }

  useEffect(() => { load(); }, []);

  async function save() {
    const v = await form.validateFields();
    const patch: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) {
      if (val === undefined) continue;
      if (typeof val === 'boolean') patch[k] = val ? '1' : '0';
      else if (typeof val === 'object' && val !== null && 'toHexString' in (val as any)) patch[k] = (val as any).toHexString();
      else if (typeof val === 'object' && val !== null && (val as any).target) patch[k] = (val as any).target.value;
      else patch[k] = val;
    }
    setSaving(true);
    try {
      const d = await apiSend<{ settings: any }>('/api/settings', 'PUT', patch);
      setSettings(d.settings);
      msg.success('تنظیمات ذخیره شد');
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  function logoUpload(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      form.setFieldValue('company_logo', dataUrl);
      // پیش‌نمایش فوری، بدون نیاز به ذخیره
      setSettings((prev) => ({ ...prev, company_logo: dataUrl }));
      msg.success('لوگو بارگذاری شد؛ برای ذخیره دکمه ذخیره تنظیمات را بزنید');
    };
    reader.readAsDataURL(file);
    return false;
  }

  /** بارگذاری تصویر برای فیلدهای صفحهٔ ورود (لوگو / پس‌زمینه) */
  function imageUpload(field: 'login_logo' | 'login_bg', file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      form.setFieldValue(field, dataUrl);
      setSettings((prev) => ({ ...prev, [field]: dataUrl }));
      msg.success('تصویر بارگذاری شد؛ برای ذخیره دکمهٔ «ذخیره تنظیمات» را بزنید');
    };
    reader.readAsDataURL(file);
    return false;
  }

  function clearImage(field: 'login_logo' | 'login_bg') {
    form.setFieldValue(field, '');
    setSettings((prev) => ({ ...prev, [field]: '' }));
    msg.success('تصویر برداشته شد؛ برای ذخیره دکمهٔ «ذخیره تنظیمات» را بزنید');
  }

  return (
    <div>
      {ctx}
      <div className="anb-page-title">
        <div>
          <h2>تنظیمات</h2>
          <div className="anb-muted">مشخصات شرکت، نمایش، چاپ، الگوی شماره اسناد، شبکه و پوسته</div>
        </div>
        <Space>
          <Button icon={<ReloadOutlined />} onClick={load}>بازخوانی</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>ذخیره تنظیمات</Button>
        </Space>
      </div>

      <Form form={form} layout="vertical">
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'company',
              label: 'مشخصات شرکت',
              children: (
                <>
                <Card size="small" className="anb-card">
                  <Row gutter={12}>
                    <Col xs={24} md={12}>
                      <Form.Item name="company_name" label="نام شرکت"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="company_phone" label="تلفن"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="company_mobile" label="شماره همراه"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="set_title" label="عنوان مجموعه"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="company_address" label="آدرس"><Input.TextArea rows={2} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="seller_name" label="نام فروشنده"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="postal_code" label="کد پستی"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="national_id" label="شناسه ملی / شماره ثبت"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="economic_code" label="شماره اقتصادی (در چاپ نمایش داده نمی‌شود)"><Input /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <div className="anb-muted" style={{ marginBottom: 4 }}>لوگو</div>
                      <Upload beforeUpload={logoUpload} maxCount={1} accept="image/*" showUploadList={false}>
                        <Button icon={<UploadOutlined />}>انتخاب تصویر لوگو</Button>
                      </Upload>
                      {/* مقدار لوگو در فرم نگه داشته می‌شود؛ Upload پراپ value را نمی‌پذیرد */}
                      <Form.Item name="company_logo" noStyle hidden>
                        <Input />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <div className="anb-muted" style={{ marginBottom: 4 }}>پیش‌نمایش لوگو</div>
                      {settings.company_logo ? (
                        <img src={settings.company_logo} alt="logo" style={{ height: 48, objectFit: 'contain', border: '1px solid #eee', borderRadius: 6 }} />
                      ) : (
                        <span className="anb-muted">لوگویی بارگذاری نشده است</span>
                      )}
                    </Col>
                  </Row>
                </Card>

                <Card size="small" className="anb-card" title="صفحهٔ ورود (لوگو و پس‌زمینه)" style={{ marginTop: 12 }}>
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <div className="anb-muted" style={{ marginBottom: 6 }}>لوگوی صفحهٔ ورود</div>
                      <Space wrap>
                        <Upload
                          beforeUpload={(f) => imageUpload('login_logo', f as File)}
                          maxCount={1}
                          accept="image/*"
                          showUploadList={false}
                        >
                          <Button icon={<UploadOutlined />}>انتخاب لوگو</Button>
                        </Upload>
                        {settings.login_logo ? (
                          <Button icon={<DeleteOutlined />} onClick={() => clearImage('login_logo')}>حذف</Button>
                        ) : null}
                      </Space>
                      <div style={{ marginTop: 8 }}>
                        {settings.login_logo ? (
                          <img
                            src={settings.login_logo}
                            alt="لوگوی صفحهٔ ورود"
                            style={{
                              maxHeight: 56, maxWidth: 180, objectFit: 'contain', padding: 4,
                              background: '#fff', border: '1px solid var(--anb-border)', borderRadius: 8,
                            }}
                          />
                        ) : (
                          <span className="anb-muted" style={{ fontSize: 12 }}>
                            خالی بماند، لوگوی شرکت بالا (و در نبود آن آیکن پیش‌فرض) نمایش داده می‌شود.
                          </span>
                        )}
                      </div>
                      <Form.Item name="login_logo" noStyle hidden><Input /></Form.Item>
                    </Col>

                    <Col xs={24} md={8}>
                      <div className="anb-muted" style={{ marginBottom: 6 }}>تصویر پس‌زمینه (بلور می‌شود)</div>
                      <Space wrap>
                        <Upload
                          beforeUpload={(f) => imageUpload('login_bg', f as File)}
                          maxCount={1}
                          accept="image/*"
                          showUploadList={false}
                        >
                          <Button icon={<PictureOutlined />}>انتخاب تصویر</Button>
                        </Upload>
                        {settings.login_bg ? (
                          <Button icon={<DeleteOutlined />} onClick={() => clearImage('login_bg')}>حذف</Button>
                        ) : null}
                      </Space>
                      <div style={{ marginTop: 8 }}>
                        {settings.login_bg ? (
                          <div
                            style={{
                              width: 160, height: 56, borderRadius: 8, overflow: 'hidden',
                              border: '1px solid var(--anb-border)',
                              backgroundImage: `url("${settings.login_bg}")`,
                              backgroundSize: 'cover', backgroundPosition: 'center',
                              filter: `blur(${Number(settings.login_bg_blur || 0) / 4}px)`,
                            }}
                          />
                        ) : (
                          <span className="anb-muted" style={{ fontSize: 12 }}>
                            بدون تصویر، پس‌زمینهٔ گرادیان آبی روشن نمایش داده می‌شود.
                          </span>
                        )}
                      </div>
                      <Form.Item name="login_bg" noStyle hidden><Input /></Form.Item>
                    </Col>

                    <Col xs={24} md={8}>
                      <Form.Item name="login_title" label="عنوان روی کارت ورود">
                        <Input placeholder="سامانه انبارداری حرفه‌ای" />
                      </Form.Item>
                    </Col>
                  </Row>

                  <Divider orientation="right" style={{ fontSize: 12 }}>تنظیم نمایش پس‌زمینه</Divider>
                  <Row gutter={12}>
                    <Col xs={24} md={12}>
                      <Form.Item name="login_bg_blur" label="میزان بلور پس‌زمینه (پیکسل)">
                        <Slider min={0} max={30} step={1} marks={{ 0: 'بدون بلور', 10: '۱۰', 20: '۲۰', 30: '۳۰' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="login_bg_overlay" label="تیرگی لایهٔ روی تصویر (خوانایی بهتر)">
                        <Slider min={0} max={0.9} step={0.05} marks={{ 0: 'روشن', 0.55: 'متوسط', 0.9: 'تیره' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
                </>
              ),
            },
            {
              key: 'display',
              label: 'تنظیمات نمایش',
              children: (
                <Card size="small" className="anb-card">
                  <Row gutter={16}>
                    <Col xs={24} md={8}>
                      <Form.Item name="show_persian_numbers" label="نمایش اعداد به فارسی" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="show_persian_dates" label="نمایش تاریخ شمسی" valuePropName="checked"><Switch /></Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="round_numbers" label="تعداد رقم اعشار در چاپ"><InputNumber min={0} max={6} style={{ width: '100%' }} /></Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="font_family" label="فونت نرم‌افزار">
                        <Select options={[{ value: 'Vazirmatn', label: 'وزیرمتن' }, { value: 'Tahoma', label: 'Tahoma' }, { value: 'IRANSans', label: 'ایران‌سنس' }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="toolbar_size" label="اندازه آیکن نوار ابزار">
                        <Radio.Group options={[{ value: 'large', label: 'بزرگ' }, { value: 'small', label: 'کوچک' }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="show_search" label="نمایش کادر جستجو در فهرست‌ها" valuePropName="checked"><Switch /></Form.Item>
                    </Col>
                    <Col xs={24} md={16}>
                      <Form.Item
                        name="production_warehouse_mode"
                        label="انتخاب انبار در سند تولید کالا"
                        extra="حالت «یک انبار»: همان انبار برای محصول و مواد اولیه ثبت می‌شود."
                      >
                        <Radio.Group
                          options={[
                            { value: 'one', label: 'یک انبار برای همهٔ سند' },
                            { value: 'two', label: 'انبار محصول و انبار مواد اولیه جدا' },
                          ]}
                        />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              ),
            },
            {
              key: 'print',
              label: 'تنظیمات چاپ',
              children: (
                <Card size="small" className="anb-card">
                  <Row gutter={16}>
                    <Col xs={24} md={6}>
                      <Form.Item name="print_paper" label="کاغذ پیش‌فرض">
                        <Select options={[{ value: 'A4', label: 'A4' }, { value: 'A5', label: 'A5' }, { value: 'thermal', label: 'حرارتی' }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="print_logo_size" label="اندازه لوگو (پیکسل)"><InputNumber style={{ width: '100%' }} min={16} max={200} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="print_font_size" label="اندازه فونت گزارش/رسید"><InputNumber style={{ width: '100%' }} min={7} max={20} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="print_thermal_width" label="عرض کاغذ حرارتی (میلی‌متر)"><InputNumber style={{ width: '100%' }} min={40} max={110} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="print_thermal_font" label="اندازه فونت رسید حرارتی"><InputNumber style={{ width: '100%' }} min={6} max={16} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="border_style" label="نوع خط حاشیه">
                        <Select options={[{ value: 'solid', label: 'یک خط' }, { value: 'dashed', label: 'خط‌چین' }, { value: 'dotted', label: 'نقطه‌چین' }, { value: 'double', label: 'دولایه' }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="border_color" label="رنگ خط حاشیه">
                        <Input placeholder="#cbd5e1" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="bg_color" label="رنگ پس‌زمینه جداول چاپ">
                        <Input placeholder="#ffffff" />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Divider orientation="right" style={{ margin: '4px 0 12px', fontSize: 12 }}>اقلام قابل نمایش در چاپ</Divider>
                    </Col>
                    {[
                      ['print_show_group', 'نمایش نام گروه'],
                      ['print_show_subgroup', 'نمایش نام زیرگروه'],
                      ['print_show_serial', 'نمایش شرح فنی کالا'],
                      ['print_show_description', 'نمایش شرح کالا'],
                      ['print_show_code', 'نمایش کد کالا'],
                      ['print_show_signatures', 'نمایش امضاها'],
                      ['print_show_background', 'چاپ رنگ پس‌زمینه جداول'],
                    ].map(([name, label]) => (
                      <Col xs={12} md={8} key={name}>
                        <Form.Item name={name} label={label} valuePropName="checked"><Switch /></Form.Item>
                      </Col>
                    ))}
                    <Col xs={24}>
                      <Form.Item name="print_footer" label="متن ثابت پایین رسیدها"><Input.TextArea rows={2} /></Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Alert
                        type="info"
                        showIcon
                        message="تنظیمات پیشنهادی چاپ"
                        description="کاغذ A4 یا A5، Headers و Footers = Empty و گزینه Print Background Colors and Images فعال باشد. برای PDF از چاپگر Microsoft Print to PDF استفاده کنید."
                      />
                    </Col>
                  </Row>
                </Card>
              ),
            },
            {
              key: 'proforma',
              label: 'پیش فاکتور',
              children: (
                <Card size="small" className="anb-card">
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <Form.Item name="proforma_title" label="عنوان سند"><Input placeholder="پیش فاکتور فروش" /></Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="num_pattern_proforma" label="الگوی شماره پیش فاکتور"><Input placeholder="PF[N4]" /></Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="proforma_currency" label="واحد پول"><Input placeholder="ریال" /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="proforma_tax_rate" label="نرخ مالیات و عوارض (٪)"><InputNumber min={0} max={100} style={{ width: '100%' }} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="proforma_valid_days" label="اعتبار پیش‌فرض (روز)"><InputNumber min={0} style={{ width: '100%' }} /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="proforma_payment_terms" label="شرایط پرداخت پیش‌فرض"><Input placeholder="نقدی / غیرنقدی" /></Form.Item>
                    </Col>
                    <Col xs={24} md={6}>
                      <Form.Item name="proforma_show_signatures" label="نمایش مهر و امضا" valuePropName="checked">
                        <Switch />
                      </Form.Item>
                    </Col>
                    <Col xs={24}>
                      <Form.Item
                        name="proforma_footer"
                        label="پانویس پیش فاکتور"
                        extra="می‌توانید از {valid_until} (تاریخ اعتبار تا) و {date} (تاریخ صدور) استفاده کنید."
                      >
                        <Input.TextArea rows={2} placeholder="این فاکتور تا تاریخ {valid_until} معتبر است و …" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Alert
                    type="info"
                    showIcon
                    message="خروجی پیش فاکتور"
                    description="برای هر پیش فاکتور: پیش‌نمایش و چاپ (Save as PDF)، دانلود PDF مستقیم (در صورت نصب Chrome/Edge روی سرور) و خروجی اکسل. قالب چاپ به صورت A4 افقی است."
                  />
                </Card>
              ),
            },
            {
              key: 'signature',
              label: 'مهر و امضا',
              children: <SignatureSettings />,
            },
            {
              key: 'numbering',
              label: 'الگوی شماره اسناد',
              children: (
                <Card size="small" className="anb-card">
                  <Paragraph className="anb-muted" style={{ fontSize: 12 }}>
                    در الگو از <Text code>[N4]</Text> برای شماره ترتیبی (۴ رقم)، <Text code>[Y]</Text> سال، <Text code>[M]</Text> ماه و{' '}
                    <Text code>[D]</Text> روز استفاده کنید. مثال: <Text code>S[N4]</Text> → S0001
                  </Paragraph>
                  <Divider orientation="right" style={{ fontSize: 12 }}>کد خودکار گروه کالا</Divider>
                  <Paragraph className="anb-muted" style={{ fontSize: 12 }}>
                    کد «گروه کالا» هنگام ثبت گروه جدید (اگر خالی بماند) خودکار ساخته می‌شود و فهرست گروه‌ها
                    بر اساس همین کد مرتب می‌شود. مثال: الگوی <Text code>[N3]</Text> کدهای{' '}
                    <Text code>001</Text>، <Text code>002</Text>، … و الگوی <Text code>00[N1]</Text> کدهای{' '}
                    <Text code>001</Text>، <Text code>002</Text> می‌سازد.
                  </Paragraph>
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <Form.Item name="group_code_pattern" label="الگوی کد گروه" tooltip="[N3] = شماره ترتیبی ۳ رقمی، [Y] سال، [M] ماه، [D] روز">
                        <Input placeholder="[N3]" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="group_code_auto" label="تولید خودکار کد گروه" valuePropName="checked"
                        tooltip="اگر روشن باشد، برای گروه بدون کد به‌صورت خودکار کد ساخته می‌شود">
                        <Switch checkedChildren="بله" unCheckedChildren="خیر" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Divider orientation="right" style={{ fontSize: 12 }}>شماره اسناد</Divider>
                  <Row gutter={12}>
                    {Object.values(DOC_TYPES).map((d) => (
                      <Col xs={24} md={8} key={d.key}>
                        <Form.Item name={`num_pattern_${d.key}`} label={d.label}><Input placeholder="X[N4]" /></Form.Item>
                      </Col>
                    ))}
                    <Col xs={24} md={8}>
                      <Form.Item name="num_reset" label="بازنشانی شمارنده">
                        <Select options={[
                          { value: 'year', label: 'هر سال مالی (شمسی)' },
                          { value: 'month', label: 'هر ماه شمسی' },
                          { value: 'none', label: 'بدون بازنشانی' },
                        ]} />
                      </Form.Item>
                    </Col>
                  </Row>
                </Card>
              ),
            },
            {
              key: 'scanner',
              label: 'بارکدخوان',
              children: (
                <Card size="small" className="anb-card">
                  <Paragraph className="anb-muted" style={{ fontSize: 12 }}>
                    بارکدخوان‌های USB مثل <Text strong>Honeywell Voyager XP 1250g</Text> در سیستم به‌صورت
                    «کیبورد» شناسایی می‌شوند: کاراکترها را سریع تایپ می‌کنند و در پایان Enter می‌فرستند.
                    برنامه همین الگو را تشخیص می‌دهد و بارکد را در جای درست استفاده می‌کند:
                    اقلام سند، خروج سریع، فیلد بارکد کالا و جستجوی کالاهای انبار. اگر فوکوس روی هیچ کادر
                    متنی نباشد، بارکد کالا پیدا و صفحهٔ آن باز می‌شود.
                  </Paragraph>
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <Form.Item name="scan_enabled" label="فعال بودن بارکدخوان" valuePropName="checked"
                        tooltip="اگر خاموش باشد، برنامه تایپ سریع را به‌عنوان اسکن تفسیر نمی‌کند">
                        <Switch checkedChildren="روشن" unCheckedChildren="خاموش" />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="scan_min_len" label="حداقل طول بارکد" tooltip="کدهای کوتاه‌تر از این مقدار، اسکن شمرده نمی‌شوند">
                        <InputNumber min={1} max={32} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={8}>
                      <Form.Item name="scan_max_gap" label="بیشترین فاصلهٔ کلیدها (میلی‌ثانیه)"
                        tooltip="فاصلهٔ بین کلیدهای بارکدخوان معمولاً زیر ۳۰ مسی‌ثانیه است؛ تایپ دستی کندتر است">
                        <InputNumber min={10} max={500} step={10} style={{ width: '100%' }} />
                      </Form.Item>
                    </Col>
                  </Row>
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <Form.Item name="scan_auto_flush" label="بدون Enter در پایان بارکد" valuePropName="checked"
                        tooltip="اگر بارکدخوان شما در پایان کد Enter/Tab نمی‌فرستد، این گزینه را روشن کنید؛ کد بعد از توقف تایپ خودکار ثبت می‌شود">
                        <Switch checkedChildren="روشن" unCheckedChildren="خاموش" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="anb-muted" style={{ fontSize: 12 }}>
                    برای تست، از دکمهٔ «بارکدخوان» در نوار بالای برنامه استفاده کنید. تغییرات با دکمهٔ «ذخیره» پایین صفحه اعمال می‌شود.
                  </div>
                </Card>
              ),
            },
            {
              key: 'network',
              label: 'شبکه',
              children: (
                <Card size="small" className="anb-card">
                  <Alert
                    type="info"
                    showIcon
                    style={{ marginBottom: 12 }}
                    message="اجرای تحت شبکه"
                    description={
                      <div style={{ fontSize: 12 }}>
                        نرم‌افزار به‌صورت وب‌اپلیکیشن روی رایانه سرور اجرا می‌شود و همه کلاینت‌ها از طریق مرورگر به آدرس سرور وصل می‌شوند
                        (مثلاً <Text code>http://192.168.1.10:3000</Text>). فایل پایگاه داده روی سرور نگهداری می‌شود و
                        نیازی به نصب نرم‌افزار روی کلاینت‌ها نیست.
                      </div>
                    }
                  />
                  <Row gutter={12}>
                    <Col xs={24} md={8}>
                      <Form.Item name="network_mode" label="نقش این رایانه">
                        <Select options={[{ value: 'server', label: 'سرور (پایگاه داده میزبان)' }, { value: 'client', label: 'کلاینت' }]} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={16}>
                      <Form.Item name="network_db_path" label="مسیر پایگاه داده سرور" tooltip="در حالت کلاینت، آدرس سرور داده‌ها">
                        <Input placeholder="\\SERVER\\anbardari\\data\\inventory.db" />
                      </Form.Item>
                    </Col>
                  </Row>
                  <div className="anb-muted" style={{ fontSize: 12 }}>
                    تغییر پورت و تنظیمات اتصال از طریق <Text code>install.bat</Text> (ویندوز) یا{' '}
                    <Text code>./install.sh</Text> (لینوکس) انجام می‌شود؛ برای اجرای سرور: <Text code>npm start</Text>.
                    به‌روزرسانی برنامه نیز با <Text code>update.bat</Text> / <Text code>./update.sh</Text> انجام می‌گیرد.
                  </div>
                  <div className="anb-muted" style={{ fontSize: 12, marginTop: 6 }}>
                    بررسی سلامت نصب: <Text code>npm run doctor</Text> — وضعیت پورت، پایگاه داده، build و سرویس را نشان می‌دهد.
                  </div>
                </Card>
              ),
            },
            {
              key: 'theme',
              label: 'پوسته',
              children: (
                <Card size="small" className="anb-card">
                  <UserThemePanel />
                  <Divider orientation="right" style={{ fontSize: 12 }}>پیش‌فرض سیستم (برای کاربران بدون انتخاب شخصی)</Divider>
                  <Row gutter={16}>
                    <Col xs={24} md={12}>
                      <Form.Item name="theme_color" label="رنگ پیش‌فرض">
                        <Select options={THEMES.map((t) => ({ value: t.value, label: <Space><Tag color={t.value} /> {t.label}</Space> }))} />
                      </Form.Item>
                    </Col>
                    <Col xs={24} md={12}>
                      <Form.Item name="theme_dark" label="پوستهٔ تاریک پیش‌فرض" valuePropName="checked"><Switch /></Form.Item>
                    </Col>
                  </Row>
                  <Divider orientation="right" style={{ fontSize: 12 }}>پنل پیامکی (اختیاری)</Divider>
                  <Row gutter={16}>
                    <Col xs={24} md={6}><Form.Item name="sms_enabled" label="فعال‌سازی پنل پیامکی" valuePropName="checked"><Switch /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="sms_provider" label="نام شرکت ارائه‌دهنده"><Input /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="sms_sender" label="شماره فرستنده"><Input /></Form.Item></Col>
                    <Col xs={24} md={6}><Form.Item name="sms_username" label="نام کاربری پنل"><Input /></Form.Item></Col>
                  </Row>
                </Card>
              ),
            },
          ]}
        />
      </Form>
    </div>
  );
}
