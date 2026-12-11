import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assertLoopbackHost,
  assertLoopbackWsUrl,
  formatHostForUrl,
  sanitizeInspectTargetMeta,
  selectTarget,
  parseArgs,
  runCdpCommand
} from '../packages/cdp-skin-kit/cdp/cdp-controller.mjs';
import { mergeThemeConfigs } from '../packages/cdp-skin-kit/cdp/build-bundle.mjs';
import {
  parseLaunchArgs,
  shouldAutoPlayBoot,
  buildAntigravityLaunchArgs,
  applySkinSafely,
  stopAntigravityWindows
} from '../scripts/launch-antigravity-with-skin.mjs';
import {
  sanitizeShortcutName,
  parseShortcutArgs,
  buildShortcutPlan
} from '../scripts/create-desktop-shortcut.mjs';

test('Loopback guard permits strictly 127.0.0.1, localhost, ::1 and rejects everything else', () => {
  assert.equal(assertLoopbackHost('127.0.0.1'), '127.0.0.1');
  assert.equal(assertLoopbackHost('localhost'), 'localhost');
  assert.equal(assertLoopbackHost('::1'), '::1');

  for (const bad of ['0.0.0.0', '192.168.1.10', '10.0.0.1', 'example.com', '127.0.0.2', '']) {
    assert.throws(
      () => assertLoopbackHost(bad),
      (err) => err && err.code === 'ERR_NON_LOOPBACK_HOST',
      `Should have rejected non-loopback host: ${bad}`
    );
  }
});

test('WebSocket URL guard rejects remote origins and non-ws protocols', () => {
  assert.equal(
    assertLoopbackWsUrl('ws://127.0.0.1:9222/devtools/page/123'),
    'ws://127.0.0.1:9222/devtools/page/123'
  );
  assert.throws(() => assertLoopbackWsUrl('ws://192.168.0.5:9222/devtools/page/1'));
  assert.throws(() => assertLoopbackWsUrl('http://127.0.0.1:9222/json/list'));
});

test('CLI parseArgs rejects non-loopback host and invalid ports', () => {
  assert.throws(() => parseArgs(['--apply', '--host', '192.168.1.2']));
  assert.throws(() => parseArgs(['--apply', '--port', '99999']));
  const ok = parseArgs(['--restore', '--port', '9333']);
  assert.equal(ok.action, 'restore');
  assert.equal(ok.port, 9333);
  assert.equal(ok.host, '127.0.0.1');
});

test('CDP --dry-run succeeds offline with zero network probes and formats IPv6 ::1 URL safely', async () => {
  const res = await runCdpCommand(['--dry-run']);
  assert.equal(res.ok, true);
  assert.equal(res.mode, 'dry-run');
  assert.equal(res.loopbackValidated, true);
  assert.equal(res.bundleExists, true);
  assert.ok(res.bundleBytes > 10_000);

  assert.equal(formatHostForUrl('::1'), '[::1]');
  const ipv6Res = await runCdpCommand(['--dry-run', '--host', '::1', '--port', '9222']);
  assert.equal(ipv6Res.targetEndpoint, 'http://[::1]:9222/json/list');
});

test('selectTarget excludes devtools/extensions/data splash pages, honors explicit filter, and rejects ambiguous multi-page fallback', () => {
  const devtools = { type: 'page', title: 'DevTools', url: 'devtools://devtools/bundled/inspector.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/0' };
  const splash = { type: 'page', title: '', url: 'data:text/html;charset=utf-8,<html>loading</html>', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/s1' };
  const emptyUrl = { type: 'page', title: '', url: '', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/s2' };
  const appPage = { type: 'page', title: 'Antigravity Workbench', url: 'file:///app/index.html', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/1' };
  const otherA = { type: 'page', title: 'Window A', url: 'https://a.local', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/2' };
  const otherB = { type: 'page', title: 'Window B', url: 'https://b.local', webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/page/3' };

  // Ignores splash/empty/devtools pages completely during cold boot
  assert.equal(selectTarget([devtools, splash, emptyUrl]), null);
  // Ignores devtools/splash and picks hinted app page
  assert.equal(selectTarget([devtools, splash, emptyUrl, otherA, appPage]), appPage);
  // Explicit --filter does not silently fall back to unrelated page
  assert.equal(selectTarget([appPage], 'nonexistent-filter'), null);
  // Single non-system page still works without hint
  assert.equal(selectTarget([devtools, splash, emptyUrl, otherA]), otherA);
  // Multiple unmatched pages throw descriptive error listing candidates
  assert.throws(() => selectTarget([devtools, splash, otherA, otherB]), /--filter/);
});

test('mergeThemeConfigs deep-merges user theme features over defaults', () => {
  const merged = mergeThemeConfigs(
    { mode: 'dark', chiefCallsign: 'CHIEF · SHP-13', features: { zeroRadius: true, audioSfx: true } },
    { mode: 'light', features: { audioSfx: false } }
  );
  assert.equal(merged.mode, 'light');
  assert.equal(merged.chiefCallsign, 'CHIEF · SHP-13');
  assert.equal(merged.features.zeroRadius, true);
  assert.equal(merged.features.audioSfx, false);
});

test('One-click launcher parseLaunchArgs enforces loopback host and auto-boot policy', () => {
  const opts = parseLaunchArgs(['--port', '9222', '--play-boot', '--restart']);
  assert.equal(opts.host, '127.0.0.1');
  assert.equal(opts.port, 9222);
  assert.equal(opts.playBoot, true);
  assert.equal(opts.restart, true);
  assert.throws(() => parseLaunchArgs(['--host', '192.168.1.50']));
  assert.throws(() => parseLaunchArgs(['--port', '0']));

  // Auto-boot policy: cold launch plays boot; hot reload stays quiet; --no-boot suppresses all
  const defaultOpts = parseLaunchArgs([]);
  assert.equal(shouldAutoPlayBoot(defaultOpts, true), true);
  assert.equal(shouldAutoPlayBoot(defaultOpts, false), false);
  assert.equal(shouldAutoPlayBoot(parseLaunchArgs(['--play-boot']), false), true);
  assert.equal(shouldAutoPlayBoot(parseLaunchArgs(['--no-boot']), true), false);

  // Cold-launch args enable autoplay by default for V2 Boot voice, with --strict-autoplay opt-out
  assert.deepEqual(buildAntigravityLaunchArgs(defaultOpts), [
    '--remote-debugging-port=9222',
    '--autoplay-policy=no-user-gesture-required'
  ]);
  assert.deepEqual(buildAntigravityLaunchArgs(parseLaunchArgs(['--port', '9333', '--strict-autoplay'])), [
    '--remote-debugging-port=9333'
  ]);
});

test('applySkinSafely injects --apply --play-boot only once during cold hydration and polls --diagnose read-only', async () => {
  const calls = [];
  let pollStep = 0;
  const fakeRun = async (args) => {
    calls.push(args);
    if (args.includes('--apply')) {
      return {
        ok: true,
        targetTitle: 'Antigravity',
        result: { ok: true, status: { mounted: true, domHealth: { matched: 1, total: 6, coreMatched: 1, coreTotal: 4, status: 'degraded' } } }
      };
    }
    // --diagnose calls: first probe checks hasBody before apply, then hydration polls climb 1 -> 2 -> 4
    pollStep += 1;
    if (pollStep === 1) {
      return { ok: true, targetTitle: 'Antigravity', result: { ok: true, mounted: false, hasBody: true } };
    }
    const coreMatched = pollStep === 2 ? 2 : 4;
    return {
      ok: true,
      targetTitle: 'Antigravity',
      result: {
        ok: true,
        mounted: true,
        hasBody: true,
        domHealth: { matched: coreMatched, total: 6, coreMatched, coreTotal: 4, status: coreMatched === 4 ? 'healthy' : 'degraded' }
      }
    };
  };

  const res = await applySkinSafely({
    runCommand: fakeRun,
    host: '127.0.0.1',
    port: 9222,
    playBoot: true,
    didColdLaunch: true,
    waitFn: async () => {}
  });

  const applyCalls = calls.filter((a) => a.includes('--apply'));
  const diagCalls = calls.filter((a) => a.includes('--diagnose'));
  assert.equal(applyCalls.length, 1, 'Cold launch must NOT re-run --apply while Boot animation is playing');
  assert.ok(applyCalls[0].includes('--play-boot'));
  assert.ok(diagCalls.length >= 2, 'Should wait for React hydration via read-only --diagnose');
  assert.equal(res.result.status.domHealth.coreMatched, 4);
  assert.equal(res.result.status.domHealth.status, 'healthy');
});

test('stopAntigravityWindows waits patiently for graceful exit and settles file locks after force fallback', async () => {
  // Case 1: exits cleanly on poll 8 (3.2s) -> never calls /T /F force kill
  const gracefulCalls = [];
  const gracefulWaits = [];
  let checks1 = 0;
  const r1 = await stopAntigravityWindows({
    platform: 'win32',
    runTaskkill: (args) => gracefulCalls.push(args),
    isRunning: () => ++checks1 < 8,
    waitFn: async (ms) => gracefulWaits.push(ms)
  });
  assert.equal(r1.forced, false);
  assert.equal(r1.exitedCleanly, true);
  assert.equal(gracefulCalls.length, 1);
  assert.equal(gracefulCalls[0].includes('/F'), false);
  assert.equal(gracefulWaits[gracefulWaits.length - 1], 1500);

  // Case 2: stays stuck past graceful timeout -> runs /T /F, waits until process clears, then settles 2000ms
  const forceCalls = [];
  const forceWaits = [];
  let checks2 = 0;
  const r2 = await stopAntigravityWindows({
    platform: 'win32',
    runTaskkill: (args) => forceCalls.push(args),
    isRunning: () => ++checks2 < 23,
    waitFn: async (ms) => forceWaits.push(ms),
    gracefulPolls: 20,
    forcePolls: 10
  });
  assert.equal(r2.forced, true);
  assert.equal(r2.exitedCleanly, true);
  assert.equal(forceCalls.length, 2);
  assert.equal(forceCalls[1].includes('/F'), true);
  assert.equal(forceWaits[forceWaits.length - 1], 2000);
});

test('Desktop shortcut planner sanitizes filename, uses Antigravity.exe icon, and defaults to minimized launch-mbcc.cmd', () => {
  assert.equal(sanitizeShortcutName('Antigravity (MBCC).lnk'), 'Antigravity (MBCC)');
  assert.equal(sanitizeShortcutName('bad<>:/\\|?*name'), 'badname');

  const opts = parseShortcutArgs(['--dry-run', '--name', 'Antigravity MBCC']);
  assert.equal(opts.dryRun, true);
  assert.equal(opts.windowStyle, 7);

  const plan = buildShortcutPlan(opts, {
    rootDir: 'G:\\repo',
    detectedExe: 'C:\\Apps\\Antigravity.exe',
    desktopDir: 'C:\\Users\\Test\\Desktop'
  });
  assert.equal(plan.shortcutPath, 'C:\\Users\\Test\\Desktop\\Antigravity MBCC.lnk');
  assert.equal(plan.targetPath, 'G:\\repo\\launch-mbcc.cmd');
  assert.equal(plan.iconLocation, 'C:\\Apps\\Antigravity.exe,0');
  assert.equal(plan.windowStyle, 7);
});

test('sanitizeInspectTargetMeta redacts conversation titles, query params, UUIDs, and local user paths', () => {
  const s1 = sanitizeInspectTargetMeta({
    title: 'Sample Session Title - Antigravity',
    url: 'http://127.0.0.1:41234/workbench/11111111-2222-3333-4444-555555555555?project=demo-repo&c=9a8b7c6d-1111-2222-3333-444455556666#top'
  });
  assert.equal(s1.targetTitle, 'Antigravity [REDACTED]');
  assert.equal(s1.targetUrl, 'http://127.0.0.1:41234/workbench/[UUID]?[REDACTED]#[REDACTED]');
  assert.equal(s1.targetUrl.includes('demo-repo'), false);
  assert.equal(s1.targetUrl.includes('11111111'), false);

  const s2 = sanitizeInspectTargetMeta({
    title: 'Sample Chat',
    url: 'file:///C:/Users/Test/workspace/index.html?session=xyz'
  });
  assert.equal(s2.targetTitle, '[REDACTED]');
  assert.equal(s2.targetUrl.includes('/Users/Test/'), false);
  assert.equal(s2.targetUrl.includes('session=xyz'), false);
});
