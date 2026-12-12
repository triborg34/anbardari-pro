'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { message } from 'antd';
import { apiGet } from '@/lib/client';
import { attachBarcodeGun, scanOptionsFrom } from '@/lib/barcodeGun';
import type { ScanOptions, ScanTarget } from '@/lib/barcodeGun';

type ScanCtx = {
  /** تنظیمات فعال بارکدخوان */
  options: ScanOptions;
  /** ثبت هدف اسکن برای صفحه/مودال جاری؛ خروجی = برداشتن ثبت */
  register: (target: ScanTarget) => () => void;
  /** آخرین کد اسکن‌شده (برای نمایش در نوار وضعیت یا تست) */
  lastScan: { code: string; at: number } | null;
};

const ScanContext = createContext<ScanCtx>({
  options: { enabled: true, minLength: 4, maxGap: 90, autoFlush: false },
  register: () => () => {},
  lastScan: null,
});

export function useScanner() {
  return useContext(ScanContext);
}

/**
 * ثبت هندلر اسکن در صفحهٔ جاری (یا مودالی که باز است).
 * آخرین ثبت‌شده اولویت دارد؛ با بستن مودال، ثبت آن برداشته می‌شود.
 */
export function useScanTarget(target: ScanTarget | null | undefined) {
  const { register } = useScanner();
  const ref = useRef(target);
  ref.current = target;
  useEffect(() => {
    if (!target) return;
    return register((code: string) => ref.current?.(code));
  }, [register, !!target]);
}

/**
 * شنوندهٔ سراسری بارکدخوان USB.
 * اگر صفحه هدفی ثبت نکرده باشد و فوکوس روی کادر متنی نباشد، بارکد به‌صورت
 * پیش‌فرض کالا را پیدا و صفحهٔ جزئیات آن را در تب جدید باز می‌کند.
 */
export default function ScanProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [msg, ctx] = message.useMessage();
  const [options, setOptions] = useState<ScanOptions>({ enabled: true, minLength: 4, maxGap: 90, autoFlush: false });
  const [lastScan, setLastScan] = useState<{ code: string; at: number } | null>(null);
  const handlers = useRef<ScanTarget[]>([]);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  // تنظیمات بارکدخوان (فعال/حداقل طول/سرعت تشخیص)
  useEffect(() => {
    apiGet<{ settings: Record<string, string> }>('/api/settings')
      .then((d) => setOptions(scanOptionsFrom(d.settings)))
      .catch(() => {});
  }, []);

  const register = useCallback((target: ScanTarget) => {
    handlers.current = [...handlers.current, target];
    return () => {
      handlers.current = handlers.current.filter((h) => h !== target);
    };
  }, []);

  // رفتار پیش‌فرض: باز کردن کالای اسکن‌شده
  const fallback = useCallback(
    async (code: string) => {
      setLastScan({ code, at: Date.now() });
      try {
        const d = await apiGet<{ rows: any[] }>(`/api/search/products?q=${encodeURIComponent(code)}`);
        const hit = (d.rows || []).find(
          (p: any) => p.barcode === code || p.code === code || p.serial === code || String(p.id) === code
        );
        if (hit) {
          msg.success(`کالا: ${hit.name}`);
          router.push(`/products/${hit.id}`);
          return;
        }
        msg.warning(`کالایی با بارکد «${code}» پیدا نشد`);
      } catch (e: any) {
        msg.error(e.message || 'خطا در جستجوی بارکد');
      }
    },
    [msg, router]
  );

  useEffect(() => {
    const detach = attachBarcodeGun(
      () => optionsRef.current,
      () => (handlers.current.length ? handlers.current[handlers.current.length - 1] : null),
      (code) => {
        setLastScan({ code, at: Date.now() });
        void fallback(code);
      }
    );
    return detach;
  }, [fallback]);

  const value = useMemo<ScanCtx>(() => ({ options, register, lastScan }), [options, register, lastScan]);

  return (
    <ScanContext.Provider value={value}>
      {ctx}
      {children}
    </ScanContext.Provider>
  );
}
