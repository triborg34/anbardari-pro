// تبدیل عدد به حروف فارسی، عربی و انگلیسی + تبدیل حروف عربی به فارسی

const FA_ONES = ['', 'یک', 'دو', 'سه', 'چهار', 'پنج', 'شش', 'هفت', 'هشت', 'نه'];
const FA_TEENS = ['ده', 'یازده', 'دوازده', 'سیزده', 'چهارده', 'پانزده', 'شانزده', 'هفده', 'هجده', 'نوزده'];
const FA_TENS = ['', '', 'بیست', 'سی', 'چهل', 'پنجاه', 'شصت', 'هفتاد', 'هشتاد', 'نود'];
const FA_HUNDREDS = ['', 'صد', 'دویست', 'سیصد', 'چهارصد', 'پانصد', 'ششصد', 'هفتصد', 'هشتصد', 'نهصد'];
const FA_SCALES = ['', ' هزار', ' میلیون', ' میلیارد', ' بیلیون'];

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const EN_SCALES = ['', ' thousand', ' million', ' billion', ' trillion'];

const AR_ONES = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
const AR_TEENS = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
const AR_TENS = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
const AR_HUNDREDS = ['', 'مئة', 'مئتان', 'ثلاثمئة', 'أربعمئة', 'خمسمئة', 'ستمئة', 'سبعمئة', 'ثمانمئة', 'تسعمئة'];
const AR_SCALES = ['', ' ألف', ' مليون', ' مليار'];

function threeFa(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(FA_HUNDREDS[h]);
  if (r >= 10 && r < 20) parts.push(FA_TEENS[r - 10]);
  else {
    const t = Math.floor(r / 10);
    const o = r % 10;
    if (t) parts.push(FA_TENS[t]);
    if (o) parts.push(FA_ONES[o]);
  }
  return parts.join(' و ');
}

function threeEn(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(EN_ONES[h] + ' hundred');
  if (r < 20 && r > 0) parts.push(EN_ONES[r]);
  else if (r >= 20) {
    const t = Math.floor(r / 10);
    const o = r % 10;
    parts.push(EN_TENS[t] + (o ? '-' + EN_ONES[o] : ''));
  }
  return parts.join(' ');
}

function threeAr(n: number): string {
  const parts: string[] = [];
  const h = Math.floor(n / 100);
  const r = n % 100;
  if (h) parts.push(AR_HUNDREDS[h]);
  if (r >= 10 && r < 20) parts.push(AR_TEENS[r - 10]);
  else {
    const t = Math.floor(r / 10);
    const o = r % 10;
    if (o) parts.push(AR_ONES[o]);
    if (t) parts.push(AR_TENS[t]);
  }
  return parts.join(' و ');
}

export function numberToWordsFa(input: number | string, currency?: 'rial' | 'toman'): string {
  let n = Math.abs(Math.floor(Number(String(input).replace(/[^\d.-]/g, '') || 0)));
  if (n === 0) return 'صفر' + suffix(currency);
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    words.push(threeFa(groups[i]) + FA_SCALES[i]);
  }
  return words.join(' و ') + suffix(currency);
}

function suffix(currency?: 'rial' | 'toman') {
  if (currency === 'rial') return ' ریال';
  if (currency === 'toman') return ' تومان';
  return '';
}

export function numberToWordsEn(input: number | string): string {
  let n = Math.abs(Math.floor(Number(String(input).replace(/[^\d.-]/g, '') || 0)));
  if (n === 0) return 'zero';
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    words.push(threeEn(groups[i]) + EN_SCALES[i]);
  }
  return words.join(' ');
}

export function numberToWordsAr(input: number | string): string {
  let n = Math.abs(Math.floor(Number(String(input).replace(/[^\d.-]/g, '') || 0)));
  if (n === 0) return 'صفر';
  const groups: number[] = [];
  while (n > 0) {
    groups.push(n % 1000);
    n = Math.floor(n / 1000);
  }
  const words: string[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    if (groups[i] === 0) continue;
    words.push(threeAr(groups[i]) + AR_SCALES[i]);
  }
  return words.join(' و ');
}

export function toPersianLetters(text: string): string {
  return String(text).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/ة/g, 'ه').replace(/ۀ/g, 'ه');
}

// ---------- IBAN / SHEBA ----------
const BANK_CODES: Record<string, string> = {
  '010': 'بانک مرکزی', '011': 'بانک صنعت و معدن', '012': 'بانک ملت', '013': 'بانک رفاه',
  '014': 'بانک مسکن', '015': 'بانک سپه', '016': 'بانک کشاورزی', '017': 'بانک ملی',
  '018': 'بانک تجارت', '019': 'بانک صادرات', '020': 'بانک ملت (توسعه صادرات)', '021': 'بانک پست بانک',
  '022': 'بانک توسعه تعاون', '051': 'موسسه اعتباری توسعه', '053': 'بانک پارسیان', '054': 'بانک پارسیان',
  '055': 'بانک اقتصاد نوین', '056': 'بانک سامان', '057': 'بانک پاسارگاد', '058': 'بانک سرمایه',
  '059': 'بانک سینا', '060': 'بانک مهر ایران', '061': 'بانک شهر', '062': 'بانک آینده',
  '063': 'بانک انصار', '069': 'بانک ایران زمین', '070': 'بانک حکمت ایرانیان', '078': 'بانک دی',
};

export function accountToSheba(account: string): { sheba?: string; bank?: string; error?: string } {
  const digits = String(account).replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 22) return { error: 'شماره حساب باید بین ۱۰ تا ۲۲ رقم باشد' };
  const bankCode = digits.slice(0, 3);
  const bank = BANK_CODES[bankCode];
  if (!bank) return { error: 'کد بانک (سه رقم اول) شناسایی نشد' };
  const rest = digits.slice(3);
  const bban = bankCode + '0'.repeat(Math.max(0, 19 - rest.length)) + rest.slice(-19);
  return { sheba: computeIban(bban), bank };
}

function computeIban(bban: string): string {
  const rearranged = bban + '1827' + '00';
  let rem = 0;
  for (const ch of rearranged) rem = (rem * 10 + Number(ch)) % 97;
  const check = String(98 - rem).padStart(2, '0');
  return `IR${check}${bban}`;
}

export function validateSheba(input: string): { valid: boolean; bank?: string; message: string } {
  const s = String(input).replace(/\s|-/g, '').toUpperCase();
  if (!/^IR\d{24}$/.test(s)) return { valid: false, message: 'قالب شبا نامعتبر است (IR + ۲۴ رقم)' };
  const bban = s.slice(4);
  const rearranged = bban + '1827' + s.slice(2, 4);
  let rem = 0;
  for (const ch of rearranged) rem = (rem * 10 + Number(ch)) % 97;
  const bank = BANK_CODES[bban.slice(0, 3)];
  return { valid: rem === 1, bank, message: rem === 1 ? 'شبا معتبر است' : 'رقم کنترلی شبا نامعتبر است' };
}
