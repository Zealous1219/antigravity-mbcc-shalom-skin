import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const pluginRoot = path.join(projectRoot, 'packages', 'mcp-sidecar-app');

const OFFICIAL_PLUGIN_JSON_KEYS = new Set([
  'name',
  'description',
  'logo',
  'suggestedPrompts',
  'displayName',
  'version',
  'author',
  'homepage',
  'repository',
  'disabled'
]);

test('plugin.json strictly uses officially allowed Antigravity fields and existing logo', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'plugin.json'), 'utf8'));
  for (const key of Object.keys(manifest)) {
    assert.ok(OFFICIAL_PLUGIN_JSON_KEYS.has(key), `Unexpected non-standard key in plugin.json: "${key}"`);
  }
  assert.match(manifest.name, /^[a-z0-9-]+$/);
  assert.equal(typeof manifest.description, 'string');
  assert.ok(Array.isArray(manifest.suggestedPrompts) && manifest.suggestedPrompts.length >= 1);
  assert.equal(fs.existsSync(path.join(pluginRoot, manifest.logo)), true, 'Plugin logo file must exist');
});

test('mcp_config.json uses official ${PLUGIN_ROOT} and ${PLUGIN_DATA} tokens', () => {
  const cfg = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'mcp_config.json'), 'utf8'));
  const srv = cfg.mcpServers?.console;
  assert.ok(srv, 'mcpServers.console must exist');
  assert.equal(srv.command, 'node');
  assert.ok(srv.args.some((a) => a.includes('${PLUGIN_ROOT}/server/index.mjs')));
  assert.ok(srv.args.some((a) => a.includes('${PLUGIN_DATA}')));
});

test('Standalone MBCC engraved crest SVG asset exists and is valid SVG', () => {
  const crestPath = path.join(projectRoot, 'assets', 'crest', 'mbcc-crest.svg');
  assert.equal(fs.existsSync(crestPath), true);
  const svg = fs.readFileSync(crestPath, 'utf8');
  assert.match(svg, /^<svg[\s\S]*<\/svg>$/);
  assert.ok(svg.includes('MINOS BUREAU OF CRISIS CONTROL'));
});

test('CLI plugin-install and plugin-uninstall work cleanly against isolated temp plugins root', () => {
  const tmpPlugins = fs.mkdtempSync(path.join(os.tmpdir(), 'mbcc-plugins-root-'));
  try {
    const cli = path.join(projectRoot, 'scripts', 'cli.mjs');

    const inst = spawnSync(process.execPath, [cli, 'plugin-install', '--plugins-root', tmpPlugins], {
      encoding: 'utf8'
    });
    assert.equal(inst.status, 0, inst.stderr);
    const targetDir = path.join(tmpPlugins, 'mbcc-shalom-console');
    assert.equal(fs.existsSync(path.join(targetDir, 'plugin.json')), true);
    assert.equal(fs.existsSync(path.join(targetDir, 'ui', 'dist', 'app.html')), true);

    const uninst = spawnSync(process.execPath, [cli, 'plugin-uninstall', '--plugins-root', tmpPlugins], {
      encoding: 'utf8'
    });
    assert.equal(uninst.status, 0, uninst.stderr);
    assert.equal(fs.existsSync(targetDir), false, 'Uninstall must leave zero residual directory');
  } finally {
    fs.rmSync(tmpPlugins, { recursive: true, force: true });
  }
});
