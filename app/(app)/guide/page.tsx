'use client';

import React, { useMemo, useState } from 'react';
import { Card, Collapse, Divider, Input, Space, Tabs, Tag, Typography, Alert, Empty } from 'antd';
import {
  AppstoreOutlined, BarChartOutlined, BookOutlined, CloudDownloadOutlined, DatabaseOutlined,
  ExperimentOutlined, FileTextOutlined, HistoryOutlined, LoginOutlined, QuestionCircleOutlined,
  ScanOutlined, SettingOutlined, ShoppingCartOutlined, TeamOutlined, ToolOutlined, UserOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { GUIDE, guideTopicCount } from '@/lib/guide';
import type { GuideTopic } from '@/lib/guide';
import { faNum } from '@/lib/format';
import { usePageState, useScrollRestore } from '@/lib/pageState';

const { Paragraph, Text, Title } = Typography;

const ICONS: Record<string, React.ReactNode> = {
  login: <LoginOutlined />,
  app: <AppstoreOutlined />,
  scan: <ScanOutlined />,
  team: <TeamOutlined />,
  warehouse: <ShopOutlined />,
  appstore: <AppstoreOutlined />,
  experiment: <ExperimentOutlined />,
  database: <DatabaseOutlined />,
  doc: <FileTextOutlined />,
  cart: <ShoppingCartOutlined />,
  chart: <BarChartOutlined />,
  user: <UserOutlined />,
  history: <HistoryOutlined />,
  cloud: <CloudDownloadOutlined />,
  setting: <SettingOutlined />,
  tool: <ToolOutlined />,
  help: <QuestionCircleOutlined />,
};

function topicText(t: GuideTopic) {
  return [
    t.title,
    t.intro,
    ...t.sections.flatMap((s) => [s.heading, ...(s.body || []), ...(s.steps || []), s.note || '']),
  ]
    .join(' ')
    .toLowerCase();
}

function TopicCard({ topic }: { topic: GuideTopic }) {
  return (
    <Card
      size="small"
      className="anb-card"
      style={{ marginBottom: 12 }}
      title={
        <Space size={8}>
          <span style={{ color: 'var(--anb-primary)' }}>{ICONS[topic.icon || ''] || <BookOutlined />}</span>
          <span>{topic.title}</span>
        </Space>
      }
    >
      <Paragraph style={{ marginBottom: 10 }}>{topic.intro}</Paragraph>
      <Collapse
        size="small"
        defaultActiveKey={topic.sections.map((_, i) => String(i))}
        items={topic.sections.map((s, i) => ({
          key: String(i),
          label: <Text strong>{s.heading}</Text>,
          children: (
            <div>
              {s.body?.length ? (
                <ul style={{ margin: '0 0 8px', paddingInlineStart: 20 }}>
                  {s.body.map((b, k) => (
                    <li key={k} style={{ marginBottom: 4 }}>{b}</li>
                  ))}
                </ul>
              ) : null}
              {s.steps?.length ? (
                <ol style={{ margin: '0 0 8px', paddingInlineStart: 20 }}>
                  {s.steps.map((b, k) => (
                    <li key={k} style={{ marginBottom: 4 }}>{b}</li>
                  ))}
                </ol>
              ) : null}
              {s.note ? (
                <Alert type="info" showIcon style={{ marginTop: 6 }} message={s.note} />
              ) : null}
            </div>
          ),
        }))}
      />
    </Card>
  );
}

export default function GuidePage() {
  const [q, setQ] = usePageState<string>('guide:q', '');
  const [tab, setTab] = usePageState<string>('guide:tab', GUIDE[0].key);
  useScrollRestore('guide');

  const needle = q.trim().toLowerCase();

  const groups = useMemo(() => {
    if (!needle) return GUIDE;
    return GUIDE.map((g) => ({ ...g, topics: g.topics.filter((t) => topicText(t).includes(needle)) })).filter(
      (g) => g.topics.length > 0
    );
  }, [needle]);

  const total = guideTopicCount();

  return (
    <div>
      <div className="anb-page-title">
        <div>
          <h2>آموزش سیستم</h2>
          <div className="anb-muted">
            راهنمای کار با همهٔ بخش‌های برنامه — {faNum(total)} موضوع در {faNum(GUIDE.length)} گروه
          </div>
        </div>
        <Input.Search
          allowClear
          placeholder="جستجو در آموزش (مثلاً: پیش‌فاکتور، موجودی، بارکد)"
          style={{ width: 320 }}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginBottom: 12 }}
        message="این صفحه فقط راهنما است و هیچ داده‌ای را تغییر نمی‌دهد"
        description="هر کارت یک بخش از برنامه است. اگر چیزی را پیدا نکردید، از کادر جستجوی بالا استفاده کنید؛ نتیجه در همهٔ بخش‌ها جستجو می‌شود."
      />

      {needle ? (
        <div>
          <div className="anb-muted" style={{ marginBottom: 8 }}>
            نتیجهٔ جستجو برای «{q}»: {faNum(groups.reduce((s, g) => s + g.topics.length, 0))} موضوع
          </div>
          {groups.length ? (
            groups.map((g) => (
              <div key={g.key} style={{ marginBottom: 8 }}>
                <Divider orientation="right" style={{ fontSize: 12 }}>{g.title}</Divider>
                {g.topics.map((t) => (
                  <TopicCard key={t.key} topic={t} />
                ))}
              </div>
            ))
          ) : (
            <Empty description="موضوعی با این عبارت پیدا نشد" />
          )}
        </div>
      ) : (
        <Tabs
          activeKey={tab}
          onChange={setTab}
          items={GUIDE.map((g) => ({
            key: g.key,
            label: (
              <Space size={6}>
                <span>{g.title}</span>
                <Tag>{faNum(g.topics.length)}</Tag>
              </Space>
            ),
            children: (
              <div>
                {g.topics.map((t) => (
                  <TopicCard key={t.key} topic={t} />
                ))}
              </div>
            ),
          }))}
        />
      )}

      <Card size="small" className="anb-card" style={{ marginTop: 12 }}>
        <Title level={5} style={{ marginTop: 0 }}>میان‌برهای پرکاربرد</Title>
        <ul style={{ margin: 0, paddingInlineStart: 20 }}>
          <li>ورود کالا: انبارگردانی ← ورود کالا ← انتخاب انبار و شخص ← اسکن یا انتخاب کالا ← ثبت سند</li>
          <li>فروش: از هر صفحه کالا را به سبد اضافه کنید ← آیکن سبد در نوار بالا ← ساخت پیش‌فاکتور ← چاپ/PDF</li>
          <li>کنترل موجودی یک کالا: گزارشات ← کاردکس ← فیلتر کالا و بازهٔ تاریخ</li>
          <li>پشتیبان قبل از کارهای حساس: پشتیبان‌گیری ← ساخت نسخهٔ پشتیبان</li>
        </ul>
      </Card>
    </div>
  );
}
