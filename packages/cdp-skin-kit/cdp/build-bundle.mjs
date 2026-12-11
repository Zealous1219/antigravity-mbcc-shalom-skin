#!/usr/bin/env node
/**
 * Zero-Dependency Bundler for MBCC × Shalom CDP Skin Kit
 *
 * Concatenates `core/` ESM modules + `core/theme.css` + `config/` + optional local
 * `assets/user-art/sidebar-skin.*` into a single browser-ready IIFE:
 *   packages/cdp-skin-kit/dist/mbcc-shalom.bundle.js
 *
 * Exposes `window.__MBCC_SHALOM_SKIN__` with idempotent mount/toggle/pause/resume/dispose/diagnose.
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadProjectArtAssets, loadFixedVoiceAssets, loadV2CinemaLayers } from '../core/art-loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const kitRoot = path.resolve(__dirname, '..');
const projectRoot = path.resolve(kitRoot, '..', '..');

function readJsonIfExists(filePath, fallback = null) {
  if (!fs.existsSync(filePath)) return fallback;
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/**
 * Strips local relative ES module `import` statements and `export` keywords
 * so the core modules can execute cleanly inside a single strict IIFE scope.
 */
function stripEsmWrappers(source, filename) {
  const lines = source.split(/\r?\n/);
  const out = [];
  let skippingImport = false;

  for (const line of lines) {
    if (skippingImport) {
      if (line.includes(';')) skippingImport = false;
      continue;
    }
    if (/^\s*import\s+/.test(line)) {
      if (!line.includes(';')) skippingImport = true;
      continue;
    }
    if (/^\s*export\s+\{/.test(line)) {
      continue;
    }
    const cleaned = line
      .replace(/^\s*export\s+default\s+/, '')
      .replace(/^\s*export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/, '');
    out.push(cleaned);
  }
  return `// --- module: ${filename} ---\n${out.join('\n')}\n`;
}

export function mergeThemeConfigs(defaultConfig = {}, userConfig = null) {
  if (!userConfig || typeof userConfig !== 'object') {
    return {
      ...defaultConfig,
      features: { ...(defaultConfig.features || {}) },
      cdp: { ...(defaultConfig.cdp || {}) }
    };
  }
  return {
    ...defaultConfig,
    ...userConfig,
    features: {
      ...(defaultConfig.features || {}),
      ...(userConfig.features || {})
    },
    cdp: {
      ...(defaultConfig.cdp || {}),
      ...(userConfig.cdp || {})
    }
  };
}

export function buildCdpBundle({ includeUserArt = true, includeV2Assets = true } = {}) {
  const coreOrder = [
    'tokens.js',
    'crest-svg.js',
    'selector-registry.js',
    'audio-synth.js',
    'voice-engine.js',
    'particles.js',
    'stage-engine.js',
    'schorl-monitor.js',
    'runtime.js'
  ];

  const moduleBodies = coreOrder.map((file) => {
    const full = path.join(kitRoot, 'core', file);
    const src = fs.readFileSync(full, 'utf8');
    return stripEsmWrappers(src, file);
  });

  const themeCss = fs.readFileSync(path.join(kitRoot, 'core', 'theme.css'), 'utf8');
  const defaultThemeConfig = readJsonIfExists(path.join(projectRoot, 'config', 'theme.default.json'), {});
  const userThemeConfig = readJsonIfExists(path.join(projectRoot, 'config', 'theme.user.json'), null);
  const mergedThemeConfig = mergeThemeConfigs(defaultThemeConfig, userThemeConfig);
  const defaultSelectors = readJsonIfExists(path.join(projectRoot, 'config', 'selectors.default.json'), {});
  const userSelectors = readJsonIfExists(path.join(projectRoot, 'config', 'selectors.user.json'), null);
  const artAssets = includeUserArt
    ? loadProjectArtAssets(projectRoot)
    : { sidebarSkinDataUri: null, portraitDataUri: null, discityMapDataUri: null, sources: {} };
  const v2LayersRes = includeV2Assets ? loadV2CinemaLayers(projectRoot) : null;
  const fixedVoicesRes = includeV2Assets
    ? loadFixedVoiceAssets(projectRoot)
    : { uris: { boot: null, shutdown: null, idle: null }, sources: { boot: null, shutdown: null, idle: null }, bytes: { boot: 0, shutdown: 0, idle: 0, total: 0 } };

  const bundleSource = `/* ============================================================================
 * MBCC × Shalom (MBCC-S-017) — Antigravity Skin Runtime Bundle
 * Built at: ${new Date().toISOString()}
 * Zero-dependency, idempotent, toggleable & zero-leak disposable IIFE.
 * ============================================================================ */
(function (globalScope) {
  'use strict';

  // Dispose any previously injected bundle instance cleanly before replacing the facade
  // so repeated cdp-apply calls never duplicate overlays or leak MutationObservers.
  if (globalScope && globalScope.__MBCC_SHALOM_SKIN__) {
    try {
      const prevFacade = globalScope.__MBCC_SHALOM_SKIN__;
      if (typeof prevFacade.disposeAll === 'function') prevFacade.disposeAll();
      else if (typeof prevFacade.dispose === 'function') prevFacade.dispose();
    } catch {
      // Ignore teardown errors from older bundle versions
    }
  }

${moduleBodies.join('\n')}

  const BUNDLED_THEME_CSS = ${JSON.stringify(themeCss)};
  const BUNDLED_DEFAULT_CONFIG = ${JSON.stringify(mergedThemeConfig)};
  const BUNDLED_DEFAULT_SELECTORS = ${JSON.stringify(defaultSelectors)};
  const BUNDLED_USER_SELECTORS = ${JSON.stringify(userSelectors)};
  const BUNDLED_SIDEBAR_SKIN = ${JSON.stringify(artAssets.sidebarSkinDataUri)};
  const BUNDLED_V2_LAYERS = ${JSON.stringify(v2LayersRes ? v2LayersRes.data : null)};
  const BUNDLED_FIXED_VOICES = ${JSON.stringify(fixedVoicesRes.uris)};

  const mountedDocs = new Set();

  function getDoc(doc) {
    return doc || (typeof document !== 'undefined' ? document : null);
  }

  const facade = {
    version: '2.0.0',
    mount(overrides = {}, doc = null) {
      const targetDoc = getDoc(doc);
      if (!targetDoc) throw new Error('No DOM document available');
      const alreadyMounted = Boolean(getSkinInstance(targetDoc));
      const mergedConfig = alreadyMounted
        ? overrides.config || undefined
        : {
            ...BUNDLED_DEFAULT_CONFIG,
            ...(overrides.config || {}),
            features: {
              ...(BUNDLED_DEFAULT_CONFIG.features || {}),
              ...((overrides.config && overrides.config.features) || {})
            }
          };
      const inst = mountSkin(targetDoc, {
        config: mergedConfig,
        selectors: BUNDLED_DEFAULT_SELECTORS,
        userSelectors: overrides.userSelectors || BUNDLED_USER_SELECTORS,
        themeCss: overrides.themeCss !== undefined ? overrides.themeCss : BUNDLED_THEME_CSS,
        sidebarSkinDataUri:
          overrides.sidebarSkinDataUri !== undefined ? overrides.sidebarSkinDataUri : BUNDLED_SIDEBAR_SKIN,
        v2CinemaLayers: overrides.v2CinemaLayers !== undefined ? overrides.v2CinemaLayers : BUNDLED_V2_LAYERS,
        fixedVoiceUris: overrides.fixedVoiceUris !== undefined ? overrides.fixedVoiceUris : BUNDLED_FIXED_VOICES,
        playBootOnMount: Boolean(overrides.playBootOnMount)
      });
      mountedDocs.add(targetDoc);
      return inst;
    },
    pause(doc = null) {
      return pauseSkin(getDoc(doc));
    },
    resume(doc = null) {
      return resumeSkin(getDoc(doc));
    },
    toggle(doc = null) {
      return toggleSkin(getDoc(doc));
    },
    dispose(doc = null) {
      const targetDoc = getDoc(doc);
      if (targetDoc) mountedDocs.delete(targetDoc);
      return disposeSkin(targetDoc);
    },
    disposeAll() {
      let count = 0;
      for (const d of [...mountedDocs]) {
        if (disposeSkin(d)) count += 1;
        mountedDocs.delete(d);
      }
      const fallbackDoc = getDoc(null);
      if (fallbackDoc && disposeSkin(fallbackDoc)) count += 1;
      return count;
    },
    diagnose(doc = null) {
      const targetDoc = getDoc(doc);
      const inst = getSkinInstance(targetDoc);
      if (inst) return inst.diagnose();
      return {
        mounted: false,
        paused: false,
        ownedNodeCount: targetDoc ? targetDoc.querySelectorAll('[data-mbcc-owned="true"]').length : 0,
        domHealth: targetDoc ? diagnoseLandmarks(targetDoc, mergeSelectorConfig(BUNDLED_DEFAULT_SELECTORS, BUNDLED_USER_SELECTORS)) : null
      };
    },
    replayBoot(doc = null, opts = {}) {
      const inst = getSkinInstance(getDoc(doc));
      if (inst) inst.replayBoot(opts);
    },
    replayShutdown(doc = null, opts = {}) {
      const inst = getSkinInstance(getDoc(doc));
      if (inst) inst.replayShutdown(opts);
    },
    toggleIdleVoice(doc = null) {
      const inst = getSkinInstance(getDoc(doc));
      return inst ? inst.toggleIdleVoice() : false;
    },
    getVoiceState(doc = null) {
      const inst = getSkinInstance(getDoc(doc));
      return inst ? inst.getVoiceState() : null;
    },
    getInstance(doc = null) {
      return getSkinInstance(getDoc(doc));
    }
  };

  globalScope.__MBCC_SHALOM_SKIN__ = facade;
})(typeof globalThis !== 'undefined' ? globalThis : window);
`;

  // Build-time syntax sanity check (catches malformed ESM stripping or duplicate top-level identifiers)
  try {
    new Function(bundleSource);
  } catch (err) {
    throw new Error(`Generated CDP bundle failed syntax validation: ${err.message}`);
  }

  const distDir = path.join(kitRoot, 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const bundlePath = path.join(distDir, 'mbcc-shalom.bundle.js');
  fs.writeFileSync(bundlePath, bundleSource, 'utf8');

  const sha256 = crypto.createHash('sha256').update(bundleSource, 'utf8').digest('hex');
  const embeddedVoices = Object.entries(fixedVoicesRes.uris)
    .filter(([, uri]) => Boolean(uri))
    .map(([slot]) => slot);
  const manifest = {
    name: 'mbcc-shalom-cdp-skin',
    version: '2.0.0',
    builtAt: new Date().toISOString(),
    bundleFile: 'mbcc-shalom.bundle.js',
    bytes: Buffer.byteLength(bundleSource, 'utf8'),
    sha256,
    hasUserTheme: Boolean(userThemeConfig),
    hasUserSelectors: Boolean(userSelectors),
    embeddedSidebarSkin: Boolean(artAssets.sidebarSkinDataUri),
    embeddedV2Layers: Boolean(v2LayersRes),
    v2LayerBytes: v2LayersRes ? v2LayersRes.bytes : 0,
    embeddedVoices,
    voiceBytes: fixedVoicesRes.bytes.total,
    assetSources: {
      ...artAssets.sources,
      v2CinemaLayers: v2LayersRes ? v2LayersRes.source : null,
      voices: fixedVoicesRes.sources
    }
  };
  const manifestPath = path.join(distDir, 'manifest.json');
  fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  return { bundlePath, manifestPath, manifest };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const result = buildCdpBundle();
  console.log(
    `[build:cdp] Built ${path.relative(projectRoot, result.bundlePath)} (${(result.manifest.bytes / 1024).toFixed(1)} KiB, sidebarSkin=${result.manifest.embeddedSidebarSkin}, v2Layers=${result.manifest.embeddedV2Layers}, voices=${result.manifest.embeddedVoices.join(',') || 'none'})`
  );
}
