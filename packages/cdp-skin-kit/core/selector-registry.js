/**
 * 3-Tier Upgrade-Resilient Landmark Selector Registry
 *
 * Resolution order for every landmark:
 *   Tier 1: User override selectors (`config/selectors.user.json`)
 *   Tier 2: Semantic ARIA / data-testid selectors (`config/selectors.default.json`)
 *   Tier 3: Structural HTML5 landmark fallbacks (`main`, `aside`, `header`, `form`)
 *
 * Never relies on build-hashed CSS module classes and NEVER throws if an Antigravity
 * upgrade changes the DOM — unresolved landmarks simply degrade gracefully and are
 * surfaced by `diagnoseLandmarks()`.
 */

export const DEFAULT_SELECTORS = {
  version: '1.0.0',
  landmarks: {
    appShell: ['#root', '#app', "[data-testid='app-shell']", "[role='application']", 'body > div:first-child'],
    leftSidebar: [
      "[data-testid='sidebar']",
      "[data-testid='left-sidebar']",
      "[role='navigation'][aria-label='Sidebar']",
      "aside[aria-label*='Sidebar' i]",
      "aside[aria-label*='Navigation' i]",
      "nav[aria-label*='Primary' i]",
      'aside:first-of-type',
      "[role='navigation']"
    ],
    mainCanvas: [
      "[data-testid='chat-canvas']",
      "[data-testid='conversation-view']",
      "main[role='main']",
      'main',
      "[role='main']"
    ],
    auxPane: [
      "[data-testid='aux-pane']",
      "[data-testid='auxiliary-pane']",
      "[data-testid='terminals-and-tasks-sidebar']",
      "aside[aria-label*='Auxiliary' i]",
      "aside[aria-label*='Inspector' i]",
      "[role='complementary']",
      'aside:last-of-type'
    ],
    composer: [
      "[id='antigravity.agentSidePanelInputBox']",
      '.surface-composer',
      "[data-testid='chat-input']",
      "[data-testid='composer']",
      'form:has(textarea)',
      "form:has([contenteditable='true'])",
      "[role='textbox']"
    ],
    headerBar: ["[data-testid='titlebar']", "[data-testid='top-bar']", "header[role='banner']", 'header']
  },
  protectedContainers: [
    "[role='dialog']",
    "[role='menu']",
    "[role='listbox']",
    "[role='tooltip']",
    'iframe',
    'canvas.xterm-link-layer',
    '.monaco-editor'
  ]
};

/**
 * Merges base selector config with optional user overrides (user selectors are prepended).
 */
export function mergeSelectorConfig(baseConfig = DEFAULT_SELECTORS, userOverrides = null) {
  const base = baseConfig && baseConfig.landmarks ? baseConfig : DEFAULT_SELECTORS;
  const mergedLandmarks = {};
  const keys = new Set([
    ...Object.keys(base.landmarks || {}),
    ...Object.keys((userOverrides && userOverrides.landmarks) || {})
  ]);

  for (const key of keys) {
    const userList = Array.isArray(userOverrides?.landmarks?.[key]) ? userOverrides.landmarks[key] : [];
    const baseList = Array.isArray(base.landmarks?.[key]) ? base.landmarks[key] : [];
    const seen = new Set();
    mergedLandmarks[key] = [];
    for (const sel of [...userList, ...baseList]) {
      if (typeof sel === 'string' && sel.trim() && !seen.has(sel)) {
        seen.add(sel);
        mergedLandmarks[key].push(sel);
      }
    }
  }

  const protectedSet = new Set([
    ...(Array.isArray(base.protectedContainers) ? base.protectedContainers : []),
    ...(Array.isArray(userOverrides?.protectedContainers) ? userOverrides.protectedContainers : [])
  ]);

  return {
    version: base.version || '1.0.0',
    landmarks: mergedLandmarks,
    protectedContainers: [...protectedSet]
  };
}

/**
 * Returns true if element is inside a protected container (dialog, menu, monaco, xterm, iframe).
 */
export function isProtectedTarget(el, protectedSelectors = DEFAULT_SELECTORS.protectedContainers) {
  if (!el || typeof el.closest !== 'function') return false;
  for (const sel of protectedSelectors) {
    try {
      if (el.closest(sel)) return true;
    } catch {
      // Ignore unsupported pseudo-selectors in older/mock DOM implementations
    }
  }
  return false;
}

/**
 * Safely resolves a single landmark from a candidate selector list.
 * Never throws on invalid CSS selectors (e.g. `:has()` on minimal DOM engines).
 */
export function resolveLandmark(doc, name, config = DEFAULT_SELECTORS, excludeElements = new Set()) {
  if (!doc || typeof doc.querySelector !== 'function') {
    return { name, element: null, matchedSelector: null, tier: 'unmatched' };
  }
  const candidates = config?.landmarks?.[name] || [];
  const protectedList = config?.protectedContainers || DEFAULT_SELECTORS.protectedContainers;

  for (let i = 0; i < candidates.length; i++) {
    const selector = candidates[i];
    try {
      const el = doc.querySelector(selector);
      if (el && !excludeElements.has(el) && !isProtectedTarget(el, protectedList)) {
        return {
          name,
          element: el,
          matchedSelector: selector,
          tier: i === 0 ? 'primary' : 'fallback'
        };
      }
    } catch {
      // Skip unsupported selector syntax gracefully
    }
  }
  return { name, element: null, matchedSelector: null, tier: 'unmatched' };
}

/**
 * Infers the center workspace container from the composer element on views (such as
 * Antigravity's New Conversation home) where `[data-testid='conversation-view']` is absent.
 */
function inferMainCanvasFromComposer(composerEl, leftSidebarEl, auxPaneEl, appShellEl, protectedList) {
  if (!composerEl) return null;
  let cur = composerEl.parentElement || composerEl.parentNode;
  let candidate = null;
  for (let depth = 0; cur && depth < 10; depth++) {
    const tag = String(cur.tagName || '').toUpperCase();
    if (tag === 'BODY' || tag === 'HTML' || cur === appShellEl) break;
    if (leftSidebarEl && typeof cur.contains === 'function' && cur.contains(leftSidebarEl)) break;
    if (auxPaneEl && typeof cur.contains === 'function' && cur.contains(auxPaneEl)) break;
    const cls = typeof cur.className === 'string' ? cur.className : '';
    if (/\bagy-inset-shell\b|\bagy-shell\b/.test(cls)) break;
    if (!isProtectedTarget(cur, protectedList)) {
      candidate = cur;
    }
    cur = cur.parentElement || cur.parentNode;
  }
  return candidate;
}

/**
 * Resolves all configured landmarks and ensures distinct sidebar/auxPane elements.
 * Falls back to inferring mainCanvas from composer when on New Conversation home view.
 */
export function resolveAllLandmarks(doc, config = DEFAULT_SELECTORS) {
  const resolved = {};
  const order = ['appShell', 'headerBar', 'leftSidebar', 'auxPane', 'composer', 'mainCanvas'];
  const allKeys = [...new Set([...order, ...Object.keys(config?.landmarks || {})])];
  const protectedList = config?.protectedContainers || DEFAULT_SELECTORS.protectedContainers;

  for (const name of allKeys) {
    const excludes = name === 'auxPane' && resolved.leftSidebar?.element
      ? new Set([resolved.leftSidebar.element])
      : new Set();
    const res = resolveLandmark(doc, name, config, excludes);
    resolved[name] = res;
  }

  if (!resolved.mainCanvas?.element && resolved.composer?.element) {
    const inferred = inferMainCanvasFromComposer(
      resolved.composer.element,
      resolved.leftSidebar?.element || null,
      resolved.auxPane?.element || null,
      resolved.appShell?.element || null,
      protectedList
    );
    if (inferred) {
      resolved.mainCanvas = {
        name: 'mainCanvas',
        element: inferred,
        matchedSelector: 'inferred:composer-workspace',
        tier: 'fallback'
      };
    }
  }

  return resolved;
}

export const CORE_LANDMARKS = Object.freeze(['appShell', 'leftSidebar', 'mainCanvas', 'composer']);

/**
 * Returns a serializable health report suitable for `diagnose` CLI & Floating Deck.
 * Distinguishes core workspace landmarks (appShell, leftSidebar, mainCanvas, composer)
 * from optional/dynamic landmarks (headerBar, auxPane — auxPane only mounts when opened).
 */
export function diagnoseLandmarks(doc, config = DEFAULT_SELECTORS) {
  const resolved = resolveAllLandmarks(doc, config);
  const summary = {};
  const coreSet = new Set(CORE_LANDMARKS);
  let matched = 0;
  let total = 0;
  let coreMatched = 0;
  let coreTotal = 0;

  for (const [name, info] of Object.entries(resolved)) {
    const isCore = coreSet.has(name);
    total += 1;
    if (isCore) coreTotal += 1;
    if (info.element) {
      matched += 1;
      if (isCore) coreMatched += 1;
    }
    summary[name] = {
      matched: Boolean(info.element),
      required: isCore,
      selector: info.matchedSelector,
      tier: info.tier
    };
  }

  const status =
    coreTotal > 0 && coreMatched === coreTotal
      ? 'healthy'
      : matched > 0
        ? 'degraded'
        : 'unmatched';

  return {
    version: config.version || '1.0.0',
    matched,
    total,
    coreMatched,
    coreTotal,
    status,
    landmarks: summary
  };
}
