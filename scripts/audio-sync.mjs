#!/usr/bin/env node
/**
 * Audio duration / sync helper with automatic speech-based alignment.
 *
 * Finds the voiceover for a topic (public/audio/vo/<topic>/voice.wav | voice.mp3),
 * optionally generates one with edge-tts from the topic's text_devanagari,
 * measures its duration, aligns scene boundaries to the actual speech and
 * writes a frame-aligned per-scene sync map to public/audio/vo/<topic>/sync.json.
 *
 * Alignment (automatic, no manual caption timing):
 *   1. whisper  - faster-whisper word timestamps (scripts/whisper-words.py), boundaries
 *                 snapped to the largest gaps between spoken words near their expected place.
 *   2. silence  - ffmpeg silencedetect pauses, boundaries snapped to the nearest pause.
 *   3. proportional - only when neither speech cues nor pauses are available.
 *
 * Usage:
 *   node scripts/audio-sync.mjs --topic <topic> [--tts] [--voice hi-IN-SwaraNeural]
 *                              [--align auto|whisper|silence] [--model base] [--json]
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ROOT, FPS, paths, rel, parseArgs, loadTopic, findAudio, ffprobeDuration,
  ensureDir, writeJson, sceneList, run, fmtTime, resolveBin,
} from "./lib.mjs";
import { devanagariSkeleton, urduSkeleton, phoneticSimilarity, alignSequences } from "./align.mjs";

const args = parseArgs();
const topic = typeof args.topic === "string" ? args.topic : null;
if (!topic) {
  console.error("Usage: node scripts/audio-sync.mjs --topic <topic> [--tts] [--voice hi-IN-SwaraNeural] [--align auto|whisper|silence] [--model base] [--json]");
  process.exit(1);
}

const asJson = !!args.json;
const log = asJson ? () => {} : (...a) => console.log(...a);

const alignMode = typeof args.align === "string" ? args.align : "auto";
if (!["auto", "whisper", "silence"].includes(alignMode)) {
  console.error(`Unknown --align mode "${alignMode}" (use auto, whisper or silence)`);
  process.exit(1);
}
const whisperModel = typeof args.model === "string" ? args.model : "base";

// ---------------------------------------------------------------- alignment helpers

function sceneTexts(topicData) {
  return sceneList(topicData).map((s) =>
    s.text_devanagari || s.text || s.text_caption || s.caption || "");
}

function wordCount(text) {
  const words = String(text).replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  return Math.max(1, words.length);
}

/** Expected boundary times from per-scene word counts (pure proportion). */
function expectedBoundaries(weights, duration) {
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const out = [];
  let acc = 0;
  for (let i = 0; i < weights.length - 1; i++) {
    acc += weights[i];
    out.push((duration * acc) / total);
  }
  return out;
}

/**
 * Pick one increasing candidate per boundary: close to the expected time and
 * preferring larger speech gaps. candidates: [{ time, score }] sorted by time.
 */
function alignBoundaries(candidates, expected, sigma = 1.6) {
  const K = expected.length;
  const N = candidates.length;
  if (!K) return [];
  if (N < K) return expected.slice();

  const cost = (k, j) => {
    const d = candidates[j].time - expected[k];
    return (d * d) / (2 * sigma * sigma) - candidates[j].score;
  };

  const dp = Array.from({ length: K }, () => new Float64Array(N).fill(Infinity));
  const prev = Array.from({ length: K }, () => new Int32Array(N).fill(-1));
  for (let j = 0; j < N; j++) dp[0][j] = cost(0, j);
  for (let k = 1; k < K; k++) {
    let best = Infinity;
    let bestJ = -1;
    for (let j = 0; j < N; j++) {
      if (j > 0 && dp[k - 1][j - 1] < best) { best = dp[k - 1][j - 1]; bestJ = j - 1; }
      if (bestJ >= 0) { dp[k][j] = best + cost(k, j); prev[k][j] = bestJ; }
    }
  }

  let j = 0;
  for (let i = 1; i < N; i++) if (dp[K - 1][i] < dp[K - 1][j]) j = i;
  const picked = new Array(K);
  for (let k = K - 1; k >= 0; k--) { picked[k] = j; j = prev[k][j]; }
  return picked.map((idx) => candidates[idx].time);
}

/** Contiguous scene spans covering the whole voiceover. */
function scenesFromBoundaries(boundaries, duration) {
  const starts = [0, ...boundaries];
  const ends = [...boundaries, duration];
  return starts.map((s, i) => ({
    index: i + 1,
    start: +s.toFixed(3),
    end: +ends[i].toFixed(3),
    duration: +(ends[i] - s).toFixed(3),
  }));
}

function tokenizeWords(text) {
  return String(text)
    .replace(/[।?!,;:—–\-"'“”‘’()[\]…]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
}

/**
 * Boundaries anchored to the actual spoken words: align the expected Devanagari
 * words with whisper's (often Urdu-script) words phonetically, then read the
 * timestamp at each scene's first word. Returns null if the match is too weak.
 */
function whisperTextBoundaries(words, texts) {
  const expected = texts.flatMap((t) => tokenizeWords(t));
  if (expected.length < 4 || words.length < 4) return null;
  const expSkel = expected.map(devanagariSkeleton);
  const obsSkel = words.map((w) => urduSkeleton(w.word));
  const { map, quality, matchedFraction } = alignSequences(expSkel, obsSkel, phoneticSimilarity);
  if (quality < 0.35 || matchedFraction < 0.4) return null;

  const cum = [];
  let acc = 0;
  for (let k = 0; k < texts.length - 1; k++) {
    acc += tokenizeWords(texts[k]).length;
    cum.push(acc);
  }

  const boundaries = [];
  let prevJ = -1;
  let prevT = -1;
  for (const ci of cum) {
    let j = -1;
    for (let d = 0; d <= 8 && j < 0; d++) {
      for (const idx of d === 0 ? [ci] : [ci - d, ci + d]) {
        if (idx < 0 || idx >= map.length) continue;
        const cand = map[idx];
        if (cand >= 0 && cand > prevJ) { j = cand; break; }
      }
    }
    if (j < 0) return null;
    prevJ = j;
    let t = j > 0 ? (words[j - 1].end + words[j].start) / 2 : words[j].start;
    t = Math.max(t, prevT + 0.05);
    prevT = t;
    boundaries.push(t);
  }
  return boundaries;
}

/** Word timestamps via faster-whisper (returns { ok, words, model, language } or { ok:false, reason }). */
async function whisperWords(audio, model) {
  const python = resolveBin("python");
  try {
    await run(python, ["-c", "import faster_whisper"]);
  } catch {
    return { ok: false, reason: "faster-whisper is not installed for " + python };
  }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "hf-align-"));
  try {
    const wav = path.join(tmp, "vo-16k.wav");
    await run("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", audio,
      "-ar", "16000", "-ac", "1", "-c:a", "pcm_s16le", wav]);
    const script = path.join(ROOT, "scripts", "whisper-words.py");
    const { stdout } = await run(python, [script, wav, "--model", model], {
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
      timeout: 15 * 60 * 1000,
    });
    const data = JSON.parse(String(stdout).trim());
    return { ok: true, words: data.words || [], model, language: data.language };
  } catch (err) {
    return { ok: false, reason: String(err.message || err).split("\n")[0] };
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

/** Pauses via ffmpeg silencedetect (returns [{ start, end }]). */
async function silencePauses(audio) {
  const { stderr } = await run("ffmpeg", ["-hide_banner", "-nostats", "-i", audio,
    "-af", "silencedetect=noise=-35dB:duration=0.22", "-f", "null", "-"]);
  const pauses = [];
  let open = null;
  for (const line of String(stderr).split(/\r?\n/)) {
    const s = line.match(/silence_start:\s*(-?[\d.]+)/);
    const e = line.match(/silence_end:\s*([\d.]+)/);
    if (s) open = Math.max(0, parseFloat(s[1]));
    if (e && open !== null) { pauses.push({ start: open, end: parseFloat(e[1]) }); open = null; }
  }
  return pauses;
}

// ---------------------------------------------------------------- main

try {
  const topicData = loadTopic(topic);
  const p = paths(topic);
  ensureDir(p.voDir);

  let audio = findAudio(topic);

  if (!audio && args.tts) {
    const text = topicData.text_devanagari;
    if (!text) throw new Error("--tts requested, but the topic JSON has no text_devanagari");
    const voice = typeof args.voice === "string" ? args.voice : "hi-IN-SwaraNeural";
    const txtFile = path.join(p.voDir, "voiceover.devanagari.txt");
    fs.writeFileSync(txtFile, text.trim() + "\n", "utf8");
    audio = path.join(p.voDir, "voice.mp3");
    log(`edge-tts fallback: generating ${rel(audio)} (voice: ${voice}) ...`);
    await run("edge-tts", ["--voice", voice, "--file", txtFile, "--write-media", audio], { timeout: 180000 });
  }

  if (!audio) {
    throw new Error(
      `No voiceover found.\n` +
      `Place voice.wav or voice.mp3 in ${rel(p.voDir)},\n` +
      `or run with --tts to generate one from text_devanagari with edge-tts.`
    );
  }

  const duration = await ffprobeDuration(audio);
  const frames = Math.round(duration * FPS);
  const scenes = sceneList(topicData);
  const weights = sceneTexts(topicData).map(wordCount);

  let alignment = { method: "proportional" };
  let boundaries = [];

  if (scenes.length > 1) {
    const expected = expectedBoundaries(weights, duration);
    const texts = sceneTexts(topicData);
    let resolved = false;
    let whisper = null;

    if (alignMode !== "silence") {
      whisper = await whisperWords(audio, whisperModel);
      if (whisper.ok && whisper.words.length >= scenes.length) {
        const textBounds = whisperTextBoundaries(whisper.words, texts);
        if (textBounds) {
          boundaries = textBounds;
          alignment = { method: "whisper-text", model: whisper.model, language: whisper.language, words: whisper.words.length };
          resolved = true;
        }
      } else if (alignMode === "whisper") {
        throw new Error(`Whisper alignment requested but unavailable: ${whisper.reason || "no words"}`);
      } else {
        log(`Whisper unavailable (${whisper.reason || "no words"}) - falling back to silence alignment.`);
      }
    }

    // Whisper words exist but the text match was weak: snap to the best word gaps instead.
    if (!resolved && whisper && whisper.ok && whisper.words.length >= scenes.length) {
      const candidates = [];
      for (let i = 0; i < whisper.words.length - 1; i++) {
        const gap = Math.max(0, whisper.words[i + 1].start - whisper.words[i].end);
        const time = (whisper.words[i].end + whisper.words[i + 1].start) / 2;
        if (time <= 0 || time >= duration) continue;
        candidates.push({ time, score: Math.min(1.6, gap * 2.2) });
      }
      if (candidates.length >= scenes.length - 1) {
        candidates.sort((a, b) => a.time - b.time);
        boundaries = alignBoundaries(candidates, expected);
        alignment = { method: "whisper-pause", model: whisper.model, language: whisper.language, words: whisper.words.length };
        resolved = true;
      }
    }

    if (!resolved && alignMode !== "whisper") {
      const pauses = await silencePauses(audio);
      if (pauses.length >= scenes.length - 1) {
        const candidates = pauses
          .map((s) => ({ time: (s.start + s.end) / 2, score: Math.min(1.6, (s.end - s.start) * 2.2) }))
          .sort((a, b) => a.time - b.time);
        boundaries = alignBoundaries(candidates, expected);
        alignment = { method: "silencedetect", pauses: pauses.length };
      } else {
        boundaries = expected;
      }
    }
  }

  const syncScenes = scenes.length ? scenesFromBoundaries(boundaries, duration) : [];

  const result = {
    ok: true,
    topic,
    audio: rel(audio),
    duration: +duration.toFixed(3),
    fps: FPS,
    frames,
    alignment,
    sceneCount: syncScenes.length,
    scenes: syncScenes,
    syncFile: syncScenes.length ? rel(path.join(p.voDir, "sync.json")) : null,
  };

  if (syncScenes.length) {
    writeJson(path.join(p.voDir, "sync.json"), {
      topic,
      audio: path.basename(audio),
      duration: result.duration,
      fps: FPS,
      frames,
      generatedAt: new Date().toISOString(),
      alignment,
      scenes: syncScenes,
    });
  }

  if (asJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    log(`Audio    : ${rel(audio)}`);
    log(`Duration : ${duration.toFixed(2)}s (${frames} frames @ ${FPS} fps)`);
    if (syncScenes.length) {
      log(`Align    : ${alignment.method}${alignment.model ? ` (${alignment.model}, ${alignment.words} words)` : ""}${alignment.pauses ? ` (${alignment.pauses} pauses)` : ""}`);
      log(`Scenes   : ${syncScenes.length}`);
      for (const s of syncScenes) {
        log(`  #${String(s.index).padStart(2, "0")}  ${fmtTime(s.start)} - ${fmtTime(s.end)}  (${s.duration.toFixed(2)}s)`);
      }
      log(`Sync map : ${result.syncFile}`);
    } else {
      log("Scenes   : none in topic JSON - sync map skipped");
    }
  }
} catch (err) {
  if (asJson) console.log(JSON.stringify({ ok: false, topic, error: String(err.message || err) }, null, 2));
  else console.error(`\n✗ ${err.message}`);
  process.exit(1);
}
