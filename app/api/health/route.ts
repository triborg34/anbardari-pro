import { NextResponse } from 'next/server';
import { loadConfig } from '@/lib/serverConfig';
import { ensureAutoBackup } from '@/lib/autoBackup';

export const dynamic = 'force-dynamic';

export async function GET() {
  ensureAutoBackup();
  const cfg = loadConfig();
  return NextResponse.json({
    ok: true,
    app: 'anbardari-pro',
    version: cfg.version || '1.0.0',
    port: cfg.port,
    host: cfg.host,
    time: new Date().toISOString(),
  });
}
