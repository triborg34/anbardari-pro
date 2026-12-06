#!/usr/bin/env node
/**
 * مدیریت سرویس systemd برای انبارداری
 *   node scripts/service.mjs install     نصب + فعال‌سازی + اجرا (شروع خودکار در بوت)
 *   node scripts/service.mjs restart
 *   node scripts/service.mjs stop
 *   node scripts/service.mjs status
 *   node scripts/service.mjs logs
 *   node scripts/service.mjs uninstall
 *   node scripts/service.mjs print        فقط نمایش محتوای فایل سرویس
 *   گزینه‌ها: --name anbardari  --no-enable  --dry-run
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { loadConfig, saveConfig, ROOT } from './config.mjs';
import { installService, serviceStatus, unitContent, unitPath, isSystemd } from './systemd.mjs';

const args = process.argv.slice(2);
const cmd = (args.find((a) => !a.startsWith('--')) || 'status').toLowerCase();
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d = '') => {
  const i = args.indexOf(`--${n}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};

const c = { reset: '\x1b[0m', bold: '\x1b[1m', dim: '\x1b[2m', green: '\x1b[32m', yellow: '\x1b[33m', red: '\x1b[31m', cyan: '\x1b[36m' };
const ok = (m) => console.log(`${c.green}✔${c.reset} ${m}`);
const info = (m) => console.log(`${c.cyan}ℹ${c.reset} ${m}`);
const warn = (m) => console.log(`${c.yellow}!${c.reset} ${m}`);
const die = (m) => { console.log(`${c.red}✖ ${m}${c.reset}`); process.exit(1); };

const cfg = { ...loadConfig(), serviceName: opt('name', loadConfig().serviceName || 'anbardari') };

if (process.platform === 'win32') {
  die('این اسکریپت برای systemd لینوکس است. در ویندوز از install.bat و سرویس NSSM استفاده کنید.');
}
if (!isSystemd()) die('systemd روی این سیستم در دسترس نیست.');

function sysctl(action) {
  return spawnSync('sudo', ['-n', 'systemctl', action, cfg.serviceName], { stdio: 'inherit' });
}

switch (cmd) {
  case 'print': {
    console.log(unitContent(cfg));
    break;
  }

  case 'install': {
    if (flag('dry-run')) {
      console.log(unitContent(cfg));
      console.log(`${c.dim}# برای نصب: sudo cp <فایل> ${unitPath(cfg.serviceName)}; sudo systemctl daemon-reload; sudo systemctl enable --now ${cfg.serviceName}${c.reset}`);
      break;
    }
    const res = installService(cfg, { enable: !flag('no-enable') });
    if (!res.ok) {
      if (res.needsRoot) {
        warn('دسترسی root نبود؛ فایل سرویس اینجا ساخته شد:');
        console.log(`   ${res.tmp}`);
        console.log(`\n   ${c.bold}دستورهای اجرا:${c.reset}`);
        console.log(`   sudo cp ${res.tmp} ${res.file}`);
        console.log(`   sudo systemctl daemon-reload`);
        console.log(`   sudo systemctl enable --now ${cfg.serviceName}`);
        process.exit(1);
      }
      die(res.stderr || 'نصب سرویس ناموفق بود.');
    }
    saveConfig({ ...cfg, serviceInstalled: true });
    if (flag('no-enable')) {
      ok(`فایل سرویس ساخته شد: ${res.file} (فعال‌سازی در بوت انجام نشد)`);
    } else {
      ok(`سرویس «${cfg.serviceName}» نصب، فعال و اجرا شد — در بوت خودکار بالا می‌آید.`);
    }
    info(`وضعیت: ${res.active || 'نامشخص'} | فایل: ${res.file}`);
    console.log(`\n  ${c.bold}دستورهای پرکاربرد:${c.reset}`);
    console.log(`    sudo systemctl status ${cfg.serviceName}`);
    console.log(`    sudo systemctl restart ${cfg.serviceName}`);
    console.log(`    sudo journalctl -u ${cfg.serviceName} -n 100 --no-pager`);
    console.log(`    http://localhost:${cfg.port}\n`);
    break;
  }

  case 'restart':
  case 'stop':
  case 'start': {
    const r = sysctl(cmd);
    if (r.status !== 0) die(`systemctl ${cmd} ناموفق بود`);
    ok(`systemctl ${cmd} ${cfg.serviceName}`);
    break;
  }

  case 'enable': {
    const r = sysctl('enable');
    if (r.status !== 0) die('فعال‌سازی ناموفق بود');
    ok('سرویس برای اجرا در بوت فعال شد');
    break;
  }

  case 'disable': {
    sysctl('disable');
    warn('سرویس از اجرا در بوت خارج شد (اما متوقف نمی‌شود)');
    break;
  }

  case 'status': {
    const st = serviceStatus(cfg);
    console.log(`  سرویس   : ${cfg.serviceName}`);
    console.log(`  فایل    : ${st.unit} ${fs.existsSync(st.unit) ? c.green + '(نصب‌شده)' + c.reset : c.yellow + '(نصب نشده)' + c.reset}`);
    console.log(`  بوت     : ${st.enabled || '—'}`);
    console.log(`  اجرا    : ${st.active || '—'}`);
    console.log(`  پورت    : ${cfg.port}`);
    console.log('');
    if (fs.existsSync(st.unit)) sysctl('status');
    else info('برای نصب: node scripts/service.mjs install');
    break;
  }

  case 'logs': {
    const lines = opt('lines', '100');
    const follow = flag('f') ? ['-f'] : [];
    const r = spawnSync('sudo', ['-n', 'journalctl', '-u', cfg.serviceName, '-n', lines, '--no-pager', ...follow], { stdio: 'inherit' });
    if (r.status !== 0) die('خواندن لاگ ناموفق بود');
    break;
  }

  case 'uninstall': {
    sysctl('stop');
    sysctl('disable');
    const file = unitPath(cfg.serviceName);
    const rm = spawnSync('sudo', ['-n', 'rm', '-f', file], { encoding: 'utf8' });
    spawnSync('sudo', ['-n', 'systemctl', 'daemon-reload'], { encoding: 'utf8' });
    if (rm.status !== 0) die('حذف فایل سرویس ناموفق بود');
    ok(`سرویس «${cfg.serviceName}» حذف شد (داده‌ها دست‌نخورده در ${cfg.dataDir})`);
    break;
  }

  default:
    console.log(`
  مدیریت سرویس systemd — انبارداری حرفه‌ای

    node scripts/service.mjs install     نصب، فعال‌سازی و اجرا (بوت خودکار)
    node scripts/service.mjs status      وضعیت
    node scripts/service.mjs restart     راه‌اندازی مجدد
    node scripts/service.mjs stop|start  توقف / اجرا
    node scripts/service.mjs enable      فعال‌سازی بوت
    node scripts/service.mjs logs -f     مشاهده لاگ
    node scripts/service.mjs print       نمایش محتوای فایل سرویس
    node scripts/service.mjs uninstall   حذف سرویس

  گزینه‌ها: --name <نام>  --no-enable  --dry-run
  محل پروژه: ${ROOT}
`);
}
