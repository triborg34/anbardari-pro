import { getSettings } from '@/lib/settings';
import LoginForm from './LoginForm';
import type { LoginBranding } from './LoginForm';

export const dynamic = 'force-dynamic';

function clampNum(v: unknown, min: number, max: number, fallback: number) {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export default function LoginPage() {
  const s = getSettings();

  // لوگو و پس‌زمینهٔ صفحهٔ ورود از تنظیمات می‌آید و قابل تعویض است:
  // «تنظیمات ← مشخصات شرکت ← صفحهٔ ورود»
  const branding: LoginBranding = {
    logo: s.login_logo || s.company_logo || '',
    bg: s.login_bg || '',
    blur: clampNum(s.login_bg_blur, 0, 30, 10),
    overlay: clampNum(s.login_bg_overlay, 0, 0.95, 0.55),
    title: s.login_title || s.set_title || 'سامانه انبارداری حرفه‌ای',
    company: s.company_name || '',
  };

  return <LoginForm branding={branding} />;
}
