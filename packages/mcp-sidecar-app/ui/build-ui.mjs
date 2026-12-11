#!/usr/bin/env node
/**
 * Zero-Dependency Builder for Official Antigravity MCP App UI (`ui/dist/app.html`)
 *
 * Produces a single-file, 100% CSP-safe (`default-src 'none'`) HTML application:
 * - Zero external scripts, stylesheets, or font CDNs
 * - Embedded MBCC engraved crest SVG + Option B DisCity terrain relief map (`data:` URI)
 * - Calibrated Dark (`夜华 · 梅紫绯红`) & Light (`意识观测室 · 十二红椅`) themes synced with Antigravity hostContext
 * - 3D rotating Schorl crystal (<=1% sapphire pinpoint), restrained S-017 whispers,
 *   white 4-petal crystal flower ornament, 6-sector in-bureau DisCity surveillance map,
 *   Web Audio Vinyl OST player, and locked Paradeisos card
 * - Full MCP App JSON-RPC 2.0 `window.parent.postMessage` bridge (`ui/initialize`, `tools/call`, `host-context-changed`)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMBCCCrestSVG } from '../../cdp-skin-kit/core/crest-svg.js';
import { loadProjectArtAssets } from '../../cdp-skin-kit/core/art-loader.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pluginRoot = path.resolve(__dirname, '..');
const projectRoot = path.resolve(pluginRoot, '..', '..');

export function buildMcpUi() {
  const art = loadProjectArtAssets(projectRoot);
  const crestWatermarkDark = buildMBCCCrestSVG({ uid: 'mcp-wm-d', mode: 'dark' });
  const crestWatermarkLight = buildMBCCCrestSVG({ uid: 'mcp-wm-l', mode: 'light' });
  const crestBrandDark = buildMBCCCrestSVG({ uid: 'mcp-brand-d', mode: 'dark', compact: true });
  const crestBrandLight = buildMBCCCrestSVG({ uid: 'mcp-brand-l', mode: 'light', compact: true });
  const mapDataUri = art.discityMapDataUri || '';

  const html = `<!DOCTYPE html>
<html lang="zh-CN" data-mode="dark">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>MBCC × Shalom (MBCC-S-017) · 协同观测副屏</title>
  <style>
    :root {
      --bg-void: #08070a;
      --bg-base: #0b080d;
      --bg-surface: #130f17;
      --bg-elevated: #1b1521;
      --ink-primary: #efeaf0;
      --ink-secondary: #cbbcc9;
      --ink-muted: #8b7e8a;
      --plum-deep: #4b223c;
      --plum-primary: #8c5876;
      --plum-bright: #b99aaf;
      --plum-mist: #dfd3de;
      --plum-soft: rgba(140, 88, 118, 0.20);
      --crimson-primary: #9e1d33;
      --crimson-bright: #c82b3f;
      --crimson-alert: #e04b3a;
      --crimson-soft: rgba(158, 29, 51, 0.18);
      --schorl-core: #6e86e6;
      --schorl-glint: #a8b1d2;
      --border-subtle: rgba(185, 154, 175, 0.16);
      --border-strong: rgba(185, 154, 175, 0.30);
      --border-crimson: rgba(158, 29, 51, 0.48);
      --card-bg: rgba(19, 15, 23, 0.88);
      --font-mono: 'JetBrains Mono', 'Cascadia Code', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      --font-sans: 'Inter', 'Noto Sans SC', system-ui, -apple-system, sans-serif;
      --font-serif: 'Noto Serif SC', 'Songti SC', Georgia, serif;
    }

    html[data-mode="light"] {
      --bg-void: #e2e0e4;
      --bg-base: #ecebed;
      --bg-surface: #f7f6f8;
      --bg-elevated: #ffffff;
      --ink-primary: #19141a;
      --ink-secondary: #4e424c;
      --ink-muted: #6a5d68;
      --plum-deep: #4b223c;
      --plum-primary: #6d3a58;
      --plum-bright: #8c5876;
      --plum-mist: #59334a;
      --plum-soft: rgba(109, 58, 88, 0.12);
      --crimson-primary: #761726;
      --crimson-bright: #8e1e2e;
      --crimson-alert: #a82234;
      --crimson-soft: rgba(118, 23, 38, 0.11);
      --schorl-core: #5874d6;
      --schorl-glint: #425bb8;
      --border-subtle: rgba(25, 20, 26, 0.12);
      --border-strong: rgba(25, 20, 26, 0.24);
      --border-crimson: rgba(118, 23, 38, 0.36);
      --card-bg: rgba(247, 246, 248, 0.92);
    }

    * { box-sizing: border-box; margin: 0; padding: 0; }
    html, body {
      min-height: 100%;
      background: var(--bg-base);
      color: var(--ink-primary);
      font-family: var(--font-sans);
      font-size: 12px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .app {
      position: relative;
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px;
      min-height: 100vh;
    }

    .bg-watermark {
      position: fixed;
      inset: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      pointer-events: none;
      opacity: 0.048;
      z-index: 0;
    }
    html[data-mode="light"] .bg-watermark { opacity: 0.06; }
    .bg-watermark svg { width: min(360px, 78vw); height: min(360px, 78vw); }
    .crest-light-only { display: none; }
    html[data-mode="light"] .crest-dark-only { display: none; }
    html[data-mode="light"] .crest-light-only { display: block; }

    .card {
      position: relative;
      z-index: 1;
      background: var(--card-bg);
      border: 1px solid var(--border-subtle);
      padding: 10px 11px;
    }
    .card-crimson { border-color: var(--border-crimson); }

    .row-between {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .mono { font-family: var(--font-mono); }
    .serif { font-family: var(--font-serif); }
    .muted { color: var(--ink-muted); }
    .secondary { color: var(--ink-secondary); }
    .kicker {
      font-family: var(--font-mono);
      font-size: 10px;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--plum-bright);
    }
    .kicker-crimson { color: var(--crimson-bright); }

    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 10px;
      background: var(--bg-void);
      border: 1px solid var(--border-subtle);
      position: relative;
      z-index: 1;
    }
    .brand {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-crest { width: 24px; height: 24px; flex-shrink: 0; }
    .brand-title { font-family: var(--font-mono); font-size: 11px; font-weight: 600; letter-spacing: 0.08em; }
    .brand-sub { font-family: var(--font-mono); font-size: 9px; color: var(--ink-muted); }

    .btn {
      background: transparent;
      color: var(--ink-secondary);
      border: 1px solid var(--border-strong);
      padding: 3px 8px;
      font-family: var(--font-mono);
      font-size: 10px;
      cursor: pointer;
      transition: background 150ms ease, color 150ms ease, border-color 150ms ease;
    }
    .btn:hover {
      background: var(--plum-soft);
      color: var(--ink-primary);
      border-color: var(--plum-primary);
    }
    .btn-active {
      background: var(--crimson-soft);
      color: var(--crimson-bright);
      border-color: var(--border-crimson);
    }

    .schorl-stage {
      position: relative;
      height: 156px;
      margin: 8px 0;
      background: radial-gradient(circle at 50% 50%, rgba(140, 88, 118, 0.12) 0%, transparent 72%);
      border: 1px solid var(--border-subtle);
      cursor: pointer;
      overflow: hidden;
    }
    #schorl-canvas { width: 100%; height: 100%; display: block; }
    .schorl-meta {
      position: absolute;
      left: 8px;
      right: 8px;
      bottom: 6px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-family: var(--font-mono);
      font-size: 10px;
      pointer-events: none;
    }
    .gem {
      display: inline-block;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--schorl-core);
      box-shadow: 0 0 6px var(--schorl-core);
      margin-right: 5px;
      vertical-align: middle;
    }

    .whisper-box {
      padding-top: 8px;
      border-top: 1px solid var(--border-subtle);
    }
    .whisper-text {
      margin-top: 5px;
      font-family: var(--font-serif);
      font-size: 12px;
      line-height: 1.65;
      color: var(--ink-primary);
    }

    .flower-card {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .flower-icon {
      width: 28px;
      height: 28px;
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: center;
      border: 1px solid var(--border-subtle);
      background: var(--plum-soft);
    }

    /* DisCity Surveillance Map (Option B) */
    .map-frame {
      position: relative;
      margin-top: 8px;
      width: 100%;
      aspect-ratio: 16 / 9;
      background: #0a070c;
      border: 1px solid var(--border-strong);
      overflow: hidden;
    }
    .map-bg-img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
      opacity: 0.78;
      filter: contrast(1.06) saturate(0.92);
    }
    .map-vignette {
      position: absolute;
      inset: 0;
      background: radial-gradient(circle at 50% 50%, transparent 45%, rgba(7, 5, 9, 0.74) 100%);
      pointer-events: none;
    }
    .map-svg {
      position: relative;
      z-index: 2;
      width: 100%;
      height: 100%;
      display: block;
    }
    .zone-hotspot { cursor: pointer; }
    .zone-hotspot:hover circle { stroke-width: 2; }
    @keyframes mapPing {
      0% { transform: scale(0.8); opacity: 0.9; }
      100% { transform: scale(1.9); opacity: 0; }
    }
    .map-ping {
      transform-box: fill-box;
      transform-origin: center;
      animation: mapPing 1.9s ease-out infinite;
    }

    .incident-box {
      margin-top: 8px;
      padding: 8px 9px;
      background: var(--bg-surface);
      border: 1px solid var(--border-subtle);
      border-left: 2px solid var(--crimson-primary);
    }
    .incident-tag {
      font-family: var(--font-mono);
      font-size: 9px;
      padding: 1px 6px;
      border: 1px solid var(--border-subtle);
    }
    .incident-desc {
      margin-top: 5px;
      font-size: 11px;
      line-height: 1.55;
      color: var(--ink-secondary);
    }

    .chief-row {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-top: 6px;
    }
    .chief-input {
      flex: 1;
      min-width: 0;
      background: var(--bg-base);
      color: var(--ink-primary);
      border: 1px solid var(--border-strong);
      padding: 4px 7px;
      font-family: var(--font-mono);
      font-size: 11px;
    }

    .vinyl-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .vinyl-disc {
      width: 34px;
      height: 34px;
      border-radius: 50%;
      border: 1px solid var(--border-strong);
      background: radial-gradient(circle, var(--crimson-bright) 0%, var(--crimson-bright) 22%, #140f18 24%, #1f1826 100%);
      flex-shrink: 0;
    }
    @keyframes spinDisc { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
    .vinyl-disc.spinning { animation: spinDisc 4.2s linear infinite; }

    .locked-card {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-color: var(--border-crimson);
      background: linear-gradient(90deg, var(--crimson-soft), transparent);
      font-family: var(--font-mono);
      font-size: 10px;
    }

    @media (prefers-reduced-motion: reduce) {
      .map-ping, .vinyl-disc.spinning { animation: none !important; }
    }
  </style>
</head>
<body>
  <div class="bg-watermark" aria-hidden="true">
    <div class="crest-dark-only">${crestWatermarkDark}</div>
    <div class="crest-light-only">${crestWatermarkLight}</div>
  </div>

  <main class="app">
    <!-- Top Header -->
    <header class="topbar">
      <div class="brand">
        <div class="brand-crest">
          <div class="crest-dark-only">${crestBrandDark}</div>
          <div class="crest-light-only">${crestBrandLight}</div>
        </div>
        <div>
          <div class="brand-title">MBCC-L244 // S-017</div>
          <div class="brand-sub" id="bridge-status">SIDECAR READY</div>
        </div>
      </div>
      <div style="display:flex;gap:5px;">
        <button type="button" class="btn" id="btn-mode-toggle" title="点击循环切换：夜华暗 / 观测亮 / 跟随宿主">夜华暗</button>
      </div>
    </header>

    <!-- Schorl 3D Core + Restrained Daily Whispers -->
    <section class="card">
      <div class="row-between">
        <span class="kicker">SCHORL // 黑石英协同核</span>
        <span class="mono" style="font-size:10px;" id="schorl-state-pill"><span class="gem" id="schorl-gem"></span><span id="schorl-state-text">静默协同 · IDLE</span></span>
      </div>
      <div class="schorl-stage" id="schorl-stage" title="点击晶体切换姿态">
        <canvas id="schorl-canvas"></canvas>
        <div class="schorl-meta">
          <span id="schorl-code" style="color:var(--schorl-glint);">CORE: STABLE</span>
          <span class="muted" id="schorl-sync-hint">点击晶体切换姿态</span>
        </div>
      </div>
      <div class="whisper-box">
        <div class="row-between">
          <span class="kicker kicker-crimson">017 · 协同旁白</span>
          <button type="button" class="btn" id="btn-next-whisper">换一句</button>
        </div>
        <p class="whisper-text" id="whisper-text"></p>
      </div>
    </section>

    <!-- Desk Ornament: White 4-Petal Crystal Flower -->
    <section class="card flower-card">
      <div class="flower-icon" aria-hidden="true">
        <svg viewBox="0 0 28 28" width="20" height="20">
          <g transform="translate(14,14)">
            <path d="M0,0 C3.5,-3.5 3,-9 0,-10.5 C-3,-9 -3.5,-3.5 0,0 Z" fill="var(--ink-primary)" opacity="0.9"/>
            <path d="M0,0 C3.5,3.5 9,3 10.5,0 C9,-3 3.5,-3.5 0,0 Z" fill="var(--ink-primary)" opacity="0.9"/>
            <path d="M0,0 C-3.5,3.5 -3,9 0,10.5 C3,9 3.5,3.5 0,0 Z" fill="var(--ink-primary)" opacity="0.9"/>
            <path d="M0,0 C-3.5,-3.5 -9,-3 -10.5,0 C-9,3 -3.5,3.5 0,0 Z" fill="var(--ink-primary)" opacity="0.9"/>
            <circle cx="0" cy="0" r="1.8" fill="var(--plum-primary)"/>
          </g>
        </svg>
      </div>
      <div>
        <div style="font-weight:600;font-size:11px;">桌上摆件 · 白色四瓣晶花</div>
        <div class="secondary serif" style="font-size:11px;margin-top:2px;">“因为房间里养不活真花，这样反而省心。”</div>
      </div>
    </section>

    <!-- Option B DisCity Live In-Bureau Surveillance Map -->
    <section class="card">
      <div class="row-between">
        <span class="kicker">DISCITY // 狄斯城局内警情态势</span>
        <span class="mono kicker-crimson" id="sector-code">BR-001</span>
      </div>
      <div class="map-frame">
        ${mapDataUri ? `<img class="map-bg-img" src="${mapDataUri}" alt="DisCity tactical terrain relief" />` : ''}
        <div class="map-vignette"></div>
        <svg class="map-svg" viewBox="0 0 320 180" id="discity-svg" role="img" aria-label="狄斯城六区警情态势图">
          <g id="discity-markers"></g>
        </svg>
      </div>
      <div class="incident-box">
        <div class="row-between">
          <strong style="font-size:11px;" id="incident-title">锈河 / THE RUST</strong>
          <span class="incident-tag" id="incident-tag">警戒 · 危</span>
        </div>
        <p class="incident-desc" id="incident-desc"></p>
      </div>
    </section>

    <!-- Chief Identification (Saved via MCP Server) -->
    <section class="card card-crimson">
      <div class="row-between">
        <span class="kicker kicker-crimson">DIRECTOR // 局长坐镇席位</span>
        <span class="mono muted" style="font-size:10px;">MBCC-L244</span>
      </div>
      <div class="chief-row">
        <input type="text" class="chief-input" id="chief-input" maxlength="32" value="CHIEF · SHP-13" aria-label="局长代号"/>
        <button type="button" class="btn" id="btn-save-chief">同步</button>
      </div>
    </section>

    <!-- Vinyl OST Player -->
    <section class="card vinyl-row">
      <div class="vinyl-disc" id="vinyl-disc"></div>
      <div style="flex:1;min-width:0;">
        <div class="kicker kicker-crimson">OST // VINYL</div>
        <div style="font-size:11px;font-weight:600;">《夜华如昼》· 管理局留声机</div>
        <div class="muted" style="font-size:10px;">Web Audio 轻柔合成和弦</div>
      </div>
      <button type="button" class="btn" id="btn-vinyl">▶ 氛围音</button>
    </section>

    <!-- Locked Paradeisos Dossier -->
    <section class="card locked-card">
      <span>PARADEISOS // 休眠封存档案</span>
      <span class="kicker-crimson">权限不足</span>
    </section>
  </main>

  <script>
    (function () {
      'use strict';

      const WHISPERS = [
        '“你好，忙碌的一天要开始了，需要我帮忙吗？还是说，你更想要鼓励？”',
        '“茶香混着花香，难免让人松懈。放心，工作台这边的节奏，我会替你保持清醒。”',
        '“我没什么特异能力，只能靠这个小小的黑三角保护自己——当然，它以后也会保护你。”',
        '“这段结构改得很漂亮。不过上庭教会我的习惯是：越顺手的工具，越要留一条退路。”',
        '“……不用总是那么紧绷，局长。偶尔分我一半工作量，也不算违背管理条例，对吧？”',
        '“嘘……安静下来的时候，连风声都听得很清楚。你专心写吧，我就在旁边看着。”'
      ];

      const ZONES = {
        eastside: {
          x: 270, y: 102, code: 'SEC-E04', color: '#dfd3de',
          label: '新城 / EASTSIDE', tag: '稳态 · 普', isAlert: false,
          desc: '凯兰广场周边异方晶监控网出现轻微波动，公共安全局已封锁 N4 东侧通道，暂无需 MBCC 介入。'
        },
        rust: {
          x: 162, y: 102, code: 'BR-001', color: '#e04b3a',
          label: '锈河 / THE RUST', tag: '警戒 · 危', isAlert: true,
          desc: '原秀河谷隔离带赤红瘴雾浓度升高，FAC 监测到数支死役游荡群向东岸渗透，建议保持监控链路锁定。'
        },
        syndicate: {
          x: 84, y: 92, code: 'AREA-002', color: '#b99aaf',
          label: '辛迪加 / SYNDICATE', tag: '异常 · 狂', isAlert: true,
          desc: '旧西区帮派聚集点爆发多起未登记狂厄觉醒冲突，地下异方晶黑市出现不明加密信道波动。'
        },
        dissea: {
          x: 205, y: 162, code: 'BR-000', color: '#c82b3f',
          label: '内海 / DISSEA', tag: '封锁 · 危', isAlert: true,
          desc: '内海陨星蚀痕深层传出低频精神回响，矿区观测站已按上庭指示下调外部接入权限。'
        },
        whitesands: {
          x: 34, y: 162, code: 'OUTER-WS', color: '#cbbcc9',
          label: '白砂之海', tag: '气象 · 普', isAlert: false,
          desc: '外环灰烬之潮正在西侧沙丘带聚集，涅槃运输 07 号补给车队已提前改道避险。'
        },
        mbcc: {
          x: 214, y: 50, code: 'MBCC-HQ', color: '#e04b3a',
          label: 'MBCC 管理局', tag: '本局 · 稳态', isAlert: false,
          desc: '局内收容区运行正常。局长正在 L244 工作台坐镇总控，S-017 黑石英同步监听全城信道。'
        }
      };

      const state = {
        chiefCallsign: 'CHIEF · SHP-13',
        activeSector: 'rust',
        mode: 'dark',
        hostTheme: 'dark',
        skinTheme: null,
        schorlState: 'idle',
        schorlMode: 'auto',
        schorlSynced: false,
        whisperIndex: 0
      };

      const prefersReducedMotion = Boolean(
        window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );

      // =========================================================================
      // 1. Official MCP App JSON-RPC 2.0 Host Bridge (window.parent.postMessage)
      // =========================================================================
      let rpcNextId = 1;
      const rpcPending = new Map();
      const inIframe = window.parent && window.parent !== window;

      function sendRpc(method, params) {
        if (!inIframe) return Promise.resolve({ ok: false, standalone: true, result: null });
        const id = rpcNextId++;
        return new Promise((resolve) => {
          const timer = setTimeout(() => {
            rpcPending.delete(id);
            resolve({ ok: false, error: { code: -32000, message: 'RPC timeout' } });
          }, 3000);
          rpcPending.set(id, { resolve, timer });
          try {
            window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
          } catch (err) {
            clearTimeout(timer);
            rpcPending.delete(id);
            resolve({ ok: false, error: { code: -32000, message: String(err && err.message || err) } });
          }
        });
      }

      function sendNotification(method, params) {
        if (!inIframe) return;
        try {
          window.parent.postMessage({ jsonrpc: '2.0', method, params: params || {} }, '*');
        } catch (_) {}
      }

      let lastHostSchorlSyncAt = 0;
      let initialServerSyncPending = inIframe;
      let hasAuthoritativeServerState = false;
      let liveStateUpdatedAtMs = 0;
      let pendingInitialToolResult = null;
      let userOverrodeMode = false;

      function parseUpdatedAtMs(s) {
        if (!s || typeof s.updatedAt !== 'string') return 0;
        const parsed = Date.parse(s.updatedAt);
        return Number.isFinite(parsed) ? parsed : 0;
      }

      function notifyMainSkin(payload) {
        try {
          if (window.parent && window.parent !== window) {
            window.parent.postMessage(payload, '*');
          }
        } catch (_) {}
        try {
          if (window.top && window.top !== window && window.top !== window.parent) {
            window.top.postMessage(payload, '*');
          }
        } catch (_) {}
      }

      function applyStateSnapshot(snap, opts) {
        if (!snap || typeof snap !== 'object') return;
        const s = snap.state || snap;
        if (!s || typeof s !== 'object') return;
        const fromToolNotification = Boolean(opts && opts.fromToolNotification);
        const authoritative = Boolean(opts && opts.authoritative);
        const incomingMs = parseUpdatedAtMs(s);
        const hasModernSchema = typeof s.modeExplicit === 'boolean';

        if (fromToolNotification) {
          if (initialServerSyncPending) {
            pendingInitialToolResult = snap;
            return;
          }
          if (hasAuthoritativeServerState) {
            if (!hasModernSchema) return;
            if (liveStateUpdatedAtMs > 0 && (!incomingMs || incomingMs < liveStateUpdatedAtMs)) return;
          }
        }

        if (typeof s.chiefCallsign === 'string') state.chiefCallsign = s.chiefCallsign;
        if (typeof s.activeSector === 'string' && ZONES[s.activeSector]) state.activeSector = s.activeSector;
        if (!userOverrodeMode && (authoritative || hasModernSchema) && (s.mode === 'auto' || s.mode === 'dark' || s.mode === 'light')) {
          state.mode = s.mode;
        }
        if (!state.schorlSynced && (s.schorlState === 'idle' || s.schorlState === 'analyzing' || s.schorlState === 'alert')) {
          state.schorlState = s.schorlState;
        }
        if (typeof s.whisperIndex === 'number') {
          state.whisperIndex = ((Math.floor(s.whisperIndex) % WHISPERS.length) + WHISPERS.length) % WHISPERS.length;
        }
        if (authoritative) {
          hasAuthoritativeServerState = true;
          if (incomingMs > liveStateUpdatedAtMs) liveStateUpdatedAtMs = incomingMs;
        } else if (incomingMs > liveStateUpdatedAtMs) {
          liveStateUpdatedAtMs = incomingMs;
        }
        renderAllUI();
      }

      function persistPatch(patch) {
        if (!inIframe) return Promise.resolve({ ok: true, standalone: true, result: null });
        return sendRpc('tools/call', { name: 'update_chief_profile', arguments: patch }).then((res) => {
          const savedState = res && res.ok && res.result && res.result.structuredContent && res.result.structuredContent.state;
          if (savedState && typeof savedState === 'object') {
            hasAuthoritativeServerState = true;
            const ms = parseUpdatedAtMs(savedState);
            if (ms > liveStateUpdatedAtMs) liveStateUpdatedAtMs = ms;
          }
          return res;
        });
      }

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (msg && typeof msg === 'object' && msg.type === 'mbcc-shalom:schorl-sync') {
          if (msg.schorlState === 'idle' || msg.schorlState === 'analyzing' || msg.schorlState === 'alert') {
            state.schorlState = msg.schorlState;
            state.schorlMode = msg.mode === 'manual' ? 'manual' : 'auto';
            state.schorlSynced = true;
            lastHostSchorlSyncAt = Date.now();
            renderSchorlLabels();
          }
          if (msg.themeMode === 'dark' || msg.themeMode === 'light') {
            state.skinTheme = msg.themeMode;
            renderTheme();
          }
          if (msg.requestAck && event.source && event.source !== window) {
            try {
              event.source.postMessage({ type: 'mbcc-shalom:sidecar-ready', version: 2 }, '*');
            } catch (_) {}
          }
          return;
        }
        if (!msg || msg.jsonrpc !== '2.0') return;
        if (msg.id !== undefined && msg.id !== null && rpcPending.has(msg.id)) {
          const entry = rpcPending.get(msg.id);
          clearTimeout(entry.timer);
          rpcPending.delete(msg.id);
          if (msg.error) {
            entry.resolve({ ok: false, error: msg.error });
          } else {
            entry.resolve({ ok: true, result: msg.result || null });
          }
          return;
        }
        if (msg.method === 'ping' && msg.id !== undefined && msg.id !== null) {
          try {
            window.parent.postMessage({ jsonrpc: '2.0', id: msg.id, result: {} }, '*');
          } catch (_) {}
          return;
        }
        if (msg.method === 'ui/notifications/host-context-changed' && msg.params) {
          if (msg.params.theme === 'light' || msg.params.theme === 'dark') {
            state.hostTheme = msg.params.theme;
            renderTheme();
          }
        } else if (msg.method === 'ui/notifications/tool-result' && msg.params) {
          if (msg.params.structuredContent) {
            applyStateSnapshot(msg.params.structuredContent, { fromToolNotification: true });
          }
        }
      });

      if (inIframe) {
        const settleInitialSync = (authoritativeSnap) => {
          if (!initialServerSyncPending) return;
          initialServerSyncPending = false;
          if (authoritativeSnap && authoritativeSnap.state) {
            pendingInitialToolResult = null;
            applyStateSnapshot(authoritativeSnap, { authoritative: true });
          } else if (pendingInitialToolResult) {
            const cached = pendingInitialToolResult;
            pendingInitialToolResult = null;
            applyStateSnapshot(cached, { fromToolNotification: true });
          }
        };

        const initSyncFallbackTimer = setTimeout(() => settleInitialSync(null), 1500);

        sendRpc('ui/initialize', {
          protocolVersion: '2026-01-26',
          appInfo: { name: 'mbcc-shalom-console', version: '1.0.0' },
          appCapabilities: {}
        }).then((rpcRes) => {
          const res = rpcRes && rpcRes.ok ? rpcRes.result : null;
          const badge = document.getElementById('bridge-status');
          if (res && res.hostContext && (res.hostContext.theme === 'light' || res.hostContext.theme === 'dark')) {
            state.hostTheme = res.hostContext.theme;
            renderTheme();
          }
          if (badge) badge.textContent = res ? 'HOST LINKED' : 'STANDALONE MODE';
          sendNotification('ui/notifications/initialized', {});

          // Pull live state.json from MCP server so restored aux_pane tabs never stay stuck on stale cached tool-result snapshots
          return sendRpc('tools/call', { name: 'get_discity_status', arguments: {} }).then((statusRes) => {
            clearTimeout(initSyncFallbackTimer);
            const liveSnap = statusRes && statusRes.ok && statusRes.result && statusRes.result.structuredContent;
            settleInitialSync(liveSnap && liveSnap.state ? liveSnap : null);
          });
        }).catch(() => {
          clearTimeout(initSyncFallbackTimer);
          settleInitialSync(null);
        });
      }

      // =========================================================================
      // 2. Theme, DisCity Surveillance Map & Whispers
      // =========================================================================
      function effectiveTheme() {
        return state.mode === 'auto' ? (state.skinTheme || state.hostTheme) : state.mode;
      }

      function renderTheme() {
        const active = effectiveTheme();
        document.documentElement.dataset.mode = active;
        const btn = document.getElementById('btn-mode-toggle');
        if (btn) {
          if (state.mode === 'auto') {
            btn.textContent = active === 'light' ? '跟随 · 亮' : '跟随 · 暗';
          } else {
            btn.textContent = active === 'light' ? '观测亮' : '夜华暗';
          }
        }
      }

      function renderDisCityMap() {
        const group = document.getElementById('discity-markers');
        if (!group) return;
        while (group.firstChild) group.removeChild(group.firstChild);
        const ns = 'http://www.w3.org/2000/svg';

        const makeSvg = (tag, attrs, text) => {
          const el = document.createElementNS(ns, tag);
          Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, String(v)));
          if (text !== undefined) el.textContent = text;
          return el;
        };

        Object.entries(ZONES).forEach(([key, z]) => {
          const isActive = key === state.activeSector;
          const g = document.createElementNS(ns, 'g');
          g.setAttribute('class', 'zone-hotspot');
          const flipLeft = z.x > 245;
          const lx = flipLeft ? z.x - 8 : z.x + 8;
          const anchor = flipLeft ? 'end' : 'start';
          const shortTitle = z.label.split(' / ')[0];

          if (isActive) {
            g.appendChild(
              makeSvg('circle', {
                cx: z.x, cy: z.y, r: 8, fill: 'none', stroke: z.color, 'stroke-width': 1.2, class: 'map-ping'
              })
            );
          }
          g.appendChild(
            makeSvg('circle', {
              cx: z.x, cy: z.y, r: isActive ? 6.2 : 4.2, fill: 'rgba(7,5,9,0.78)', stroke: z.color, 'stroke-width': isActive ? 1.5 : 1
            })
          );
          g.appendChild(
            makeSvg('circle', { cx: z.x, cy: z.y, r: isActive ? 2.5 : 1.7, fill: z.color })
          );
          g.appendChild(
            makeSvg('rect', {
              x: flipLeft ? lx - 56 : lx - 2,
              y: z.y - 9.5,
              width: 58,
              height: 14,
              fill: 'rgba(7,5,9,0.84)',
              stroke: isActive ? z.color : 'rgba(255,255,255,0.16)',
              'stroke-width': 0.6
            })
          );
          g.appendChild(
            makeSvg(
              'text',
              {
                x: flipLeft ? lx - 4 : lx + 2,
                y: z.y + 0.5,
                'text-anchor': anchor,
                fill: isActive ? '#ffffff' : '#d6cad5',
                'font-size': 8,
                'font-family': 'sans-serif',
                'font-weight': isActive ? '700' : '500'
              },
              shortTitle
            )
          );

          g.addEventListener('click', () => {
            state.activeSector = key;
            renderDisCityMap();
            persistPatch({ activeSector: key });
          });
          group.appendChild(g);
        });

        const cur = ZONES[state.activeSector] || ZONES.rust;
        document.getElementById('sector-code').textContent = cur.code;
        document.getElementById('incident-title').textContent = cur.label;
        document.getElementById('incident-desc').textContent = cur.desc;
        const tagEl = document.getElementById('incident-tag');
        tagEl.textContent = cur.tag;
        tagEl.style.background = cur.isAlert ? 'var(--crimson-soft)' : 'var(--plum-soft)';
        tagEl.style.color = cur.isAlert ? 'var(--crimson-bright)' : 'var(--plum-bright)';
      }

      function renderSchorlLabels() {
        const gem = document.getElementById('schorl-gem');
        const txt = document.getElementById('schorl-state-text');
        const code = document.getElementById('schorl-code');
        const hint = document.getElementById('schorl-sync-hint');
        if (state.schorlState === 'alert') {
          gem.style.background = 'var(--crimson-bright)';
          gem.style.boxShadow = '0 0 8px var(--crimson-bright)';
          txt.textContent = '警戒监视 · ALERT';
          code.textContent = 'ALERT: S-017';
          code.style.color = 'var(--crimson-bright)';
        } else if (state.schorlState === 'analyzing') {
          gem.style.background = 'var(--schorl-core)';
          gem.style.boxShadow = '0 0 10px var(--schorl-core)';
          txt.textContent = '黑石英分析 · ACTIVE';
          code.textContent = 'CORE: ANALYZING';
          code.style.color = 'var(--schorl-glint)';
        } else {
          gem.style.background = 'var(--schorl-core)';
          gem.style.boxShadow = '0 0 6px var(--schorl-core)';
          txt.textContent = '静默协同 · IDLE';
          code.textContent = 'CORE: STABLE';
          code.style.color = 'var(--schorl-glint)';
        }
        if (hint) {
          hint.textContent = state.schorlSynced
            ? (state.schorlMode === 'manual' ? '主窗同步 · 手动锁定' : '主窗同步 · 自动感知')
            : '点击晶体切换姿态';
        }
      }

      function renderAllUI() {
        renderTheme();
        renderSchorlLabels();
        renderDisCityMap();
        document.getElementById('whisper-text').textContent = WHISPERS[state.whisperIndex % WHISPERS.length];
        const ci = document.getElementById('chief-input');
        if (ci && document.activeElement !== ci && ci.value !== state.chiefCallsign) ci.value = state.chiefCallsign;
      }

      // =========================================================================
      // 3. 3D Elongated Rotating Schorl Crystal (~2.7:1, <=1% Sapphire Pinpoint)
      // =========================================================================
      const schorlCanvas = document.getElementById('schorl-canvas');
      let schorlAngle = 0;

      function drawSchorl(ctx, cx, cy, scale, angle, mode, isLight) {
        const tilt = 0.22;
        const proj = ([x, y, z]) => {
          const rx = x * Math.cos(angle) - z * Math.sin(angle);
          const rz = x * Math.sin(angle) + z * Math.cos(angle);
          const ry = y * Math.cos(tilt) - rz * Math.sin(tilt);
          const fz = y * Math.sin(tilt) + rz * Math.cos(tilt);
          const persp = 4.4 / (4.4 - fz);
          return { x: cx + rx * scale * persp, y: cy + ry * scale * persp, z: fz };
        };
        const gap = 0.16, r = 0.62;
        const top = proj([0, -1.78, 0]);
        const bot = proj([0, 1.78, 0]);
        const up = [[r, -gap, 0], [0, -gap, r], [-r, -gap, 0], [0, -gap, -r]].map(proj);
        const dn = [[r, gap, 0], [0, gap, r], [-r, gap, 0], [0, gap, -r]].map(proj);

        const drawHalf = (apex, ring) => {
          const faces = [0, 1, 2, 3].map((i) => {
            const a = ring[i], b = ring[(i + 1) % 4];
            return { a, b, avgZ: (apex.z + a.z + b.z) / 3, light: i % 2 === 0 ? 1 : 0.6 };
          }).sort((u, v) => u.avgZ - v.avgZ);

          faces.forEach((f) => {
            ctx.beginPath();
            ctx.moveTo(apex.x, apex.y);
            ctx.lineTo(f.a.x, f.a.y);
            ctx.lineTo(f.b.x, f.b.y);
            ctx.closePath();
            ctx.fillStyle = isLight
              ? (f.light > 0.8 ? 'rgba(28,25,34,0.92)' : 'rgba(14,12,18,0.94)')
              : (f.light > 0.8 ? 'rgba(20,17,26,0.94)' : 'rgba(8,7,11,0.96)');
            ctx.fill();
            ctx.strokeStyle = mode === 'alert'
              ? 'rgba(208,46,66,0.92)'
              : (isLight ? 'rgba(110,106,124,0.85)' : 'rgba(223,211,222,0.78)');
            ctx.lineWidth = 0.95;
            ctx.stroke();
          });
        };

        drawHalf(bot, dn);

        const coreCol = mode === 'alert' ? 'rgba(208,46,66,0.92)' : 'rgba(110,134,230,0.92)';
        const grad = ctx.createRadialGradient(cx, cy, 0.4, cx, cy, scale * 0.36);
        grad.addColorStop(0, 'rgba(246,248,255,1)');
        grad.addColorStop(0.32, coreCol);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, scale * 0.36, 0, Math.PI * 2);
        ctx.fill();

        for (let s = 0; s < 4; s++) {
          const sa = angle * 1.4 + s * 1.57;
          const sx = cx + Math.cos(sa) * scale * 0.78;
          const sy = cy + Math.sin(sa) * scale * 0.16;
          ctx.fillStyle = 'rgba(22,18,28,0.9)';
          ctx.strokeStyle = 'rgba(210,198,212,0.5)';
          ctx.lineWidth = 0.5;
          ctx.beginPath();
          ctx.moveTo(sx, sy - 2.2); ctx.lineTo(sx + 1.8, sy); ctx.lineTo(sx, sy + 2.2); ctx.lineTo(sx - 1.8, sy);
          ctx.closePath();
          ctx.fill(); ctx.stroke();
        }
        drawHalf(top, up);
      }

      function renderSchorlLoop() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const rect = schorlCanvas.getBoundingClientRect();
        const w = Math.max(140, Math.floor(rect.width || 240));
        const h = Math.max(120, Math.floor(rect.height || 156));
        if (schorlCanvas.width !== Math.floor(w * dpr) || schorlCanvas.height !== Math.floor(h * dpr)) {
          schorlCanvas.width = Math.floor(w * dpr);
          schorlCanvas.height = Math.floor(h * dpr);
        }
        const ctx = schorlCanvas.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, w, h);

        const speed = state.schorlState === 'analyzing' ? 0.032 : (state.schorlState === 'alert' ? 0.022 : 0.011);
        if (!prefersReducedMotion && !document.hidden) schorlAngle += speed;

        const cx = w / 2;
        const cy = h / 2 - 4 + Math.sin(schorlAngle * 2) * 3;
        drawSchorl(ctx, cx, cy, 32, schorlAngle, state.schorlState, effectiveTheme() === 'light');
        if (!prefersReducedMotion) requestAnimationFrame(renderSchorlLoop);
      }

      // =========================================================================
      // 4. Web Audio Nocturnal Vinyl OST Synthesizer
      // =========================================================================
      let audioCtx = null;
      let vinylPlaying = false;
      let vinylTimer = null;
      let chordStep = 0;
      const CHORDS = [220.0, 261.63, 329.63, 392.0, 293.66, 246.94];

      function playVinylNote() {
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (!Ctx) return;
          if (!audioCtx) audioCtx = new Ctx();
          if (audioCtx.state === 'suspended') {
            audioCtx.resume().catch(() => {});
            return;
          }
          const now = audioCtx.currentTime;
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(CHORDS[chordStep++ % CHORDS.length], now);
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.linearRampToValueAtTime(0.018, now + 0.45);
          gain.gain.exponentialRampToValueAtTime(0.0004, now + 2.1);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now);
          osc.stop(now + 2.2);
        } catch (_) {}
      }

      function stopVinyl() {
        vinylPlaying = false;
        if (vinylTimer) {
          clearInterval(vinylTimer);
          vinylTimer = null;
        }
        const disc = document.getElementById('vinyl-disc');
        const btn = document.getElementById('btn-vinyl');
        if (disc) disc.classList.remove('spinning');
        if (btn) {
          btn.textContent = '▶ 氛围音';
          btn.classList.remove('btn-active');
        }
      }

      document.addEventListener('visibilitychange', () => {
        if (document.hidden && vinylPlaying) stopVinyl();
      });
      window.addEventListener('pagehide', () => {
        if (vinylPlaying) stopVinyl();
      });

      // =========================================================================
      // 5. Event Bindings
      // =========================================================================
      let chiefSaveTimer = null;
      let chiefFeedbackTimer = null;

      function setChiefButtonLabel(label, resetDelay = 1200) {
        const btn = document.getElementById('btn-save-chief');
        if (!btn) return;
        btn.textContent = label;
        if (chiefFeedbackTimer) clearTimeout(chiefFeedbackTimer);
        if (resetDelay > 0) {
          chiefFeedbackTimer = setTimeout(() => {
            btn.textContent = '同步';
            chiefFeedbackTimer = null;
          }, resetDelay);
        }
      }

      async function saveChiefCallsign() {
        const inputEl = document.getElementById('chief-input');
        const val = ((inputEl && inputEl.value) || '').trim() || 'CHIEF · SHP-13';
        state.chiefCallsign = val;
        if (!inIframe) {
          setChiefButtonLabel('本地生效');
          return;
        }
        setChiefButtonLabel('同步中...', 0);
        const res = await persistPatch({ chiefCallsign: val });
        if (res && res.ok && !(res.result && res.result.isError)) {
          setChiefButtonLabel('已同步');
        } else {
          setChiefButtonLabel('同步失败', 2000);
        }
      }

      document.getElementById('btn-mode-toggle').addEventListener('click', () => {
        const next = state.mode === 'dark' ? 'light' : (state.mode === 'light' ? 'auto' : 'dark');
        userOverrodeMode = true;
        state.mode = next;
        renderTheme();
        persistPatch({ mode: next });
      });

      document.getElementById('schorl-stage').addEventListener('click', () => {
        const next = state.schorlState === 'idle' ? 'analyzing' : (state.schorlState === 'analyzing' ? 'alert' : 'idle');
        const nextMode = state.schorlSynced && next === 'idle' ? 'auto' : 'manual';
        state.schorlState = next;
        state.schorlMode = nextMode;
        renderSchorlLabels();
        persistPatch({ schorlState: next });
        notifyMainSkin({ type: 'mbcc-shalom:schorl-state', schorlState: next, mode: nextMode });
      });

      document.getElementById('btn-next-whisper').addEventListener('click', () => {
        state.whisperIndex = (state.whisperIndex + 1) % WHISPERS.length;
        document.getElementById('whisper-text').textContent = WHISPERS[state.whisperIndex];
        persistPatch({ whisperIndex: state.whisperIndex });
      });

      document.getElementById('btn-save-chief').addEventListener('click', () => {
        if (chiefSaveTimer) {
          clearTimeout(chiefSaveTimer);
          chiefSaveTimer = null;
        }
        saveChiefCallsign();
      });

      const chiefInputEl = document.getElementById('chief-input');
      if (chiefInputEl) {
        chiefInputEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            if (chiefSaveTimer) {
              clearTimeout(chiefSaveTimer);
              chiefSaveTimer = null;
            }
            saveChiefCallsign();
          }
        });
        chiefInputEl.addEventListener('input', () => {
          if (chiefSaveTimer) clearTimeout(chiefSaveTimer);
          chiefSaveTimer = setTimeout(() => {
            chiefSaveTimer = null;
            saveChiefCallsign();
          }, 500);
        });
      }

      document.getElementById('btn-vinyl').addEventListener('click', () => {
        if (vinylPlaying) {
          stopVinyl();
          return;
        }
        vinylPlaying = true;
        const disc = document.getElementById('vinyl-disc');
        const btn = document.getElementById('btn-vinyl');
        if (vinylTimer) { clearInterval(vinylTimer); vinylTimer = null; }
        disc.classList.add('spinning');
        btn.textContent = '⏸ 静音';
        btn.classList.add('btn-active');
        try {
          const Ctx = window.AudioContext || window.webkitAudioContext;
          if (Ctx) {
            if (!audioCtx) audioCtx = new Ctx();
            if (audioCtx.state === 'suspended') {
              audioCtx.resume().then(() => { if (vinylPlaying) playVinylNote(); }).catch(() => {});
            } else {
              playVinylNote();
            }
          }
        } catch (_) {}
        vinylTimer = setInterval(playVinylNote, 1800);
      });

      renderAllUI();
      renderSchorlLoop();

      // Announce readiness to main-window Track 1 Schorl monitor (supports direct & nested iframes)
      let syncHeartbeatTimer = null;
      if (inIframe) {
        const announceReady = () => notifyMainSkin({ type: 'mbcc-shalom:sidecar-ready', version: 2 });
        announceReady();
        setTimeout(() => { if (!state.schorlSynced) announceReady(); }, 600);
        setTimeout(() => { if (!state.schorlSynced) announceReady(); }, 1800);
        syncHeartbeatTimer = setInterval(() => {
          if (!document.hidden && Date.now() - lastHostSchorlSyncAt > 4500) {
            announceReady();
          }
        }, 4500);
        document.addEventListener('visibilitychange', () => {
          if (!document.hidden) announceReady();
        });
        window.addEventListener('pagehide', () => {
          if (syncHeartbeatTimer) {
            clearInterval(syncHeartbeatTimer);
            syncHeartbeatTimer = null;
          }
        });
      }
    })();
  </script>
</body>
</html>
`;

  const distDir = path.join(pluginRoot, 'ui', 'dist');
  fs.mkdirSync(distDir, { recursive: true });
  const outPath = path.join(distDir, 'app.html');
  fs.writeFileSync(outPath, html, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  return { outPath, bytes };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  const res = buildMcpUi();
  console.log(`[build:mcp] Built ${path.relative(projectRoot, res.outPath)} (${(res.bytes / 1024).toFixed(1)} KiB)`);
}
