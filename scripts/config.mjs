import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import net from 'node:net';

export const ROOT = process.cwd();
export const CONFIG_FILE = path.join(ROOT, 'server.config.json');

export const DEFAULTS = {
  port: 3000,
  host: '0.0.0.0',
  dataDir: 'data',
  secret: '',
  nodeEnv: 'production',
  sqlite: 'auto',
  autoBackupHours: 0,
  serviceName: 'anbardari',
  company: {
    name: '',
    phone: '',
    address: '',
  },
  installedAt: '',
  version: '',
};

export function newSecret() {
  return crypto.randomBytes(32).toString('hex');
}

export function loadConfig() {
  let fileCfg = {};
  try {
    if (fs.existsSync(CONFIG_FILE)) fileCfg = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
  } catch {
    fileCfg = {};
  }
  const env = process.env;
  const cfg = {
    ...DEFAULTS,
    ...fileCfg,
    company: { ...DEFAULTS.company, ...(fileCfg.company || {}) },
  };
  if (env.PORT) cfg.port = Number(env.PORT);
  if (env.HOST) cfg.host = env.HOST;
  if (env.ANB_DATA_DIR) cfg.dataDir = env.ANB_DATA_DIR;
  if (env.ANB_SECRET) cfg.secret = env.ANB_SECRET;
  if (!cfg.secret) cfg.secret = newSecret();
  if (!path.isAbsolute(cfg.dataDir)) cfg.dataDir = path.join(ROOT, cfg.dataDir);
  return cfg;
}

export function saveConfig(cfg) {
  fs.writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  return CONFIG_FILE;
}

export function dbPath(cfg) {
  return path.join(cfg.dataDir, 'inventory.db');
}

export function pkgVersion() {
  try {
    return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

export function localIPs() {
  const out = [];
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const ni of ifaces[name] || []) {
      if (ni.family === 'IPv4' && !ni.internal) out.push(ni.address);
    }
  }
  return out;
}

export function portFree(port, host = '0.0.0.0') {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => srv.close(() => resolve(true)));
    srv.listen(port, host === '0.0.0.0' ? '0.0.0.0' : host);
  });
}
