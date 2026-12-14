'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Layout, Menu, Avatar, Dropdown, Button, Tag, Space, Modal, Form, Input, message, Tooltip, Drawer, Popover, Segmented,
} from 'antd';
import {
  AppstoreOutlined, TeamOutlined, ShopOutlined, InboxOutlined, UnorderedListOutlined,
  SwapOutlined, ExperimentOutlined, FileTextOutlined, SettingOutlined, HistoryOutlined,
  DatabaseOutlined, UserOutlined, LogoutOutlined, KeyOutlined, LockOutlined, SolutionOutlined,
  BarChartOutlined, ShopOutlined as ShopIcon, ToolOutlined, TagsOutlined, PartitionOutlined,
  ArrowLeftOutlined, MenuOutlined, ScanOutlined, DashboardOutlined, ImportOutlined, ApartmentOutlined,
  FireOutlined, CloudDownloadOutlined, InboxOutlined as Inbox, ExportOutlined, ShoppingCartOutlined,
  FileDoneOutlined, BgColorsOutlined, SunOutlined, MoonOutlined, CheckOutlined, BookOutlined,
} from '@ant-design/icons';
import { useThemePref } from '@/components/Providers';
import { THEME_COLORS } from '@/lib/theme';
import ProformaCartBadge from '@/components/ProformaCartBadge';
import TabBar from '@/components/TabBar';
import ScanTester from '@/components/ScanTester';
import { formatJalaliLong } from '@/lib/format';
import GlobalSearch from '@/components/GlobalSearch';

const { Header, Sider, Content } = Layout;

type NavItem = { key: string; label: string; icon?: React.ReactNode; href?: string; module: string };

const NAV: { title: string; items: NavItem[] }[] = [
  {
    title: 'عمومی',
    items: [
      { key: '/dashboard', label: 'داشبورد', icon: <DashboardOutlined />, module: 'dashboard' },
    ],
  },
  {
    title: 'تعاریف',
    items: [
      { key: '/persons', label: 'اشخاص', icon: <TeamOutlined />, module: 'persons' },
      { key: '/person-groups', label: 'گروه اشخاص', icon: <TagsOutlined />, module: 'person_groups' },
      { key: '/warehouses', label: 'انبارها', icon: <ShopOutlined />, module: 'warehouses' },
      { key: '/units', label: 'واحدها', icon: <UnorderedListOutlined />, module: 'units' },
    ],
  },
  {
    title: 'محصولات',
    items: [
      { key: '/products', label: 'کالاها و گروه‌ها', icon: <AppstoreOutlined />, module: 'products' },
      { key: '/formulas', label: 'فرمول تولید/تجزیه', icon: <ExperimentOutlined />, module: 'formulas' },
    ],
  },
  {
    title: 'انبارگردانی',
    items: [
      { key: '/stock', label: 'کالاهای انبار', icon: <DatabaseOutlined />, module: 'stock' },
      { key: '/documents/receipt', label: 'ورود کالا', icon: <InboxOutlined />, module: 'receipt' },
      { key: '/documents/issue', label: 'خروج کالا', icon: <ExportOutlined />, module: 'issue' },
      { key: '/documents/return_in', label: 'برگشت از ورود', icon: <ArrowLeftOutlined />, module: 'return_in' },
      { key: '/documents/return_out', label: 'برگشت از خروج', icon: <ArrowLeftOutlined rotate={180} />, module: 'return_out' },
      { key: '/documents/transfer', label: 'انتقال بین انبارها', icon: <SwapOutlined />, module: 'transfer' },
      { key: '/documents/production', label: 'تولید کالا', icon: <ExperimentOutlined />, module: 'production' },
      { key: '/documents/decomposition', label: 'تجزیه کالا', icon: <PartitionOutlined />, module: 'decomposition' },
      { key: '/documents/purchase_request', label: 'درخواست خرید', icon: <ShoppingCartOutlined />, module: 'purchase_request' },
      { key: '/quick-issue', label: 'خروج سریع (بارکد)', icon: <ScanOutlined />, module: 'quick_issue' },
    ],
  },
  {
    title: 'فروش',
    items: [
      { key: '/proformas', label: 'پیش فاکتورها', icon: <FileDoneOutlined />, module: 'proformas' },
    ],
  },
  {
    title: 'گزارشات',
    items: [
      { key: '/reports', label: 'گزارشات', icon: <BarChartOutlined />, module: 'reports' },
      { key: '/manager', label: 'نمای مدیریت انبارها', icon: <ApartmentOutlined />, module: 'manager' },
    ],
  },
  {
    title: 'مدیریت',
    items: [
      { key: '/users', label: 'کاربران', icon: <UserOutlined />, module: 'users' },
      { key: '/audit', label: 'تاریخچه عملیات', icon: <HistoryOutlined />, module: 'audit' },
      { key: '/backup', label: 'پشتیبان‌گیری', icon: <CloudDownloadOutlined />, module: 'backup' },
      { key: '/settings', label: 'تنظیمات', icon: <SettingOutlined />, module: 'settings' },
    ],
  },
  {
    title: 'امکانات',
    items: [
      { key: '/tools', label: 'ابزارها', icon: <ToolOutlined />, module: 'tools' },
      { key: '/guide', label: 'آموزش سیستم', icon: <BookOutlined />, module: 'guide' },
    ],
  },
];

export type ShellUser = {
  id: number;
  username: string;
  full_name: string;
  is_admin: boolean;
  permissions: string[];
  theme_mode?: string;
  theme_color?: string;
};

/**
 * تعویض پوستهٔ همین کاربر: روشن/تیره + رنگ اصلی.
 * انتخاب بلافاصله روی همین دستگاه اعمال و برای همین کاربر در سرور ذخیره می‌شود.
 */
function ThemeSwitcher() {
  const { mode, color, userColor, setTheme, saving } = useThemePref();
  const [busy, setBusy] = React.useState(false);

  const pick = async (patch: { mode?: 'light' | 'dark'; color?: string }) => {
    setBusy(true);
    try { await setTheme(patch); } finally { setBusy(false); }
  };

  const content = (
    <div style={{ width: 236 }}>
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
      <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>رنگ اصلی</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
        {THEME_COLORS.map((c) => (
          <Tooltip key={c.value} title={c.label}>
            <span
              onClick={() => pick({ color: c.value })}
              style={{
                width: 26,
                height: 26,
                borderRadius: 8,
                background: c.value,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                fontSize: 12,
                border: color === c.value ? '2px solid currentColor' : '1px solid rgba(0,0,0,.12)',
                outline: color === c.value ? `2px solid ${c.value}` : 'none',
                outlineOffset: 1,
              }}
            >
              {color === c.value ? <CheckOutlined /> : null}
            </span>
          </Tooltip>
        ))}
        {userColor ? (
          <Button size="small" type="text" onClick={() => pick({ color: '' })}>پیش‌فرض</Button>
        ) : null}
      </div>
      <div style={{ marginTop: 8, fontSize: 11, opacity: 0.6 }}>
        این انتخاب برای حساب شما ذخیره می‌شود.
      </div>
    </div>
  );

  return (
    <Popover content={content} title="پوسته" trigger="click" placement="bottomLeft">
      <Tooltip title="تغییر پوسته (روشن/تیره و رنگ)">
        <Button type="text" loading={busy || saving} icon={<BgColorsOutlined />}>
          {mode === 'dark' ? <MoonOutlined /> : <SunOutlined />}
        </Button>
      </Tooltip>
    </Popover>
  );
}

export default function AppShell({
  user,
  company,
  children,
}: {
  user: ShellUser;
  company: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [form] = Form.useForm();
  const [clock, setClock] = useState('');
  const [msg, ctx] = message.useMessage();

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      const t = now.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setClock(`${formatJalaliLong(now.toISOString())} — ${t}`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const allowed = useMemo(() => {
    const set = new Set<string>();
    for (const g of NAV) {
      for (const it of g.items) {
        // «آموزش سیستم» راهنماست و برای همهٔ کاربران باز است
        if (it.module === 'guide' || user.is_admin || user.permissions.includes(it.module)) set.add(it.key);
      }
    }
    return set;
  }, [user]);

  const menuItems = useMemo(
    () =>
      NAV.map((g) => {
        const items = g.items
          .filter((i) => allowed.has(i.key))
          .map((i) => ({ key: i.key, label: <Link href={i.key}>{i.label}</Link>, icon: i.icon }));
        if (!items.length) return null;
        return {
          key: g.title,
          label: g.title,
          type: 'group' as const,
          children: items,
        };
      }).filter(Boolean) as any,
    [allowed]
  );

  const selected = useMemo(() => {
    if (pathname.startsWith('/documents/')) return pathname;
    const match = ['/persons', '/person-groups', '/warehouses', '/units', '/products', '/formulas', '/stock',
      '/quick-issue', '/proformas', '/reports', '/manager', '/users', '/audit', '/backup', '/settings', '/tools',
      '/guide', '/dashboard'].find(
      (p) => pathname === p || pathname.startsWith(p + '/')
    );
    return match || pathname;
  }, [pathname]);

  /**
   * برچسب تب مسیر فعلی: نام آیتم منو، و برای صفحه‌های تودرتو
   * (مثل جزئیات کالا یا پیش‌فاکتور) نام والد + شناسه.
   */
  const tabLabel = useMemo(() => {
    const flat = NAV.flatMap((g) => g.items);
    const exact = flat.find((i) => i.key === pathname);
    if (exact) return exact.label;
    const parent = flat.find((i) => pathname.startsWith(i.key + '/'));
    const tail = pathname.split('/').filter(Boolean).pop() || '';
    if (parent) return `${parent.label} — ${tail}`;
    return pathname;
  }, [pathname]);

  async function doLogout() {
    await fetch('/api/auth/logout', { method: 'POST' });
    router.push('/login');
    router.refresh();
  }

  async function changePassword(values: any) {
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const data = await res.json();
    if (!res.ok) return msg.error(data.error || 'خطا');
    msg.success('رمز عبور تغییر کرد');
    setPwdOpen(false);
    form.resetFields();
  }

  const sideNav = (
    <Menu
      theme="dark"
      mode="inline"
      selectedKeys={[selected]}
      items={menuItems}
      style={{ borderInlineEnd: 'none' }}
      onClick={() => setMobileOpen(false)}
    />
  );

  return (
    <Layout className="anb-shell">
      {ctx}
      <Sider className="no-print anb-sider" width={236} collapsedWidth={0} breakpoint="lg" collapsed={collapsed}
        onCollapse={(c) => setCollapsed(c)}>
        <div className="anb-logo" onClick={() => router.push('/dashboard')}>
          <InboxOutlined style={{ fontSize: 20 }} />
          <span>انبارداری حرفه‌ای</span>
        </div>
        {sideNav}
      </Sider>

      <Layout style={{ minHeight: '100vh' }}>
        <Header className="anb-header no-print">
          <div className="anb-header-left">
            <Button type="text" icon={<MenuOutlined />} onClick={() => setMobileOpen(true)} style={{ display: 'none' }}
              className="mobile-menu-btn" />
            <Button type="text" icon={<ArrowLeftOutlined />} onClick={() => setCollapsed(!collapsed)} />
            <span style={{ fontWeight: 700, fontSize: 15 }}>{company}</span>
            {/* <Tag color="blue" style={{ marginInlineStart: 8 }}>تحت شبکه</Tag> */}
          </div>
          <div className="anb-header-right">
            <ProformaCartBadge canUse={user.is_admin || user.permissions.includes('proformas')} />
            {(user.is_admin || user.permissions.includes('manager') || user.permissions.includes('proformas')) && (
              <GlobalSearch canAddToProforma={user.is_admin || user.permissions.includes('proformas')} />
            )}
            <ScanTester />
            <ThemeSwitcher />
            <span className="anb-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{clock}</span>
            <Dropdown
              menu={{
                items: [
                  { key: 'pwd', label: 'تغییر رمز عبور', icon: <KeyOutlined /> },
                  { key: 'switch', label: 'تغییر کاربر', icon: <UserOutlined /> },
                  { type: 'divider' },
                  { key: 'logout', label: 'خروج', icon: <LogoutOutlined />, danger: true },
                ],
                onClick: ({ key }) => {
                  if (key === 'pwd') setPwdOpen(true);
                  if (key === 'switch' || key === 'logout') doLogout();
                },
              }}
            >
              <Space className="clickable">
                <Avatar style={{ background: '#2563eb' }} icon={<UserOutlined />} />
                <span>{user.full_name}</span>
                {user.is_admin && <Tag color="gold">مدیر</Tag>}
              </Space>
            </Dropdown>
          </div>
        </Header>

        <TabBar
          pathname={pathname}
          label={tabLabel}
          pinned={[{ path: '/dashboard', label: 'داشبورد' }]}
          onNavigate={(path) => router.push(path)}
        />

        <Content className="anb-page">{children}</Content>

        <div className="anb-statusbar no-print">
          <span>{clock}</span>
          <span>
            کاربر جاری: <b>{user.full_name}</b> ({user.username}) — نسخه ۱.۱
          </span>
        </div>
      </Layout>

      <Drawer placement="right" open={mobileOpen} onClose={() => setMobileOpen(false)} title="منو" width={260}>
        {sideNav}
      </Drawer>

      <Modal open={pwdOpen} title="تغییر رمز عبور" onCancel={() => setPwdOpen(false)} onOk={() => form.submit()} okText="ذخیره" cancelText="انصراف">
        <Form form={form} layout="vertical" onFinish={changePassword}>
          <Form.Item name="current" label="رمز فعلی" rules={[{ required: true }]}>
            <Input.Password prefix={<LockOutlined />} />
          </Form.Item>
          <Form.Item name="next" label="رمز جدید" rules={[{ required: true, min: 4 }]}>
            <Input.Password prefix={<KeyOutlined />} />
          </Form.Item>
        </Form>
      </Modal>
    </Layout>
  );
}
