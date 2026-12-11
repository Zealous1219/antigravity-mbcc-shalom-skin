#!/usr/bin/env node
/**
 * Local-Only Loopback CDP Controller for MBCC × Shalom Skin Kit
 *
 * Safety & Ethics Guarantees:
 * 1. STRICT LOOPBACK GUARD: Refuses to connect to any non-loopback host
 *    (only 127.0.0.1, localhost, ::1 allowed).
 * 2. OPT-IN ONLY: Never auto-runs or modifies host binaries/app.asar.
 *    Requires the user to explicitly launch their Chromium/Electron window
 *    with `--remote-debugging-port=<N>` and explicitly invoke `--apply`.
 * 3. INSTANT REVERSIBILITY: Supports `--toggle` (pause/resume) and `--restore`
 *    (calls `dispose()` for 0-leak removal).
 * 4. ZERO DEPENDENCIES: Uses Node 24 native `fetch` + native `WebSocket`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const kitRoot = path.resolve(__dirname, '..');
const defaultBundlePath = path.join(kitRoot, 'dist', 'mbcc-shalom.bundle.js');

export const ALLOWED_LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);

/**
 * Throws a SecurityError if host is not strictly local loopback.
 */
export function assertLoopbackHost(host) {
  const normalized = String(host || '').trim().toLowerCase();
  if (!ALLOWED_LOOPBACK_HOSTS.has(normalized)) {
    const err = new Error(
      `SecurityError: CDP controller strictly refuses non-loopback host "${host}". Only 127.0.0.1, localhost, or ::1 are permitted.`
    );
    err.code = 'ERR_NON_LOOPBACK_HOST';
    throw err;
  }
  return normalized;
}

/**
 * Validates that a WebSocket debugger URL also resolves strictly to loopback.
 */
export function assertLoopbackWsUrl(wsUrl) {
  let parsed;
  try {
    parsed = new URL(wsUrl);
  } catch {
    throw new Error(`Invalid WebSocket URL: ${wsUrl}`);
  }
  if (parsed.protocol !== 'ws:' && parsed.protocol !== 'wss:') {
    throw new Error(`Unsupported CDP protocol: ${parsed.protocol}`);
  }
  const hostname = parsed.hostname.replace(/^\[|\]$/g, '');
  assertLoopbackHost(hostname);
  return wsUrl;
}

/**
 * Parses CLI flags cleanly without external dependencies.
 */
export function parseArgs(argv = []) {
  const opts = {
    action: 'dry-run',
    host: '127.0.0.1',
    port: 9222,
    playBoot: false,
    bundlePath: defaultBundlePath,
    urlFilter: '',
    tag: 'snapshot'
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dry-run') opts.action = 'dry-run';
    else if (arg === '--apply') opts.action = 'apply';
    else if (arg === '--toggle') opts.action = 'toggle';
    else if (arg === '--restore') opts.action = 'restore';
    else if (arg === '--diagnose') opts.action = 'diagnose';
    else if (arg === '--inspect') opts.action = 'inspect';
    else if (arg === '--play-boot') opts.playBoot = true;
    else if (arg === '--host' && argv[i + 1]) opts.host = argv[++i];
    else if (arg === '--port' && argv[i + 1]) opts.port = Number(argv[++i]);
    else if (arg === '--bundle' && argv[i + 1]) opts.bundlePath = path.resolve(argv[++i]);
    else if (arg === '--filter' && argv[i + 1]) opts.urlFilter = argv[++i];
    else if (arg === '--tag' && argv[i + 1]) opts.tag = argv[++i].replace(/[^a-zA-Z0-9_-]/g, '-');
  }

  if (!Number.isInteger(opts.port) || opts.port < 1 || opts.port > 65535) {
    throw new Error(`Invalid CDP port: ${opts.port}`);
  }
  opts.host = assertLoopbackHost(opts.host);
  return opts;
}

/**
 * Builds the JavaScript expression to evaluate inside a CDP target page.
 */
export function buildEvaluateExpression(action, { bundleSource = '', playBoot = false } = {}) {
  if (action === 'apply') {
    return `${bundleSource}\n;(() => {\n  const api = globalThis.__MBCC_SHALOM_SKIN__;\n  if (!api) return { ok: false, error: 'Bundle facade missing' };\n  api.mount({ playBootOnMount: ${Boolean(playBoot)} });\n  return { ok: true, action: 'apply', status: api.diagnose() };\n})();`;
  }
  if (action === 'toggle') {
    return `(() => {\n  const api = globalThis.__MBCC_SHALOM_SKIN__;\n  if (!api) return { ok: false, error: 'Skin not mounted' };\n  api.toggle();\n  return { ok: true, action: 'toggle', status: api.diagnose() };\n})();`;
  }
  if (action === 'restore') {
    return `(() => {\n  const api = globalThis.__MBCC_SHALOM_SKIN__;\n  if (!api) return { ok: true, action: 'restore', note: 'Skin was not mounted' };\n  api.dispose();\n  return { ok: true, action: 'restore', status: api.diagnose() };\n})();`;
  }
  if (action === 'diagnose') {
    return `(() => {\n  const api = globalThis.__MBCC_SHALOM_SKIN__;\n  const hasBody = Boolean(document.body);\n  const readyState = document.readyState || 'unknown';\n  if (!api) return { ok: true, mounted: false, hasBody, readyState, ownedNodeCount: document.querySelectorAll('[data-mbcc-owned="true"]').length };\n  return { ok: true, hasBody, readyState, ...api.diagnose() };\n})();`;
  }
  if (action === 'inspect') {
    return `(() => {
  const isOwned = (el) => !!(el && el.closest && el.closest('[data-mbcc-owned="true"]'));
  const isTransparent = (c) => !c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)';
  const rectOf = (el) => {
    const r = el.getBoundingClientRect();
    return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)];
  };
  const infoOf = (el) => {
    if (!el || el.nodeType !== 1) return null;
    const cs = getComputedStyle(el);
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || null,
      role: el.getAttribute('role') || null,
      testid: el.getAttribute('data-testid') || null,
      aria: el.getAttribute('aria-label') || null,
      landmark: el.getAttribute('data-mbcc-landmark') || null,
      cls: typeof el.className === 'string' ? el.className.trim().slice(0, 140) : '',
      rect: rectOf(el),
      bg: cs.backgroundColor,
      color: cs.color,
      border: cs.borderColor && cs.borderTopWidth !== '0px' ? cs.borderTopWidth + ' ' + cs.borderColor : null,
      radius: cs.borderRadius !== '0px' ? cs.borderRadius : null
    };
  };

  // 1. Collect native CSS custom properties (excluding --mbcc-*)
  const varNames = new Set();
  const rootRules = {};
  for (const sheet of Array.from(document.styleSheets || [])) {
    let rules;
    try { rules = sheet.cssRules; } catch { continue; }
    if (!rules) continue;
    for (const rule of Array.from(rules)) {
      if (rule.type === 1 && rule.style) {
        const sel = rule.selectorText || '';
        const isRootLike = /(:root|^html\b|^body\b|\.dark\b|\.light\b|data-theme)/i.test(sel);
        for (let i = 0; i < rule.style.length; i++) {
          const prop = rule.style[i];
          if (prop.startsWith('--') && !prop.startsWith('--mbcc-')) {
            varNames.add(prop);
            if (isRootLike && Object.keys(rootRules).length < 180) {
              rootRules[prop] = rule.style.getPropertyValue(prop).trim();
            }
          }
        }
      }
    }
  }
  const htmlCs = getComputedStyle(document.documentElement);
  const bodyCs = getComputedStyle(document.body);
  const computedVars = {};
  for (const name of Array.from(varNames).slice(0, 220)) {
    const val = (bodyCs.getPropertyValue(name) || htmlCs.getPropertyValue(name) || '').trim();
    if (val) computedVars[name] = val;
  }

  // 2. Top-level layout tree (4 levels from #root or body)
  const walkTree = (el, depth) => {
    if (!el || depth > 4 || isOwned(el)) return null;
    const r = el.getBoundingClientRect();
    if (r.width < 10 && r.height < 10) return null;
    const node = infoOf(el);
    if (depth < 4) {
      const kids = [];
      for (const ch of Array.from(el.children || []).slice(0, 12)) {
        const c = walkTree(ch, depth + 1);
        if (c) kids.push(c);
      }
      if (kids.length) node.children = kids;
    }
    return node;
  };
  const rootEl = document.querySelector('#root') || document.querySelector('#app') || document.body.firstElementChild;
  const layoutTree = walkTree(rootEl, 0);

  // 3. Opaque elements inside left sidebar
  const sidebarEl = document.querySelector('[data-mbcc-landmark="leftSidebar"]') || document.querySelector('aside');
  const sidebarOpaque = [];
  if (sidebarEl) {
    for (const el of Array.from(sidebarEl.querySelectorAll('*'))) {
      if (isOwned(el)) continue;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 14) continue;
      if (!isTransparent(cs.backgroundColor) || el.tagName === 'BUTTON' || el.tagName === 'NAV') {
        const info = infoOf(el);
        const firstText = (el.childNodes && el.childNodes.length === 1 && el.childNodes[0].nodeType === 3) ? el.childNodes[0].textContent.trim() : '';
        if (/^(New Conversation|Projects|Conversations|Automations|Plugins|Settings)$/i.test(firstText)) {
          info.uiLabel = firstText;
        }
        sidebarOpaque.push(info);
        if (sidebarOpaque.length >= 35) break;
      }
    }
  }

  // 4. Center workspace & New-Conversation greeting detection
  const mainEl = document.querySelector('[data-mbcc-landmark="mainCanvas"]') || document.querySelector('main');
  const workspaceOpaque = [];
  const greetingChain = [];
  const allEls = Array.from(document.body.querySelectorAll('*'));
  for (const el of allEls) {
    if (isOwned(el)) continue;
    if (el.childElementCount === 0 && el.textContent && /Good to see you|What's next/i.test(el.textContent)) {
      let cur = el;
      for (let d = 0; cur && d < 7; d++) {
        greetingChain.push(infoOf(cur));
        cur = cur.parentElement;
      }
      break;
    }
  }
  const centerScope = mainEl || rootEl || document.body;
  for (const el of Array.from(centerScope.querySelectorAll('*'))) {
    if (isOwned(el)) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (r.width < 36 || r.height < 20) continue;
    if (!isTransparent(cs.backgroundColor)) {
      workspaceOpaque.push(infoOf(el));
      if (workspaceOpaque.length >= 35) break;
    }
  }

  // 5. Composer / input ancestor chain + buttons inside it
  const inputEl = Array.from(document.querySelectorAll('textarea, [contenteditable="true"], [role="textbox"]')).find((el) => {
    if (isOwned(el)) return false;
    const r = el.getBoundingClientRect();
    return r.width > 80 && r.height > 16;
  });
  const composerChain = [];
  const composerButtons = [];
  if (inputEl) {
    let cur = inputEl;
    let box = inputEl;
    for (let d = 0; cur && d < 7; d++) {
      const info = infoOf(cur);
      composerChain.push(info);
      if (d <= 4 && cur.getBoundingClientRect().height < 260) box = cur;
      cur = cur.parentElement;
    }
    for (const btn of Array.from(box.querySelectorAll('button')).slice(0, 12)) {
      if (!isOwned(btn)) composerButtons.push(infoOf(btn));
    }
  }

  // 6. Top header strip
  const headerEls = [];
  for (const el of allEls) {
    if (isOwned(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.y >= 0 && r.y < 52 && r.height >= 24 && r.height <= 56 && r.width > 300) {
      const cs = getComputedStyle(el);
      if (!isTransparent(cs.backgroundColor) || cs.borderBottomWidth !== '0px') {
        headerEls.push(infoOf(el));
        if (headerEls.length >= 10) break;
      }
    }
  }

  return {
    ok: true,
    viewport: [window.innerWidth, window.innerHeight],
    htmlClass: document.documentElement.className,
    htmlAttrs: Array.from(document.documentElement.attributes).map((a) => [a.name, a.value]),
    bodyClass: document.body.className,
    skinDiagnose: globalThis.__MBCC_SHALOM_SKIN__ ? globalThis.__MBCC_SHALOM_SKIN__.diagnose() : null,
    computedVars,
    rootRules,
    layoutTree,
    sidebar: sidebarEl ? infoOf(sidebarEl) : null,
    sidebarOpaque,
    mainCanvas: mainEl ? infoOf(mainEl) : null,
    greetingChain,
    workspaceOpaque,
    composerChain,
    composerButtons,
    headerEls
  };
})();`;
  }
  throw new Error(`Unsupported CDP action: ${action}`);
}

/**
 * Redacts personal conversation titles, project UUIDs, query params, and local user paths
 * from `cdp-inspect` metadata so exported DOM snapshots can be safely pasted into Issues.
 */
export function sanitizeInspectTargetMeta(target = {}) {
  const rawTitle = String(target.title || '');
  const safeTitle = /\bantigravity\b/i.test(rawTitle) ? 'Antigravity [REDACTED]' : '[REDACTED]';

  const rawUrl = String(target.url || '').trim();
  let safeUrl = '[REDACTED]';
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const redactedPath = parsed.pathname
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[UUID]')
        .replace(/\/[0-9a-f]{24,}\b/gi, '/[ID]')
        .replace(/\/(?:Users|home)\/[^/]+/gi, '/Users/[REDACTED]');
      const queryMark = parsed.search ? '?[REDACTED]' : '';
      const hashMark = parsed.hash ? '#[REDACTED]' : '';
      safeUrl = `${parsed.protocol}//${parsed.host}${redactedPath}${queryMark}${hashMark}`;
    } catch {
      safeUrl = rawUrl
        .split(/[?#]/)[0]
        .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[UUID]');
    }
  }
  return { targetTitle: safeTitle, targetUrl: safeUrl };
}

/**
 * Formats loopback host safely for HTTP URLs (wraps IPv6 ::1 in brackets).
 */
export function formatHostForUrl(host) {
  const normalized = assertLoopbackHost(host);
  return normalized.includes(':') ? `[${normalized}]` : normalized;
}

const EXCLUDED_TARGET_URL_PREFIXES = [
  'devtools://',
  'chrome-devtools://',
  'chrome-extension://',
  'chrome://',
  'edge://',
  'about:blank',
  'data:',
  'blob:'
];

function isExcludedTargetUrl(url) {
  const lower = String(url || '').trim().toLowerCase();
  if (!lower) return true;
  return EXCLUDED_TARGET_URL_PREFIXES.some((prefix) => lower.startsWith(prefix));
}

async function listLocalTargets(host, port) {
  const hostUrl = formatHostForUrl(host);
  const endpoint = `http://${hostUrl}:${port}/json/list`;
  const res = await fetch(endpoint, { signal: AbortSignal.timeout(4000) });
  if (!res.ok) {
    throw new Error(`CDP HTTP ${res.status} from ${endpoint}`);
  }
  const targets = await res.json();
  return Array.isArray(targets) ? targets : [];
}

/**
 * Selects the best debuggable app page while excluding DevTools/extension/blank windows.
 * - Explicit `--filter` never silently falls back to an unrelated page.
 * - Without `--filter`, prefers known Antigravity/workbench hints; falls back only when
 *   a single unambiguous app page exists, otherwise errors with candidate list.
 */
export function selectTarget(targets, urlFilter = '') {
  const pages = (Array.isArray(targets) ? targets : []).filter(
    (t) => t && t.type === 'page' && t.webSocketDebuggerUrl && !isExcludedTargetUrl(t.url)
  );
  if (pages.length === 0) return null;

  if (urlFilter) {
    const f = urlFilter.toLowerCase();
    return pages.find((t) => `${t.title || ''} ${t.url || ''}`.toLowerCase().includes(f)) || null;
  }

  const hints = ['antigravity', 'workbench', 'index.html'];
  const preferred = pages.find((t) => {
    const hay = `${t.title || ''} ${t.url || ''}`.toLowerCase();
    return hints.some((h) => hay.includes(h));
  });
  if (preferred) return preferred;

  if (pages.length === 1) return pages[0];

  const listText = pages.map((p, idx) => `  [${idx}] ${p.title || '(untitled)'} — ${p.url || '(no url)'}`).join('\n');
  throw new Error(
    `Multiple debuggable pages found and none matched default Antigravity hints. Re-run with --filter <keyword>:\n${listText}`
  );
}

function evalViaWebSocket(wsUrl, expression) {
  assertLoopbackWsUrl(wsUrl);
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const reqId = 1;
    const timer = setTimeout(() => {
      try {
        ws.close();
      } catch {}
      reject(new Error('CDP WebSocket evaluation timed out (15s)'));
    }, 15000);

    ws.addEventListener('open', () => {
      ws.send(
        JSON.stringify({
          id: reqId,
          method: 'Runtime.evaluate',
          params: {
            expression,
            returnByValue: true,
            awaitPromise: true
          }
        })
      );
    });

    ws.addEventListener('message', (event) => {
      try {
        const msg = JSON.parse(String(event.data));
        if (msg.id === reqId) {
          clearTimeout(timer);
          ws.close();
          if (msg.error) reject(new Error(`CDP error: ${msg.error.message || JSON.stringify(msg.error)}`));
          else if (msg.result?.exceptionDetails) {
            reject(new Error(`Page exception: ${msg.result.exceptionDetails.text || 'unknown'}`));
          } else {
            resolve(msg.result?.result?.value ?? null);
          }
        }
      } catch (err) {
        clearTimeout(timer);
        ws.close();
        reject(err);
      }
    });

    ws.addEventListener('error', (err) => {
      clearTimeout(timer);
      reject(new Error(`CDP WebSocket error: ${err?.message || 'connection failed'}`));
    });
  });
}

export async function runCdpCommand(argv = process.argv.slice(2)) {
  const opts = parseArgs(argv);
  const bundleExists = fs.existsSync(opts.bundlePath);
  const bundleBytes = bundleExists ? fs.statSync(opts.bundlePath).size : 0;

  const hostUrl = formatHostForUrl(opts.host);

  if (opts.action === 'dry-run') {
    const summary = {
      ok: true,
      mode: 'dry-run',
      note: 'Dry-run only: no network socket opened and no host window modified.',
      targetEndpoint: `http://${hostUrl}:${opts.port}/json/list`,
      bundlePath: opts.bundlePath,
      bundleExists,
      bundleBytes,
      loopbackValidated: true
    };
    return summary;
  }

  if (opts.action === 'apply' && !bundleExists) {
    throw new Error(`Bundle not found at ${opts.bundlePath}. Run "node scripts/cli.mjs build" first.`);
  }

  const bundleSource = opts.action === 'apply' ? fs.readFileSync(opts.bundlePath, 'utf8') : '';
  const targets = await listLocalTargets(opts.host, opts.port);
  const target = selectTarget(targets, opts.urlFilter);
  if (!target) {
    throw new Error(
      `No matching debuggable page target found on http://${hostUrl}:${opts.port}${opts.urlFilter ? ` (filter="${opts.urlFilter}")` : ''}. Ensure your client was explicitly launched with --remote-debugging-port=${opts.port}.`
    );
  }

  const expr = buildEvaluateExpression(opts.action, { bundleSource, playBoot: opts.playBoot });
  const result = await evalViaWebSocket(target.webSocketDebuggerUrl, expr);
  const targetMeta =
    opts.action === 'inspect'
      ? sanitizeInspectTargetMeta(target)
      : { targetTitle: target.title, targetUrl: target.url };
  return {
    ok: true,
    action: opts.action,
    ...targetMeta,
    result
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  runCdpCommand()
    .then((res) => {
      console.log(JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error(`[cdp-controller] ${err.message}`);
      process.exitCode = 1;
    });
}
