// Shared utilities for the HyperFrames-Shorts pipeline.
// Used by scripts/audio-sync.mjs, scripts/preview-scene1.mjs and scripts/render.mjs.

import { execFile, execFileSync } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(__dirname, "..");
export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

const execFileAsync = promisify(execFile);

// ---------------------------------------------------------------- tool resolution

let pathRefreshed = false;

/**
 * Rebuild process.env.PATH from the Windows registry (Machine + User) when the
 * current shell has a stale environment (e.g. tools installed after it started).
 */
export function refreshPathFromRegistry() {
  if (process.platform !== "win32" || pathRefreshed) return false;
  pathRefreshed = true;
  try {
    const query = (hive) => {
      try {
        const out = execFileSync("reg", ["query", hive, "/v", "Path"], { encoding: "utf8" });
        const line = out.split(/\r?\n/).find((l) => /REG_(EXPAND_)?SZ/i.test(l));
        if (!line) return "";
        const raw = line.replace(/^\s*Path\s+REG_(EXPAND_)?SZ\s+/i, "");
        return raw.replace(/%([^%]+)%/g, (m, name) => process.env[name] ?? process.env[name.toUpperCase()] ?? m);
      } catch {
        return "";
      }
    };
    const fromRegistry = [
      ...query("HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment").split(";"),
      ...query("HKCU\\Environment").split(";"),
    ].filter(Boolean);
    if (!fromRegistry.length) return false;
    const existing = (process.env.PATH || "").split(path.delimiter);
    const seen = new Set();
    const merged = [...fromRegistry, ...existing].filter((p) => {
      const key = p.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    process.env.PATH = merged.join(path.delimiter);
    return true;
  } catch {
    return false;
  }
}

const EXE_EXTS = process.platform === "win32" ? [".exe", ".cmd", ".bat", ""] : [""];

function scanPathFor(name) {
  const dirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    for (const ext of EXE_EXTS) {
      const candidate = path.join(dir, name + ext);
      try {
        if (fs.statSync(candidate).isFile()) return candidate;
      } catch { /* not there */ }
    }
  }
  return null;
}

/** Well-known install locations for tools that may not be on PATH yet. */
function knownToolLocations(name) {
  const found = [];
  const local = process.env.LOCALAPPDATA || "";
  if (!local) return found;
  if (name === "python" || name === "python3") {
    const root = path.join(local, "Programs", "Python");
    try {
      const versions = fs.readdirSync(root).filter((d) => /^Python3\d+$/.test(d)).sort().reverse();
      for (const v of versions) {
        const exe = path.join(root, v, "python.exe");
        if (fs.existsSync(exe)) found.push(exe);
      }
    } catch { /* no python dir */ }
  }
  if (name === "ffmpeg" || name === "ffprobe") {
    const pkgs = path.join(local, "Microsoft", "WinGet", "Packages");
    try {
      for (const pkg of fs.readdirSync(pkgs).filter((d) => /ffmpeg/i.test(d))) {
        const pkgDir = path.join(pkgs, pkg);
        for (const sub of fs.readdirSync(pkgDir)) {
          const bin = path.join(pkgDir, sub, "bin", `${name}.exe`);
          if (fs.existsSync(bin)) found.push(bin);
        }
      }
    } catch { /* no winget packages */ }
  }
  return found;
}

const binCache = new Map();

/**
 * Resolve a tool name to a usable executable path:
 * PATH first, then a registry-refreshed PATH, then well-known install locations.
 * Falls back to the bare name (lets the OS try).
 */
export function resolveBin(name) {
  if (binCache.has(name)) return binCache.get(name);
  let resolved = scanPathFor(name) || knownToolLocations(name)[0] || null;
  if (!resolved) {
    refreshPathFromRegistry();
    resolved = scanPathFor(name) || knownToolLocations(name)[0] || null;
  }
  const result = resolved || name;
  binCache.set(name, result);
  return result;
}

/** Run a command, throwing a readable error (with the tail of stderr) on failure. */
export async function run(cmd, args, opts = {}) {
  const exe = resolveBin(cmd);
  try {
    return await execFileAsync(exe, args, { maxBuffer: 64 * 1024 * 1024, ...opts });
  } catch (err) {
    const stderr = String(err.stderr || "").trim().split(/\r?\n/).slice(-10).join("\n");
    const e = new Error(`${cmd} failed (exit ${err.code ?? "?"})\n${stderr || err.message}`);
    e.stderr = err.stderr;
    throw e;
  }
}

export function paths(topic) {
  return {
    topicJson: path.join(ROOT, "topics", `${topic}.json`),
    voDir: path.join(ROOT, "public", "audio", "vo", topic),
    scenesDir: path.join(ROOT, "src", "scenes", topic),
    thumbnailsDir: path.join(ROOT, "src", "thumbnails"),
    outDir: path.join(ROOT, "out"),
  };
}

export function rel(p) {
  return path.relative(ROOT, p).replace(/\\/g, "/");
}

/** Tiny --flag / --key value parser. */
export function parseArgs(argv = process.argv.slice(2)) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const key = a.slice(2);
      const next = argv[i + 1];
      if (next === undefined || next.startsWith("--")) args[key] = true;
      else {
        args[key] = next;
        i++;
      }
    } else args._.push(a);
  }
  return args;
}

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n", "utf8");
}

export function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/** Load topics/<topic>.json, or throw a clear error. */
export function loadTopic(topic) {
  const file = paths(topic).topicJson;
  if (!fs.existsSync(file)) throw new Error(`Topic JSON not found: ${file}`);
  const data = readJson(file);
  data.topic = data.topic || topic;
  return data;
}

const PALETTE_KEYS = {
  ground: ["ground", "background", "bg", "base", "dark"],
  ink: ["ink", "text", "fg", "foreground", "light"],
  accent: ["accent", "primary"],
  accent2: ["accent2", "secondary", "highlight"],
  glow: ["glow", "glowcolor", "neon"],
  muted: ["muted", "subtle", "dim"],
};

/** Accept a palette written with any common key names and fill the rest with defaults. */
export function normalizePalette(palette = {}) {
  const lowered = {};
  for (const [k, v] of Object.entries(palette)) lowered[k.toLowerCase()] = v;
  const get = (names, fallback) => {
    for (const n of names) if (lowered[n]) return lowered[n];
    return fallback;
  };
  const accent = get(PALETTE_KEYS.accent, "#7c5cff");
  const accent2 = get(PALETTE_KEYS.accent2, "#22d3ee");
  return {
    ground: get(PALETTE_KEYS.ground, "#0a0e17"),
    ink: get(PALETTE_KEYS.ink, "#f2f5ff"),
    accent,
    accent2,
    glow: get(PALETTE_KEYS.glow, accent),
    muted: get(PALETTE_KEYS.muted, "#8b93a7"),
  };
}

/** Find the placed voiceover: voice.wav preferred, then voice.mp3, then a lone wav/mp3. */
export function findAudio(topic) {
  const dir = paths(topic).voDir;
  if (!fs.existsSync(dir)) return null;
  for (const name of ["voice.wav", "voice.mp3"]) {
    const f = path.join(dir, name);
    if (fs.existsSync(f)) return f;
  }
  const candidates = fs.readdirSync(dir).filter((f) => /\.(wav|mp3)$/i.test(f));
  return candidates.length === 1 ? path.join(dir, candidates[0]) : null;
}

export async function ffprobeDuration(file) {
  const { stdout } = await run("ffprobe", [
    "-v", "error",
    "-show_entries", "format=duration",
    "-of", "default=noprint_wrappers=1:nokey=1",
    file,
  ]);
  const d = parseFloat(String(stdout).trim());
  if (!Number.isFinite(d) || d <= 0) throw new Error(`Could not read audio duration: ${file}`);
  return d;
}

/** Scenes from a topic JSON, always with a 1-based index. */
export function sceneList(topicData) {
  const scenes = Array.isArray(topicData.scenes) ? topicData.scenes : [];
  return scenes.map((s, i) => ({ index: i + 1, ...s }));
}

/**
 * Split a total duration across scenes, weighted by each scene's text length
 * (or an explicit `weight`), snapped to frame boundaries at FPS.
 */
export function distributeScenes(scenes, duration, fps = FPS) {
  const weights = scenes.map((s) => {
    if (Number.isFinite(s.weight) && s.weight > 0) return s.weight;
    const text = s.text_caption || s.caption || s.text_devanagari || s.text || "";
    return Math.max(1, text.replace(/\s+/g, " ").trim().length);
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  const spans = weights.map((w) => duration * (w / totalWeight));
  let acc = 0;
  return scenes.map((s, i) => {
    const startRaw = acc;
    acc += spans[i];
    const endRaw = i === scenes.length - 1 ? duration : acc;
    const start = Math.round(startRaw * fps) / fps;
    const end = Math.round(endRaw * fps) / fps;
    return {
      index: s.index ?? i + 1,
      start: +start.toFixed(3),
      end: +end.toFixed(3),
      duration: +(end - start).toFixed(3),
    };
  });
}

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  const s = sec - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}
