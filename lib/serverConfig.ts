import fs from 'fs';
import path from 'path';

export type ServerConfig = {
  port: number;
  host: string;
  dataDir: string;
  version: string;
  autoBackupHours: number;
  serviceName: string;
  company?: { name?: string; phone?: string; address?: string };
};

const DEFAULTS: ServerConfig = {
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '0.0.0.0',
  dataDir: 'data',
  version: '1.0.0',
  autoBackupHours: 0,
  serviceName: 'anbardari',
};

export function loadConfig(): ServerConfig {
  try {
    const file = path.join(process.cwd(), 'server.config.json');
    if (!fs.existsSync(file)) return DEFAULTS;
    const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
    return { ...DEFAULTS, ...raw };
  } catch {
    return DEFAULTS;
  }
}
