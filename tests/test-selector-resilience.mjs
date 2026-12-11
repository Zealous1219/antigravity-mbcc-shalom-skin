import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SELECTORS,
  mergeSelectorConfig,
  resolveLandmark,
  resolveAllLandmarks,
  diagnoseLandmarks
} from '../packages/cdp-skin-kit/core/selector-registry.js';

function createStubDoc(map = {}, protectedMap = new Map()) {
  return {
    querySelector(sel) {
      if (sel.includes(':has(')) {
        throw new Error('Unsupported :has() in minimal engine');
      }
      return map[sel] || null;
    },
    _protected: protectedMap
  };
}

function makeEl(id, protectedSelectors = []) {
  return {
    id,
    closest(sel) {
      return protectedSelectors.includes(sel) ? this : null;
    }
  };
}

test('3-tier cascade resolves user override -> primary -> fallback cleanly', () => {
  const userEl = makeEl('custom-nav');
  const defaultEl = makeEl('default-nav');
  const fallbackMain = makeEl('main-tag');

  const merged = mergeSelectorConfig(DEFAULT_SELECTORS, {
    landmarks: {
      leftSidebar: ["[data-custom='my-sidebar']"]
    }
  });

  const doc = createStubDoc({
    "[data-custom='my-sidebar']": userEl,
    "[data-testid='sidebar']": defaultEl,
    main: fallbackMain
  });

  const left = resolveLandmark(doc, 'leftSidebar', merged);
  assert.equal(left.element, userEl);
  assert.equal(left.tier, 'primary');
  assert.equal(left.matchedSelector, "[data-custom='my-sidebar']");

  const mainRes = resolveLandmark(doc, 'mainCanvas', merged);
  assert.equal(mainRes.element, fallbackMain);
  assert.equal(mainRes.tier, 'fallback');
  assert.equal(mainRes.matchedSelector, 'main');
});

test('Missing landmarks never throw and produce degraded/unmatched health report', () => {
  const emptyDoc = createStubDoc({});
  const diag = diagnoseLandmarks(emptyDoc, DEFAULT_SELECTORS);
  assert.equal(diag.matched, 0);
  assert.ok(diag.total >= 6);
  assert.equal(diag.status, 'unmatched');

  const partialDoc = createStubDoc({ main: makeEl('main-only') });
  const diagPartial = diagnoseLandmarks(partialDoc, DEFAULT_SELECTORS);
  assert.equal(diagPartial.matched, 1);
  assert.equal(diagPartial.coreMatched, 1);
  assert.equal(diagPartial.coreTotal, 4);
  assert.equal(diagPartial.status, 'degraded');
  assert.equal(diagPartial.landmarks.mainCanvas.matched, true);
  assert.equal(diagPartial.landmarks.leftSidebar.matched, false);

  // Matching all 4 core landmarks (without optional headerBar / auxPane) reports healthy
  const coreOnlyDoc = createStubDoc({
    '#root': makeEl('root'),
    "[role='navigation'][aria-label='Sidebar']": makeEl('sidebar'),
    "[data-testid='conversation-view']": makeEl('canvas'),
    "[id='antigravity.agentSidePanelInputBox']": makeEl('composer')
  });
  const diagCore = diagnoseLandmarks(coreOnlyDoc, DEFAULT_SELECTORS);
  assert.equal(diagCore.matched, 4);
  assert.equal(diagCore.total, 6);
  assert.equal(diagCore.coreMatched, 4);
  assert.equal(diagCore.coreTotal, 4);
  assert.equal(diagCore.status, 'healthy');
  assert.equal(diagCore.landmarks.headerBar.required, false);
  assert.equal(diagCore.landmarks.auxPane.required, false);
});

test('Protected containers (dialog, monaco, iframe) are never matched as landmarks', () => {
  const dialogMain = makeEl('dialog-main', ["[role='dialog']"]);
  const realMain = makeEl('real-main');

  const doc = createStubDoc({
    "[data-testid='chat-canvas']": dialogMain,
    main: realMain
  });

  const res = resolveAllLandmarks(doc, DEFAULT_SELECTORS);
  assert.equal(res.mainCanvas.element, realMain);
  assert.equal(res.mainCanvas.matchedSelector, 'main');
});
