import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import AdmZip from 'adm-zip';
import { all, getDb, closeDb, DB_FILE } from '@/lib/db';
import { requireUser, logAudit } from '@/lib/auth';
import { fail, ok } from '@/lib/api';
import { logBackup } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const BACKUP_DIR = path.join(process.cwd(), 'backup');

function ensureDir() {
  if (!fs.existsSync(BACKUP_DIR)) fs.mkdirSync(BACKUP_DIR, { recursive: true });
}

function stamp() {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/** نام فایل فقط در پوشهٔ backup پذیرفته می‌شود (بدون path traversal) */
function safePath(name: unknown): string | null {
  const base = path.basename(String(name || '')).trim();
  if (!base || base === '.' || base === '..' || base.includes('..')) return null;
  if (!/\.(zip|db)$/i.test(base)) return null;
  const full = path.resolve(BACKUP_DIR, base);
  if (path.dirname(full) !== path.resolve(BACKUP_DIR)) return null;
  return full;
}

function checkpoint() {
  try {
    getDb().pragma('wal_checkpoint(TRUNCATE)');
  } catch {
    /* ignore */
  }
}

function createBackup(kind: string, label: string, user: string) {
  ensureDir();
  checkpoint();
  const tag = label ? label.replace(/[^\w\u0600-\u06FF-]+/g, '_').slice(0, 40) : kind;
  const name = `EasyInventory_${stamp()}_A_${tag}.zip`;
  const target = path.join(BACKUP_DIR, name);
  const zip = new AdmZip();
  zip.addLocalFile(DB_FILE, '', 'InventoryDB.db');
  zip.writeZip(target);
  const size = fs.statSync(target).size;
  logBackup('backup', name, kind, size, user);
  return { file: name, size };
}

/* ─────────────────────────── فهرست / دانلود ─────────────────────────── */
export async function GET(req: NextRequest) {
  try {
    await requireUser('backup');
    const dl = req.nextUrl.searchParams.get('download');

    if (dl) {
      const full = safePath(dl);
      if (!full) return fail('نام فایل نامعتبر است');
      if (!fs.existsSync(full)) return fail('فایل پشتیبان پیدا نشد', 404);
      const buf = fs.readFileSync(full);
      const name = path.basename(full);
      // نام فایل ممکن است فارسی باشد؛ هدر HTTP فقط ASCII می‌پذیرد
      const ascii = name.replace(/[^\w.\-]+/g, '_') || 'backup.zip';
      const encoded = encodeURIComponent(name).replace(/['()]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
      return new NextResponse(new Uint8Array(buf), {
        headers: {
          'Content-Type': 'application/zip',
          'Content-Disposition': `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`,
          'Content-Length': String(buf.length),
          'Cache-Control': 'no-store',
        },
      });
    }

    // فهرست: فایل‌های واقعی پوشهٔ backup + تاریخچهٔ ثبت‌شده در پایگاه داده
    ensureDir();
    const history = all<any>('SELECT * FROM backups ORDER BY id DESC LIMIT 500');
    // نوع هر فایل از رکوردی خوانده می‌شود که خود فایل را ساخته (backup/upload)،
    // نه از رکوردهای بعدی مثل restore/delete که همین نام را دارند
    const byFile = new Map<string, any>();
    for (const h of history) {
      if (h.action !== 'backup' && h.action !== 'upload') continue;
      if (!byFile.has(h.file)) byFile.set(h.file, h);
    }

    const rows = fs
      .readdirSync(BACKUP_DIR)
      .filter((f) => /\.(zip|db)$/i.test(f))
      .map((f) => {
        const st = fs.statSync(path.join(BACKUP_DIR, f));
        const h = byFile.get(f);
        return {
          file: f,
          size: st.size,
          created_at: st.mtime.toISOString(),
          kind: h?.kind || 'manual',
          user: h?.user || '',
          exists: true,
        };
      })
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

    const totalSize = rows.reduce((s, r) => s + r.size, 0);
    return ok({ rows, totalSize, dir: BACKUP_DIR });
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}

/* ─────────────────────── ساخت / حذف / بازیابی ─────────────────────── */
export async function POST(req: NextRequest) {
  try {
    const user = await requireUser('backup');
    const contentType = req.headers.get('content-type') || '';

    // بارگذاری فایل زیپ پشتیبان از کامپیوتر کاربر (برای بازیابی نسخه‌ای که قبلاً دانلود شده)
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const f = form.get('file');
      if (!(f instanceof File)) return fail('فایلی انتخاب نشده است');
      if (!/\.zip$/i.test(f.name || '')) return fail('فقط فایل zip پشتیبان پذیرفته می‌شود');
      if (f.size > 300 * 1024 * 1024) return fail('حجم فایل بیشتر از ۳۰۰ مگابایت است');
      const buf = Buffer.from(await f.arrayBuffer());

      let valid = false;
      try {
        const check = new AdmZip(buf);
        valid = check
          .getEntries()
          .some((e) => !e.isDirectory && /\.(db|sqlite|sqlite3)$/i.test(e.entryName));
      } catch {
        valid = false;
      }
      if (!valid) return fail('این فایل زیپ معتبر نیست (پایگاه داده‌ای داخل آن نیست)');

      ensureDir();
      const tail = path.basename(f.name).replace(/[^\w.\-\u0600-\u06FF]+/g, '_').slice(-60);
      const name = `EasyInventory_${stamp()}_A_upload_${tail}`;
      fs.writeFileSync(path.join(BACKUP_DIR, name), buf);
      logBackup('upload', name, 'upload', buf.length, user.username);
      logAudit(user, 'بارگذاری فایل پشتیبان', 'backup', `${name} (${buf.length} بایت)`);
      return ok({ file: name, size: buf.length });
    }

    const body = await req.json();
    const action = String(body?.action || '');

    if (action === 'create') {
      const label = String(body.label || '').trim();
      const { file, size } = createBackup('manual', label, user.username);
      logAudit(user, 'ساخت نسخهٔ پشتیبان', 'backup', `${file} (${size} بایت)`);
      return ok({ file, size });
    }

    if (action === 'delete') {
      const full = safePath(body.file);
      if (!full) return fail('نام فایل نامعتبر است');
      if (!fs.existsSync(full)) return fail('فایل پشتیبان پیدا نشد', 404);
      const size = fs.statSync(full).size;
      fs.rmSync(full, { force: true });
      logBackup('delete', path.basename(full), 'manual', size, user.username);
      logAudit(user, 'حذف نسخهٔ پشتیبان', 'backup', path.basename(full));
      return ok();
    }

    if (action === 'restore') {
      const full = safePath(body.file);
      if (!full) return fail('نام فایل نامعتبر است');
      if (!fs.existsSync(full)) return fail('فایل پشتیبان پیدا نشد', 404);

      const zip = new AdmZip(full);
      const entries = zip.getEntries().filter((e) => !e.isDirectory);
      const entry = entries.find((e) => /\.(db|sqlite|sqlite3)$/i.test(e.entryName)) || entries[0];
      if (!entry) return fail('این فایل پشتیبان معتبر نیست (پایگاه داده‌ای داخل آن نیست)');

      // ۱) نسخهٔ ایمن از وضعیت فعلی، پیش از بازنویسی
      ensureDir();
      checkpoint();
      const safety = `EasyInventory_${stamp()}_A_before_restore.zip`;
      const z0 = new AdmZip();
      z0.addLocalFile(DB_FILE, '', 'InventoryDB.db');
      z0.writeZip(path.join(BACKUP_DIR, safety));
      const safetySize = fs.statSync(path.join(BACKUP_DIR, safety)).size;

      // ۲) نوشتن پایگاه دادهٔ نسخهٔ پشتیبان در فایل موقت
      const tmp = `${DB_FILE}.restore-tmp`;
      fs.writeFileSync(tmp, zip.readFile(entry));

      // ۳) بستن پایگاه داده، حذف WAL/SHM قدیمی و جاگذاری نسخهٔ جدید
      closeDb();
      for (const suffix of ['-wal', '-shm']) {
        try {
          fs.rmSync(DB_FILE + suffix, { force: true });
        } catch {
          /* ignore */
        }
      }
      fs.copyFileSync(tmp, DB_FILE);
      fs.rmSync(tmp, { force: true });

      // ۴) ثبت در تاریخچه (این فراخوانی پایگاه داده را با ساختار جدید دوباره باز می‌کند)
      logBackup('restore', path.basename(full), 'manual', fs.statSync(full).size, user.username);
      logBackup('backup', safety, 'before_restore', safetySize, user.username);
      logAudit(user, 'بازیابی نسخهٔ پشتیبان', 'backup', `${path.basename(full)} (نسخهٔ ایمن: ${safety})`);
      return ok({ restored: path.basename(full), safety });
    }

    return fail('دستور نامعتبر است');
  } catch (e: any) {
    return fail(e.message || 'خطا', e.status || 500);
  }
}
