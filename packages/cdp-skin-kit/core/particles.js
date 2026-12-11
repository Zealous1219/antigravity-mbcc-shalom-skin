/**
 * Lightweight HiDPI Ambient Particle Engine (blossom | plum | snow | off)
 * - Draws Shalom's white 4-petal crystal flower, smoky plum dust, or quiet snow
 * - Automatically pauses on `document.hidden`, `window.blur`, `paused`, or `prefers-reduced-motion`
 * - Zero leaks on `dispose()`
 */

export function drawFourPetalFlower(ctx, x, y, size, rot, tiltScale, alpha, centerTone) {
  if (!ctx || alpha <= 0.01 || size <= 0.5) return;
  const clampedA = Math.min(1, alpha);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, tiltScale);

  for (let p = 0; p < 4; p++) {
    ctx.save();
    ctx.rotate((p * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(size * 0.36, -size * 0.38, 0, -size);
    ctx.quadraticCurveTo(-size * 0.36, -size * 0.38, 0, 0);
    ctx.closePath();
    if (typeof ctx.createLinearGradient === 'function') {
      const pGrad = ctx.createLinearGradient(0, 0, 0, -size);
      pGrad.addColorStop(0, `rgba(242, 232, 240, ${clampedA * 0.94})`);
      pGrad.addColorStop(1, `rgba(255, 253, 255, ${clampedA})`);
      ctx.fillStyle = pGrad;
    } else {
      ctx.fillStyle = `rgba(246, 242, 248, ${clampedA * 0.94})`;
    }
    ctx.fill();
    ctx.strokeStyle = `rgba(225, 206, 224, ${clampedA * 0.65})`;
    ctx.lineWidth = 0.6;
    ctx.stroke();
    ctx.restore();
  }
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.0, size * 0.14), 0, Math.PI * 2);
  ctx.fillStyle = centerTone || '#9e1d33';
  ctx.fill();
  ctx.restore();
}

export function createAmbientParticles(doc, options = {}) {
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  let mode = options.particleMode || 'blossom';
  let themeMode = options.themeMode || 'dark';
  let paused = Boolean(options.paused);
  let disposed = false;
  let rafId = null;
  let windowFocused = true;

  const prefersReducedMotion = Boolean(
    win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches
  );

  const canvas = doc.createElement('canvas');
  canvas.className = 'mbcc-ambient-canvas';
  canvas.setAttribute('data-mbcc-owned', 'true');
  canvas.setAttribute('aria-hidden', 'true');
  if (doc.body) {
    doc.body.appendChild(canvas);
  }

  const initW = (win && win.innerWidth) || 1280;
  const initH = (win && win.innerHeight) || 800;

  const points = Array.from({ length: 22 }, () => ({
    x: Math.random() * initW,
    y: Math.random() * initH,
    s: 2.8 + Math.random() * 4.2,
    vy: 0.24 + Math.random() * 0.4,
    a: Math.random() * Math.PI * 2
  }));

  function shouldAnimate() {
    if (disposed || paused || mode === 'off' || prefersReducedMotion) return false;
    if (doc.hidden || !windowFocused) return false;
    return true;
  }

  function clearCanvas() {
    if (typeof canvas.getContext !== 'function') return;
    const ctx = canvas.getContext('2d');
    if (ctx && typeof ctx.clearRect === 'function') {
      ctx.clearRect(0, 0, canvas.width || initW, canvas.height || initH);
    }
  }

  function tick() {
    if (!shouldAnimate()) {
      rafId = null;
      return;
    }
    if (typeof canvas.getContext === 'function') {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const dpr = Math.min((win && win.devicePixelRatio) || 1, 2);
        const w = (win && win.innerWidth) || initW;
        const h = (win && win.innerHeight) || initH;
        const targetW = Math.floor(w * dpr);
        const targetH = Math.floor(h * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const isLight = themeMode === 'light';
        for (const p of points) {
          p.a += 0.014;
          p.y += p.vy;
          p.x += Math.sin(p.a) * 0.42;
          if (p.y > h + 16) {
            p.y = -16;
            p.x = Math.random() * w;
          }

          if (mode === 'blossom') {
            drawFourPetalFlower(
              ctx,
              p.x,
              p.y,
              p.s * 1.15,
              p.a,
              0.52 + 0.48 * Math.abs(Math.cos(p.a)),
              isLight ? 0.34 : 0.26,
              isLight ? '#8e1e2e' : '#8c5876'
            );
          } else if (mode === 'plum') {
            ctx.fillStyle = isLight ? 'rgba(109, 58, 88, 0.22)' : 'rgba(185, 154, 175, 0.24)';
            ctx.fillRect(p.x, p.y, p.s * 0.45, p.s * 0.45);
          } else if (mode === 'snow') {
            ctx.fillStyle = isLight ? 'rgba(25, 20, 26, 0.20)' : 'rgba(239, 234, 240, 0.32)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.s * 0.42, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }
    if (win && typeof win.requestAnimationFrame === 'function') {
      rafId = win.requestAnimationFrame(tick);
    }
  }

  function syncLoop() {
    if (shouldAnimate()) {
      if (!rafId && win && typeof win.requestAnimationFrame === 'function') {
        rafId = win.requestAnimationFrame(tick);
      }
    } else {
      if (rafId && win && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (mode === 'off' || paused) clearCanvas();
    }
  }

  const onVisChange = () => syncLoop();
  const onBlur = () => {
    windowFocused = false;
    syncLoop();
  };
  const onFocus = () => {
    windowFocused = true;
    syncLoop();
  };

  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('visibilitychange', onVisChange);
  }
  if (win && typeof win.addEventListener === 'function') {
    win.addEventListener('blur', onBlur);
    win.addEventListener('focus', onFocus);
  }

  syncLoop();

  return {
    element: canvas,
    setMode(nextMode) {
      mode = nextMode || 'off';
      syncLoop();
    },
    setThemeMode(nextTheme) {
      themeMode = nextTheme === 'light' ? 'light' : 'dark';
    },
    setPaused(isPaused) {
      paused = Boolean(isPaused);
      syncLoop();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      if (rafId && win && typeof win.cancelAnimationFrame === 'function') {
        win.cancelAnimationFrame(rafId);
      }
      rafId = null;
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('visibilitychange', onVisChange);
      }
      if (win && typeof win.removeEventListener === 'function') {
        win.removeEventListener('blur', onBlur);
        win.removeEventListener('focus', onFocus);
      }
      if (canvas.parentNode) {
        canvas.parentNode.removeChild(canvas);
      }
    }
  };
}
