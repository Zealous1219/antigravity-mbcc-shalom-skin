import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  PALETTE,
  BLUE_RESERVED_KEYS,
  contrastRatio,
  isVisiblyBlue,
  buildTokenCss
} from '../packages/cdp-skin-kit/core/tokens.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

test('WCAG AA contrast pairs meet >= 4.5:1 across dark and light modes', () => {
  for (const mode of ['dark', 'light']) {
    const p = PALETTE[mode];
    const pairs = [
      ['inkPrimary on bgBase', p.inkPrimary, p.bgBase, 4.5],
      ['inkPrimary on bgSurface', p.inkPrimary, p.bgSurface, 4.5],
      ['inkPrimary on bgElevated', p.inkPrimary, p.bgElevated, 4.5],
      ['inkSecondary on bgBase', p.inkSecondary, p.bgBase, 4.5],
      ['inkSecondary on bgSurface', p.inkSecondary, p.bgSurface, 4.5],
      ['inkPrimary on bubbleUser', p.inkPrimary, p.bubbleUser, 4.5]
    ];
    for (const [label, fg, bg, minRatio] of pairs) {
      const ratio = contrastRatio(fg, bg);
      assert.ok(
        ratio >= minRatio,
        `[${mode}] ${label} contrast ${ratio.toFixed(2)} < ${minRatio} (${fg} on ${bg})`
      );
    }
  }
});

test('Strict <= 1% blue rule: zero visibly blue hex tokens outside Schorl core', () => {
  for (const mode of ['dark', 'light']) {
    const p = PALETTE[mode];
    for (const [key, val] of Object.entries(p)) {
      if (typeof val !== 'string' || !val.startsWith('#')) continue;
      if (BLUE_RESERVED_KEYS.includes(key)) {
        assert.equal(isVisiblyBlue(val), true, `[${mode}] ${key} should be Schorl steel-sapphire`);
      } else {
        assert.equal(
          isVisiblyBlue(val),
          false,
          `[${mode}] Blue leakage detected in non-Schorl token "${key}": ${val}`
        );
      }
    }
  }
});

test('Token CSS is strictly scoped to active unpaused skin state and declares color-scheme', () => {
  const css = buildTokenCss();
  assert.match(css, /html\[data-mbcc-shalom="on"\]:not\(\[data-mbcc-paused="true"\]\)/);
  assert.match(css, /html\[data-mbcc-shalom="on"\]\[data-mbcc-mode="light"\]:not\(\[data-mbcc-paused="true"\]\)/);
  assert.match(css, /color-scheme:\s*dark;/);
  assert.match(css, /color-scheme:\s*light;/);
  assert.match(css, /--background:\s*#0b080d\s*!important;/);
  assert.match(css, /--nux-composer-radius:\s*var\(--mbcc-radius\)\s*!important;/);
  assert.match(css, /--mbcc-schorl-core:\s*#6e86e6/);
  // Light mode must calibrate dark-host syntax tokens (0% blue, >= 4.5:1 contrast on #f7f6f8)
  assert.match(css, /--syntax-string:\s*#7a4b12\s*!important;/);
  assert.match(css, /--syntax-function:\s*#1f5c3a\s*!important;/);
  const lightSyntaxMatches = [...css.matchAll(/--(?:syntax-[a-z-]+|code-foreground):\s*(#[0-9a-fA-F]{6})\s*!important;/g)];
  assert.ok(lightSyntaxMatches.length >= 15, 'Expected full light-mode syntax override palette');
  for (const [, hex] of lightSyntaxMatches) {
    assert.equal(isVisiblyBlue(hex), false, `Light syntax token must stay 0% blue: ${hex}`);
    assert.ok(
      contrastRatio(hex, PALETTE.light.bgSurface) >= 4.5,
      `Light syntax token ${hex} contrast on ${PALETTE.light.bgSurface} must be >= 4.5`
    );
  }
});

test('theme.css scopes reduced-motion strictly to owned skin elements and aligns prototype portrait/composer rules', () => {
  const themeCss = fs.readFileSync(
    path.join(projectRoot, 'packages', 'cdp-skin-kit', 'core', 'theme.css'),
    'utf8'
  );
  assert.equal(/html\[data-mbcc-shalom="on"\]\s*\*/.test(themeCss), false, 'Must not apply reduced-motion globally to host DOM');
  assert.match(themeCss, /html\[data-mbcc-shalom="on"\]:not\(\[data-mbcc-paused="true"\]\)\s+\[data-mbcc-owned="true"\]/);
  assert.match(themeCss, /--mbcc-launcher-bottom/);
  assert.match(themeCss, /background-position:\s*center center;/);
  assert.match(themeCss, /DIRECTOR INPUT\s+·\s+黑石英协助中/);
  assert.match(themeCss, /\[data-testid="user-message-bubble"\]/);
  assert.match(themeCss, /\[data-testid="project-header"\]/);
  // V2 Cinema frosted-glass standby quote (strictly non-italic) & Gabriola ss05 subtitles
  assert.match(themeCss, /\.mbcc-standby-quote\s*\{[\s\S]*font-style:\s*normal;/);
  assert.match(themeCss, /font-family:\s*"Gabriola"/);
  assert.match(themeCss, /font-feature-settings:\s*"ss05"\s*1/);
  // Ensure all V2 subtitle gradient hexes remain strictly 0% blue
  for (const hex of ['#fffbf4', '#f1dab9', '#cfa47e', '#faf7fa', '#cfc6d0', '#8e8490', '#e5dce6', '#a99eab']) {
    assert.equal(isVisiblyBlue(hex), false, `V2 subtitle token must stay 0% blue: ${hex}`);
  }
});
