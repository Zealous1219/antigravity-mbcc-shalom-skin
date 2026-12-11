/**
 * MBCC × Shalom Skin Kit — Idempotent & Zero-Leak Runtime Controller
 *
 * Guarantees:
 * 1. Idempotent per `document` (tracked via WeakMap): double-mounting cleanly updates or reuses state.
 * 2. Instant Pause / Resume kill-switch (`pauseSkin` / `resumeSkin` / `toggleSkin`): lets the user
 *    switch back to 100% vanilla Antigravity UI in 1 click without losing preferences or restarting.
 * 3. Zero-leak `disposeSkin()`: removes every `[data-mbcc-owned]` DOM node, `<style>` tag,
 *    `data-mbcc-*` attribute on `<html>` and landmarks, MutationObserver, event listener, RAF, and timer.
 * 4. Upgrade-resilient: resolves landmarks via 3-tier selector registry and degrades gracefully if
 *    Antigravity changes its DOM structure across releases.
 */

import { buildTokenCss } from './tokens.js';
import { buildMBCCCrestElement } from './crest-svg.js';
import { DEFAULT_SELECTORS, mergeSelectorConfig, resolveAllLandmarks, diagnoseLandmarks } from './selector-registry.js';
import { createAudioSynth } from './audio-synth.js';
import { createVoiceEngine, FIXED_VOICE_SLOTS, FIXED_VOICE_META } from './voice-engine.js';
import { createAmbientParticles } from './particles.js';
import { createStageEngine } from './stage-engine.js';
import { createSchorlMonitor } from './schorl-monitor.js';

const INSTANCES = new WeakMap();

const HTML_OWNED_ATTRS = [
  'data-mbcc-shalom',
  'data-mbcc-paused',
  'data-mbcc-mode',
  'data-mbcc-radius',
  'data-mbcc-grid',
  'data-mbcc-watermark',
  'data-mbcc-sidebar-skin'
];

export const DEFAULT_RUNTIME_CONFIG = Object.freeze({
  enabled: true,
  mode: 'dark',
  chiefCallsign: 'CHIEF · SHP-13',
  bureauCode: 'MBCC-L244',
  liaisonCode: 'MBCC-S-017',
  features: {
    bootAnimation: false, // Only auto-play when explicitly requested by boot flag
    shutdownBlossom: true,
    shalomStageStyle: 'noir',
    voiceBoot: true,
    voiceShutdown: true,
    voiceIdle: true,
    crestWatermark: true,
    watermarkOpacity: 0.055,
    observatoriumGrid: true,
    zeroRadius: true,
    sidebarSkin: true,
    sidebarSkinOpacity: 0.56,
    ambientParticles: 'blossom',
    audioSfx: true,
    floatingDeck: true,
    schorlPill: true,
    respectReducedMotion: true
  }
});

function mergeRuntimeConfig(input = {}) {
  return {
    ...DEFAULT_RUNTIME_CONFIG,
    ...input,
    features: {
      ...DEFAULT_RUNTIME_CONFIG.features,
      ...(input.features || {})
    }
  };
}

/**
 * Mounts (or updates) the MBCC × Shalom skin on a given `document`.
 * Uses pure DOM creation (zero `innerHTML`) for Chromium Trusted Types safety,
 * diff-based landmark tagging, and automatic exception rollback on partial failure.
 */
export function mountSkin(doc, options = {}) {
  if (!doc || !doc.documentElement) {
    throw new Error('mountSkin requires a valid DOM Document');
  }

  // Idempotency: if already mounted on this document, update assets + config cleanly instead of duplicating nodes
  const existing = INSTANCES.get(doc);
  if (existing && !existing.isDisposed()) {
    const assetUpdates = {};
    if (typeof options.themeCss === 'string') assetUpdates.themeCss = options.themeCss;
    if (options.sidebarSkinDataUri !== undefined) assetUpdates.sidebarSkinDataUri = options.sidebarSkinDataUri;
    if (options.v2CinemaLayers !== undefined) assetUpdates.v2CinemaLayers = options.v2CinemaLayers;
    if (options.fixedVoiceUris !== undefined) assetUpdates.fixedVoiceUris = options.fixedVoiceUris;
    if (Object.keys(assetUpdates).length > 0 && typeof existing.updateAssets === 'function') {
      existing.updateAssets(assetUpdates);
    }
    if (options.config) existing.updateConfig(options.config);
    if (options.playBootOnMount) existing.replayBoot();
    return existing;
  }

  const win = doc.defaultView || (typeof window !== 'undefined' ? window : null);
  const root = doc.documentElement;
  let config = mergeRuntimeConfig(options.config || {});
  const selectorConfig = mergeSelectorConfig(options.selectors || DEFAULT_SELECTORS, options.userSelectors || null);
  let baseCssText = typeof options.themeCss === 'string' ? options.themeCss : '';
  let sidebarSkinDataUri = options.sidebarSkinDataUri || null;
  let paused = config.enabled === false;
  let disposed = false;

  const currentLandmarks = new Map(); // landmarkName -> Element
  const ownedElements = new Set();
  const cleanupFns = [];

  let styleEl = null;
  let audio = null;
  let voice = null;
  let particles = null;
  let stage = null;
  let schorlMonitor = null;
  let watermarkLayer = null;
  let renderedWatermarkMode = null;
  let standbyLayer = null;
  let standbyCard = null;
  let standbyCrestSlot = null;
  let standbyHumHint = null;
  let renderedStandbyMode = null;
  const hiddenGreetingEls = new Set();
  let sidebarSkinLayer = null;
  let sidebarSkinImg = null;
  let chiefBadge = null;
  let chiefBureauEl = null;
  let chiefNameEl = null;
  let chiefLiaisonEl = null;
  let lastSidebarEl = null;
  let lastObservedCanvas = null;
  let resizeObserver = null;
  let obsTimer = null;
  let chiefDebounceTimer = null;
  let observer = null;
  let deckDock = null;
  let launcherBtn = null;
  let sleepBtn = null;
  let deckPanel = null;

  function createEl(tag, props = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k === 'type') {
        node.type = v;
        node.setAttribute('type', v);
      } else if (k === 'value') {
        node.value = v;
        node.setAttribute('value', String(v));
      } else if (k === 'style' && typeof v === 'string') {
        node.setAttribute('style', v);
      } else if (v !== undefined && v !== null) {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of children) {
      if (typeof child === 'string') {
        if (typeof doc.createTextNode === 'function') {
          node.appendChild(doc.createTextNode(child));
        } else {
          const span = doc.createElement('span');
          span.textContent = child;
          node.appendChild(span);
        }
      } else if (child) {
        node.appendChild(child);
      }
    }
    return node;
  }

  function clearChildren(node) {
    if (!node) return;
    while (node.firstChild) {
      node.removeChild(node.firstChild);
    }
  }

  function trackOwned(el) {
    if (el) {
      el.setAttribute('data-mbcc-owned', 'true');
      ownedElements.add(el);
    }
    return el;
  }

  function isOwnedNode(node) {
    if (!node) return false;
    if (typeof node.getAttribute === 'function' && node.getAttribute('data-mbcc-owned') === 'true') {
      return true;
    }
    if (typeof node.closest === 'function') {
      try {
        if (node.closest('[data-mbcc-owned="true"]')) return true;
      } catch {
        // Ignore
      }
    }
    if (node.nodeType === 3 && node.parentNode) {
      return isOwnedNode(node.parentNode);
    }
    return false;
  }

  function isPurelyOwnedMutationList(records) {
    if (!Array.isArray(records) || records.length === 0) return false;
    for (const rec of records) {
      if (!rec) continue;
      if (isOwnedNode(rec.target)) continue;
      if (rec.type === 'characterData') return false;
      const added = rec.addedNodes ? [...rec.addedNodes] : [];
      const removed = rec.removedNodes ? [...rec.removedNodes] : [];
      const touched = [...added, ...removed];
      if (touched.length === 0) return false;
      if (!touched.every((n) => isOwnedNode(n))) return false;
    }
    return true;
  }

  function clearHiddenGreeting() {
    for (const el of hiddenGreetingEls) {
      if (el && typeof el.removeAttribute === 'function') {
        el.removeAttribute('data-mbcc-native-greeting');
      }
    }
    hiddenGreetingEls.clear();
  }

  function clearLandmarkTags() {
    for (const el of currentLandmarks.values()) {
      if (el && typeof el.removeAttribute === 'function') {
        el.removeAttribute('data-mbcc-landmark');
      }
    }
    currentLandmarks.clear();
    lastSidebarEl = null;
    clearHiddenGreeting();
  }

  function teardown() {
    if (disposed) return;
    disposed = true;
    if (obsTimer) {
      clearTimeout(obsTimer);
      obsTimer = null;
    }
    if (chiefDebounceTimer) {
      clearTimeout(chiefDebounceTimer);
      chiefDebounceTimer = null;
    }
    if (resizeObserver) {
      try {
        resizeObserver.disconnect();
      } catch {
        // Ignore
      }
      resizeObserver = null;
      lastObservedCanvas = null;
    }
    if (observer) {
      try {
        observer.disconnect();
      } catch {
        // Ignore
      }
      observer = null;
    }
    for (const fn of cleanupFns) {
      try {
        fn();
      } catch {
        // Ignore
      }
    }
    cleanupFns.length = 0;

    if (stage) {
      try {
        stage.dispose();
      } catch {
        // Ignore
      }
      stage = null;
    }
    if (schorlMonitor) {
      try {
        schorlMonitor.dispose();
      } catch {
        // Ignore
      }
      schorlMonitor = null;
    }
    if (particles) {
      try {
        particles.dispose();
      } catch {
        // Ignore
      }
      particles = null;
    }
    if (audio) {
      try {
        audio.dispose();
      } catch {
        // Ignore
      }
      audio = null;
    }
    if (voice) {
      try {
        voice.dispose();
      } catch {
        // Ignore
      }
      voice = null;
    }
    clearLandmarkTags();

    for (const el of ownedElements) {
      if (el && el.parentNode) {
        el.parentNode.removeChild(el);
      }
    }
    ownedElements.clear();

    if (typeof doc.querySelectorAll === 'function') {
      const leftovers = doc.querySelectorAll('[data-mbcc-owned="true"]');
      for (const node of leftovers) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    }

    for (const attr of HTML_OWNED_ATTRS) {
      root.removeAttribute(attr);
    }
    if (root.style && typeof root.style.removeProperty === 'function') {
      root.style.removeProperty('--mbcc-sidebar-skin-opacity');
      root.style.removeProperty('--mbcc-watermark-opacity');
    }

    INSTANCES.delete(doc);
  }

  function syncRootAttributes() {
    root.setAttribute('data-mbcc-shalom', 'on');
    root.setAttribute('data-mbcc-paused', paused ? 'true' : 'false');
    root.setAttribute('data-mbcc-mode', config.mode === 'light' ? 'light' : 'dark');
    root.setAttribute('data-mbcc-radius', config.features.zeroRadius ? 'zero' : 'soft');
    root.setAttribute('data-mbcc-grid', config.features.observatoriumGrid ? 'on' : 'off');
    root.setAttribute('data-mbcc-watermark', config.features.crestWatermark ? 'on' : 'off');
    root.setAttribute('data-mbcc-sidebar-skin', config.features.sidebarSkin ? 'on' : 'off');
    if (root.style && typeof root.style.setProperty === 'function') {
      root.style.setProperty('--mbcc-sidebar-skin-opacity', String(config.features.sidebarSkinOpacity ?? 0.56));
      if (typeof config.features.watermarkOpacity === 'number') {
        root.style.setProperty('--mbcc-watermark-opacity', String(config.features.watermarkOpacity));
      }
    }
  }

  function renderWatermark(force = false) {
    const nextMode = config.mode === 'light' ? 'light' : 'dark';
    if (watermarkLayer && (force || renderedWatermarkMode !== nextMode || !watermarkLayer.firstChild)) {
      renderedWatermarkMode = nextMode;
      clearChildren(watermarkLayer);
      watermarkLayer.appendChild(
        buildMBCCCrestElement(doc, {
          uid: 'mbcc-wm-live',
          mode: nextMode
        })
      );
    }
    if (standbyCrestSlot && (force || renderedStandbyMode !== nextMode || !standbyCrestSlot.firstChild)) {
      renderedStandbyMode = nextMode;
      clearChildren(standbyCrestSlot);
      standbyCrestSlot.appendChild(
        buildMBCCCrestElement(doc, {
          uid: 'mbcc-standby-seal',
          mode: nextMode
        })
      );
    }
  }

  function syncWorkspaceOverlayBounds() {
    if (disposed) return;
    const mainEl = currentLandmarks.get('mainCanvas') || null;
    const composerEl = currentLandmarks.get('composer') || null;

    let left = 0;
    let top = 0;
    let width = (win && win.innerWidth) || 0;
    let height = (win && win.innerHeight) || 0;
    let hasMainRect = false;

    if (mainEl && typeof mainEl.getBoundingClientRect === 'function') {
      const r = mainEl.getBoundingClientRect();
      if (r && r.width > 80 && r.height > 80) {
        left = Math.round(r.left);
        top = Math.round(r.top);
        width = Math.round(r.width);
        height = Math.round(r.height);
        hasMainRect = true;
      }
    }

    if (watermarkLayer && watermarkLayer.style) {
      if (hasMainRect) {
        watermarkLayer.style.left = `${left}px`;
        watermarkLayer.style.top = `${top}px`;
        watermarkLayer.style.width = `${width}px`;
        watermarkLayer.style.height = `${height}px`;
      } else {
        watermarkLayer.style.left = '0px';
        watermarkLayer.style.top = '0px';
        watermarkLayer.style.width = '100vw';
        watermarkLayer.style.height = '100vh';
      }
    }

    if (standbyLayer && standbyLayer.style) {
      let availH = hasMainRect ? Math.round(height * 0.72) : Math.round(height * 0.65);
      if (hasMainRect && composerEl && typeof composerEl.getBoundingClientRect === 'function') {
        const cr = composerEl.getBoundingClientRect();
        if (cr && cr.top > top + 140) {
          availH = Math.max(180, Math.round(cr.top - top - 16));
        }
      }
      if (hasMainRect) {
        standbyLayer.style.left = `${left}px`;
        standbyLayer.style.top = `${top}px`;
        standbyLayer.style.width = `${width}px`;
        standbyLayer.style.height = `${availH}px`;
      } else {
        standbyLayer.style.left = '0px';
        standbyLayer.style.top = '0px';
        standbyLayer.style.width = '100vw';
        standbyLayer.style.height = `${Math.max(240, availH)}px`;
      }
    }
  }

  function findNativeGreetingBlocks(mainEl, composerEl) {
    if (!mainEl) return [];
    const results = new Set();
    const containsInteractive = (node) => {
      if (!node) return true;
      if (composerEl && typeof node.contains === 'function' && node.contains(composerEl)) return true;
      if (typeof node.matches === 'function') {
        try {
          if (node.matches('button, a, input, textarea, select, [contenteditable="true"], [role="combobox"], [role="button"]')) {
            return true;
          }
        } catch {
          // Ignore
        }
      }
      if (typeof node.querySelector === 'function') {
        if (node.querySelector('button, a, input, textarea, select, [contenteditable="true"], [role="combobox"], [role="button"]')) {
          return true;
        }
      }
      return false;
    };

    const hasHeroContent = (node) => {
      if (!node) return false;
      const txt = (node.textContent || '').trim();
      if (txt.length > 0 && txt.length <= 240) return true;
      if (typeof node.querySelector === 'function' && node.querySelector('svg, img')) return true;
      return false;
    };

    // Walk along the path from composerEl up to mainEl and collect non-interactive sibling hero blocks
    // (works regardless of which random greeting phrase Antigravity displays!)
    if (composerEl) {
      let cur = composerEl;
      for (let depth = 0; cur && cur !== mainEl && depth < 12; depth++) {
        const parent = cur.parentElement || cur.parentNode;
        if (!parent) break;
        const siblings = parent.children ? [...parent.children] : [];
        for (const sib of siblings) {
          if (sib === cur || isOwnedNode(sib)) continue;
          if (!containsInteractive(sib) && hasHeroContent(sib)) {
            results.add(sib);
          }
        }
        cur = parent;
      }
    }

    // Fallback: direct non-interactive heading/hero blocks inside mainEl
    if (results.size === 0 && typeof mainEl.querySelectorAll === 'function') {
      const headings = mainEl.querySelectorAll('h1, h2, h3');
      for (const h of headings) {
        if (isOwnedNode(h) || containsInteractive(h)) continue;
        let target = h;
        for (let step = 0; step < 3; step++) {
          const parent = target.parentElement || target.parentNode;
          if (parent && parent !== mainEl && !containsInteractive(parent) && hasHeroContent(parent)) {
            target = parent;
          } else {
            break;
          }
        }
        results.add(target);
      }
    }

    return [...results];
  }

  function syncStandbyCard() {
    if (!standbyLayer) return;
    const mainEl = currentLandmarks.get('mainCanvas') || null;
    const composerEl = currentLandmarks.get('composer') || null;
    const hasConversationView = Boolean(doc.querySelector('[data-testid="conversation-view"]'));
    const hasUserBubble = Boolean(doc.querySelector('[data-testid="user-message-bubble"]'));
    const isNewChatHome = Boolean(!disposed && !paused && mainEl && composerEl && !hasConversationView && !hasUserBubble);

    if (!isNewChatHome) {
      standbyLayer.classList.add('mbcc-hidden');
      clearHiddenGreeting();
      return;
    }

    const nextBlocks = new Set(findNativeGreetingBlocks(mainEl, composerEl));
    for (const prev of [...hiddenGreetingEls]) {
      if (!nextBlocks.has(prev)) {
        if (prev && typeof prev.removeAttribute === 'function') {
          prev.removeAttribute('data-mbcc-native-greeting');
        }
        hiddenGreetingEls.delete(prev);
      }
    }
    for (const el of nextBlocks) {
      if (!hiddenGreetingEls.has(el) && typeof el.setAttribute === 'function') {
        el.setAttribute('data-mbcc-native-greeting', 'true');
        hiddenGreetingEls.add(el);
      }
    }
    standbyLayer.classList.remove('mbcc-hidden');
    syncWorkspaceOverlayBounds();
  }

  function syncChiefBadgeText() {
    if (chiefBureauEl) chiefBureauEl.textContent = config.bureauCode || 'MBCC-L244';
    if (chiefNameEl) chiefNameEl.textContent = config.chiefCallsign || 'CHIEF · SHP-13';
    if (chiefLiaisonEl) chiefLiaisonEl.textContent = `当前协同：${config.liaisonCode || 'MBCC-S-017'} 瑟琳`;
  }

  function applySidebarEnhancements(sidebarEl, { forceContent = false } = {}) {
    if (!sidebarEl) return;

    if (!sidebarSkinLayer) {
      sidebarSkinLayer = trackOwned(createEl('div', { className: 'mbcc-sidebar-skin-layer', 'aria-hidden': 'true' }));
      sidebarSkinImg = createEl('div', { className: 'mbcc-sidebar-skin-img' });
      const scrim = createEl('div', { className: 'mbcc-sidebar-skin-scrim' });
      sidebarSkinLayer.appendChild(sidebarSkinImg);
      sidebarSkinLayer.appendChild(scrim);
      forceContent = true;
    }

    if (forceContent && sidebarSkinImg && sidebarSkinImg.style) {
      sidebarSkinImg.style.backgroundImage = sidebarSkinDataUri ? `url("${sidebarSkinDataUri}")` : 'none';
    }
    if (sidebarSkinLayer.parentNode !== sidebarEl && typeof sidebarEl.insertBefore === 'function') {
      sidebarEl.insertBefore(sidebarSkinLayer, sidebarEl.firstChild || null);
    }

    if (!chiefBadge) {
      chiefBureauEl = createEl('span', { 'data-role': 'bureau-code' });
      chiefNameEl = createEl('div', { className: 'mbcc-chief-badge-name', 'data-role': 'chief-name' });
      chiefLiaisonEl = createEl('div', { 'data-role': 'liaison-label' });
      const editBtn = createEl('button', {
        type: 'button',
        className: 'mbcc-chief-edit-btn',
        title: '自定义局长代号',
        'aria-label': '自定义局长代号',
        textContent: '✎'
      });
      const onEditClick = () => {
        if (deckPanel) {
          deckPanel.classList.remove('mbcc-hidden');
          syncDeckUI();
          const input = deckPanel.querySelector('[data-role="input-chief"]');
          if (input && typeof input.focus === 'function') input.focus();
        }
      };
      editBtn.addEventListener('click', onEditClick);
      cleanupFns.push(() => editBtn.removeEventListener('click', onEditClick));

      chiefBadge = trackOwned(
        createEl('div', { className: 'mbcc-chief-badge' }, [
          createEl('div', { className: 'mbcc-chief-badge-top' }, [
            chiefBureauEl,
            createEl('span', { className: 'mbcc-chief-role-tag', textContent: '局长 · CHIEF' })
          ]),
          createEl('div', { className: 'mbcc-chief-badge-main' }, [
            createEl('div', { className: 'mbcc-chief-badge-ident' }, [
              chiefNameEl,
              createEl('div', {
                className: 'mbcc-chief-badge-authority',
                textContent: '米诺斯危机管理局 · 最高权限'
              })
            ]),
            editBtn
          ]),
          createEl('div', { className: 'mbcc-chief-badge-protocol' }, [
            createEl('div', {}, [
              '枷锁协议：',
              createEl('strong', { textContent: 'ACTIVE' }),
              ' · 权限 ',
              createEl('strong', { textContent: 'FULL' })
            ]),
            chiefLiaisonEl
          ])
        ])
      );
      forceContent = true;
    }

    if (forceContent) {
      syncChiefBadgeText();
    }

    if (chiefBadge.parentNode !== sidebarEl && typeof sidebarEl.appendChild === 'function') {
      sidebarEl.appendChild(chiefBadge);
    }
    lastSidebarEl = sidebarEl;
  }

  /**
   * Diff-based landmark tagging: never strips & re-applies unchanged landmark attributes.
   */
  function refreshLandmarks({ forceSidebarSync = false } = {}) {
    if (disposed) return;
    const resolved = resolveAllLandmarks(doc, selectorConfig);
    const nextElements = new Set();

    for (const info of Object.values(resolved)) {
      if (info && info.element) nextElements.add(info.element);
    }

    // Remove stale tags only for landmarks whose element changed or disappeared
    for (const [name, prevEl] of [...currentLandmarks.entries()]) {
      const nextEl = resolved[name]?.element || null;
      if (prevEl !== nextEl) {
        if (prevEl && !nextElements.has(prevEl) && typeof prevEl.removeAttribute === 'function') {
          prevEl.removeAttribute('data-mbcc-landmark');
        }
        currentLandmarks.delete(name);
      }
    }

    // Apply tags only when new or changed
    for (const [name, info] of Object.entries(resolved)) {
      const el = info?.element || null;
      if (!el) continue;
      if (currentLandmarks.get(name) !== el || (typeof el.getAttribute === 'function' && el.getAttribute('data-mbcc-landmark') !== name)) {
        if (typeof el.setAttribute === 'function') {
          el.setAttribute('data-mbcc-landmark', name);
        }
        currentLandmarks.set(name, el);
      }
    }

    const sidebarEl = resolved.leftSidebar?.element || null;
    if (sidebarEl) {
      const needsAttach =
        forceSidebarSync ||
        sidebarEl !== lastSidebarEl ||
        !sidebarSkinLayer ||
        sidebarSkinLayer.parentNode !== sidebarEl ||
        !chiefBadge ||
        chiefBadge.parentNode !== sidebarEl;
      if (needsAttach) {
        applySidebarEnhancements(sidebarEl, { forceContent: forceSidebarSync });
      }
    }

    const mainEl = resolved.mainCanvas?.element || null;
    if (resizeObserver && (mainEl !== lastObservedCanvas || forceSidebarSync)) {
      try {
        resizeObserver.disconnect();
        if (mainEl) resizeObserver.observe(mainEl);
        if (sidebarEl) resizeObserver.observe(sidebarEl);
      } catch {
        // Ignore
      }
      lastObservedCanvas = mainEl;
    }

    syncWorkspaceOverlayBounds();
    syncStandbyCard();
    if (schorlMonitor) schorlMonitor.evaluate();
  }

  function buildFloatingDeck(apiRef) {
    if (!config.features.floatingDeck || !doc.body) return;

    launcherBtn = createEl(
      'button',
      {
        type: 'button',
        className: 'mbcc-deck-launcher',
        'aria-label': '打开 MBCC S-017 皮肤控制面板'
      },
      [
        createEl('span', { className: 'mbcc-schorl-gem' }),
        createEl('span', { 'data-role': 'launcher-text', textContent: 'S-017 · SKIN' })
      ]
    );

    sleepBtn = createEl('button', {
      type: 'button',
      className: 'mbcc-deck-sleep',
      'data-role': 'sleep-launcher',
      title: '休眠化花 · 四瓣晶花海',
      'aria-label': '进入花海休眠动画',
      textContent: '⏻'
    });

    deckDock = trackOwned(createEl('div', { className: 'mbcc-deck-dock' }, [launcherBtn, sleepBtn]));

    const selParticles = createEl(
      'select',
      { className: 'mbcc-deck-select', 'data-role': 'sel-particles' },
      [
        createEl('option', { value: 'blossom', textContent: '四瓣晶花' }),
        createEl('option', { value: 'plum', textContent: '梅紫星尘' }),
        createEl('option', { value: 'snow', textContent: '静雪微粒' }),
        createEl('option', { value: 'off', textContent: '关闭' })
      ]
    );

    const makeCheckboxRow = (leftRole, leftText, rightRole, rightText) =>
      createEl('div', { className: 'mbcc-deck-row' }, [
        createEl('label', {}, [createEl('input', { type: 'checkbox', 'data-role': leftRole }), ` ${leftText}`]),
        createEl('label', {}, [createEl('input', { type: 'checkbox', 'data-role': rightRole }), ` ${rightText}`])
      ]);

    deckPanel = trackOwned(
      createEl('div', { className: 'mbcc-deck-panel mbcc-hidden' }, [
        createEl('div', { className: 'mbcc-deck-head' }, [
          createEl('span', { className: 'mbcc-deck-title', textContent: 'MBCC-S-017 // 皮肤控制总台' }),
          createEl('span', { className: 'mbcc-health-badge', 'data-role': 'health-badge', textContent: 'DOM: --' })
        ]),
        createEl('div', { className: 'mbcc-deck-section' }, [
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('span', { textContent: '皮肤状态 (一键回退原版)' }),
            createEl('button', {
              type: 'button',
              className: 'mbcc-deck-btn mbcc-deck-btn-danger',
              'data-action': 'toggle-pause',
              textContent: '暂停皮肤'
            })
          ]),
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('span', { textContent: '主题模式' }),
            createEl('div', {}, [
              createEl('button', { type: 'button', className: 'mbcc-deck-btn', 'data-action': 'mode-dark', textContent: '夜华暗色' }),
              createEl('button', { type: 'button', className: 'mbcc-deck-btn', 'data-action': 'mode-light', textContent: '观测亮色' })
            ])
          ])
        ]),
        createEl('div', { className: 'mbcc-deck-section' }, [
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('label', { textContent: '局长代号' }),
            createEl('input', {
              type: 'text',
              className: 'mbcc-deck-input',
              'data-role': 'input-chief',
              maxlength: '28',
              style: 'width:140px'
            })
          ]),
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('label', { textContent: '侧栏立绘浓度' }),
            createEl('input', {
              type: 'range',
              min: '0',
              max: '0.9',
              step: '0.02',
              'data-role': 'input-opacity',
              style: 'width:120px'
            })
          ]),
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('label', { textContent: '环境粒子' }),
            selParticles
          ])
        ]),
        createEl('div', { className: 'mbcc-deck-section' }, [
          makeCheckboxRow('chk-watermark', 'MBCC 局徽水印', 'chk-grid', '观测室网格'),
          makeCheckboxRow('chk-radius', '0px 锐利边角', 'chk-sfx', '交互微音效')
        ]),
        createEl('div', { className: 'mbcc-deck-section' }, [
          createEl('div', { className: 'mbcc-deck-subhead' }, [
            createEl('span', { textContent: 'S-017 VOICE // 固定原声' }),
            createEl('span', { className: 'mbcc-deck-subhead-tag', textContent: '3 TRACKS' })
          ]),
          createEl(
            'div',
            { className: 'mbcc-voice-slot-list' },
            FIXED_VOICE_SLOTS.map((slot) => {
              const meta = FIXED_VOICE_META[slot];
              return createEl('div', { className: 'mbcc-voice-slot-row', 'data-voice-row': slot }, [
                createEl('div', { className: 'mbcc-voice-slot-info' }, [
                  createEl('span', { className: 'mbcc-voice-slot-name', textContent: meta.title }),
                  createEl('span', { className: 'mbcc-voice-slot-sub', textContent: meta.subtitle })
                ]),
                createEl('div', { className: 'mbcc-voice-slot-btns' }, [
                  createEl('button', {
                    type: 'button',
                    className: 'mbcc-voice-mini-btn mbcc-voice-preview-btn mbcc-deck-action',
                    'data-action': 'voice-preview',
                    'data-preview-voice': slot,
                    'aria-label': `试听${meta.title}`,
                    textContent: '▶'
                  }),
                  createEl('button', {
                    type: 'button',
                    className: 'mbcc-voice-mini-btn mbcc-voice-toggle-btn mbcc-deck-action mbcc-on',
                    'data-action': 'voice-toggle',
                    'data-toggle-voice': slot,
                    'aria-label': `开关${meta.title}`,
                    textContent: '🔊 开'
                  })
                ])
              ]);
            })
          ),
          createEl('div', {
            className: 'mbcc-voice-status',
            'data-role': 'voice-status',
            textContent: '已锁定三轨原声（各通道可独立开关；点击新对话局徽印章可触发轻哼）。'
          })
        ]),
        createEl('div', { className: 'mbcc-deck-section', style: 'border-bottom:none;padding-bottom:0;' }, [
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('button', { type: 'button', className: 'mbcc-deck-btn mbcc-deck-action', 'data-action': 'replay-boot', textContent: '重播开机电影' }),
            createEl('button', { type: 'button', className: 'mbcc-deck-btn mbcc-deck-action', 'data-action': 'replay-shutdown', textContent: '演练花海休眠' })
          ]),
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('button', { type: 'button', className: 'mbcc-deck-btn mbcc-deck-action', 'data-action': 'toggle-shalom-style', textContent: '40形态：彩图立绘' }),
            createEl('button', { type: 'button', className: 'mbcc-deck-btn mbcc-deck-action', 'data-action': 'toggle-vinyl', textContent: '留声机氛围音' })
          ]),
          createEl('div', { className: 'mbcc-deck-row' }, [
            createEl('button', { type: 'button', className: 'mbcc-deck-btn mbcc-deck-action', 'data-action': 'run-diagnose', textContent: 'DOM 自检' })
          ])
        ])
      ])
    );

    doc.body.appendChild(deckDock);
    doc.body.appendChild(deckPanel);

    const onLauncherClick = () => {
      deckPanel.classList.toggle('mbcc-hidden');
      syncDeckUI();
      audio.playTone('tick');
    };
    launcherBtn.addEventListener('click', onLauncherClick);
    cleanupFns.push(() => launcherBtn.removeEventListener('click', onLauncherClick));

    const onSleepClick = () => {
      deckPanel.classList.add('mbcc-hidden');
      apiRef.replayShutdown();
    };
    sleepBtn.addEventListener('click', onSleepClick);
    cleanupFns.push(() => sleepBtn.removeEventListener('click', onSleepClick));

    const onDeckClick = (e) => {
      const target = e && e.target;
      const btn =
        target && typeof target.closest === 'function'
          ? target.closest('.mbcc-deck-action') || target.closest('.mbcc-deck-btn') || target.closest('[data-action]')
          : null;
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      let suppressTick = false;
      if (action === 'toggle-pause') {
        if (paused) apiRef.resume();
        else apiRef.pause();
      } else if (action === 'mode-dark') {
        apiRef.updateConfig({ mode: 'dark' });
      } else if (action === 'mode-light') {
        apiRef.updateConfig({ mode: 'light' });
      } else if (action === 'replay-boot') {
        deckPanel.classList.add('mbcc-hidden');
        apiRef.replayBoot();
      } else if (action === 'replay-shutdown') {
        deckPanel.classList.add('mbcc-hidden');
        apiRef.replayShutdown();
      } else if (action === 'toggle-shalom-style') {
        const nextStyle = config.features.shalomStageStyle === 'silhouette' ? 'noir' : 'silhouette';
        persistStageStyle(nextStyle);
        apiRef.updateConfig({ features: { shalomStageStyle: nextStyle } });
      } else if (action === 'voice-toggle') {
        const slot = btn.getAttribute('data-toggle-voice');
        if (voice && slot) voice.toggleSlot(slot);
      } else if (action === 'voice-preview') {
        const slot = btn.getAttribute('data-preview-voice');
        if (voice && slot) {
          voice.preview(slot);
          suppressTick = true;
        }
      } else if (action === 'toggle-vinyl') {
        audio.toggleVinyl();
      } else if (action === 'run-diagnose') {
        refreshLandmarks({ forceSidebarSync: true });
      }
      if (!suppressTick && audio) audio.playTone('tick');
      syncDeckUI();
    };
    deckPanel.addEventListener('click', onDeckClick);
    cleanupFns.push(() => deckPanel.removeEventListener('click', onDeckClick));

    const bindInput = (selector, eventName, handler) => {
      const el = deckPanel.querySelector(selector);
      if (!el) return;
      el.addEventListener(eventName, handler);
      cleanupFns.push(() => el.removeEventListener(eventName, handler));
    };

    bindInput('[data-role="input-chief"]', 'input', (e) => {
      const nextCallsign = e.target.value || 'CHIEF · SHP-13';
      if (chiefDebounceTimer) clearTimeout(chiefDebounceTimer);
      chiefDebounceTimer = setTimeout(() => {
        chiefDebounceTimer = null;
        if (!disposed) {
          config = mergeRuntimeConfig({ ...config, chiefCallsign: nextCallsign });
          syncChiefBadgeText();
        }
      }, 150);
    });
    bindInput('[data-role="input-opacity"]', 'input', (e) => {
      apiRef.updateConfig({ features: { sidebarSkinOpacity: Number(e.target.value) } });
    });
    bindInput('[data-role="sel-particles"]', 'change', (e) => {
      apiRef.updateConfig({ features: { ambientParticles: e.target.value } });
    });
    bindInput('[data-role="chk-watermark"]', 'change', (e) => {
      apiRef.updateConfig({ features: { crestWatermark: e.target.checked } });
    });
    bindInput('[data-role="chk-grid"]', 'change', (e) => {
      apiRef.updateConfig({ features: { observatoriumGrid: e.target.checked } });
    });
    bindInput('[data-role="chk-radius"]', 'change', (e) => {
      apiRef.updateConfig({ features: { zeroRadius: e.target.checked } });
    });
    bindInput('[data-role="chk-sfx"]', 'change', (e) => {
      apiRef.updateConfig({ features: { audioSfx: e.target.checked } });
    });
  }

  const STAGE_STYLE_STORAGE_KEY = 'mbcc_v2_stage_style_v1';

  function loadPersistedStageStyle(fallback = 'noir') {
    try {
      if (win && win.localStorage && typeof win.localStorage.getItem === 'function') {
        const val = win.localStorage.getItem(STAGE_STYLE_STORAGE_KEY);
        if (val === 'noir' || val === 'silhouette') return val;
      }
    } catch {
      // Ignore storage errors
    }
    return fallback === 'silhouette' ? 'silhouette' : 'noir';
  }

  function persistStageStyle(nextStyle) {
    try {
      if (win && win.localStorage && typeof win.localStorage.setItem === 'function') {
        win.localStorage.setItem(STAGE_STYLE_STORAGE_KEY, nextStyle === 'silhouette' ? 'silhouette' : 'noir');
      }
    } catch {
      // Ignore storage errors
    }
  }

  function syncVoiceIndicators() {
    if (disposed) return;
    const voiceState = voice
      ? voice.getState()
      : { prefs: { boot: true, shutdown: true, idle: true }, activeSlot: null };
    const { prefs, activeSlot } = voiceState;

    config.features.voiceBoot = Boolean(prefs.boot);
    config.features.voiceShutdown = Boolean(prefs.shutdown);
    config.features.voiceIdle = Boolean(prefs.idle);

    if (standbyCard && standbyHumHint) {
      const isHumming = activeSlot === 'idle';
      standbyCard.classList.toggle('mbcc-humming', isHumming);
      standbyCard.setAttribute('aria-pressed', isHumming ? 'true' : 'false');
      standbyHumHint.textContent = isHumming
        ? '♪ 正在聆听瑟琳轻哼 · 再次点击停止'
        : prefs.idle
          ? '♪ 点击局徽印章 · 聆听瑟琳轻哼'
          : '🔇 待机轻哼已关闭（可在 S-017 总台开启）';
    }

    if (deckPanel) {
      const toggleBtns = deckPanel.querySelectorAll('.mbcc-voice-toggle-btn');
      for (const btn of toggleBtns) {
        const slot = btn.getAttribute('data-toggle-voice');
        const on = Boolean(prefs[slot]);
        btn.classList.toggle('mbcc-on', on);
        btn.textContent = on ? '🔊 开' : '🔇 关';
      }
      const previewBtns = deckPanel.querySelectorAll('.mbcc-voice-preview-btn');
      for (const btn of previewBtns) {
        const slot = btn.getAttribute('data-preview-voice');
        const playing = activeSlot === slot;
        btn.classList.toggle('mbcc-playing', playing);
        btn.textContent = playing ? '■' : '▶';
      }
      const statusEl = deckPanel.querySelector('[data-role="voice-status"]');
      if (statusEl) {
        if (activeSlot && FIXED_VOICE_META[activeSlot]) {
          const meta = FIXED_VOICE_META[activeSlot];
          const shortTag = meta.tag.includes('// ') ? meta.tag.split('// ')[1] : meta.tag;
          statusEl.textContent = `♪ 正在播放：${meta.title}（${shortTag}）`;
        } else {
          statusEl.textContent = '已锁定三轨原声（各通道可独立开关；点击新对话局徽印章可触发轻哼）。';
        }
      }
      const styleBtn = deckPanel.querySelector('[data-action="toggle-shalom-style"]');
      if (styleBtn) {
        const styleLabel = config.features.shalomStageStyle === 'silhouette' ? '暗夜剪影' : '彩图立绘';
        styleBtn.textContent = `40形态：${styleLabel}`;
      }
    }
  }

  function triggerStandbyEntrance() {
    if (disposed || paused || !standbyLayer || standbyLayer.classList.contains('mbcc-hidden')) return;
    standbyLayer.classList.add('mbcc-standby-entering');
    if (win && typeof win.requestAnimationFrame === 'function') {
      win.requestAnimationFrame(() => {
        if (!disposed && win && typeof win.requestAnimationFrame === 'function') {
          win.requestAnimationFrame(() => {
            if (!disposed && standbyLayer) standbyLayer.classList.remove('mbcc-standby-entering');
          });
        } else if (standbyLayer) {
          standbyLayer.classList.remove('mbcc-standby-entering');
        }
      });
    } else {
      standbyLayer.classList.remove('mbcc-standby-entering');
    }
  }

  function syncDeckUI() {
    if (!launcherBtn || !deckPanel) return;
    launcherBtn.setAttribute('data-paused', paused ? 'true' : 'false');
    const lText = launcherBtn.querySelector('[data-role="launcher-text"]');
    if (lText) lText.textContent = paused ? 'S-017 · PAUSED' : 'S-017 · SKIN';

    const pauseBtn = deckPanel.querySelector('[data-action="toggle-pause"]');
    if (pauseBtn) pauseBtn.textContent = paused ? '恢复皮肤' : '暂停皮肤';

    const chiefInput = deckPanel.querySelector('[data-role="input-chief"]');
    if (chiefInput && doc.activeElement !== chiefInput && chiefInput.value !== config.chiefCallsign) {
      chiefInput.value = config.chiefCallsign;
    }

    const opInput = deckPanel.querySelector('[data-role="input-opacity"]');
    if (opInput) opInput.value = String(config.features.sidebarSkinOpacity ?? 0.56);

    const selP = deckPanel.querySelector('[data-role="sel-particles"]');
    if (selP) selP.value = config.features.ambientParticles || 'blossom';

    const setChk = (sel, val) => {
      const el = deckPanel.querySelector(sel);
      if (el) el.checked = Boolean(val);
    };
    setChk('[data-role="chk-watermark"]', config.features.crestWatermark);
    setChk('[data-role="chk-grid"]', config.features.observatoriumGrid);
    setChk('[data-role="chk-radius"]', config.features.zeroRadius);
    setChk('[data-role="chk-sfx"]', config.features.audioSfx);

    syncVoiceIndicators();

    const health = diagnoseLandmarks(doc, selectorConfig);
    const badge = deckPanel.querySelector('[data-role="health-badge"]');
    if (badge) {
      const statusLabel = health.status === 'healthy' ? '正常' : health.status === 'degraded' ? '降级' : '未命中';
      badge.textContent = `DOM: 核心 ${health.coreMatched}/${health.coreTotal} (${statusLabel})`;
      const detail = Object.entries(health.landmarks || {})
        .map(([k, v]) => `${k}:${v.matched ? 'OK' : v.required ? 'MISS' : '可选'}`)
        .join(' | ');
      badge.setAttribute(
        'title',
        `核心地标 ${health.coreMatched}/${health.coreTotal}，总地标 ${health.matched}/${health.total}（${detail}）`
      );
    }
  }

  const api = {
    version: '1.0.0',
    isDisposed: () => disposed,
    isPaused: () => paused,
    getConfig: () => JSON.parse(JSON.stringify(config)),

    pause() {
      if (disposed) return false;
      paused = true;
      if (stage) stage.hide({ silent: true, keepVoice: false });
      if (voice) voice.stop();
      if (particles) particles.setPaused(true);
      if (schorlMonitor) schorlMonitor.setPaused(true);
      if (audio) audio.setVinyl(false);
      syncRootAttributes();
      syncStandbyCard();
      syncDeckUI();
      return true;
    },

    resume() {
      if (disposed) return false;
      paused = false;
      if (particles) particles.setPaused(false);
      if (schorlMonitor) schorlMonitor.setPaused(false);
      refreshLandmarks();
      syncRootAttributes();
      syncStandbyCard();
      syncDeckUI();
      return true;
    },

    toggle() {
      return paused ? api.resume() : api.pause();
    },

    updateAssets({ themeCss, sidebarSkinDataUri: nextSkinUri, v2CinemaLayers, fixedVoiceUris } = {}) {
      if (disposed) return false;
      let changed = false;
      if (typeof themeCss === 'string' && themeCss !== baseCssText) {
        baseCssText = themeCss;
        if (styleEl) styleEl.textContent = `${buildTokenCss()}\n\n${baseCssText}`;
        changed = true;
      }
      if (nextSkinUri !== undefined && nextSkinUri !== sidebarSkinDataUri) {
        sidebarSkinDataUri = nextSkinUri;
        if (sidebarSkinImg && sidebarSkinImg.style) {
          sidebarSkinImg.style.backgroundImage = sidebarSkinDataUri ? `url("${sidebarSkinDataUri}")` : 'none';
        }
        changed = true;
      }
      if (v2CinemaLayers !== undefined && stage && typeof stage.updateLayers === 'function') {
        stage.updateLayers(v2CinemaLayers);
        changed = true;
      }
      if (fixedVoiceUris !== undefined && voice && typeof voice.updateUris === 'function') {
        if (voice.updateUris(fixedVoiceUris)) changed = true;
      }
      return changed;
    },

    updateConfig(partial = {}) {
      if (disposed) return config;
      const prevMode = config.mode;
      config = mergeRuntimeConfig({
        ...config,
        ...partial,
        features: {
          ...config.features,
          ...(partial.features || {})
        }
      });
      let sidebarAssetChanged = false;
      if (typeof partial.sidebarSkinDataUri === 'string' || partial.sidebarSkinDataUri === null) {
        sidebarSkinDataUri = partial.sidebarSkinDataUri;
        sidebarAssetChanged = true;
      }
      if (typeof partial.enabled === 'boolean') {
        paused = !partial.enabled;
      }
      syncRootAttributes();
      if (config.mode !== prevMode) {
        renderWatermark(true);
      }
      if (particles) {
        particles.setThemeMode(config.mode);
        particles.setMode(config.features.ambientParticles);
        particles.setPaused(paused);
      }
      if (schorlMonitor) {
        schorlMonitor.setPaused(paused);
        if (config.mode !== prevMode && !paused) {
          schorlMonitor.broadcastSchorlState();
        }
      }
      if (audio) {
        audio.setEnabled(config.features.audioSfx !== false);
      }
      if (voice && partial.features) {
        voice.applyConfigPrefs(partial.features);
      }
      if (stage && config.features.shalomStageStyle) {
        stage.setShalomStyle(config.features.shalomStageStyle);
      }
      syncChiefBadgeText();
      refreshLandmarks({ forceSidebarSync: sidebarAssetChanged });
      syncDeckUI();
      return config;
    },

    replayBoot(opts = {}) {
      if (disposed || paused || !stage) return;
      stage.playBoot(opts);
    },

    replayShutdown(opts = {}) {
      if (disposed || paused || !stage) return;
      stage.playShutdown(opts);
    },

    toggleIdleVoice() {
      if (disposed || paused || !voice) return false;
      return voice.toggleIdle();
    },

    setVoiceSlotEnabled(slot, enabled) {
      if (disposed || !voice) return false;
      return voice.setSlotEnabled(slot, enabled);
    },

    getVoiceState() {
      return voice ? voice.getState() : null;
    },

    getSchorlState() {
      return schorlMonitor ? schorlMonitor.getState() : null;
    },

    setSchorlMode(mode) {
      if (schorlMonitor) schorlMonitor.setManualMode(mode);
    },

    diagnose() {
      return {
        mounted: !disposed,
        paused,
        mode: config.mode,
        stageState: stage ? stage.getState() : 'hidden',
        stageStyle: stage ? stage.getShalomStyle() : config.features.shalomStageStyle || 'noir',
        voice: voice ? voice.getState() : null,
        schorl: schorlMonitor ? schorlMonitor.getState() : { state: 'idle', reason: 'disabled', trigger: '' },
        schorlState: schorlMonitor ? schorlMonitor.getState().state : 'idle',
        ownedNodeCount: doc.querySelectorAll('[data-mbcc-owned="true"]').length,
        domHealth: diagnoseLandmarks(doc, selectorConfig)
      };
    },

    dispose() {
      teardown();
    }
  };

  // Transactional mount: any unexpected error triggers full zero-leak rollback
  try {
    // 1. Inject scoped stylesheet (tokens + layout-safe rules)
    styleEl = trackOwned(doc.createElement('style'));
    styleEl.setAttribute('data-mbcc-style', 'core');
    styleEl.textContent = `${buildTokenCss()}\n\n${baseCssText}`;
    (doc.head || doc.documentElement).appendChild(styleEl);

    // 2. Apply scoped attributes on <html>
    syncRootAttributes();

    // 3. Create Audio Synth, Fixed 3-Track Voice Engine, Ambient Particles, and V2 Stage Engine
    audio = createAudioSynth(win);
    audio.setEnabled(config.features.audioSfx !== false);

    voice = createVoiceEngine(win, {
      uris: options.fixedVoiceUris || {},
      initialPrefs: {
        boot: config.features.voiceBoot !== false,
        shutdown: config.features.voiceShutdown !== false,
        idle: config.features.voiceIdle !== false
      }
    });
    const unsubVoiceUi = voice.subscribe(() => {
      if (!disposed) syncVoiceIndicators();
    });
    cleanupFns.push(unsubVoiceUi);

    config.features.shalomStageStyle = loadPersistedStageStyle(config.features.shalomStageStyle);

    particles = createAmbientParticles(doc, {
      particleMode: config.features.ambientParticles || 'blossom',
      themeMode: config.mode,
      paused
    });

    stage = createStageEngine(doc, {
      audio,
      voice,
      v2Layers: options.v2CinemaLayers || null,
      shalomStyle: config.features.shalomStageStyle,
      respectReducedMotion: config.features.respectReducedMotion !== false,
      onBootComplete: triggerStandbyEntrance,
      onStyleChange: (nextStyle) => {
        config.features.shalomStageStyle = nextStyle;
        persistStageStyle(nextStyle);
        syncVoiceIndicators();
      }
    });

    if (config.features.schorlPill !== false) {
      schorlMonitor = createSchorlMonitor(doc, {
        audio,
        paused,
        getThemeMode: () => config.mode,
        getLandmarks: () => ({
          mainCanvas: currentLandmarks.get('mainCanvas') || null,
          composer: currentLandmarks.get('composer') || null
        })
      });
    }

    // 4. Centered MBCC Engraved Crest Watermark + Frosted-Glass New-Conversation Standby Seal Card
    watermarkLayer = trackOwned(createEl('div', { className: 'mbcc-watermark-layer', 'aria-hidden': 'true' }));
    standbyCrestSlot = createEl('div', { className: 'mbcc-standby-crest', 'aria-hidden': 'true' });
    standbyHumHint = createEl('div', {
      className: 'mbcc-seal-hum-hint',
      'data-role': 'seal-hum-hint',
      textContent: '♪ 点击局徽印章 · 聆听瑟琳轻哼'
    });
    standbyCard = createEl(
      'div',
      {
        className: 'mbcc-standby-card',
        'data-role': 'standby-seal-card',
        role: 'button',
        tabindex: '0',
        'aria-pressed': 'false',
        title: '点击局徽印章聆听 / 停止瑟琳待机轻哼'
      },
      [
        createEl('div', { className: 'mbcc-standby-head' }, [
          createEl('span', { textContent: 'MINOS BUREAU OF CRISIS CONTROL' }),
          createEl('span', { className: 'mbcc-standby-code', textContent: 'L244 // S-017' })
        ]),
        standbyCrestSlot,
        createEl('div', { className: 'mbcc-standby-title', textContent: '米诺斯危机管理局' }),
        createEl('div', {
          className: 'mbcc-standby-quote',
          textContent: '“说说你手头在做的项目吧，或者只是安静坐一会儿也可以。”'
        }),
        createEl('div', { className: 'mbcc-standby-foot', textContent: 'BLESSINGS UPON YOU // S-017 STANDBY' }),
        standbyHumHint
      ]
    );

    const onStandbyCardClick = () => {
      if (disposed || paused || !voice) return;
      voice.toggleIdle();
    };
    const onStandbyCardKeyDown = (e) => {
      if (e && (e.key === 'Enter' || e.key === ' ')) {
        if (typeof e.preventDefault === 'function') e.preventDefault();
        onStandbyCardClick();
      }
    };
    standbyCard.addEventListener('click', onStandbyCardClick);
    standbyCard.addEventListener('keydown', onStandbyCardKeyDown);
    cleanupFns.push(() => standbyCard.removeEventListener('click', onStandbyCardClick));
    cleanupFns.push(() => standbyCard.removeEventListener('keydown', onStandbyCardKeyDown));

    standbyLayer = trackOwned(createEl('div', { className: 'mbcc-standby-layer mbcc-hidden' }, [standbyCard]));
    renderWatermark(true);
    syncVoiceIndicators();
    if (doc.body) {
      doc.body.appendChild(watermarkLayer);
      doc.body.appendChild(standbyLayer);
    }

    if (win && typeof win.ResizeObserver === 'function') {
      try {
        resizeObserver = new win.ResizeObserver(() => {
          if (!disposed) syncWorkspaceOverlayBounds();
        });
      } catch {
        resizeObserver = null;
      }
    }
    if (win && typeof win.addEventListener === 'function') {
      const onWinResize = () => {
        if (!disposed) syncWorkspaceOverlayBounds();
      };
      win.addEventListener('resize', onWinResize);
      cleanupFns.push(() => win.removeEventListener('resize', onWinResize));
    }

    // 5. Landmark Tagging + Left Sidebar Skin Layer + Chief Callsign Card + Workspace Alignment
    refreshLandmarks({ forceSidebarSync: true });

    // Lightweight MutationObserver for SPA route transitions & live conversation stream sensing
    if (win && typeof win.MutationObserver === 'function' && doc.body) {
      observer = new win.MutationObserver((records) => {
        if (disposed) return;
        if (isPurelyOwnedMutationList(records)) return;
        let hasChildMutation = false;
        const mainEl = currentLandmarks.get('mainCanvas') || null;
        const composerEl = currentLandmarks.get('composer') || null;
        if (Array.isArray(records)) {
          let hasStreamMutation = false;
          for (const rec of records) {
            if (!rec) continue;
            if (rec.type !== 'characterData') hasChildMutation = true;
            if (schorlMonitor && mainEl && !hasStreamMutation) {
              const rawTarget = rec.target;
              const target = rawTarget && rawTarget.nodeType === 3 ? rawTarget.parentNode : rawTarget;
              if (!target || isOwnedNode(target)) continue;
              if (composerEl && typeof composerEl.contains === 'function' && composerEl.contains(target)) continue;
              if (typeof mainEl.contains === 'function' && mainEl.contains(target)) {
                hasStreamMutation = true;
              }
            }
          }
          if (hasStreamMutation && schorlMonitor) schorlMonitor.notifyWorkspaceStream();
        }
        if (!hasChildMutation || obsTimer) return;
        obsTimer = setTimeout(() => {
          obsTimer = null;
          if (!disposed) refreshLandmarks();
        }, 250);
      });
      try {
        observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
      } catch {
        observer = null;
      }
    }

    // 6. Floating S-017 Control Deck
    buildFloatingDeck(api);
    syncDeckUI();

    INSTANCES.set(doc, api);

    if (options.playBootOnMount && !paused && config.features.bootAnimation) {
      stage.playBoot();
    }
  } catch (err) {
    teardown();
    throw err;
  }

  return api;
}

export function getSkinInstance(doc) {
  return doc ? INSTANCES.get(doc) || null : null;
}

export function pauseSkin(doc) {
  const inst = getSkinInstance(doc);
  return inst ? inst.pause() : false;
}

export function resumeSkin(doc) {
  const inst = getSkinInstance(doc);
  return inst ? inst.resume() : false;
}

export function toggleSkin(doc) {
  const inst = getSkinInstance(doc);
  return inst ? inst.toggle() : false;
}

export function disposeSkin(doc) {
  const inst = getSkinInstance(doc);
  if (!inst) return false;
  inst.dispose();
  return true;
}
