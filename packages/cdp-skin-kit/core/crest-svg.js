/**
 * Precision Vector Builder for the MBCC (Minos Bureau of Crisis Control) Engraved Crest.
 * Pure SVG math (zero raster dependencies), adapting cleanly to both dark and light themes via `currentColor`.
 *
 * Uses a single declarative SVG node tree shared by both `buildMBCCCrestSVG` (string)
 * and `buildMBCCCrestElement` (Trusted-Types-safe `createElementNS` DOM builder — zero `innerHTML`).
 */

export function evalCubic(p0, p1, p2, p3, t) {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y
  };
}

export function evalCubicTangent(p0, p1, p2, p3, t) {
  const u = 1 - t;
  const dx = 3 * u * u * (p1.x - p0.x) + 6 * u * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
  const dy = 3 * u * u * (p1.y - p0.y) + 6 * u * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

const SVG_NS = 'http://www.w3.org/2000/svg';

function crestFmt(n) {
  return Number(n).toFixed(1);
}

/**
 * Generates an anatomical ribbed serpent coil along a cubic Bezier spline:
 * - Solid tubular body masked by `maskFill`
 * - Curved ventral/lateral scute ribs sweeping cleanly across the cylinder
 * - Sculpted longitudinal dorsal contour & luminous outer scute chevrons
 */
function buildRibbedSerpentData(p0, p1, p2, p3, halfW, ribCount, options = {}) {
  const {
    taperStart = 0.84,
    taperEnd = 0.84,
    ridgeSide = 1, // +1 puts bright scute highlights on left normal side, -1 on right normal side
    notchScale = 2.2
  } = options;

  const leftPts = [];
  const rightPts = [];
  const ridgePts = [];
  const ribs = [];
  const highlights = [];

  for (let i = 0; i <= ribCount; i++) {
    const t = i / ribCount;
    const pt = evalCubic(p0, p1, p2, p3, t);
    const tan = evalCubicTangent(p0, p1, p2, p3, t);
    const nx = -tan.y;
    const ny = tan.x;
    const endMix = taperStart * (1 - t) + taperEnd * t;
    const taper = endMix + (1 - endMix) * Math.sin(t * Math.PI);
    const w = halfW * taper;

    const lx = pt.x + nx * w;
    const ly = pt.y + ny * w;
    const rx = pt.x - nx * w;
    const ry = pt.y - ny * w;

    leftPts.push(`${crestFmt(lx)},${crestFmt(ly)}`);
    rightPts.unshift(`${crestFmt(rx)},${crestFmt(ry)}`);

    // Sculpted longitudinal highlight ridge slightly offset toward dorsal side
    const rxRidge = pt.x - nx * w * 0.24 * ridgeSide;
    const ryRidge = pt.y - ny * w * 0.24 * ridgeSide;
    ridgePts.push(`${crestFmt(rxRidge)},${crestFmt(ryRidge)}`);

    if (i > 0 && i < ribCount) {
      // Smoothly bowed belly-scute rib curving forward along tangent
      const bow = w * 0.34;
      const mx = pt.x + tan.x * bow;
      const my = pt.y + tan.y * bow;
      ribs.push(`M${crestFmt(lx)},${crestFmt(ly)} Q${crestFmt(mx)},${crestFmt(my)} ${crestFmt(rx)},${crestFmt(ry)}`);

      // Bright overlapping ventral scute highlight on the outer rim (matches official engraved metallic sheen)
      const bx = ridgeSide > 0 ? lx : rx;
      const by = ridgeSide > 0 ? ly : ry;
      const outNx = nx * ridgeSide;
      const outNy = ny * ridgeSide;
      const innerX = bx - outNx * (w * 0.44) + tan.x * (bow * 0.55);
      const innerY = by - outNy * (w * 0.44) + tan.y * (bow * 0.55);
      const midX = bx - outNx * (w * 0.14) + tan.x * (bow * 0.16);
      const midY = by - outNy * (w * 0.14) + tan.y * (bow * 0.16);
      const tipX = bx + outNx * notchScale - tan.x * (notchScale * 0.6);
      const tipY = by + outNy * notchScale - tan.y * (notchScale * 0.6);
      highlights.push(
        `M${crestFmt(innerX)},${crestFmt(innerY)} Q${crestFmt(midX)},${crestFmt(midY)} ${crestFmt(bx)},${crestFmt(by)} L${crestFmt(tipX)},${crestFmt(tipY)}`
      );
    }
  }

  return {
    poly: `M${leftPts.join(' L')} L${rightPts.join(' L')} Z`,
    ridge: `M${ridgePts.join(' L')}`,
    ribs: ribs.join(' '),
    highlights: highlights.join(' ')
  };
}

/**
 * Generates the iconic swirling 12-ray solar wheel emblem on the left viper's crown.
 */
function buildCurvedSunburstPath(cx, cy, rInner, rOuter, rays = 12) {
  let d = '';
  const step = (Math.PI * 2) / rays;
  for (let i = 0; i < rays; i++) {
    const a0 = i * step - 0.18;
    const a1 = a0 + step * 0.38;
    const aTip = a0 + step * 0.78;
    const rMid = rInner + (rOuter - rInner) * 0.54;

    const x0 = cx + Math.cos(a0) * rInner;
    const y0 = cy + Math.sin(a0) * rInner;
    const cx1 = cx + Math.cos(a0 + step * 0.24) * rMid;
    const cy1 = cy + Math.sin(a0 + step * 0.24) * rMid;
    const tx = cx + Math.cos(aTip) * rOuter;
    const ty = cy + Math.sin(aTip) * rOuter;
    const cx2 = cx + Math.cos(a1 + step * 0.16) * rMid;
    const cy2 = cy + Math.sin(a1 + step * 0.16) * rMid;
    const x1 = cx + Math.cos(a1) * rInner;
    const y1 = cy + Math.sin(a1) * rInner;

    d += `M${crestFmt(x0)},${crestFmt(y0)} Q${crestFmt(cx1)},${crestFmt(cy1)} ${crestFmt(tx)},${crestFmt(ty)} Q${crestFmt(cx2)},${crestFmt(cy2)} ${crestFmt(x1)},${crestFmt(y1)} Z `;
  }
  return d.trim();
}

/**
 * Generates a concave 4-pointed diamond star (`✦`) centered at (cx, cy).
 */
function buildDiamondStarPoints(cx, cy, rOuter, rInner) {
  const pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? rOuter : rInner;
    pts.push(`${crestFmt(cx + Math.cos(a) * r)},${crestFmt(cy + Math.sin(a) * r)}`);
  }
  return pts.join(' ');
}

function resolveCrestOptions({
  uid,
  idPrefix,
  maskFill,
  mode = 'dark',
  compact = false,
  strokeColor = 'currentColor'
} = {}) {
  const resolvedUid = String(uid || idPrefix || 'mbcc').replace(/[^a-zA-Z0-9_-]/g, '-');
  const resolvedMaskFill = maskFill || (mode === 'light' ? '#ecebed' : '#0b080d');
  return {
    uid: resolvedUid,
    maskFill: resolvedMaskFill,
    compact: Boolean(compact),
    strokeColor: strokeColor || 'currentColor'
  };
}

function crestElSpec(tag, attrs = {}, children = [], text = null) {
  return { tag, attrs, children, text };
}

function serpentNodes(p0, p1, p2, p3, halfW, ribCount, maskFill, options = {}) {
  const data = buildRibbedSerpentData(p0, p1, p2, p3, halfW, ribCount, options);
  return [
    crestElSpec('path', {
      d: data.poly,
      fill: maskFill,
      stroke: 'currentColor',
      'stroke-width': '1.45',
      'stroke-linejoin': 'round'
    }),
    crestElSpec('path', {
      d: data.ribs,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '0.88',
      opacity: '0.76'
    }),
    crestElSpec('path', {
      d: data.highlights,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.35',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      opacity: '0.92'
    }),
    crestElSpec('path', {
      d: data.ridge,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '0.75',
      opacity: '0.38'
    })
  ];
}

/**
 * Builds the strictly acyclic 3-layer interlocking twin-serpent polar knot (12 o'clock).
 * Vertically mirrored (`translate(0 400) scale(1 -1)`) for the 6 o'clock polar twin,
 * matching the official MBCC crest where the sunburst viper sits on the LEFT at both poles.
 *
 * Seamless 3-layer painter's order (interior ribbed coils pass continuously underneath from Layer 6):
 *  1. Left/Sun snake lower U-cradle (passes OVER continuous interior ribbed coil, curls up right side of eyelet, passes UNDER Layer 3)
 *  2. Unified Left/Sun Viper Head + Upper-Left Starred Neck Arch (single unbroken silhouette:
 *     jaw sits OVER Layer 1's left tuck; upper-right neck arch passes UNDER Layer 3's top cap)
 *  3. Dark snake upper cap-arch + collared neck + sculpted Right Viper Head (passes OVER Layer 2's upper tip
 *     & Layer 1's right arm; open-bottom contour seamlessly continues the ribbed coil right along Layer 1's top rim)
 */
function buildPolarKnotSpec(maskFill, compact, transformAttr = null) {
  const children = [];

  // --- LAYER 1: Left/Sun snake lower U-cradle ---
  // Sweeps from under Left Head's throat -> OVER continuous dark ribbed coil -> curves up right side of open eyelet -> UNDER dark arch
  children.push(
    crestElSpec('path', {
      d: [
        'M 143,72',
        'C 156,88 176,97 197,94',
        'C 217,91 229,76 228,54',
        'C 227,43 222,35 215,31',
        'L 201,37',
        'C 207,44 209,56 204,65',
        'C 199,73 187,74 176,68',
        'C 167,64 161,58 156,52',
        'Z'
      ].join(' '),
      fill: maskFill,
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linejoin': 'round'
    })
  );
  if (!compact) {
    children.push(
      // Graceful inner cylindrical highlight contours hugging the U-cradle's outer & inner rims
      crestElSpec('path', {
        d: 'M 159,82 C 177,92 204,92 219,77 C 224,70 226,59 224,49',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.75',
        opacity: '0.52'
      }),
      crestElSpec('path', {
        d: 'M 176,71 C 189,77 202,75 207,66 C 211,57 210,46 205,39',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.7',
        opacity: '0.42'
      })
    );
  }

  // --- LAYER 3: UNIFIED Left/Sun Viper Head + Upper-Left Starred Neck Arch ---
  // Single unbroken Bezier silhouette: jaw cuts cleanly OVER Layer 2 on the left, neck arches UNDER Layer 4 at top-center!
  children.push(
    crestElSpec('path', {
      d: [
        // Start hidden behind Layer 4 at top-center
        'M 203,18',
        // Outer upper-left neck arch sweeping smoothly into Left Head occiput & angular cheekbone
        'C 175,13 149,24 134,47',
        // Sculpted viper head upper/far brow -> slender tapered snout -> beveled viper tip at (120, 81)
        'C 129,54 126,60 125,65',
        'C 123,70 119,75 120,80',
        'C 121,84 127,85 134,84',
        // Lower jaw sweeping back to crisp angular viper jaw corner (OVER Layer 2's U-cradle!)
        'C 143,82 153,76 161,70',
        'C 165,67 166,61 163,56',
        // Inner underside of neck curving up-right to tuck cleanly behind Layer 4's ribbed pillar
        'C 169,43 181,35 198,34',
        'Z'
      ].join(' '),
      fill: maskFill,
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linejoin': 'round'
    })
  );

  // Left Snake ornamental stars & Swirling Solar Wheel + 3/4 Viper Facial Anatomy
  children.push(
    crestElSpec('polygon', {
      points: buildDiamondStarPoints(161, 32.5, 4.9, 1.4),
      fill: 'currentColor'
    }),
    crestElSpec('polygon', {
      points: buildDiamondStarPoints(181, 23.5, 3.8, 1.15),
      fill: 'currentColor'
    })
  );
  if (!compact) {
    children.push(
      // Delicate inner highlight line hugging the top-left neck curve
      crestElSpec('path', {
        d: 'M 149,33 C 162,22 178,18 195,19',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.65',
        opacity: '0.38'
      }),
      // Iconic 12-ray Swirling Solar Wheel on Left Viper's crown
      crestElSpec('circle', {
        cx: '143.5',
        cy: '50',
        r: '4.4',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.25'
      }),
      crestElSpec('path', {
        d: buildCurvedSunburstPath(143.5, 50, 4.6, 10.6, 12),
        fill: 'currentColor',
        stroke: 'none'
      }),
      // Small 4-pt forehead star between solar wheel and brow
      crestElSpec('polygon', {
        points: buildDiamondStarPoints(133.5, 59.5, 2.8, 0.85),
        fill: 'currentColor'
      }),
      // Sculpted dorsal viper head scale shields & faceted snout plates
      crestElSpec('path', {
        d: [
          'M 155,59 C 149,60 144,63 139,68 L 130,74',
          'M 136,60 L 130,66 L 125,73',
          'M 146,73 L 137,78 L 127,81',
          'M 132,78 L 127,76',
          'M 136,70 L 132,75 L 135,77'
        ].join(' '),
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.72',
        'stroke-linejoin': 'round',
        opacity: '0.76'
      }),
      // Sharp diamond-slit viper eye (inner-right, prominent in 3/4 view)
      crestElSpec('path', {
        d: 'M 148.5,66.2 L 144.2,64.8 L 140.5,67.6 L 144.8,68.8 Z',
        fill: maskFill,
        stroke: 'currentColor',
        'stroke-width': '1.05',
        'stroke-linejoin': 'round'
      }),
      crestElSpec('circle', { cx: '144.6', cy: '66.9', r: '1.0', fill: 'currentColor' }),
      // Foreshortened far-side viper brow ridge
      crestElSpec('path', {
        d: 'M 132,61.5 Q 128.5,61 127.5,64.5',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.95'
      }),
      // Fine nostril pinpoints near beveled snout tip
      crestElSpec('circle', { cx: '129.5', cy: '78.6', r: '0.75', fill: 'currentColor' }),
      crestElSpec('circle', { cx: '124.2', cy: '76.2', r: '0.7', fill: 'currentColor' })
    );
  } else {
    children.push(
      crestElSpec('circle', {
        cx: '143.5',
        cy: '50',
        r: '4.5',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '1.5'
      }),
      crestElSpec('circle', { cx: '144.6', cy: '66.9', r: '1.4', fill: 'currentColor' })
    );
  }

  // --- LAYER 4: Dark snake upper cap-arch + collared neck + sculpted Right Viper Head ---
  // Uses separate fill + open-bottom stroke so it joins Layer 1 along Layer 2's top rim with ZERO horizontal seam!
  const darkArchFillD = [
    'M 173,65',
    'C 172,44 184,18 208,14',
    'C 226,11 243,21 254,36',
    'C 260,44 265,48 269,54',
    'C 272,59 274,63 275,65',
    'C 277,70 281,75 280,80',
    'C 279,84 273,85 266,84',
    'C 257,82 247,76 239,70',
    'C 235,67 234,61 237,56',
    'C 230,44 219,35 207,35',
    'C 194,35 188,48 189,69',
    'C 183,68 178,67 173,65',
    'Z'
  ].join(' ');

  const darkArchOpenStrokeD = [
    'M 173,65',
    'C 172,44 184,18 208,14',
    'C 226,11 243,21 254,36',
    'C 260,44 265,48 269,54',
    'C 272,59 274,63 275,65',
    'C 277,70 281,75 280,80',
    'C 279,84 273,85 266,84',
    'C 257,82 247,76 239,70',
    'C 235,67 234,61 237,56',
    'C 230,44 219,35 207,35',
    'C 194,35 188,48 189,69'
  ].join(' ');

  children.push(
    crestElSpec('path', { d: darkArchFillD, fill: maskFill, stroke: 'none' }),
    crestElSpec('path', {
      d: darkArchOpenStrokeD,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round'
    })
  );

  // Ribbed ventral texture rising seamlessly up the left curve of Layer 4 + right ceremonial collar
  if (!compact) {
    children.push(
      // Curved ventral scutes twisting cleanly up the left wall of the dark arch
      crestElSpec('path', {
        d: [
          'M 173.5,61 Q 181,62 188.5,59',
          'M 174,55 Q 181.5,56 189,53',
          'M 175,49 Q 182.5,50 190,47',
          'M 177,43 Q 184,44 192,41.5',
          'M 179.5,37 Q 186.5,38.5 194.5,36.5',
          'M 183,31.5 Q 189.5,33.5 197.5,32.5',
          'M 187.5,26.5 Q 193.5,29 201,29',
          'M 193,22 Q 198,25.5 205,26.5'
        ].join(' '),
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.85',
        opacity: '0.82'
      }),
      // Longitudinal dorsal ridge separating the ribbed belly from the glossy dark arch
      crestElSpec('path', {
        d: 'M 187,68 C 185,48 192,30 208,26 C 221,23 233,30 242,41',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.78',
        opacity: '0.46'
      }),
      // Subtle top inner specular highlight along the high dark cap
      crestElSpec('path', {
        d: 'M 205,17 C 223,15 239,23 249,36',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.68',
        opacity: '0.38'
      }),
      // Ceremonial twin collar bands on right snake's neck
      crestElSpec('path', {
        d: 'M 245,27 C 240,35 236,44 234,53 M 249,31 C 244,39 240,47 238,56',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.88',
        opacity: '0.84'
      }),
      // Angled brow-harness band sweeping across right occiput
      crestElSpec('path', {
        d: 'M 237,51 C 247,49 258,51 268,57',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.95',
        opacity: '0.86'
      }),
      // Right Viper Head dorsal scale shields & faceted snout plates (exact mirror of Left Head)
      crestElSpec('path', {
        d: [
          'M 245,59 C 251,60 256,63 261,68 L 270,74',
          'M 264,60 L 270,66 L 275,73',
          'M 254,73 L 263,78 L 273,81',
          'M 268,78 L 273,76',
          'M 264,70 L 268,75 L 265,77'
        ].join(' '),
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.72',
        'stroke-linejoin': 'round',
        opacity: '0.76'
      }),
      // Sharp diamond-slit viper eye (inner-left, prominent in 3/4 view)
      crestElSpec('path', {
        d: 'M 251.5,66.2 L 255.8,64.8 L 259.5,67.6 L 255.2,68.8 Z',
        fill: maskFill,
        stroke: 'currentColor',
        'stroke-width': '1.05',
        'stroke-linejoin': 'round'
      }),
      crestElSpec('circle', { cx: '255.4', cy: '66.9', r: '1.0', fill: 'currentColor' }),
      // Foreshortened far-side viper brow ridge
      crestElSpec('path', {
        d: 'M 268,61.5 Q 271.5,61 272.5,64.5',
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '0.95'
      }),
      // Fine nostril pinpoints near beveled snout tip
      crestElSpec('circle', { cx: '270.5', cy: '78.6', r: '0.75', fill: 'currentColor' }),
      crestElSpec('circle', { cx: '275.8', cy: '76.2', r: '0.7', fill: 'currentColor' })
    );
  } else {
    children.push(crestElSpec('circle', { cx: '255.4', cy: '66.9', r: '1.4', fill: 'currentColor' }));
  }

  // Right neck stars (upper collar star + crown junction star)
  children.push(
    crestElSpec('polygon', {
      points: buildDiamondStarPoints(248, 36.5, 4.3, 1.3),
      fill: 'currentColor'
    }),
    crestElSpec('polygon', {
      points: buildDiamondStarPoints(263.5, 55, 3.6, 1.1),
      fill: 'currentColor'
    })
  );

  // Subtle crisp top-rim re-stroke of Layer 2 where it passes OVER Layer 1/4 junction (x=171..192)
  // Ensures razor-clean over-under separation with zero stray seam!
  children.push(
    crestElSpec('path', {
      d: 'M 171,64.5 C 178,69.5 186,71.8 193,71.4',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.5',
      'stroke-linecap': 'round'
    })
  );

  return crestElSpec('g', transformAttr ? { transform: transformAttr } : {}, children);
}

/**
 * Default 4-layer colors for V2 Cinema Act 0 counter-directional MBCC crest drawing:
 * - Dim pewter-ash outer frame & foreground M draw BOTTOM -> TOP
 * - Bright ivory serpent bodies & twin-serpent polar knots draw TOP -> BOTTOM
 */
export const CREST_LAYER_COLORS = Object.freeze({
  frameBack: '#887e86',
  serpents: '#f7f2ec',
  frameFront: '#9b9199',
  knots: '#f7f2ec'
});

/**
 * Splits the official MBCC crest into its exact 4 painter's-order layer node groups
 * (shared single source of truth for both the unified crest and V2 Cinema Act 0 animation).
 */
function buildCrestParts(options = {}) {
  const { uid, maskFill, compact, strokeColor } = resolveCrestOptions(options);

  const defs = crestElSpec('defs', {}, [
    crestElSpec('clipPath', { id: `clip-${uid}` }, [
      crestElSpec('circle', { cx: '200', cy: '200', r: '135' })
    ]),
    // Fine crisp diamond-scale lattice matching the official crest interior
    crestElSpec(
      'pattern',
      { id: `mesh-${uid}`, width: '12', height: '16', patternUnits: 'userSpaceOnUse' },
      [
        crestElSpec('path', {
          d: 'M6,0 L12,8 L6,16 L0,8 Z',
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': '0.6',
          opacity: '0.34'
        })
      ]
    ),
    // Wide 128-deg clockwise arcs at r=158.5 so "MINOS BUREAU OF CRISIS CONTROL" renders 100% unclipped on all serif fonts
    crestElSpec('path', {
      id: `arcR-${uid}`,
      d: 'M 269.5,57.5 A 158.5,158.5 0 0,1 269.5,342.5',
      fill: 'none'
    }),
    crestElSpec('path', {
      id: `arcL-${uid}`,
      d: 'M 130.5,342.5 A 158.5,158.5 0 0,1 130.5,57.5',
      fill: 'none'
    })
  ]);

  const frameBack = [];

  // 1. Outer Seal Circumference (continuous circle seamlessly overlapped by polar knots at 12 & 6 o'clock)
  frameBack.push(
    crestElSpec('circle', {
      cx: '200',
      cy: '200',
      r: '186',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.0'
    })
  );

  // 2. Dual Clockwise Serif Inscriptions (full unclipped "MINOS BUREAU OF CRISIS CONTROL")
  if (!compact) {
    for (const arcId of [`#arcR-${uid}`, `#arcL-${uid}`]) {
      frameBack.push(
        crestElSpec(
          'text',
          {
            fill: 'currentColor',
            'font-family': "Georgia, 'Times New Roman', serif",
            'font-size': '15.6',
            'font-weight': '600',
            'letter-spacing': '0.45'
          },
          [
            crestElSpec(
              'textPath',
              { href: arcId, startOffset: '50%', 'text-anchor': 'middle' },
              [],
              'MINOS BUREAU OF CRISIS CONTROL'
            )
          ]
        )
      );
    }
  }

  // 3. Interior Fine Diamond Mesh
  frameBack.push(
    crestElSpec('circle', {
      cx: '200',
      cy: '200',
      r: '135',
      fill: `url(#mesh-${uid})`,
      'clip-path': `url(#clip-${uid})`
    })
  );

  // 4. Inner Double-Ring Architectural Frame + Sleek Parallel Ring Accents (4:30 & 7:30)
  frameBack.push(
    crestElSpec('circle', {
      cx: '200',
      cy: '200',
      r: '146',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2.4'
    }),
    crestElSpec('circle', {
      cx: '200',
      cy: '200',
      r: '136',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.8'
    }),
    crestElSpec('g', { fill: 'none', stroke: 'currentColor', 'stroke-linecap': 'round' }, [
      crestElSpec('path', { d: 'M 326,272 A 146,146 0 0,1 273,326', 'stroke-width': '1.4', opacity: '0.9' }),
      crestElSpec('path', { d: 'M 321,269 A 141,141 0 0,1 270,321', 'stroke-width': '1.6', opacity: '0.95' }),
      crestElSpec('path', { d: 'M 74,272 A 146,146 0 0,0 127,326', 'stroke-width': '1.4', opacity: '0.9' }),
      crestElSpec('path', { d: 'M 79,269 A 141,141 0 0,0 130,321', 'stroke-width': '1.6', opacity: '0.95' })
    ])
  );

  // 5. Underlying Interlocking B / C / C Architectural Monogram (clipped cleanly flush to inner ring)
  frameBack.push(
    crestElSpec(
      'g',
      {
        'clip-path': `url(#clip-${uid})`,
        fill: maskFill,
        stroke: 'currentColor',
        'stroke-width': '1.65',
        'stroke-linejoin': 'round'
      },
      [
        // Outer Left C-arc
        crestElSpec('path', {
          d: 'M 142,102 C 94,114 82,158 82,200 C 82,248 106,290 156,300 L 156,284 C 118,275 100,240 100,200 C 100,166 112,132 142,120 Z'
        }),
        // Outer Right C-arc
        crestElSpec('path', {
          d: 'M 258,102 C 306,114 318,158 318,200 C 318,248 294,290 244,300 L 244,284 C 282,275 300,240 300,200 C 300,166 288,132 258,120 Z'
        }),
        // Inner architectural B/C cradle vertical pillars curving beneath M's central V
        crestElSpec('path', {
          d: 'M 116,122 L 132,122 L 132,248 C 132,266 148,276 174,266 L 200,296 L 226,266 C 252,276 268,266 268,248 L 268,122 L 284,122 L 284,252 C 284,282 256,296 222,282 L 200,314 L 178,282 C 144,296 116,282 116,252 Z'
        })
      ]
    )
  );

  // 6. Weaving Ribbed Twin Serpent Bodies (all ends tuck seamlessly behind M or flow unbroken straight into polar knots)
  const serpentChildren = [
    // Upper-center S-coil flowing unbroken from top knot's dark ribbed pillar (behind U-cradle) & tucking behind M's left arm
    ...serpentNodes(
      { x: 183, y: 72 },
      { x: 208, y: 112 },
      { x: 196, y: 152 },
      { x: 146, y: 136 },
      11.6,
      compact ? 11 : 20,
      maskFill,
      { taperStart: 0.86, taperEnd: 0.85, ridgeSide: 1, notchScale: 2.0 }
    ),
    // Lower-center diagonal coil emerging from behind M's right V-arm & flowing unbroken into bottom knot's ribbed pillar
    ...serpentNodes(
      { x: 252, y: 174 },
      { x: 234, y: 228 },
      { x: 202, y: 274 },
      { x: 183, y: 328 },
      11.6,
      compact ? 13 : 24,
      maskFill,
      { taperStart: 0.84, taperEnd: 0.86, ridgeSide: 1, notchScale: 2.0 }
    ),
    // Left sweeping outer coil hugging the left inner ring & tucking completely behind M's solid central V-apex
    ...serpentNodes(
      { x: 152, y: 112 },
      { x: 60, y: 116 },
      { x: 56, y: 272 },
      { x: 200, y: 234 },
      14.0,
      compact ? 17 : 34,
      maskFill,
      { taperStart: 0.88, taperEnd: 0.84, ridgeSide: 1, notchScale: 2.4 }
    ),
    // Right sweeping outer coil hugging the right inner ring & tucking cleanly inside M's right vertical pillar
    ...serpentNodes(
      { x: 248, y: 118 },
      { x: 342, y: 114 },
      { x: 342, y: 272 },
      { x: 254, y: 274 },
      14.0,
      compact ? 16 : 32,
      maskFill,
      { taperStart: 0.88, taperEnd: 0.86, ridgeSide: -1, notchScale: 2.4 }
    )
  ];
  const serpents = [crestElSpec('g', { 'clip-path': `url(#clip-${uid})` }, serpentChildren)];

  // 7. Monumental Foreground Architectural "M" + inner rim re-stroke
  const frameFront = [
    crestElSpec('g', { 'clip-path': `url(#clip-${uid})` }, [
      crestElSpec('path', {
        d: 'M 136,58 L 156,58 L 156,82 L 200,204 L 244,82 L 244,58 L 264,58 L 264,342 L 244,342 L 244,148 L 200,260 L 156,148 L 156,342 L 136,342 Z',
        fill: maskFill,
        stroke: 'currentColor',
        'stroke-width': '1.9',
        'stroke-linejoin': 'miter'
      }),
      crestElSpec('path', {
        d: 'M 146,120 L 146,294 M 254,120 L 254,294',
        stroke: 'currentColor',
        'stroke-width': '0.75',
        opacity: '0.24'
      })
    ]),
    crestElSpec('circle', {
      cx: '200',
      cy: '200',
      r: '135.5',
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '1.6'
    })
  ];

  // 8. Polar Interlocked Twin-Serpent Knots (12 o'clock + vertical mirror at 6 o'clock)
  const knots = [
    buildPolarKnotSpec(maskFill, compact, null),
    buildPolarKnotSpec(maskFill, compact, 'translate(0 400) scale(1 -1)')
  ];

  return { uid, strokeColor, defs, frameBack, serpents, frameFront, knots };
}

/**
 * Constructs the complete declarative SVG spec for the official MBCC crest.
 */
function buildCrestSpec(options = {}) {
  const { strokeColor, defs, frameBack, serpents, frameFront, knots } = buildCrestParts(options);
  return crestElSpec(
    'svg',
    {
      xmlns: SVG_NS,
      viewBox: '0 0 400 400',
      color: strokeColor,
      'aria-hidden': 'true'
    },
    [defs, ...frameBack, ...serpents, ...frameFront, ...knots]
  );
}

function resolveSpecColor(node, concreteColor) {
  const nextAttrs = {};
  for (const [k, v] of Object.entries(node.attrs || {})) {
    nextAttrs[k] = v === 'currentColor' ? concreteColor : v;
  }
  const nextChildren = Array.isArray(node.children)
    ? node.children.map((ch) => resolveSpecColor(ch, concreteColor))
    : [];
  return { tag: node.tag, attrs: nextAttrs, children: nextChildren, text: node.text };
}

function escapeXmlAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeXmlText(value) {
  return String(value).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function serializeSpec(node) {
  const attrParts = [];
  for (const [k, v] of Object.entries(node.attrs || {})) {
    if (v !== undefined && v !== null) {
      attrParts.push(`${k}="${escapeXmlAttr(v)}"`);
    }
  }
  const open = attrParts.length ? `<${node.tag} ${attrParts.join(' ')}>` : `<${node.tag}>`;
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const hasText = node.text !== null && node.text !== undefined;
  if (!hasChildren && !hasText) {
    return open.slice(0, -1) + '/>';
  }
  const inner = (hasText ? escapeXmlText(node.text) : '') + (hasChildren ? node.children.map(serializeSpec).join('') : '');
  return `${open}${inner}</${node.tag}>`;
}

function renderSpecToDom(doc, node) {
  const el =
    typeof doc.createElementNS === 'function' ? doc.createElementNS(SVG_NS, node.tag) : doc.createElement(node.tag);
  for (const [k, v] of Object.entries(node.attrs || {})) {
    if (v !== undefined && v !== null) {
      el.setAttribute(k, String(v));
    }
  }
  if (node.text !== null && node.text !== undefined) {
    el.textContent = node.text;
  }
  if (Array.isArray(node.children)) {
    for (const child of node.children) {
      el.appendChild(renderSpecToDom(doc, child));
    }
  }
  return el;
}

/**
 * Generates an inline SVG string of the official MBCC crest.
 * Supports both `{ uid, maskFill }` and `{ idPrefix, mode }` option styles.
 */
export function buildMBCCCrestSVG(options = {}) {
  return serializeSpec(buildCrestSpec(options));
}

/**
 * Trusted-Types-safe DOM builder for the official MBCC crest SVG.
 * Uses pure `createElementNS` / `setAttribute` / `textContent` — zero `innerHTML`.
 */
export function buildMBCCCrestElement(doc, options = {}) {
  return renderSpecToDom(doc, buildCrestSpec(options));
}

/**
 * Generates the 4 independent standalone SVG layer strings for V2 Cinema Act 0
 * bidirectional crest drawing (`frameBack` / `serpents` / `frameFront` / `knots`).
 * Resolves `currentColor` to concrete hex colors so each layer renders identically
 * when loaded via `<img>` / `data:image/svg+xml` into an offscreen 512x512 canvas.
 */
export function buildMBCCCrestLayerSVGs(options = {}) {
  const uid = options.uid || options.idPrefix || 'mbcc-v2-boot';
  const maskFill = options.maskFill || '#050407';
  const size = String(options.size || 512);
  const colors = {
    ...CREST_LAYER_COLORS,
    ...(options.colors || {})
  };
  const { defs, frameBack, serpents, frameFront, knots } = buildCrestParts({
    uid,
    maskFill,
    compact: Boolean(options.compact),
    mode: options.mode || 'dark'
  });

  const wrapLayer = (nodes, layerColor) => {
    const svgSpec = crestElSpec(
      'svg',
      {
        width: size,
        height: size,
        xmlns: SVG_NS,
        viewBox: '0 0 400 400',
        color: layerColor,
        'aria-hidden': 'true'
      },
      [defs, ...nodes]
    );
    return serializeSpec(resolveSpecColor(svgSpec, layerColor));
  };

  return {
    frameBack: wrapLayer(frameBack, colors.frameBack),
    serpents: wrapLayer(serpents, colors.serpents),
    frameFront: wrapLayer(frameFront, colors.frameFront),
    knots: wrapLayer(knots, colors.knots)
  };
}
