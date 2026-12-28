#!/usr/bin/env node
/**
 * Frame-check helper: loads each scene HTML of a topic, seeks its registered
 * timeline to a few fractions of the scene duration and saves PNGs to
 * out/check/<topic>/. Prints console errors and whether a timeline was found.
 *
 * Usage:
 *   node scripts/snapshot-scenes.mjs --topic <topic> [--at 0.5,0.95]
 */

import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import puppeteer from "puppeteer";
import { FPS, WIDTH, HEIGHT, paths, rel, parseArgs, readJson, ensureDir } from "./lib.mjs";

const args = parseArgs();
const topic = typeof args.topic === "string" ? args.topic : null;
if (!topic) {
  console.error("Usage: node scripts/snapshot-scenes.mjs --topic <topic> [--at 0.5,0.95]");
  process.exit(1);
}

const fractions = typeof args.at === "string"
  ? args.at.split(",").map((f) => parseFloat(f)).filter((f) => Number.isFinite(f) && f > 0 && f <= 1)
  : [0.5, 0.95];

const p = paths(topic);
const syncFile = path.join(p.voDir, "sync.json");
const sync = fs.existsSync(syncFile) ? readJson(syncFile) : null;
if (!sync) {
  console.error(`No sync.json in ${rel(p.voDir)} - run the audio step first.`);
  process.exit(1);
}

const outDir = ensureDir(path.join(p.outDir, "check", topic));
const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
try {
  for (const sc of sync.scenes) {
    const file = path.join(p.scenesDir, `scene-${String(sc.index).padStart(2, "0")}.html`);
    if (!fs.existsSync(file)) {
      console.log(`scene ${sc.index}: MISSING ${rel(file)}`);
      continue;
    }
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    const errors = [];
    page.on("console", (msg) => { if (msg.type() === "error") errors.push(msg.text()); });
    page.on("pageerror", (err) => errors.push(String(err.message || err)));
    await page.goto(pathToFileURL(file).href, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    const timelineKeys = await page.evaluate(() => Object.keys(window.__timelines || {}));
    for (const f of fractions) {
      const t = Math.max(0, sc.duration * f);
      await page.evaluate((time) => {
        const timelines = window.__timelines || {};
        for (const key of Object.keys(timelines)) {
          try { timelines[key].seek(time, false); } catch { /* not a gsap timeline */ }
        }
        for (const anim of document.getAnimations()) {
          try { anim.pause(); anim.currentTime = time * 1000; } catch { /* ignore */ }
        }
      }, t);
      const out = path.join(outDir, `scene-${String(sc.index).padStart(2, "0")}-${(f * 100).toFixed(0)}pct.png`);
      await page.screenshot({ path: out, type: "png" });
      console.log(`scene ${sc.index} @ ${t.toFixed(2)}s -> ${rel(out)}`);
    }
    if (!timelineKeys.length) console.log(`  ! scene ${sc.index}: no window.__timelines registered`);
    for (const e of errors) console.log(`  ! console: ${e}`);
    await page.close();
  }
} finally {
  await browser.close();
}
