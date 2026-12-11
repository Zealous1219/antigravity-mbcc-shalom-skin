/**
 * MBCC × Shalom Top-Bar Schorl Status Capsule & Live Workspace Activity Monitor
 *
 * Three calibrated states matching the official S-017 Sidecar console:
 * - `alert`     -> `警戒监视 · ALERT`   (Priority 1: pending user approval / permission prompt or live error alert)
 * - `analyzing` -> `黑石英分析 · ACTIVE` (Priority 2: Agent generating / Stop button / aria-busy / active stream)
 * - `idle`      -> `静默协同 · IDLE`     (Priority 3: calm standby, with 800ms exit debounce to avoid flicker)
 *
 * Guarantees:
 * - Pure DOM creation (zero `innerHTML` — Chromium Trusted Types safe)
 * - Compact 22px pill centered in Antigravity's 30px titlebar (`-webkit-app-region: no-drag` on pill only)
 * - Click opens the prototype `PARADEISOS TECH // 黑石英 · CORE NO.02` popover with Auto / Manual switcher
 * - Optional passive `postMessage` sync if MCP Sidecar iframe posts `{ type: 'mbcc-shalom:schorl-state' }`
 * - Zero-leak `dispose()` removes all nodes, timers, and listeners
 */

export const SCHORL_MODES = Object.freeze({
  idle: Object.freeze({
    key: 'idle',
    label: '静默协同 · IDLE',
    coreCode: 'CORE NO.02'
  }),
  analyzing: Object.freeze({
    key: 'analyzing',
    label: '黑石英分析 · ACTIVE',
    coreCode: 'CORE: ANALYZING'
  }),
  alert: Object.freeze({
    key: 'alert',
    label: '警戒监视 · ALERT',
    coreCode: 'ALERT: S-017'
  })
});

const ALLOW_BTN_RE = /^(always\s+allow|allow\s+once|allow\s+this|allow|approve|proceed|run\s+command|permit|允许|始终允许|批准|继续执行)$/i;
const REJECT_BTN_RE = /^(reject|deny|decline|don't\s+allow|cancel|skip|拒绝|驳回|取消|跳过)$/i;
const ALLOW_OPTION_RE = /^(?:\d+\s*)?(yes,?\s+(?:and\s+)?(?:always\s+)?allow\b|always\s+allow\b|allow\s+this\s+time\b|allow\s+once\b|允许此次|本次允许|始终允许|是[，,]\s*允许)/i;
const REJECT_OPTION_RE = /^(?:\d+\s*)?(no\s*\(\s*tell\s+the\s+agent|no,?\s+(?:don't|do\s+not)\s+allow|reject|deny|decline|don't\s+allow|skip|拒绝|驳回|跳过|不允许)/i;
const SKIP_BTN_RE = /^(skip|跳过)(?:\s*esc)?$/i;
const SUBMIT_BTN_RE = /^(submit|confirm|提交|确认)(?:\s*(?:[↵↩⏎→]|enter))?$/i;
const STOP_BTN_RE = /^(stop|cancel|abort|stop\s+generating|cancel\s+generation|停止|中止|取消生成)$/i;
const STOP_ATTR_RE = /(stop[\s_-]*(generat|stream|run|agent|response)?|cancel[\s_-]*(generat|stream|run|agent|response)?|abort)/i;
const APPROVAL_ATTR_RE = /(approval[-_ ]?(card|dialog|prompt|banner|modal)|permission[-_ ]?(prompt|request|dialog|banner)|confirm[-_ ]?(dialog|prompt|action|command|tool)|user[-_ ]?input[-_ ]?(card|prompt|dialog)|question[-_ ]?(card|prompt|dialog))/i;
const IGNORED_TRIGGER_RE = /(selector|trigger|preset|dropdown|picker|toggle)/i;
const INTERACTIVE_CONTROL_SELECTOR = 'button, [role="button"], [role="radio"], [role="option"], [role="menuitemradio"]';

function isOwnedElement(el) {
  if (!el) return false;
  if (typeof el.getAttribute === 'function' && el.getAttribute('data-mbcc-owned') === 'true') return true;
  if (typeof el.closest === 'function') {
    try {
      if (el.closest('[data-mbcc-owned="true"]')) return true;
    } catch {
      // Ignore
    }
  }
  return false;
}

function isEffectivelyVisible(el, win) {
  if (!el) return false;
  const hasRealStyles = Boolean(win && typeof win.getComputedStyle === 'function');
  if (hasRealStyles) {
    try {
      const cs = win.getComputedStyle(el);
      if (cs) {
        if (cs.display === 'none' || cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
        if (parseFloat(cs.opacity || '1') <= 0.05) return false;
      }
    } catch {
      // Ignore
    }
  }
  if (typeof el.getBoundingClientRect === 'function') {
    const r = el.getBoundingClientRect();
    if (r) {
      if (r.width === 1 && r.height === 1) return false;
      if (hasRealStyles) {
        if (r.width <= 4 || r.height <= 4) return false;
        const vw = win.innerWidth || 1440;
        const vh = win.innerHeight || 900;
        if (r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw) return false;
      }
    }
  }
  return true;
}

function describeTrigger(el) {
  if (!el) return '';
  const tag = String(el.tagName || '').toLowerCase();
  const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') : '';
  const testid = typeof el.getAttribute === 'function' ? el.getAttribute('data-testid') : '';
  const aria = typeof el.getAttribute === 'function' ? el.getAttribute('aria-label') : '';
  const parts = [tag];
  if (role) parts.push(`role=${role}`);
  if (testid) parts.push(`testid=${testid}`);
  if (aria) parts.push(`aria=${aria.slice(0, 24)}`);
  return parts.join(' ');
}

function isButtonDisabled(btn) {
  if (!btn) return true;
  if (btn.disabled === true) return true;
  if (typeof btn.getAttribute === 'function') {
    if (btn.getAttribute('disabled') !== null) return true;
    if (btn.getAttribute('aria-disabled') === 'true') return true;
  }
  return false;
}

function normalizeControlText(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getControlLabel(el) {
  if (!el) return '';
  const aria = typeof el.getAttribute === 'function' ? el.getAttribute('aria-label') || '' : '';
  const title = typeof el.getAttribute === 'function' ? el.getAttribute('title') || '' : '';
  const text = normalizeControlText(el.textContent);
  return normalizeControlText(`${aria} ${title} ${text}`);
}

function isInsideProse(el) {
  if (!el || typeof el.closest !== 'function') return false;
  try {
    return Boolean(el.closest('pre, code, article, .prose, .markdown, [data-testid="user-message-bubble"]'));
  } catch {
    return false;
  }
}

function matchesControlPattern(el, regex) {
  if (!el || !regex) return false;
  const txt = normalizeControlText(el.textContent);
  const aria = typeof el.getAttribute === 'function' ? normalizeControlText(el.getAttribute('aria-label')) : '';
  return regex.test(txt) || (aria ? regex.test(aria) : false);
}

function hasPairedControl(anchorEl, partnerMatcher, win, { composerEl = null, allowDisabledPartner = false } = {}) {
  let cur = anchorEl && (anchorEl.parentElement || anchorEl.parentNode);
  for (let depth = 0; cur && depth < 5; depth++) {
    if (typeof cur.querySelectorAll === 'function') {
      const controls = [...cur.querySelectorAll(INTERACTIVE_CONTROL_SELECTOR)].filter(
        (b) =>
          !isOwnedElement(b) &&
          isEffectivelyVisible(b, win) &&
          !(composerEl && typeof composerEl.contains === 'function' && composerEl.contains(b))
      );
      // Guard against walking all the way up into a huge page container
      if (controls.length > 14) break;
      for (const b of controls) {
        if (b === anchorEl) continue;
        if (!allowDisabledPartner && isButtonDisabled(b)) continue;
        if (partnerMatcher(b)) {
          return true;
        }
      }
    }
    cur = cur.parentElement || cur.parentNode;
  }
  return false;
}

function collectAlertScopes(doc, { mainEl = null, composerEl = null, win = null } = {}) {
  const scopes = [];
  const addScope = (node) => {
    if (!node || isOwnedElement(node)) return;
    if (node === doc.documentElement) return;
    const landmark = typeof node.getAttribute === 'function' ? node.getAttribute('data-mbcc-landmark') : '';
    if (landmark === 'leftSidebar' || landmark === 'auxPane' || landmark === 'headerBar' || landmark === 'composer') {
      return;
    }
    if (composerEl && (node === composerEl || (typeof composerEl.contains === 'function' && composerEl.contains(node)))) {
      return;
    }
    if (!isEffectivelyVisible(node, win)) return;
    for (const existing of scopes) {
      if (existing === node) return;
      if (typeof existing.contains === 'function' && existing.contains(node)) return;
    }
    scopes.push(node);
  };

  if (mainEl) scopes.push(mainEl);
  for (const dlg of querySafeAll(doc, '[role="dialog"], [role="alertdialog"]')) {
    addScope(dlg);
  }

  // Also include non-composer siblings docked directly above/beside the composer
  // (Antigravity 2.38+ mounts interactive approval & question cards in the composer dock wrapper)
  let dockAnchor = composerEl;
  for (let level = 0; dockAnchor && level < 3; level++) {
    const parent = dockAnchor.parentElement || dockAnchor.parentNode;
    if (!parent || parent === doc.body || parent === doc.documentElement) break;
    const parentLandmark = typeof parent.getAttribute === 'function' ? parent.getAttribute('data-mbcc-landmark') : '';
    if (parentLandmark === 'appShell' || parent === mainEl) break;
    const siblings = parent.children || parent.childNodes || [];
    for (const sib of siblings) {
      if (!sib || sib === dockAnchor || (sib.nodeType !== undefined && sib.nodeType !== 1)) continue;
      addScope(sib);
    }
    dockAnchor = parent;
  }

  if (scopes.length === 0 && doc.body) scopes.push(doc.body);
  return scopes;
}

function querySafeAll(root, selector) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  try {
    return [...root.querySelectorAll(selector)];
  } catch {
    return [];
  }
}

/**
 * Pure heuristic detector for Antigravity workspace state.
 * Priority: `alert` > `analyzing` > `idle`.
 */
export function detectWorkspaceActivity(
  doc,
  { mainEl = null, composerEl = null, streamActive = false } = {}
) {
  if (!doc) return { state: 'idle', reason: 'no-document', trigger: '' };
  const win = doc.defaultView || null;

  const alertScopes = collectAlertScopes(doc, { mainEl, composerEl, win });

  // 1. ALERT — Pending user approval/permission prompt, interactive decision card, or visible native error banner
  for (const scope of alertScopes) {
    if (typeof scope.getAttribute === 'function' && scope.getAttribute('role') === 'alertdialog') {
      const txt = (scope.textContent || '').trim();
      if (txt.length > 0 && isEffectivelyVisible(scope, win)) {
        return { state: 'alert', reason: 'approval-dialog', trigger: describeTrigger(scope) };
      }
    }

    const alerts = querySafeAll(scope, '[role="alert"], [data-testid]');
    for (const el of alerts) {
      if (isOwnedElement(el) || !isEffectivelyVisible(el, win)) continue;
      if (composerEl && typeof composerEl.contains === 'function' && composerEl.contains(el)) continue;
      const role = typeof el.getAttribute === 'function' ? el.getAttribute('role') || '' : '';
      const testid = typeof el.getAttribute === 'function' ? el.getAttribute('data-testid') || '' : '';
      const txt = (el.textContent || '').trim();
      if (!txt) continue;
      if (testid && APPROVAL_ATTR_RE.test(testid) && !IGNORED_TRIGGER_RE.test(testid)) {
        return { state: 'alert', reason: 'approval-prompt', trigger: describeTrigger(el) };
      }
      if (testid && /error[-_ ]?(banner|toast|alert)|connection[-_ ]?error/i.test(testid)) {
        return { state: 'alert', reason: 'error-banner', trigger: describeTrigger(el) };
      }
      // Only treat [role="alert"] as a live alert when it is NOT inside static markdown/prose/code content
      if (role === 'alert' && !isInsideProse(el)) {
        return { state: 'alert', reason: 'native-alert', trigger: describeTrigger(el) };
      }
    }

    const controls = querySafeAll(scope, INTERACTIVE_CONTROL_SELECTOR);
    for (const ctrl of controls) {
      if (isOwnedElement(ctrl) || isButtonDisabled(ctrl) || !isEffectivelyVisible(ctrl, win)) continue;
      if (composerEl && typeof composerEl.contains === 'function' && composerEl.contains(ctrl)) continue;
      if (isInsideProse(ctrl)) continue;

      // 1a. Classic Allow/Approve + Reject/Deny/Skip action pair
      if (
        matchesControlPattern(ctrl, ALLOW_BTN_RE) &&
        hasPairedControl(ctrl, (b) => matchesControlPattern(b, REJECT_BTN_RE), win, { composerEl })
      ) {
        return { state: 'alert', reason: 'approval-controls', trigger: describeTrigger(ctrl) };
      }

      // 1b. Antigravity 2.38+ multi-option approval card ("1 Yes, allow this time" / "Yes, and always allow ...")
      if (
        matchesControlPattern(ctrl, ALLOW_OPTION_RE) &&
        hasPairedControl(
          ctrl,
          (b) =>
            matchesControlPattern(b, REJECT_OPTION_RE) ||
            matchesControlPattern(b, REJECT_BTN_RE) ||
            matchesControlPattern(b, SUBMIT_BTN_RE),
          win,
          { composerEl, allowDisabledPartner: true }
        )
      ) {
        return { state: 'alert', reason: 'approval-options', trigger: describeTrigger(ctrl) };
      }

      // 1c. Antigravity 2.38+ docked decision/approval footer ("Skip" + "Submit ↵" pair)
      if (
        matchesControlPattern(ctrl, SKIP_BTN_RE) &&
        hasPairedControl(ctrl, (b) => matchesControlPattern(b, SUBMIT_BTN_RE), win, {
          composerEl,
          allowDisabledPartner: true
        })
      ) {
        return { state: 'alert', reason: 'approval-decision', trigger: describeTrigger(ctrl) };
      }
    }
  }

  // 2. ANALYZING — Active Stop/Cancel generation button, aria-busy/progressbar, or sustained conversation stream
  const workScopes = [];
  if (composerEl) workScopes.push(composerEl);
  if (mainEl && mainEl !== composerEl) workScopes.push(mainEl);

  for (const scope of workScopes) {
    const busyNodes = querySafeAll(scope, '[aria-busy="true"], [role="progressbar"]');
    for (const node of busyNodes) {
      if (!isOwnedElement(node) && isEffectivelyVisible(node, win)) {
        return { state: 'analyzing', reason: 'busy-indicator', trigger: describeTrigger(node) };
      }
    }

    const btns = querySafeAll(scope, 'button, [role="button"]');
    for (const btn of btns) {
      if (isOwnedElement(btn) || isButtonDisabled(btn) || !isEffectivelyVisible(btn, win)) continue;
      const testid = typeof btn.getAttribute === 'function' ? btn.getAttribute('data-testid') || '' : '';
      const aria = typeof btn.getAttribute === 'function' ? (btn.getAttribute('aria-label') || '').trim() : '';
      const title = typeof btn.getAttribute === 'function' ? (btn.getAttribute('title') || '').trim() : '';
      const txt = (btn.textContent || '').trim();
      if (
        STOP_BTN_RE.test(txt) ||
        STOP_BTN_RE.test(aria) ||
        STOP_BTN_RE.test(title) ||
        (testid && STOP_ATTR_RE.test(testid)) ||
        (scope === composerEl && STOP_ATTR_RE.test(getControlLabel(btn)))
      ) {
        return { state: 'analyzing', reason: 'stop-control', trigger: describeTrigger(btn) };
      }
    }
  }

  if (streamActive) {
    return { state: 'analyzing', reason: 'workspace-stream', trigger: 'stream' };
  }

  // 3. IDLE — Calm standby
  return { state: 'idle', reason: 'standby', trigger: '' };
}

export function createSchorlMonitor(doc, options = {}) {
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const audio = options.audio || null;
  const getLandmarks = typeof options.getLandmarks === 'function' ? options.getLandmarks : () => ({});
  const getThemeMode = typeof options.getThemeMode === 'function' ? options.getThemeMode : () => 'dark';
  const pollMs = typeof options.pollMs === 'number' ? options.pollMs : 750;
  const exitDebounceMs = typeof options.exitDebounceMs === 'number' ? options.exitDebounceMs : 800;

  let disposed = false;
  let paused = Boolean(options.paused);
  let manualOverride = null; // null = auto | 'idle' | 'analyzing' | 'alert'
  let currentState = 'idle';
  let currentReason = 'standby';
  let currentTrigger = '';
  let popoverOpen = false;
  let exitTimer = null;
  let pollTimer = null;
  const linkedSidecars = new Set(); // WindowProxy refs from MCP sidecar iframes (supports nested/shadow frames)

  // Sustained stream detector: requires >= 2 mutations spaced >= 180ms apart within 2.0s
  // so a single conversation-switch DOM swap does not falsely trigger `analyzing`.
  let firstStreamTick = 0;
  let lastStreamTick = 0;
  let streamTicks = 0;

  function el(tag, props = {}, children = []) {
    const node = doc.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k === 'type') {
        node.type = v;
        node.setAttribute('type', v);
      } else if (v !== undefined && v !== null) {
        node.setAttribute(k, String(v));
      }
    }
    for (const child of children) {
      if (child) node.appendChild(child);
    }
    return node;
  }

  const gemEl = el('span', { className: 'mbcc-schorl-pill-gem', 'aria-hidden': 'true' });
  const stateTextEl = el('span', {
    className: 'mbcc-schorl-pill-state',
    'data-role': 'schorl-state-text',
    textContent: SCHORL_MODES.idle.label
  });
  const tagEl = el('span', { className: 'mbcc-schorl-pill-tag', textContent: 'S-017' });

  const pillBtn = el(
    'button',
    {
      type: 'button',
      className: 'mbcc-schorl-pill',
      'data-mbcc-owned': 'true',
      'data-role': 'schorl-pill',
      'data-schorl-state': 'idle',
      'aria-expanded': 'false',
      title: '黑石英协同状态（点击查看详情 / 切换模式）'
    },
    [
      gemEl,
      el('span', { className: 'mbcc-schorl-pill-kicker', textContent: 'SCHORL' }),
      stateTextEl,
      tagEl
    ]
  );

  const popCoreEl = el('span', {
    className: 'mbcc-schorl-pop-core',
    'data-role': 'schorl-core-code',
    textContent: SCHORL_MODES.idle.coreCode
  });
  const popSourceEl = el('span', {
    className: 'mbcc-schorl-pop-source',
    'data-role': 'schorl-source',
    textContent: '自动感知 · 待机中'
  });

  const modeChoices = [
    { key: 'auto', label: '自动感知' },
    { key: 'idle', label: '静默' },
    { key: 'analyzing', label: '分析' },
    { key: 'alert', label: '警戒' }
  ];
  const modeButtons = modeChoices.map((choice) =>
    el('button', {
      type: 'button',
      className: 'mbcc-schorl-mode-btn',
      'data-schorl-choice': choice.key,
      textContent: choice.label
    })
  );

  const popover = el(
    'div',
    {
      className: 'mbcc-schorl-popover mbcc-hidden',
      'data-mbcc-owned': 'true',
      'data-role': 'schorl-popover',
      'data-schorl-state': 'idle'
    },
    [
      el('div', { className: 'mbcc-schorl-pop-head' }, [
        el('span', { className: 'mbcc-schorl-pop-title', textContent: 'PARADEISOS TECH // 黑石英' }),
        popCoreEl
      ]),
      el('p', {
        className: 'mbcc-schorl-pop-quote',
        textContent: '“我没什么特异能力，也不擅长战斗，只能靠这个小小的黑三角保护自己——当然，它以后也会保护你。”'
      }),
      el('div', { className: 'mbcc-schorl-pop-meta' }, [
        el('span', { textContent: '侵蚀检定：M值混乱' }),
        el('span', { className: 'mbcc-schorl-pop-crimson', textContent: '无需施加枷锁' })
      ]),
      el('div', { className: 'mbcc-schorl-pop-foot' }, [
        popSourceEl,
        el('div', { className: 'mbcc-schorl-mode-group' }, modeButtons)
      ])
    ]
  );

  if (doc.body) {
    doc.body.appendChild(pillBtn);
    doc.body.appendChild(popover);
  }

  function formatSourceLabel() {
    if (manualOverride) {
      return `手动锁定 · ${SCHORL_MODES[manualOverride]?.label.split(' ')[0] || manualOverride}`;
    }
    const suffix = currentReason && currentReason !== 'standby' ? ` (${currentReason})` : '';
    if (currentState === 'alert') return `自动感知 · 待裁定/告警${suffix}`;
    if (currentState === 'analyzing') return `自动感知 · 分析推演中${suffix}`;
    return '自动感知 · 待机中';
  }

  function renderUI() {
    const info = SCHORL_MODES[currentState] || SCHORL_MODES.idle;
    pillBtn.setAttribute('data-schorl-state', info.key);
    pillBtn.setAttribute('aria-expanded', popoverOpen ? 'true' : 'false');
    popover.setAttribute('data-schorl-state', info.key);
    stateTextEl.textContent = info.label;
    popCoreEl.textContent = info.coreCode;
    popSourceEl.textContent = formatSourceLabel();
    if (currentTrigger) popSourceEl.setAttribute('title', `触发源: ${currentTrigger}`);
    else popSourceEl.removeAttribute('title');

    const activeChoice = manualOverride || 'auto';
    for (const btn of modeButtons) {
      const isActive = btn.getAttribute('data-schorl-choice') === activeChoice;
      btn.setAttribute('data-active', isActive ? 'true' : 'false');
    }
  }

  function clearExitTimer() {
    if (exitTimer) {
      clearTimeout(exitTimer);
      exitTimer = null;
    }
  }

  function buildSyncPayload(requestAck = false) {
    const rawTheme = getThemeMode();
    return {
      type: 'mbcc-shalom:schorl-sync',
      schorlState: currentState,
      mode: manualOverride ? 'manual' : 'auto',
      themeMode: rawTheme === 'light' ? 'light' : 'dark',
      reason: currentReason,
      requestAck: Boolean(requestAck)
    };
  }

  function postToFrameWindow(targetWin, payload) {
    if (!targetWin || targetWin === win || typeof targetWin.postMessage !== 'function') return false;
    try {
      if (targetWin.closed) return false;
      targetWin.postMessage(payload, '*');
      return true;
    } catch {
      return false;
    }
  }

  function collectIframeWindows(rootNode, targetSet, depth = 0) {
    if (!rootNode || depth > 3) return;
    if (typeof rootNode.querySelectorAll === 'function') {
      let frames = [];
      try {
        frames = [...rootNode.querySelectorAll('iframe')];
      } catch {
        frames = [];
      }
      for (const frame of frames) {
        if (frame && frame.contentWindow && frame.contentWindow !== win) {
          targetSet.add(frame.contentWindow);
        }
      }
      // Also check open shadow roots on custom elements if present
      let allNodes = [];
      try {
        allNodes = [...rootNode.querySelectorAll('*')];
      } catch {
        allNodes = [];
      }
      for (const node of allNodes) {
        if (node && node.shadowRoot) {
          collectIframeWindows(node.shadowRoot, targetSet, depth + 1);
        }
      }
    }
  }

  function broadcastSchorlState({ requestAck = false, onlyTarget = null } = {}) {
    if (disposed || paused) return;
    const payload = buildSyncPayload(requestAck);
    if (onlyTarget) {
      if (!postToFrameWindow(onlyTarget, payload)) {
        linkedSidecars.delete(onlyTarget);
      }
      return;
    }
    const targets = new Set();
    for (const w of [...linkedSidecars]) {
      try {
        if (!w || w.closed) {
          linkedSidecars.delete(w);
          continue;
        }
      } catch {
        linkedSidecars.delete(w);
        continue;
      }
      targets.add(w);
    }
    collectIframeWindows(doc, targets);
    for (const targetWin of targets) {
      if (!postToFrameWindow(targetWin, payload)) {
        linkedSidecars.delete(targetWin);
      }
    }
  }

  function applyState(nextState, reason = 'auto', { immediate = false, trigger = '' } = {}) {
    if (!SCHORL_MODES[nextState]) return;
    if (nextState === currentState) {
      currentReason = reason;
      currentTrigger = trigger;
      clearExitTimer();
      renderUI();
      return;
    }

    const rank = { idle: 0, analyzing: 1, alert: 2 };
    const isDowngrade = rank[nextState] < rank[currentState];
    if (isDowngrade && !immediate && exitDebounceMs > 0) {
      if (!exitTimer) {
        exitTimer = setTimeout(() => {
          exitTimer = null;
          if (!disposed) evaluate({ immediate: true });
        }, exitDebounceMs);
      }
      return;
    }

    clearExitTimer();
    const prev = currentState;
    currentState = nextState;
    currentReason = reason;
    currentTrigger = trigger;
    renderUI();
    broadcastSchorlState();
    if (audio && !paused && prev !== 'alert' && nextState === 'alert') {
      audio.playTone('alert');
    }
  }

  function isStreamActive(now) {
    if (streamTicks < 2) return false;
    return now - lastStreamTick < 1800;
  }

  function evaluate({ immediate = false } = {}) {
    if (disposed || paused) return currentState;
    if (manualOverride) {
      applyState(manualOverride, 'manual', { immediate: true });
      return currentState;
    }
    const now = Date.now();
    if (now - lastStreamTick >= 2200) {
      streamTicks = 0;
      firstStreamTick = 0;
    }
    const { mainCanvas, composer } = getLandmarks() || {};
    const detected = detectWorkspaceActivity(doc, {
      mainEl: mainCanvas || null,
      composerEl: composer || null,
      streamActive: isStreamActive(now)
    });
    applyState(detected.state, detected.reason, { immediate, trigger: detected.trigger || '' });
    return currentState;
  }

  function notifyWorkspaceStream() {
    if (disposed || paused || manualOverride) return;
    const now = Date.now();
    if (now - lastStreamTick > 2200) {
      firstStreamTick = now;
      lastStreamTick = now;
      streamTicks = 1;
      return;
    }
    if (now - firstStreamTick >= 180) {
      streamTicks += 1;
      lastStreamTick = now;
      if (streamTicks >= 2 && currentState === 'idle') {
        evaluate({ immediate: true });
      }
    }
  }

  function setManualMode(choice) {
    if (choice === 'auto' || !choice) {
      manualOverride = null;
      evaluate({ immediate: true });
      broadcastSchorlState();
    } else if (SCHORL_MODES[choice]) {
      manualOverride = choice;
      applyState(choice, 'manual', { immediate: true });
      broadcastSchorlState();
    }
  }

  function closePopover() {
    if (!popoverOpen) return;
    popoverOpen = false;
    popover.classList.add('mbcc-hidden');
    renderUI();
  }

  const onPillClick = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    popoverOpen = !popoverOpen;
    popover.classList.toggle('mbcc-hidden', !popoverOpen);
    if (audio) audio.playTone('tick');
    renderUI();
  };

  const onPopoverClick = (e) => {
    if (e && typeof e.stopPropagation === 'function') e.stopPropagation();
    const btn = e?.target && typeof e.target.closest === 'function' ? e.target.closest('[data-schorl-choice]') : null;
    if (!btn) return;
    const choice = btn.getAttribute('data-schorl-choice');
    setManualMode(choice);
    if (audio) audio.playTone('tick');
  };

  const onDocClick = (e) => {
    if (!popoverOpen) return;
    const target = e?.target;
    if (target && (pillBtn.contains(target) || popover.contains(target))) return;
    closePopover();
  };

  const onKeyDown = (e) => {
    if (e && e.key === 'Escape' && popoverOpen) {
      closePopover();
    }
  };

  const onWindowMessage = (e) => {
    if (disposed) return;
    const data = e?.data;
    if (!data || typeof data !== 'object') return;
    const srcWin = e?.source && e.source !== win ? e.source : null;

    if (data.type === 'mbcc-shalom:sidecar-ready') {
      if (srcWin) linkedSidecars.add(srcWin);
      broadcastSchorlState({ requestAck: false, onlyTarget: srcWin || null });
      return;
    }

    if (data.type === 'mbcc-shalom:schorl-state') {
      if (srcWin) linkedSidecars.add(srcWin);
      if (data.mode === 'auto') {
        setManualMode('auto');
      } else if (typeof data.schorlState === 'string' && SCHORL_MODES[data.schorlState]) {
        setManualMode(data.schorlState);
      }
    }
  };

  pillBtn.addEventListener('click', onPillClick);
  popover.addEventListener('click', onPopoverClick);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('click', onDocClick);
    doc.addEventListener('keydown', onKeyDown);
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('message', onWindowMessage);
  }

  if (pollMs > 0) {
    pollTimer = setInterval(() => {
      if (!disposed && !paused && !doc.hidden) {
        evaluate();
      }
    }, pollMs);
    if (pollTimer && typeof pollTimer.unref === 'function') {
      pollTimer.unref();
    }
  }

  renderUI();
  broadcastSchorlState({ requestAck: true });

  return {
    pillElement: pillBtn,
    popoverElement: popover,
    evaluate,
    notifyWorkspaceStream,
    setManualMode,
    broadcastSchorlState,
    getState: () => ({
      state: currentState,
      reason: currentReason,
      trigger: currentTrigger,
      mode: manualOverride ? 'manual' : 'auto',
      manualOverride,
      linkedSidecarCount: linkedSidecars.size
    }),
    setPaused(nextPaused) {
      paused = Boolean(nextPaused);
      if (paused) {
        clearExitTimer();
        closePopover();
      } else {
        evaluate({ immediate: true });
        broadcastSchorlState({ requestAck: true });
      }
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      clearExitTimer();
      linkedSidecars.clear();
      if (pollTimer) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      pillBtn.removeEventListener('click', onPillClick);
      popover.removeEventListener('click', onPopoverClick);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('click', onDocClick);
        doc.removeEventListener('keydown', onKeyDown);
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('message', onWindowMessage);
      }
      if (pillBtn.parentNode) pillBtn.parentNode.removeChild(pillBtn);
      if (popover.parentNode) popover.parentNode.removeChild(popover);
    }
  };
}
