/**
 * Zero-Asset Web Audio Synthesizer for MBCC × Shalom Console
 * - Tactile UI micro-feedback (`tick`, `alert`, `boot`, `shutdown`)
 * - Optional nocturnal vinyl chord drone (`《夜华如昼》` ambient mood)
 * - Gesture-safe (never throws in headless or autoplay-blocked environments)
 * - Full `dispose()` teardown
 */

export function createAudioSynth(win = typeof window !== 'undefined' ? window : null) {
  let audioCtx = null;
  let enabled = true;
  let vinylPlaying = false;
  let vinylTimer = null;
  let chordStep = 0;

  // Nocturnal minor-9th progression (soft velvet tone)
  const CHORD_FREQS = [220.0, 261.63, 329.63, 392.0, 293.66, 246.94];

  function ensureCtx() {
    if (!win) return null;
    const Ctx = win.AudioContext || win.webkitAudioContext;
    if (!Ctx) return null;
    try {
      if (!audioCtx) audioCtx = new Ctx();
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playTone(kind = 'tick') {
    if (!enabled) return;
    const ctx = ensureCtx();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);

      if (kind === 'alert') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(310, now + 0.18);
        gain.gain.setValueAtTime(0.055, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
        osc.start(now);
        osc.stop(now + 0.24);
      } else if (kind === 'boot') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(329.63, now);
        osc.frequency.exponentialRampToValueAtTime(493.88, now + 0.28);
        gain.gain.setValueAtTime(0.04, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.36);
      } else if (kind === 'shutdown') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.exponentialRampToValueAtTime(220, now + 0.42);
        gain.gain.setValueAtTime(0.038, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.46);
        osc.start(now);
        osc.stop(now + 0.48);
      } else {
        // Subtle crystal tick
        osc.type = 'sine';
        osc.frequency.setValueAtTime(760, now);
        osc.frequency.exponentialRampToValueAtTime(540, now + 0.045);
        gain.gain.setValueAtTime(0.025, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);
        osc.start(now);
        osc.stop(now + 0.06);
      }
    } catch {
      // Ignore audio errors silently
    }
  }

  function playChord(kind = 'boot') {
    if (!enabled) return;
    const ctx = ensureCtx();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const now = ctx.currentTime;
      const notes =
        kind === 'ignite'
          ? [196, 293.66, 392, 587.33]
          : kind === 'sleep'
            ? [493.88, 392.0, 329.63, 246.94]
            : kind === 'pass'
              ? [329.63, 440, 523.25]
              : [440, 554.37];

      const stepGap = kind === 'sleep' ? 0.14 : 0.055;
      const peak = kind === 'sleep' ? 0.022 : kind === 'ignite' ? 0.024 : 0.018;
      const dur = kind === 'sleep' ? 2.4 : kind === 'ignite' ? 1.3 : 0.55;

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        const t0 = now + idx * stepGap;
        osc.frequency.setValueAtTime(freq, t0);
        gain.gain.setValueAtTime(0.0001, t0);
        gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      });
    } catch {
      // Ignore audio errors silently
    }
  }

  function playVinylNote() {
    const ctx = ensureCtx();
    if (!ctx || ctx.state === 'suspended') return;
    try {
      const now = ctx.currentTime;
      const freq = CHORD_FREQS[chordStep % CHORD_FREQS.length];
      chordStep += 1;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.018, now + 0.45);
      gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.1);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 2.2);
    } catch {
      // Ignore
    }
  }

  function setVinyl(on) {
    const next = Boolean(on);
    if (next === vinylPlaying) return vinylPlaying;
    vinylPlaying = next;
    if (vinylTimer) {
      clearInterval(vinylTimer);
      vinylTimer = null;
    }
    if (vinylPlaying) {
      playVinylNote();
      vinylTimer = setInterval(playVinylNote, 1800);
    }
    return vinylPlaying;
  }

  function toggleVinyl() {
    return setVinyl(!vinylPlaying);
  }

  function setEnabled(v) {
    enabled = Boolean(v);
    if (!enabled) setVinyl(false);
  }

  function dispose() {
    setVinyl(false);
    if (audioCtx && typeof audioCtx.close === 'function') {
      try {
        audioCtx.close().catch(() => {});
      } catch {
        // Ignore
      }
    }
    audioCtx = null;
  }

  return {
    playTone,
    playChord,
    setVinyl,
    toggleVinyl,
    isVinylPlaying: () => vinylPlaying,
    setEnabled,
    isEnabled: () => enabled,
    dispose
  };
}
