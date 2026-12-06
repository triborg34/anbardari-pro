import * as jalaaliNs from 'jalaali-js';
const jalaali: any = (jalaaliNs as any).default ?? jalaaliNs;

export const J_MONTHS = [
  'فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور',
  'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند',
];

const FA_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function faNum(input: any): string {
  if (input === null || input === undefined || input === '') return '';
  return String(input).replace(/[0-9]/g, (d) => FA_DIGITS[Number(d)]);
}

export function enNum(input: string): string {
  return String(input || '')
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}

export function isoToJalali(iso: string): { jy: number; jm: number; jd: number } {
  if (!iso) return { jy: 0, jm: 0, jd: 0 };
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number);
  return jalaali.toJalaali(y, m, d);
}

export function jalaliToISO(jy: number, jm: number, jd: number): string {
  const g = jalaali.toGregorian(jy, jm, jd);
  return `${g.gy}-${String(g.gm).padStart(2, '0')}-${String(g.gd).padStart(2, '0')}`;
}

export function formatJalali(iso: string, persian = true): string {
  if (!iso) return '';
  const { jy, jm, jd } = isoToJalali(iso);
  const s = `${jy}/${String(jm).padStart(2, '0')}/${String(jd).padStart(2, '0')}`;
  return persian ? faNum(s) : s;
}

export function formatJalaliLong(iso: string): string {
  if (!iso) return '';
  const { jy, jm, jd } = isoToJalali(iso);
  return `${faNum(jd)} ${J_MONTHS[jm - 1]} ${faNum(jy)}`;
}

export function jalaliMonthRange(jy: number, jm: number): { from: string; to: string } {
  const start = jalaliToISO(jy, jm, 1);
  const endJ = jalaali.jalaaliMonthLength(jy, jm);
  return { from: start, to: jalaliToISO(jy, jm, endJ) };
}

export function num(v: any, digits = 2): string {
  const n = Number(v || 0);
  if (Number.isInteger(n)) return n.toLocaleString('en-US');
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function money(v: any, persianDigits = false): string {
  const s = num(v, 0);
  return persianDigits ? faNum(s) : s;
}
