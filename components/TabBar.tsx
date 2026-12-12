'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Dropdown, Tabs, Tooltip } from 'antd';
import { CloseOutlined, ColumnWidthOutlined, MoreOutlined } from '@ant-design/icons';

export type TabItem = { key: string; label: string; pinned?: boolean };

const STORAGE_KEY = 'anb-open-tabs';
const MAX_TABS = 14;

/** تب‌های باز، بین رفرش‌های همان نشست مرورگر باقی می‌مانند */
function readTabs(): TabItem[] {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .filter((t) => t && typeof t.key === 'string' && typeof t.label === 'string')
      .map((t) => ({ key: t.key, label: t.label, pinned: !!t.pinned }));
  } catch {
    return [];
  }
}

function writeTabs(tabs: TabItem[]) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tabs));
  } catch {
    /* ignore */
  }
}

/** صفحه‌ها می‌توانند عنوان تب خودشان را عوض کنند (مثلاً نام کالا در تب جزئیات) */
const TitleCtx = createContext<{ setTitle: (label: string) => void }>({ setTitle: () => {} });

export function useTabTitle(label: string | null | undefined) {
  const { setTitle } = useContext(TitleCtx);
  useEffect(() => {
    if (label) setTitle(label);
  }, [label, setTitle]);
}

type Props = {
  /** مسیر فعلی (کلید تب فعال) */
  pathname: string;
  /** برچسب پیشنهادی برای مسیر فعلی */
  label: string;
  /** تب‌های ثابت که بسته نمی‌شوند */
  pinned?: { path: string; label: string }[];
  onNavigate: (path: string) => void;
};

const PINNED_DEFAULT = [{ path: '/dashboard', label: 'داشبورد' }];

export default function TabBar({ pathname, label, pinned = PINNED_DEFAULT, onNavigate }: Props) {
  const pinnedPaths = useMemo(() => pinned.map((p) => p.path), [pinned]);
  const [tabs, setTabs] = useState<TabItem[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setTabs(readTabs());
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) writeTabs(tabs);
  }, [tabs, ready]);

  // مسیر فعلی همیشه یک تب باز دارد + تب‌های ثابت (بدون تکرار)
  useEffect(() => {
    setTabs((prev) => {
      let next = prev.map((t) => (t.key === pathname ? { ...t, label } : t));
      if (!next.some((t) => t.key === pathname)) {
        next = [...next, { key: pathname, label, pinned: pinnedPaths.includes(pathname) }];
      }
      for (const p of pinned) {
        if (!next.some((t) => t.key === p.path)) {
          next = [{ key: p.path, label: p.label, pinned: true }, ...next];
        }
      }
      // حذف تب‌های تکراری (اگر پیش از این اضافه شده باشند)
      const seen = new Set<string>();
      next = next.filter((t) => {
        if (seen.has(t.key)) return false;
        seen.add(t.key);
        return true;
      });
      // سقف تعداد تب‌ها: قدیمی‌ترین تب غیرثابت بسته می‌شود
      while (next.length > MAX_TABS) {
        const idx = next.findIndex((t) => !t.pinned && t.key !== pathname);
        if (idx < 0) break;
        next = [...next.slice(0, idx), ...next.slice(idx + 1)];
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname, label]);

  // تب‌های ثابت ذخیره‌شده (از نشست قبلی) هم برچسب درست بگیرند
  useEffect(() => {
    setTabs((prev) =>
      prev.map((t) => {
        const p = pinned.find((x) => x.path === t.key);
        return p || t.pinned ? { ...t, label: p ? p.label : t.label, pinned: !!p || !!t.pinned } : t;
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setTitle = useCallback(
    (next: string) => {
      setTabs((prev) => prev.map((t) => (t.key === pathname ? { ...t, label: next } : t)));
    },
    [pathname]
  );

  const close = useCallback(
    (key: string) => {
      setTabs((prev) => {
        const next = prev.filter((t) => t.key !== key || t.pinned);
        if (key === pathname) {
          const idx = prev.findIndex((t) => t.key === key);
          const target = next[idx - 1] || next[idx] || next[next.length - 1];
          if (target) onNavigate(target.key);
          else onNavigate('/dashboard');
        }
        return next;
      });
    },
    [pathname, onNavigate]
  );

  const closeOthers = useCallback(() => {
    setTabs((prev) => prev.filter((t) => t.pinned || t.key === pathname));
  }, [pathname]);

  const closeAll = useCallback(() => {
    setTabs((prev) => prev.filter((t) => t.pinned));
    if (!pinnedPaths.includes(pathname)) onNavigate(pinned[0]?.path || '/dashboard');
  }, [pathname, pinned, pinnedPaths, onNavigate]);

  const items = useMemo(
    () =>
      tabs.map((t) => ({
        key: t.key,
        closable: !t.pinned,
        label: (
          <span className="anb-tab-label" title={t.label}>
            {t.label}
          </span>
        ),
      })),
    [tabs]
  );

  if (!ready) return null;

  return (
    <div className="anb-tabbar no-print">
      <TitleCtx.Provider value={{ setTitle }}>
        <Tabs
          type="editable-card"
          size="small"
          hideAdd
          activeKey={pathname}
          items={items as any}
          onChange={(k) => onNavigate(k)}
          onEdit={(key, action) => {
            if (action === 'remove') close(String(key));
          }}
          tabBarExtraContent={
            <Dropdown
              trigger={['click']}
              menu={{
                items: [
                  { key: 'others', label: 'بستن سایر تب‌ها', icon: <ColumnWidthOutlined /> },
                  { key: 'all', label: 'بستن همه', icon: <CloseOutlined /> },
                ],
                onClick: ({ key }) => (key === 'others' ? closeOthers() : closeAll()),
              }}
            >
              <Tooltip title="مدیریت تب‌ها">
                <button className="anb-tabbar-more" type="button" aria-label="مدیریت تب‌ها">
                  <MoreOutlined />
                </button>
              </Tooltip>
            </Dropdown>
          }
        />
      </TitleCtx.Provider>
    </div>
  );
}
