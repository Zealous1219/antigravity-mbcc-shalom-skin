/**
 * Fixed 3-Track Shalom Original Voice Engine (MBCC-S-017)
 *
 * Strictly locked to 3 bundled `.m4a` tracks (NO directory scanning, NO uploader, NO TTS fallback):
 * - `boot`:     Special Attention (6.59s) — played during V2 Boot Act 5
 * - `shutdown`: Final Freedom    (11.17s) — played during V2 Shutdown blossom dissolve
 * - `idle`:     Idle Hum         (17.45s) — manually toggled on Standby MBCC Crest Seal Card or Deck
 *
 * Guarantees:
 * - Independent per-slot on/off toggles persisted safely to `localStorage`
 * - Single-track mutual exclusion (starting a track cleanly stops any active track)
 * - Dual-path CSP resilience: primary `HTMLAudioElement` (`new Audio(dataUri)`) with automatic
 *   `AudioContext.decodeAudioData` fallback if host Electron CSP blocks `data:` media-src
 * - Zero-leak `dispose()` teardown
 */

export const FIXED_VOICE_SLOTS = Object.freeze(['boot', 'shutdown', 'idle']);

export const FIXED_VOICE_META = Object.freeze({
  boot: Object.freeze({
    slot: 'boot',
    title: '开机原声',
    subtitle: 'Special Attention · 6.6s',
    tag: 'S-017 VOICE // SPECIAL ATTENTION',
    durationSec: 6.59,
    volume: 0.9
  }),
  shutdown: Object.freeze({
    slot: 'shutdown',
    title: '关机原声',
    subtitle: 'Final Freedom · 11.2s',
    tag: 'S-017 VOICE // FINAL FREEDOM',
    durationSec: 11.17,
    volume: 0.9
  }),
  idle: Object.freeze({
    slot: 'idle',
    title: '待机互动',
    subtitle: 'Idle Hum · 17.5s',
    tag: 'S-017 VOICE // IDLE HUM',
    durationSec: 17.45,
    volume: 0.78
  })
});

export const VOICE_PREFS_STORAGE_KEY = 'mbcc_v2_voice_prefs_v1';

function voiceDataUriToArrayBuffer(dataUri, win) {
  if (typeof dataUri !== 'string') return null;
  const commaIdx = dataUri.indexOf(',');
  if (commaIdx < 0) return null;
  const b64 = dataUri.slice(commaIdx + 1);
  if (win && typeof win.atob === 'function') {
    const bin = win.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }
  return null;
}

function readPersistedVoicePrefs(win, defaults) {
  const base = {
    boot: defaults?.boot !== false,
    shutdown: defaults?.shutdown !== false,
    idle: defaults?.idle !== false
  };
  try {
    if (win && win.localStorage && typeof win.localStorage.getItem === 'function') {
      const raw = win.localStorage.getItem(VOICE_PREFS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.boot === 'boolean') base.boot = parsed.boot;
          if (typeof parsed.shutdown === 'boolean') base.shutdown = parsed.shutdown;
          if (typeof parsed.idle === 'boolean') base.idle = parsed.idle;
        }
      }
    }
  } catch {
    // Ignore storage quota/sandbox errors
  }
  return base;
}

function writePersistedVoicePrefs(win, prefs) {
  try {
    if (win && win.localStorage && typeof win.localStorage.setItem === 'function') {
      win.localStorage.setItem(VOICE_PREFS_STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Ignore storage errors
  }
}

export function createVoiceEngine(win = typeof window !== 'undefined' ? window : null, options = {}) {
  let uris = {
    boot: options.uris?.boot || null,
    shutdown: options.uris?.shutdown || null,
    idle: options.uris?.idle || null
  };
  const prefs = readPersistedVoicePrefs(win, options.initialPrefs || {});
  const listeners = new Set();

  let activeAudioEl = null;
  let activeBufferSource = null;
  let activeVoiceSlot = null;
  let playToken = 0;
  let decodeCtx = null;
  const decodedCache = new Map(); // slot -> AudioBuffer
  let disposed = false;

  function emitChange() {
    if (disposed) return;
    const snap = getState();
    for (const fn of [...listeners]) {
      try {
        fn(snap);
      } catch {
        // Isolate subscriber errors
      }
    }
  }

  function getState() {
    return {
      prefs: { ...prefs },
      activeSlot: activeVoiceSlot,
      loadedTracks: {
        boot: Boolean(uris.boot),
        shutdown: Boolean(uris.shutdown),
        idle: Boolean(uris.idle)
      }
    };
  }

  function clearActivePlayback() {
    if (activeAudioEl) {
      try {
        activeAudioEl.onended = null;
        activeAudioEl.onerror = null;
        if (typeof activeAudioEl.pause === 'function') activeAudioEl.pause();
        activeAudioEl.currentTime = 0;
      } catch {
        // Ignore
      }
      activeAudioEl = null;
    }
    if (activeBufferSource) {
      try {
        activeBufferSource.onended = null;
        if (typeof activeBufferSource.stop === 'function') activeBufferSource.stop();
        if (typeof activeBufferSource.disconnect === 'function') activeBufferSource.disconnect();
      } catch {
        // Ignore
      }
      activeBufferSource = null;
    }
  }

  function stop(onlySlot = null) {
    if (onlySlot && activeVoiceSlot !== onlySlot) return false;
    const hadActive = Boolean(activeAudioEl || activeBufferSource || activeVoiceSlot);
    playToken += 1;
    clearActivePlayback();
    activeVoiceSlot = null;
    if (hadActive) emitChange();
    return hadActive;
  }

  function ensureDecodeContext() {
    if (!win || disposed) return null;
    const Ctx = win.AudioContext || win.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!decodeCtx) decodeCtx = new Ctx();
      return decodeCtx;
    } catch {
      return null;
    }
  }

  function playViaWebAudioFallback(slot, uri, token, { onDone, onBlocked }) {
    const ctx = ensureDecodeContext();
    if (!ctx || typeof ctx.decodeAudioData !== 'function') {
      if (token === playToken) {
        activeVoiceSlot = null;
        emitChange();
      }
      if (typeof onBlocked === 'function') onBlocked();
      return false;
    }

    const startWithBuffer = (audioBuffer) => {
      if (disposed || token !== playToken || !audioBuffer) return;
      try {
        const src = ctx.createBufferSource();
        src.buffer = audioBuffer;
        const gain = ctx.createGain();
        const vol = FIXED_VOICE_META[slot]?.volume ?? 0.9;
        if (gain.gain && typeof gain.gain.setValueAtTime === 'function') {
          gain.gain.setValueAtTime(vol, ctx.currentTime || 0);
        } else if (gain.gain) {
          gain.gain.value = vol;
        }
        src.connect(gain);
        gain.connect(ctx.destination);
        activeBufferSource = src;
        activeVoiceSlot = slot;
        emitChange();

        let doneCalled = false;
        const complete = () => {
          if (doneCalled) return;
          doneCalled = true;
          if (activeBufferSource === src) {
            activeBufferSource = null;
            if (token === playToken) activeVoiceSlot = null;
            emitChange();
          }
          if (token === playToken && typeof onDone === 'function') onDone();
        };
        src.onended = complete;
        src.start(0);
      } catch {
        if (token === playToken) {
          activeVoiceSlot = null;
          emitChange();
        }
        if (typeof onBlocked === 'function') onBlocked();
      }
    };

    const runDecodeAndPlay = () => {
      if (disposed || token !== playToken) return;
      if (ctx.state === 'suspended') {
        activeVoiceSlot = null;
        emitChange();
        if (typeof onBlocked === 'function') onBlocked();
        return;
      }
      const cached = decodedCache.get(slot);
      if (cached) {
        startWithBuffer(cached);
        return;
      }
      const ab = voiceDataUriToArrayBuffer(uri, win);
      if (!ab) {
        activeVoiceSlot = null;
        emitChange();
        if (typeof onBlocked === 'function') onBlocked();
        return;
      }
      Promise.resolve()
        .then(() => ctx.decodeAudioData(ab.slice(0)))
        .then((buf) => {
          if (disposed || token !== playToken) return;
          decodedCache.set(slot, buf);
          startWithBuffer(buf);
        })
        .catch(() => {
          if (token === playToken) {
            activeVoiceSlot = null;
            emitChange();
          }
          if (typeof onBlocked === 'function') onBlocked();
        });
    };

    if (ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      Promise.resolve(ctx.resume())
        .then(runDecodeAndPlay)
        .catch(() => {
          if (token === playToken) {
            activeVoiceSlot = null;
            emitChange();
          }
          if (typeof onBlocked === 'function') onBlocked();
        });
    } else {
      runDecodeAndPlay();
    }
    return true;
  }

  function play(slot, { force = false, onDone = null, onBlocked = null } = {}) {
    if (disposed || !FIXED_VOICE_META[slot]) return false;
    const uri = uris[slot];
    if (!uri) return false;
    if (!force && !prefs[slot]) return false;

    stop();
    const token = ++playToken;
    const AudioCtor = win && typeof win.Audio === 'function' ? win.Audio : null;

    if (!AudioCtor) {
      activeVoiceSlot = slot;
      emitChange();
      return playViaWebAudioFallback(slot, uri, token, { onDone, onBlocked });
    }

    let audioEl;
    try {
      audioEl = new AudioCtor(uri);
    } catch {
      activeVoiceSlot = slot;
      emitChange();
      return playViaWebAudioFallback(slot, uri, token, { onDone, onBlocked });
    }

    audioEl.volume = FIXED_VOICE_META[slot].volume;
    activeAudioEl = audioEl;
    activeVoiceSlot = slot;
    emitChange();

    let settled = false;
    const finish = (cb) => {
      if (settled) return;
      settled = true;
      if (activeAudioEl === audioEl) {
        activeAudioEl = null;
        if (token === playToken) activeVoiceSlot = null;
        emitChange();
      }
      if (token === playToken && typeof cb === 'function') cb();
    };

    const tryFallbackOrFail = () => {
      if (settled || disposed || token !== playToken) return;
      settled = true;
      if (activeAudioEl === audioEl) {
        try {
          audioEl.onended = null;
          audioEl.onerror = null;
        } catch {
          // Ignore
        }
        activeAudioEl = null;
      }
      playViaWebAudioFallback(slot, uri, token, { onDone, onBlocked });
    };

    audioEl.onended = () => finish(onDone);
    audioEl.onerror = () => tryFallbackOrFail();

    let playResult;
    try {
      playResult = typeof audioEl.play === 'function' ? audioEl.play() : null;
    } catch (err) {
      if (err && err.name === 'NotAllowedError') {
        finish(onBlocked);
      } else {
        tryFallbackOrFail();
      }
      return true;
    }

    if (playResult && typeof playResult.catch === 'function') {
      playResult.catch((err) => {
        if (disposed || token !== playToken) return;
        if (err && err.name === 'NotAllowedError') {
          finish(onBlocked);
        } else {
          tryFallbackOrFail();
        }
      });
    }

    return true;
  }

  function setSlotEnabled(slot, enabled, { persist = true } = {}) {
    if (!FIXED_VOICE_META[slot]) return false;
    const next = Boolean(enabled);
    prefs[slot] = next;
    if (!next) stop(slot);
    if (persist) writePersistedVoicePrefs(win, prefs);
    emitChange();
    return next;
  }

  function toggleSlot(slot) {
    if (!FIXED_VOICE_META[slot]) return false;
    return setSlotEnabled(slot, !prefs[slot], { persist: true });
  }

  function applyConfigPrefs(partial = {}) {
    let changed = false;
    const map = [
      ['voiceBoot', 'boot'],
      ['voiceShutdown', 'shutdown'],
      ['voiceIdle', 'idle']
    ];
    for (const [cfgKey, slot] of map) {
      if (typeof partial[cfgKey] === 'boolean' && prefs[slot] !== partial[cfgKey]) {
        prefs[slot] = partial[cfgKey];
        if (!prefs[slot]) stop(slot);
        changed = true;
      }
    }
    if (changed) {
      writePersistedVoicePrefs(win, prefs);
      emitChange();
    }
    return changed;
  }

  function toggleIdle() {
    if (disposed) return false;
    if (activeVoiceSlot === 'idle') {
      stop('idle');
      return false;
    }
    if (!prefs.idle) return false;
    return play('idle');
  }

  function preview(slot) {
    if (disposed || !FIXED_VOICE_META[slot]) return false;
    if (activeVoiceSlot === slot) {
      stop(slot);
      return false;
    }
    return play(slot, { force: true });
  }

  function updateUris(nextUris = {}) {
    if (!nextUris || typeof nextUris !== 'object') return false;
    let changed = false;
    for (const slot of FIXED_VOICE_SLOTS) {
      if (nextUris[slot] !== undefined && nextUris[slot] !== uris[slot]) {
        uris[slot] = nextUris[slot];
        decodedCache.delete(slot);
        changed = true;
      }
    }
    if (changed) emitChange();
    return changed;
  }

  function subscribe(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    playToken += 1;
    clearActivePlayback();
    activeVoiceSlot = null;
    listeners.clear();
    decodedCache.clear();
    if (decodeCtx && typeof decodeCtx.close === 'function') {
      try {
        decodeCtx.close().catch(() => {});
      } catch {
        // Ignore
      }
    }
    decodeCtx = null;
  }

  return {
    play,
    stop,
    toggleIdle,
    preview,
    setSlotEnabled,
    toggleSlot,
    applyConfigPrefs,
    updateUris,
    subscribe,
    getPrefs: () => ({ ...prefs }),
    isSlotEnabled: (slot) => Boolean(prefs[slot]),
    hasTrack: (slot) => Boolean(uris[slot]),
    getActiveSlot: () => activeVoiceSlot,
    getState,
    dispose
  };
}
