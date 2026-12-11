/**
 * MBCC × Shalom (MBCC-S-017) Calibrated Design Tokens
 * Sampled directly from user-approved official Shalom artworks & MBCC noir aesthetic.
 *
 * STRICT BLUE RULE (<= 1%):
 * Steel-sapphire (#6e86e6 / #a8b1d2 dark, #5874d6 light) is EXCLUSIVELY reserved
 * for `schorlCore` and `schorlGlint` inside the Schorl central orb & status gem.
 * Global UI chrome, borders, buttons, and Boot/Shutdown stages MUST remain 0% blue.
 */

export const PALETTE = Object.freeze({
  dark: Object.freeze({
    name: '夜华 · 梅紫绯红',
    bgVoid: '#08070a',
    bgBase: '#0b080d',
    bgSurface: '#130f17',
    bgElevated: '#1b1521',
    bgHover: '#241c2c',
    bubbleUser: '#221520',
    inkPrimary: '#efeaf0',
    inkSecondary: '#cbbcc9',
    inkMuted: '#8b7e8a',
    plumDeep: '#4b223c',
    plumPrimary: '#8c5876',
    plumBright: '#b99aaf',
    plumMist: '#dfd3de',
    crimsonDeep: '#6d0e1b',
    crimsonPrimary: '#9e1d33',
    crimsonBright: '#c82b3f',
    crimsonAlert: '#e04b3a',
    // STRICT <= 1% BLUE ZONE (Schorl core pinpoint ONLY)
    schorlCore: '#6e86e6',
    schorlGlint: '#a8b1d2',
    borderSubtle: 'rgba(185, 154, 175, 0.14)',
    borderStrong: 'rgba(185, 154, 175, 0.28)',
    borderCrimson: 'rgba(158, 29, 51, 0.48)',
    plumSoft: 'rgba(140, 88, 118, 0.20)',
    crimsonSoft: 'rgba(158, 29, 51, 0.18)',
    cardTranslucent: 'rgba(19, 15, 23, 0.84)',
    cardGlass: 'rgba(16, 12, 22, 0.56)',
    sidebarCardGlass: 'rgba(13, 9, 17, 0.78)',
    sidebarScrim:
      'linear-gradient(to bottom, rgba(7,5,9,0.84) 0%, rgba(7,5,9,0.68) 38%, rgba(7,5,9,0.16) 62%, rgba(7,5,9,0.52) 100%)',
    gridLine: 'rgba(223, 211, 222, 0.032)',
    watermarkOpacity: '0.055'
  }),
  light: Object.freeze({
    name: '意识观测室 · 十二红椅',
    bgVoid: '#e2e0e4',
    bgBase: '#ecebed',
    bgSurface: '#f7f6f8',
    bgElevated: '#ffffff',
    bgHover: '#e7e4ea',
    bubbleUser: '#e7dde3',
    inkPrimary: '#19141a',
    inkSecondary: '#4e424c',
    inkMuted: '#6a5d68',
    plumDeep: '#4b223c',
    plumPrimary: '#6d3a58',
    plumBright: '#8c5876',
    plumMist: '#59334a',
    crimsonDeep: '#5c0e1a',
    crimsonPrimary: '#761726',
    crimsonBright: '#8e1e2e',
    crimsonAlert: '#a82234',
    // STRICT <= 1% BLUE ZONE (Schorl core pinpoint ONLY)
    schorlCore: '#5874d6',
    schorlGlint: '#425bb8',
    borderSubtle: 'rgba(25, 20, 26, 0.12)',
    borderStrong: 'rgba(25, 20, 26, 0.24)',
    borderCrimson: 'rgba(118, 23, 38, 0.36)',
    plumSoft: 'rgba(109, 58, 88, 0.12)',
    crimsonSoft: 'rgba(118, 23, 38, 0.10)',
    cardTranslucent: 'rgba(247, 246, 248, 0.88)',
    cardGlass: 'rgba(247, 246, 248, 0.56)',
    sidebarCardGlass: 'rgba(247, 246, 248, 0.84)',
    sidebarScrim:
      'linear-gradient(to bottom, rgba(226,224,228,0.88) 0%, rgba(226,224,228,0.74) 38%, rgba(226,224,228,0.34) 62%, rgba(226,224,228,0.68) 100%)',
    gridLine: 'rgba(25, 20, 26, 0.040)',
    watermarkOpacity: '0.065'
  })
});

export const BLUE_RESERVED_KEYS = Object.freeze(['schorlCore', 'schorlGlint']);

/**
 * Parse #rrggbb hex string into { r, g, b } in [0..255].
 */
export function hexToRgb(hex) {
  const clean = String(hex).trim().replace(/^#/, '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    throw new Error(`Invalid hex color: ${hex}`);
  }
  return {
    r: parseInt(clean.slice(0, 2), 16),
    g: parseInt(clean.slice(2, 4), 16),
    b: parseInt(clean.slice(4, 6), 16)
  };
}

/**
 * WCAG 2.1 relative luminance for sRGB hex color.
 */
export function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const chan = [r, g, b].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
}

/**
 * WCAG 2.1 contrast ratio between two hex colors (1..21).
 */
export function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/**
 * Check whether a hex color is visibly blue-dominant (B significantly exceeds R and G).
 * Used by automated tests to enforce the 0% blue rule outside Schorl core tokens.
 */
export function isVisiblyBlue(hex) {
  const { r, g, b } = hexToRgb(hex);
  return b - r >= 25 && b - g >= 18;
}

function toCssVars(tokens, mode = 'dark') {
  const isLight = mode === 'light';
  const mutedBg = isLight ? 'rgba(25, 20, 26, 0.05)' : 'rgba(19, 15, 23, 0.72)';
  const homeGlow = isLight ? 'rgba(118, 23, 38, 0.08)' : 'rgba(158, 29, 51, 0.14)';
  return [
    `--mbcc-bg-void: ${tokens.bgVoid};`,
    `--mbcc-bg-base: ${tokens.bgBase};`,
    `--mbcc-bg-surface: ${tokens.bgSurface};`,
    `--mbcc-bg-elevated: ${tokens.bgElevated};`,
    `--mbcc-bg-hover: ${tokens.bgHover};`,
    `--mbcc-bubble-user: ${tokens.bubbleUser};`,
    `--mbcc-ink-primary: ${tokens.inkPrimary};`,
    `--mbcc-ink-secondary: ${tokens.inkSecondary};`,
    `--mbcc-ink-muted: ${tokens.inkMuted};`,
    `--mbcc-plum-deep: ${tokens.plumDeep};`,
    `--mbcc-plum-primary: ${tokens.plumPrimary};`,
    `--mbcc-plum-bright: ${tokens.plumBright};`,
    `--mbcc-plum-mist: ${tokens.plumMist};`,
    `--mbcc-crimson-deep: ${tokens.crimsonDeep};`,
    `--mbcc-crimson-primary: ${tokens.crimsonPrimary};`,
    `--mbcc-crimson-bright: ${tokens.crimsonBright};`,
    `--mbcc-crimson-alert: ${tokens.crimsonAlert};`,
    `--mbcc-schorl-core: ${tokens.schorlCore};`,
    `--mbcc-schorl-glint: ${tokens.schorlGlint};`,
    `--mbcc-border-subtle: ${tokens.borderSubtle};`,
    `--mbcc-border-strong: ${tokens.borderStrong};`,
    `--mbcc-border-crimson: ${tokens.borderCrimson};`,
    `--mbcc-plum-soft: ${tokens.plumSoft};`,
    `--mbcc-crimson-soft: ${tokens.crimsonSoft};`,
    `--mbcc-card-translucent: ${tokens.cardTranslucent};`,
    `--mbcc-card-glass: ${tokens.cardGlass};`,
    `--mbcc-sidebar-card-glass: ${tokens.sidebarCardGlass};`,
    `--mbcc-sidebar-scrim: ${tokens.sidebarScrim};`,
    `--mbcc-grid-line: ${tokens.gridLine};`,
    `--mbcc-watermark-opacity: ${tokens.watermarkOpacity};`,
    // Harmonize Antigravity native inline <html> theme variables (strictly scoped & instant rollback on pause/dispose)
    `--background: ${tokens.bgBase} !important;`,
    `--color-background: ${tokens.bgBase} !important;`,
    `--content: ${tokens.bgBase} !important;`,
    `--shell: ${tokens.bgVoid} !important;`,
    `--shell-canvas: ${tokens.bgVoid} !important;`,
    `--sidebar: ${tokens.bgVoid} !important;`,
    `--color-sidebar: ${tokens.bgVoid} !important;`,
    `--sidebar-secondary: ${tokens.plumSoft} !important;`,
    `--sidebar-muted: ${tokens.crimsonSoft} !important;`,
    `--card: ${tokens.bgSurface} !important;`,
    `--card-border: ${tokens.borderStrong} !important;`,
    `--glass: ${tokens.cardTranslucent} !important;`,
    `--glass-border: ${tokens.borderStrong} !important;`,
    `--glass-highlight: ${tokens.borderSubtle} !important;`,
    `--border: ${tokens.borderSubtle} !important;`,
    `--foreground: ${tokens.inkPrimary} !important;`,
    `--secondary: ${tokens.plumSoft} !important;`,
    `--secondary-foreground: ${tokens.inkSecondary} !important;`,
    `--muted: ${mutedBg} !important;`,
    `--muted-foreground: ${tokens.inkMuted} !important;`,
    `--placeholder: ${tokens.inkMuted} !important;`,
    `--primary: ${tokens.crimsonBright} !important;`,
    `--primary-foreground: #f4eff3 !important;`,
    `--cta: ${tokens.crimsonPrimary} !important;`,
    `--cta-foreground: #f4eff3 !important;`,
    `--link: ${tokens.plumBright} !important;`,
    `--focus-ring-color: ${tokens.plumSoft} !important;`,
    `--focus-ring-offset-color: ${tokens.bgBase} !important;`,
    `--nux-focus-ring: ${tokens.borderCrimson} !important;`,
    `--onyx-frame: ${tokens.bgVoid} !important;`,
    `--onyx-well: ${tokens.bgSurface} !important;`,
    `--onyx-raised: ${tokens.bgElevated} !important;`,
    `--onyx-selected: ${tokens.plumSoft} !important;`,
    `--onyx-key: ${tokens.crimsonSoft} !important;`,
    `--home-glow: ${homeGlow} !important;`,
    `--nux-radius-md: var(--mbcc-radius) !important;`,
    `--nux-radius-lg: var(--mbcc-radius) !important;`,
    `--nux-radius-xl: var(--mbcc-radius) !important;`,
    `--nux-radius-2xl: var(--mbcc-radius) !important;`,
    `--nux-composer-radius: var(--mbcc-radius) !important;`,
    `--nux-composer-frame-radius: var(--mbcc-radius) !important;`,
    // Calibrate light-mode code syntax tokens (0% blue) so dark host themes (e.g. Dracula) stay legible on alabaster cards
    ...(isLight
      ? [
          `--code-foreground: #5c1931 !important;`,
          `--syntax-default-fg: #19141a !important;`,
          `--syntax-punctuation: #4e424c !important;`,
          `--syntax-variable: #19141a !important;`,
          `--syntax-comment: #6a5d68 !important;`,
          `--syntax-keyword: #8e1e2e !important;`,
          `--syntax-operator: #761726 !important;`,
          `--syntax-tag: #8e1e2e !important;`,
          `--syntax-deleted: #a82234 !important;`,
          `--syntax-regex: #9a2434 !important;`,
          `--syntax-string: #7a4b12 !important;`,
          `--syntax-attr-value: #7a4b12 !important;`,
          `--syntax-function: #1f5c3a !important;`,
          `--syntax-inserted: #1f5c3a !important;`,
          `--syntax-attr-name: #2a5f42 !important;`,
          `--syntax-property: #5c3150 !important;`,
          `--syntax-builtin: #5c3150 !important;`,
          `--syntax-class-name: #6d3a58 !important;`,
          `--syntax-constant: #682854 !important;`,
          `--syntax-number: #682854 !important;`
        ]
      : [])
  ].join('\n  ');
}

/**
 * Generates CSS custom property declarations scoped strictly to active skin state.
 */
export function buildTokenCss() {
  return `
html[data-mbcc-shalom="on"]:not([data-mbcc-paused="true"]) {
  color-scheme: dark;
  ${toCssVars(PALETTE.dark, 'dark')}
}
html[data-mbcc-shalom="on"][data-mbcc-mode="light"]:not([data-mbcc-paused="true"]) {
  color-scheme: light;
  ${toCssVars(PALETTE.light, 'light')}
}
`.trim();
}
