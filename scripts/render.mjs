#!/usr/bin/env node
/**
 * Final render & mux helper for HyperFrames-Shorts.
 *
 * Pipeline:
 *   1. Measure voiceover, split duration across scenes (uses sync.json when fresh).
 *   2. Render every frame with Puppeteer from src/scenes/<topic>/scene-XX.html
 *      (falls back to a palette card when a scene file is missing).
 *   3. Encode 1080x1920 @ 30 fps H.264.
 *   4. Create the 1080x1920 thumbnail PNG (src/thumbnails/<topic>.html, or a frame).
 *   5. Append the thumbnail as a 0.1 s (3-frame) tail.
 *   6. Normalize the voiceover to -14 LUFS (true peak -1.5 dBTP) and mux it.
 *
 * Usage:
 *   node scripts/render.mjs --topic <topic> [--dry-run] [--keep-frames] [--resume]
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import {
  FPS, WIDTH, HEIGHT, paths, rel, run, parseArgs, loadTopic, readJson, normalizePalette,
  findAudio, ffprobeDuration, ensureDir, sceneList, distributeScenes, escapeHtml, fmtTime,
} from "./lib.mjs";

const args = parseArgs();
const topic = typeof args.topic === "string" ? args.topic : null;
if (!topic) {
  console.error("Usage: node scripts/render.mjs --topic <topic> [--dry-run] [--keep-frames] [--resume]");
  process.exit(1);
}
const dryRun = !!args["dry-run"];
const keepFrames = !!args["keep-frames"];
const resume = !!args.resume;
const log = (...a) => console.log(...a);

// ---------------------------------------------------------------- helpers

function sceneHtmlPath(scenesDir, sceneNo) {
  const file = path.join(scenesDir, `scene-${String(sceneNo).padStart(2, "0")}.html`);
  return fs.existsSync(file) ? file : null;
}

const PNG_IEND = Buffer.from([0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
function isCompletePng(file) {
  try {
    const fd = fs.openSync(file, "r");
    try {
      const size = fs.fstatSync(fd).size;
      if (size < 4096) return false;
      const tail = Buffer.alloc(8);
      fs.readSync(fd, tail, 0, 8, size - 8);
      return tail.equals(PNG_IEND);
    } finally { fs.closeSync(fd); }
  } catch { return false; }
}

function planScenes(topicData, duration) {
  const scenes = sceneList(topicData);
  if (!scenes.length) throw new Error("Topic JSON has no scenes[] - add scenes before rendering.");
  const syncFile = path.join(paths(topicData.topic).voDir, "sync.json");
  if (fs.existsSync(syncFile)) {
    try {
      const sync = readJson(syncFile);
      if (Array.isArray(sync.scenes) && sync.scenes.length === scenes.length &&
          Math.abs((sync.duration ?? 0) - duration) < 0.1) {
        return { plan: sync.scenes.map((s, i) => ({ ...s, index: i + 1 })), source: rel(syncFile) };
      }
    } catch { /* fall through to computed plan */ }
  }
  return { plan: distributeScenes(scenes, duration), source: "computed from scenes" };
}

async function seek(page, time) {
  await page.evaluate((t) => {
    const timelines = window.__timelines || {};
    for (const key of Object.keys(timelines)) {
      try { timelines[key].seek(t, false); } catch { /* not a gsap timeline */ }
    }
    for (const anim of document.getAnimations()) {
      try { anim.pause(); anim.currentTime = t * 1000; } catch { /* ignore */ }
    }
  }, time);
}

function fallbackSceneHtml(topicData, palette, sceneNo, sceneCount, plan) {
  const scenes = sceneList(topicData);
  const scene = scenes[sceneNo - 1] || {};
  const caption = scene.text_caption || scene.caption || topicData.text_caption || "";
  const title = topicData.title || topicData.topic;
  const span = plan[sceneNo - 1] || { duration: 3 };
  return `<!doctype html>
<html><head><meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body { background: ${palette.ground}; color: ${palette.ink}; font-family: "Segoe UI", Arial, sans-serif; }
  .stage { position: relative; width: 100%; height: 100%; padding: 96px 84px; display: flex; flex-direction: column; justify-content: space-between; }
  .sky { position: absolute; inset: 0;
    background:
      radial-gradient(900px 760px at 80% 12%, ${palette.accent}55 0%, transparent 60%),
      radial-gradient(1000px 900px at 10% 88%, ${palette.accent2}44 0%, transparent 62%),
      radial-gradient(700px 600px at 30% 40%, ${palette.glow}22 0%, transparent 66%);
  }
  .content { position: relative; display: flex; flex-direction: column; gap: 48px; }
  .tag { align-self: flex-start; padding: 16px 28px; border-radius: 999px; font-size: 30px; font-weight: 700;
         color: ${palette.ground}; background: linear-gradient(120deg, ${palette.accent}, ${palette.accent2});
         box-shadow: 0 0 50px ${palette.glow}66; }
  h1 { font-size: 104px; line-height: 1.08; font-weight: 800; letter-spacing: -0.02em; text-wrap: balance; }
  .sub { font-size: 40px; line-height: 1.4; color: ${palette.muted}; }
  .orb { position: absolute; width: 300px; height: 300px; right: -70px; bottom: 300px; border-radius: 999px;
         background: radial-gradient(circle at 32% 30%, ${palette.accent2}, ${palette.accent});
         opacity: .35; filter: blur(1px); box-shadow: 0 0 140px 30px ${palette.glow}55;
         animation: float 2.4s ease-in-out infinite alternate; }
  @keyframes float { from { transform: translateY(0) scale(1); } to { transform: translateY(-40px) scale(1.06); } }
  .bar { position: relative; height: 10px; border-radius: 5px; background: ${palette.ink}1a; overflow: hidden; }
  .fill { height: 100%; width: 0%; border-radius: 5px;
          background: linear-gradient(90deg, ${palette.accent}, ${palette.accent2});
          animation: fill ${span.duration}s linear forwards; }
  @keyframes fill { from { width: 0%; } to { width: 100%; } }
  .foot { position: relative; display: flex; justify-content: space-between; font-size: 28px; color: ${palette.muted};
          letter-spacing: .1em; text-transform: uppercase; }
</style></head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="orb"></div>
    <div class="content">
      <div class="tag">Scene ${sceneNo} / ${sceneCount}</div>
      <h1>${escapeHtml(caption)}</h1>
      <div class="sub">${escapeHtml(title)}</div>
    </div>
    <div style="position:relative; display:flex; flex-direction:column; gap:28px;">
      <div class="bar"><div class="fill"></div></div>
      <div class="foot"><span>HyperFrames-Shorts</span><span>fallback scene</span></div>
    </div>
  </div>
</body></html>`;
}

async function renderFrames({ topicData, palette, plan, framesDir, totalFrames, resume = false }) {
  ensureDir(framesDir);
  const scenesDir = paths(topicData.topic).scenesDir;
  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
  let count = 0;
  let reused = 0;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    for (let i = 0; i < plan.length; i++) {
      const sc = plan[i];
      const file = sceneHtmlPath(scenesDir, i + 1);
      if (file) {
        await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
      } else {
        await page.setContent(fallbackSceneHtml(topicData, palette, i + 1, plan.length, plan), { waitUntil: "load" });
      }
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const startFrame = Math.round(sc.start * FPS);
      const endFrame = Math.min(totalFrames, Math.round(sc.end * FPS));
      for (let f = startFrame; f < endFrame; f++) {
        const frameFile = path.join(framesDir, `frame-${String(f + 1).padStart(5, "0")}.png`);
        if (resume && isCompletePng(frameFile)) {
          count++;
          reused++;
          continue;
        }
        await seek(page, Math.max(0, f / FPS - sc.start));
        await page.screenshot({ path: frameFile });
        count++;
      }
      process.stdout.write(`\r  scene ${i + 1}/${plan.length} - ${count}/${totalFrames} frames rendered`);
    }
    process.stdout.write("\n");
    if (resume && reused) log(`  resumed: reused ${reused} existing frames`);
  } finally {
    await browser.close();
  }
  return count;
}

async function encodeFrames(framesDir, outFile) {
  await run("ffmpeg", [
    "-y", "-framerate", String(FPS), "-i", path.join(framesDir, "frame-%05d.png"),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
    "-r", String(FPS), "-movflags", "+faststart", outFile,
  ]);
}

async function makeThumbnail({ topicData, videoFile, duration, outFile }) {
  const htmlFile = path.join(paths(topicData.topic).thumbnailsDir, `${topicData.topic}.html`);
  if (fs.existsSync(htmlFile)) {
    const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
      await page.goto(pathToFileURL(htmlFile).href, { waitUntil: "load" });
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await page.screenshot({ path: outFile, type: "png" });
    } finally {
      await browser.close();
    }
    return;
  }
  const at = Math.max(0, Math.min(1.5, duration - 0.2));
  await run("ffmpeg", ["-y", "-ss", String(at), "-i", videoFile, "-frames:v", "1", outFile]);
}

async function appendThumbnailTail(videoFile, thumbPng, workDir) {
  const tail = path.join(workDir, "tail.mp4");
  await run("ffmpeg", [
    "-y", "-loop", "1", "-i", thumbPng, "-t", "0.1", "-r", String(FPS),
    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", tail,
  ]);
  const listFile = path.join(workDir, "concat.txt");
  const q = (f) => `file '${f.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`;
  fs.writeFileSync(listFile, `${q(videoFile)}\n${q(tail)}\n`, "utf8");
  const out = path.join(workDir, "video-with-tail.mp4");
  try {
    await run("ffmpeg", ["-y", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", out]);
  } catch {
    await run("ffmpeg", [
      "-y", "-f", "concat", "-safe", "0", "-i", listFile,
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS), out,
    ]);
  }
  return out;
}

const LUFS_TARGET = -14;
const LUFS_TRUE_PEAK = -1.5;

async function measureLoudness(file) {
  const { stderr } = await run("ffmpeg", [
    "-hide_banner", "-i", file,
    "-af", `loudnorm=I=${LUFS_TARGET}:TP=${LUFS_TRUE_PEAK}:LRA=11:print_format=json`,
    "-f", "null", "-",
  ]);
  const match = String(stderr).match(/\{[^{}]*"input_i"[\s\S]*?\}/);
  if (!match) throw new Error("Could not measure loudness:\n" + String(stderr).slice(-1500));
  const m = JSON.parse(match[0]);
  return {
    raw: m,
    i: Number.parseFloat(m.input_i),
    tp: Number.parseFloat(m.input_tp),
  };
}

async function normalizeTo14Lufs(src, dst) {
  const first = await measureLoudness(src);
  const m = first.raw;
  const linear = `loudnorm=I=${LUFS_TARGET}:TP=${LUFS_TRUE_PEAK}:LRA=11:measured_I=${m.input_i}:measured_TP=${m.input_tp}:measured_LRA=${m.input_lra}:measured_thresh=${m.input_thresh}:offset=${m.target_offset}:linear=true`;
  try {
    await run("ffmpeg", ["-y", "-i", src, "-af", linear, "-ar", "48000", "-ac", "2", dst]);
  } catch {
    // Fall back to dynamic (single-pass) normalization if linear mode is out of range.
    await run("ffmpeg", ["-y", "-i", src, "-af", `loudnorm=I=${LUFS_TARGET}:TP=${LUFS_TRUE_PEAK}:LRA=11`, "-ar", "48000", "-ac", "2", dst]);
  }
  if (!Number.isFinite(first.i) || first.i <= -70) return first.i;

  // loudnorm caps its linear gain at the true-peak ceiling, so peaky voiceovers can land
  // ~1 LU short of target. Verify the written file and converge with gain (+ a transparent
  // limiter only when the remaining delta would push peaks over the ceiling).
  const temps = [];
  let current = dst;
  try {
    for (let pass = 0; pass < 5; pass++) {
      const out = await measureLoudness(current);
      const delta = LUFS_TARGET - out.i;
      if (!Number.isFinite(delta) || Math.abs(delta) <= 0.05) break;
      const next = `${dst}.pass${pass}.wav`;
      temps.push(next);
      const chain = out.tp + delta > LUFS_TRUE_PEAK
        ? `volume=${delta.toFixed(2)}dB,alimiter=limit=${Math.pow(10, (LUFS_TRUE_PEAK - 0.5) / 20).toFixed(4)}:attack=5:release=50:level=false:latency=true`
        : `volume=${delta.toFixed(2)}dB`;
      await run("ffmpeg", ["-y", "-i", current, "-af", chain, "-ar", "48000", "-ac", "2", next]);
      current = next;
    }
    if (current !== dst) fs.copyFileSync(current, dst);
  } finally {
    for (const file of temps) fs.rmSync(file, { force: true });
  }
  return first.i;
}

// ---------------------------------------------------------------- main

try {
  const topicData = loadTopic(topic);
  const palette = normalizePalette(topicData.palette);
  const p = paths(topic);
  ensureDir(p.outDir);

  const scenes = sceneList(topicData);
  if (!scenes.length) throw new Error(`Topic "${topic}" has no scenes[] yet - build the script first.`);

  const audio = findAudio(topic);
  const outMp4 = path.join(p.outDir, `${topic}.mp4`);
  const thumbPng = path.join(p.outDir, `${topic}-thumbnail.png`);

  // Tool availability (both are required in every mode).
  await run("ffmpeg", ["-version"]);
  await run("ffprobe", ["-version"]);

  if (dryRun) {
    log(`Dry run - ${topic}`);
    log(`  topic JSON   : OK - ${scenes.length} scenes, palette ground ${palette.ground}, accent ${palette.accent}`);
    log(`  ffmpeg       : OK`);
    log(`  ffprobe      : OK`);

    let duration = null;
    if (audio) {
      duration = await ffprobeDuration(audio);
      const { plan, source } = planScenes(topicData, duration);
      log(`  audio        : ${rel(audio)} - ${duration.toFixed(2)}s -> ${Math.ceil(duration * FPS)} frames @ ${FPS} fps`);
      log(`  scene plan   : ${source}`);
      for (const s of plan) log(`    #${String(s.index).padStart(2, "0")}  ${fmtTime(s.start)} - ${fmtTime(s.end)}  (${s.duration.toFixed(2)}s)`);
    } else {
      log(`  audio        : MISSING - ${rel(p.voDir)}/voice.wav|mp3`);
      log(`                 fix: npm run audio -- --topic ${topic} --tts`);
    }

    // Puppeteer smoke test: launch Chrome and screenshot one frame in memory.
    const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
    try {
      const page = await browser.newPage();
      await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
      await page.setContent(fallbackSceneHtml(topicData, palette, 1, scenes.length, [{ duration: 1 }]), { waitUntil: "load" });
      await seek(page, 0.5);
      const shot = await page.screenshot({ type: "png" });
      log(`  puppeteer    : OK - Chrome launched, test frame ${shot.length.toLocaleString()} bytes`);
    } finally {
      await browser.close();
    }

    log(`  outputs      : ${rel(outMp4)}, ${rel(thumbPng)}`);
    log(`DRY RUN OK - ready for Step B render.`);
  } else {
    if (!audio) {
      throw new Error(
        `No voiceover for "${topic}".\n` +
        `Place voice.wav or voice.mp3 in ${rel(p.voDir)},\n` +
        `or generate one: npm run audio -- --topic ${topic} --tts`
      );
    }

    const duration = await ffprobeDuration(audio);
    const totalFrames = Math.ceil(duration * FPS);
    const { plan, source } = planScenes(topicData, duration);
    plan[plan.length - 1].end = +(totalFrames / FPS).toFixed(3);
    plan[plan.length - 1].duration = +(plan[plan.length - 1].end - plan[plan.length - 1].start).toFixed(3);

    log(`Render - ${topic}`);
    log(`  audio     : ${rel(audio)} (${duration.toFixed(2)}s, ${totalFrames} frames)`);
    log(`  plan      : ${source}`);
    log(`  output    : ${rel(outMp4)}`);

    const workDir = ensureDir(path.join(p.outDir, `.work-${topic}`));
    const framesDir = path.join(workDir, "frames");

    try {
      const rendered = await renderFrames({ topicData, palette, plan, framesDir, totalFrames, resume });
      if (rendered !== totalFrames) throw new Error(`Rendered ${rendered} of ${totalFrames} frames.`);

      log("  encoding video ...");
      const videoOnly = path.join(workDir, "video-only.mp4");
      await encodeFrames(framesDir, videoOnly);

      log("  creating thumbnail ...");
      await makeThumbnail({ topicData, videoFile: videoOnly, duration, outFile: thumbPng });

      log("  appending 0.1s thumbnail tail ...");
      const withTail = await appendThumbnailTail(videoOnly, thumbPng, workDir);

      log("  normalizing audio to -14 LUFS ...");
      const normalized = path.join(workDir, "audio-normalized.wav");
      await normalizeTo14Lufs(audio, normalized);

      log("  muxing final MP4 ...");
      await run("ffmpeg", [
        "-y", "-i", withTail, "-i", normalized,
        "-map", "0:v:0", "-map", "1:a:0",
        "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-movflags", "+faststart", outMp4,
      ]);
    } finally {
      if (keepFrames) log(`  frames kept: ${rel(framesDir)}`);
      else fs.rmSync(workDir, { recursive: true, force: true });
    }

    log(`\n✓ Done`);
    log(`  MP4       : ${rel(outMp4)}`);
    log(`  Thumbnail : ${rel(thumbPng)}`);
  }
} catch (err) {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
}
