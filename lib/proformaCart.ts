'use client';

/**
 * «سبد پیش فاکتور»: از هر جای برنامه می‌توان کالا اضافه کرد و بعد همه را
 * یک‌جا به یک پیش فاکتور تبدیل کرد. در localStorage نگهداری می‌شود.
 */
import { useEffect, useState } from 'react';

export type CartLine = {
  key: string;
  product_id?: number | null;
  code?: string;
  name: string;
  description?: string;
  unit_name?: string;
  qty: number;
  price: number;
  discount: number;
  tax_rate: number;
};

const KEY = 'anb_proforma_cart_v1';

let cache: CartLine[] | null = null;
const listeners = new Set<(lines: CartLine[]) => void>();

function read(): CartLine[] {
  if (cache) return cache;
  try {
    const raw = localStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    cache = Array.isArray(arr) ? arr.filter((x: any) => x && x.name) : [];
  } catch {
    cache = [];
  }
  return cache || [];
}

function write(lines: CartLine[]) {
  cache = lines;
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* ignore */
  }
  listeners.forEach((l) => l(lines));
}

export function cartLines(): CartLine[] {
  if (typeof window === 'undefined') return [];
  return read();
}

export function newKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function addToCart(items: Array<Partial<CartLine> & { name: string }>) {
  const lines = [...read()];
  for (const it of items) {
    const pid = it.product_id ?? null;
    const idx = pid ? lines.findIndex((l) => l.product_id === pid) : -1;
    if (idx >= 0) {
      lines[idx] = { ...lines[idx], qty: (Number(lines[idx].qty) || 0) + (Number(it.qty) || 1) };
    } else {
      lines.push({
        key: newKey(),
        product_id: pid,
        code: it.code || '',
        name: it.name,
        description: it.description || '',
        unit_name: it.unit_name || '',
        qty: Number(it.qty) || 1,
        price: Number(it.price) || 0,
        discount: Number(it.discount) || 0,
        tax_rate: it.tax_rate === undefined ? 0 : Number(it.tax_rate) || 0,
      });
    }
  }
  write(lines);
  return lines;
}

export function removeFromCart(key: string) {
  write(read().filter((l) => l.key !== key));
}

export function updateCartLine(key: string, patch: Partial<CartLine>) {
  write(read().map((l) => (l.key === key ? { ...l, ...patch } : l)));
}

export function clearCart() {
  write([]);
}

export function useProformaCart() {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    setLines(read());
    const fn = (l: CartLine[]) => setLines(l);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);
  return {
    lines,
    count: lines.length,
    totalQty: lines.reduce((s, l) => s + (Number(l.qty) || 0), 0),
    add: addToCart,
    remove: removeFromCart,
    update: updateCartLine,
    clear: clearCart,
  };
}
