/**
 * MBCC × Shalom V2 Cinema Boot & Shutdown Stage Engine
 *
 * Strictly calibrated to `prototypes/antigravity_shalom_console_v2_cinema.html`:
 * - Boot (7-Act continuous choreography, ZERO blue except <=1% Schorl core pinpoint):
 *   Act 0 (0.00s - 0.84s): Stationary 182x182 MBCC crest 4-layer bidirectional draw (dim frame UP x bright serpents DOWN; 0 glow/scale/sparks)
 *   Act 1 (0.86s - 2.32s): Self-check terminal unfolds below crest (+220/+540/+880/+1220ms) + crimson/ivory code waterfall
 *   Act 2 (2.46s - 4.81s): Pure-black start progressive ink strokes (Hair -> Upper -> Lower, ZERO hollow pre-outline) + pen-tip sparks
 *   Act 3 (4.81s - 6.31s): Lines hold steady while silk sheen, obsidian mirror floor, and champagne wireframe Schorl + cross-glint ignite (0% blue)
 *   Act 4 (6.31s - 7.66s): Glow settles into rim-light -> HD color Shalom (or Silhouette toggle) crystallizes + 3D rotating Schorl handoff
 *   Act 5 (7.66s -> boot voice onended + 0.45s): Bright guiding S-ribbon + crystal flowers + left dossier card + F2 Gabriola champagne-gold subtitle + 6.59s voice
 *   Act 6: Seamless fade into frosted-glass MBCC crest standby view
 *
 * - Shutdown (3-Phase voice-synced to 11.17s `shalom_en_final_freedom.m4a`):
 *   Phase 1 (0.00s - 3.40s): Color Shalom dims & drains to monochrome + moon-silver F2 subtitle ("Life's path is unforgiving.") dispersing with petals
 *   Phase 2 (3.40s - 10.20s): Organic bottom-to-top petal-eroded dissolve + 345+ body blossoms + 135 sweeping white flowers + two-beat subtitle ("Yet may we both find..." / "final freedom.")
 *   Phase 3 (10.20s - 11.40s+): Complete blossom disappearance + serene remnant petals; Wake button unlocks ONLY after BOTH visual dissolve AND voice finish
 *
 * Engineering guarantees:
 * - Pure DOM / `createElementNS` (ZERO `innerHTML` — Chromium Trusted Types safe)
 * - Graceful headless / missing-layer degradation (never throws in mock DOM or without WebP assets)
 * - Full `ESC` instant silent exit, `prefers-reduced-motion` fast mode, and zero-leak `dispose()`
 */

import { buildMBCCCrestElement, buildMBCCCrestLayerSVGs } from './crest-svg.js';
import { drawFourPetalFlower } from './particles.js';
import { FIXED_VOICE_META } from './voice-engine.js';

function stageClamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function stageSmooth(t) {
  const x = stageClamp01(t);
  return x * x * (3 - 2 * x);
}

function stageSvgToDataUri(svgStr, win) {
  try {
    if (win && typeof win.btoa === 'function') {
      return `data:image/svg+xml;base64,${win.btoa(svgStr)}`;
    }
    if (typeof btoa === 'function') {
      return `data:image/svg+xml;base64,${btoa(svgStr)}`;
    }
  } catch {
    // Fallback to URI encoding
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}`;
}

/**
 * Slender 3D rotating Schorl bipyramid crystal (~2.7:1 official proportion).
 * Enforces <= 1% steel-sapphire pinpoint strictly inside the central orb.
 */
export function drawSchorlCrystal(ctx, cx, cy, scale, angle, alpha, mode = 'idle', isLightTheme = false) {
  if (!ctx || alpha <= 0.01) return;
  const tilt = 0.22;
  const proj = ([x, y, z]) => {
    const rx = x * Math.cos(angle) - z * Math.sin(angle);
    const rz = x * Math.sin(angle) + z * Math.cos(angle);
    const ry = y * Math.cos(tilt) - rz * Math.sin(tilt);
    const fz = y * Math.sin(tilt) + rz * Math.cos(tilt);
    const persp = 4.4 / (4.4 - fz);
    return { x: cx + rx * scale * persp, y: cy + ry * scale * persp, z: fz };
  };

  const gap = 0.16;
  const r = 0.62;
  const top = proj([0, -1.78, 0]);
  const bot = proj([0, 1.78, 0]);
  const up = [
    [r, -gap, 0],
    [0, -gap, r],
    [-r, -gap, 0],
    [0, -gap, -r]
  ].map(proj);
  const dn = [
    [r, gap, 0],
    [0, gap, r],
    [-r, gap, 0],
    [0, gap, -r]
  ].map(proj);

  const drawHalf = (apex, ring) => {
    const faces = [0, 1, 2, 3]
      .map((i) => {
        const a = ring[i];
        const b = ring[(i + 1) % 4];
        return { a, b, avgZ: (apex.z + a.z + b.z) / 3, light: i % 2 === 0 ? 1 : 0.58 };
      })
      .sort((u, v) => u.avgZ - v.avgZ);

    for (const f of faces) {
      ctx.beginPath();
      ctx.moveTo(apex.x, apex.y);
      ctx.lineTo(f.a.x, f.a.y);
      ctx.lineTo(f.b.x, f.b.y);
      ctx.closePath();
      ctx.fillStyle = isLightTheme
        ? f.light > 0.8
          ? `rgba(28, 25, 34, ${0.92 * alpha})`
          : `rgba(14, 12, 18, ${0.95 * alpha})`
        : f.light > 0.8
          ? `rgba(22, 18, 28, ${0.95 * alpha})`
          : `rgba(8, 7, 11, ${0.97 * alpha})`;
      ctx.fill();
      ctx.strokeStyle =
        mode === 'alert'
          ? `rgba(208, 46, 66, ${0.92 * alpha})`
          : isLightTheme
            ? `rgba(110, 106, 124, ${0.85 * alpha})`
            : `rgba(223, 211, 222, ${0.85 * alpha})`;
      ctx.lineWidth = 0.95;
      ctx.stroke();
    }
  };

  drawHalf(bot, dn);

  // Restrained <= 1% steel-sapphire core pinpoint (flips crimson on alert)
  const coreCol = mode === 'alert' ? `rgba(208, 46, 66, ${0.95 * alpha})` : `rgba(110, 134, 230, ${0.95 * alpha})`;
  const grad = ctx.createRadialGradient(cx, cy, 0.5, cx, cy, scale * 0.42);
  grad.addColorStop(0, `rgba(248, 250, 255, ${alpha})`);
  grad.addColorStop(0.35, coreCol);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, scale * 0.42, 0, Math.PI * 2);
  ctx.fill();

  for (let s = 0; s < 4; s++) {
    const sa = angle * 1.4 + s * 1.57;
    const sx = cx + Math.cos(sa) * scale * 0.8;
    const sy = cy + Math.sin(sa) * scale * 0.16;
    ctx.fillStyle = `rgba(22, 18, 28, ${0.92 * alpha})`;
    ctx.strokeStyle = `rgba(223, 211, 222, ${0.55 * alpha})`;
    ctx.lineWidth = 0.55;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 2.3);
    ctx.lineTo(sx + 1.9, sy);
    ctx.lineTo(sx, sy + 2.3);
    ctx.lineTo(sx - 1.9, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  drawHalf(top, up);
}

/**
 * Procedural luminous wireframe Schorl for Act 3 ignition (0% blue — champagne-ivory).
 */
export function drawWireframeSchorl(ctx, cx, cy, scale, angle, alpha) {
  if (!ctx || alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const r = scale * 0.64;
  const hTop = scale * 1.92;
  const hBot = scale * 2.15;
  const gap = scale * 0.24;
  const sway = Math.sin(angle * 0.7) * scale * 0.06;

  const drawShard = (yApex, yBase, isTop) => {
    const ridgeX = cx + sway;
    ctx.beginPath();
    ctx.moveTo(cx, yApex);
    ctx.lineTo(cx + r, yBase);
    ctx.lineTo(cx, yBase + (isTop ? -scale * 0.16 : scale * 0.16));
    ctx.lineTo(cx - r, yBase);
    ctx.closePath();
    ctx.fillStyle = `rgba(24, 18, 26, ${0.52 * alpha})`;
    ctx.fill();

    ctx.strokeStyle = `rgba(255, 245, 234, ${0.92 * alpha})`;
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.strokeStyle = `rgba(232, 212, 198, ${0.62 * alpha})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx, yApex);
    ctx.lineTo(ridgeX, yBase + (isTop ? -scale * 0.16 : scale * 0.16));
    ctx.moveTo(cx - r * 0.52, (yApex + yBase) * 0.5);
    ctx.lineTo(cx + r * 0.52, (yApex + yBase) * 0.5);
    ctx.stroke();
  };

  drawShard(cy - hTop, cy - gap, true);
  drawShard(cy + hBot, cy + gap, false);

  ctx.strokeStyle = `rgba(255, 244, 232, ${0.88 * alpha})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, scale * 0.3, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = `rgba(232, 206, 188, ${0.48 * alpha})`;
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  ctx.arc(cx, cy, scale * 0.52, 0, Math.PI * 2);
  ctx.stroke();

  const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, scale * 0.45);
  cg.addColorStop(0, `rgba(255, 252, 248, ${alpha})`);
  cg.addColorStop(0.4, `rgba(248, 224, 204, ${0.62 * alpha})`);
  cg.addColorStop(1, 'transparent');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(cx, cy, scale * 0.45, 0, Math.PI * 2);
  ctx.fill();

  for (let k = 0; k < 4; k++) {
    const a = angle * 1.1 + k * (Math.PI / 2);
    const ox = cx + Math.cos(a) * scale * 0.72;
    const oy = cy + Math.sin(a) * scale * 0.22;
    ctx.fillStyle = `rgba(255, 244, 234, ${0.82 * alpha})`;
    ctx.beginPath();
    ctx.moveTo(ox, oy - 2.4);
    ctx.lineTo(ox + 2.0, oy);
    ctx.lineTo(ox, oy + 2.4);
    ctx.lineTo(ox - 2.0, oy);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Anamorphic cross-star glint (0% blue unless tint === 'schorl').
 */
export function drawAnamorphicStarFlare(ctx, x, y, radius, alpha, tint = 'pearl') {
  if (!ctx || alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const halo = ctx.createRadialGradient(x, y, 0, x, y, radius * 0.72);
  halo.addColorStop(0, `rgba(255, 250, 255, ${alpha * 0.9})`);
  halo.addColorStop(
    0.34,
    tint === 'schorl'
      ? `rgba(142, 160, 232, ${alpha * 0.42})`
      : tint === 'champagne'
        ? `rgba(246, 216, 198, ${alpha * 0.48})`
        : `rgba(226, 86, 112, ${alpha * 0.44})`
  );
  halo.addColorStop(1, 'transparent');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 0.72, 0, Math.PI * 2);
  ctx.fill();

  const hGrad = ctx.createLinearGradient(x - radius * 1.75, y, x + radius * 1.75, y);
  hGrad.addColorStop(0, 'transparent');
  hGrad.addColorStop(
    0.36,
    tint === 'schorl' ? `rgba(196, 200, 224, ${alpha * 0.55})` : `rgba(248, 222, 228, ${alpha * 0.62})`
  );
  hGrad.addColorStop(0.5, `rgba(255, 252, 255, ${alpha})`);
  hGrad.addColorStop(
    0.64,
    tint === 'schorl' ? `rgba(196, 200, 224, ${alpha * 0.55})` : `rgba(248, 222, 228, ${alpha * 0.62})`
  );
  hGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = hGrad;
  ctx.beginPath();
  ctx.ellipse(x, y, radius * 1.75, Math.max(1.2, radius * 0.03), 0, 0, Math.PI * 2);
  ctx.fill();

  const vGrad = ctx.createLinearGradient(x, y - radius * 0.88, x, y + radius * 0.88);
  vGrad.addColorStop(0, 'transparent');
  vGrad.addColorStop(0.5, `rgba(255, 250, 255, ${alpha * 0.92})`);
  vGrad.addColorStop(1, 'transparent');
  ctx.fillStyle = vGrad;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1.0, radius * 0.024), radius * 0.88, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function buildBodyDissolveFlowers(dissolveSeeds = []) {
  const out = [];
  dissolveSeeds.forEach(([sx, sy], i) => {
    const yNorm = stageClamp01((718 - sy) / 684);
    const copies = i % 2 === 0 ? 2 : 1;
    for (let c = 0; c < copies; c++) {
      const r1 = Math.sin((i * 37 + c * 91) * 12.9898) * 43758.5453;
      const rnd1 = r1 - Math.floor(r1);
      const r2 = Math.sin((i * 73 + c * 43) * 78.233) * 24634.6345;
      const rnd2 = r2 - Math.floor(r2);
      const r3 = Math.sin((i * 19 + c * 61) * 45.164) * 19283.1234;
      const rnd3 = r3 - Math.floor(r3);
      const tier = rnd1 < 0.2 ? 'fg' : rnd1 < 0.74 ? 'mid' : 'bg';
      const windDir = rnd3 - 0.22;
      out.push({
        sx,
        sy,
        tier,
        spawnT: 3.18 + yNorm * 6.5 + (rnd2 - 0.5) * 0.65 + c * 0.28,
        vx: tier === 'fg' ? windDir * 130 + 24 : tier === 'mid' ? windDir * 98 + 16 : windDir * 62 + 10,
        vy: -(tier === 'fg' ? 32 + rnd2 * 52 : tier === 'mid' ? 22 + rnd2 * 38 : 12 + rnd2 * 26),
        swayAmp: 18 + rnd1 * 34,
        size: tier === 'fg' ? 13.5 + rnd2 * 9.0 : tier === 'mid' ? 7.8 + rnd2 * 6.0 : 4.5 + rnd2 * 3.5,
        alphaCap: tier === 'fg' ? 0.96 : tier === 'mid' ? 0.88 : 0.64,
        rot: rnd1 * Math.PI * 2,
        spin: (rnd3 - 0.5) * 2.1,
        phase: rnd2 * Math.PI * 2,
        lifeDur: 4.2 + rnd1 * 2.4,
        centerTone: rnd3 < 0.48 ? '#e2d8e0' : rnd3 < 0.82 ? '#bba0b0' : '#a4748c'
      });
    }
  });
  return out;
}

export function createStageEngine(doc, options = {}) {
  const win = doc?.defaultView || (typeof window !== 'undefined' ? window : null);
  const audio = options.audio || null;
  const voice = options.voice || null;
  const onBootComplete = typeof options.onBootComplete === 'function' ? options.onBootComplete : null;
  const onStyleChange = typeof options.onStyleChange === 'function' ? options.onStyleChange : null;

  const isReducedMotion = () =>
    Boolean(
      options.respectReducedMotion !== false &&
        win &&
        typeof win.matchMedia === 'function' &&
        win.matchMedia('(prefers-reduced-motion: reduce)').matches
    );

  const getNow = () => {
    if (win && win.performance && typeof win.performance.now === 'function') return win.performance.now();
    if (typeof performance !== 'undefined' && typeof performance.now === 'function') return performance.now();
    return Date.now();
  };

  let layersMeta = {
    w: (options.v2Layers && options.v2Layers.w) || 1160,
    h: (options.v2Layers && options.v2Layers.h) || 780,
    schorlCenter: (options.v2Layers && options.v2Layers.schorlCenter) || { x: 414, y: 134 },
    strokeSparks: (options.v2Layers && options.v2Layers.strokeSparks) || { hair: [], upper: [], lower: [] },
    dissolveSeeds: (options.v2Layers && options.v2Layers.dissolveSeeds) || []
  };

  const artLayers = {
    crestReady: false,
    visionReady: false,
    crestFrameBack: null,
    crestSerpents: null,
    crestFrameFront: null,
    crestKnots: null,
    lineHair: null,
    lineUpper: null,
    lineLower: null,
    glowFull: null,
    glowRim: null,
    noirColor: null,
    noirMono: null,
    sil: null
  };

  let bodyDissolveFlowers = buildBodyDissolveFlowers(layersMeta.dissolveSeeds);

  let stageMode = 'hidden';
  let shalomStyle = options.shalomStyle === 'silhouette' ? 'silhouette' : 'noir';
  let stageStart = 0;
  let stageRaf = null;
  let stageTimers = [];
  let frozenPreviewTime = null;
  let stageSessionId = 0;
  let bootExitStartTime = null;
  let subtitlePetals = [];
  let voiceBlockedHint = false;
  let disposed = false;

  // Reusable offscreen buffers for progressive ink drawing, crest drawing, and shutdown dissolve
  const strokeBuf = doc.createElement('canvas');
  strokeBuf.width = layersMeta.w;
  strokeBuf.height = layersMeta.h;
  const strokeCtx = typeof strokeBuf.getContext === 'function' ? strokeBuf.getContext('2d') : null;

  const crestBuf = doc.createElement('canvas');
  crestBuf.width = 512;
  crestBuf.height = 512;
  const crestCtx = typeof crestBuf.getContext === 'function' ? crestBuf.getContext('2d') : null;

  function loadImageUri(uri) {
    const ImgCtor = win && typeof win.Image === 'function' ? win.Image : null;
    if (!ImgCtor || !uri) return Promise.resolve(null);
    return new Promise((resolve) => {
      try {
        const im = new ImgCtor();
        im.onload = () => resolve(disposed ? null : im);
        im.onerror = () => resolve(null);
        im.src = uri;
      } catch {
        resolve(null);
      }
    });
  }

  // Preload 4-layer crest SVGs immediately (from single-source-of-truth crest-svg.js)
  const crestSvgs = buildMBCCCrestLayerSVGs({ uid: 'mbcc-v2-boot', maskFill: '#050407', size: 512 });
  Promise.all([
    loadImageUri(stageSvgToDataUri(crestSvgs.frameBack, win)),
    loadImageUri(stageSvgToDataUri(crestSvgs.serpents, win)),
    loadImageUri(stageSvgToDataUri(crestSvgs.frameFront, win)),
    loadImageUri(stageSvgToDataUri(crestSvgs.knots, win))
  ]).then(([fb, serp, ff, kn]) => {
    if (disposed) return;
    artLayers.crestFrameBack = fb;
    artLayers.crestSerpents = serp;
    artLayers.crestFrameFront = ff;
    artLayers.crestKnots = kn;
    artLayers.crestReady = Boolean(fb && serp && ff && kn);
    if (stageMode !== 'hidden' && frozenPreviewTime !== null) drawStageFrame(getNow());
  });

  function loadVisionLayers(v2Layers) {
    if (!v2Layers || typeof v2Layers !== 'object') return;
    layersMeta = {
      w: v2Layers.w || 1160,
      h: v2Layers.h || 780,
      schorlCenter: v2Layers.schorlCenter || { x: 414, y: 134 },
      strokeSparks: v2Layers.strokeSparks || { hair: [], upper: [], lower: [] },
      dissolveSeeds: Array.isArray(v2Layers.dissolveSeeds) ? v2Layers.dissolveSeeds : []
    };
    strokeBuf.width = layersMeta.w;
    strokeBuf.height = layersMeta.h;
    bodyDissolveFlowers = buildBodyDissolveFlowers(layersMeta.dissolveSeeds);

    const uris = v2Layers.layers || {};
    Promise.all([
      loadImageUri(uris.lineHair),
      loadImageUri(uris.lineUpper),
      loadImageUri(uris.lineLower),
      loadImageUri(uris.glowFull),
      loadImageUri(uris.glowRim),
      loadImageUri(uris.noirColor),
      loadImageUri(uris.noirMono),
      loadImageUri(uris.sil)
    ]).then(([lineHair, lineUpper, lineLower, glowFull, glowRim, noirColor, noirMono, sil]) => {
      if (disposed) return;
      artLayers.lineHair = lineHair;
      artLayers.lineUpper = lineUpper;
      artLayers.lineLower = lineLower;
      artLayers.glowFull = glowFull;
      artLayers.glowRim = glowRim;
      artLayers.noirColor = noirColor;
      artLayers.noirMono = noirMono;
      artLayers.sil = sil;
      artLayers.visionReady = Boolean(
        lineHair && lineUpper && lineLower && glowFull && glowRim && noirColor && noirMono && sil
      );
      if (stageMode !== 'hidden' && frozenPreviewTime !== null) drawStageFrame(getNow());
    });
  }

  loadVisionLayers(options.v2Layers);

  // Act 1 waterfall filaments (MBCC crimson + pearl ivory)
  const waterfallFilaments = Array.from({ length: 72 }, (_, i) => ({
    xRatio: (i + 0.5) / 72 + (Math.random() - 0.5) * 0.01,
    y: Math.random() * -1.4,
    speed: 0.52 + Math.random() * 0.72,
    len: 0.12 + Math.random() * 0.22,
    width: 0.6 + Math.random() * 1.0,
    isCrimson: i % 4 === 0,
    glyph: '017SHALOMABCDEF'[i % 15]
  }));

  // Floating night embers (0% blue)
  const nightEmbers = Array.from({ length: 56 }, (_, i) => ({
    xRatio: Math.random(),
    yRatio: Math.random(),
    vx: (Math.random() - 0.38) * 0.022,
    vy: -(0.022 + Math.random() * 0.05),
    r: 1.2 + Math.random() * 3.0,
    isCrimson: i % 3 === 0,
    phase: Math.random() * Math.PI * 2
  }));

  // Act 5 bright guiding light-line blossoms
  const ribbonBlossoms = Array.from({ length: 78 }, (_, i) => ({
    spawnU: (i / 78) * 0.96,
    offsetX: (Math.random() - 0.5) * 42,
    offsetY: (Math.random() - 0.5) * 34,
    driftX: 18 + Math.random() * 88,
    driftY: -(20 + Math.random() * 78),
    size: 6.5 + Math.random() * 13.5,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 2.8,
    isFlower: i % 7 !== 0,
    centerTone: i % 3 === 0 ? '#c82b3f' : '#9c6886'
  }));

  // Act 5 lingering ambient 4-petal flowers drifting during 6.59s boot voice
  const bootHoldBlossoms = Array.from({ length: 24 }, (_, i) => ({
    xRatio: 0.14 + Math.random() * 0.78,
    yRatio: 0.16 + Math.random() * 0.72,
    vx: 0.014 + Math.random() * 0.022,
    vy: -(0.01 + Math.random() * 0.018),
    size: 5.5 + Math.random() * 7.5,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.6,
    phase: Math.random() * Math.PI * 2,
    centerTone: i % 3 === 0 ? '#c82b3f' : '#a87c94'
  }));

  // Shutdown sweeping white 4-petal flower sea (135 blossoms)
  const seaFlowers = Array.from({ length: 135 }, (_, i) => {
    const tier = i < 22 ? 'fg' : i < 88 ? 'mid' : 'bg';
    return {
      tier,
      xRatio: 0.12 + Math.random() * 0.86,
      yRatio: 0.12 + Math.random() * 0.88,
      vx:
        tier === 'fg'
          ? 0.055 + Math.random() * 0.062
          : tier === 'mid'
            ? 0.034 + Math.random() * 0.045
            : 0.018 + Math.random() * 0.028,
      vy: -(tier === 'fg' ? 0.036 + Math.random() * 0.042 : 0.02 + Math.random() * 0.034),
      size: tier === 'fg' ? 14 + Math.random() * 9 : tier === 'mid' ? 8 + Math.random() * 5.5 : 4.2 + Math.random() * 3.4,
      alphaCap: tier === 'fg' ? 0.92 : tier === 'mid' ? 0.82 : 0.56,
      rot: Math.random() * Math.PI * 2,
      spin: (Math.random() - 0.5) * 1.8,
      delay: 3.9 + Math.random() * 5.9,
      phase: Math.random() * Math.PI * 2,
      centerTone: i % 3 === 0 ? '#b698a8' : '#ded4dc'
    };
  });

  // Serene endless drifting remnant petals after shutdown dissolve completes
  const sleepRemnantFlowers = Array.from({ length: 24 }, (_, i) => ({
    xRatio: Math.random(),
    yRatio: Math.random(),
    vx: 0.014 + Math.random() * 0.018,
    vy: -(0.012 + Math.random() * 0.018),
    size: 5 + Math.random() * 6.5,
    rot: Math.random() * Math.PI * 2,
    spin: (Math.random() - 0.5) * 1.1,
    phase: Math.random() * Math.PI * 2,
    centerTone: i % 3 === 0 ? '#b698a8' : '#dfd6de'
  }));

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
      if (typeof child === 'string') {
        if (typeof doc.createTextNode === 'function') {
          node.appendChild(doc.createTextNode(child));
        } else {
          const sp = doc.createElement('span');
          sp.textContent = child;
          node.appendChild(sp);
        }
      } else if (child) {
        node.appendChild(child);
      }
    }
    return node;
  }

  function clearChildren(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  // Build V2 Cinema Overlay with pure DOM APIs (ZERO innerHTML — Trusted Types safe)
  const stageWm = el('div', { className: 'mbcc-stage-watermark', 'data-role': 'stage-wm' }, [
    buildMBCCCrestElement(doc, { uid: 'mbcc-stage-wm', mode: 'dark', maskFill: '#050407' })
  ]);
  const stageCanvas = el('canvas', { className: 'mbcc-stage-canvas', 'data-role': 'stage-canvas' });
  const stageFrame = el('div', { className: 'mbcc-stage-frame', 'aria-hidden': 'true' });

  const eyebrowEl = el('span', {
    className: 'mbcc-stage-eyebrow',
    'data-role': 'stage-eyebrow',
    textContent: 'MINOS // ANTIGRAVITY V2 CINEMA STARTUP'
  });
  const seqTagEl = el('span', {
    className: 'mbcc-stage-seq',
    'data-role': 'seq-tag',
    textContent: '[BOOT-SEQ · V2 CINEMA]'
  });
  const topBar = el('div', { className: 'mbcc-stage-topbar' }, [
    el('div', { className: 'mbcc-stage-topbar-left' }, [
      el('span', { className: 'mbcc-stage-crimson-pip', 'aria-hidden': 'true' }),
      eyebrowEl
    ]),
    seqTagEl
  ]);

  // Stationary 182x182 crest slot (Act 0 draws directly onto canvas anchored to this exact rect)
  const bootCrestSlot = el('div', {
    className: 'mbcc-boot-crest-slot',
    'data-role': 'boot-crest-slot',
    'aria-hidden': 'true'
  });
  const progressBar = el('div', { className: 'mbcc-stage-progress-fill', 'data-role': 'progress' });
  const bootGreeting = el('div', {
    className: 'mbcc-stage-greeting',
    'data-role': 'boot-greeting',
    textContent: '局长，欢迎回来。正在校验终端链路…'
  });

  const stepLabels = [
    '01 终端链路 / TERMINAL',
    '02 线稿笔序 / INK ORDER',
    '03 丝缎光晕 / LUMEN',
    '04 光影显现 / S-017'
  ];
  const stepEls = stepLabels.map((label, idx) =>
    el('li', { className: 'mbcc-stage-step', 'data-step': String(idx) }, [
      el('span', { textContent: label }),
      el('span', { className: 'mbcc-step-status', textContent: '[WAIT]' })
    ])
  );
  const bootLog = el('div', { className: 'mbcc-stage-log', 'data-role': 'boot-log' });

  const bootSelfCheckBody = el(
    'div',
    { className: 'mbcc-boot-selfcheck-body', 'data-role': 'boot-selfcheck-body' },
    [
      el('div', { className: 'mbcc-stage-hero-title', textContent: 'MBCC' }),
      el('div', { className: 'mbcc-stage-hero-sub', textContent: 'MINOS BUREAU OF CRISIS CONTROL' }),
      el('div', { className: 'mbcc-stage-progress' }, [progressBar]),
      bootGreeting,
      el('div', { className: 'mbcc-stage-checkgrid' }, [
        el('ul', { className: 'mbcc-stage-steps' }, stepEls),
        bootLog
      ])
    ]
  );

  const bootConsole = el('div', { className: 'mbcc-stage-console', 'data-role': 'boot-card' }, [
    el('div', { className: 'mbcc-stage-hero' }, [bootCrestSlot, bootSelfCheckBody])
  ]);

  // Act 5 / Shutdown Left Dossier Card
  const revealTag = el('div', {
    className: 'mbcc-stage-reveal-tag',
    'data-role': 'reveal-tag',
    textContent: '验证通过 · 投影同步 100%'
  });
  const revealTitle = el('div', {
    className: 'mbcc-stage-reveal-title',
    'data-role': 'reveal-title'
  });
  const revealQuote = el('div', {
    className: 'mbcc-stage-quote',
    'data-role': 'reveal-quote',
    textContent: '“你好，忙碌的一天要开始了，需要我帮忙吗？还是说，你更想要鼓励？”'
  });

  const voiceLabelEl = el('span', {
    'data-role': 'stage-voice-label',
    textContent: FIXED_VOICE_META.boot.tag
  });
  const voiceBadgeEl = el('div', { className: 'mbcc-stage-voice-badge', 'data-role': 'stage-voice-badge' }, [
    el('span', { className: 'mbcc-voice-bars', 'aria-hidden': 'true' }, [
      el('span'),
      el('span'),
      el('span'),
      el('span')
    ]),
    voiceLabelEl
  ]);

  const btnWake = el('button', {
    type: 'button',
    className: 'mbcc-stage-btn mbcc-stage-btn-primary',
    'data-role': 'btn-wake',
    textContent: '重新唤醒工作台 / WAKE TERMINAL →'
  });
  const btnDismiss = el('button', {
    type: 'button',
    className: 'mbcc-stage-btn',
    'data-role': 'btn-dismiss',
    textContent: '返回工作区'
  });
  const wakeWrap = el('div', { className: 'mbcc-stage-actions mbcc-hidden', 'data-role': 'wake-wrap' }, [
    btnWake,
    btnDismiss
  ]);

  const revealCard = el('div', { className: 'mbcc-stage-dossier mbcc-hidden', 'data-role': 'reveal-card' }, [
    revealTag,
    revealTitle,
    revealQuote,
    voiceBadgeEl,
    wakeWrap
  ]);

  // Lower-Third Centered Cinema Subtitles (F2 Gabriola ss05)
  const cinemaSubEn = el('div', {
    className: 'mbcc-cinema-sub-en',
    'data-role': 'cinema-sub-en'
  });
  const cinemaSubWrap = el(
    'div',
    { className: 'mbcc-cinema-subtitle-wrap', 'data-role': 'cinema-subtitle-wrap', 'aria-hidden': 'true' },
    [cinemaSubEn]
  );

  // Stage Footer with contextual V2 quick toggles
  const phaseHintEl = el('span', {
    className: 'mbcc-stage-disclaimer',
    'data-role': 'stage-phase-hint',
    textContent: 'V2 CINEMA // ACT 0 · MBCC 局徽双向绘制（外框自下而上 × 蛇身自上而下）'
  });
  const btnStageStyle = el('button', {
    type: 'button',
    className: 'mbcc-stage-footer-btn',
    'data-role': 'btn-stage-style',
    textContent: '40形态：彩图立绘'
  });
  const btnStageVoice = el('button', {
    type: 'button',
    className: 'mbcc-stage-footer-btn',
    'data-role': 'btn-stage-voice',
    textContent: '🔊 开机语音：开'
  });
  const btnSkip = el('button', {
    type: 'button',
    className: 'mbcc-stage-skip',
    'data-role': 'btn-skip',
    textContent: '跳过过场 / ESC'
  });
  const footerBar = el('div', { className: 'mbcc-stage-footer' }, [
    phaseHintEl,
    el('div', { className: 'mbcc-stage-footer-actions' }, [btnStageStyle, btnStageVoice, btnSkip])
  ]);

  const overlay = el(
    'div',
    {
      className: 'mbcc-stage-overlay mbcc-stage-hidden',
      'data-mbcc-owned': 'true',
      role: 'status',
      'aria-live': 'polite'
    },
    [
      stageWm,
      stageCanvas,
      stageFrame,
      topBar,
      el('div', { className: 'mbcc-stage-center' }, [bootConsole, revealCard]),
      cinemaSubWrap,
      footerBar
    ]
  );

  if (doc.body) {
    doc.body.appendChild(overlay);
  }

  function setBootDossierTitle() {
    clearChildren(revealTitle);
    revealTitle.textContent = '';
    if (typeof doc.createTextNode === 'function') {
      revealTitle.appendChild(doc.createTextNode('MBCC-S-017 · '));
    } else {
      revealTitle.appendChild(el('span', { textContent: 'MBCC-S-017 · ' }));
    }
    revealTitle.appendChild(el('span', { className: 'mbcc-nowrap', textContent: '协同就绪' }));
  }

  function setPlainDossierTitle(text) {
    clearChildren(revealTitle);
    revealTitle.textContent = text;
  }

  setBootDossierTitle();

  function appendLogLine(prefix, message, tone = 'muted') {
    const line = el('div', { className: 'mbcc-stage-log-line' }, [
      el('span', { className: `mbcc-log-tag mbcc-log-${tone}`, textContent: prefix }),
      el('span', { textContent: ` ${message}` })
    ]);
    bootLog.appendChild(line);
  }

  function syncStyleButton() {
    const label = shalomStyle === 'noir' ? '彩图立绘' : '暗夜剪影';
    btnStageStyle.textContent = `40形态：${label}`;
    btnStageStyle.classList.toggle('mbcc-hidden', stageMode === 'shutdown');
    if (frozenPreviewTime !== null && stageMode !== 'hidden') {
      drawStageFrame(getNow());
    }
  }

  function syncVoiceControls() {
    const curSlot = stageMode === 'shutdown' ? 'shutdown' : 'boot';
    const slotEnabled = voice ? voice.isSlotEnabled(curSlot) : false;
    btnStageVoice.textContent =
      curSlot === 'shutdown'
        ? slotEnabled
          ? '🔊 关机语音：开'
          : '🔇 关机语音：关'
        : slotEnabled
          ? '🔊 开机语音：开'
          : '🔇 开机语音：关';

    const activeSlot = voice ? voice.getActiveSlot() : null;
    const frozenBootBadge =
      stageMode === 'boot' && frozenPreviewTime !== null && frozenPreviewTime >= 7.66 && slotEnabled;
    const showBadge =
      (stageMode === 'boot' && (activeSlot === 'boot' || frozenBootBadge || voiceBlockedHint)) ||
      (stageMode === 'shutdown' && activeSlot === 'shutdown');

    voiceBadgeEl.classList.toggle('mbcc-speaking', Boolean(showBadge));
    if (showBadge) {
      if (voiceBlockedHint && stageMode === 'boot' && activeSlot !== 'boot') {
        voiceLabelEl.textContent = 'S-017 VOICE // 点击「重播」解锁原声自动播放';
      } else {
        const metaKey = activeSlot || 'boot';
        voiceLabelEl.textContent = (FIXED_VOICE_META[metaKey] || FIXED_VOICE_META.boot).tag;
      }
    }
  }

  function spawnSubtitlePetals(spawnT, count = 16, spanHalf = 0.2) {
    for (let i = 0; i < count; i++) {
      const frac = count > 1 ? i / (count - 1) : 0.5;
      subtitlePetals.push({
        spawnT: spawnT + frac * 0.42 + (Math.random() - 0.5) * 0.08,
        xRatio: 0.5 + (frac - 0.5) * (spanHalf * 2) + (Math.random() - 0.5) * 0.03,
        yOff: (Math.random() - 0.5) * 20,
        vx: 44 + Math.random() * 58,
        vy: -(18 + Math.random() * 28),
        size: 4.2 + Math.random() * 4.8,
        alphaCap: 0.72 + Math.random() * 0.22,
        rot: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 2.2,
        phase: Math.random() * Math.PI * 2,
        lifeDur: 1.85 + Math.random() * 0.85,
        centerTone: i % 3 === 0 ? '#c4b4c0' : '#efe9ef'
      });
    }
  }

  function setSubtitle(en, show = true, { tone = 'boot', delayedTail = null } = {}) {
    if (!show) {
      cinemaSubWrap.classList.remove('mbcc-visible');
      cinemaSubWrap.classList.add('mbcc-fading');
      return;
    }
    cinemaSubEn.classList.toggle('mbcc-mode-shutdown', tone === 'shutdown');
    clearChildren(cinemaSubEn);
    if (tone === 'shutdown') {
      cinemaSubEn.textContent = '';
      const leadWords = String(en || '')
        .split(' ')
        .filter(Boolean);
      for (const word of leadWords) {
        cinemaSubEn.appendChild(el('span', { className: 'mbcc-sub-word', textContent: word }));
      }
      if (delayedTail) {
        const tailWords = String(delayedTail)
          .split(' ')
          .filter(Boolean);
        for (const word of tailWords) {
          cinemaSubEn.appendChild(
            el('span', {
              className: 'mbcc-sub-word mbcc-accent-freedom mbcc-waiting',
              'data-tail': '1',
              textContent: word
            })
          );
        }
      }
    } else {
      cinemaSubEn.textContent = String(en || '');
    }
    cinemaSubWrap.classList.remove('mbcc-fading');
    cinemaSubWrap.classList.add('mbcc-visible');
  }

  function revealShutdownSubtitleTail() {
    const tailWords = cinemaSubEn.querySelectorAll('[data-tail="1"]');
    tailWords.forEach((sp, idx) => {
      if (sp.style) sp.style.transitionDelay = `${idx * 95}ms`;
      sp.classList.remove('mbcc-waiting');
    });
  }

  function disperseShutdownSubtitle(spawnT, petalCount = 16, spanHalf = 0.2) {
    const words = cinemaSubEn.querySelectorAll('.mbcc-sub-word');
    words.forEach((sp, idx) => {
      if (sp.style) sp.style.transitionDelay = `${idx * 65}ms`;
      sp.classList.remove('mbcc-waiting');
      sp.classList.add('mbcc-dispersing');
    });
    spawnSubtitlePetals(spawnT, petalCount, spanHalf);
  }

  function clearTimers() {
    for (const id of stageTimers) clearTimeout(id);
    stageTimers = [];
    if (stageRaf && win && typeof win.cancelAnimationFrame === 'function') {
      win.cancelAnimationFrame(stageRaf);
    }
    stageRaf = null;
  }

  function hide({ silent = false, instant = false, keepVoice = false, triggerStandbyEnter = false } = {}) {
    stageSessionId += 1;
    bootExitStartTime = null;
    subtitlePetals = [];
    voiceBlockedHint = false;
    clearTimers();
    if (!keepVoice && voice) voice.stop();
    const wasActive = stageMode !== 'hidden';
    frozenPreviewTime = null;
    stageMode = 'hidden';

    if (instant) overlay.classList.add('mbcc-instant-snap');
    overlay.classList.add('mbcc-stage-hidden');
    if (stageWm && stageWm.style) stageWm.style.opacity = '0';
    setSubtitle('', false);
    syncVoiceControls();

    if (instant && win && typeof win.requestAnimationFrame === 'function') {
      win.requestAnimationFrame(() => overlay.classList.remove('mbcc-instant-snap'));
    } else if (instant) {
      overlay.classList.remove('mbcc-instant-snap');
    }

    if (wasActive && triggerStandbyEnter && onBootComplete) {
      try {
        onBootComplete();
      } catch {
        // Ignore callback errors
      }
    }
    if (wasActive && !silent && audio) audio.playTone('tick');
  }

  // Organic Feathered Progressive Line-Art Reveal (zero stiff straight scanline!)
  function drawProgressiveStrokeLayer(ctx, img, dx, dy, drawW, drawH, progress, mode, alpha) {
    if (!ctx || !strokeCtx || progress <= 0.005 || alpha <= 0.005 || !img) return;
    const W = layersMeta.w;
    const H = layersMeta.h;
    if (progress >= 0.995) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.restore();
      return;
    }

    strokeCtx.clearRect(0, 0, W, H);
    strokeCtx.globalCompositeOperation = 'source-over';
    strokeCtx.drawImage(img, 0, 0);
    strokeCtx.globalCompositeOperation = 'destination-in';

    if (mode === 'hair') {
      const maxR = 265;
      const r = maxR * progress;
      const g = strokeCtx.createRadialGradient(580, 38, Math.max(1, r - 64), 580, 56, Math.max(8, r + 14));
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.75, 'rgba(255,255,255,0.85)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      strokeCtx.fillStyle = g;
      strokeCtx.fillRect(0, 0, W, H);
    } else if (mode === 'upper') {
      strokeCtx.save();
      strokeCtx.translate(580, 215);
      strokeCtx.scale(1.38, 1.0);
      const maxR = 320;
      const r = maxR * progress;
      const g = strokeCtx.createRadialGradient(0, 0, Math.max(1, r - 76), 0, 18, Math.max(10, r + 16));
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.76, 'rgba(255,255,255,0.88)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      strokeCtx.fillStyle = g;
      strokeCtx.fillRect(-520, -260, 1040, 700);
      strokeCtx.restore();
    } else {
      strokeCtx.save();
      strokeCtx.translate(580, 285);
      strokeCtx.scale(0.92, 1.15);
      const maxR = 475;
      const r = maxR * progress;
      const g = strokeCtx.createRadialGradient(0, 0, Math.max(1, r - 84), 0, 12, Math.max(12, r + 18));
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.78, 'rgba(255,255,255,0.88)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      strokeCtx.fillStyle = g;
      strokeCtx.fillRect(-620, -180, 1240, 720);
      strokeCtx.restore();
    }

    strokeCtx.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;
    ctx.drawImage(strokeBuf, dx, dy, drawW, drawH);
    ctx.restore();
  }

  function drawStrokeSparks(ctx, sparkList, progress, dx, dy, drawW, drawH, alpha, tint = 'pearl') {
    if (!ctx || progress <= 0.01 || progress >= 0.995 || alpha <= 0.01 || !sparkList) return;
    const W = layersMeta.w;
    const H = layersMeta.h;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < sparkList.length; i++) {
      const [sx, sy, order] = sparkList[i];
      const delta = progress - order;
      if (delta < -0.05 || delta > 0.24) continue;
      const glow = delta < 0 ? 1 + delta / 0.05 : 1 - delta / 0.24;
      const a = Math.max(0, glow) * alpha;
      if (a < 0.04) continue;
      const px = dx + (sx / W) * drawW;
      const py = dy + (sy / H) * drawH;
      const rad = 4.5 + glow * 7.5;
      const rg = ctx.createRadialGradient(px, py, 0, px, py, rad);
      rg.addColorStop(0, `rgba(255, 252, 255, ${a * 0.95})`);
      rg.addColorStop(0.35, tint === 'rose' ? `rgba(240, 138, 168, ${a * 0.65})` : `rgba(250, 224, 212, ${a * 0.65})`);
      rg.addColorStop(1, 'transparent');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShutdownDissolveFigure(ctx, dx, dy, drawW, drawH, monoMix, dissolveProg) {
    if (!ctx || !strokeCtx || !artLayers.noirMono || !artLayers.noirColor) return;
    const W = layersMeta.w;
    const H = layersMeta.h;
    strokeCtx.clearRect(0, 0, W, H);
    strokeCtx.globalCompositeOperation = 'source-over';

    strokeCtx.globalAlpha = 0.96;
    strokeCtx.drawImage(artLayers.noirMono, 0, 0);
    if (monoMix < 0.995) {
      strokeCtx.globalAlpha = (1 - monoMix) * 0.98;
      strokeCtx.drawImage(artLayers.noirColor, 0, 0);
    }
    strokeCtx.globalAlpha = 1;

    if (dissolveProg > 0.002) {
      const cutY = 744 - dissolveProg * 768;

      strokeCtx.save();
      strokeCtx.globalCompositeOperation = 'source-atop';
      const bandTop = cutY - 96;
      const bandBot = cutY + 56;
      const edgeGlow = strokeCtx.createLinearGradient(0, bandTop, 0, bandBot);
      edgeGlow.addColorStop(0, 'rgba(255, 255, 255, 0)');
      edgeGlow.addColorStop(0.55, 'rgba(246, 242, 248, 0.28)');
      edgeGlow.addColorStop(0.85, 'rgba(255, 252, 255, 0.56)');
      edgeGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
      strokeCtx.fillStyle = edgeGlow;
      strokeCtx.fillRect(0, bandTop, W, bandBot - bandTop);
      strokeCtx.restore();

      strokeCtx.save();
      strokeCtx.globalCompositeOperation = 'destination-out';
      const seeds = layersMeta.dissolveSeeds || [];
      for (let i = 0; i < seeds.length; i++) {
        const [sx, sy] = seeds[i];
        const distBelow = sy - cutY;
        const jitter = ((i * 53) % 41) - 20;
        const localErode = stageClamp01((distBelow + 64 + jitter) / 118);
        if (localErode <= 0.01) continue;
        const rad = 16 + localErode * 52;
        const rg = strokeCtx.createRadialGradient(sx, sy, rad * 0.18, sx, sy, rad);
        rg.addColorStop(0, `rgba(0,0,0,${Math.min(1, localErode * 1.25)})`);
        rg.addColorStop(0.65, `rgba(0,0,0,${localErode * 0.72})`);
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        strokeCtx.fillStyle = rg;
        strokeCtx.beginPath();
        strokeCtx.arc(sx, sy, rad, 0, Math.PI * 2);
        strokeCtx.fill();
      }

      const sweepGrad = strokeCtx.createLinearGradient(0, cutY - 24, 0, cutY + 72);
      sweepGrad.addColorStop(0, 'rgba(0,0,0,0)');
      sweepGrad.addColorStop(0.6, 'rgba(0,0,0,0.62)');
      sweepGrad.addColorStop(1, 'rgba(0,0,0,1)');
      strokeCtx.fillStyle = sweepGrad;
      strokeCtx.fillRect(0, cutY - 24, W, H - (cutY - 24) + 60);
      strokeCtx.restore();
    }

    strokeCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(strokeBuf, dx, dy, drawW, drawH);
  }

  // Act 0: Strictly stationary 182x182 zero-glow 4-layer bidirectional MBCC crest draw
  function drawBootCrestIntro(ctx, cw, ch, t) {
    if (!ctx || !crestCtx || !artLayers.crestReady || t > 2.74) return;
    const crestExit = t > 2.32 ? 1 - stageSmooth((t - 2.32) / 0.36) : 1;
    if (crestExit <= 0.01) return;

    let cx = cw * 0.5;
    let cy = ch * 0.33;
    let sz = 182;
    if (bootCrestSlot && !bootConsole.classList.contains('mbcc-hidden') && typeof bootCrestSlot.getBoundingClientRect === 'function') {
      const r = bootCrestSlot.getBoundingClientRect();
      if (r && r.width > 40 && r.height > 40) {
        cx = r.left + r.width * 0.5;
        cy = r.top + r.height * 0.5;
        sz = Math.min(r.width, r.height);
      }
    }
    const x0 = cx - sz * 0.5;
    const y0 = cy - sz * 0.5;
    const drawP = stageSmooth((t - 0.02) / 0.8);

    const drawMaskedCrestLayer = (img, direction) => {
      if (!img) return;
      if (drawP >= 0.995) {
        ctx.save();
        ctx.globalAlpha = crestExit;
        ctx.drawImage(img, x0, y0, sz, sz);
        ctx.restore();
        return;
      }
      crestCtx.clearRect(0, 0, 512, 512);
      crestCtx.globalCompositeOperation = 'source-over';
      crestCtx.drawImage(img, 0, 0, 512, 512);
      crestCtx.globalCompositeOperation = 'destination-in';

      if (direction === 'up') {
        const front = 506 - drawP * 500;
        const g = crestCtx.createLinearGradient(0, front - 12, 0, front + 24);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,1)');
        crestCtx.fillStyle = g;
        crestCtx.fillRect(0, front - 12, 512, 512 - front + 16);
      } else {
        const front = 6 + drawP * 500;
        const g = crestCtx.createLinearGradient(0, front - 24, 0, front + 12);
        g.addColorStop(0, 'rgba(255,255,255,1)');
        g.addColorStop(0.55, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        crestCtx.fillStyle = g;
        crestCtx.fillRect(0, 0, 512, front + 14);
      }
      crestCtx.globalCompositeOperation = 'source-over';

      ctx.save();
      ctx.globalAlpha = crestExit;
      ctx.drawImage(crestBuf, x0, y0, sz, sz);
      ctx.restore();
    };

    drawMaskedCrestLayer(artLayers.crestFrameBack, 'up');
    drawMaskedCrestLayer(artLayers.crestSerpents, 'down');
    drawMaskedCrestLayer(artLayers.crestFrameFront, 'up');
    drawMaskedCrestLayer(artLayers.crestKnots, 'down');
  }

  function evalGuidingCurve(cw, ch, u, strand = 0) {
    const p0 = { x: cw * 0.04, y: ch * 0.78 };
    const p1 = { x: cw * 0.34, y: ch * 0.88 };
    const p2 = { x: cw * 0.64, y: ch * 0.46 };
    const p3 = { x: cw * 0.96, y: ch * 0.14 };
    const inv = 1 - u;
    let x = inv * inv * inv * p0.x + 3 * inv * inv * u * p1.x + 3 * inv * u * u * p2.x + u * u * u * p3.x;
    let y = inv * inv * inv * p0.y + 3 * inv * inv * u * p1.y + 3 * inv * u * u * p2.y + u * u * u * p3.y;
    if (strand !== 0) {
      const wave = Math.sin(u * Math.PI * 3.0 + (strand > 0 ? 0 : Math.PI)) * 22 * Math.sin(u * Math.PI);
      y += wave;
      x += wave * 0.28;
    }
    return { x, y };
  }

  function drawStageFrame(now) {
    if (stageMode === 'hidden' || disposed || !stageCanvas || typeof stageCanvas.getContext !== 'function') return;
    const ctx = stageCanvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min((win && win.devicePixelRatio) || 1, 2);
    const cw = Math.max(320, (win && win.innerWidth) || 1280);
    const ch = Math.max(240, (win && win.innerHeight) || 800);
    if (stageCanvas.width !== Math.floor(cw * dpr) || stageCanvas.height !== Math.floor(ch * dpr)) {
      stageCanvas.width = Math.floor(cw * dpr);
      stageCanvas.height = Math.floor(ch * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const reduced = isReducedMotion();
    const gNow = getNow();
    const clockNow =
      typeof now === 'number' && Number.isFinite(now) && Math.abs(now - gNow) < 60000 ? Math.max(now, gNow) : gNow;
    const rawT = Math.max(0, (clockNow - stageStart) / 1000);
    const t = frozenPreviewTime !== null ? frozenPreviewTime : reduced ? (stageMode === 'boot' ? 8.95 : 10.6) : rawT;
    ctx.clearRect(0, 0, cw, ch);

    const SHALOM_OFFSET = 0.86;
    const ts = t - SHALOM_OFFSET;

    const panShift = stageMode === 'boot' && cw > 920 ? stageSmooth((ts - 6.72) / 0.85) * 0.095 : 0;
    const anchorX = cw * (0.5 + panShift);
    const anchorY = ch * 0.505;

    // Subtle Observatorium skylight shafts (0% blue)
    ctx.save();
    const beamAlpha =
      stageMode === 'boot'
        ? ts > 3.95
          ? 0.048
          : ts > 1.6
            ? 0.022
            : 0.016
        : Math.max(0.008, 0.05 * (1 - t / 9.2));
    ctx.fillStyle = `rgba(232, 220, 232, ${beamAlpha})`;
    for (const off of [-0.28, 0.04, 0.36]) {
      const tx = cw * (0.5 + off);
      ctx.beginPath();
      ctx.moveTo(tx - 44, 0);
      ctx.lineTo(tx + 44, 0);
      ctx.lineTo(tx - 150, ch);
      ctx.lineTo(tx - 240, ch);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    if (stageMode === 'boot') {
      // Act 1: Code Waterfall (0.84s - 2.76s)
      const wfIn = stageSmooth((t - 0.84) / 0.24);
      const wfOut = t < 2.21 ? 1 : Math.max(0, 1 - (t - 2.21) / 0.55);
      const wfFade = wfIn * wfOut;
      if (wfFade > 0.01) {
        ctx.save();
        ctx.font = '9px monospace';
        waterfallFilaments.forEach((f, idx) => {
          const headY = (((f.y + t * f.speed) % 1.45) - 0.2) * ch;
          const tailY = headY - f.len * ch;
          let fx = f.xRatio * cw;
          if (t > 2.11) {
            const pull = stageClamp01((t - 2.11) / 0.55);
            fx += (anchorX - fx) * (pull * pull) * 0.52;
          }
          const grad = ctx.createLinearGradient(fx, tailY, fx, headY);
          grad.addColorStop(0, 'transparent');
          if (f.isCrimson) {
            grad.addColorStop(0.75, `rgba(208, 42, 62, ${0.5 * wfFade})`);
            grad.addColorStop(1, `rgba(255, 198, 206, ${0.86 * wfFade})`);
          } else {
            grad.addColorStop(0.75, `rgba(216, 206, 198, ${0.28 * wfFade})`);
            grad.addColorStop(1, `rgba(246, 240, 234, ${0.75 * wfFade})`);
          }
          ctx.strokeStyle = grad;
          ctx.lineWidth = f.width;
          ctx.beginPath();
          ctx.moveTo(fx, tailY);
          ctx.lineTo(fx, headY);
          ctx.stroke();

          if (idx % 2 === 0 && headY > 0 && headY < ch) {
            ctx.fillStyle = f.isCrimson
              ? `rgba(244, 128, 142, ${0.74 * wfFade})`
              : `rgba(232, 224, 212, ${0.58 * wfFade})`;
            ctx.fillText(f.glyph, fx + 2.5, headY);
          }
        });
        ctx.restore();
      }

      // Act 0: Stationary 4-layer counter-directional MBCC crest draw
      drawBootCrestIntro(ctx, cw, ch, t);

      const bootExitFade = bootExitStartTime !== null ? Math.max(0, 1 - (t - bootExitStartTime) / 1.05) : 1;

      // Floating night embers (0% blue)
      if (ts > 1.6) {
        const emberA = stageSmooth((ts - 1.6) / 0.85) * bootExitFade;
        if (emberA > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          nightEmbers.forEach((e) => {
            const ex = ((e.xRatio + ts * e.vx + 2) % 1) * cw + Math.sin(ts * 1.1 + e.phase) * 14;
            const ey = ((e.yRatio + ts * e.vy + 4) % 1) * ch;
            const pulse = 0.55 + 0.45 * Math.sin(ts * 2.2 + e.phase);
            const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, e.r * 2.8);
            eg.addColorStop(
              0,
              e.isCrimson ? `rgba(236, 92, 114, ${0.7 * pulse * emberA})` : `rgba(246, 228, 242, ${0.62 * pulse * emberA})`
            );
            eg.addColorStop(1, 'transparent');
            ctx.fillStyle = eg;
            ctx.beginPath();
            ctx.arc(ex, ey, e.r * 2.8, 0, Math.PI * 2);
            ctx.fill();
          });
          ctx.restore();
        }
      }

      // Main registered Shalom choreography (Acts 2 - 5)
      if (ts >= 1.58 && artLayers.visionReady) {
        const exitFade = bootExitFade;
        const kenBurns = 1.0 + stageSmooth((ts - 1.65) / 11.5) * 0.048;
        const fitScale = Math.min((ch * 0.87) / layersMeta.h, (cw * 0.94) / layersMeta.w) * kenBurns;
        const drawW = layersMeta.w * fitScale;
        const drawH = layersMeta.h * fitScale;
        const dx = anchorX - drawW * 0.5;
        const dy = anchorY - drawH * 0.49;

        const ignitePulse = ts >= 3.95 && ts <= 5.65 ? Math.sin(stageClamp01((ts - 3.95) / 1.7) * Math.PI) : 0;
        const baseAura = ts < 3.95 ? stageSmooth((ts - 1.65) / 2.2) * 0.24 : 0.24 + stageSmooth((ts - 3.95) / 0.95) * 0.18;
        const auraAlpha = (baseAura + ignitePulse * 0.24) * exitFade;

        const aura = ctx.createRadialGradient(anchorX, anchorY - drawH * 0.06, 12, anchorX, anchorY, drawH * 0.62);
        aura.addColorStop(0, `rgba(210, 62, 88, ${auraAlpha * 0.92})`);
        aura.addColorStop(0.45, `rgba(128, 62, 98, ${auraAlpha * 0.56})`);
        aura.addColorStop(1, 'transparent');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(anchorX, anchorY, drawH * 0.62, 0, Math.PI * 2);
        ctx.fill();

        // Act 4: Color Shalom (or Silhouette toggle) crystallizes inside lines
        const colorReveal = stageSmooth((ts - 5.4) / 1.05);
        if (colorReveal > 0.005) {
          ctx.save();
          ctx.globalAlpha = colorReveal * (shalomStyle === 'noir' ? 0.98 : 0.96) * exitFade;
          const targetArt = shalomStyle === 'noir' ? artLayers.noirColor : artLayers.sil;
          if (targetArt) ctx.drawImage(targetArt, dx, dy, drawW, drawH);
          ctx.restore();
        }

        // Act 3: Full-body silk sheen + mirror floor
        if (ts >= 3.92) {
          const glowRise = stageSmooth((ts - 3.92) / 0.78);
          const settleT = stageSmooth((ts - 5.38) / 1.05);

          const fullAlpha = glowRise * (1 - settleT) * exitFade;
          if (fullAlpha > 0.01 && artLayers.glowFull) {
            ctx.save();
            ctx.globalAlpha = Math.min(1, fullAlpha);
            ctx.drawImage(artLayers.glowFull, dx, dy, drawW, drawH);

            const peakBloom = Math.sin(stageClamp01((ts - 4.12) / 1.26) * Math.PI);
            if (peakBloom > 0.01) {
              ctx.globalCompositeOperation = 'lighter';
              ctx.globalAlpha = peakBloom * 0.3 * exitFade;
              ctx.drawImage(artLayers.glowFull, dx, dy, drawW, drawH);
            }
            ctx.restore();
          }

          const settledRimAlpha = settleT * (shalomStyle === 'noir' ? 0.52 : 0.68) * exitFade;
          if (settledRimAlpha > 0.01 && artLayers.glowRim) {
            ctx.save();
            ctx.globalCompositeOperation = 'screen';
            ctx.globalAlpha = settledRimAlpha;
            ctx.drawImage(artLayers.glowRim, dx, dy, drawW, drawH);
            ctx.restore();
          }

          const floorY = dy + (716 / layersMeta.h) * drawH;
          const floorA = glowRise * (1 - settleT * 0.52) * 0.5 * exitFade;
          if (floorA > 0.01) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const fGrad = ctx.createLinearGradient(0, floorY, cw, floorY);
            fGrad.addColorStop(0, 'transparent');
            fGrad.addColorStop(0.2, `rgba(226, 186, 160, ${floorA * 0.34})`);
            fGrad.addColorStop(0.5, `rgba(255, 246, 234, ${floorA})`);
            fGrad.addColorStop(0.8, `rgba(226, 186, 160, ${floorA * 0.34})`);
            fGrad.addColorStop(1, 'transparent');
            ctx.fillStyle = fGrad;
            ctx.fillRect(0, floorY - 0.9, cw, 1.8);
            ctx.restore();
          }
        }

        // Act 2: Pure-black progressive Hair -> Upper -> Lower strokes (ZERO pre-outline)
        const linesFadeOnColor = ts > 5.38 ? 1 - stageSmooth((ts - 5.38) / 0.88) : 1;
        if (ts >= 1.6 && linesFadeOnColor > 0.01) {
          const pHair = stageSmooth((ts - 1.62) / 0.9);
          const pUpper = stageSmooth((ts - 2.22) / 1.0);
          const pLower = stageSmooth((ts - 2.92) / 1.03);
          const lineAlpha = 0.96 * linesFadeOnColor * exitFade;

          drawProgressiveStrokeLayer(ctx, artLayers.lineHair, dx, dy, drawW, drawH, pHair, 'hair', lineAlpha);
          drawProgressiveStrokeLayer(ctx, artLayers.lineUpper, dx, dy, drawW, drawH, pUpper, 'upper', lineAlpha);
          drawProgressiveStrokeLayer(ctx, artLayers.lineLower, dx, dy, drawW, drawH, pLower, 'lower', lineAlpha);

          drawStrokeSparks(ctx, layersMeta.strokeSparks.hair, pHair, dx, dy, drawW, drawH, 0.95 * exitFade, 'rose');
          drawStrokeSparks(ctx, layersMeta.strokeSparks.upper, pUpper, dx, dy, drawW, drawH, 0.92 * exitFade, 'pearl');
          drawStrokeSparks(ctx, layersMeta.strokeSparks.lower, pLower, dx, dy, drawW, drawH, 0.9 * exitFade, 'pearl');
        }

        // Act 3 -> 4 Schorl handoff: Wireframe Schorl + Cross-Glint -> Live 3D Schorl
        if (ts >= 3.92) {
          const glowRise = stageSmooth((ts - 3.92) / 0.78);
          const schorlX = dx + (layersMeta.schorlCenter.x / layersMeta.w) * drawW;
          const schorlY = dy + (layersMeta.schorlCenter.y / layersMeta.h) * drawH + Math.sin(ts * 1.9) * 4.5;

          const wireSchorlAlpha = glowRise * (1 - stageSmooth((ts - 5.42) / 0.65)) * exitFade;
          if (wireSchorlAlpha > 0.01) {
            drawWireframeSchorl(ctx, schorlX, schorlY, 27 * (0.86 + 0.14 * glowRise), ts * 0.9, wireSchorlAlpha);
          }

          if (ts >= 4.22 && ts <= 5.64) {
            const fp = stageClamp01((ts - 4.22) / 1.42);
            const flarePow = Math.sin(fp * Math.PI);
            drawAnamorphicStarFlare(ctx, schorlX, schorlY, 108 * (0.55 + 0.55 * flarePow), flarePow * 0.92 * exitFade, 'champagne');
            const tipX = dx + (584 / layersMeta.w) * drawW;
            const tipY = dy + (154 / layersMeta.h) * drawH;
            drawAnamorphicStarFlare(ctx, tipX, tipY, 32 * flarePow, flarePow * 0.4 * exitFade, 'champagne');
          }

          if (ts >= 5.44) {
            const s3d = stageSmooth((ts - 5.44) / 0.72) * exitFade;
            ctx.save();
            ctx.beginPath();
            ctx.arc(schorlX, schorlY, 34 * (0.75 + 0.25 * s3d), 0, Math.PI * 2);
            ctx.strokeStyle = `rgba(200, 43, 63, ${0.32 * s3d})`;
            ctx.setLineDash([3, 4]);
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.restore();
            drawSchorlCrystal(ctx, schorlX, schorlY, 26 * (0.84 + 0.16 * s3d), ts * 1.05, s3d, 'idle', false);
          }
        }
      }

      // Act 5: Bright Guiding Light-Line + 4-Petal Crystal Flowers
      if (ts >= 6.72 && bootExitFade > 0.01) {
        const rt = ts - 6.72;
        const headU = Math.min(1.16, rt / 2.25);
        const exitFade = bootExitFade;

        if (headU > 0.02 && headU < 1.14) {
          const tailStart = Math.max(0, headU - 0.52);
          const tailEnd = Math.min(1, headU);
          if (tailEnd > tailStart) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            const steps = 48;

            for (const strand of [-1, 1]) {
              for (let s = 0; s < steps; s++) {
                const u0 = tailStart + ((tailEnd - tailStart) * s) / steps;
                const u1 = tailStart + ((tailEnd - tailStart) * (s + 1)) / steps;
                const pt0 = evalGuidingCurve(cw, ch, u0, strand);
                const pt1 = evalGuidingCurve(cw, ch, u1, strand);
                const frac = s / steps;
                const a = Math.sin(frac * Math.PI) * 0.52 * exitFade;
                ctx.strokeStyle = strand > 0 ? `rgba(255, 240, 246, ${a})` : `rgba(232, 92, 118, ${a * 0.85})`;
                ctx.lineWidth = 1.0 + frac * 2.6;
                ctx.lineCap = 'round';
                ctx.beginPath();
                ctx.moveTo(pt0.x, pt0.y);
                ctx.lineTo(pt1.x, pt1.y);
                ctx.stroke();
              }
            }

            for (let s = 0; s < steps; s++) {
              const u0 = tailStart + ((tailEnd - tailStart) * s) / steps;
              const u1 = tailStart + ((tailEnd - tailStart) * (s + 1)) / steps;
              const pt0 = evalGuidingCurve(cw, ch, u0, 0);
              const pt1 = evalGuidingCurve(cw, ch, u1, 0);
              const frac = s / steps;
              const a = Math.sin(frac * Math.PI) * 0.88 * exitFade;

              ctx.strokeStyle = `rgba(224, 96, 122, ${a * 0.36})`;
              ctx.lineWidth = 4 + frac * 18;
              ctx.lineCap = 'round';
              ctx.beginPath();
              ctx.moveTo(pt0.x, pt0.y);
              ctx.lineTo(pt1.x, pt1.y);
              ctx.stroke();

              ctx.strokeStyle = `rgba(255, 240, 242, ${a * 0.84})`;
              ctx.lineWidth = 2.2 + frac * 8.2;
              ctx.beginPath();
              ctx.moveTo(pt0.x, pt0.y);
              ctx.lineTo(pt1.x, pt1.y);
              ctx.stroke();

              ctx.strokeStyle = `rgba(255, 254, 255, ${a})`;
              ctx.lineWidth = 1.4 + frac * 3.6;
              ctx.beginPath();
              ctx.moveTo(pt0.x, pt0.y);
              ctx.lineTo(pt1.x, pt1.y);
              ctx.stroke();
            }

            if (headU <= 1.0) {
              const headPt = evalGuidingCurve(cw, ch, headU, 0);
              drawAnamorphicStarFlare(ctx, headPt.x, headPt.y, 88, 0.96 * exitFade, 'champagne');
            }
            ctx.restore();
          }
        }

        ribbonBlossoms.forEach((b) => {
          const dt = headU - b.spawnU;
          if (dt <= 0) return;
          const age = Math.max(0, rt - b.spawnU * 2.25);
          const lifeA = Math.min(1, age / 0.3) * Math.max(0, 1 - age / 6.2) * exitFade;
          if (lifeA <= 0.01) return;
          const origin = evalGuidingCurve(cw, ch, b.spawnU, 0);
          const bx = origin.x + b.offsetX + b.driftX * age * 0.42 + Math.sin(t * 1.7 + b.rot) * 16;
          const by = origin.y + b.offsetY + b.driftY * age * 0.38 - age * age * 2.8;
          if (b.isFlower) {
            const tiltS = 0.5 + 0.5 * Math.abs(Math.cos(t * 1.45 + b.rot));
            drawFourPetalFlower(
              ctx,
              bx,
              by,
              b.size * (0.48 + 0.52 * Math.min(1, age / 0.4)),
              b.rot + age * b.spin * 0.72,
              tiltS,
              lifeA * 0.96,
              b.centerTone
            );
          } else {
            ctx.fillStyle = `rgba(255, 246, 252, ${lifeA * 0.95})`;
            ctx.beginPath();
            ctx.arc(bx, by, 2.2, 0, Math.PI * 2);
            ctx.fill();
          }
        });

        if (rt > 1.4) {
          const holdA = stageSmooth((rt - 1.4) / 1.4) * 0.58 * exitFade;
          bootHoldBlossoms.forEach((f) => {
            const hx = (((f.xRatio + rt * f.vx) % 1.12) - 0.06) * cw;
            const hy = (((f.yRatio + rt * f.vy + 10) % 1.12) - 0.06) * ch;
            const tiltS = 0.48 + 0.52 * Math.abs(Math.sin(t * 1.25 + f.phase));
            drawFourPetalFlower(ctx, hx, hy, f.size, f.rot + rt * f.spin, tiltS, holdA, f.centerTone);
          });
        }
      }
    } else if (stageMode === 'shutdown') {
      const sleepAnchorX = cw > 920 ? cw * 0.595 : cw * 0.52;
      const sleepAnchorY = ch * 0.505;
      const slowRecede = 1.02 - stageSmooth(t / 10.5) * 0.035;
      const fitScale = Math.min((ch * 0.87) / layersMeta.h, (cw * 0.94) / layersMeta.w) * slowRecede;
      const drawW = layersMeta.w * fitScale;
      const drawH = layersMeta.h * fitScale;
      const dx = sleepAnchorX - drawW * 0.5;
      const dy = sleepAnchorY - drawH * 0.49;

      const monoMix = stageSmooth(t / 3.25);
      const dissolveProg = stageSmooth((t - 3.4) / 6.8);

      const auraFade = 1 - stageSmooth((t - 6.8) / 3.8);
      if (auraFade > 0.01) {
        const aura = ctx.createRadialGradient(sleepAnchorX, sleepAnchorY - drawH * 0.06, 12, sleepAnchorX, sleepAnchorY, drawH * 0.58);
        const rA = Math.round(175 * (1 - monoMix) + 148 * monoMix);
        const gA = Math.round(52 * (1 - monoMix) + 142 * monoMix);
        const bA = Math.round(78 * (1 - monoMix) + 148 * monoMix);
        aura.addColorStop(0, `rgba(${rA}, ${gA}, ${bA}, ${(0.24 - monoMix * 0.11) * auraFade})`);
        aura.addColorStop(1, 'transparent');
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(sleepAnchorX, sleepAnchorY, drawH * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }

      const floorFade = (1 - stageSmooth((t - 0.85) / 2.55)) * 0.44;
      if (floorFade > 0.01 && artLayers.glowRim) {
        ctx.save();
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = floorFade;
        ctx.drawImage(artLayers.glowRim, dx, dy, drawW, drawH);
        ctx.restore();
      }

      const seaGlobalFade = t > 10.75 ? Math.max(0, 1 - (t - 10.75) / 2.6) : 1;
      for (const f of seaFlowers) {
        if (f.tier !== 'bg') continue;
        const ft = t - f.delay;
        if (ft <= 0) continue;
        const appear = Math.min(1, ft / 0.85);
        const fx = f.xRatio * cw + ft * f.vx * cw * 0.36 + Math.sin(t * 1.0 + f.phase) * 20;
        const fy = f.yRatio * ch + ft * f.vy * ch * 0.36 + Math.cos(t * 0.85 + f.phase) * 12;
        const tiltS = 0.48 + 0.52 * Math.abs(Math.sin(t * 1.0 + f.phase));
        drawFourPetalFlower(
          ctx,
          fx,
          fy,
          f.size * (0.45 + 0.55 * appear),
          f.rot + ft * f.spin,
          tiltS,
          appear * f.alphaCap * seaGlobalFade,
          f.centerTone
        );
      }

      if (artLayers.visionReady && dissolveProg < 0.998) {
        drawShutdownDissolveFigure(ctx, dx, dy, drawW, drawH, monoMix, dissolveProg);
      }

      const schorlSleepA = (1 - stageSmooth((t - 1.1) / 3.1)) * 0.85;
      if (schorlSleepA > 0.01) {
        const schorlX = dx + (layersMeta.schorlCenter.x / layersMeta.w) * drawW;
        const schorlY = dy + (layersMeta.schorlCenter.y / layersMeta.h) * drawH + Math.sin(t * 1.2) * 3.5;
        drawSchorlCrystal(ctx, schorlX, schorlY, 25, t * 0.45, schorlSleepA, 'idle', false);
      }

      for (const f of bodyDissolveFlowers) {
        const age = t - f.spawnT;
        if (age <= 0 || age > f.lifeDur) continue;
        const appear = stageSmooth(age / 0.42);
        const fadeOut = age > f.lifeDur * 0.58 ? 1 - stageSmooth((age - f.lifeDur * 0.58) / (f.lifeDur * 0.42)) : 1;
        const a = appear * fadeOut * f.alphaCap;
        if (a <= 0.01) continue;
        const bx = dx + (f.sx / layersMeta.w) * drawW + f.vx * age * (0.5 + age * 0.1) + Math.sin(age * 1.6 + f.phase) * f.swayAmp;
        const by = dy + (f.sy / layersMeta.h) * drawH + f.vy * age * (0.55 + age * 0.09) - age * age * 4.5;
        const tiltS = 0.44 + 0.56 * Math.abs(Math.cos(age * 1.35 + f.phase));
        drawFourPetalFlower(ctx, bx, by, f.size * (0.34 + 0.66 * appear), f.rot + age * f.spin, tiltS, a, f.centerTone);
      }

      for (const f of seaFlowers) {
        if (f.tier === 'bg') continue;
        const ft = t - f.delay;
        if (ft <= 0) continue;
        const appear = Math.min(1, ft / 0.85);
        const fx = f.xRatio * cw + ft * f.vx * cw * 0.4 + Math.sin(t * 1.05 + f.phase) * 24;
        const fy = f.yRatio * ch + ft * f.vy * ch * 0.4 + Math.cos(t * 0.9 + f.phase) * 14;
        const tiltS = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.05 + f.phase));
        drawFourPetalFlower(
          ctx,
          fx,
          fy,
          f.size * (0.45 + 0.55 * appear),
          f.rot + ft * f.spin,
          tiltS,
          appear * f.alphaCap * seaGlobalFade,
          f.centerTone
        );
      }

      if (t > 9.9) {
        const remA = stageSmooth((t - 9.9) / 1.8) * 0.46;
        for (const f of sleepRemnantFlowers) {
          const rx = (((f.xRatio + t * f.vx) % 1.12) - 0.06) * cw;
          const ry = (((f.yRatio + t * f.vy + 10) % 1.12) - 0.06) * ch;
          const tiltS = 0.48 + 0.52 * Math.abs(Math.sin(t * 1.1 + f.phase));
          drawFourPetalFlower(ctx, rx, ry, f.size, f.rot + t * f.spin, tiltS, remA, f.centerTone);
        }
      }

      if (subtitlePetals.length > 0) {
        for (const p of subtitlePetals) {
          const age = t - p.spawnT;
          if (age <= 0 || age > p.lifeDur) continue;
          const appear = stageSmooth(age / 0.25);
          const fade = 1 - stageSmooth((age - p.lifeDur * 0.42) / (p.lifeDur * 0.58));
          const a = appear * fade * p.alphaCap;
          if (a <= 0.01) continue;
          const px = cw * p.xRatio + p.vx * age + Math.sin(age * 2.0 + p.phase) * 10;
          const py = ch - 78 + p.yOff + p.vy * age - age * age * 4.5;
          const tiltS = 0.46 + 0.54 * Math.abs(Math.cos(age * 1.6 + p.phase));
          drawFourPetalFlower(ctx, px, py, p.size * (0.45 + 0.55 * appear), p.rot + age * p.spin, tiltS, a, p.centerTone);
        }
      }
    }

    if (frozenPreviewTime === null && !reduced && win && typeof win.requestAnimationFrame === 'function') {
      stageRaf = win.requestAnimationFrame(drawStageFrame);
    }
  }

  function play(mode = 'boot', { jumpToTime = null } = {}) {
    if (disposed) return;
    stageSessionId += 1;
    const session = stageSessionId;
    bootExitStartTime = null;
    subtitlePetals = [];
    voiceBlockedHint = false;
    clearTimers();
    if (voice) voice.stop();
    if (!overlay.parentNode && doc.body) {
      doc.body.appendChild(overlay);
    }

    frozenPreviewTime = typeof jumpToTime === 'number' ? jumpToTime : null;
    stageMode = mode === 'shutdown' ? 'shutdown' : 'boot';
    stageStart = getNow();
    overlay.classList.remove('mbcc-stage-hidden');
    const reduced = isReducedMotion();

    if (stageMode === 'boot') {
      eyebrowEl.textContent = 'MINOS // ANTIGRAVITY V2 CINEMA STARTUP';
      seqTagEl.textContent = '[BOOT-SEQ · V2 CINEMA]';
      wakeWrap.classList.add('mbcc-hidden');
      btnSkip.classList.remove('mbcc-hidden');
      revealCard.classList.remove('mbcc-visible');
      revealCard.classList.add('mbcc-hidden');
      revealTag.textContent = '验证通过 · 投影同步 100%';
      setBootDossierTitle();
      revealQuote.textContent = '“你好，忙碌的一天要开始了，需要我帮忙吗？还是说，你更想要鼓励？”';
      setSubtitle('', false);
      syncStyleButton();
      syncVoiceControls();

      if (frozenPreviewTime !== null) {
        cinemaSubWrap.classList.add('mbcc-instant-snap');
        revealCard.classList.add('mbcc-instant-snap');
        voiceBadgeEl.classList.add('mbcc-instant-snap');
        bootConsole.classList.add('mbcc-instant-snap');
        bootSelfCheckBody.classList.add('mbcc-instant-snap');

        if (frozenPreviewTime < 0.86) {
          bootConsole.classList.remove('mbcc-hidden', 'mbcc-stage-dissolving');
          bootSelfCheckBody.classList.remove('mbcc-visible');
          if (stageWm.style) stageWm.style.opacity = '0';
          phaseHintEl.textContent = 'V2 CINEMA // ACT 0 · MBCC 局徽双向绘制（外框自下而上 × 蛇身自上而下）';
        } else if (frozenPreviewTime < 2.4) {
          bootConsole.classList.remove('mbcc-hidden', 'mbcc-stage-dissolving');
          bootSelfCheckBody.classList.add('mbcc-visible');
          if (stageWm.style) stageWm.style.opacity = '0';
          if (progressBar.style) progressBar.style.width = '92%';
          stepEls.forEach((stepEl, idx) => {
            stepEl.setAttribute('data-state', idx < 3 ? 'pass' : 'active');
            const st = stepEl.querySelector('.mbcc-step-status');
            if (st) st.textContent = idx < 3 ? '[PASS]' : '[SYNC]';
          });
          clearChildren(bootLog);
          appendLogLine('[MBCC]', 'CREST LOCKED', 'crimson');
          appendLogLine('[SYS ]', 'WATERFALL STREAM LOCKED', 'muted');
          appendLogLine('[INK ]', 'PROGRESSIVE STROKES READY', 'muted');
          appendLogLine('[GLOW]', 'OBSIDIAN SILK LUMEN ARMED', 'muted');
          phaseHintEl.textContent = 'V2 CINEMA // ACT 1 · 局徽定型 · 终端自检与代码瀑布流';
        } else {
          bootConsole.classList.add('mbcc-hidden');
          if (stageWm.style) stageWm.style.opacity = frozenPreviewTime >= 4.81 ? '0.075' : '0.032';
          if (frozenPreviewTime < 4.81) {
            phaseHintEl.textContent = 'V2 CINEMA // ACT 2 · 纯黑起笔 · 头发与衣服线条逐步绘制';
          } else if (frozenPreviewTime < 6.31) {
            phaseHintEl.textContent = 'V2 CINEMA // ACT 3 · 线条定型不变 · 全身亮起丝缎光晕';
          } else if (frozenPreviewTime < 7.66) {
            phaseHintEl.textContent = 'V2 CINEMA // ACT 4 · 光芒稳定 · 人物带色彩显现';
          } else {
            phaseHintEl.textContent = 'V2 CINEMA // ACT 5 · 亮色引导线花 · 英文登场语音';
            revealCard.classList.remove('mbcc-hidden');
            revealCard.classList.add('mbcc-visible');
            setSubtitle("You like being with me? Don't worry, I won't leave.", true, { tone: 'boot' });
          }
        }
        syncVoiceControls();
        drawStageFrame(stageStart);
        return;
      }

      cinemaSubWrap.classList.remove('mbcc-instant-snap');
      revealCard.classList.remove('mbcc-instant-snap');
      voiceBadgeEl.classList.remove('mbcc-instant-snap');
      bootConsole.classList.remove('mbcc-instant-snap');
      bootSelfCheckBody.classList.remove('mbcc-instant-snap');

      bootConsole.classList.remove('mbcc-hidden', 'mbcc-stage-dissolving');
      bootSelfCheckBody.classList.toggle('mbcc-visible', reduced);
      if (stageWm.style) stageWm.style.opacity = '0';
      if (progressBar.style) progressBar.style.width = '18%';
      bootGreeting.textContent = '局长，欢迎回来。正在校验终端链路…';
      phaseHintEl.textContent = reduced
        ? 'V2 CINEMA // 减弱动态 · 快速校验'
        : 'V2 CINEMA // ACT 0 · MBCC 局徽双向绘制（外框自下而上 × 蛇身自上而下）';

      stepEls.forEach((stepEl, idx) => {
        stepEl.setAttribute('data-state', idx === 0 ? 'active' : 'wait');
        const st = stepEl.querySelector('.mbcc-step-status');
        if (st) st.textContent = '[WAIT]';
      });
      clearChildren(bootLog);
      appendLogLine('[MBCC]', 'INIT V2 CINEMA STAGE', 'crimson');

      if (!reduced) {
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
            bootSelfCheckBody.classList.add('mbcc-visible');
            phaseHintEl.textContent = 'V2 CINEMA // ACT 1 · 局徽定型 · 终端自检与代码瀑布流';
          }, 860)
        );
      }

      const checkTimeline = reduced
        ? [
            { delay: 20, step: 0, pct: '44%', tag: '[SYS ]', msg: 'WATERFALL STREAM LOCKED', tone: 'muted' },
            { delay: 60, step: 1, pct: '72%', tag: '[INK ]', msg: 'PROGRESSIVE STROKES READY', tone: 'muted' },
            { delay: 100, step: 2, pct: '92%', tag: '[GLOW]', msg: 'OBSIDIAN SILK LUMEN ARMED', tone: 'crimson' },
            { delay: 140, step: 3, pct: '100%', tag: '[PASS]', msg: '验证通过，准备投影 S-017', tone: 'bright' }
          ]
        : [
            { delay: 1080, step: 0, pct: '44%', tag: '[SYS ]', msg: 'WATERFALL STREAM LOCKED', tone: 'muted' },
            { delay: 1400, step: 1, pct: '72%', tag: '[INK ]', msg: 'PROGRESSIVE STROKES READY', tone: 'muted' },
            { delay: 1740, step: 2, pct: '92%', tag: '[GLOW]', msg: 'OBSIDIAN SILK LUMEN ARMED', tone: 'crimson' },
            { delay: 2080, step: 3, pct: '100%', tag: '[PASS]', msg: '验证通过，准备投影 S-017', tone: 'bright' }
          ];

      for (const item of checkTimeline) {
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
            const stepEl = stepEls[item.step];
            if (stepEl) {
              stepEl.setAttribute('data-state', 'pass');
              const st = stepEl.querySelector('.mbcc-step-status');
              if (st) st.textContent = '[PASS]';
            }
            if (progressBar.style) progressBar.style.width = item.pct;
            appendLogLine(item.tag, item.msg, item.tone);
            if (item.step === 3 && audio) {
              if (typeof audio.playChord === 'function') audio.playChord('pass');
              else audio.playTone('boot');
            }
          }, item.delay)
        );
      }

      // Dissolve self-check console -> enter Shalom acts
      stageTimers.push(
        setTimeout(() => {
          if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
          bootConsole.classList.add('mbcc-stage-dissolving');
          if (stageWm.style) stageWm.style.opacity = '0.032';
          phaseHintEl.textContent = 'V2 CINEMA // ACT 2 · 纯黑起笔 · 头发与衣服线条逐步绘制';
        }, reduced ? 210 : 2320)
      );

      stageTimers.push(
        setTimeout(() => {
          if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
          bootConsole.classList.add('mbcc-hidden');
        }, reduced ? 270 : 2740)
      );

      if (!reduced) {
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
            if (stageWm.style) stageWm.style.opacity = '0.075';
            phaseHintEl.textContent = 'V2 CINEMA // ACT 3 · 线条定型不变 · 全身亮起丝缎光晕';
            if (audio && typeof audio.playChord === 'function') audio.playChord('ignite');
          }, 4810)
        );

        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
            phaseHintEl.textContent = 'V2 CINEMA // ACT 4 · 光芒稳定 · 人物带色彩显现';
          }, 6310)
        );
      }

      // Act 5: Guiding flowers + Dossier + Champagne-Gold Subtitle + Voice-Synced Exit
      let bootExitTriggered = false;
      const triggerBootExit = () => {
        if (bootExitTriggered || disposed || session !== stageSessionId || stageMode !== 'boot') return;
        bootExitTriggered = true;
        bootExitStartTime = (getNow() - stageStart) / 1000;
        phaseHintEl.textContent = 'V2 CINEMA // ACT 6 · 无缝进入局徽毛玻璃待机界面';
        revealCard.classList.remove('mbcc-visible');
        setSubtitle('', false);
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId) return;
            hide({ silent: true, keepVoice: false, triggerStandbyEnter: true });
          }, reduced ? 120 : 1050)
        );
      };

      stageTimers.push(
        setTimeout(() => {
          if (disposed || session !== stageSessionId || stageMode !== 'boot') return;
          if (stageWm.style) stageWm.style.opacity = '0.075';
          phaseHintEl.textContent = 'V2 CINEMA // ACT 5 · 亮色引导线花 · 瑟琳原声登场';
          revealCard.classList.remove('mbcc-hidden');
          revealCard.classList.add('mbcc-visible');
          setSubtitle("You like being with me? Don't worry, I won't leave.", true, { tone: 'boot' });

          const scheduleFallbackHold = (ms) => {
            stageTimers.push(
              setTimeout(() => {
                if (disposed || session !== stageSessionId) return;
                if (voice && voice.getActiveSlot() === 'boot') return;
                triggerBootExit();
              }, ms)
            );
          };

          const started = voice
            ? voice.play('boot', {
                onDone: () => {
                  if (disposed || session !== stageSessionId) return;
                  stageTimers.push(setTimeout(triggerBootExit, reduced ? 120 : 450));
                },
                onBlocked: () => {
                  if (disposed || session !== stageSessionId) return;
                  voiceBlockedHint = true;
                  syncVoiceControls();
                  scheduleFallbackHold(reduced ? 650 : 6850);
                }
              })
            : false;

          if (!started) {
            scheduleFallbackHold(reduced ? 650 : 6850);
          } else {
            scheduleFallbackHold(reduced ? 720 : 7200);
            stageTimers.push(setTimeout(triggerBootExit, 11000));
          }
          syncVoiceControls();
        }, reduced ? 300 : 7660)
      );
    } else {
      // Shutdown 3-Phase Choreography (Voice-Synced to 11.17s Final Freedom)
      eyebrowEl.textContent = 'MINOS // STANDBY DISENGAGE';
      seqTagEl.textContent = '[SLEEP-SEQ · S-017]';
      bootConsole.classList.add('mbcc-hidden');
      btnSkip.classList.add('mbcc-hidden');
      setSubtitle('', false);
      if (stageWm.style) stageWm.style.opacity = '0.06';
      revealTag.textContent = 'STANDBY // 链路归档休眠';
      setPlainDossierTitle('茶凉，夜深');
      revealQuote.textContent = '“……今天就到这里吧。茶已经凉了，你也该休息了。明天见，局长。”';
      revealCard.classList.remove('mbcc-hidden');
      syncStyleButton();
      syncVoiceControls();

      const shutdownVoiceEnabled = Boolean(voice && voice.isSlotEnabled('shutdown'));

      if (frozenPreviewTime !== null) {
        revealCard.classList.add('mbcc-instant-snap', 'mbcc-visible');
        cinemaSubWrap.classList.add('mbcc-instant-snap');
        if (frozenPreviewTime < 3.4) {
          phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 1 · 人物渐暗褪色为黑白';
          wakeWrap.classList.add('mbcc-hidden');
          if (shutdownVoiceEnabled) setSubtitle("Life's path is unforgiving.", true, { tone: 'shutdown' });
        } else if (frozenPreviewTime < 10.2) {
          phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 2 · 自下而上消融 · 化作四瓣白花海';
          wakeWrap.classList.add('mbcc-hidden');
          if (shutdownVoiceEnabled) {
            setSubtitle('Yet may we both find...', true, { tone: 'shutdown', delayedTail: 'final freedom.' });
            revealShutdownSubtitleTail();
          }
        } else {
          phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 3 · 整个人化作漫天白花海消逝';
          wakeWrap.classList.remove('mbcc-hidden');
          setSubtitle('', false);
        }
        drawStageFrame(stageStart);
        return;
      }

      revealCard.classList.remove('mbcc-instant-snap');
      cinemaSubWrap.classList.remove('mbcc-instant-snap');
      revealCard.classList.add('mbcc-visible');
      wakeWrap.classList.add('mbcc-hidden');

      if (shutdownVoiceEnabled && !reduced) {
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || !voice || !voice.isSlotEnabled('shutdown')) return;
            setSubtitle("Life's path is unforgiving.", true, { tone: 'shutdown' });
          }, 300)
        );
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || !voice || !voice.isSlotEnabled('shutdown')) return;
            disperseShutdownSubtitle((getNow() - stageStart) / 1000, 12, 0.16);
          }, 3280)
        );
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || !voice || !voice.isSlotEnabled('shutdown')) return;
            setSubtitle('Yet may we both find...', true, { tone: 'shutdown', delayedTail: 'final freedom.' });
          }, 3950)
        );
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || !voice || !voice.isSlotEnabled('shutdown')) return;
            revealShutdownSubtitleTail();
          }, 6950)
        );
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId || !voice || !voice.isSlotEnabled('shutdown')) return;
            disperseShutdownSubtitle((getNow() - stageStart) / 1000, 20, 0.24);
          }, 9850)
        );
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId) return;
            setSubtitle('', false);
          }, 11350)
        );
      } else if (shutdownVoiceEnabled && reduced) {
        setSubtitle('Yet may we both find...', true, { tone: 'shutdown', delayedTail: 'final freedom.' });
        revealShutdownSubtitleTail();
      }

      // Dual-gate Wake Reveal: wait for BOTH dissolve completion AND full 11.17s shutdown voice
      let shutdownVisualDone = false;
      let shutdownVoiceDone = false;
      const maybeRevealWake = () => {
        if (disposed || session !== stageSessionId || stageMode !== 'shutdown') return;
        if (shutdownVisualDone && shutdownVoiceDone) {
          wakeWrap.classList.remove('mbcc-hidden');
        }
      };

      if (shutdownVoiceEnabled) {
        const started = voice.play('shutdown', {
          onDone: () => {
            if (disposed || session !== stageSessionId) return;
            stageTimers.push(
              setTimeout(() => {
                shutdownVoiceDone = true;
                maybeRevealWake();
              }, reduced ? 40 : 250)
            );
          },
          onBlocked: () => {
            if (disposed || session !== stageSessionId) return;
            stageTimers.push(
              setTimeout(() => {
                shutdownVoiceDone = true;
                maybeRevealWake();
              }, reduced ? 360 : 11350)
            );
          }
        });
        if (!started) {
          stageTimers.push(
            setTimeout(() => {
              shutdownVoiceDone = true;
              maybeRevealWake();
            }, reduced ? 360 : 11350)
          );
        } else {
          stageTimers.push(
            setTimeout(() => {
              if (voice && voice.getActiveSlot() === 'shutdown') return;
              shutdownVoiceDone = true;
              maybeRevealWake();
            }, reduced ? 380 : 11400)
          );
          stageTimers.push(
            setTimeout(() => {
              shutdownVoiceDone = true;
              maybeRevealWake();
            }, 15000)
          );
        }
      } else {
        if (audio) {
          if (typeof audio.playChord === 'function') audio.playChord('sleep');
          else audio.playTone('shutdown');
        }
        stageTimers.push(
          setTimeout(() => {
            shutdownVoiceDone = true;
            maybeRevealWake();
          }, reduced ? 360 : 11350)
        );
      }

      phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 1 · 人物渐暗褪色为黑白';
      if (!reduced) {
        stageTimers.push(
          setTimeout(() => {
            if (disposed || session !== stageSessionId) return;
            phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 2 · 自下而上消融 · 化作四瓣白花海';
          }, 3400)
        );
      }
      stageTimers.push(
        setTimeout(() => {
          if (disposed || session !== stageSessionId) return;
          phaseHintEl.textContent = 'SLEEP-SEQ // PHASE 3 · 整个人化作漫天白花海消逝';
          if (stageWm.style) stageWm.style.opacity = '0.03';
          shutdownVisualDone = true;
          maybeRevealWake();
        }, reduced ? 320 : 10250)
      );
    }

    drawStageFrame(stageStart);
  }

  function setShalomStyle(nextStyle) {
    const normalized = nextStyle === 'silhouette' ? 'silhouette' : 'noir';
    if (normalized === shalomStyle) return shalomStyle;
    shalomStyle = normalized;
    syncStyleButton();
    return shalomStyle;
  }

  const onKeyDown = (e) => {
    if (e && e.key === 'Escape' && stageMode !== 'hidden') {
      if (typeof e.preventDefault === 'function') e.preventDefault();
      if (typeof e.stopPropagation === 'function') e.stopPropagation();
      hide({ keepVoice: false });
    }
  };
  const onSkip = () => hide({ keepVoice: false });
  const onWake = () => play('boot');
  const onDismiss = () => hide({ keepVoice: false });
  const onStyleClick = () => {
    const next = setShalomStyle(shalomStyle === 'noir' ? 'silhouette' : 'noir');
    if (onStyleChange) {
      try {
        onStyleChange(next);
      } catch {
        // Ignore
      }
    }
    if (audio) audio.playTone('tick');
  };
  const onStageVoiceClick = () => {
    if (!voice) return;
    const curSlot = stageMode === 'shutdown' ? 'shutdown' : 'boot';
    const nextOn = voice.toggleSlot(curSlot);
    if (!nextOn && curSlot === 'shutdown') {
      setSubtitle('', false);
    }
    syncVoiceControls();
    if (audio) audio.playTone('tick');
  };

  let unsubVoice = null;
  if (voice && typeof voice.subscribe === 'function') {
    unsubVoice = voice.subscribe(() => {
      if (!disposed) syncVoiceControls();
    });
  }

  btnSkip.addEventListener('click', onSkip);
  btnWake.addEventListener('click', onWake);
  btnDismiss.addEventListener('click', onDismiss);
  btnStageStyle.addEventListener('click', onStyleClick);
  btnStageVoice.addEventListener('click', onStageVoiceClick);
  if (typeof doc.addEventListener === 'function') {
    doc.addEventListener('keydown', onKeyDown);
  }

  syncStyleButton();
  syncVoiceControls();

  return {
    element: overlay,
    playBoot: (opts = {}) => play('boot', opts),
    playShutdown: (opts = {}) => play('shutdown', opts),
    hide,
    setShalomStyle,
    getShalomStyle: () => shalomStyle,
    updateLayers: loadVisionLayers,
    syncVoiceControls,
    getState: () => stageMode,
    dispose() {
      if (disposed) return;
      disposed = true;
      stageSessionId += 1;
      clearTimers();
      if (unsubVoice) {
        unsubVoice();
        unsubVoice = null;
      }
      btnSkip.removeEventListener('click', onSkip);
      btnWake.removeEventListener('click', onWake);
      btnDismiss.removeEventListener('click', onDismiss);
      btnStageStyle.removeEventListener('click', onStyleClick);
      btnStageVoice.removeEventListener('click', onStageVoiceClick);
      if (typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('keydown', onKeyDown);
      }
      // Release offscreen canvas & decoded image references cleanly
      strokeBuf.width = 0;
      strokeBuf.height = 0;
      crestBuf.width = 0;
      crestBuf.height = 0;
      for (const k of Object.keys(artLayers)) {
        if (k === 'crestReady' || k === 'visionReady') artLayers[k] = false;
        else artLayers[k] = null;
      }
      subtitlePetals = [];
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    }
  };
}
