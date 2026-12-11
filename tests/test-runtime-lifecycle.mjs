import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mountSkin, disposeSkin, getSkinInstance } from '../packages/cdp-skin-kit/core/runtime.js';
import { detectWorkspaceActivity } from '../packages/cdp-skin-kit/core/schorl-monitor.js';
import { buildMBCCCrestSVG, buildMBCCCrestElement, buildMBCCCrestLayerSVGs } from '../packages/cdp-skin-kit/core/crest-svg.js';
import { createAudioSynth } from '../packages/cdp-skin-kit/core/audio-synth.js';
import { createVoiceEngine, VOICE_PREFS_STORAGE_KEY } from '../packages/cdp-skin-kit/core/voice-engine.js';
import { FIXED_VOICE_FILES, loadFixedVoiceAssets, loadV2CinemaLayers } from '../packages/cdp-skin-kit/core/art-loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

/**
 * Minimal zero-dependency DOM mock verifying DOM mutations, listeners, observers, and zero-leak cleanup.
 */
function createMockDom({ strictTrustedTypes = false } = {}) {
  let activeObservers = 0;
  let activeRafs = new Set();
  let nextRaf = 1;
  const observerInstances = [];

  class MockClassList {
    constructor(el) {
      this.el = el;
      this.set = new Set();
    }
    syncFromString(str) {
      this.set = new Set(String(str || '').split(/\s+/).filter(Boolean));
    }
    add(...names) {
      for (const n of names) this.set.add(n);
    }
    remove(...names) {
      for (const n of names) this.set.delete(n);
    }
    toggle(name, force) {
      if (force === true) { this.set.add(name); return true; }
      if (force === false) { this.set.delete(name); return false; }
      if (this.set.has(name)) { this.set.delete(name); return false; }
      this.set.add(name);
      return true;
    }
    contains(name) {
      return this.set.has(name);
    }
  }

  class MockElement {
    constructor(tagName, ownerDocument) {
      this.tagName = tagName.toUpperCase();
      this.ownerDocument = ownerDocument;
      this.attributes = new Map();
      this.children = [];
      this.parentNode = null;
      this.listeners = new Map();
      this.classList = new MockClassList(this);
      this._className = '';
      this._textContent = '';
      this._innerHTML = '';
      this.style = {
        _props: new Map(),
        setProperty(k, v) { this._props.set(k, v); },
        removeProperty(k) { this._props.delete(k); },
        getPropertyValue(k) { return this._props.get(k) || ''; }
      };
    }
    get firstChild() { return this.children[0] || null; }
    get parentElement() { return this.parentNode; }
    get className() { return this._className; }
    set className(v) {
      this._className = String(v || '');
      this.classList.syncFromString(this._className);
    }
    get textContent() {
      if (this._textContent) return this._textContent;
      return this.children.map((c) => c.textContent).join('');
    }
    set textContent(v) { this._textContent = String(v ?? ''); }
    get innerHTML() { return this._innerHTML; }
    set innerHTML(v) {
      if (strictTrustedTypes) {
        throw new TypeError("Failed to set 'innerHTML': This document requires TrustedHTML assignment.");
      }
      this._innerHTML = String(v ?? '');
    }
    setAttribute(k, v) { this.attributes.set(k, String(v)); }
    getAttribute(k) { return this.attributes.has(k) ? this.attributes.get(k) : null; }
    hasAttribute(k) { return this.attributes.has(k); }
    removeAttribute(k) { this.attributes.delete(k); }
    appendChild(child) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      this.children.push(child);
      return child;
    }
    insertBefore(child, ref) {
      if (child.parentNode) child.parentNode.removeChild(child);
      child.parentNode = this;
      const idx = ref ? this.children.indexOf(ref) : -1;
      if (idx >= 0) this.children.splice(idx, 0, child);
      else this.children.unshift(child);
      return child;
    }
    removeChild(child) {
      const idx = this.children.indexOf(child);
      if (idx >= 0) {
        this.children.splice(idx, 1);
        child.parentNode = null;
      }
      return child;
    }
    addEventListener(type, fn) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(fn);
    }
    removeEventListener(type, fn) {
      this.listeners.get(type)?.delete(fn);
    }
    contains(target) {
      let cur = target;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentNode;
      }
      return false;
    }
    getBoundingClientRect() {
      return this._rect || { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };
    }
    matches(sel) {
      const parts = sel.split(',').map((p) => p.trim()).filter(Boolean);
      if (parts.length > 1) return parts.some((p) => this.matches(p));
      const s = parts[0] || '';
      if (s === '[data-mbcc-owned="true"]' || s === "[data-mbcc-owned='true']") {
        return this.getAttribute('data-mbcc-owned') === 'true';
      }
      if (s.startsWith('#')) return this.getAttribute('id') === s.slice(1);
      if (s.startsWith('.')) return this.classList.contains(s.slice(1));
      const multiAttr = s.match(/^(\[[a-zA-Z0-9_-]+=['"][^'"]+['"]\])+$/);
      if (multiAttr) {
        const pairs = [...s.matchAll(/\[([a-zA-Z0-9_-]+)=['"]([^'"]+)['"]\]/g)];
        return pairs.every((m) => this.getAttribute(m[1]) === m[2]);
      }
      return this.tagName === s.toUpperCase();
    }
    closest(sel) {
      let cur = this;
      while (cur) {
        if (cur.matches(sel)) return cur;
        cur = cur.parentNode;
      }
      return null;
    }
    querySelectorAll(sel) {
      const res = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (ch.matches(sel)) res.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return res;
    }
    querySelector(sel) {
      return this.querySelectorAll(sel)[0] || null;
    }
  }

  class MockMutationObserver {
    constructor(cb) {
      this.cb = cb;
      this.connected = false;
      observerInstances.push(this);
    }
    observe() {
      if (!this.connected) {
        this.connected = true;
        activeObservers += 1;
      }
    }
    disconnect() {
      if (this.connected) {
        this.connected = false;
        activeObservers -= 1;
      }
    }
    trigger(records = []) {
      if (this.connected) this.cb(records);
    }
  }

  const winListeners = new Map();
  const win = {
    innerWidth: 1440,
    innerHeight: 900,
    devicePixelRatio: 1,
    MutationObserver: MockMutationObserver,
    matchMedia: () => ({ matches: true }),
    requestAnimationFrame(fn) {
      const id = nextRaf++;
      activeRafs.add(id);
      return id;
    },
    cancelAnimationFrame(id) {
      activeRafs.delete(id);
    },
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, new Set());
      winListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      winListeners.get(type)?.delete(fn);
    }
  };

  const docListeners = new Map();
  const doc = {
    defaultView: win,
    hidden: false,
    createElement(tag) {
      return new MockElement(tag, doc);
    },
    createElementNS(_ns, tag) {
      return new MockElement(tag, doc);
    },
    createTextNode(text) {
      const node = new MockElement('#text', doc);
      node.textContent = text;
      return node;
    },
    dispatchEvent(type, eventObj) {
      const set = docListeners.get(type);
      if (!set) return;
      for (const fn of [...set]) fn(eventObj);
    },
    addEventListener(type, fn) {
      if (!docListeners.has(type)) docListeners.set(type, new Set());
      docListeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      docListeners.get(type)?.delete(fn);
    },
    querySelectorAll(sel) {
      return this.documentElement.querySelectorAll(sel);
    },
    querySelector(sel) {
      return this.documentElement.querySelector(sel);
    }
  };

  doc.documentElement = new MockElement('html', doc);
  doc.head = new MockElement('head', doc);
  doc.body = new MockElement('body', doc);
  doc.documentElement.appendChild(doc.head);
  doc.documentElement.appendChild(doc.body);

  // Simulate Antigravity 3-pane landmarks
  const shell = doc.createElement('div');
  shell.setAttribute('id', 'root');
  const header = doc.createElement('header');
  const leftSidebar = doc.createElement('aside');
  leftSidebar.setAttribute('data-testid', 'sidebar');
  const main = doc.createElement('main');
  const auxPane = doc.createElement('aside');
  auxPane.setAttribute('data-testid', 'aux-pane');
  const composer = doc.createElement('div');
  composer.setAttribute('data-testid', 'composer');

  shell.appendChild(header);
  shell.appendChild(leftSidebar);
  shell.appendChild(main);
  shell.appendChild(auxPane);
  shell.appendChild(composer);
  doc.body.appendChild(shell);

  const countListeners = (map) => [...map.values()].reduce((acc, s) => acc + s.size, 0);

  return {
    doc,
    win,
    observerInstances,
    landmarks: { shell, header, leftSidebar, main, auxPane, composer },
    getMetrics: () => ({
      activeObservers,
      activeRafs: activeRafs.size,
      docListeners: countListeners(docListeners),
      winListeners: countListeners(winListeners),
      ownedNodes: doc.querySelectorAll('[data-mbcc-owned="true"]').length,
      htmlMbccAttrs: [...doc.documentElement.attributes.keys()].filter((k) => k.startsWith('data-mbcc-'))
    })
  };
}

test('Runtime lifecycle: idempotent mount, pause/resume toggle, and zero-leak dispose', () => {
  const env = createMockDom();
  const inst1 = mountSkin(env.doc, { themeCss: '/* test */' });

  assert.equal(env.doc.documentElement.getAttribute('data-mbcc-shalom'), 'on');
  assert.equal(env.doc.documentElement.getAttribute('data-mbcc-paused'), 'false');
  const initialOwned = env.getMetrics().ownedNodes;
  assert.ok(initialOwned >= 6, `Expected >= 6 owned nodes, got ${initialOwned}`);
  assert.equal(env.landmarks.main.getAttribute('data-mbcc-landmark'), 'mainCanvas');
  assert.equal(env.landmarks.leftSidebar.getAttribute('data-mbcc-landmark'), 'leftSidebar');

  // Double-mount idempotency
  const inst2 = mountSkin(env.doc, { config: { mode: 'light' } });
  assert.equal(inst2, inst1);
  assert.equal(env.getMetrics().ownedNodes, initialOwned);
  assert.equal(env.doc.documentElement.getAttribute('data-mbcc-mode'), 'light');

  // Instant pause / resume toggle
  inst1.pause();
  assert.equal(inst1.isPaused(), true);
  assert.equal(env.doc.documentElement.getAttribute('data-mbcc-paused'), 'true');
  inst1.resume();
  assert.equal(inst1.isPaused(), false);
  assert.equal(env.doc.documentElement.getAttribute('data-mbcc-paused'), 'false');

  // Diagnostics
  const diag = inst1.diagnose();
  assert.equal(diag.mounted, true);
  assert.equal(diag.domHealth.status, 'healthy');
  assert.equal(diag.domHealth.matched, diag.domHealth.total);

  // Full zero-leak dispose
  const disposed = disposeSkin(env.doc);
  assert.equal(disposed, true);
  assert.equal(getSkinInstance(env.doc), null);

  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0, 'Leaked owned DOM nodes after dispose');
  assert.equal(after.htmlMbccAttrs.length, 0, 'Leaked data-mbcc-* attributes on <html>');
  assert.equal(after.activeObservers, 0, 'Leaked MutationObserver after dispose');
  assert.equal(after.docListeners, 0, 'Leaked document event listeners after dispose');
  assert.equal(after.winListeners, 0, 'Leaked window event listeners after dispose');
  assert.equal(env.landmarks.main.getAttribute('data-mbcc-landmark'), null);
  assert.equal(env.landmarks.leftSidebar.getAttribute('data-mbcc-landmark'), null);
});

test('Built IIFE bundle exposes __MBCC_SHALOM_SKIN__ and cleans up with zero leaks', () => {
  const bundlePath = path.join(projectRoot, 'packages', 'cdp-skin-kit', 'dist', 'mbcc-shalom.bundle.js');
  assert.equal(fs.existsSync(bundlePath), true, 'CDP bundle must exist');
  const code = fs.readFileSync(bundlePath, 'utf8');

  const env = createMockDom();
  const sandboxGlobal = { ...env.win, document: env.doc };
  const fn = new Function('globalThis', 'window', 'document', code);
  fn(sandboxGlobal, sandboxGlobal, env.doc);

  const facade = sandboxGlobal.__MBCC_SHALOM_SKIN__;
  assert.ok(facade, 'Facade __MBCC_SHALOM_SKIN__ must be registered');
  facade.mount({}, env.doc);
  assert.equal(facade.diagnose(env.doc).mounted, true);

  facade.toggle(env.doc);
  assert.equal(facade.diagnose(env.doc).paused, true);

  facade.dispose(env.doc);
  assert.equal(env.getMetrics().ownedNodes, 0);
  assert.equal(env.getMetrics().htmlMbccAttrs.length, 0);
});

test('Trusted Types strict mode: zero innerHTML writes across mount, theme switch, stage replay, and dispose', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  const inst = mountSkin(env.doc, {
    themeCss: '/* strict TT */',
    config: { mode: 'dark', features: { bootAnimation: true } }
  });

  // Switch mode (re-renders watermark via pure SVG DOM), replay boot/shutdown, and hit Escape
  inst.updateConfig({ mode: 'light' });
  inst.replayBoot();
  let stopped = false;
  let prevented = false;
  env.doc.dispatchEvent('keydown', {
    key: 'Escape',
    stopPropagation() { stopped = true; },
    preventDefault() { prevented = true; }
  });
  assert.equal(stopped, true, 'Escape should stopPropagation when closing stage');
  assert.equal(prevented, true, 'Escape should preventDefault when closing stage');

  inst.replayShutdown();
  inst.toggle();
  inst.toggle();
  inst.dispose();

  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.htmlMbccAttrs.length, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});

test('Repeated IIFE bundle re-injection disposes prior instance cleanly (zero duplicate overlays or leaked observers)', () => {
  const bundlePath = path.join(projectRoot, 'packages', 'cdp-skin-kit', 'dist', 'mbcc-shalom.bundle.js');
  const code = fs.readFileSync(bundlePath, 'utf8');
  const env = createMockDom({ strictTrustedTypes: true });
  const sandboxGlobal = { ...env.win, document: env.doc };
  const execBundle = () => {
    const fn = new Function('globalThis', 'window', 'document', code);
    fn(sandboxGlobal, sandboxGlobal, env.doc);
  };

  execBundle();
  sandboxGlobal.__MBCC_SHALOM_SKIN__.mount({}, env.doc);
  const firstMetrics = env.getMetrics();
  assert.equal(firstMetrics.activeObservers, 1);

  // Re-inject the full IIFE bundle a second time without calling restore first (simulating repeated cdp-apply)
  execBundle();
  sandboxGlobal.__MBCC_SHALOM_SKIN__.mount({ themeCss: '/* updated-v2 */' }, env.doc);
  const secondMetrics = env.getMetrics();
  assert.equal(secondMetrics.ownedNodes, firstMetrics.ownedNodes, 'Re-injection must not duplicate owned nodes');
  assert.equal(secondMetrics.activeObservers, 1, 'Re-injection must not leak prior MutationObserver');
  assert.equal(secondMetrics.docListeners, firstMetrics.docListeners, 'Re-injection must not leak doc listeners');
  assert.equal(secondMetrics.winListeners, firstMetrics.winListeners, 'Re-injection must not leak win listeners');

  const styleNode = env.doc.querySelector('[data-mbcc-style="core"]');
  assert.ok(styleNode && styleNode.textContent.includes('/* updated-v2 */'), 'Re-injection should apply updated CSS');

  sandboxGlobal.__MBCC_SHALOM_SKIN__.dispose(env.doc);
  const finalMetrics = env.getMetrics();
  assert.equal(finalMetrics.ownedNodes, 0);
  assert.equal(finalMetrics.activeObservers, 0);
  assert.equal(finalMetrics.docListeners, 0);
  assert.equal(finalMetrics.winListeners, 0);
});

test('Remount on existing instance updates themeCss and sidebarSkinDataUri', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  mountSkin(env.doc, { themeCss: '/* v1 */', sidebarSkinDataUri: 'data:image/jpeg;base64,AAA' });
  mountSkin(env.doc, { themeCss: '/* v2 */', sidebarSkinDataUri: 'data:image/jpeg;base64,BBB' });

  const styleEl = env.doc.querySelector('[data-mbcc-style="core"]');
  assert.ok(styleEl.textContent.includes('/* v2 */'));
  const skinImg = env.doc.querySelector('.mbcc-sidebar-skin-img');
  assert.equal(skinImg.style.backgroundImage, 'url("data:image/jpeg;base64,BBB")');

  disposeSkin(env.doc);
});

test('Mount exception rolls back all partially created styles, attrs, observers, and listeners', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  const origAppend = env.doc.body.appendChild.bind(env.doc.body);
  let calls = 0;
  env.doc.body.appendChild = (child) => {
    calls += 1;
    if (calls === 2) throw new Error('Simulated mid-mount DOM failure');
    return origAppend(child);
  };

  assert.throws(() => mountSkin(env.doc, { themeCss: '/* rollback test */' }), /Simulated mid-mount DOM failure/);
  assert.equal(getSkinInstance(env.doc), null);

  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0, 'Rollback must remove all partially created owned nodes');
  assert.equal(after.htmlMbccAttrs.length, 0, 'Rollback must strip all data-mbcc-* attributes');
  assert.equal(after.activeObservers, 0, 'Rollback must not leak MutationObserver');
  assert.equal(after.docListeners, 0, 'Rollback must not leak document listeners');
  assert.equal(after.winListeners, 0, 'Rollback must not leak window listeners');
});

test('Diff-based landmark refresh avoids redundant attribute writes during streaming mutations', async () => {
  const env = createMockDom({ strictTrustedTypes: true });
  mountSkin(env.doc, { themeCss: '/* diff test */' });

  let mainSetCalls = 0;
  let mainRemoveCalls = 0;
  const origSet = env.landmarks.main.setAttribute.bind(env.landmarks.main);
  const origRemove = env.landmarks.main.removeAttribute.bind(env.landmarks.main);
  env.landmarks.main.setAttribute = (k, v) => {
    if (k === 'data-mbcc-landmark') mainSetCalls += 1;
    return origSet(k, v);
  };
  env.landmarks.main.removeAttribute = (k) => {
    if (k === 'data-mbcc-landmark') mainRemoveCalls += 1;
    return origRemove(k);
  };

  // Trigger observer with a non-owned streaming child mutation
  const streamChunk = env.doc.createElement('div');
  env.landmarks.main.appendChild(streamChunk);
  const obs = env.observerInstances[env.observerInstances.length - 1];
  obs.trigger([{ target: env.landmarks.main, addedNodes: [streamChunk], removedNodes: [] }]);

  await new Promise((r) => setTimeout(r, 320));
  assert.equal(mainSetCalls, 0, 'Unchanged landmark should not be re-tagged');
  assert.equal(mainRemoveCalls, 0, 'Unchanged landmark should not have its attribute cleared');

  disposeSkin(env.doc);
});

test('Crest SVG supports idPrefix/mode, vertical polar mirror, and builds pure SVG DOM with light maskFill', () => {
  const svgLight = buildMBCCCrestSVG({ idPrefix: 'wm-light', mode: 'light' });
  assert.ok(svgLight.includes('id="clip-wm-light"'));
  assert.ok(svgLight.includes('fill="#ecebed"'));
  assert.equal(svgLight.includes('fill="#0b080d"'), false);
  // Bottom polar twin must be vertically mirrored (sunburst viper stays on LEFT at both poles)
  assert.ok(svgLight.includes('transform="translate(0 400) scale(1 -1)"'));
  assert.equal(svgLight.includes('rotate(180 200 200)'), false);
  assert.ok(svgLight.includes('MINOS BUREAU OF CRISIS CONTROL'));

  const svgCompact = buildMBCCCrestSVG({ uid: 'compact-test', mode: 'dark', compact: true });
  assert.equal(svgCompact.includes('<textPath'), false);
  assert.ok(svgCompact.includes('transform="translate(0 400) scale(1 -1)"'));

  const env = createMockDom({ strictTrustedTypes: true });
  const svgNode = buildMBCCCrestElement(env.doc, { uid: 'dom-test', mode: 'light' });
  assert.equal(svgNode.tagName, 'SVG');
  assert.ok(svgNode.querySelector('#clip-dom-test'));
  const mirroredKnot = svgNode
    .querySelectorAll('g')
    .find((node) => node.getAttribute('transform') === 'translate(0 400) scale(1 -1)');
  assert.ok(mirroredKnot, 'Expected vertically mirrored 6 o\'clock polar knot <g>');
});

test('Audio synth does not schedule oscillators while AudioContext is suspended', () => {
  let oscCreated = 0;
  let resumeCalls = 0;
  class MockSuspendedAudioContext {
    constructor() {
      this.state = 'suspended';
      this.currentTime = 0;
      this.destination = {};
    }
    resume() {
      resumeCalls += 1;
      return Promise.resolve();
    }
    createOscillator() {
      oscCreated += 1;
      return { connect() {}, start() {}, stop() {}, frequency: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
    }
    createGain() {
      return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {}, linearRampToValueAtTime() {} } };
    }
    close() {
      return Promise.resolve();
    }
  }

  const audio = createAudioSynth({ AudioContext: MockSuspendedAudioContext });
  audio.playTone('tick');
  assert.equal(resumeCalls, 1);
  assert.equal(oscCreated, 0, 'Should not queue oscillators while AudioContext is suspended');
  audio.dispose();
});

test('Watermark anchors to workspace rect, New-Conversation infers mainCanvas & shows Standby Seal Card, Chief badge matches prototype', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  // Replace default landmarks with Antigravity 2.38 New-Conversation DOM structure (no conversation-view!)
  env.doc.body.removeChild(env.landmarks.shell);

  const rootShell = env.doc.createElement('div');
  rootShell.setAttribute('id', 'root');
  const insetShell = env.doc.createElement('div');
  insetShell.className = 'agy-inset-shell';

  const sidebar = env.doc.createElement('div');
  sidebar.setAttribute('role', 'navigation');
  sidebar.setAttribute('aria-label', 'Sidebar');
  sidebar._rect = { left: 0, top: 30, width: 256, height: 981 };

  const workspace = env.doc.createElement('div');
  workspace.className = 'flex-1 min-h-0 flex flex-col';
  workspace._rect = { left: 257, top: 70, width: 775, height: 933 };

  const greetingWrap = env.doc.createElement('div');
  const greetingHeading = env.doc.createElement('h1');
  greetingHeading.textContent = "Welcome back, Chief. What's up?";
  greetingWrap.appendChild(greetingHeading);

  const composer = env.doc.createElement('div');
  composer.setAttribute('id', 'antigravity.agentSidePanelInputBox');
  composer.className = 'surface-composer';
  composer._rect = { left: 273, top: 858, width: 743, height: 121 };

  workspace.appendChild(greetingWrap);
  workspace.appendChild(composer);
  insetShell.appendChild(sidebar);
  insetShell.appendChild(workspace);
  rootShell.appendChild(insetShell);
  env.doc.body.appendChild(rootShell);

  const inst = mountSkin(env.doc, { themeCss: '/* agy 2.38 */' });

  // 1. Inferred mainCanvas on New Conversation view & core-only health = healthy
  assert.equal(workspace.getAttribute('data-mbcc-landmark'), 'mainCanvas');
  assert.equal(composer.getAttribute('data-mbcc-landmark'), 'composer');
  const agyDiag = inst.diagnose();
  assert.equal(agyDiag.domHealth.coreMatched, 4);
  assert.equal(agyDiag.domHealth.coreTotal, 4);
  assert.equal(agyDiag.domHealth.status, 'healthy');
  const healthBadge = env.doc.querySelector('[data-role="health-badge"]');
  assert.ok(healthBadge && healthBadge.textContent.includes('核心 4/4 (正常)'));

  // 2. Watermark anchored to workspace center (NOT full window 0..1440!)
  const wm = env.doc.querySelector('.mbcc-watermark-layer');
  assert.equal(wm.style.left, '257px');
  assert.equal(wm.style.top, '70px');
  assert.equal(wm.style.width, '775px');
  assert.equal(wm.style.height, '933px');

  // 3. Standby Seal Card visible above composer & native greeting masked
  const standby = env.doc.querySelector('.mbcc-standby-layer');
  assert.equal(standby.classList.contains('mbcc-hidden'), false);
  assert.equal(standby.style.left, '257px');
  assert.equal(standby.style.height, '772px');
  assert.equal(greetingWrap.getAttribute('data-mbcc-native-greeting'), 'true');
  assert.ok(standby.textContent.includes('米诺斯危机管理局'));
  assert.ok(standby.textContent.includes('BLESSINGS UPON YOU // S-017 STANDBY'));

  // 4. Prototype Chief badge rendered inside left sidebar
  const chiefBadge = env.doc.querySelector('.mbcc-chief-badge');
  assert.ok(chiefBadge.textContent.includes('局长 · CHIEF'));
  assert.ok(chiefBadge.textContent.includes('米诺斯危机管理局 · 最高权限'));
  assert.ok(chiefBadge.textContent.includes('枷锁协议：'));
  assert.ok(chiefBadge.textContent.includes('当前协同：MBCC-S-017 瑟琳'));

  // 5. Dispose restores native greeting attribute and cleans up zero leaks
  inst.dispose();
  assert.equal(greetingWrap.getAttribute('data-mbcc-native-greeting'), null);
  assert.equal(env.getMetrics().ownedNodes, 0);
  assert.equal(env.getMetrics().winListeners, 0);
});

test('Full prototype Boot/Shutdown timeline & standalone sleep button work under strict Trusted Types with zero leaks', async () => {
  const env = createMockDom({ strictTrustedTypes: true });
  const inst = mountSkin(env.doc, {
    themeCss: '/* stage test */',
    config: { mode: 'dark', features: { bootAnimation: true } }
  });

  // 1. Standalone compact sleep button exists inside bottom-right dock
  const sleepBtn = env.doc.querySelector('[data-role="sleep-launcher"]');
  assert.ok(sleepBtn, 'Standalone sleep button must exist beside S-017 launcher');
  assert.equal(sleepBtn.textContent, '⏻');

  // 2. Trigger Boot (reduced motion in mock accelerates timeline to ~300ms reveal)
  inst.replayBoot();
  const overlay = env.doc.querySelector('.mbcc-stage-overlay');
  const bootConsole = env.doc.querySelector('[data-role="boot-card"]');
  const bootCrestSlot = env.doc.querySelector('[data-role="boot-crest-slot"]');
  const revealCard = env.doc.querySelector('[data-role="reveal-card"]');
  const bootLog = env.doc.querySelector('[data-role="boot-log"]');

  assert.ok(bootCrestSlot, 'Act 0 stationary 182x182 crest slot must exist');
  assert.equal(overlay.classList.contains('mbcc-stage-hidden'), false);
  assert.equal(bootConsole.classList.contains('mbcc-hidden'), false);
  assert.ok(bootLog.textContent.includes('INIT V2 CINEMA STAGE'));

  // Wait for self-check completion -> dissolve -> S-017 reveal card transition (300ms in reduced motion)
  await new Promise((r) => setTimeout(r, 380));
  assert.equal(bootConsole.classList.contains('mbcc-hidden'), true, 'Boot console should dissolve and hide after PASS');
  assert.equal(revealCard.classList.contains('mbcc-hidden'), false, 'Reveal copy should show MBCC-S-017 ready greeting');
  assert.ok(revealCard.textContent.includes('MBCC-S-017 · 协同就绪'));
  assert.ok(bootLog.textContent.includes('验证通过，准备投影 S-017'));

  // 3. Click standalone sleep button -> triggers Shutdown stage ("茶凉，夜深")
  const sleepHandlers = sleepBtn.listeners.get('click');
  assert.ok(sleepHandlers && sleepHandlers.size === 1);
  for (const fn of sleepHandlers) fn();
  assert.equal(overlay.classList.contains('mbcc-stage-hidden'), false);
  assert.ok(revealCard.textContent.includes('茶凉，夜深'));

  await new Promise((r) => setTimeout(r, 450));
  const wakeWrap = env.doc.querySelector('[data-role="wake-wrap"]');
  assert.equal(wakeWrap.classList.contains('mbcc-hidden'), false, 'Wake actions should appear after blossom sea');

  // 4. Clean zero-leak dispose
  inst.dispose();
  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});

test('Top-bar Schorl pill detects analyzing/alert with priority, ignores empty live alerts, supports popover manual override, and cleans up with zero leaks', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  const inst = mountSkin(env.doc, { themeCss: '/* schorl pill test */' });

  const pill = env.doc.querySelector('[data-role="schorl-pill"]');
  const popover = env.doc.querySelector('[data-role="schorl-popover"]');
  assert.ok(pill, 'Top-bar Schorl capsule must mount');
  assert.ok(popover, 'Schorl popover must mount');
  assert.equal(pill.getAttribute('data-schorl-state'), 'idle');
  assert.ok(pill.textContent.includes('静默协同 · IDLE'));
  assert.equal(popover.classList.contains('mbcc-hidden'), true);

  // Empty ARIA live region [role="alert"] must NOT falsely trigger alert
  const emptyAlert = env.doc.createElement('div');
  emptyAlert.setAttribute('role', 'alert');
  env.landmarks.main.appendChild(emptyAlert);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'idle'
  );

  // Scrolled-off-screen historical alert or display:none alert must NOT trigger alert in real browser styles
  env.win.getComputedStyle = (el) => el._cs || { display: 'block', visibility: 'visible', opacity: '1' };
  const hiddenAlert = env.doc.createElement('div');
  hiddenAlert.setAttribute('role', 'alert');
  hiddenAlert.textContent = 'Hidden warning';
  hiddenAlert._cs = { display: 'none', visibility: 'visible', opacity: '1' };
  hiddenAlert._rect = { left: 100, top: 100, right: 300, bottom: 140, width: 200, height: 40 };
  const scrolledOffAlert = env.doc.createElement('div');
  scrolledOffAlert.setAttribute('role', 'alert');
  scrolledOffAlert.textContent = 'Old historical error';
  scrolledOffAlert._rect = { left: 100, top: -500, right: 300, bottom: -460, width: 200, height: 40 };
  env.landmarks.main.appendChild(hiddenAlert);
  env.landmarks.main.appendChild(scrolledOffAlert);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'idle'
  );
  env.landmarks.main.removeChild(hiddenAlert);
  env.landmarks.main.removeChild(scrolledOffAlert);
  delete env.win.getComputedStyle;

  // Antigravity's native permissions-selector-trigger inside composer/main must NEVER falsely trigger alert
  const permPresetBtn = env.doc.createElement('button');
  permPresetBtn.setAttribute('data-testid', 'permissions-selector-trigger');
  permPresetBtn.setAttribute('aria-label', 'Agent permissions preset');
  permPresetBtn.textContent = 'Default';
  env.landmarks.composer.appendChild(permPresetBtn);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'idle'
  );

  // Stop generation button inside composer -> analyzing ("黑石英分析 · ACTIVE")
  const stopBtn = env.doc.createElement('button');
  stopBtn.setAttribute('aria-label', 'Stop generating');
  env.landmarks.composer.appendChild(stopBtn);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'analyzing'
  );

  // Approval prompt pair (Allow + Reject) overrides analyzing -> alert ("警戒监视 · ALERT")
  const approvalBox = env.doc.createElement('div');
  const allowBtn = env.doc.createElement('button');
  allowBtn.textContent = 'Allow';
  const rejectBtn = env.doc.createElement('button');
  rejectBtn.textContent = 'Reject';
  approvalBox.appendChild(allowBtn);
  approvalBox.appendChild(rejectBtn);
  env.landmarks.main.appendChild(approvalBox);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'alert'
  );
  env.landmarks.main.removeChild(approvalBox);

  // Antigravity 2.38+ multi-option approval card ("1 Yes, allow this time" / "4 No (...)" / "Skip" / "Submit ↵")
  // overrides active Stop button -> alert ("警戒监视 · ALERT"), even with 7+ buttons inside card
  const agyCard = env.doc.createElement('div');
  for (const label of [
    '1 Yes, allow this time',
    "2 Yes, and always allow 'New-Item -ItemType Directory'",
    "3 Yes, and always allow 'Start-Process chrome.exe'",
    '4 No (tell the agent what to do instead)'
  ]) {
    const optBtn = env.doc.createElement('button');
    optBtn.textContent = label;
    agyCard.appendChild(optBtn);
  }
  const micBtn = env.doc.createElement('button');
  micBtn.setAttribute('aria-label', 'Voice input');
  const skipBtn = env.doc.createElement('button');
  skipBtn.textContent = 'Skip';
  const submitBtn = env.doc.createElement('button');
  submitBtn.textContent = 'Submit ↵';
  agyCard.appendChild(micBtn);
  agyCard.appendChild(skipBtn);
  agyCard.appendChild(submitBtn);
  env.landmarks.main.appendChild(agyCard);
  const agyDetected = detectWorkspaceActivity(env.doc, {
    mainEl: env.landmarks.main,
    composerEl: env.landmarks.composer
  });
  assert.equal(agyDetected.state, 'alert');
  env.landmarks.main.removeChild(agyCard);

  // Docked decision card mounted as a sibling of composer (outside mainCanvas) with plain <div> options + Skip/Submit
  const dockWrap = env.doc.createElement('div');
  const composerParent = env.landmarks.composer.parentNode;
  composerParent.removeChild(env.landmarks.composer);
  const dockedPrompt = env.doc.createElement('div');
  const dockSkip = env.doc.createElement('button');
  dockSkip.textContent = 'Skip';
  const dockSubmit = env.doc.createElement('button');
  dockSubmit.textContent = 'Submit';
  dockSubmit.setAttribute('disabled', '');
  dockedPrompt.appendChild(dockSkip);
  dockedPrompt.appendChild(dockSubmit);
  dockWrap.appendChild(dockedPrompt);
  dockWrap.appendChild(env.landmarks.composer);
  composerParent.appendChild(dockWrap);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'alert'
  );
  dockWrap.removeChild(dockedPrompt);

  // Prose/code blocks containing "Skip"/"Submit" or "Yes, allow this time" must NOT falsely trigger alert
  const proseBlock = env.doc.createElement('article');
  const fakeAllow = env.doc.createElement('button');
  fakeAllow.textContent = '1 Yes, allow this time';
  const fakeSkip = env.doc.createElement('button');
  fakeSkip.textContent = 'Skip';
  const fakeSubmit = env.doc.createElement('button');
  fakeSubmit.textContent = 'Submit';
  proseBlock.appendChild(fakeAllow);
  proseBlock.appendChild(fakeSkip);
  proseBlock.appendChild(fakeSubmit);
  env.landmarks.main.appendChild(proseBlock);
  assert.equal(
    detectWorkspaceActivity(env.doc, { mainEl: env.landmarks.main, composerEl: env.landmarks.composer }).state,
    'analyzing',
    'Controls inside prose/article must not falsely trigger alert'
  );
  env.landmarks.main.removeChild(proseBlock);

  // Re-mount Antigravity 2.38 approval card so auto mode restores "警戒监视 · ALERT"
  env.landmarks.main.appendChild(agyCard);

  // Click capsule -> opens prototype popover; manual switcher locks & restores auto
  for (const fn of pill.listeners.get('click')) fn({ stopPropagation() {} });
  assert.equal(popover.classList.contains('mbcc-hidden'), false);
  assert.ok(popover.textContent.includes('PARADEISOS TECH // 黑石英'));

  inst.setSchorlMode('analyzing');
  assert.equal(inst.getSchorlState().mode, 'manual');
  assert.equal(pill.getAttribute('data-schorl-state'), 'analyzing');
  assert.ok(pill.textContent.includes('黑石英分析 · ACTIVE'));

  inst.setSchorlMode('auto');
  assert.equal(inst.getSchorlState().mode, 'auto');
  assert.equal(pill.getAttribute('data-schorl-state'), 'alert');
  assert.ok(pill.textContent.includes('警戒监视 · ALERT'));

  // Zero-leak dispose removes pill, popover, timers, and listeners
  inst.dispose();
  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});

test('Static Trusted Types audit: zero executable innerHTML usage across all cdp-skin-kit core modules', () => {
  const coreDir = path.join(projectRoot, 'packages', 'cdp-skin-kit', 'core');
  const files = fs.readdirSync(coreDir).filter((f) => f.endsWith('.js'));
  assert.ok(files.includes('voice-engine.js'), 'voice-engine.js must exist in core/');
  for (const file of files) {
    const raw = fs.readFileSync(path.join(coreDir, file), 'utf8');
    // Strip block and line comments before checking executable code
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:\\])\/\/.*$/gm, '$1');
    assert.equal(
      /\.innerHTML\b/.test(stripped),
      false,
      `Executable .innerHTML reference found in packages/cdp-skin-kit/core/${file}`
    );
  }
});

test('V2 Crest 4-layer split preserves painter order, dark-frame x bright-serpent palette, and vertical polar mirror', () => {
  const layers = buildMBCCCrestLayerSVGs({ uid: 'v2-split-test', maskFill: '#050407', size: 512 });
  assert.deepEqual(Object.keys(layers), ['frameBack', 'serpents', 'frameFront', 'knots']);

  const expectedColors = {
    frameBack: '#887e86',
    serpents: '#f7f2ec',
    frameFront: '#9b9199',
    knots: '#f7f2ec'
  };
  for (const [key, color] of Object.entries(expectedColors)) {
    const svg = layers[key];
    assert.ok(svg.includes('width="512"'), `${key} must set width="512"`);
    assert.ok(svg.includes('height="512"'), `${key} must set height="512"`);
    assert.ok(svg.includes(`color="${color}"`), `${key} must set color="${color}"`);
    assert.equal(svg.includes('currentColor'), false, `${key} must resolve all currentColor tokens for standalone rasterization`);
  }
  assert.ok(layers.frameBack.includes('MINOS BUREAU OF CRISIS CONTROL'));
  assert.ok(layers.serpents.includes('fill="#050407"'));
  assert.ok(layers.frameFront.includes('r="135.5"'));
  assert.ok(layers.knots.includes('transform="translate(0 400) scale(1 -1)"'));
});

test('V2 Fixed asset loader locks exactly 3 voice tracks & validates 8 pre-baked 1160x780 WebP layers', () => {
  assert.deepEqual(Object.keys(FIXED_VOICE_FILES), ['boot', 'shutdown', 'idle']);
  assert.equal(FIXED_VOICE_FILES.boot, 'assets/voice/Vo_Shalom_yehuaruzhou_specialattention_001.m4a');
  assert.equal(FIXED_VOICE_FILES.shutdown, 'assets/voice/shalom_en_final_freedom.m4a');
  assert.equal(FIXED_VOICE_FILES.idle, 'assets/voice/Vo_Shalom_idle_001.m4a');

  const layerKeys = ['lineHair', 'lineUpper', 'lineLower', 'glowFull', 'glowRim', 'noirColor', 'noirMono', 'sil'];

  // 1. Clean-clone resilience: empty repo root degrades gracefully to null without throwing
  const emptyRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'mbcc-clean-clone-'));
  try {
    const emptyVoices = loadFixedVoiceAssets(emptyRoot);
    assert.deepEqual(emptyVoices.uris, { boot: null, shutdown: null, idle: null });
    assert.equal(emptyVoices.bytes.total, 0);
    assert.equal(loadV2CinemaLayers(emptyRoot), null);

    // 2. Synthetic fixture verification (works identically even if optional media assets are stripped)
    fs.mkdirSync(path.join(emptyRoot, 'assets', 'voice'), { recursive: true });
    fs.mkdirSync(path.join(emptyRoot, 'assets', 'vision'), { recursive: true });
    for (const rel of Object.values(FIXED_VOICE_FILES)) {
      fs.writeFileSync(path.join(emptyRoot, rel), Buffer.from('FAKE_M4A_BYTES'));
    }
    const fakeLayersMap = {};
    for (const key of layerKeys) fakeLayersMap[key] = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    fs.writeFileSync(
      path.join(emptyRoot, 'assets', 'vision', 'v2-cinema-layers.json'),
      JSON.stringify({
        w: 1160,
        h: 780,
        schorlCenter: { x: 414, y: 134 },
        strokeSparks: { hair: [], upper: [], lower: [] },
        dissolveSeeds: [[500, 400]],
        layers: fakeLayersMap
      })
    );

    const synVoices = loadFixedVoiceAssets(emptyRoot);
    for (const slot of ['boot', 'shutdown', 'idle']) {
      assert.ok(synVoices.uris[slot]?.startsWith('data:audio/mp4;base64,'), `Expected synthetic M4A URI for ${slot}`);
    }
    const synLayers = loadV2CinemaLayers(emptyRoot);
    assert.ok(synLayers && synLayers.data);
    assert.equal(synLayers.data.w, 1160);
    assert.equal(synLayers.data.h, 780);
    for (const key of layerKeys) {
      assert.ok(synLayers.data.layers[key]?.startsWith('data:image/webp;base64,'));
    }
  } finally {
    fs.rmSync(emptyRoot, { recursive: true, force: true });
  }

  // 3. When real local repo assets exist, validate all 3 voice tracks & 8 pre-baked WebP layers strictly
  const voices = loadFixedVoiceAssets(projectRoot);
  for (const [slot, rel] of Object.entries(FIXED_VOICE_FILES)) {
    if (fs.existsSync(path.join(projectRoot, rel))) {
      assert.ok(voices.uris[slot]?.startsWith('data:audio/mp4;base64,'), `Expected valid M4A data URI for ${slot}`);
    }
  }

  if (fs.existsSync(path.join(projectRoot, 'assets', 'vision', 'v2-cinema-layers.json'))) {
    const v2Layers = loadV2CinemaLayers(projectRoot);
    assert.ok(v2Layers && v2Layers.data, 'Pre-baked v2-cinema-layers.json must load cleanly');
    assert.equal(v2Layers.data.w, 1160);
    assert.equal(v2Layers.data.h, 780);
    assert.equal(v2Layers.data.dissolveSeeds.length, 230);
    for (const key of layerKeys) {
      assert.ok(v2Layers.data.layers[key]?.startsWith('data:image/webp;base64,'), `Expected WebP URI for ${key}`);
    }
  }
});

test('Fixed 3-track voice engine persists independent toggles, enforces mutual exclusion, and falls back to Web Audio on CSP error', async () => {
  const storage = new Map();
  const mockLocalStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
  };

  const audioInstances = [];
  let nextPlayReject = null;
  class MockAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.currentTime = 0;
      this.paused = false;
      this.onended = null;
      this.onerror = null;
      audioInstances.push(this);
    }
    play() {
      if (nextPlayReject) {
        const err = nextPlayReject;
        nextPlayReject = null;
        return Promise.reject(err);
      }
      return Promise.resolve();
    }
    pause() {
      this.paused = true;
    }
    triggerEnded() {
      if (typeof this.onended === 'function') this.onended();
    }
  }

  let decodedStarts = 0;
  let lastBufSrc = null;
  let ctxClosed = false;
  class MockDecodeAudioContext {
    constructor() {
      this.state = 'running';
      this.currentTime = 0;
      this.destination = {};
    }
    decodeAudioData(ab) {
      assert.ok(ab && ab.byteLength > 0, 'Decoded ArrayBuffer should be non-empty');
      return Promise.resolve({ duration: 1.0 });
    }
    createBufferSource() {
      const src = {
        buffer: null,
        onended: null,
        connect() {},
        disconnect() {},
        start() { decodedStarts += 1; },
        stop() {}
      };
      lastBufSrc = src;
      return src;
    }
    createGain() {
      return { connect() {}, gain: { value: 1, setValueAtTime() {} } };
    }
    close() {
      ctxClosed = true;
      return Promise.resolve();
    }
  }

  const fakeWin = {
    localStorage: mockLocalStorage,
    Audio: MockAudio,
    AudioContext: MockDecodeAudioContext,
    atob: (s) => Buffer.from(s, 'base64').toString('binary')
  };
  const fakeUris = {
    boot: 'data:audio/mp4;base64,AAAA',
    shutdown: 'data:audio/mp4;base64,BBBB',
    idle: 'data:audio/mp4;base64,CCCC'
  };

  const engine = createVoiceEngine(fakeWin, { uris: fakeUris });
  assert.deepEqual(engine.getPrefs(), { boot: true, shutdown: true, idle: true });

  // Mutual exclusion: playing idle then boot stops idle
  assert.equal(engine.toggleIdle(), true);
  assert.equal(engine.getActiveSlot(), 'idle');
  const idleEl = audioInstances[audioInstances.length - 1];
  assert.equal(engine.play('boot'), true);
  assert.equal(idleEl.paused, true);
  assert.equal(engine.getActiveSlot(), 'boot');

  // Independent toggle off immediately stops active slot and persists to localStorage
  engine.setSlotEnabled('boot', false);
  assert.equal(engine.getActiveSlot(), null);
  assert.equal(engine.play('boot'), false, 'Disabled slot should not play unless force=true');
  const saved = JSON.parse(storage.get(VOICE_PREFS_STORAGE_KEY));
  assert.deepEqual(saved, { boot: false, shutdown: true, idle: true });

  // Preview uses force=true even when slot toggle is OFF
  assert.equal(engine.preview('boot'), true);
  assert.equal(engine.getActiveSlot(), 'boot');
  assert.equal(engine.preview('boot'), false);
  assert.equal(engine.getActiveSlot(), null);

  // Autoplay NotAllowedError invokes onBlocked (no CSP fallback)
  let blockedCalls = 0;
  nextPlayReject = Object.assign(new Error('Autoplay blocked'), { name: 'NotAllowedError' });
  engine.play('shutdown', { onBlocked: () => { blockedCalls += 1; } });
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(blockedCalls, 1);
  assert.equal(decodedStarts, 0);

  // CSP NotSupportedError automatically falls back to AudioContext.decodeAudioData
  let fallbackDone = 0;
  nextPlayReject = Object.assign(new Error('CSP blocked data: media-src'), { name: 'NotSupportedError' });
  engine.play('shutdown', { onDone: () => { fallbackDone += 1; } });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(decodedStarts, 1, 'Expected Web Audio decodeAudioData fallback on CSP media error');
  assert.equal(engine.getActiveSlot(), 'shutdown');
  lastBufSrc.onended();
  assert.equal(fallbackDone, 1);
  assert.equal(engine.getActiveSlot(), null);

  // Re-instantiating loads persisted prefs cleanly
  engine.dispose();
  assert.equal(ctxClosed, true, 'dispose() must close Web Audio decode context');

  const engine2 = createVoiceEngine(fakeWin, { uris: fakeUris });
  assert.deepEqual(engine2.getPrefs(), { boot: false, shutdown: true, idle: true });
  engine2.dispose();
});

test('V2 Cinema Boot/Shutdown syncs strictly with voice onended, supports Standby Seal Card idle hum, and keeps topbar Schorl popover clean', async () => {
  const env = createMockDom({ strictTrustedTypes: true });
  const storage = new Map();
  env.win.localStorage = {
    getItem: (k) => (storage.has(k) ? storage.get(k) : null),
    setItem: (k, v) => storage.set(k, String(v))
  };

  const played = [];
  class ControllableAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.currentTime = 0;
      this.paused = false;
      this.onended = null;
      this.onerror = null;
      played.push(this);
    }
    play() { return Promise.resolve(); }
    pause() { this.paused = true; }
    finish() { if (typeof this.onended === 'function') this.onended(); }
  }
  env.win.Audio = ControllableAudio;

  const inst = mountSkin(env.doc, {
    themeCss: '/* v2 full test */',
    fixedVoiceUris: {
      boot: 'data:audio/mp4;base64,BOOT',
      shutdown: 'data:audio/mp4;base64,SHUT',
      idle: 'data:audio/mp4;base64,IDLE'
    },
    config: { mode: 'dark', features: { bootAnimation: true } }
  });

  // 1. Topbar Schorl popover stays clean (no idle hum button added per user decision)
  const schorlPopover = env.doc.querySelector('[data-role="schorl-popover"]');
  assert.equal(schorlPopover.querySelector('[data-role="schorl-idle-hum-btn"]'), null);

  // 2. Act 6 Frosted-Glass Standby Seal Card click triggers & stops idle hum
  const sealCard = env.doc.querySelector('[data-role="standby-seal-card"]');
  const humHint = env.doc.querySelector('[data-role="seal-hum-hint"]');
  assert.ok(sealCard, 'Standby seal card must exist');
  assert.ok(humHint.textContent.includes('点击局徽印章'));

  for (const fn of sealCard.listeners.get('click')) fn();
  assert.equal(inst.getVoiceState().activeSlot, 'idle');
  assert.equal(sealCard.classList.contains('mbcc-humming'), true);
  assert.ok(humHint.textContent.includes('正在聆听瑟琳轻哼'));

  // Second click stops idle hum
  for (const fn of sealCard.listeners.get('click')) fn();
  assert.equal(inst.getVoiceState().activeSlot, null);
  assert.equal(sealCard.classList.contains('mbcc-humming'), false);

  // 3. Boot frozen jump preview verifies Act 0 / Act 5 subtitles & single-line title
  inst.replayBoot({ jumpToTime: 8.1 });
  const subWrap = env.doc.querySelector('[data-role="cinema-subtitle-wrap"]');
  const subEn = env.doc.querySelector('[data-role="cinema-sub-en"]');
  assert.equal(subWrap.classList.contains('mbcc-visible'), true);
  assert.equal(subEn.textContent, "You like being with me? Don't worry, I won't leave.");
  assert.equal(env.doc.querySelector('[data-role="reveal-title"]').textContent, 'MBCC-S-017 · 协同就绪');

  // 4. Live Boot waits for boot voice onended before exiting stage
  inst.replayBoot();
  await new Promise((r) => setTimeout(r, 360));
  assert.equal(inst.getVoiceState().activeSlot, 'boot');
  const bootAudio = played[played.length - 1];
  // Wait beyond normal reduced fallback (720ms) — must NOT exit while boot voice is active!
  await new Promise((r) => setTimeout(r, 460));
  assert.equal(inst.diagnose().stageState, 'boot', 'Boot must NOT cut off active boot voice early');
  bootAudio.finish();
  await new Promise((r) => setTimeout(r, 320));
  assert.equal(inst.diagnose().stageState, 'hidden', 'Boot should fade out cleanly after boot voice finishes');

  // 5. Shutdown dual-gate waits for BOTH visual dissolve AND shutdown voice onended
  inst.replayShutdown();
  const wakeWrap = env.doc.querySelector('[data-role="wake-wrap"]');
  assert.equal(inst.getVoiceState().activeSlot, 'shutdown');
  assert.equal(subEn.classList.contains('mbcc-mode-shutdown'), true);
  const shutdownAudio = played[played.length - 1];
  await new Promise((r) => setTimeout(r, 420));
  assert.equal(wakeWrap.classList.contains('mbcc-hidden'), true, 'Wake button must stay hidden until shutdown voice ends');
  shutdownAudio.finish();
  await new Promise((r) => setTimeout(r, 120));
  assert.equal(wakeWrap.classList.contains('mbcc-hidden'), false, 'Wake button should appear after dissolve AND voice end');

  // 6. Disabling shutdown voice hides shutdown subtitles cleanly
  inst.setVoiceSlotEnabled('shutdown', false);
  inst.replayShutdown();
  assert.equal(inst.getVoiceState().activeSlot, null);
  assert.equal(subWrap.classList.contains('mbcc-visible'), false, 'Shutdown subtitle must stay hidden when shutdown voice is OFF');

  // 7. Pause stops any playing audio immediately; dispose leaves zero leaks
  inst.replayBoot({ jumpToTime: 8.1 });
  inst.pause();
  assert.equal(inst.diagnose().stageState, 'hidden');
  assert.equal(inst.getVoiceState().activeSlot, null);

  inst.dispose();
  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});

test('V2 Cinema canvas renderer executes all 7 Boot acts & 3 Shutdown phases cleanly and syncs Deck & Stage Footer controls', async () => {
  const env = createMockDom({ strictTrustedTypes: true });
  // Disable reduced motion to exercise full 2D canvas drawing pipelines
  env.win.matchMedia = () => ({ matches: false });

  let drawImageCalls = 0;
  let arcCalls = 0;
  const mockGrad = () => ({ addColorStop() {} });
  const makeMockCtx = () => ({
    save() {},
    restore() {},
    setTransform() {},
    clearRect() {},
    fillRect() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    bezierCurveTo() {},
    arc() { arcCalls += 1; },
    ellipse() {},
    fill() {},
    stroke() {},
    fillText() {},
    translate() {},
    rotate() {},
    scale() {},
    setLineDash() {},
    drawImage() { drawImageCalls += 1; },
    createLinearGradient: mockGrad,
    createRadialGradient: mockGrad,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    font: ''
  });

  const origCreateEl = env.doc.createElement.bind(env.doc);
  env.doc.createElement = (tag) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'canvas') {
      const ctx = makeMockCtx();
      el.getContext = () => ctx;
    }
    return el;
  };

  class ImmediateMockImage {
    set src(val) {
      this._src = val;
      if (typeof this.onload === 'function') this.onload();
    }
    get src() { return this._src; }
  }
  env.win.Image = ImmediateMockImage;

  class MockVoiceAudio {
    constructor(src) {
      this.src = src;
      this.volume = 1;
      this.currentTime = 0;
      this.onended = null;
      this.onerror = null;
    }
    play() { return Promise.resolve(); }
    pause() {}
  }
  env.win.Audio = MockVoiceAudio;

  const loadedV2Layers = loadV2CinemaLayers(projectRoot);
  const v2LayerData = loadedV2Layers
    ? loadedV2Layers.data
    : {
        w: 1160,
        h: 780,
        schorlCenter: { x: 414, y: 134 },
        strokeSparks: { hair: [[520, 180]], upper: [[520, 320]], lower: [[520, 520]] },
        dissolveSeeds: Array.from({ length: 30 }, (_, i) => [480 + (i % 6) * 20, 200 + Math.floor(i / 6) * 80]),
        layers: Object.fromEntries(
          ['lineHair', 'lineUpper', 'lineLower', 'glowFull', 'glowRim', 'noirColor', 'noirMono', 'sil'].map((k) => [
            k,
            'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='
          ])
        )
      };
  const inst = mountSkin(env.doc, {
    themeCss: '/* canvas render test */',
    v2CinemaLayers: v2LayerData,
    fixedVoiceUris: {
      boot: 'data:audio/mp4;base64,BOOT',
      shutdown: 'data:audio/mp4;base64,SHUT',
      idle: 'data:audio/mp4;base64,IDLE'
    },
    config: { mode: 'dark', features: { bootAnimation: true } }
  });
  await new Promise((r) => setTimeout(r, 10));

  // Exercise every Boot Act (0..5) via jumpToTime
  for (const t of [0.42, 1.88, 3.54, 4.54, 5.64, 7.34, 9.05]) {
    inst.replayBoot({ jumpToTime: t });
  }
  assert.ok(drawImageCalls >= 20, `Expected >=20 drawImage calls across Boot acts, got ${drawImageCalls}`);
  assert.ok(arcCalls >= 20, `Expected >=20 arc calls (sparks/auras/flowers), got ${arcCalls}`);

  // Exercise every Shutdown Phase (1..3) via jumpToTime
  const prevDraws = drawImageCalls;
  for (const t of [0.4, 3.2, 6.8, 10.6]) {
    inst.replayShutdown({ jumpToTime: t });
  }
  assert.ok(drawImageCalls > prevDraws, 'Shutdown dissolve should draw figure layers onto offscreen & main canvas');

  // Exercise Stage Footer buttons (40 style toggle & contextual voice toggle)
  inst.replayBoot({ jumpToTime: 9.05 });
  const btnStageStyle = env.doc.querySelector('[data-role="btn-stage-style"]');
  const btnStageVoice = env.doc.querySelector('[data-role="btn-stage-voice"]');
  const deckStyleBtn = env.doc.querySelector('[data-action="toggle-shalom-style"]');
  const deckBootToggle = env.doc.querySelector('[data-toggle-voice="boot"]');

  assert.equal(btnStageStyle.textContent, '40形态：彩图立绘');
  for (const fn of btnStageStyle.listeners.get('click')) fn();
  assert.equal(btnStageStyle.textContent, '40形态：暗夜剪影');
  assert.equal(deckStyleBtn.textContent, '40形态：暗夜剪影');

  assert.equal(btnStageVoice.textContent, '🔊 开机语音：开');
  for (const fn of btnStageVoice.listeners.get('click')) fn();
  assert.equal(btnStageVoice.textContent, '🔇 开机语音：关');
  assert.equal(deckBootToggle.textContent, '🔇 关');

  // Exercise Deck voice toggle & preview clicks via deckPanel delegated listener
  const deckPanel = env.doc.querySelector('.mbcc-deck-panel');
  const deckIdlePreview = env.doc.querySelector('[data-preview-voice="idle"]');
  for (const fn of deckPanel.listeners.get('click')) fn({ target: deckIdlePreview });
  assert.equal(inst.getVoiceState().activeSlot, 'idle');
  assert.equal(deckIdlePreview.textContent, '■');
  for (const fn of deckPanel.listeners.get('click')) fn({ target: deckIdlePreview });
  assert.equal(inst.getVoiceState().activeSlot, null);
  assert.equal(deckIdlePreview.textContent, '▶');

  // Keyboard Enter on Standby Seal Card triggers idle hum
  const sealCard = env.doc.querySelector('[data-role="standby-seal-card"]');
  let prevented = false;
  for (const fn of sealCard.listeners.get('keydown')) fn({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(inst.getVoiceState().activeSlot, 'idle');

  // Zero-leak dispose (including cancelling any active RAFs!)
  inst.dispose();
  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.activeRafs, 0, 'dispose() must cancel all active RAF loops');
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});

test('Top-bar Schorl monitor syncs bidirectionally with MCP sidecar iframes (direct + nested handshake) with zero leaks', () => {
  const env = createMockDom({ strictTrustedTypes: true });
  // Wire dispatch helper for mock window 'message' events
  const winMsgListeners = [];
  const origWinAdd = env.win.addEventListener.bind(env.win);
  const origWinRem = env.win.removeEventListener.bind(env.win);
  env.win.addEventListener = (type, fn) => {
    if (type === 'message') winMsgListeners.push(fn);
    return origWinAdd(type, fn);
  };
  env.win.removeEventListener = (type, fn) => {
    if (type === 'message') {
      const i = winMsgListeners.indexOf(fn);
      if (i >= 0) winMsgListeners.splice(i, 1);
    }
    return origWinRem(type, fn);
  };
  const emitWinMessage = (eventObj) => {
    for (const fn of [...winMsgListeners]) fn(eventObj);
  };

  // 1. Direct DOM iframe receives initial requestAck broadcast on mount
  const directReceived = [];
  const directFrame = env.doc.createElement('iframe');
  directFrame.contentWindow = {
    closed: false,
    postMessage(payload) { directReceived.push(payload); }
  };
  env.landmarks.auxPane.appendChild(directFrame);

  const inst = mountSkin(env.doc, { themeCss: '/* schorl sync test */' });
  assert.ok(
    directReceived.some(
      (m) => m.type === 'mbcc-shalom:schorl-sync' && m.schorlState === 'idle' && m.themeMode === 'dark' && m.requestAck === true
    ),
    'Mount should broadcast initial Schorl state and dark themeMode to existing iframes with requestAck=true'
  );

  // 2. Nested MCP sidecar announces readiness -> immediately receives live state & joins linkedSidecars
  const nestedReceived = [];
  const nestedSidecarWin = {
    closed: false,
    postMessage(payload) { nestedReceived.push(payload); }
  };
  inst.setSchorlMode('analyzing');
  emitWinMessage({ source: nestedSidecarWin, data: { type: 'mbcc-shalom:sidecar-ready', version: 2 } });
  assert.equal(inst.getSchorlState().linkedSidecarCount, 1);
  assert.equal(nestedReceived[nestedReceived.length - 1].type, 'mbcc-shalom:schorl-sync');
  assert.equal(nestedReceived[nestedReceived.length - 1].schorlState, 'analyzing');
  assert.equal(nestedReceived[nestedReceived.length - 1].mode, 'manual');
  assert.equal(nestedReceived[nestedReceived.length - 1].themeMode, 'dark');

  // 2b. Switching Track 1 dark/light mode broadcasts updated themeMode to linked sidecars immediately
  inst.updateConfig({ mode: 'light' });
  assert.equal(nestedReceived[nestedReceived.length - 1].themeMode, 'light');
  inst.updateConfig({ mode: 'dark' });
  assert.equal(nestedReceived[nestedReceived.length - 1].themeMode, 'dark');

  // 3. Auto-sensing alert pushes live update to both direct & nested sidecar windows
  inst.setSchorlMode('auto');
  const alertEl = env.doc.createElement('div');
  alertEl.setAttribute('role', 'alert');
  alertEl.textContent = 'Pending approval';
  env.landmarks.main.appendChild(alertEl);
  inst.updateConfig({}); // triggers refreshLandmarks -> schorlMonitor.evaluate()
  assert.equal(inst.getSchorlState().state, 'alert');
  assert.equal(nestedReceived[nestedReceived.length - 1].schorlState, 'alert');
  assert.equal(directReceived[directReceived.length - 1].schorlState, 'alert');
  env.landmarks.main.removeChild(alertEl);

  // 4. Reverse direction: clicking 3D Schorl inside MCP sidecar updates main topbar & restores auto
  emitWinMessage({
    source: nestedSidecarWin,
    data: { type: 'mbcc-shalom:schorl-state', schorlState: 'analyzing', mode: 'manual' }
  });
  assert.equal(inst.getSchorlState().state, 'analyzing');
  assert.equal(inst.getSchorlState().mode, 'manual');

  emitWinMessage({
    source: nestedSidecarWin,
    data: { type: 'mbcc-shalom:schorl-state', schorlState: 'idle', mode: 'auto' }
  });
  assert.equal(inst.getSchorlState().mode, 'auto');
  assert.equal(inst.getSchorlState().state, 'idle');

  // 5. Dispose cleans up listeners & linkedSidecars with zero leaks
  inst.dispose();
  assert.equal(winMsgListeners.length, 0);
  const after = env.getMetrics();
  assert.equal(after.ownedNodes, 0);
  assert.equal(after.activeObservers, 0);
  assert.equal(after.docListeners, 0);
  assert.equal(after.winListeners, 0);
});
