#!/usr/bin/env node
/**
 * One-Click Local Launcher for Antigravity + MBCC × Shalom CDP Skin
 *
 * - Strictly local loopback (127.0.0.1 / localhost / ::1)
 * - Never modifies Antigravity binaries or app.asar
 * - If debug port is already listening: hot-applies the skin immediately
 * - If Antigravity is running without debug port: asks before restarting (or use --restart)
 * - Spawns Antigravity detached so closing the terminal keeps Antigravity open
 * - Waits for the workbench DOM to hydrate and applies the skin cleanly
 *
 * Usage:
 *   node scripts/launch-antigravity-with-skin.mjs [--port 9222] [--play-boot] [--restart] [--exe <path>]
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  assertLoopbackHost,
  formatHostForUrl,
  selectTarget,
  runCdpCommand
} from '../packages/cdp-skin-kit/cdp/cdp-controller.mjs';
import { buildCdpBundle } from '../packages/cdp-skin-kit/cdp/build-bundle.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const bundlePath = path.join(projectRoot, 'packages', 'cdp-skin-kit', 'dist', 'mbcc-shalom.bundle.js');

export function parseLaunchArgs(argv = []) {
  const opts = {
    host: '127.0.0.1',
    port: 9222,
    playBoot: false,
    noBoot: false,
    restart: false,
    rebuild: false,
    checkOnly: false,
    strictAutoplay: false,
    exePath: process.env.ANTIGRAVITY_EXE || '',
    urlFilter: '',
    timeoutSec: 35
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--play-boot') opts.playBoot = true;
    else if (arg === '--no-boot') opts.noBoot = true;
    else if (arg === '--restart') opts.restart = true;
    else if (arg === '--rebuild') opts.rebuild = true;
    else if (arg === '--check') opts.checkOnly = true;
    else if (arg === '--strict-autoplay') opts.strictAutoplay = true;
    else if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--exe' && argv[i + 1]) opts.exePath = argv[++i];
    else if (arg === '--filter' && argv[i + 1]) opts.urlFilter = argv[++i];
    else if (arg === '--timeout' && argv[i + 1]) opts.timeoutSec = Number(argv[++i]);
  }

  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error(`Invalid CDP port: ${opts.port}`);
  }
  opts.host = assertLoopbackHost(opts.host);
  return opts;
}

/**
 * Cold launch automatically plays the MBCC boot sequence once (unless --no-boot);
 * hot-reloading an already-open window skips boot unless --play-boot is explicitly requested.
 */
export function shouldAutoPlayBoot(opts, didColdLaunch) {
  if (opts?.noBoot) return false;
  return Boolean(opts?.playBoot || didColdLaunch);
}

/**
 * Builds Chromium/Electron launch arguments for Antigravity cold startup.
 * Includes `--autoplay-policy=no-user-gesture-required` by default so V2 Cinema
 * boot voice (`6.59s`) plays automatically at Act 5 without requiring a prior click.
 */
export function buildAntigravityLaunchArgs(opts = {}) {
  const args = [`--remote-debugging-port=${opts.port ?? 9222}`];
  if (!opts.strictAutoplay) {
    args.push('--autoplay-policy=no-user-gesture-required');
  }
  return args;
}

/**
 * Applies the skin once without interrupting an in-progress Boot cinema.
 * During cold boot, polls read-only `--diagnose` while React hydrates (the skin's
 * own MutationObserver tags landmarks underneath the Boot curtain). Only re-applies
 * if a hard page reload wiped the mounted runtime (`mounted === false`).
 */
export async function applySkinSafely({
  runCommand,
  host,
  port,
  urlFilter = '',
  playBoot = false,
  didColdLaunch = false,
  waitFn = sleep,
  maxReadyPolls = 12,
  maxHydratePolls = 10
}) {
  const baseArgs = ['--host', host, '--port', String(port)];
  if (urlFilter) baseArgs.push('--filter', urlFilter);

  // On cold launch, wait until document.body exists before injecting once
  if (didColdLaunch) {
    for (let i = 0; i < maxReadyPolls; i++) {
      try {
        const probe = await runCommand(['--diagnose', ...baseArgs]);
        if (probe?.result?.hasBody) break;
      } catch {
        // Page target may still be settling; retry briefly
      }
      await waitFn(300);
    }
  }

  const applyArgs = ['--apply', ...baseArgs];
  if (playBoot) applyArgs.push('--play-boot');
  let lastRes = await runCommand(applyArgs);

  if (!didColdLaunch) {
    return lastRes;
  }

  // Read-only hydration watch: NEVER re-call --apply while mounted === true,
  // because re-evaluating the bundle disposes the active Boot stage mid-animation.
  for (let i = 0; i < maxHydratePolls; i++) {
    const health = lastRes?.result?.status?.domHealth || lastRes?.result?.domHealth;
    const coreMatched = health?.coreMatched ?? health?.matched ?? 0;
    const coreTotal = health?.coreTotal ?? 4;
    if (coreMatched >= Math.min(3, coreTotal)) break;

    await waitFn(600);
    let diag;
    try {
      diag = await runCommand(['--diagnose', ...baseArgs]);
    } catch {
      continue;
    }

    if (diag?.result?.mounted === false && diag?.result?.hasBody !== false) {
      // Hard page reload/redirect occurred during cold launch -> re-mount cleanly
      lastRes = await runCommand(applyArgs);
      continue;
    }

    if (diag?.result) {
      lastRes = {
        ...diag,
        result: {
          ok: true,
          action: 'apply',
          status: diag.result
        }
      };
    }
  }

  return lastRes;
}

export function findAntigravityExecutable(explicitPath = '', env = process.env) {
  const candidates = [];
  if (explicitPath) candidates.push(explicitPath);

  const localAppData = env.LOCALAPPDATA || '';
  const programFiles = env.PROGRAMFILES || 'C:\\Program Files';
  const programFilesX86 = env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)';

  if (localAppData) {
    candidates.push(
      path.join(localAppData, 'Programs', 'antigravity', 'Antigravity.exe'),
      path.join(localAppData, 'Programs', 'Antigravity', 'Antigravity.exe')
    );
  }
  candidates.push(
    path.join(programFiles, 'Antigravity', 'Antigravity.exe'),
    path.join(programFilesX86, 'Antigravity', 'Antigravity.exe')
  );

  for (const p of candidates) {
    if (p && fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }

  // Fallback scan inside %LOCALAPPDATA%\Programs\antigravity
  if (localAppData) {
    const dir = path.join(localAppData, 'Programs', 'antigravity');
    if (fs.existsSync(dir)) {
      const files = fs.readdirSync(dir);
      const match = files.find((f) => /antigravity.*\.exe$/i.test(f) && !/unins/i.test(f));
      if (match) return path.join(dir, match);
    }
  }

  return null;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeDebugTargets(host, port) {
  const endpoint = `http://${formatHostForUrl(host)}:${port}/json/list`;
  try {
    const res = await fetch(endpoint, { signal: AbortSignal.timeout(1200) });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data) ? data : null;
  } catch {
    return null;
  }
}

function isAntigravityRunningWindows() {
  if (process.platform !== 'win32') return false;
  const r = spawnSync('tasklist', ['/FI', 'IMAGENAME eq Antigravity.exe', '/NH'], { encoding: 'utf8' });
  return typeof r.stdout === 'string' && /Antigravity\.exe/i.test(r.stdout);
}

export async function stopAntigravityWindows({
  platform = process.platform,
  runTaskkill = (args) => spawnSync('taskkill', args, { stdio: 'ignore' }),
  isRunning = isAntigravityRunningWindows,
  waitFn = sleep,
  gracefulPolls = 20,
  forcePolls = 15,
  pollIntervalMs = 400,
  settleMs = 1500,
  forceSettleMs = 2000
} = {}) {
  if (platform !== 'win32') return { forced: false, exitedCleanly: true };

  // 1. Graceful close first: wait up to ~8s so Electron + local auth/session stores flush cleanly
  runTaskkill(['/IM', 'Antigravity.exe']);
  for (let i = 0; i < gracefulPolls; i++) {
    await waitFn(pollIntervalMs);
    if (!isRunning()) {
      await waitFn(settleMs);
      return { forced: false, exitedCleanly: true };
    }
  }

  // 2. Fallback force-close remaining tray/helper processes, then verify process count drops to zero
  runTaskkill(['/IM', 'Antigravity.exe', '/T', '/F']);
  for (let i = 0; i < forcePolls; i++) {
    await waitFn(pollIntervalMs);
    if (!isRunning()) {
      await waitFn(forceSettleMs);
      return { forced: true, exitedCleanly: true };
    }
  }

  await waitFn(forceSettleMs);
  return { forced: true, exitedCleanly: !isRunning() };
}

function askYesNo(promptText) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(promptText, (answer) => {
      rl.close();
      resolve(/^y(es)?$/i.test(String(answer || '').trim()));
    });
  });
}

async function waitForPageTarget(host, port, urlFilter, timeoutSec) {
  const deadline = Date.now() + timeoutSec * 1000;
  let lastAmbiguousErr = null;
  while (Date.now() < deadline) {
    const targets = await probeDebugTargets(host, port);
    if (targets) {
      try {
        const picked = selectTarget(targets, urlFilter);
        if (picked) return picked;
        lastAmbiguousErr = null;
      } catch (err) {
        // Splash/helper pages may appear momentarily during cold boot; keep waiting until real workbench loads
        lastAmbiguousErr = err;
      }
    }
    await sleep(500);
  }
  if (lastAmbiguousErr) throw lastAmbiguousErr;
  return null;
}

async function main() {
  const opts = parseLaunchArgs(process.argv.slice(2));

  if (opts.checkOnly) {
    const exePath = findAntigravityExecutable(opts.exePath);
    console.log(
      JSON.stringify(
        {
          ok: true,
          mode: 'check',
          nodeVersion: process.version,
          bundleExists: fs.existsSync(bundlePath),
          detectedExe: exePath,
          targetHost: opts.host,
          targetPort: opts.port
        },
        null,
        2
      )
    );
    return;
  }

  if (opts.rebuild || !fs.existsSync(bundlePath)) {
    console.log('[MBCC-LAUNCH] 正在打包皮肤脚本...');
    buildCdpBundle();
  }

  // 1. Check if debug port is already listening
  const existingTargets = await probeDebugTargets(opts.host, opts.port);
  const didColdLaunch = !existingTargets;

  if (didColdLaunch) {
    const exePath = findAntigravityExecutable(opts.exePath);
    if (!exePath) {
      throw new Error(
        '未自动找到 Antigravity.exe。请通过 --exe "<你的 Antigravity.exe 路径>" 或环境变量 ANTIGRAVITY_EXE 指定。'
      );
    }

    // Check if Antigravity is already running without debug port
    if (isAntigravityRunningWindows()) {
      let shouldRestart = opts.restart;
      if (!shouldRestart) {
        console.log('[MBCC-LAUNCH] 检测到 Antigravity 已在普通模式运行（未开启 9222 调试口）。');
        shouldRestart = await askYesNo('是否关闭当前 Antigravity 并以「MBCC 主题模式」重新启动？[y/N]: ');
      }
      if (!shouldRestart) {
        console.log('[MBCC-LAUNCH] 已取消重启。你可以手动完全退出 Antigravity（含右下角托盘）后再次双击本脚本。');
        return;
      }
      console.log('[MBCC-LAUNCH] 正在退出旧的 Antigravity 进程...');
      await stopAntigravityWindows();
    }

    const launchArgs = buildAntigravityLaunchArgs(opts);
    console.log(`[MBCC-LAUNCH] 正在启动 Antigravity (${launchArgs.join(' ')})...`);
    const child = spawn(exePath, launchArgs, {
      cwd: path.dirname(exePath),
      detached: true,
      stdio: 'ignore',
      windowsHide: false
    });
    child.unref();

    console.log('[MBCC-LAUNCH] 等待工作台窗口就绪...');
    const target = await waitForPageTarget(opts.host, opts.port, opts.urlFilter, opts.timeoutSec);
    if (!target) {
      throw new Error(
        `等待 ${opts.timeoutSec} 秒后仍未检测到 http://${formatHostForUrl(opts.host)}:${opts.port} 页面目标。请确认没有残留的普通模式 Antigravity 托盘进程。`
      );
    }
    // Brief settle pause before probing document.body and injecting once
    await sleep(400);
  } else {
    console.log(`[MBCC-LAUNCH] 检测到 ${opts.host}:${opts.port} 已在线，直接热加载最新皮肤...`);
  }

  // 2. Apply skin once: cold launches auto-play Boot once as a curtain while React hydrates,
  // polling read-only --diagnose instead of re-injecting --apply (which would kill Boot mid-check).
  const playBootNow = shouldAutoPlayBoot(opts, didColdLaunch);
  const lastRes = await applySkinSafely({
    runCommand: runCdpCommand,
    host: opts.host,
    port: opts.port,
    urlFilter: opts.urlFilter,
    playBoot: playBootNow,
    didColdLaunch
  });

  const health = lastRes?.result?.status?.domHealth;
  console.log('');
  console.log('============================================================');
  console.log('  ✓ MBCC × Shalom (MBCC-S-017) 主题已挂载完成！');
  console.log(`  目标窗口 : ${lastRes?.targetTitle || '(Antigravity)'}`);
  if (health) {
    const coreLabel =
      typeof health.coreMatched === 'number'
        ? `核心 ${health.coreMatched}/${health.coreTotal} (${health.status}) · 总计 ${health.matched}/${health.total}`
        : `${health.matched}/${health.total} (${health.status})`;
    console.log(`  地标命中 : ${coreLabel}`);
  }
  console.log(`  开机演出 : ${playBootNow ? 'V2 Cinema 已自动播放 (ESC 可随时跳过)' : '热更新静默模式 (右下角 S-017 可重播)'}`);
  console.log('  提示     : 右下角 S-017 管三轨原声/切亮暗/暂停，点击新对话局徽印章可听轻哼，⏻ 一键花海休眠');
  console.log('============================================================');
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  main().catch((err) => {
    console.error(`[MBCC-LAUNCH] 失败: ${err.message}`);
    process.exitCode = 1;
  });
}
