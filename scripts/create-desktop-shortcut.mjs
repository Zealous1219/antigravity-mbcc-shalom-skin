#!/usr/bin/env node
/**
 * Zero-Dependency Windows Desktop Shortcut Creator for Antigravity × MBCC-S-017
 *
 * - Uses official Antigravity.exe icon (`Antigravity.exe,0`)
 * - Launches `launch-mbcc.cmd` minimized (`WindowStyle = 7`) so no terminal covers the screen
 *   while preserving taskbar visibility if a restart confirmation or error occurs
 * - Never touches Antigravity.exe or overwrites vanilla `Antigravity.lnk`
 * - Works cleanly under strict Windows PowerShell `AllSigned` policy (inline `-Command` + env vars)
 *
 * Usage:
 *   node scripts/create-desktop-shortcut.mjs [--dry-run] [--name "Antigravity (MBCC)"] [--desktop-dir <dir>] [--exe <path>] [--remove]
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { findAntigravityExecutable } from './launch-antigravity-with-skin.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

export const DEFAULT_SHORTCUT_NAME = 'Antigravity (MBCC)';

export function sanitizeShortcutName(name = DEFAULT_SHORTCUT_NAME) {
  const cleaned = String(name || DEFAULT_SHORTCUT_NAME)
    .replace(/\.lnk$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '')
    .trim();
  return cleaned || DEFAULT_SHORTCUT_NAME;
}

export function resolveWindowsDesktopDir({ explicitDir = '', platform = process.platform } = {}) {
  if (explicitDir) return path.resolve(explicitDir);
  if (platform === 'win32') {
    const r = spawnSync(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', "[Environment]::GetFolderPath('Desktop')"],
      { encoding: 'utf8', timeout: 5000 }
    );
    const detected = typeof r.stdout === 'string' ? r.stdout.trim() : '';
    if (detected) return path.resolve(detected);
  }
  return path.join(os.homedir(), 'Desktop');
}

export function parseShortcutArgs(argv = []) {
  const opts = {
    name: DEFAULT_SHORTCUT_NAME,
    desktopDir: '',
    exePath: process.env.ANTIGRAVITY_EXE || '',
    windowStyle: 7, // 7 = Minimized, 1 = Normal, 3 = Maximized
    extraArgs: '',
    dryRun: false,
    remove: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--remove') opts.remove = true;
    else if (arg === '--name' && argv[i + 1]) opts.name = argv[++i];
    else if (arg === '--desktop-dir' && argv[i + 1]) opts.desktopDir = argv[++i];
    else if (arg === '--exe' && argv[i + 1]) opts.exePath = argv[++i];
    else if (arg === '--args' && argv[i + 1]) opts.extraArgs = argv[++i];
    else if (arg === '--window-style' && argv[i + 1]) {
      const parsed = Number(argv[++i]);
      if (parsed === 1 || parsed === 3 || parsed === 7) opts.windowStyle = parsed;
    }
  }
  return opts;
}

export function buildShortcutPlan(opts = {}, { rootDir = projectRoot, detectedExe = null, desktopDir = null } = {}) {
  const safeName = sanitizeShortcutName(opts.name);
  const resolvedDesktop = desktopDir || resolveWindowsDesktopDir({ explicitDir: opts.desktopDir });
  const targetPath = path.join(rootDir, 'launch-mbcc.cmd');
  const exePath = detectedExe !== null ? detectedExe : findAntigravityExecutable(opts.exePath);
  const iconLocation = exePath ? `${exePath},0` : null;

  return {
    name: safeName,
    shortcutPath: path.join(resolvedDesktop, `${safeName}.lnk`),
    desktopDir: resolvedDesktop,
    targetPath,
    arguments: String(opts.extraArgs || ''),
    workingDirectory: rootDir,
    exePath,
    iconLocation,
    windowStyle: opts.windowStyle === 1 || opts.windowStyle === 3 ? opts.windowStyle : 7,
    description: 'Antigravity (MBCC x Shalom S-017 Theme)'
  };
}

export function createDesktopShortcut(argv = process.argv.slice(2)) {
  if (process.platform !== 'win32') {
    throw new Error('Desktop .lnk shortcut creation is only supported on Windows.');
  }

  const opts = parseShortcutArgs(argv);
  const plan = buildShortcutPlan(opts);

  if (opts.remove) {
    const existed = fs.existsSync(plan.shortcutPath);
    if (opts.dryRun) {
      return { ok: true, action: 'remove', dryRun: true, shortcutPath: plan.shortcutPath, currentlyExists: existed };
    }
    if (existed) fs.rmSync(plan.shortcutPath, { force: true });
    return { ok: true, action: 'remove', dryRun: false, shortcutPath: plan.shortcutPath, removed: existed };
  }

  if (!fs.existsSync(plan.targetPath)) {
    throw new Error(`Launcher script not found: ${plan.targetPath}`);
  }
  if (!plan.exePath) {
    throw new Error(
      'Antigravity.exe not detected for shortcut icon. Pass --exe "<path to Antigravity.exe>" or set ANTIGRAVITY_EXE.'
    );
  }

  if (opts.dryRun) {
    return {
      ok: true,
      action: 'create',
      dryRun: true,
      note: 'Dry-run only: no Desktop shortcut written.',
      ...plan
    };
  }

  if (!fs.existsSync(plan.desktopDir)) {
    throw new Error(`Desktop directory does not exist: ${plan.desktopDir}`);
  }

  const psScript = [
    '$ws = New-Object -ComObject WScript.Shell',
    '$sc = $ws.CreateShortcut($env:MBCC_SHORTCUT_PATH)',
    '$sc.TargetPath = $env:MBCC_TARGET_PATH',
    'if ($env:MBCC_ARGS) { $sc.Arguments = $env:MBCC_ARGS }',
    '$sc.WorkingDirectory = $env:MBCC_WORKDIR',
    '$sc.IconLocation = $env:MBCC_ICON_PATH',
    '$sc.WindowStyle = [int]$env:MBCC_WIN_STYLE',
    '$sc.Description = $env:MBCC_DESC',
    '$sc.Save()'
  ].join('; ');

  const res = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psScript], {
    encoding: 'utf8',
    timeout: 10000,
    env: {
      ...process.env,
      MBCC_SHORTCUT_PATH: plan.shortcutPath,
      MBCC_TARGET_PATH: plan.targetPath,
      MBCC_ARGS: plan.arguments,
      MBCC_WORKDIR: plan.workingDirectory,
      MBCC_ICON_PATH: plan.iconLocation,
      MBCC_WIN_STYLE: String(plan.windowStyle),
      MBCC_DESC: plan.description
    }
  });

  if (res.status !== 0) {
    const errMsg = (res.stderr || res.stdout || `exit code ${res.status}`).trim();
    throw new Error(`Failed to create desktop shortcut: ${errMsg}`);
  }

  const verified = fs.existsSync(plan.shortcutPath);
  if (!verified) {
    throw new Error(`Shortcut was not found after creation: ${plan.shortcutPath}`);
  }

  return {
    ok: true,
    action: 'create',
    dryRun: false,
    verified,
    ...plan
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  try {
    const result = createDesktopShortcut(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
  } catch (err) {
    console.error(`[shortcut] ${err.message}`);
    process.exitCode = 1;
  }
}
