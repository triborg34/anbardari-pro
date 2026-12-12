import type { Metadata, Viewport } from 'next';
import { AntdRegistry } from '@ant-design/nextjs-registry';
import Providers from '@/components/Providers';
import { getSessionUser } from '@/lib/auth';
import { getSetting } from '@/lib/settings';
import { normalizeColor, normalizeMode, themePalette } from '@/lib/theme';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'انبارداری حرفه‌ای',
  description: 'سیستم مدیریت انبار تحت شبکه',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // پوسته در سرور خوانده می‌شود تا صفحه بدون «پرش» رنگ (FOUC) باز شود
  const user = await getSessionUser().catch(() => null);
  const systemColor = normalizeColor(getSetting('theme_color', '#2563eb'), '#2563eb');
  const mode = normalizeMode(user?.theme_mode ?? (getSetting('theme_dark', '0') === '1' ? 'dark' : 'light'));
  const userColor = normalizeColor(user?.theme_color, '');
  const color = userColor || systemColor;
  const p = themePalette(mode);

  const cssVars: React.CSSProperties & Record<string, string> = {
    '--anb-primary': color,
    '--anb-bg': p.bg,
    '--anb-panel': p.panel,
    '--anb-panel-soft': p.panelSoft,
    '--anb-border': p.border,
    '--anb-popup-border': p.popupBorder,
    '--anb-text': p.text,
    '--anb-muted': p.muted,
    '--anb-header': p.header,
    '--anb-zebra': p.zebra,
    '--anb-hover': p.hover,
  };

  return (
    <html lang="fa" dir="rtl" data-theme={mode} style={cssVars}>
      <body>
        <AntdRegistry>
          <Providers initialTheme={{ mode, color: userColor, fallback: systemColor }} signedIn={!!user}>
            {children}
          </Providers>
        </AntdRegistry>
      </body>
    </html>
  );
}
