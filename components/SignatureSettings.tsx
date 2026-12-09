'use client';

import React, { useEffect, useState } from 'react';
import { Alert, Button, Card, Col, Divider, Image, Input, Row, Select, Space, Typography, Upload, message } from 'antd';
import { DeleteOutlined, SaveOutlined, UploadOutlined } from '@ant-design/icons';
import { apiGet, apiSend } from '@/lib/client';

const { Text, Paragraph } = Typography;

type SigData = { user_id: number; full_name?: string; signature?: string; stamp?: string; title?: string };

/**
 * مهر و امضای کاربر برای چاپ روی پیش فاکتور.
 * هر کاربری که به «پیش فاکتورها» دسترسی دارد می‌تواند مهر و امضای خودش را بارگذاری کند.
 */
export default function SignatureSettings() {
  const [data, setData] = useState<SigData | null>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [userId, setUserId] = useState<number | undefined>();
  const [signature, setSignature] = useState('');
  const [stamp, setStamp] = useState('');
  const [title, setTitle] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [canEditOthers, setCanEditOthers] = useState(false);
  const [msg, ctx] = message.useMessage();

  async function load(target?: number) {
    try {
      const d = await apiGet<any>(`/api/profile/signature${target ? `?user_id=${target}` : ''}`);
      const u: SigData = d.user || d.me;
      setData(u);
      setUserId(u.user_id);
      setSignature(u.signature || '');
      setStamp(u.stamp || '');
      setTitle(u.title || '');
      setUsers(d.users || []);
      setCanEditOthers(!!d.can_edit_others);
      setError('');
    } catch (e: any) {
      setError(e.message || 'دسترسی به مهر و امضا ندارید');
    }
  }

  useEffect(() => {
    load();
  }, []);

  function pick(file: File, setter: (v: string) => void, label: string) {
    if (file.size > 1_100_000) {
      msg.error(`حجم ${label} باید کمتر از ۱ مگابایت باشد`);
      return false;
    }
    const reader = new FileReader();
    reader.onload = () => setter(String(reader.result || ''));
    reader.readAsDataURL(file);
    return false;
  }

  async function save() {
    setSaving(true);
    try {
      const d = await apiSend<any>('/api/profile/signature', 'PUT', {
        user_id: userId,
        signature,
        stamp,
        title,
      });
      const u = d.user || d.me;
      setSignature(u.signature || '');
      setStamp(u.stamp || '');
      msg.success('مهر و امضا ذخیره شد');
      load(userId);
    } catch (e: any) {
      msg.error(e.message);
    } finally {
      setSaving(false);
    }
  }

  if (error) {
    return (
      <Card size="small" className="anb-card">
        <Alert type="warning" showIcon message="مهر و امضا" description={error} />
      </Card>
    );
  }

  return (
    <Card size="small" className="anb-card">
      {ctx}
      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="مهر و امضای من روی پیش فاکتور"
        description={
          <div style={{ fontSize: 12 }}>
            تصویر مهر و امضای خود را بارگذاری کنید؛ هنگام چاپ و PDF پیش فاکتور، تصویر شما در کادر «مهر و امضای فروشنده خدمات» قرار می‌گیرد.
            برای نتیجه بهتر از تصویر PNG با پس‌زمینه‌ی شفاف استفاده کنید (حداکثر ۱ مگابایت).
          </div>
        }
      />

      {canEditOthers && users.length > 0 && (
        <Row gutter={12} style={{ marginBottom: 8 }}>
          <Col xs={24} md={10}>
            <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>کاربر</div>
            <Select
              style={{ width: '100%' }}
              value={userId}
              onChange={(v) => load(v)}
              showSearch
              optionFilterProp="label"
              options={users.map((u: any) => ({
                value: u.id,
                label: `${u.full_name || u.username}${u.has_sign ? ' ✓' : ''}`,
              }))}
            />
          </Col>
          <Col xs={24} md={14}>
            <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>سمت / عنوان</div>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: مدیر فروش" />
          </Col>
        </Row>
      )}

      {!canEditOthers && (
        <Row gutter={12} style={{ marginBottom: 8 }}>
          <Col xs={24} md={12}>
            <div className="anb-muted" style={{ fontSize: 12, marginBottom: 4 }}>سمت / عنوان</div>
            <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="مثلاً: مدیر فروش" />
          </Col>
        </Row>
      )}

      <Row gutter={16}>
        <Col xs={24} md={12}>
          <Divider orientation="right" style={{ fontSize: 12 }}>تصویر امضا</Divider>
          <Space wrap>
            <Upload accept="image/*" showUploadList={false} beforeUpload={(f) => pick(f as File, setSignature, 'تصویر امضا')}>
              <Button icon={<UploadOutlined />}>انتخاب تصویر امضا</Button>
            </Upload>
            {signature && (
              <>
                <Button danger size="small" icon={<DeleteOutlined />} onClick={() => setSignature('')}>حذف</Button>
                <Image src={signature} height={54} style={{ border: '1px dashed #cbd5e1', borderRadius: 6, padding: 3, background: '#fff' }} />
              </>
            )}
          </Space>
          {!signature && <Paragraph className="anb-muted" style={{ fontSize: 11, marginTop: 6 }}>تصویری انتخاب نشده است.</Paragraph>}
        </Col>

        <Col xs={24} md={12}>
          <Divider orientation="right" style={{ fontSize: 12 }}>تصویر مهر</Divider>
          <Space wrap>
            <Upload accept="image/*" showUploadList={false} beforeUpload={(f) => pick(f as File, setStamp, 'تصویر مهر')}>
              <Button icon={<UploadOutlined />}>انتخاب تصویر مهر</Button>
            </Upload>
            {stamp && (
              <>
                <Button danger size="small" icon={<DeleteOutlined />} onClick={() => setStamp('')}>حذف</Button>
                <Image src={stamp} height={54} style={{ border: '1px dashed #cbd5e1', borderRadius: 6, padding: 3, background: '#fff' }} />
              </>
            )}
          </Space>
          {!stamp && <Paragraph className="anb-muted" style={{ fontSize: 11, marginTop: 6 }}>تصویری انتخاب نشده است.</Paragraph>}
        </Col>
      </Row>

      <Divider style={{ margin: '10px 0' }} />
      <Space>
        <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={save}>ذخیره مهر و امضا</Button>
        <Text type="secondary" style={{ fontSize: 11 }}>
          این تصاویر فقط روی پیش فاکتورهایی که خودتان صادر می‌کنید (یا برای شما انتخاب شود) چاپ می‌شود.
        </Text>
      </Space>
    </Card>
  );
}
