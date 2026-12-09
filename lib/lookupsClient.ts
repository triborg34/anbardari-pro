'use client';

import { useEffect, useState } from 'react';
import { apiGet } from './client';

export type Lookups = {
  persons: any[];
  person_groups: any[];
  warehouses: any[];
  units: any[];
  product_groups: any[];
  subgroups: any[];
  products: any[];
  formulas: any[];
};

const EMPTY: Lookups = {
  persons: [], person_groups: [], warehouses: [], units: [],
  product_groups: [], subgroups: [], products: [], formulas: [],
};

let cache: Lookups | null = null;
let inflight: Promise<Lookups> | null = null;
const listeners = new Set<(l: Lookups) => void>();

/**
 * باطل‌کردن کش تعاریف پس از ایجاد/ویرایش/حذف.
 * داده‌های تازه بلافاصله دوباره خوانده و به همهٔ کامپوننت‌های متصل داده می‌شود؛
 * اگر فقط کش پاک شود و دوباره خوانده نشود، لیست‌های کشویی (مثل «گروه» اشخاص)
 * تا رفرش صفحه خالی می‌مانند.
 */
export function invalidateLookups() {
  cache = null;
  inflight = null;
  if (typeof window === 'undefined') return;
  void loadLookups(true);
}

export function loadLookups(force = false): Promise<Lookups> {
  if (cache && !force) return Promise.resolve(cache);
  if (inflight && !force) return inflight;
  inflight = apiGet<Lookups>('/api/lookups')
    .then((d) => {
      cache = { ...EMPTY, ...d };
      listeners.forEach((l) => l(cache!));
      inflight = null;
      return cache!;
    })
    .catch(() => {
      inflight = null;
      return EMPTY;
    });
  return inflight;
}

export function useLookups(): Lookups {
  const [data, setData] = useState<Lookups>(cache || EMPTY);
  useEffect(() => {
    let alive = true;
    loadLookups().then((d) => alive && setData(d));
    const fn = (l: Lookups) => { if (alive) setData(l); };
    listeners.add(fn);
    return () => { alive = false; listeners.delete(fn); };
  }, []);
  return data;
}
