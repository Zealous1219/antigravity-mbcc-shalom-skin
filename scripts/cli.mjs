#!/usr/bin/env node
/**
 * Cross-Platform Zero-Policy CLI for MBCC × Shalom Antigravity Skin Suite
 * Works cleanly even on Windows systems with strict PowerShell AllSigned policy.
 *
 * Usage:
 *   node scripts/cli.mjs build
 *   node scripts/cli.mjs test
 *   node scripts/cli.mjs preview
 *   node scripts/cli.mjs launch [--port 9222] [--play-boot] [--restart]
 *   node scripts/cli.mjs shortcut [--dry-run] [--name "Antigravity (MBCC)"] [--remove]
 *   node scripts/cli.mjs cdp-dry-run [--port 9222]
 *   node scripts/cli.mjs cdp-apply [--port 9222] [--play-boot]
 *   node scripts/cli.mjs cdp-toggle [--port 9222]
 *   node scripts/cli.mjs cdp-restore [--port 9222]
 *   node scripts/cli.mjs cdp-diagnose [--port 9222]
 *   node scripts/cli.mjs cdp-inspect [--port 9222] [--tag chat|newchat]
 *   node scripts/cli.mjs plugin-install [--dry-run] [--plugins-root <path>]
 *   node scripts/cli.mjs plugin-uninstall [--dry-run] [--plugins-root <path>]
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildCdpBundle } from '../packages/cdp-skin-kit/cdp/build-bundle.mjs';
import { buildMcpUi } from '../packages/mcp-sidecar-app/ui/build-ui.mjs';
import { runCdpCommand } from '../packages/cdp-skin-kit/cdp/cdp-controller.mjs';
import { createDesktopShortcut } from './create-desktop-shortcut.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const PLUGIN_FILES = [
  'plugin.json',
  'mcp_config.json',
  'README.md',
  path.join('assets', 'logo.svg'),
  path.join('server', 'index.mjs'),
  path.join('ui', 'dist', 'app.html')
];

function getFlagValue(args, flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

function defaultPluginsRoot() {
  return path.join(os.homedir(), '.gemini', 'config', 'plugins');
}

function installPlugin({ dryRun, pluginsRoot }) {
  const sourceDir = path.join(projectRoot, 'packages', 'mcp-sidecar-app');
  const targetDir = path.join(pluginsRoot, 'mbcc-shalom-console');
  const uiDist = path.join(sourceDir, 'ui', 'dist', 'app.html');
  if (!fs.existsSync(uiDist)) {
    throw new Error(`Missing ${uiDist}. Run "node scripts/cli.mjs build" first.`);
  }

  const files = PLUGIN_FILES.map((rel) => ({
    rel,
    src: path.join(sourceDir, rel),
    dst: path.join(targetDir, rel),
    exists: fs.existsSync(path.join(sourceDir, rel))
  }));

  if (dryRun) {
    return {
      ok: true,
      dryRun: true,
      note: 'Dry-run only: no files written to plugins directory.',
      sourceDir,
      targetDir,
      files: files.map((f) => ({ file: f.rel, exists: f.exists }))
    };
  }

  for (const f of files) {
    if (!f.exists) throw new Error(`Required plugin file missing: ${f.src}`);
  }

  fs.mkdirSync(pluginsRoot, { recursive: true });
  let inPlaceUpdate = false;
  try {
    fs.rmSync(targetDir, { recursive: true, force: true });
  } catch (err) {
    if (err && (err.code === 'EPERM' || err.code === 'EBUSY')) {
      // On Windows, a live Antigravity MCP server process holds the plugin folder CWD;
      // fall back cleanly to in-place file overwrite so hot updates succeed without killing Antigravity.
      inPlaceUpdate = true;
    } else {
      throw err;
    }
  }
  fs.mkdirSync(targetDir, { recursive: true });
  for (const f of files) {
    fs.mkdirSync(path.dirname(f.dst), { recursive: true });
    fs.copyFileSync(f.src, f.dst);
  }
  return { ok: true, dryRun: false, installedTo: targetDir, fileCount: files.length, inPlaceUpdate };
}

function uninstallPlugin({ dryRun, pluginsRoot }) {
  const targetDir = path.join(pluginsRoot, 'mbcc-shalom-console');
  const exists = fs.existsSync(targetDir);
  if (dryRun) {
    return { ok: true, dryRun: true, targetDir, currentlyExists: exists };
  }
  if (exists) {
    fs.rmSync(targetDir, { recursive: true, force: true });
  }
  return { ok: true, dryRun: false, targetDir, removed: exists };
}

async function main() {
  const [cmd = 'help', ...rest] = process.argv.slice(2);
  const dryRun = rest.includes('--dry-run');
  const pluginsRoot = getFlagValue(rest, '--plugins-root', defaultPluginsRoot());

  if (cmd === 'build') {
    const cdp = buildCdpBundle();
    const mcp = buildMcpUi();
    console.log(
      JSON.stringify(
        {
          ok: true,
          cdpBundle: path.relative(projectRoot, cdp.bundlePath),
          cdpBytes: cdp.manifest.bytes,
          cdpV2Layers: cdp.manifest.embeddedV2Layers,
          cdpVoices: cdp.manifest.embeddedVoices,
          mcpUi: path.relative(projectRoot, mcp.outPath),
          mcpBytes: mcp.bytes
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'test') {
    const r = spawnSync(process.execPath, ['--test', 'tests/*.mjs'], { cwd: projectRoot, stdio: 'inherit' });
    process.exitCode = r.status ?? 1;
    return;
  }

  if (cmd === 'preview') {
    const candidates = {
      officialMcpAppUi: path.join(projectRoot, 'packages', 'mcp-sidecar-app', 'ui', 'dist', 'app.html'),
      fullConsolePrototype: path.join(projectRoot, 'prototypes', 'antigravity_shalom_console.html'),
      v2CinemaPrototype: path.join(projectRoot, 'prototypes', 'antigravity_shalom_console_v2_cinema.html'),
      discityMapPreview: path.join(projectRoot, 'prototypes', 'discity_map_preview.html')
    };
    const available = {};
    for (const [key, filePath] of Object.entries(candidates)) {
      if (fs.existsSync(filePath)) available[key] = filePath;
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          availableCount: Object.keys(available).length,
          note:
            available.officialMcpAppUi
              ? 'Open any listed HTML file directly in a browser for offline preview.'
              : 'Run "node scripts/cli.mjs build" first to generate packages/mcp-sidecar-app/ui/dist/app.html.',
          ...available
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd === 'launch') {
    const r = spawnSync(
      process.execPath,
      [path.join(projectRoot, 'scripts', 'launch-antigravity-with-skin.mjs'), ...rest],
      { cwd: projectRoot, stdio: 'inherit' }
    );
    process.exitCode = r.status ?? 1;
    return;
  }

  if (cmd === 'shortcut') {
    console.log(JSON.stringify(createDesktopShortcut(rest), null, 2));
    return;
  }

  if (cmd === 'cdp-inspect') {
    const tag = getFlagValue(rest, '--tag', 'snapshot').replace(/[^a-zA-Z0-9_-]/g, '-');
    const res = await runCdpCommand(['--inspect', ...rest]);
    const outDir = path.join(projectRoot, 'packages', 'cdp-skin-kit', 'dist');
    fs.mkdirSync(outDir, { recursive: true });
    const outPath = path.join(outDir, `inspect-${tag}.json`);
    fs.writeFileSync(outPath, JSON.stringify(res, null, 2) + '\n', 'utf8');
    console.log(
      JSON.stringify(
        {
          ok: true,
          action: 'inspect',
          tag,
          savedTo: path.relative(projectRoot, outPath),
          cssVarCount: Object.keys(res.result?.computedVars || {}).length,
          sidebarOpaqueCount: (res.result?.sidebarOpaque || []).length,
          workspaceOpaqueCount: (res.result?.workspaceOpaque || []).length,
          hasGreeting: (res.result?.greetingChain || []).length > 0,
          domHealth: res.result?.skinDiagnose?.domHealth || null
        },
        null,
        2
      )
    );
    return;
  }

  if (cmd.startsWith('cdp-')) {
    const actionFlag = `--${cmd.slice('cdp-'.length)}`;
    const res = await runCdpCommand([actionFlag, ...rest]);
    console.log(JSON.stringify(res, null, 2));
    return;
  }

  if (cmd === 'plugin-install') {
    console.log(JSON.stringify(installPlugin({ dryRun, pluginsRoot }), null, 2));
    return;
  }

  if (cmd === 'plugin-uninstall') {
    console.log(JSON.stringify(uninstallPlugin({ dryRun, pluginsRoot }), null, 2));
    return;
  }

  console.log(
    'MBCC × Shalom CLI commands: build | test | preview | launch [--play-boot] [--restart] | shortcut [--dry-run] [--remove] | cdp-dry-run | cdp-apply | cdp-toggle | cdp-restore | cdp-diagnose | cdp-inspect [--tag chat] | plugin-install [--dry-run] | plugin-uninstall [--dry-run]'
  );
}

main().catch((err) => {
  console.error(`[cli] ${err.message}`);
  process.exitCode = 1;
});
