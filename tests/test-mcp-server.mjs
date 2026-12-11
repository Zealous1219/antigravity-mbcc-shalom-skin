import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const serverScript = path.join(projectRoot, 'packages', 'mcp-sidecar-app', 'server', 'index.mjs');

function startMcpClient(dataDir) {
  const proc = spawn(process.execPath, [serverScript, `--data-dir=${dataDir}`], {
    stdio: ['pipe', 'pipe', 'pipe']
  });
  const rl = readline.createInterface({ input: proc.stdout });
  const pending = new Map();
  let nextId = 1;

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    const msg = JSON.parse(trimmed);
    if (msg.id && pending.has(msg.id)) {
      const { resolve } = pending.get(msg.id);
      pending.delete(msg.id);
      resolve(msg);
    }
  });

  function request(method, params = {}) {
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`Timeout waiting for MCP response to ${method}`));
      }, 5000);
      pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        }
      });
      proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  async function close() {
    rl.close();
    proc.stdin.end();
    await new Promise((r) => proc.once('exit', r));
  }

  return { request, close };
}

test('MCP App server complies with official protocol, CSP, entrypoints, and state persistence', async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'mbcc-mcp-test-'));
  try {
    const client = startMcpClient(tmpData);

    // 1. Initialize
    const init = await client.request('initialize', { protocolVersion: '2024-11-05' });
    assert.equal(init.result.serverInfo.name, 'mbcc-shalom-console');

    // 2. Resources list & read (official MCP App MIME + <10 MiB + zero external CDN scripts)
    const rList = await client.request('resources/list');
    assert.equal(rList.result.resources.length, 1);
    assert.equal(rList.result.resources[0].uri, 'ui://mbcc-shalom/console.html');
    assert.equal(rList.result.resources[0].mimeType, 'text/html;profile=mcp-app');

    const rRead = await client.request('resources/read', { uri: 'ui://mbcc-shalom/console.html' });
    const html = rRead.result.contents[0].text;
    assert.equal(rRead.result.contents[0].mimeType, 'text/html;profile=mcp-app');
    assert.ok(Buffer.byteLength(html, 'utf8') < 10 * 1024 * 1024, 'UI HTML must be < 10 MiB');
    assert.equal(/<script\s+[^>]*src=/i.test(html), false, 'Must have zero external <script src>');
    assert.equal(/<link\s+[^>]*href=["']https?:/i.test(html), false, 'Must have zero external stylesheet CDNs');
    const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(scriptMatch, 'Inline script tag must exist');
    assert.doesNotThrow(() => new Function(scriptMatch[1]), 'Inline UI JS must parse cleanly');

    // 2b. Verify unique SVG IDs across all embedded crests & light-mode maskFill + UX guards
    const svgIds = [...html.matchAll(/\bid="((?:clip|mesh|arcR|arcL)-[^"]+)"/g)].map((m) => m[1]);
    assert.ok(svgIds.length >= 16, `Expected 4 crests x 4 SVG ids, got ${svgIds.length}`);
    assert.equal(new Set(svgIds).size, svgIds.length, `Duplicate SVG IDs found in app.html: ${svgIds.join(', ')}`);
    assert.ok(html.includes('fill="#ecebed"'), 'Light-mode crest must use light maskFill');
    assert.ok(scriptMatch[1].includes('visibilitychange'), 'UI must pause vinyl audio on visibilitychange');
    assert.ok(scriptMatch[1].includes('pagehide'), 'UI must pause vinyl audio on pagehide');
    assert.ok(scriptMatch[1].includes("msg.method === 'ping'"), 'UI must answer host ping requests');
    assert.ok(scriptMatch[1].includes('mbcc-shalom:schorl-sync'), 'UI must accept live Schorl sync from main window');
    assert.ok(scriptMatch[1].includes('mbcc-shalom:sidecar-ready'), 'UI must announce readiness for Schorl sync');
    assert.ok(scriptMatch[1].includes('get_discity_status'), 'UI must pull live server state after ui/initialize to defeat stale cached aux_pane snapshots');
    assert.ok(scriptMatch[1].includes('modeExplicit'), 'UI must guard against pre-upgrade cached tool-result snapshots');
    assert.ok(scriptMatch[1].includes('msg.themeMode'), 'UI must accept live Track 1 themeMode sync');
    assert.ok(scriptMatch[1].includes('同步失败'), 'UI must surface sync errors instead of always claiming synced');

    // 3. Tools list & entrypoint schema validation
    const tList = await client.request('tools/list');
    const openTool = tList.result.tools.find((t) => t.name === 'open_mbcc_terminal');
    assert.ok(openTool, 'open_mbcc_terminal tool must be registered');
    assert.equal(openTool._meta.ui.resourceUri, 'ui://mbcc-shalom/console.html');
    const epTypes = openTool._meta['com.google.antigravity/ui'].entrypoints.map((e) => e.type);
    assert.deepEqual(epTypes, ['aux_pane', 'global']);
    assert.equal(openTool.inputSchema.required, undefined, 'Entrypoint tool must allow zero-arg {} invocation');

    // 4. Entrypoint zero-arg invocation (defaults to dark theme to match Track 1)
    const openRes = await client.request('tools/call', { name: 'open_mbcc_terminal', arguments: {} });
    assert.equal(openRes.result.structuredContent.state.chiefCallsign, 'CHIEF · SHP-13');
    assert.equal(openRes.result.structuredContent.state.mode, 'dark');
    assert.ok(html.includes('>夜华暗</button>'), 'UI should render 夜华暗 default button label');

    // 5. Sector surveillance query (also exposes live state for app startup resync)
    const discityTool = tList.result.tools.find((t) => t.name === 'get_discity_status');
    assert.ok(discityTool && discityTool._meta?.ui?.visibility?.includes('app'), 'get_discity_status must be callable by MCP App UI');
    const statusRes = await client.request('tools/call', {
      name: 'get_discity_status',
      arguments: { sector: 'syndicate' }
    });
    assert.equal(statusRes.result.structuredContent.sector.code, 'AREA-002');
    assert.equal(statusRes.result.structuredContent.state.mode, 'dark');
    assert.equal(typeof statusRes.result.structuredContent.state.modeExplicit, 'boolean');

    // 6. State update persistence (including explicit mode override to auto)
    await client.request('tools/call', {
      name: 'update_chief_profile',
      arguments: { chiefCallsign: 'DIRECTOR-017', activeSector: 'dissea', schorlState: 'analyzing', mode: 'auto' }
    });
    await client.close();

    // 7. Restart server against same --data-dir and confirm persistence!
    const client2 = startMcpClient(tmpData);
    await client2.request('initialize');
    const reloaded = await client2.request('tools/call', { name: 'open_mbcc_terminal', arguments: {} });
    assert.equal(reloaded.result.structuredContent.state.chiefCallsign, 'DIRECTOR-017');
    assert.equal(reloaded.result.structuredContent.state.activeSector, 'dissea');
    assert.equal(reloaded.result.structuredContent.state.schorlState, 'analyzing');
    assert.equal(reloaded.result.structuredContent.state.mode, 'auto');
    await client2.close();
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});

test('MCP server survives invalid JSON shapes (null/array) and sanitizes corrupted state.json', async () => {
  const tmpData = fs.mkdtempSync(path.join(os.tmpdir(), 'mbcc-mcp-guard-'));
  try {
    // Seed a corrupted state.json with invalid enum values
    fs.writeFileSync(
      path.join(tmpData, 'state.json'),
      JSON.stringify({
        chiefCallsign: '   ',
        activeSector: 'nonexistent-sector',
        mode: 'invalid-mode',
        schorlState: 'broken',
        whisperIndex: NaN
      }),
      'utf8'
    );

    const proc = spawn(process.execPath, [serverScript, `--data-dir=${tmpData}`], {
      stdio: ['pipe', 'pipe', 'pipe']
    });
    const rl = readline.createInterface({ input: proc.stdout });
    const lines = [];
    let waitResolver = null;
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      lines.push(JSON.parse(trimmed));
      if (waitResolver) {
        const fn = waitResolver;
        waitResolver = null;
        fn();
      }
    });
    const nextMsg = async () => {
      if (lines.length === 0) {
        await new Promise((resolve, reject) => {
          const t = setTimeout(() => reject(new Error('Timeout waiting for MCP response')), 4000);
          waitResolver = () => {
            clearTimeout(t);
            resolve();
          };
        });
      }
      return lines.shift();
    };

    // Send JSON null and JSON array — server must reply -32600 instead of crashing
    proc.stdin.write('null\n');
    const nullResp = await nextMsg();
    assert.equal(nullResp.error.code, -32600);

    proc.stdin.write('[]\n');
    const arrResp = await nextMsg();
    assert.equal(arrResp.error.code, -32600);

    // Server must still be alive and return sanitized defaults for corrupted state.json
    proc.stdin.write(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'open_mbcc_terminal', arguments: {} } }) + '\n');
    const validResp = await nextMsg();
    assert.equal(validResp.id, 1);
    assert.equal(validResp.result.structuredContent.state.chiefCallsign, 'CHIEF · SHP-13');
    assert.equal(validResp.result.structuredContent.state.activeSector, 'rust');
    assert.equal(validResp.result.structuredContent.state.mode, 'dark');
    assert.equal(validResp.result.structuredContent.state.schorlState, 'idle');

    rl.close();
    proc.stdin.end();
    await new Promise((r) => proc.once('exit', r));
  } finally {
    fs.rmSync(tmpData, { recursive: true, force: true });
  }
});
