'use client';

// سازگاری antd v5 با React 19؛ باید پیش از هر استفاده‌ای از antd ایمپورت شود
import '@ant-design/v5-patch-for-react-19';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ConfigProvider, App as AntApp, theme as antdTheme } from 'antd';
import faIR from 'antd/locale/fa_IR';
import ScanProvider from '@/components/ScanProvider';
import { DEFAULT_THEME, normalizeColor, normalizeMode, themePalette } from '@/lib/theme';
import type { ThemeMode, ThemePreference } from '@/lib/theme';

type ThemeCtxValue = {
  mode: ThemeMode;
  /** رنگ مؤثر (اعمال‌شده) */
  color: string;
  /** رنگ انتخابی خود کاربر؛ خالی یعنی رنگ پیش‌فرض سیستم */
  userColor: string;
  /** تغییر پوسته و ذخیرهٔ آن برای همین کاربر */
  setTheme: (patch: Partial<ThemePreference>) => Promise<void>;
  saving: boolean;
};

const ThemeCtx = createContext<ThemeCtxValue>({
  mode: DEFAULT_THEME.mode,
  color: DEFAULT_THEME.color,
  userColor: DEFAULT_THEME.color,
  setTheme: async () => {},
  saving: false,
});

export function useThemePref() {
  return useContext(ThemeCtx);
}

export default function Providers({
  children,
  initialTheme = DEFAULT_THEME,
  signedIn = false,
}: {
  children: React.ReactNode;
  initialTheme?: ThemePreference & { fallback?: string };
  signedIn?: boolean;
}) {
  const [mode, setMode] = useState<ThemeMode>(normalizeMode(initialTheme.mode));
  const [userColor, setUserColor] = useState<string>(normalizeColor(initialTheme.color, ''));
  const [fallbackColor, setFallbackColor] = useState<string>(normalizeColor(initialTheme.fallback, '#2563eb'));
  const [saving, setSaving] = useState(false);

  const color = userColor || fallbackColor;

  /** اعمال متغیرهای CSS + data-theme روی <html> تا استایل‌های دستی هم با پوسته هماهنگ شوند */
  const apply = useCallback((m: ThemeMode, c: string) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    const p = themePalette(m);
    root.dataset.theme = m;
    root.style.setProperty('--anb-primary', c);
    root.style.setProperty('--anb-bg', p.bg);
    root.style.setProperty('--anb-panel', p.panel);
    root.style.setProperty('--anb-panel-soft', p.panelSoft);
    root.style.setProperty('--anb-border', p.border);
    root.style.setProperty('--anb-popup-border', p.popupBorder);
    root.style.setProperty('--anb-text', p.text);
    root.style.setProperty('--anb-muted', p.muted);
    root.style.setProperty('--anb-header', p.header);
    root.style.setProperty('--anb-zebra', p.zebra);
    root.style.setProperty('--anb-hover', p.hover);
  }, []);

  useEffect(() => { apply(mode, color); }, [mode, color, apply]);

  const setTheme = useCallback(
    async (patch: Partial<ThemePreference>) => {
      const nextMode = patch.mode !== undefined ? normalizeMode(patch.mode) : mode;
      const nextUserColor = patch.color !== undefined ? normalizeColor(patch.color, '') : userColor;
      setMode(nextMode);
      setUserColor(nextUserColor);
      apply(nextMode, nextUserColor || fallbackColor);
      if (!signedIn) {
        // پیش از ورود، انتخاب فقط در مرورگر می‌ماند
        try { localStorage.setItem('anb-theme', JSON.stringify({ mode: nextMode, color: nextUserColor })); } catch { /* ignore */ }
        return;
      }
      try {
        setSaving(true);
        const res = await fetch('/api/auth/prefs', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: nextMode, color: nextUserColor }),
        });
        if (!res.ok) throw new Error('خطا در ذخیرهٔ پوسته');
      } catch {
        /* در صورت خطا پوسته در همان نشست فعال می‌ماند */
      } finally {
        setSaving(false);
      }
    },
    [mode, userColor, fallbackColor, apply, signedIn]
  );

  // پیش از ورود به سیستم: آخرین پوستهٔ انتخاب‌شده در همین مرورگر
  useEffect(() => {
    if (signedIn) return;
    try {
      const raw = localStorage.getItem('anb-theme');
      if (!raw) return;
      const v = JSON.parse(raw);
      setMode(normalizeMode(v?.mode));
      setUserColor(normalizeColor(v?.color, ''));
    } catch { /* ignore */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // رنگ پیش‌فرض سیستم ممکن است از تنظیمات سرور تغییر کند
  useEffect(() => {
    if (signedIn) return;
    fetch('/api/auth/me', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d) => {
        const c = normalizeColor(d?.settings?.theme_color, '');
        if (c) setFallbackColor(c);
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const palette = useMemo(() => themePalette(mode), [mode]);

  const value = useMemo<ThemeCtxValue>(
    () => ({ mode, color, userColor, setTheme, saving }),
    [mode, color, userColor, setTheme, saving]
  );

  return (
    <ThemeCtx.Provider value={value}>
      <ConfigProvider
        direction="rtl"
        locale={faIR}
        theme={{
          algorithm: mode === 'dark' ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
          token: {
            colorPrimary: color,
            colorLink: color,
            borderRadius: 8,
            fontFamily: "Vazirmatn, 'Segoe UI', Tahoma, sans-serif",
            colorBgLayout: palette.bg,
            colorBgContainer: palette.panel,
            colorBgElevated: palette.panel,
            colorBorder: mode === 'dark' ? palette.border : undefined,
            colorBorderSecondary: palette.border,
            colorText: palette.text,
            colorTextSecondary: palette.muted,
            fontSize: 13,
          },
          components: {
            Layout: {
              headerBg: palette.header,
              siderBg: '#0f172a',
              bodyBg: palette.bg,
            },
            Menu: { darkItemBg: '#0f172a', darkSubMenuItemBg: '#0b1220', darkItemSelectedBg: color },
            Table: { headerBg: mode === 'dark' ? palette.panelSoft : '#f8fafc', headerColor: mode === 'dark' ? palette.text : '#334155' },
            Card: { paddingLG: 16 },
          },
        }}
      >
        <AntApp>
          <ScanProvider>{children}</ScanProvider>
        </AntApp>
      </ConfigProvider>
    </ThemeCtx.Provider>
  );
}
