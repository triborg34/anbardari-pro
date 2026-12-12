'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * نگه‌داشتن وضعیت صفحه بین رفت‌وبرگشت‌ها (سیستم تب).
 * هر صفحه با یک کلید یکتا، فیلترها/انتخاب‌ها/تب فعال خود را در sessionStorage
 * نگه می‌دارد تا با بستن و باز کردن تب یا جابه‌جایی بین تب‌ها از نو تنظیم نشود.
 */
const PREFIX = 'anb-page:';

function read<T>(key: string): T | null {
  try {
    const raw = sessionStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* ignore (حالت خصوصی یا پر بودن حافظه) */
  }
}

/**
 * مثل useState ولی مقدار را در sessionStorage نگه می‌دارد.
 * رندر اول با مقدار اولیه انجام می‌شود و سپس مقدار ذخیره‌شده جایگزین می‌گردد
 * (برای پرهیز از اختلاف هیدریشن سرور و کلاینت).
 */
export function usePageState<T>(key: string, initial: T) {
  const [state, setState] = useState<T>(initial);
  const keyRef = useRef(key);
  keyRef.current = key;

  useEffect(() => {
    const saved = read<T>(key);
    if (saved !== null && saved !== undefined) setState(saved);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback((value: T | ((prev: T) => T)) => {
    setState((prev) => {
      const next = typeof value === 'function' ? (value as (p: T) => T)(prev) : value;
      write(keyRef.current, next);
      return next;
    });
  }, []);

  return [state, set] as const;
}

/**
 * بازگرداندن موقعیت اسکرول صفحه هنگام برگشت به همان تب.
 * کلید به‌صورت «مسیر + کلید محلی» استفاده می‌شود.
 */
export function useScrollRestore(key: string) {
  useEffect(() => {
    const scroller = document.scrollingElement || document.documentElement;
    const saved = read<number>(`scroll:${key}`);
    if (typeof saved === 'number' && saved > 0) {
      // بعد از رندر لیست‌ها
      setTimeout(() => window.scrollTo({ top: saved }), 60);
    }
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        write(`scroll:${key}`, scroller ? scroller.scrollTop : window.scrollY);
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** پاک‌کردن وضعیت ذخیره‌شدهٔ یک صفحه (مثلاً بعد از ذخیرهٔ تنظیمات) */
export function clearPageState(key: string) {
  try {
    sessionStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}
