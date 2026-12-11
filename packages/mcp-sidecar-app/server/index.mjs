#!/usr/bin/env node
/**
 * Official-Standard Antigravity MCP App Server — MBCC × Shalom (MBCC-S-017)
 *
 * Zero-dependency Node 24 stdio MCP server (JSON-RPC 2.0 over newline-delimited JSON).
 * - Serves `ui://mbcc-shalom/console.html` with MIME `text/html;profile=mcp-app` (< 10 MiB)
 * - Registers `open_mbcc_terminal` with `aux_pane` + `global` entrypoints (all args optional!)
 * - Exposes `get_discity_status` and `update_chief_profile` (persisted to `${PLUGIN_DATA}/state.json`)
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const pluginRoot = path.resolve(__dirname, '..');
const uiHtmlPath = path.join(pluginRoot, 'ui', 'dist', 'app.html');

export const UI_RESOURCE_URI = 'ui://mbcc-shalom/console.html';
export const MCP_APP_MIME = 'text/html;profile=mcp-app';

export const DISCITY_SECTORS = Object.freeze({
  eastside: {
    id: 'eastside',
    code: 'SEC-E04',
    label: '新城 / EASTSIDE',
    tag: '稳态 · 普',
    severity: 'low',
    desc: '凯兰广场周边异方晶监控网出现轻微波动，公共安全局已封锁 N4 东侧通道，暂无需 MBCC 介入。'
  },
  rust: {
    id: 'rust',
    code: 'BR-001',
    label: '锈河 / THE RUST',
    tag: '警戒 · 危',
    severity: 'high',
    desc: '原秀河谷隔离带赤红瘴雾浓度升高，FAC 监测到数支死役游荡群向东岸渗透，建议保持监控链路锁定。'
  },
  syndicate: {
    id: 'syndicate',
    code: 'AREA-002',
    label: '辛迪加 / SYNDICATE',
    tag: '异常 · 狂',
    severity: 'critical',
    desc: '旧西区帮派聚集点爆发多起未登记狂厄觉醒冲突，地下异方晶黑市出现不明加密信道波动。'
  },
  dissea: {
    id: 'dissea',
    code: 'BR-000',
    label: '内海 / DISSEA',
    tag: '封锁 · 危',
    severity: 'high',
    desc: '内海陨星蚀痕深层传出低频精神回响，矿区观测站已按上庭指示下调外部接入权限。'
  },
  whitesands: {
    id: 'whitesands',
    code: 'OUTER-WS',
    label: '白砂之海',
    tag: '气象 · 普',
    severity: 'low',
    desc: '外环灰烬之潮正在西侧沙丘带聚集，涅槃运输 07 号补给车队已提前改道避险。'
  },
  mbcc: {
    id: 'mbcc',
    code: 'MBCC-HQ',
    label: 'MBCC 管理局',
    tag: '本局 · 稳态',
    severity: 'nominal',
    desc: '局内收容区运行正常。局长正在 L244 工作台坐镇总控，S-017 黑石英同步监听全城信道。'
  }
});

export const WHISPERS = Object.freeze([
  '“你好，忙碌的一天要开始了，需要我帮忙吗？还是说，你更想要鼓励？”',
  '“茶香混着花香，难免让人松懈。放心，工作台这边的节奏，我会替你保持清醒。”',
  '“我没什么特异能力，只能靠这个小小的黑三角保护自己——当然，它以后也会保护你。”',
  '“这段结构改得很漂亮。不过上庭教会我的习惯是：越顺手的工具，越要留一条退路。”',
  '“……不用总是那么紧绷，局长。偶尔分我一半工作量，也不算违背管理条例，对吧？”',
  '“嘘……安静下来的时候，连风声都听得很清楚。你专心写吧，我就在旁边看着。”'
]);

const DEFAULT_STATE = Object.freeze({
  chiefCallsign: 'CHIEF · SHP-13',
  bureauCode: 'MBCC-L244',
  activeSector: 'rust',
  mode: 'dark',
  modeExplicit: false,
  schorlState: 'idle',
  whisperIndex: 0
});

function parseDataDir(argv) {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--data-dir=')) {
      const val = arg.slice('--data-dir='.length).trim();
      if (val && !val.includes('${PLUGIN_DATA}')) return val;
    } else if (arg === '--data-dir' && argv[i + 1]) {
      const val = argv[i + 1].trim();
      if (val && !val.includes('${PLUGIN_DATA}')) return val;
    }
  }
  return path.join(os.tmpdir(), 'mbcc-shalom-console-data');
}

function createStateStore(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const statePath = path.join(dataDir, 'state.json');

  function sanitizeState(raw) {
    const base = { ...DEFAULT_STATE };
    if (!raw || typeof raw !== 'object') return base;
    if (typeof raw.chiefCallsign === 'string' && raw.chiefCallsign.trim()) {
      base.chiefCallsign = raw.chiefCallsign.trim().slice(0, 32);
    }
    if (typeof raw.bureauCode === 'string' && raw.bureauCode.trim()) {
      base.bureauCode = raw.bureauCode.trim().slice(0, 24);
    }
    if (typeof raw.activeSector === 'string' && DISCITY_SECTORS[raw.activeSector]) {
      base.activeSector = raw.activeSector;
    }
    if (raw.mode === 'dark' || raw.mode === 'light') {
      base.mode = raw.mode;
      base.modeExplicit = raw.modeExplicit === true || raw.mode === 'light';
    } else if (raw.mode === 'auto' && raw.modeExplicit === true) {
      base.mode = 'auto';
      base.modeExplicit = true;
    }
    if (raw.schorlState === 'idle' || raw.schorlState === 'analyzing' || raw.schorlState === 'alert') {
      base.schorlState = raw.schorlState;
    }
    if (typeof raw.whisperIndex === 'number' && Number.isFinite(raw.whisperIndex)) {
      base.whisperIndex = ((Math.floor(raw.whisperIndex) % WHISPERS.length) + WHISPERS.length) % WHISPERS.length;
    }
    if (typeof raw.updatedAt === 'string') {
      base.updatedAt = raw.updatedAt;
    }
    return base;
  }

  function read() {
    try {
      if (!fs.existsSync(statePath)) return { ...DEFAULT_STATE };
      const raw = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      return sanitizeState(raw);
    } catch {
      return { ...DEFAULT_STATE };
    }
  }

  function write(partial = {}) {
    const cur = read();
    const next = { ...cur };
    if (typeof partial.chiefCallsign === 'string' && partial.chiefCallsign.trim()) {
      next.chiefCallsign = partial.chiefCallsign.trim().slice(0, 32);
    }
    if (typeof partial.activeSector === 'string' && DISCITY_SECTORS[partial.activeSector]) {
      next.activeSector = partial.activeSector;
    }
    if (partial.mode === 'auto' || partial.mode === 'dark' || partial.mode === 'light') {
      next.mode = partial.mode;
      next.modeExplicit = true;
    }
    if (partial.schorlState === 'idle' || partial.schorlState === 'analyzing' || partial.schorlState === 'alert') {
      next.schorlState = partial.schorlState;
    }
    if (typeof partial.whisperIndex === 'number' && Number.isFinite(partial.whisperIndex)) {
      next.whisperIndex = ((Math.floor(partial.whisperIndex) % WHISPERS.length) + WHISPERS.length) % WHISPERS.length;
    }
    next.updatedAt = new Date().toISOString();
    const payload = JSON.stringify(next, null, 2) + '\n';
    const tmpPath = `${statePath}.tmp.${process.pid}`;
    try {
      fs.writeFileSync(tmpPath, payload, 'utf8');
      fs.renameSync(tmpPath, statePath);
    } catch {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // Ignore cleanup failure
      }
      fs.writeFileSync(statePath, payload, 'utf8');
    }
    return next;
  }

  return { statePath, read, write };
}

function getToolDefinitions() {
  return [
    {
      name: 'open_mbcc_terminal',
      description:
        'Open the MBCC × Shalom (MBCC-S-017) auxiliary observation console with 3D Schorl, DisCity in-bureau surveillance map, and Chief profile.',
      inputSchema: {
        type: 'object',
        properties: {
          sector: {
            type: 'string',
            enum: Object.keys(DISCITY_SECTORS),
            description: 'Optional initial DisCity sector to inspect (defaults to saved sector).'
          },
          mode: {
            type: 'string',
            enum: ['auto', 'dark', 'light'],
            description: 'Optional theme mode override (defaults to host sync).'
          }
        },
        additionalProperties: false
      },
      _meta: {
        ui: {
          resourceUri: UI_RESOURCE_URI
        },
        'com.google.antigravity/ui': {
          entrypoints: [
            { type: 'aux_pane', title: 'MBCC 017 协同副屏' },
            { type: 'global', title: 'MBCC 017 协同终端' }
          ]
        }
      }
    },
    {
      name: 'get_discity_status',
      description: 'Return live in-bureau surveillance incident reports for DisCity sectors (Eastside, Rust, Syndicate, DisSea, Whitesands, MBCC-HQ).',
      inputSchema: {
        type: 'object',
        properties: {
          sector: {
            type: 'string',
            enum: Object.keys(DISCITY_SECTORS),
            description: 'Optional single sector id; omit to return all 6 sectors.'
          }
        },
        additionalProperties: false
      },
      _meta: {
        ui: {
          visibility: ['model', 'app']
        }
      }
    },
    {
      name: 'update_chief_profile',
      description: 'Persist Chief callsign, active DisCity sector, theme mode, Schorl posture, or whisper index to plugin storage.',
      inputSchema: {
        type: 'object',
        properties: {
          chiefCallsign: { type: 'string', maxLength: 32 },
          activeSector: { type: 'string', enum: Object.keys(DISCITY_SECTORS) },
          mode: { type: 'string', enum: ['auto', 'dark', 'light'] },
          schorlState: { type: 'string', enum: ['idle', 'analyzing', 'alert'] },
          whisperIndex: { type: 'integer' }
        },
        additionalProperties: false
      },
      _meta: {
        ui: {
          visibility: ['model', 'app']
        }
      }
    }
  ];
}

function createServer(dataDir) {
  const store = createStateStore(dataDir);

  function buildSnapshot(state) {
    const sector = DISCITY_SECTORS[state.activeSector] || DISCITY_SECTORS.rust;
    return {
      state,
      activeSector: sector,
      whisper: WHISPERS[state.whisperIndex % WHISPERS.length],
      sectors: DISCITY_SECTORS
    };
  }

  function handleRequest(req) {
    const { id, method, params = {} } = req;

    if (method === 'initialize') {
      return {
        protocolVersion: params.protocolVersion || '2024-11-05',
        capabilities: {
          tools: {},
          resources: {}
        },
        serverInfo: {
          name: 'mbcc-shalom-console',
          version: '1.0.0'
        }
      };
    }

    if (method === 'ping') {
      return {};
    }

    if (method === 'resources/list') {
      return {
        resources: [
          {
            uri: UI_RESOURCE_URI,
            name: 'MBCC × Shalom 017 协同副屏',
            description: 'Self-contained Antigravity MCP App UI for MBCC-S-017 auxiliary observation pane.',
            mimeType: MCP_APP_MIME
          }
        ]
      };
    }

    if (method === 'resources/read') {
      const uri = params.uri;
      if (uri !== UI_RESOURCE_URI) {
        const err = new Error(`Unknown resource URI: ${uri}`);
        err.code = -32602;
        throw err;
      }
      if (!fs.existsSync(uiHtmlPath)) {
        const err = new Error(`UI bundle missing at ${uiHtmlPath}. Run "npm run build:mcp" first.`);
        err.code = -32603;
        throw err;
      }
      const html = fs.readFileSync(uiHtmlPath, 'utf8');
      return {
        contents: [
          {
            uri: UI_RESOURCE_URI,
            mimeType: MCP_APP_MIME,
            text: html,
            _meta: {
              ui: {
                prefersBorder: false
              }
            }
          }
        ]
      };
    }

    if (method === 'tools/list') {
      return { tools: getToolDefinitions() };
    }

    if (method === 'tools/call') {
      const toolName = params.name;
      const args = params.arguments && typeof params.arguments === 'object' ? params.arguments : {};

      if (toolName === 'open_mbcc_terminal') {
        const patch = {};
        if (args.sector && DISCITY_SECTORS[args.sector]) patch.activeSector = args.sector;
        if (args.mode) patch.mode = args.mode;
        const state = Object.keys(patch).length > 0 ? store.write(patch) : store.read();
        const snap = buildSnapshot(state);
        return {
          content: [
            {
              type: 'text',
              text: `MBCC-L244 协同终端已就绪（${state.chiefCallsign}）· 当前监测区域：${snap.activeSector.label} [${snap.activeSector.code}] — ${snap.activeSector.desc}`
            }
          ],
          structuredContent: snap
        };
      }

      if (toolName === 'get_discity_status') {
        const state = store.read();
        if (args.sector && DISCITY_SECTORS[args.sector]) {
          const sec = DISCITY_SECTORS[args.sector];
          return {
            content: [{ type: 'text', text: `[${sec.code}] ${sec.label} (${sec.tag})：${sec.desc}` }],
            structuredContent: { sector: sec, activeSector: state.activeSector, state }
          };
        }
        const summaryLines = Object.values(DISCITY_SECTORS).map((s) => `- [${s.code}] ${s.label} (${s.tag}): ${s.desc}`);
        return {
          content: [{ type: 'text', text: summaryLines.join('\n') }],
          structuredContent: { sectors: DISCITY_SECTORS, activeSector: state.activeSector, state }
        };
      }

      if (toolName === 'update_chief_profile') {
        const state = store.write(args);
        const snap = buildSnapshot(state);
        return {
          content: [
            {
              type: 'text',
              text: `已持久化局长配置：${state.chiefCallsign} | 监测区：${snap.activeSector.label} | 黑石英：${state.schorlState} | 主题：${state.mode}`
            }
          ],
          structuredContent: snap
        };
      }

      const err = new Error(`Unknown tool: ${toolName}`);
      err.code = -32601;
      throw err;
    }

    // Notifications require no response
    if (id === undefined || id === null) return null;

    const err = new Error(`Method not found: ${method}`);
    err.code = -32601;
    throw err;
  }

  return { handleRequest, store };
}

function startStdioServer() {
  const dataDir = parseDataDir(process.argv.slice(2));
  const server = createServer(dataDir);
  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let req;
    try {
      req = JSON.parse(trimmed);
    } catch {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n'
      );
      return;
    }

    if (!req || typeof req !== 'object' || Array.isArray(req)) {
      process.stdout.write(
        JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32600, message: 'Invalid Request' } }) + '\n'
      );
      return;
    }

    const isNotification = req.id === undefined || req.id === null;
    try {
      const result = server.handleRequest(req);
      if (!isNotification) {
        process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id: req.id, result }) + '\n');
      }
    } catch (err) {
      if (!isNotification) {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: '2.0',
            id: req.id,
            error: {
              code: typeof err.code === 'number' ? err.code : -32603,
              message: err.message || 'Internal error'
            }
          }) + '\n'
        );
      }
    }
  });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename)) {
  startStdioServer();
}
