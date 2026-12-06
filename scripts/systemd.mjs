/** ساخت و نصب سرویس systemd برای سرور انبارداری */
import fs from 'node:fs';
import path from 'node:path';
import { execSync, spawnSync } from 'node:child_process';
import { loadConfig, ROOT } from './config.mjs';

export function unitPath(name) {
  return path.join('/etc/systemd/system', `${name}.service`);
}

export function unitContent(cfg) {
  const node = process.execPath;
  const serve = path.join(ROOT, 'scripts', 'serve.mjs');
  const envLines = [`Environment=NODE_ENV=production`, `Environment=ANB_DATA_DIR=${cfg.dataDir}`];
  if (cfg.sqlite === 'node') envLines.push('Environment=ANB_SQLITE=node:sqlite');
  else if (cfg.sqlite === 'better') envLines.push('Environment=ANB_SQLITE=better-sqlite3');
  return `[Unit]
Description=Anbardari Pro - Inventory Server (port ${cfg.port})
Documentation=file://${path.join(ROOT, 'README.md')}
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${ROOT}
ExecStart=${node} ${serve}
Restart=always
RestartSec=3
KillSignal=SIGINT
TimeoutStopSec=15
${envLines.join('\n')}
# در صورت اجرا با کاربر غیر root، مقادیر زیر را فعال کنید
#User=root
#Group=root

[Install]
WantedBy=multi-user.target
`;
}

export function isSystemd() {
  try {
    const r = spawnSync('systemctl', ['--version'], { encoding: 'utf8' });
    return r.status === 0;
  } catch {
    return false;
  }
}

export function installService(cfg, { enable = true, dryRun = false } = {}) {
  const file = unitPath(cfg.serviceName || 'anbardari');
  const content = unitContent(cfg);
  if (dryRun) return { ok: true, file, content, dryRun: true };

  const needsRoot = typeof process.getuid === 'function' && process.getuid() !== 0;
  if (needsRoot) {
    const tmp = path.join(ROOT, `${cfg.serviceName}.service`);
    fs.writeFileSync(tmp, content);
    const r = spawnSync('sudo', ['-n', 'cp', tmp, file], { encoding: 'utf8' });
    if (r.status !== 0) return { ok: false, file, content, needsRoot: true, tmp };
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* ignore */
    }
  } else {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  }

  const run = (args) => spawnSync('sudo', ['-n', 'systemctl', ...args], { encoding: 'utf8' });
  run(['daemon-reload']);
  if (enable) run(['enable', cfg.serviceName]);
  const started = run(['restart', cfg.serviceName]);
  const active = spawnSync('sudo', ['-n', 'systemctl', 'is-active', cfg.serviceName], { encoding: 'utf8' });
  return {
    ok: started.status === 0,
    file,
    content,
    active: (active.stdout || '').trim(),
    stderr: (started.stderr || '').trim(),
  };
}

export function serviceStatus(cfg) {
  const run = (args) => spawnSync('sudo', ['-n', 'systemctl', ...args], { encoding: 'utf8' });
  return {
    enabled: (run(['is-enabled', cfg.serviceName]).stdout || '').trim(),
    active: (run(['is-active', cfg.serviceName]).stdout || '').trim(),
    unit: unitPath(cfg.serviceName),
  };
}

export function overrideConfig(name) {
  const cfg = loadConfig();
  return { ...cfg, serviceName: name || cfg.serviceName || 'anbardari' };
}
