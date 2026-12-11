/**
 * Safe Local Artwork Loader (Node-side, used at build time or local CLI preview).
 * - Only accepts explicit safe image extensions (.jpg, .jpeg, .png, .webp, .svg)
 * - Enforces a strict 8 MiB file-size cap to prevent accidental memory bloat
 * - Gracefully returns null if user artwork is absent (zero crashes on clean clones)
 */

import fs from 'node:fs';
import path from 'node:path';

export const ALLOWED_EXTENSIONS = Object.freeze({
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml'
});

export const ALLOWED_AUDIO_EXTENSIONS = Object.freeze({
  '.m4a': 'audio/mp4'
});

export const MAX_ART_BYTES = 8 * 1024 * 1024; // 8 MiB
export const MAX_VOICE_BYTES = 2 * 1024 * 1024; // 2 MiB per fixed voice track

/**
 * Permanently locked 3-track Shalom original voice manifest.
 * Strictly NO directory scanning, NO user audio uploader, NO TTS fallback.
 */
export const FIXED_VOICE_FILES = Object.freeze({
  boot: 'assets/voice/Vo_Shalom_yehuaruzhou_specialattention_001.m4a',
  shutdown: 'assets/voice/shalom_en_final_freedom.m4a',
  idle: 'assets/voice/Vo_Shalom_idle_001.m4a'
});

export const V2_CINEMA_LAYERS_REL_PATH = 'assets/vision/v2-cinema-layers.json';

export const REQUIRED_V2_LAYER_KEYS = Object.freeze([
  'lineHair',
  'lineUpper',
  'lineLower',
  'glowFull',
  'glowRim',
  'noirColor',
  'noirMono',
  'sil'
]);

/**
 * Reads a single local image file and encodes it as a data URI.
 * Returns null if the file does not exist; throws only on unsafe extension or oversized file.
 */
export function loadImageAsDataUri(filePath, { maxBytes = MAX_ART_BYTES } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = ALLOWED_EXTENSIONS[ext];
  if (!mime) {
    throw new Error(`Unsupported artwork extension "${ext}" for ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) return null;
  if (stat.size > maxBytes) {
    throw new Error(`Artwork file exceeds ${maxBytes} bytes (${stat.size} bytes): ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Finds the first matching file in a directory by base name (e.g. "sidebar-skin").
 */
export function findLocalArtFile(dirPath, baseName) {
  if (!dirPath || !fs.existsSync(dirPath)) return null;
  for (const ext of Object.keys(ALLOWED_EXTENSIONS)) {
    const candidate = path.join(dirPath, `${baseName}${ext}`);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

/**
 * Loads optional local art assets for bundling (gracefully returns null when missing).
 */
export function loadProjectArtAssets(projectRoot) {
  const userArtDir = path.join(projectRoot, 'assets', 'user-art');
  const mapsDir = path.join(projectRoot, 'assets', 'maps');

  const sidebarPath = findLocalArtFile(userArtDir, 'sidebar-skin');
  const portraitPath = findLocalArtFile(userArtDir, 'portrait') || findLocalArtFile(userArtDir, 'shalom-portrait');
  const discityMapPath = findLocalArtFile(userArtDir, 'discity-map') || findLocalArtFile(mapsDir, 'discity-terrain');

  return {
    sidebarSkinDataUri: sidebarPath ? loadImageAsDataUri(sidebarPath) : null,
    portraitDataUri: portraitPath ? loadImageAsDataUri(portraitPath) : null,
    discityMapDataUri: discityMapPath ? loadImageAsDataUri(discityMapPath) : null,
    sources: {
      sidebarSkin: sidebarPath ? path.relative(projectRoot, sidebarPath) : null,
      portrait: portraitPath ? path.relative(projectRoot, portraitPath) : null,
      discityMap: discityMapPath ? path.relative(projectRoot, discityMapPath) : null
    }
  };
}

/**
 * Reads a single locked local `.m4a` voice track and encodes it as a data URI.
 * Returns null if missing; throws only on unsupported extension or oversized file.
 */
export function loadAudioAsDataUri(filePath, { maxBytes = MAX_VOICE_BYTES } = {}) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const ext = path.extname(filePath).toLowerCase();
  const mime = ALLOWED_AUDIO_EXTENSIONS[ext];
  if (!mime) {
    throw new Error(`Unsupported audio extension "${ext}" for ${filePath}`);
  }
  const stat = fs.statSync(filePath);
  if (!stat.isFile()) return null;
  if (stat.size > maxBytes) {
    throw new Error(`Voice file exceeds ${maxBytes} bytes (${stat.size} bytes): ${filePath}`);
  }
  const buf = fs.readFileSync(filePath);
  return `data:${mime};base64,${buf.toString('base64')}`;
}

/**
 * Loads ONLY the 3 permanently locked Shalom original voice tracks (no directory scanning).
 */
export function loadFixedVoiceAssets(projectRoot) {
  const uris = { boot: null, shutdown: null, idle: null };
  const sources = { boot: null, shutdown: null, idle: null };
  const bytes = { boot: 0, shutdown: 0, idle: 0, total: 0 };

  for (const [slot, relPath] of Object.entries(FIXED_VOICE_FILES)) {
    const fullPath = path.join(projectRoot, relPath);
    const dataUri = loadAudioAsDataUri(fullPath);
    if (dataUri) {
      uris[slot] = dataUri;
      sources[slot] = relPath;
      bytes[slot] = Buffer.byteLength(dataUri, 'utf8');
      bytes.total += bytes[slot];
    }
  }

  return { uris, sources, bytes };
}

/**
 * Loads the pre-baked, pixel-registered V2 Cinema 1160x780 WebP layers and anchor metadata.
 * Gracefully returns null if absent so clean clones/unit tests degrade cleanly without crashing.
 */
export function loadV2CinemaLayers(projectRoot) {
  const fullPath = path.join(projectRoot, V2_CINEMA_LAYERS_REL_PATH);
  if (!fs.existsSync(fullPath)) return null;
  const stat = fs.statSync(fullPath);
  if (!stat.isFile()) return null;
  if (stat.size > MAX_ART_BYTES) {
    throw new Error(`V2 cinema layers JSON exceeds ${MAX_ART_BYTES} bytes (${stat.size} bytes): ${fullPath}`);
  }
  const parsed = JSON.parse(fs.readFileSync(fullPath, 'utf8'));
  if (!parsed || typeof parsed !== 'object' || typeof parsed.w !== 'number' || typeof parsed.h !== 'number') {
    throw new Error(`Invalid V2 cinema layers metadata in ${fullPath}`);
  }
  if (!parsed.layers || typeof parsed.layers !== 'object') {
    throw new Error(`Missing layers map in ${fullPath}`);
  }
  const layers = {};
  for (const key of REQUIRED_V2_LAYER_KEYS) {
    const uri = parsed.layers[key];
    if (typeof uri !== 'string' || !uri.startsWith('data:image/webp;base64,')) {
      throw new Error(`Invalid or missing WebP data URI for layer "${key}" in ${fullPath}`);
    }
    layers[key] = uri;
  }

  return {
    source: V2_CINEMA_LAYERS_REL_PATH,
    bytes: stat.size,
    data: {
      w: parsed.w,
      h: parsed.h,
      schorlCenter: parsed.schorlCenter || { x: 414, y: 134 },
      strokeSparks: parsed.strokeSparks || { hair: [], upper: [], lower: [] },
      dissolveSeeds: Array.isArray(parsed.dissolveSeeds) ? parsed.dissolveSeeds : [],
      layers
    }
  };
}
