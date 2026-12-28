#!/usr/bin/env node
/**
 * Static Scene 1 color preview PNG generator (1080x1920).
 *
 * Reads topics/<topic>.json, paints Scene 1's hook in the topic palette with
 * the flat-vector explainer look, and saves out/preview_palette_<topic>.png.
 *
 * Usage:
 *   node scripts/preview-scene1.mjs --topic <topic>
 */

import fs from "node:fs";
import path from "node:path";
import puppeteer from "puppeteer";
import {
  WIDTH, HEIGHT, paths, rel, parseArgs, loadTopic, normalizePalette,
  ensureDir, escapeHtml,
} from "./lib.mjs";

const args = parseArgs();
const topic = typeof args.topic === "string" ? args.topic : null;
if (!topic) {
  console.error("Usage: node scripts/preview-scene1.mjs --topic <topic>");
  process.exit(1);
}

try {
  const data = loadTopic(topic);
  const palette = normalizePalette(data.palette);
  const light = data.theme === "light";
  const scenes = Array.isArray(data.scenes) ? data.scenes : [];
  const scene1 = scenes[0] || {};
  const title = data.title || topic;
  const hook = scene1.text_caption || data.text_caption || title;
  const sceneNo = scene1.index || 1;
  const totalScenes = scenes.length || "?";
  const outDir = ensureDir(paths(topic).outDir);
  const outFile = path.join(outDir, `preview_palette_${topic}.png`);

  const p = data.palette || {};
  const groundInner = p.groundInner || palette.ground;
  const surface = p.surface || "#2B2130";
  const border = p.border || `${palette.ink}28`;
  const grid = p.grid || `${palette.ink}14`;
  const active = p.active || "#34D399";

  const ragPreviewHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: radial-gradient(circle at 50% 42%, ${groundInner} 0%, ${palette.ground} 78%);
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    padding: 88px 72px 72px;
    display: flex; flex-direction: column;
  }
  .ambient {
    position: absolute; inset: 0;
    background:
      radial-gradient(640px 560px at 50% 44%, ${palette.accent}24 0%, transparent 65%),
      radial-gradient(560px 520px at 18% 24%, ${palette.accent2}1d 0%, transparent 65%),
      radial-gradient(520px 500px at 84% 72%, ${active}1a 0%, transparent 65%);
  }
  .grid {
    position: absolute; inset: 0; opacity: 0.42;
    background-image:
      radial-gradient(${palette.ink}1f 2px, transparent 2px),
      linear-gradient(to right, ${grid}55 1px, transparent 1px),
      linear-gradient(to bottom, ${grid}55 1px, transparent 1px);
    background-size: 64px 64px, 128px 128px, 128px 128px;
  }
  .content {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; height: 100%;
    justify-content: space-between;
  }
  .top {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }
  .top-pill {
    display: inline-flex; align-items: center; gap: 14px;
    padding: 16px 30px; border-radius: 999px;
    background: ${surface}ee;
    border: 2px solid ${border};
    box-shadow: 0 12px 36px rgba(0,0,0,0.35);
    font-size: 28px; font-weight: 700; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${palette.accent};
  }
  .dot-live {
    width: 14px; height: 14px; border-radius: 999px;
    background: ${active};
    box-shadow: 0 0 18px ${active};
  }
  .scene-tag {
    padding: 16px 28px; border-radius: 999px;
    font-size: 26px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ground};
    background: ${palette.accent};
    box-shadow: 0 0 42px ${palette.accent}66;
  }

  .hero-wrap {
    position: relative; flex: 1;
    display: flex; align-items: center; justify-content: center;
    margin: 20px 0 10px;
  }
  .hero-card {
    position: relative;
    width: 936px; height: 936px;
    border-radius: 64px;
    background: linear-gradient(160deg, ${surface}e6 0%, #1C1520f2 100%);
    border: 2.5px solid ${border};
    box-shadow:
      0 32px 84px rgba(0,0,0,0.55),
      inset 0 1px 0 rgba(255,255,255,0.08);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }
  .hero-svg {
    width: 820px; height: 820px;
    filter: drop-shadow(0 24px 48px rgba(0,0,0,0.45));
  }

  .callout {
    position: absolute;
    display: inline-flex; align-items: center; gap: 12px;
    padding: 16px 26px; border-radius: 999px;
    background: ${surface};
    border: 2px solid ${border};
    font-size: 26px; font-weight: 700;
    color: ${palette.ink};
    box-shadow: 0 16px 36px rgba(0,0,0,0.45);
  }
  .c-left {
    top: 86px; left: 38px;
    border-color: ${palette.accent2}88;
    color: ${palette.accent2};
    transform: rotate(-3deg);
  }
  .c-right {
    top: 112px; right: 36px;
    border-color: ${active}88;
    color: ${active};
    transform: rotate(3deg);
  }
  .c-bottom {
    bottom: 58px; left: 50%; transform: translateX(-50%);
    border-color: ${palette.accent}99;
    background: #231A27;
    color: ${palette.accent};
    letter-spacing: 0.08em;
    font-size: 24px;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .caption-zone {
    display: flex; flex-direction: column; gap: 32px;
    padding-top: 12px;
  }
  .caption-box {
    background: ${surface}f0;
    border: 2px solid ${border};
    border-radius: 40px;
    padding: 40px 44px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.45);
    text-align: center;
  }
  .caption-kicker {
    font-size: 24px; font-weight: 700; letter-spacing: 0.2em;
    text-transform: uppercase; color: ${palette.accent2};
    margin-bottom: 18px;
  }
  .caption-text {
    font-size: 70px; line-height: 1.15; font-weight: 800;
    letter-spacing: -0.02em; color: ${palette.ink};
  }
  .caption-text .hl {
    color: ${palette.accent};
    text-shadow: 0 0 36px ${palette.accent}66;
  }
  .swatches {
    display: flex; gap: 14px;
  }
  .sw {
    flex: 1; height: 64px; border-radius: 18px;
    border: 2px solid rgba(255,255,255,0.14);
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; font-weight: 700; font-family: Consolas, monospace;
    letter-spacing: 0.03em;
  }
  .progress-track {
    width: 100%; height: 14px; border-radius: 999px;
    background: ${surface};
    border: 1.5px solid ${border};
    overflow: hidden;
  }
  .progress-fill {
    width: 14%; height: 100%; border-radius: 999px;
    background: linear-gradient(90deg, ${palette.accent}, ${palette.accent2}, ${active});
    box-shadow: 0 0 20px ${palette.accent}aa;
  }
  .footer {
    display: flex; justify-content: space-between;
    font-size: 24px; font-weight: 600; color: ${palette.muted};
    letter-spacing: 0.1em; text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="ambient"></div>
    <div class="grid"></div>
    <div class="content">
      <div class="top">
        <div class="top-pill"><span class="dot-live"></span>RAG Explained · Open-Book AI</div>
        <div class="scene-tag">SCENE ${sceneNo} / ${totalScenes}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-card">
          <svg class="hero-svg" viewBox="0 0 820 820" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="beamGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.45" />
                <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="searchBeam" x1="410" y1="260" x2="410" y2="540" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="${palette.accent2}" stop-opacity="0.58" />
                <stop offset="60%" stop-color="${palette.accent}" stop-opacity="0.34" />
                <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0.06" />
              </linearGradient>
              <linearGradient id="pageLeft" x1="170" y1="470" x2="405" y2="620" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#FFFBEB" />
                <stop offset="100%" stop-color="#FDE68A" />
              </linearGradient>
              <linearGradient id="pageRight" x1="415" y1="470" x2="650" y2="620" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#FDE68A" />
                <stop offset="100%" stop-color="#FEF3C7" />
              </linearGradient>
            </defs>

            <!-- Soft concentric rings -->
            <circle cx="410" cy="390" r="300" fill="url(#beamGlow)" />
            <circle cx="410" cy="390" r="245" stroke="${border}" stroke-width="2" stroke-dasharray="10 14" />
            <circle cx="410" cy="390" r="185" stroke="${palette.accent2}33" stroke-width="2" />

            <!-- Search beam from AI orb down to Open Book -->
            <polygon points="348,270 472,270 618,520 202,520" fill="url(#searchBeam)" />
            <line x1="410" y1="280" x2="410" y2="505" stroke="${palette.accent}" stroke-width="3" stroke-dasharray="12 10" />

            <!-- Floating chunk cards pulled up by the beam -->
            <g>
              <rect x="235" y="346" width="120" height="44" rx="14" fill="${surface}" stroke="${palette.accent2}" stroke-width="3" />
              <rect x="253" y="362" width="54" height="6" rx="3" fill="${palette.accent2}" />
              <rect x="253" y="374" width="84" height="5" rx="2.5" fill="${palette.ink}66" />
            </g>
            <g>
              <rect x="466" y="368" width="126" height="44" rx="14" fill="${surface}" stroke="${active}" stroke-width="3" />
              <rect x="484" y="384" width="66" height="6" rx="3" fill="${active}" />
              <rect x="484" y="396" width="88" height="5" rx="2.5" fill="${palette.ink}66" />
            </g>

            <!-- AI Bot / Core Node -->
            <g>
              <rect x="316" y="138" width="188" height="148" rx="46" fill="#231A27" stroke="${palette.accent}" stroke-width="5" />
              <!-- Antenna -->
              <line x1="410" y1="138" x2="410" y2="104" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
              <circle cx="410" cy="96" r="14" fill="${palette.accent}" />
              <!-- Side ears -->
              <rect x="294" y="186" width="22" height="52" rx="11" fill="${palette.accent2}" />
              <rect x="504" y="186" width="22" height="52" rx="11" fill="${palette.accent2}" />
              <!-- Eyes -->
              <circle cx="372" cy="206" r="18" fill="${palette.accent2}" />
              <circle cx="372" cy="206" r="7" fill="${palette.ground}" />
              <circle cx="448" cy="206" r="18" fill="${palette.accent2}" />
              <circle cx="448" cy="206" r="7" fill="${palette.ground}" />
              <!-- Confident grounded smile -->
              <path d="M378 246 C394 260, 426 260, 442 246" stroke="${active}" stroke-width="6" stroke-linecap="round" />
            </g>

            <!-- Open Book Base Cover -->
            <path d="M138 518 Q280 480 410 538 Q540 480 682 518 L660 666 Q532 630 410 676 Q288 630 160 666 Z"
                  fill="#4A2E14" stroke="${palette.accent}" stroke-width="4" stroke-linejoin="round" />

            <!-- Left Page -->
            <path d="M168 504 Q292 468 408 524 L408 648 Q292 602 184 636 Z"
                  fill="url(#pageLeft)" stroke="${palette.accent}" stroke-width="3" stroke-linejoin="round" />
            <!-- Right Page -->
            <path d="M652 504 Q528 468 412 524 L412 648 Q528 602 636 636 Z"
                  fill="url(#pageRight)" stroke="${palette.accent}" stroke-width="3" stroke-linejoin="round" />

            <!-- Book page text lines -->
            <g opacity="0.85">
              <rect x="214" y="528" width="144" height="10" rx="5" fill="#78350F" opacity="0.45" />
              <rect x="218" y="552" width="132" height="10" rx="5" fill="#78350F" opacity="0.35" />
              <rect x="224" y="576" width="118" height="12" rx="6" fill="${palette.accent2}" />
              <rect x="228" y="600" width="96" height="10" rx="5" fill="#78350F" opacity="0.3" />
            </g>
            <g opacity="0.9">
              <rect x="462" y="528" width="140" height="12" rx="6" fill="${active}" />
              <rect x="460" y="554" width="134" height="10" rx="5" fill="#78350F" opacity="0.4" />
              <rect x="458" y="578" width="120" height="10" rx="5" fill="#78350F" opacity="0.35" />
              <rect x="462" y="602" width="102" height="10" rx="5" fill="#78350F" opacity="0.3" />
            </g>

            <!-- Golden sparkle stars -->
            <path d="M188 292 L195 314 L217 321 L195 328 L188 350 L181 328 L159 321 L181 314 Z" fill="${palette.accent}" />
            <path d="M626 248 L631 264 L647 269 L631 274 L626 290 L621 274 L605 269 L621 264 Z" fill="${palette.accent2}" />
            <path d="M664 434 L668 446 L680 450 L668 454 L664 466 L660 454 L648 450 L660 446 Z" fill="${active}" />

            <!-- Verified badge circle on bottom-right of book -->
            <circle cx="642" cy="634" r="36" fill="${palette.ground}" stroke="${active}" stroke-width="5" />
            <path d="M626 634 L637 646 L660 622" stroke="${active}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" />

            <!-- Center Spine -->
            <line x1="410" y1="522" x2="410" y2="670" stroke="#92400E" stroke-width="6" stroke-linecap="round" />
          </svg>

          <div class="callout c-left">● Matched Facts</div>
          <div class="callout c-right">✓ Verified Source</div>
          <div class="callout c-bottom">Retrieval · Augmented · Generation</div>
        </div>
      </div>

      <div class="caption-zone">
        <div class="caption-box">
          <div class="caption-kicker">Open-Book AI Explainer</div>
          <div class="caption-text">Kya aapka AI <span class="hl">galat jawab</span> deta hai?</div>
        </div>

        <div class="swatches">
          <div class="sw" style="background:${palette.ground};color:${palette.ink}">${palette.ground}</div>
          <div class="sw" style="background:${surface};color:${palette.ink}">${surface}</div>
          <div class="sw" style="background:${palette.accent};color:${palette.ground}">${palette.accent}</div>
          <div class="sw" style="background:${palette.accent2};color:${palette.ground}">${palette.accent2}</div>
          <div class="sw" style="background:${active};color:${palette.ground}">${active}</div>
        </div>

        <div class="progress-track">
          <div class="progress-fill"></div>
        </div>
        <div class="footer">
          <span>HyperFrames-Shorts</span>
          <span>1080×1920 · 30 fps · ${escapeHtml(topic)}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const indiaMiniContinentHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: radial-gradient(circle at 50% 42%, ${groundInner} 0%, ${palette.ground} 80%);
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    padding: 88px 72px 72px;
    display: flex; flex-direction: column;
  }
  .ambient {
    position: absolute; inset: 0;
    background:
      radial-gradient(640px 560px at 50% 42%, ${palette.accent}24 0%, transparent 66%),
      radial-gradient(560px 520px at 18% 72%, ${palette.accent2}20 0%, transparent 65%),
      radial-gradient(500px 460px at 84% 28%, ${active}1a 0%, transparent 65%);
  }
  /* Subtle latitude / longitude atlas grid */
  .atlas-grid {
    position: absolute; inset: 0; opacity: 0.45;
    background-image:
      linear-gradient(to right, ${grid}88 1px, transparent 1px),
      linear-gradient(to bottom, ${grid}88 1px, transparent 1px);
    background-size: 108px 108px;
  }
  .atlas-curves {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.22;
    pointer-events: none;
  }
  .content {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; height: 100%;
    justify-content: space-between;
  }
  .top {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }
  .top-pill {
    display: inline-flex; align-items: center; gap: 14px;
    padding: 16px 30px; border-radius: 999px;
    background: ${surface}ee;
    border: 2px solid ${border};
    box-shadow: 0 12px 36px rgba(0,0,0,0.4);
    font-size: 26px; font-weight: 700; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${palette.accent};
  }
  .dot-live {
    width: 14px; height: 14px; border-radius: 999px;
    background: ${active};
    box-shadow: 0 0 18px ${active};
  }
  .scene-tag {
    padding: 16px 28px; border-radius: 999px;
    font-size: 26px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ground};
    background: ${palette.accent};
    box-shadow: 0 0 40px ${palette.accent}66;
  }

  .hero-wrap {
    position: relative; flex: 1;
    display: flex; align-items: center; justify-content: center;
    margin: 20px 0 10px;
  }
  .hero-card {
    position: relative;
    width: 936px; height: 936px;
    border-radius: 64px;
    background: linear-gradient(165deg, ${surface}e8 0%, #0F1A2Bf2 100%);
    border: 2.5px solid ${border};
    box-shadow:
      0 32px 84px rgba(0,0,0,0.58),
      inset 0 1px 0 rgba(255,255,255,0.09);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }
  .hero-svg {
    width: 840px; height: 840px;
    filter: drop-shadow(0 24px 48px rgba(0,0,0,0.48));
  }

  .callout {
    position: absolute;
    display: inline-flex; align-items: center; gap: 10px;
    padding: 15px 24px; border-radius: 999px;
    background: ${surface}f5;
    border: 2px solid ${border};
    font-size: 24px; font-weight: 700;
    color: ${palette.ink};
    box-shadow: 0 16px 36px rgba(0,0,0,0.48);
  }
  .c-north {
    top: 66px; left: 44px;
    border-color: ${palette.ink}55;
    color: ${palette.ink};
    transform: rotate(-2.5deg);
  }
  .c-east {
    top: 96px; right: 38px;
    border-color: ${palette.accent2}99;
    color: ${palette.accent2};
    transform: rotate(2.5deg);
  }
  .c-west {
    bottom: 180px; left: 38px;
    border-color: ${palette.accent}99;
    color: ${palette.accent};
    transform: rotate(-2deg);
  }
  .c-south {
    bottom: 150px; right: 42px;
    border-color: ${active}99;
    color: ${active};
    transform: rotate(2deg);
  }
  .c-bottom {
    bottom: 48px; left: 50%; transform: translateX(-50%);
    border-color: ${palette.accent}aa;
    background: #132033;
    color: ${palette.accent};
    letter-spacing: 0.1em;
    font-size: 23px;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .caption-zone {
    display: flex; flex-direction: column; gap: 28px;
    padding-top: 8px;
  }
  .caption-box {
    background: ${surface}f2;
    border: 2px solid ${border};
    border-radius: 40px;
    padding: 38px 42px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.48);
    text-align: center;
  }
  .caption-kicker {
    font-size: 23px; font-weight: 700; letter-spacing: 0.2em;
    text-transform: uppercase; color: ${palette.accent2};
    margin-bottom: 16px;
  }
  .caption-text {
    font-size: 56px; line-height: 1.18; font-weight: 800;
    letter-spacing: -0.02em; color: ${palette.ink};
  }
  .caption-text .hl {
    color: ${palette.accent};
    text-shadow: 0 0 34px ${palette.accent}66;
  }
  .swatches {
    display: flex; gap: 14px;
  }
  .sw {
    flex: 1; height: 62px; border-radius: 18px;
    border: 2px solid rgba(255,255,255,0.14);
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; font-weight: 700; font-family: Consolas, monospace;
    letter-spacing: 0.03em;
  }
  .progress-track {
    width: 100%; height: 14px; border-radius: 999px;
    background: ${surface};
    border: 1.5px solid ${border};
    overflow: hidden;
  }
  .progress-fill {
    width: 10%; height: 100%; border-radius: 999px;
    background: linear-gradient(90deg, ${palette.accent}, ${palette.accent2}, ${active});
    box-shadow: 0 0 20px ${palette.accent}aa;
  }
  .footer {
    display: flex; justify-content: space-between;
    font-size: 23px; font-weight: 600; color: ${palette.muted};
    letter-spacing: 0.1em; text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="ambient"></div>
    <div class="atlas-grid"></div>
    <svg class="atlas-curves" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="860" r="680" stroke="${palette.accent2}" stroke-width="1.5" stroke-dasharray="10 14" />
      <circle cx="540" cy="860" r="490" stroke="${palette.ink}" stroke-width="1" />
      <path d="M0 960 Q540 840 1080 960" stroke="${palette.accent2}" stroke-width="1.5" stroke-dasharray="8 12" />
      <path d="M0 520 Q540 420 1080 520" stroke="${palette.ink}" stroke-width="1" />
      <path d="M0 1380 Q540 1280 1080 1380" stroke="${palette.ink}" stroke-width="1" />
    </svg>

    <div class="content">
      <div class="top">
        <div class="top-pill"><span class="dot-live"></span>Atlas Explainer · Geography</div>
        <div class="scene-tag">SCENE ${sceneNo} / ${totalScenes}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-card">
          <svg class="hero-svg" viewBox="0 0 840 840" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="indiaGlow" cx="50%" cy="48%" r="48%">
                <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.34" />
                <stop offset="62%" stop-color="${palette.accent2}" stop-opacity="0.12" />
                <stop offset="100%" stop-color="${palette.ground}" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="indiaFill" x1="280" y1="150" x2="520" y2="700" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#FB923C" />
                <stop offset="48%" stop-color="${palette.accent}" />
                <stop offset="100%" stop-color="#EA580C" />
              </linearGradient>
              <linearGradient id="northCap" x1="360" y1="130" x2="470" y2="250" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#F8FAFC" />
                <stop offset="100%" stop-color="#CBD5E1" stop-opacity="0.85" />
              </linearGradient>
              <linearGradient id="plainWash" x1="350" y1="270" x2="560" y2="390" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="${active}" stop-opacity="0.85" />
                <stop offset="100%" stop-color="#059669" stop-opacity="0.55" />
              </linearGradient>
              <clipPath id="indiaClip">
                <path d="M396 146
                         L426 150 L446 174 L442 204 L468 228 L496 248 L534 268
                         L566 276 L588 264 L622 254 L636 272 L620 296 L608 326
                         L584 328 L570 304 L552 318 L538 352 L548 378 L528 408
                         L494 446 L464 494 L444 548 L430 606 L416 654 L404 656
                         L388 614 L366 562 L352 508 L338 456 L326 420 L292 414
                         L266 388 L280 364 L310 356 L300 326 L326 292 L358 264
                         L378 232 L364 196 L378 164 Z" />
              </clipPath>
            </defs>

            <!-- Concentric compass rings -->
            <circle cx="420" cy="420" r="340" fill="url(#indiaGlow)" />
            <circle cx="420" cy="420" r="286" stroke="${border}" stroke-width="2" stroke-dasharray="10 14" />
            <circle cx="420" cy="420" r="218" stroke="${palette.accent2}33" stroke-width="2" />

            <!-- Compass crosshair ticks -->
            <line x1="420" y1="90" x2="420" y2="122" stroke="${palette.accent2}" stroke-width="3" stroke-linecap="round" />
            <line x1="420" y1="718" x2="420" y2="750" stroke="${palette.accent2}" stroke-width="3" stroke-linecap="round" />
            <line x1="90" y1="420" x2="122" y2="420" stroke="${palette.accent2}" stroke-width="3" stroke-linecap="round" />
            <line x1="718" y1="420" x2="750" y2="420" stroke="${palette.accent2}" stroke-width="3" stroke-linecap="round" />

            <!-- Stylized Flat-Vector India Map Silhouette -->
            <g>
              <g clip-path="url(#indiaClip)">
                <rect x="240" y="130" width="420" height="540" fill="url(#indiaFill)" />
                <!-- Himalayas snow zone -->
                <path d="M350 140 L480 140 L470 228 L424 240 L352 224 Z"
                      fill="url(#northCap)" opacity="0.94" />
                <!-- Northern Plains emerald strip -->
                <path d="M342 268 L452 248 L544 282 L552 332 L466 350 L358 336 L332 298 Z"
                      fill="url(#plainWash)" opacity="0.9" />
                <!-- Southern peninsula contour line -->
                <path d="M346 436 Q416 420 476 468 L430 604 L408 656 L364 552 Z"
                      fill="#C2410C" opacity="0.38" />
              </g>
              <path d="M396 146
                       L426 150 L446 174 L442 204 L468 228 L496 248 L534 268
                       L566 276 L588 264 L622 254 L636 272 L620 296 L608 326
                       L584 328 L570 304 L552 318 L538 352 L548 378 L528 408
                       L494 446 L464 494 L444 548 L430 606 L416 654 L404 656
                       L388 614 L366 562 L352 508 L338 456 L326 420 L292 414
                       L266 388 L280 364 L310 356 L300 326 L326 292 L358 264
                       L378 232 L364 196 L378 164 Z"
                    fill="none"
                    stroke="${palette.ink}"
                    stroke-width="6"
                    stroke-linejoin="round" />

              <!-- Island groups: Lakshadweep & Andaman-Nicobar -->
              <circle cx="318" cy="596" r="7" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="2" />
              <circle cx="308" cy="614" r="5" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="2" />
              <circle cx="322" cy="630" r="6" fill="${palette.accent}" stroke="${palette.ink}" stroke-width="2" />

              <ellipse cx="556" cy="522" rx="7" ry="18" transform="rotate(-12 556 522)" fill="${active}" stroke="${palette.ink}" stroke-width="2" />
              <ellipse cx="564" cy="566" rx="6" ry="14" transform="rotate(-8 564 566)" fill="${active}" stroke="${palette.ink}" stroke-width="2" />
              <circle cx="572" cy="602" r="7" fill="${active}" stroke="${palette.ink}" stroke-width="2" />

              <!-- Sri Lanka reference dot (muted dashed outline) -->
              <ellipse cx="456" cy="662" rx="14" ry="21" fill="none" stroke="${palette.muted}" stroke-width="2.5" stroke-dasharray="5 5" opacity="0.65" />
            </g>

            <!-- Connecting dashed rays from map to 4 biome badges -->
            <line x1="364" y1="208" x2="238" y2="210" stroke="${palette.ink}55" stroke-width="2.5" stroke-dasharray="6 8" />
            <line x1="618" y1="256" x2="668" y2="230" stroke="${palette.accent2}88" stroke-width="2.5" stroke-dasharray="6 8" />
            <line x1="306" y1="354" x2="220" y2="432" stroke="${palette.accent}88" stroke-width="2.5" stroke-dasharray="6 8" />
            <line x1="468" y1="540" x2="634" y2="520" stroke="${palette.accent2}88" stroke-width="2.5" stroke-dasharray="6 8" />

            <!-- Badge 1: Snow Mountains (Top Left) -->
            <g transform="translate(132, 160)">
              <rect x="0" y="0" width="112" height="112" rx="30" fill="${surface}" stroke="${palette.ink}" stroke-width="3.5" />
              <path d="M20 82 L48 34 L72 74 L84 54 L94 82 Z" fill="${palette.muted}" />
              <path d="M48 34 L36 54 L46 50 L54 58 L60 52 Z" fill="${palette.ink}" />
              <path d="M84 54 L76 67 L88 67 Z" fill="${palette.ink}" />
            </g>

            <!-- Badge 2: Monsoon Raincloud (Top Right) -->
            <g transform="translate(658, 174)">
              <rect x="0" y="0" width="112" height="112" rx="30" fill="${surface}" stroke="${palette.accent2}" stroke-width="3.5" />
              <path d="M32 62 C22 62 18 52 24 44 C26 32 38 26 50 30 C56 20 74 22 78 36 C88 38 92 48 86 58 C82 62 76 62 70 62 Z" fill="${palette.accent2}" />
              <line x1="40" y1="72" x2="34" y2="86" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round" />
              <line x1="58" y1="72" x2="52" y2="86" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round" />
              <line x1="76" y1="72" x2="70" y2="86" stroke="${palette.ink}" stroke-width="4" stroke-linecap="round" />
            </g>

            <!-- Badge 3: Thar Desert Sun & Dunes (Mid Left) -->
            <g transform="translate(106, 392)">
              <rect x="0" y="0" width="112" height="112" rx="30" fill="${surface}" stroke="${palette.accent}" stroke-width="3.5" />
              <circle cx="56" cy="44" r="18" fill="#FBBF24" />
              <path d="M16 78 Q38 56 62 74 Q82 62 96 78 L96 92 L16 92 Z" fill="${palette.accent}" />
              <path d="M16 86 Q50 68 96 86 L96 94 L16 94 Z" fill="#C2410C" opacity="0.7" />
            </g>

            <!-- Badge 4: Ocean Waves (Bottom Right) -->
            <g transform="translate(632, 466)">
              <rect x="0" y="0" width="112" height="112" rx="30" fill="${surface}" stroke="${palette.accent2}" stroke-width="3.5" />
              <path d="M18 46 Q34 32 50 46 T82 46 T96 46" stroke="${palette.accent2}" stroke-width="6" stroke-linecap="round" fill="none" />
              <path d="M18 66 Q34 52 50 66 T82 66 T96 66" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.9" />
              <path d="M18 84 Q34 72 50 84 T82 84 T96 84" stroke="${active}" stroke-width="5" stroke-linecap="round" fill="none" />
            </g>
          </svg>

          <div class="callout c-north">▲ Barfile Pahad</div>
          <div class="callout c-east">● Mawsynram Rain</div>
          <div class="callout c-west">☀ Thar Registan</div>
          <div class="callout c-south">✓ 3 Oceans</div>
          <div class="callout c-bottom">Subcontinent · Mini Continent</div>
        </div>
      </div>

      <div class="caption-zone">
        <div class="caption-box">
          <div class="caption-kicker">Class 10 Geography Atlas</div>
          <div class="caption-text">Barf, registan, jungle aur samundar — kya India ek <span class="hl">Mini Continent</span> hai?</div>
        </div>

        <div class="swatches">
          <div class="sw" style="background:${palette.ground};color:${palette.ink}">${palette.ground}</div>
          <div class="sw" style="background:${surface};color:${palette.ink}">${surface}</div>
          <div class="sw" style="background:${palette.accent};color:${palette.ground}">${palette.accent}</div>
          <div class="sw" style="background:${palette.accent2};color:${palette.ground}">${palette.accent2}</div>
          <div class="sw" style="background:${active};color:${palette.ground}">${active}</div>
        </div>

        <div class="progress-track">
          <div class="progress-fill"></div>
        </div>
        <div class="footer">
          <span>HyperFrames-Shorts</span>
          <span>1080×1920 · 30 fps · ${escapeHtml(topic)}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const pangaeaStoryHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: radial-gradient(circle at 50% 42%, ${groundInner} 0%, ${palette.ground} 82%);
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    padding: 88px 72px 72px;
    display: flex; flex-direction: column;
  }
  .ambient {
    position: absolute; inset: 0;
    background:
      radial-gradient(660px 580px at 50% 43%, ${palette.accent}24 0%, transparent 66%),
      radial-gradient(620px 560px at 20% 28%, ${palette.accent2}1e 0%, transparent 65%),
      radial-gradient(560px 520px at 84% 72%, ${active}14 0%, transparent 65%);
  }
  /* Subtle bathymetric ocean contour lines */
  .bathy {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.28;
    pointer-events: none;
  }
  .content {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; height: 100%;
    justify-content: space-between;
  }
  .top {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }
  .top-pill {
    display: inline-flex; align-items: center; gap: 14px;
    padding: 16px 30px; border-radius: 999px;
    background: ${surface}ee;
    border: 2px solid ${border};
    box-shadow: 0 12px 36px rgba(0,0,0,0.45);
    font-size: 25px; font-weight: 700; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${palette.accent};
  }
  .dot-live {
    width: 14px; height: 14px; border-radius: 999px;
    background: ${active};
    box-shadow: 0 0 18px ${active};
  }
  .scene-tag {
    padding: 16px 28px; border-radius: 999px;
    font-size: 26px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ground};
    background: ${palette.accent};
    box-shadow: 0 0 40px ${palette.glow}66;
  }

  .hero-wrap {
    position: relative; flex: 1;
    display: flex; align-items: center; justify-content: center;
    margin: 20px 0 10px;
  }
  .hero-card {
    position: relative;
    width: 936px; height: 936px;
    border-radius: 64px;
    background: linear-gradient(165deg, ${surface}f0 0%, #111722f5 100%);
    border: 2.5px solid ${border};
    box-shadow:
      0 32px 84px rgba(0,0,0,0.62),
      inset 0 1px 0 rgba(255,255,255,0.08);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }
  .hero-svg {
    width: 850px; height: 850px;
    filter: drop-shadow(0 24px 48px rgba(0,0,0,0.52));
  }

  .callout {
    position: absolute;
    display: inline-flex; align-items: center; gap: 10px;
    padding: 15px 24px; border-radius: 999px;
    background: ${surface}f5;
    border: 2px solid ${border};
    font-size: 24px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ink};
    box-shadow: 0 16px 36px rgba(0,0,0,0.5);
  }
  .c-tl {
    top: 64px; left: 42px;
    border-color: ${palette.accent}aa;
    color: ${palette.accent};
    transform: rotate(-2.5deg);
  }
  .c-tr {
    top: 90px; right: 38px;
    border-color: ${palette.accent2}aa;
    color: ${palette.accent2};
    transform: rotate(2.5deg);
  }
  .c-bl {
    bottom: 148px; left: 38px;
    border-color: ${palette.glow}aa;
    color: #FDBA74;
    transform: rotate(-2deg);
  }
  .c-bottom {
    bottom: 44px; left: 50%; transform: translateX(-50%);
    border-color: ${active}aa;
    background: #171F2C;
    color: ${active};
    letter-spacing: 0.12em;
    font-size: 23px;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .caption-zone {
    display: flex; flex-direction: column; gap: 28px;
    padding-top: 8px;
  }
  .caption-box {
    background: ${surface}f2;
    border: 2px solid ${border};
    border-radius: 40px;
    padding: 38px 42px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.5);
    text-align: center;
  }
  .caption-kicker {
    font-size: 23px; font-weight: 700; letter-spacing: 0.2em;
    text-transform: uppercase; color: ${palette.accent2};
    margin-bottom: 16px;
  }
  .caption-text {
    font-size: 56px; line-height: 1.18; font-weight: 800;
    letter-spacing: -0.02em; color: ${palette.ink};
  }
  .caption-text .hl {
    color: ${palette.accent};
    text-shadow: 0 0 34px ${palette.glow}66;
  }
  .caption-text .hl-gold {
    color: ${active};
    text-shadow: 0 0 28px ${active}55;
  }
  .swatches {
    display: flex; gap: 14px;
  }
  .sw {
    flex: 1; height: 62px; border-radius: 18px;
    border: 2px solid rgba(255,255,255,0.14);
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; font-weight: 700; font-family: Consolas, monospace;
    letter-spacing: 0.03em;
  }
  .progress-track {
    width: 100%; height: 14px; border-radius: 999px;
    background: ${surface};
    border: 1.5px solid ${border};
    overflow: hidden;
  }
  .progress-fill {
    width: 8.5%; height: 100%; border-radius: 999px;
    background: linear-gradient(90deg, ${palette.accent}, ${palette.glow}, ${palette.accent2}, ${active});
    box-shadow: 0 0 20px ${palette.glow}aa;
  }
  .footer {
    display: flex; justify-content: space-between;
    font-size: 23px; font-weight: 600; color: ${palette.muted};
    letter-spacing: 0.1em; text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="ambient"></div>
    <svg class="bathy" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="880" r="760" stroke="${palette.accent2}" stroke-width="1.5" stroke-dasharray="12 16" />
      <circle cx="540" cy="880" r="610" stroke="${palette.accent2}" stroke-width="1.2" opacity="0.7" />
      <circle cx="540" cy="880" r="470" stroke="${palette.ink}" stroke-width="1" stroke-dasharray="6 12" opacity="0.6" />
      <path d="M-40 420 Q280 340 540 420 T1120 400" stroke="${palette.accent2}" stroke-width="1.5" opacity="0.55" />
      <path d="M-40 1380 Q320 1290 620 1370 T1120 1330" stroke="${palette.accent2}" stroke-width="1.5" opacity="0.55" />
      <path d="M-40 1560 Q420 1490 740 1570 T1120 1510" stroke="${palette.ink}" stroke-width="1" stroke-dasharray="8 14" opacity="0.4" />
    </svg>

    <div class="content">
      <div class="top">
        <div class="top-pill"><span class="dot-live"></span>Atlas Story · 25 Crore Saal Pehle</div>
        <div class="scene-tag">SCENE ${sceneNo} / ${totalScenes}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-card">
          <svg class="hero-svg" viewBox="0 0 850 850" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="oceanGlow" cx="50%" cy="50%" r="48%">
                <stop offset="0%" stop-color="${palette.accent2}" stop-opacity="0.32" />
                <stop offset="58%" stop-color="#0F766E" stop-opacity="0.22" />
                <stop offset="100%" stop-color="${palette.ground}" stop-opacity="0.02" />
              </radialGradient>
              <radialGradient id="globeCore" cx="44%" cy="38%" r="58%">
                <stop offset="0%" stop-color="#1E3A4C" />
                <stop offset="65%" stop-color="#122130" />
                <stop offset="100%" stop-color="#0B111A" />
              </radialGradient>
              <linearGradient id="landNorth" x1="250" y1="200" x2="590" y2="430" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#FF9A7A" />
                <stop offset="55%" stop-color="${palette.accent}" />
                <stop offset="100%" stop-color="#EA580C" />
              </linearGradient>
              <linearGradient id="landSouth" x1="260" y1="420" x2="560" y2="660" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="${palette.accent}" />
                <stop offset="60%" stop-color="#F97316" />
                <stop offset="100%" stop-color="#FB7185" />
              </linearGradient>
              <filter id="magmaGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="8" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <!-- Bathymetric Ocean Glow & Rings -->
            <circle cx="425" cy="425" r="375" fill="url(#oceanGlow)" />
            <circle cx="425" cy="425" r="344" stroke="${palette.accent2}" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="10 14" />
            <circle cx="425" cy="425" r="308" stroke="${palette.accent2}" stroke-opacity="0.45" stroke-width="2.5" />

            <!-- Swirling Panthalassa Ocean Currents -->
            <g stroke="${palette.accent2}" stroke-linecap="round" fill="none">
              <path d="M132 326 C168 202, 276 122, 408 118" stroke-width="5" stroke-opacity="0.85" stroke-dasharray="22 14" />
              <polygon points="418,118 398,107 401,129" fill="${palette.accent2}" />
              <path d="M720 342 C740 462, 686 604, 566 676" stroke-width="5" stroke-opacity="0.78" stroke-dasharray="18 14" />
              <polygon points="556,681 577,682 567,662" fill="${palette.accent2}" />
              <path d="M312 718 C196 676, 118 566, 118 446" stroke-width="4.5" stroke-opacity="0.65" stroke-dasharray="16 14" />
              <polygon points="118,434 107,454 129,454" fill="${palette.accent2}" />
            </g>

            <!-- Panthalassa Ocean Globe Disc -->
            <circle cx="425" cy="425" r="276" fill="url(#globeCore)" stroke="${palette.accent2}" stroke-width="4.5" />

            <!-- Internal Latitude / Bathymetric Contours inside Ocean -->
            <ellipse cx="425" cy="425" rx="268" ry="96" stroke="${palette.accent2}" stroke-opacity="0.22" stroke-width="2" />
            <ellipse cx="425" cy="425" rx="268" ry="188" stroke="${palette.accent2}" stroke-opacity="0.18" stroke-width="1.5" stroke-dasharray="8 10" />
            <ellipse cx="425" cy="425" rx="138" ry="272" stroke="${palette.accent2}" stroke-opacity="0.16" stroke-width="1.5" />

            <!-- Glowing Shallow Continental Shelf Halo -->
            <path d="M276 232 C348 186, 488 188, 564 252 C632 308, 636 390, 584 446 C552 480, 536 534, 502 586 C458 652, 344 656, 294 590 C252 536, 272 478, 250 424 C224 360, 212 272, 276 232 Z"
                  fill="${palette.accent2}" fill-opacity="0.16" stroke="${palette.accent2}" stroke-opacity="0.45" stroke-width="3" stroke-dasharray="8 8" />

            <!-- Pangaea Northern Block (Future Laurasia) -->
            <g>
              <path d="M292 248
                       L338 214 L412 204 L498 220 L558 260 L592 318
                       L574 368 L528 386 L474 374 L434 396 L382 372
                       L332 394 L276 374 L252 328 L266 280 Z"
                    fill="url(#landNorth)" stroke="${palette.ink}" stroke-width="5.5" stroke-linejoin="round" />
              <!-- Subtle mountain ridge ticks -->
              <path d="M352 292 L372 268 L392 292 L410 272 L430 294" stroke="#7C2D12" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.55" />
              <path d="M472 288 L490 268 L508 288" stroke="#7C2D12" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" opacity="0.5" />
            </g>

            <!-- Glowing Tectonic Rift / Molten Magma Crack between North & South -->
            <g filter="url(#magmaGlow)">
              <path d="M236 402 L286 420 L338 430 L388 408 L442 436 L496 416 L546 428 L602 396"
                    stroke="${palette.glow}" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" />
              <path d="M236 402 L286 420 L338 430 L388 408 L442 436 L496 416 L546 428 L602 396"
                    stroke="${active}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" />
            </g>

            <!-- Secondary Vertical Crack (Future Atlantic & Gondwana Split) -->
            <g filter="url(#magmaGlow)">
              <path d="M388 408 L374 468 L398 518 L378 576 L392 630"
                    stroke="${palette.glow}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round" opacity="0.88" />
              <path d="M388 408 L374 468 L398 518 L378 576 L392 630"
                    stroke="#FEF08A" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
            </g>

            <!-- Pangaea Southern Block (Future Gondwanaland) -->
            <g>
              <path d="M278 446
                       L338 456 L380 434 L434 462 L494 440 L542 456
                       L532 518 L496 576 L444 624 L378 634 L318 602
                       L286 550 L294 494 Z"
                    fill="url(#landSouth)" stroke="${palette.ink}" stroke-width="5.5" stroke-linejoin="round" />
              <!-- Subtle fissure ticks & ancient India hint -->
              <path d="M446 488 L478 526 L448 566" stroke="#7C2D12" stroke-width="4" stroke-dasharray="6 6" stroke-linecap="round" opacity="0.6" />
              <circle cx="468" cy="526" r="10" fill="${active}" stroke="${palette.ground}" stroke-width="3" />
            </g>

            <!-- Molten Spark Dots flying from the Rift -->
            <circle cx="268" cy="396" r="6" fill="${active}" />
            <circle cx="576" cy="410" r="7" fill="${active}" />
            <circle cx="424" cy="422" r="5" fill="#FFFFFF" />
            <circle cx="358" cy="442" r="5" fill="${palette.accent}" />
            <circle cx="516" cy="404" r="4" fill="#FEF08A" />

            <!-- Compass North Marker -->
            <g transform="translate(425, 108)">
              <polygon points="0,-24 10,6 0,0 -10,6" fill="${active}" stroke="${palette.ground}" stroke-width="2" />
              <text x="0" y="34" text-anchor="middle" fill="${palette.ink}" font-size="22" font-weight="800" letter-spacing="2">N</text>
            </g>
          </svg>

          <div class="callout c-tl">● PANGAEA</div>
          <div class="callout c-tr">≈ PANTHALASSA</div>
          <div class="callout c-bl">⚡ TECTONIC RIFT</div>
          <div class="callout c-bottom">1 Supercontinent · 1 Ocean · 0 Borders</div>
        </div>
      </div>

      <div class="caption-zone">
        <div class="caption-box">
          <div class="caption-kicker">Prehistoric Earth Atlas</div>
          <div class="caption-text">25 crore saal pehle <span class="hl-gold">7 continents</span> nahi… sirf <span class="hl">ek giant landmass</span> tha!</div>
        </div>

        <div class="swatches">
          <div class="sw" style="background:${palette.ground};color:${palette.ink}">${palette.ground}</div>
          <div class="sw" style="background:${surface};color:${palette.ink}">${surface}</div>
          <div class="sw" style="background:${palette.accent};color:${palette.ground}">${palette.accent}</div>
          <div class="sw" style="background:${palette.accent2};color:${palette.ground}">${palette.accent2}</div>
          <div class="sw" style="background:${active};color:${palette.ground}">${active}</div>
        </div>

        <div class="progress-track">
          <div class="progress-fill"></div>
        </div>
        <div class="footer">
          <span>HyperFrames-Shorts</span>
          <span>1080×1920 · 30 fps · ${escapeHtml(topic)}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const himalayasOriginHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: radial-gradient(circle at 50% 40%, ${groundInner} 0%, ${palette.ground} 80%);
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    padding: 88px 72px 72px;
    display: flex; flex-direction: column;
  }
  .ambient {
    position: absolute; inset: 0;
    background:
      radial-gradient(680px 580px at 50% 34%, ${palette.accent}24 0%, transparent 66%),
      radial-gradient(560px 520px at 18% 72%, ${palette.accent2}20 0%, transparent 65%),
      radial-gradient(540px 460px at 84% 70%, ${active}18 0%, transparent 65%);
  }
  /* Subtle topographic elevation contour lines */
  .contours {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.28;
    pointer-events: none;
  }
  .content {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; height: 100%;
    justify-content: space-between;
  }
  .top {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }
  .top-pill {
    display: inline-flex; align-items: center; gap: 14px;
    padding: 16px 30px; border-radius: 999px;
    background: ${surface}ee;
    border: 2px solid ${border};
    box-shadow: 0 12px 36px rgba(0,0,0,0.45);
    font-size: 25px; font-weight: 700; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${palette.accent};
  }
  .dot-live {
    width: 14px; height: 14px; border-radius: 999px;
    background: ${active};
    box-shadow: 0 0 18px ${active};
  }
  .scene-tag {
    padding: 16px 28px; border-radius: 999px;
    font-size: 26px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ground};
    background: ${palette.accent};
    box-shadow: 0 0 40px ${palette.accent}55;
  }

  .hero-wrap {
    position: relative; flex: 1;
    display: flex; align-items: center; justify-content: center;
    margin: 20px 0 10px;
  }
  .hero-card {
    position: relative;
    width: 936px; height: 936px;
    border-radius: 64px;
    background: linear-gradient(170deg, #162A42f2 0%, #0C1A2Bf5 100%);
    border: 2.5px solid ${border};
    box-shadow:
      0 32px 84px rgba(0,0,0,0.62),
      inset 0 1px 0 rgba(224,242,254,0.12);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }
  .hero-svg {
    width: 860px; height: 860px;
    filter: drop-shadow(0 24px 48px rgba(0,0,0,0.48));
  }

  .callout {
    position: absolute;
    display: inline-flex; align-items: center; gap: 10px;
    padding: 14px 24px; border-radius: 999px;
    background: ${surface}f5;
    border: 2px solid ${border};
    font-size: 23px; font-weight: 800; letter-spacing: 0.09em;
    color: ${palette.ink};
    box-shadow: 0 16px 36px rgba(0,0,0,0.48);
    text-transform: uppercase;
  }
  .c-tethys {
    top: 66px; left: 50%; transform: translateX(-50%);
    border-color: ${palette.accent2}cc;
    color: #67E8F9;
    background: #0F2536f5;
  }
  .c-india {
    bottom: 138px; left: 36px;
    border-color: ${active}cc;
    color: #FCD34D;
    transform: rotate(-2deg);
  }
  .c-eurasia {
    bottom: 138px; right: 36px;
    border-color: ${palette.accent}bb;
    color: ${palette.glow};
    transform: rotate(2deg);
  }
  .c-bottom {
    bottom: 40px; left: 50%; transform: translateX(-50%);
    border-color: ${palette.accent}88;
    background: #102033;
    color: ${palette.accent};
    letter-spacing: 0.12em;
    font-size: 22px;
    white-space: nowrap;
  }

  .caption-zone {
    display: flex; flex-direction: column; gap: 28px;
    padding-top: 8px;
  }
  .caption-box {
    background: ${surface}f2;
    border: 2px solid ${border};
    border-radius: 40px;
    padding: 38px 42px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.5);
    text-align: center;
  }
  .caption-kicker {
    font-size: 23px; font-weight: 700; letter-spacing: 0.2em;
    text-transform: uppercase; color: ${palette.accent2};
    margin-bottom: 16px;
  }
  .caption-text {
    font-size: 56px; line-height: 1.18; font-weight: 800;
    letter-spacing: -0.02em; color: ${palette.ink};
  }
  .caption-text .hl-ice {
    color: ${palette.accent};
    text-shadow: 0 0 32px ${palette.accent}66;
  }
  .caption-text .hl-ochre {
    color: ${active};
    text-shadow: 0 0 30px ${active}55;
  }
  .swatches {
    display: flex; gap: 14px;
  }
  .sw {
    flex: 1; height: 62px; border-radius: 18px;
    border: 2px solid rgba(255,255,255,0.14);
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; font-weight: 700; font-family: Consolas, monospace;
    letter-spacing: 0.03em;
  }
  .progress-track {
    width: 100%; height: 14px; border-radius: 999px;
    background: ${surface};
    border: 1.5px solid ${border};
    overflow: hidden;
  }
  .progress-fill {
    width: 8%; height: 100%; border-radius: 999px;
    background: linear-gradient(90deg, ${palette.accent2}, ${palette.accent}, ${active});
    box-shadow: 0 0 20px ${palette.accent}99;
  }
  .footer {
    display: flex; justify-content: space-between;
    font-size: 23px; font-weight: 600; color: ${palette.muted};
    letter-spacing: 0.1em; text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="ambient"></div>
    <svg class="contours" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M-80 280 Q240 180 540 270 T1160 230" stroke="${palette.accent}" stroke-width="1.4" opacity="0.55" />
      <path d="M-80 390 Q280 290 560 380 T1160 340" stroke="${palette.accent}" stroke-width="1.2" stroke-dasharray="10 14" opacity="0.45" />
      <path d="M-80 540 Q320 450 620 530 T1160 490" stroke="${palette.accent2}" stroke-width="1.2" opacity="0.45" />
      <path d="M-80 1320 Q280 1230 560 1310 T1160 1270" stroke="${palette.accent2}" stroke-width="1.4" opacity="0.5" />
      <path d="M-80 1450 Q340 1360 660 1440 T1160 1400" stroke="${palette.accent}" stroke-width="1.2" stroke-dasharray="8 12" opacity="0.4" />
      <path d="M-80 1600 Q300 1510 620 1590 T1160 1550" stroke="${palette.ink}" stroke-width="1" opacity="0.3" />
    </svg>

    <div class="content">
      <div class="top">
        <div class="top-pill"><span class="dot-live"></span>Earth Story · 5 Crore Saal Pehle</div>
        <div class="scene-tag">SCENE ${sceneNo} / ${totalScenes}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-card">
          <svg class="hero-svg" viewBox="0 0 860 860" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="peakAura" cx="50%" cy="38%" r="45%">
                <stop offset="0%" stop-color="${palette.glow}" stop-opacity="0.34" />
                <stop offset="55%" stop-color="${palette.accent}" stop-opacity="0.14" />
                <stop offset="100%" stop-color="${palette.ground}" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="snowCap" x1="430" y1="150" x2="430" y2="390" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#FFFFFF" />
                <stop offset="62%" stop-color="${palette.glow}" />
                <stop offset="100%" stop-color="${palette.accent}" />
              </linearGradient>
              <linearGradient id="rockBody" x1="430" y1="220" x2="430" y2="540" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#35587B" />
                <stop offset="100%" stop-color="#192F47" />
              </linearGradient>
              <linearGradient id="rockShade" x1="430" y1="220" x2="430" y2="540" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#223B56" />
                <stop offset="100%" stop-color="#102033" />
              </linearGradient>
              <linearGradient id="seaFill" x1="430" y1="440" x2="430" y2="585" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#22D3EE" stop-opacity="0.92" />
                <stop offset="100%" stop-color="#0E7490" stop-opacity="0.96" />
              </linearGradient>
              <linearGradient id="indiaPlate" x1="70" y1="530" x2="410" y2="680" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#D97706" />
                <stop offset="100%" stop-color="#92400E" />
              </linearGradient>
              <linearGradient id="eurasiaPlate" x1="450" y1="530" x2="790" y2="680" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#2B4B6B" />
                <stop offset="100%" stop-color="#172A40" />
              </linearGradient>
              <filter id="iceGlow" x="-25%" y="-25%" width="150%" height="150%">
                <feGaussianBlur stdDeviation="10" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            <!-- Soft alpine night glow behind peaks -->
            <circle cx="430" cy="340" r="310" fill="url(#peakAura)" />
            <circle cx="430" cy="340" r="268" stroke="${palette.accent}" stroke-opacity="0.18" stroke-width="2" stroke-dasharray="10 14" />
            <circle cx="430" cy="340" r="210" stroke="${palette.accent2}" stroke-opacity="0.22" stroke-width="1.5" />

            <!-- Subtle alpine night stars -->
            <circle cx="152" cy="186" r="4" fill="${palette.glow}" opacity="0.85" />
            <circle cx="242" cy="138" r="3" fill="${palette.accent}" opacity="0.7" />
            <circle cx="634" cy="148" r="3.5" fill="${palette.glow}" opacity="0.8" />
            <circle cx="716" cy="216" r="4.5" fill="${palette.accent}" opacity="0.65" />
            <path d="M196 244 L200 256 L212 260 L200 264 L196 276 L192 264 L180 260 L192 256 Z" fill="${palette.accent}" opacity="0.7" />
            <path d="M666 286 L670 297 L681 301 L670 305 L666 316 L662 305 L651 301 L662 297 Z" fill="${palette.glow}" opacity="0.75" />

            <!-- Ancient Tethys Sea basin waves rising around the base -->
            <path d="M84 504 Q154 476 226 502 T370 492 T514 494 T658 502 T776 498 L776 574 L84 574 Z"
                  fill="url(#seaFill)" />
            <path d="M110 518 Q186 496 262 518 T414 516 T566 518 T748 514"
                  stroke="#CFFAFE" stroke-width="3.5" stroke-linecap="round" opacity="0.65" fill="none" />

            <!-- Upward tectonic lift arrows behind peaks -->
            <g stroke="${active}" stroke-width="5" stroke-linecap="round" opacity="0.75">
              <line x1="430" y1="158" x2="430" y2="114" />
              <polygon points="430,104 419,122 441,122" fill="${active}" stroke="none" />
              <line x1="304" y1="224" x2="294" y2="188" />
              <polygon points="291,178 286,198 307,193" fill="${active}" stroke="none" />
              <line x1="556" y1="224" x2="566" y2="188" />
              <polygon points="569,178 553,193 574,198" fill="${active}" stroke="none" />
            </g>

            <!-- Back Left & Right Secondary Peaks -->
            <g>
              <polygon points="158,548 294,258 408,548" fill="url(#rockBody)" stroke="${palette.ink}" stroke-width="3.5" stroke-linejoin="round" />
              <polygon points="294,258 346,390 408,548 294,548" fill="url(#rockShade)" opacity="0.55" />
              <path d="M294 258 L250 352 L274 344 L294 366 L316 340 L336 348 Z" fill="url(#snowCap)" />
            </g>
            <g>
              <polygon points="452,548 566,246 704,548" fill="url(#rockBody)" stroke="${palette.ink}" stroke-width="3.5" stroke-linejoin="round" />
              <polygon points="566,246 626,388 704,548 566,548" fill="url(#rockShade)" opacity="0.55" />
              <path d="M566 246 L526 342 L550 336 L568 358 L588 334 L608 344 Z" fill="url(#snowCap)" />
            </g>

            <!-- Center Towering Himalayan Peak (Mt. Everest Hero) -->
            <g filter="url(#iceGlow)">
              <polygon points="256,554 430,174 604,554" fill="url(#rockBody)" stroke="${palette.glow}" stroke-width="5" stroke-linejoin="round" />
            </g>
            <polygon points="430,174 522,374 604,554 430,554" fill="url(#rockShade)" opacity="0.62" />
            <!-- Glowing Glacier Snow Cap -->
            <path d="M430 174 L366 314 L398 302 L426 334 L456 298 L492 312 Z" fill="url(#snowCap)" />

            <!-- Crumpled Sedimentary Rock Strata Curves inside Uplifted Mountains -->
            <path d="M242 544 Q338 430 430 492 T618 544" stroke="${active}" stroke-width="7" stroke-linecap="round" fill="none" opacity="0.9" />
            <path d="M286 550 Q360 474 430 520 T576 550" stroke="${palette.accent2}" stroke-width="5.5" stroke-linecap="round" fill="none" opacity="0.9" />

            <!-- Ammonite Marine Fossil Badge tucked inside the mountain -->
            <g transform="translate(430, 446)">
              <circle cx="0" cy="0" r="28" fill="${palette.ground}" stroke="${active}" stroke-width="4" />
              <path d="M0 -13 A13 13 0 1 1 -13 0 A8.5 8.5 0 1 1 -4.5 8.5 A4.5 4.5 0 1 1 0 4"
                    stroke="${active}" stroke-width="3.5" stroke-linecap="round" fill="none" />
            </g>

            <!-- Colliding Tectonic Plate Cross-Section Slabs -->
            <!-- Left: Indian Plate -->
            <g>
              <path d="M74 552 L396 552 L426 606 L402 652 L74 652 Z"
                    fill="url(#indiaPlate)" stroke="${palette.ink}" stroke-width="4" stroke-linejoin="round" />
              <!-- Layered crust stripe -->
              <rect x="74" y="616" width="332" height="36" fill="#78350F" opacity="0.55" />
              <line x1="74" y1="616" x2="416" y2="616" stroke="#FCD34D" stroke-width="2.5" stroke-dasharray="10 8" opacity="0.75" />
              <!-- Strong rightward collision arrow -->
              <line x1="128" y1="586" x2="328" y2="586" stroke="#FEF3C7" stroke-width="10" stroke-linecap="round" />
              <polygon points="354,586 318,566 318,606" fill="#FEF3C7" />
            </g>

            <!-- Right: Eurasian Plate -->
            <g>
              <path d="M786 552 L464 552 L434 606 L458 652 L786 652 Z"
                    fill="url(#eurasiaPlate)" stroke="${palette.ink}" stroke-width="4" stroke-linejoin="round" />
              <rect x="454" y="616" width="332" height="36" fill="#0F1C2C" opacity="0.7" />
              <line x1="444" y1="616" x2="786" y2="616" stroke="${palette.accent}" stroke-width="2.5" stroke-dasharray="10 8" opacity="0.65" />
              <!-- Strong leftward collision arrow -->
              <line x1="732" y1="586" x2="532" y2="586" stroke="${palette.glow}" stroke-width="10" stroke-linecap="round" />
              <polygon points="506,586 542,566 542,606" fill="${palette.glow}" />
            </g>

            <!-- Impact Spark Diamond at Plate Boundary -->
            <path d="M430 562 L441 592 L466 602 L441 612 L430 642 L419 612 L394 602 L419 592 Z"
                  fill="${active}" stroke="#FEF3C7" stroke-width="2.5" />
          </svg>

          <div class="callout c-tethys">≈ TETHYS SEA</div>
          <div class="callout c-india">▶ INDIAN PLATE</div>
          <div class="callout c-eurasia">EURASIAN PLATE ◀</div>
          <div class="callout c-bottom">Fold Mountains · Marine Fossils · Still Rising</div>
        </div>
      </div>

      <div class="caption-zone">
        <div class="caption-box">
          <div class="caption-kicker">Alpine Earth Explainer</div>
          <div class="caption-text">Duniya ke sabse oonche pahad — <span class="hl-ice">Himalayas</span> — kabhi ek <span class="hl-ochre">gahre samundar</span> ke neeche chhupe the!</div>
        </div>

        <div class="swatches">
          <div class="sw" style="background:${palette.ground};color:${palette.ink}">${palette.ground}</div>
          <div class="sw" style="background:${surface};color:${palette.ink}">${surface}</div>
          <div class="sw" style="background:${palette.accent};color:${palette.ground}">${palette.accent}</div>
          <div class="sw" style="background:${palette.accent2};color:${palette.ground}">${palette.accent2}</div>
          <div class="sw" style="background:${active};color:${palette.ground}">${active}</div>
        </div>

        <div class="progress-track">
          <div class="progress-fill"></div>
        </div>
        <div class="footer">
          <span>HyperFrames-Shorts</span>
          <span>1080×1920 · 30 fps · ${escapeHtml(topic)}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const indianMonsoonHtml = `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: radial-gradient(circle at 50% 42%, ${groundInner} 0%, ${palette.ground} 82%);
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage {
    position: relative; width: 100%; height: 100%;
    padding: 88px 72px 72px;
    display: flex; flex-direction: column;
  }
  .ambient {
    position: absolute; inset: 0;
    background:
      radial-gradient(680px 600px at 52% 42%, ${palette.accent}24 0%, transparent 66%),
      radial-gradient(540px 480px at 26% 24%, ${palette.accent2}1a 0%, transparent 64%),
      radial-gradient(520px 500px at 80% 70%, ${active}16 0%, transparent 64%);
  }
  /* Subtle raindrop + isobar contour lines */
  .isobars {
    position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0.28;
    pointer-events: none;
  }
  .content {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; height: 100%;
    justify-content: space-between;
  }
  .top {
    display: flex; align-items: center; justify-content: space-between; gap: 20px;
  }
  .top-pill {
    display: inline-flex; align-items: center; gap: 14px;
    padding: 16px 30px; border-radius: 999px;
    background: ${surface}ee;
    border: 2px solid ${border};
    box-shadow: 0 12px 36px rgba(0,0,0,0.45);
    font-size: 25px; font-weight: 700; letter-spacing: 0.14em;
    text-transform: uppercase; color: ${palette.accent};
    white-space: nowrap;
  }
  .dot-live {
    width: 14px; height: 14px; border-radius: 999px;
    background: ${active};
    box-shadow: 0 0 18px ${active};
    flex: none;
  }
  .scene-tag {
    padding: 16px 28px; border-radius: 999px;
    font-size: 26px; font-weight: 800; letter-spacing: 0.08em;
    color: ${palette.ground};
    background: ${palette.accent};
    box-shadow: 0 0 40px ${palette.accent}66;
    white-space: nowrap;
  }

  .hero-wrap {
    position: relative; flex: 1;
    display: flex; align-items: center; justify-content: center;
    margin: 20px 0 10px;
  }
  .hero-card {
    position: relative;
    width: 936px; height: 936px;
    border-radius: 64px;
    background: linear-gradient(165deg, ${surface}ee 0%, #0D1C20f5 100%);
    border: 2.5px solid ${border};
    box-shadow:
      0 32px 84px rgba(0,0,0,0.6),
      inset 0 1px 0 rgba(255,255,255,0.08);
    display: flex; align-items: center; justify-content: center;
    overflow: hidden;
  }
  .hero-svg {
    width: 850px; height: 850px;
    filter: drop-shadow(0 24px 48px rgba(0,0,0,0.46));
  }

  .callout {
    position: absolute;
    display: inline-flex; align-items: center; gap: 10px;
    padding: 15px 24px; border-radius: 999px;
    background: ${surface}f5;
    border: 2px solid ${border};
    font-size: 23px; font-weight: 800; letter-spacing: 0.05em;
    color: ${palette.ink};
    box-shadow: 0 16px 36px rgba(0,0,0,0.48);
  }
  .c-low {
    top: 84px; left: 42px;
    border-color: ${palette.accent2}aa;
    color: ${palette.accent2};
    transform: rotate(-2.5deg);
  }
  .c-himalaya {
    top: 76px; right: 38px;
    border-color: ${active}aa;
    color: ${active};
    transform: rotate(2.5deg);
  }
  .c-sw {
    bottom: 118px; left: 36px;
    border-color: ${palette.accent}bb;
    color: ${palette.accent};
    transform: rotate(-2deg);
  }
  .c-rain {
    bottom: 170px; right: 40px;
    border-color: ${palette.accent}88;
    color: ${palette.ink};
    transform: rotate(2deg);
  }
  .c-bottom {
    bottom: 46px; left: 50%; transform: translateX(-50%);
    border-color: ${palette.accent}99;
    background: #102429;
    color: ${palette.accent};
    letter-spacing: 0.1em;
    font-size: 22px;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .caption-zone {
    display: flex; flex-direction: column; gap: 28px;
    padding-top: 8px;
  }
  .caption-box {
    background: ${surface}f2;
    border: 2px solid ${border};
    border-radius: 40px;
    padding: 36px 42px;
    box-shadow: 0 24px 60px rgba(0,0,0,0.48);
    text-align: center;
  }
  .caption-kicker {
    font-size: 23px; font-weight: 700; letter-spacing: 0.2em;
    text-transform: uppercase; color: ${palette.accent2};
    margin-bottom: 16px;
  }
  .caption-text {
    font-size: 52px; line-height: 1.2; font-weight: 800;
    letter-spacing: -0.02em; color: ${palette.ink};
  }
  .caption-text .hl-blue {
    color: ${palette.accent};
    text-shadow: 0 0 32px ${palette.accent}66;
  }
  .caption-text .hl-amber {
    color: ${palette.accent2};
    text-shadow: 0 0 28px ${palette.accent2}55;
  }
  .swatches {
    display: flex; gap: 14px;
  }
  .sw {
    flex: 1; height: 62px; border-radius: 18px;
    border: 2px solid rgba(255,255,255,0.14);
    display: flex; align-items: center; justify-content: center;
    font-size: 20px; font-weight: 700; font-family: Consolas, monospace;
    letter-spacing: 0.03em;
  }
  .progress-track {
    width: 100%; height: 14px; border-radius: 999px;
    background: ${surface};
    border: 1.5px solid ${border};
    overflow: hidden;
  }
  .progress-fill {
    width: 8.5%; height: 100%; border-radius: 999px;
    background: linear-gradient(90deg, ${palette.accent}, ${active}, ${palette.accent2});
    box-shadow: 0 0 20px ${palette.accent}aa;
  }
  .footer {
    display: flex; justify-content: space-between;
    font-size: 23px; font-weight: 600; color: ${palette.muted};
    letter-spacing: 0.1em; text-transform: uppercase;
  }
</style>
</head>
<body>
  <div class="stage">
    <div class="ambient"></div>
    <svg class="isobars" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <!-- Subtle weather isobar contour rings -->
      <ellipse cx="520" cy="790" rx="460" ry="340" stroke="${palette.accent}" stroke-width="1.5" stroke-dasharray="10 14" />
      <ellipse cx="520" cy="790" rx="640" ry="500" stroke="${palette.ink}" stroke-width="1" stroke-dasharray="6 16" />
      <ellipse cx="520" cy="790" rx="820" ry="670" stroke="${active}" stroke-width="1.2" opacity="0.7" />
      <!-- Subtle background slanted raindrop lines -->
      <g stroke="${palette.accent}" stroke-width="2" stroke-linecap="round" opacity="0.5">
        <line x1="140" y1="260" x2="112" y2="330" />
        <line x1="250" y1="190" x2="226" y2="250" />
        <line x1="890" y1="290" x2="862" y2="360" />
        <line x1="940" y1="420" x2="914" y2="482" />
        <line x1="110" y1="1180" x2="86" y2="1240" />
        <line x1="960" y1="1120" x2="932" y2="1190" />
        <line x1="190" y1="1440" x2="168" y2="1496" />
        <line x1="850" y1="1460" x2="824" y2="1526" />
      </g>
    </svg>

    <div class="content">
      <div class="top">
        <div class="top-pill"><span class="dot-live"></span>Storm Science · Monsoon</div>
        <div class="scene-tag">SCENE ${sceneNo} / ${totalScenes}</div>
      </div>

      <div class="hero-wrap">
        <div class="hero-card">
          <svg class="hero-svg" viewBox="0 0 850 850" fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <radialGradient id="lowPressGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="${palette.accent2}" stop-opacity="0.52" />
                <stop offset="60%" stop-color="${palette.accent2}" stop-opacity="0.16" />
                <stop offset="100%" stop-color="${palette.accent2}" stop-opacity="0" />
              </radialGradient>
              <radialGradient id="oceanGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.28" />
                <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0" />
              </radialGradient>
              <linearGradient id="indiaLand" x1="310" y1="170" x2="530" y2="640" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#22454D" />
                <stop offset="48%" stop-color="#1E4B49" />
                <stop offset="100%" stop-color="#163E3A" />
              </linearGradient>
              <linearGradient id="windArrow" x1="150" y1="730" x2="480" y2="380" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stop-color="#3B82F6" stop-opacity="0.55" />
                <stop offset="60%" stop-color="${palette.accent}" stop-opacity="0.95" />
                <stop offset="100%" stop-color="#93C5FD" />
              </linearGradient>
              <linearGradient id="cloudBody" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stop-color="#475569" />
                <stop offset="100%" stop-color="#1E293B" />
              </linearGradient>
              <marker id="arrowBlue" viewBox="0 0 12 12" refX="8" refY="6" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">
                <path d="M 1 1 L 11 6 L 1 11 z" fill="${palette.accent}" />
              </marker>
              <marker id="arrowIce" viewBox="0 0 12 12" refX="8" refY="6" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                <path d="M 1 1 L 11 6 L 1 11 z" fill="#93C5FD" />
              </marker>
              <clipPath id="indiaMonsoonClip">
                <path d="M402 152
                         L432 156 L452 180 L448 210 L474 234 L502 254 L540 274
                         L572 282 L594 270 L628 260 L642 278 L626 302 L614 332
                         L590 334 L576 310 L558 324 L544 358 L554 384 L534 414
                         L500 452 L470 500 L450 554 L436 612 L422 658 L410 660
                         L394 618 L372 566 L358 512 L344 460 L332 424 L298 418
                         L272 392 L286 368 L316 360 L306 330 L332 296 L364 268
                         L384 236 L370 200 L384 168 Z" />
              </clipPath>
            </defs>

            <!-- Soft ambient ocean & heat rings -->
            <circle cx="425" cy="435" r="355" fill="url(#oceanGlow)" />
            <circle cx="425" cy="420" r="292" stroke="${border}" stroke-width="2" stroke-dasharray="10 14" />
            <circle cx="425" cy="420" r="228" stroke="${palette.accent}33" stroke-width="2" />

            <!-- Stylized India Silhouette -->
            <g>
              <g clip-path="url(#indiaMonsoonClip)">
                <rect x="240" y="140" width="440" height="540" fill="url(#indiaLand)" />
                <!-- Warm summer Low-Pressure glow over Northern India -->
                <circle cx="410" cy="318" r="126" fill="url(#lowPressGlow)" />
                <!-- Wet emerald coastal & NE wash -->
                <path d="M332 440 L376 470 L402 600 L414 662 L352 570 Z" fill="${active}" opacity="0.45" />
                <path d="M530 264 L646 254 L636 338 L552 332 Z" fill="${active}" opacity="0.42" />
              </g>
              <!-- Crisp India outline -->
              <path d="M402 152
                       L432 156 L452 180 L448 210 L474 234 L502 254 L540 274
                       L572 282 L594 270 L628 260 L642 278 L626 302 L614 332
                       L590 334 L576 310 L558 324 L544 358 L554 384 L534 414
                       L500 452 L470 500 L450 554 L436 612 L422 658 L410 660
                       L394 618 L372 566 L358 512 L344 460 L332 424 L298 418
                       L272 392 L286 368 L316 360 L306 330 L332 296 L364 268
                       L384 236 L370 200 L384 168 Z"
                    fill="none"
                    stroke="${palette.ink}"
                    stroke-width="5.5"
                    stroke-linejoin="round" />

              <!-- Low Pressure Concentric Symbol (L) over Northern India -->
              <circle cx="408" cy="316" r="46" stroke="${palette.accent2}" stroke-width="2.5" stroke-dasharray="8 8" opacity="0.85" />
              <circle cx="408" cy="316" r="28" fill="${palette.accent2}22" stroke="${palette.accent2}" stroke-width="3" />
              <text x="408" y="328" text-anchor="middle" fill="${palette.accent2}" font-size="36" font-weight="900">L</text>

              <!-- Himalayan Barrier Ridge along Northern arc -->
              <g>
                <path d="M352 214 L388 164 L416 202 L448 158 L482 210 L518 176 L556 232 L594 200 L628 242"
                      stroke="${active}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.95" />
                <path d="M372 186 L388 164 L402 186" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
                <path d="M432 182 L448 158 L464 182" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
                <path d="M502 194 L518 176 L534 198" stroke="${palette.ink}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" fill="none" />
              </g>

              <!-- Western Ghats subtle emerald ridge -->
              <path d="M342 438 Q364 510 388 586" stroke="${active}" stroke-width="6" stroke-linecap="round" opacity="0.85" />
            </g>

            <!-- Glowing South-West Monsoon Wind Flow Arrows (Arabian Sea Branch) -->
            <g fill="none" stroke-linecap="round">
              <path d="M138 690 Q218 620 318 538" stroke="url(#windArrow)" stroke-width="11" marker-end="url(#arrowBlue)" />
              <path d="M170 732 Q256 672 346 588" stroke="url(#windArrow)" stroke-width="8" opacity="0.85" marker-end="url(#arrowBlue)" />
              <path d="M126 606 Q200 546 286 476" stroke="${palette.accent}" stroke-width="7" stroke-dasharray="16 14" opacity="0.8" marker-end="url(#arrowIce)" />
            </g>

            <!-- Bay of Bengal Branch Wind Flow Arrows -->
            <g fill="none" stroke-linecap="round">
              <path d="M456 710 Q568 656 604 514 Q620 442 608 366" stroke="url(#windArrow)" stroke-width="10" marker-end="url(#arrowBlue)" />
              <path d="M510 734 Q634 676 668 516 Q682 438 666 364" stroke="${palette.accent}" stroke-width="6.5" stroke-dasharray="16 14" opacity="0.82" marker-end="url(#arrowIce)" />
              <!-- Deflection curve westward along Himalayas -->
              <path d="M582 288 Q514 252 458 282" stroke="#93C5FD" stroke-width="6.5" stroke-dasharray="12 10" marker-end="url(#arrowIce)" />
            </g>

            <!-- Dark Storm Rain Cloud 1 (Arabian Sea / Western Ghats) -->
            <g transform="translate(208, 366)">
              <path d="M36 62 C18 62 12 44 26 34 C30 16 54 10 70 22 C82 6 112 12 118 32 C136 34 142 54 128 62 Z"
                    fill="url(#cloudBody)" stroke="${palette.accent}" stroke-width="3.5" />
              <!-- Electric blue slanted rain -->
              <line x1="46" y1="74" x2="36" y2="96" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
              <line x1="74" y1="74" x2="64" y2="96" stroke="${palette.ink}" stroke-width="4.5" stroke-linecap="round" />
              <line x1="102" y1="74" x2="92" y2="96" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
            </g>

            <!-- Dark Storm Rain Cloud 2 (North-East / Mawsynram) -->
            <g transform="translate(556, 266)">
              <path d="M34 60 C16 60 10 42 24 32 C28 14 52 8 68 20 C80 4 110 10 116 30 C134 32 140 52 126 60 Z"
                    fill="url(#cloudBody)" stroke="${active}" stroke-width="3.5" />
              <!-- Rain + tiny lightning spark -->
              <line x1="46" y1="72" x2="36" y2="94" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
              <line x1="72" y1="72" x2="62" y2="94" stroke="${active}" stroke-width="5" stroke-linecap="round" />
              <line x1="98" y1="72" x2="88" y2="94" stroke="${palette.accent}" stroke-width="5" stroke-linecap="round" />
              <path d="M74 22 L64 42 L78 42 L68 62" stroke="${palette.accent2}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" fill="none" />
            </g>

            <!-- Indian Ocean wave arcs along bottom -->
            <g stroke="${palette.accent}" stroke-width="4" stroke-linecap="round" opacity="0.55" fill="none">
              <path d="M276 742 Q296 728 316 742 T356 742" />
              <path d="M346 772 Q366 758 386 772 T426 772" />
              <path d="M446 756 Q466 742 486 756 T526 756" />
            </g>

            <!-- Crisp Sun indicator (Top Left) -->
            <g transform="translate(154, 212)">
              <circle cx="0" cy="0" r="24" fill="${palette.accent2}" />
              <g stroke="${palette.accent2}" stroke-width="4" stroke-linecap="round">
                <line x1="0" y1="-38" x2="0" y2="-32" />
                <line x1="0" y1="32" x2="0" y2="38" />
                <line x1="-38" y1="0" x2="-32" y2="0" />
                <line x1="32" y1="0" x2="38" y2="0" />
                <line x1="-27" y1="-27" x2="-22" y2="-22" />
                <line x1="22" y1="22" x2="27" y2="27" />
                <line x1="-27" y1="27" x2="-22" y2="22" />
                <line x1="22" y1="-22" x2="27" y2="-27" />
              </g>
            </g>

            <!-- Sri Lanka reference dashed outline -->
            <ellipse cx="464" cy="666" rx="14" ry="20" fill="none" stroke="${palette.muted}" stroke-width="2.5" stroke-dasharray="5 5" opacity="0.7" />
          </svg>

          <div class="callout c-low">● LOW PRESSURE</div>
          <div class="callout c-himalaya">▲ HIMALAYAS WALL</div>
          <div class="callout c-sw">↗ SW WINDS</div>
          <div class="callout c-rain">🌧 Heavy Rain</div>
          <div class="callout c-bottom">Arabian Sea · Bay of Bengal</div>
        </div>
      </div>

      <div class="caption-zone">
        <div class="caption-box">
          <div class="caption-kicker">Indian Monsoon Mechanism</div>
          <div class="caption-text">Itna <span class="hl-blue">paani</span> kahan se aata hai? Ye jaadu nahi, <span class="hl-amber">pure science</span> hai!</div>
        </div>

        <div class="swatches">
          <div class="sw" style="background:${palette.ground};color:${palette.ink}">${palette.ground}</div>
          <div class="sw" style="background:${surface};color:${palette.ink}">${surface}</div>
          <div class="sw" style="background:${palette.accent};color:${palette.ground}">${palette.accent}</div>
          <div class="sw" style="background:${palette.accent2};color:${palette.ground}">${palette.accent2}</div>
          <div class="sw" style="background:${active};color:${palette.ground}">${active}</div>
        </div>

        <div class="progress-track">
          <div class="progress-fill"></div>
        </div>
        <div class="footer">
          <span>HyperFrames-Shorts</span>
          <span>1080×1920 · 30 fps · ${escapeHtml(topic)}</span>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const v2BaseCss = fs.readFileSync(path.resolve("src/templates/v2/base.css"), "utf8");

  // Deterministic seeded particle field (zero Math.random() / Date.now())
  const buildSeededStars = (seed, count = 42) => {
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    let out = "";
    for (let i = 0; i < count; i++) {
      const x = (rand() * 100).toFixed(2);
      const y = (rand() * 100).toFixed(2);
      const size = (1.8 + rand() * 3.8).toFixed(1);
      const op = (0.18 + rand() * 0.58).toFixed(2);
      const color = i % 5 === 0 ? "#F5B041" : i % 7 === 0 ? "#E05252" : "#F4F4F5";
      out += `<div class="star-dot" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;opacity:${op};background:${color};box-shadow:0 0 ${(size * 2.5).toFixed(1)}px ${color};"></div>`;
    }
    return out;
  };

  // Build dotted progress bar HTML
  const buildDotProgress = (totalDots = 27, doneDots = 3, activeIdx = 3) => {
    let out = "";
    for (let i = 0; i < totalDots; i++) {
      const cls = i < doneDots ? "dot done" : i === activeIdx ? "dot active" : "dot upcoming";
      out += `<span class="${cls}"></span>`;
    }
    return out;
  };

  const puri01HistoryHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${WIDTH}, height=${HEIGHT}" />
  <title>v2 Preview — ${escapeHtml(topic)}</title>
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-01-history */
    :root {
      --ground: ${p.bg || "#0D0F14"};
      --ground-inner: #151923;
      --surface: ${p.surface || "#161B26"};
      --surface-hi: #1F2636;
      --border: rgba(245, 176, 65, 0.34);

      --ink: ${p.text || "#F4F4F5"};
      --muted: ${p.muted || "#9CA3AF"};
      --deep-ink: #0A0C10;

      --cyan: #38BDF8;
      --coral: ${p.secondary || "#E05252"};
      --gold: ${p.primary || "#F5B041"};
      --mint: #34D399;
      --glow-warm: rgba(245, 176, 65, 0.22);
      --glow-warm-soft: rgba(245, 176, 65, 0.10);
      --glow-cool: rgba(224, 82, 82, 0.16);
    }

    /* Scene 1 preview layout adjustments on top of v2 base.css */
    .topic-pill {
      background: rgba(22, 27, 38, 0.92);
      border-color: rgba(245, 176, 65, 0.62);
      box-shadow: 0 12px 30px rgba(0,0,0,0.48), 0 0 28px rgba(245,176,65,0.16);
      color: var(--ink);
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(245, 176, 65, 0.9);
    }
    .hero-stage {
      top: 170px;
      height: 820px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }
    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1080px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }
    .compare-card.preview-card {
      background: rgba(22, 27, 38, 0.94);
      padding: 22px 24px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.45);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.left { border-color: rgba(245, 176, 65, 0.65); }
    .compare-card.right { border-color: rgba(224, 82, 82, 0.65); }
    .compare-card.left .compare-badge { background: rgba(245, 176, 65, 0.16); color: var(--gold); }
    .compare-card.right .compare-badge { background: rgba(224, 82, 82, 0.16); color: var(--coral); }
    .compare-title { font-size: 31px; margin-top: 12px; color: var(--ink); line-height: 1.15; }
    .compare-desc { font-size: 22px; margin-top: 8px; color: var(--muted); line-height: 1.3; }
    .dot-progress-wrap {
      position: absolute;
      left: 56px;
      right: 56px;
      bottom: 430px;
      top: auto;
      display: flex;
      justify-content: center;
      padding: 16px 26px;
      background: rgba(22, 27, 38, 0.72);
      border: 1.5px solid rgba(245, 176, 65, 0.28);
      border-radius: 999px;
      width: fit-content;
      margin: 0 auto;
    }
    .dot-progress .dot.done { background: var(--gold); box-shadow: 0 0 10px rgba(245,176,65,0.6); }
    .dot-progress .dot.active { background: var(--gold); box-shadow: 0 0 16px rgba(245,176,65,0.95); transform: scale(1.25); }
    .dot-progress .dot.upcoming { background: rgba(224, 82, 82, 0.38); }
    .caption-zone {
      position: absolute;
      left: 60px;
      right: 60px;
      bottom: 205px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 42px;
      line-height: 1.32;
      font-weight: 800;
      text-align: center;
      max-width: 960px;
    }
    .caption-v2 .word.active { color: var(--gold); text-shadow: 0 0 24px rgba(245,176,65,0.65); }
    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 62px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 68px;
      border-radius: 16px;
      border: 1.5px solid rgba(244,244,245,0.18);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 8px 12px;
      font-family: var(--font-mono);
      font-size: 17px;
      color: var(--ink);
      text-shadow: 0 1px 4px rgba(0,0,0,0.85);
    }
    .sw-chip span.lbl {
      font-family: var(--font-sans);
      font-size: 14px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      opacity: 0.8;
    }
    .sw-chip.light-txt { color: #0D0F14; text-shadow: none; }
    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 60px;
      right: 60px;
      top: 970px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.18;
    }
    .hook-headline .hl-coral { color: var(--coral); }
    .hook-headline .hl-gold { color: var(--gold); }
  </style>
</head>
<body>
  <div class="stage" data-scene="1" data-hero-mode="svg">
    <!-- 1. Ambient Background Layer -->
    <div class="sky"></div>
    <div class="starfield">${buildSeededStars(1112, 46)}</div>
    <div class="ambient-halo"></div>
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="rings-spin">
        <circle cx="540" cy="600" r="390" stroke="#F5B041" stroke-width="1.6" stroke-dasharray="10 16" opacity="0.34"/>
        <circle cx="540" cy="600" r="310" stroke="#F4F4F5" stroke-width="1.2" opacity="0.18"/>
        <circle cx="540" cy="600" r="475" stroke="#E05252" stroke-width="1.2" stroke-dasharray="6 18" opacity="0.22"/>
      </g>
    </svg>
    <div class="vignette"></div>

    <!-- 2. Clean Top Topic Pill (NO "SCENE X •" prefix) -->
    <div class="topbar-v2">
      <span class="topic-pill">OPSC HISTORY</span>
    </div>

    <!-- 3. Dual-Mode Hero Stage (heroMode: "svg") -->
    <div class="hero-stage">
      <svg class="hero-svg hero-svg-fallback" viewBox="0 0 1080 820" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="stage2Grad" x1="540" y1="120" x2="540" y2="540" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#F5B041" stop-opacity="0.95"/>
            <stop offset="65%" stop-color="#D97706" stop-opacity="0.72"/>
            <stop offset="100%" stop-color="#161B26" stop-opacity="0.95"/>
          </linearGradient>
          <linearGradient id="stage1Grad" x1="540" y1="530" x2="540" y2="710" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#E05252" stop-opacity="0.88"/>
            <stop offset="100%" stop-color="#161B26" stop-opacity="0.98"/>
          </linearGradient>
          <filter id="goldGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="10" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- Vertical Timeline Spine (Left Axis) -->
        <line x1="176" y1="168" x2="176" y2="684" stroke="#9CA3AF" stroke-width="4" stroke-dasharray="10 10" opacity="0.55"/>
        <line x1="176" y1="168" x2="176" y2="430" stroke="#F5B041" stroke-width="5" opacity="0.9"/>

        <!-- Timeline Node: 1230 CE (Stage 2 Completion) -->
        <circle cx="176" cy="210" r="20" fill="#0D0F14" stroke="#F5B041" stroke-width="5" filter="url(#goldGlow)"/>
        <circle cx="176" cy="210" r="7" fill="#F5B041"/>
        <text x="142" y="206" text-anchor="end" fill="#F5B041" font-family="Consolas, monospace" font-size="24" font-weight="700">~1230 CE</text>
        <text x="142" y="232" text-anchor="end" fill="#9CA3AF" font-size="17" font-weight="600">COMPLETED</text>

        <!-- Timeline Node: 1112 CE (Stage 1 Start) -->
        <circle cx="176" cy="608" r="20" fill="#0D0F14" stroke="#E05252" stroke-width="5"/>
        <circle cx="176" cy="608" r="7" fill="#E05252"/>
        <text x="142" y="604" text-anchor="end" fill="#E05252" font-family="Consolas, monospace" font-size="24" font-weight="700">~1112 CE</text>
        <text x="142" y="630" text-anchor="end" fill="#9CA3AF" font-size="17" font-weight="600">STARTED</text>

        <!-- Subtle Span Badge -->
        <rect x="86" y="388" width="110" height="40" rx="20" fill="#161B26" stroke="#F5B041" stroke-width="2" opacity="0.92"/>
        <text x="141" y="414" text-anchor="middle" fill="#F4F4F5" font-family="Consolas, monospace" font-size="18" font-weight="700">~118 YRS</text>

        <!-- Ground Horizon Line -->
        <line x1="250" y1="704" x2="880" y2="704" stroke="#F5B041" stroke-width="3" opacity="0.45"/>

        <!-- 2-Stage Kalinga Deula Silhouette Build-up -->
        <!-- Stage 2: Rekha Deula Shikhara (Curvilinear Tower) + Amalaka + Kalasha + Nilachakra -->
        <g id="kalinga-stage-2" filter="url(#goldGlow)">
          <!-- Patitapabana Flag (Dhwaja) -->
          <path d="M562 96 Q618 112 652 94 L636 122 Q598 128 562 124 Z" fill="#E05252" opacity="0.95"/>
          <!-- Mast & Nilachakra -->
          <line x1="560" y1="84" x2="560" y2="152" stroke="#F5B041" stroke-width="5" stroke-linecap="round"/>
          <circle cx="560" cy="126" r="18" fill="none" stroke="#F5B041" stroke-width="4"/>
          <circle cx="560" cy="126" r="6" fill="#F5B041"/>
          <!-- Kalasha & Amalaka -->
          <path d="M542 162 Q560 136 578 162 Z" fill="#F5B041"/>
          <rect x="526" y="164" width="68" height="16" rx="8" fill="#F5B041"/>
          <!-- Beki -->
          <rect x="514" y="180" width="92" height="18" rx="4" fill="#161B26" stroke="#F5B041" stroke-width="3"/>
          <!-- Curvilinear Rekha Deula Shikhara (Gandi) -->
          <path d="M446 530 C448 390, 468 250, 514 198 L606 198 C652 250, 672 390, 674 530 Z"
                fill="url(#stage2Grad)" stroke="#F5B041" stroke-width="4"/>
          <!-- Vertical Ratha Ribs -->
          <path d="M484 530 C486 392, 502 254, 536 198" stroke="#0D0F14" stroke-width="3" opacity="0.55"/>
          <path d="M636 530 C634 392, 618 254, 584 198" stroke="#0D0F14" stroke-width="3" opacity="0.55"/>
          <path d="M522 530 C524 392, 532 254, 550 198" stroke="#F4F4F5" stroke-width="2" opacity="0.35"/>
          <path d="M598 530 C596 392, 588 254, 570 198" stroke="#F4F4F5" stroke-width="2" opacity="0.35"/>
          <!-- Horizontal Bhumi Divisions -->
          <line x1="468" y1="360" x2="652" y2="360" stroke="#0D0F14" stroke-width="3" opacity="0.45"/>
          <line x1="484" y1="286" x2="636" y2="286" stroke="#0D0F14" stroke-width="3" opacity="0.45"/>
          <line x1="454" y1="444" x2="666" y2="444" stroke="#0D0F14" stroke-width="3" opacity="0.45"/>
          <!-- Pidha Deula (Jagamohana) Companion Roof -->
          <path d="M686 530 L728 430 L798 430 L840 530 Z" fill="#161B26" stroke="#F5B041" stroke-width="3" opacity="0.9"/>
          <line x1="700" y1="496" x2="826" y2="496" stroke="#F5B041" stroke-width="2.5" opacity="0.55"/>
          <line x1="714" y1="464" x2="812" y2="464" stroke="#F5B041" stroke-width="2.5" opacity="0.55"/>
          <circle cx="763" cy="416" r="9" fill="#F5B041"/>
        </g>

        <!-- Dashed Stage Separator Line -->
        <line x1="250" y1="530" x2="1032" y2="530" stroke="#F5B041" stroke-width="2.5" stroke-dasharray="8 8" opacity="0.72"/>
        <rect x="854" y="492" width="178" height="28" rx="14" fill="#0D0F14" stroke="#F5B041" stroke-width="1.5" opacity="0.92"/>
        <text x="943" y="511" text-anchor="middle" fill="#F5B041" font-family="Consolas, monospace" font-size="14" font-weight="700">STAGE 2 • SHIKHARA</text>
        <rect x="854" y="540" width="178" height="28" rx="14" fill="#0D0F14" stroke="#E05252" stroke-width="1.5" opacity="0.92"/>
        <text x="943" y="559" text-anchor="middle" fill="#E05252" font-family="Consolas, monospace" font-size="14" font-weight="700">STAGE 1 • BASE</text>

        <!-- Stage 1: Pista / Bada Base Platform & Sanctum Door -->
        <g id="kalinga-stage-1">
          <rect x="424" y="530" width="272" height="122" rx="6" fill="url(#stage1Grad)" stroke="#E05252" stroke-width="4"/>
          <rect x="682" y="530" width="164" height="122" rx="6" fill="#161B26" stroke="#E05252" stroke-width="3.5" opacity="0.9"/>
          <!-- Plinth Base -->
          <rect x="380" y="652" width="490" height="52" rx="8" fill="#161B26" stroke="#E05252" stroke-width="4"/>
          <rect x="396" y="666" width="458" height="24" rx="4" fill="#0D0F14" stroke="#F5B041" stroke-width="1.5" opacity="0.55"/>
          <!-- Sanctum Archway -->
          <path d="M532 652 L532 586 Q560 554 588 586 L588 652 Z" fill="#0D0F14" stroke="#F5B041" stroke-width="3"/>
          <!-- Jagamohana Archway -->
          <path d="M744 652 L744 598 Q764 574 784 598 L784 652 Z" fill="#0D0F14" stroke="#E05252" stroke-width="2.5"/>
        </g>

        <!-- Right-side Subtle Ruler / Blueprint Tick -->
        <text x="560" y="758" text-anchor="middle" fill="#9CA3AF" font-family="Consolas, monospace" font-size="20" letter-spacing="0.16em">KALINGA DEULA • TWO-STAGE BUILD</text>
      </svg>
    </div>

    <!-- 4. Dashed Leader Lines & Callout Pills -->
    <svg id="leader-svg" class="leader-layer" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M270 288 L430 430" stroke="#E05252" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="430" cy="430" r="8" fill="#E05252"/>
      <path d="M815 288 L646 392" stroke="#F5B041" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="646" cy="392" r="8" fill="#F5B041"/>
    </svg>
    <div class="callout-layer">
      <div class="callout-pill coral" style="left: 48px; top: 214px; background: rgba(22,27,38,0.92);">OPSC PRELIMS TRAP</div>
      <div class="callout-pill gold" style="right: 48px; top: 214px; background: rgba(22,27,38,0.92);">1112 → 1230 CE</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      Sirf <span class="hl-coral">Anangabhima Deva</span> yaad hai?<br/>To Prelims mein <span class="hl-gold">1 mark gaya!</span>
    </div>

    <!-- 5. Side-by-Side Comparison Card Preview -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card left">
        <span class="compare-badge">WHO STARTED • ~1112 CE</span>
        <div class="compare-title">Chodaganga Deva</div>
        <div class="compare-desc">Eastern Ganga dynasty foundation</div>
      </div>
      <div class="compare-card preview-card right">
        <span class="compare-badge">WHO COMPLETED • ~1230 CE</span>
        <div class="compare-title">Anangabhima Deva III</div>
        <div class="compare-desc">Finished, consecrated &amp; Rauta</div>
      </div>
    </div>

    <!-- 6. Dotted Progress Bar -->
    <div class="dot-progress-wrap">
      <div class="dot-progress">${buildDotProgress(27, 2, 2)}</div>
    </div>

    <!-- 7. Roman Hinglish Bottom Captions -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word done">Agar</span>
        <span class="word done">aapko</span>
        <span class="word done">sirf</span>
        <span class="word active">Anangabhima</span>
        <span class="word">Deva</span>
        <span class="word">yaad</span>
        <span class="word">hai,</span>
        <span class="word">to</span>
        <span class="word">OPSC</span>
        <span class="word">Prelims</span>
        <span class="word">mein</span>
        <span class="word">1</span>
        <span class="word">mark</span>
        <span class="word">gaya.</span>
      </div>
    </div>

    <!-- Palette Swatch Strip (Step A Review Only) -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0D0F14"}"><span class="lbl">bg</span>${p.bg || "#0D0F14"}</div>
      <div class="sw-chip" style="background:${p.surface || "#161B26"}"><span class="lbl">surface</span>${p.surface || "#161B26"}</div>
      <div class="sw-chip light-txt" style="background:${p.primary || "#F5B041"}"><span class="lbl">primary</span>${p.primary || "#F5B041"}</div>
      <div class="sw-chip" style="background:${p.secondary || "#E05252"}"><span class="lbl">secondary</span>${p.secondary || "#E05252"}</div>
      <div class="sw-chip light-txt" style="background:${p.text || "#F4F4F5"}"><span class="lbl">text</span>${p.text || "#F4F4F5"}</div>
      <div class="sw-chip light-txt" style="background:${p.muted || "#9CA3AF"}"><span class="lbl">muted</span>${p.muted || "#9CA3AF"}</div>
    </div>
  </div>
</body>
</html>`;

  const buildSeededForestStars = (seed, count = 46) => {
    let s = seed >>> 0;
    const rand = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    let out = "";
    for (let i = 0; i < count; i++) {
      const x = (rand() * 100).toFixed(2);
      const y = (rand() * 100).toFixed(2);
      const size = (2.0 + rand() * 4.0).toFixed(1);
      const op = (0.18 + rand() * 0.56).toFixed(2);
      const color = i % 4 === 0 ? "#2DD4BF" : i % 6 === 0 ? "#F59E0B" : "#F1F5F9";
      out += `<div class="star-dot" style="left:${x}%;top:${y}%;width:${size}px;height:${size}px;opacity:${op};background:${color};box-shadow:0 0 ${(size * 2.6).toFixed(1)}px ${color};"></div>`;
    }
    return out;
  };

  const puri02TribalOriginsHtml = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=${WIDTH}, height=${HEIGHT}" />
  <title>v2 Preview — ${escapeHtml(topic)}</title>
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-02-tribal-origins */
    :root {
      --ground: ${p.bg || "#0B1215"};
      --ground-inner: #102026;
      --surface: ${p.surface || "#132024"};
      --surface-hi: #1B2E34;
      --border: rgba(45, 212, 191, 0.34);

      --ink: ${p.text || "#F1F5F9"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #070C0E;

      --cyan: ${p.primary || "#2DD4BF"};
      --coral: #FB923C;
      --gold: ${p.secondary || "#F59E0B"};
      --mint: ${p.primary || "#2DD4BF"};
      --glow-warm: rgba(45, 212, 191, 0.22);
      --glow-warm-soft: rgba(245, 158, 11, 0.11);
      --glow-cool: rgba(45, 212, 191, 0.14);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(19, 32, 36, 0.94);
      border: 2.5px solid rgba(45, 212, 191, 0.68);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.5), 0 0 30px rgba(45, 212, 191, 0.18);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.12em;
      padding: 18px 40px;
    }
    .topic-pill::before {
      background: var(--mint);
      box-shadow: 0 0 18px rgba(45, 212, 191, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 34px;
      font-weight: 800;
      padding: 16px 28px;
      background: rgba(19, 32, 36, 0.94);
    }
    .callout-pill.mint {
      border-color: rgba(45, 212, 191, 0.78);
      color: #2DD4BF;
      box-shadow: 0 12px 28px rgba(0,0,0,0.45), 0 0 22px rgba(45,212,191,0.18);
    }
    .callout-pill.gold {
      border-color: rgba(245, 158, 11, 0.78);
      color: #F59E0B;
      box-shadow: 0 12px 28px rgba(0,0,0,0.45), 0 0 22px rgba(245,158,11,0.18);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 44px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.2;
    }
    .hook-headline .hl-teal { color: var(--mint); }
    .hook-headline .hl-amber { color: var(--gold); }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1198px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }
    .compare-card.preview-card {
      background: rgba(19, 32, 36, 0.94);
      padding: 24px 26px;
      min-height: 0;
      height: auto;
      border-radius: 28px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.48);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.left { border-color: rgba(45, 212, 191, 0.72); }
    .compare-card.right { border-color: rgba(245, 158, 11, 0.72); }
    .compare-card.left .compare-badge { background: rgba(45, 212, 191, 0.16); color: #2DD4BF; font-size: 24px; padding: 8px 16px; }
    .compare-card.right .compare-badge { background: rgba(245, 158, 11, 0.16); color: #F59E0B; font-size: 24px; padding: 8px 16px; }
    .compare-title { font-size: 38px; margin-top: 12px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 28px; margin-top: 8px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 196px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 62px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
    }
    .caption-v2 .word.active {
      color: #FACC15;
      text-shadow: 0 0 26px rgba(250, 204, 21, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(241, 245, 249, 0.2);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 8px 12px;
      font-family: var(--font-mono);
      font-size: 17px;
      font-weight: 700;
      color: var(--ink);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
    }
    .sw-chip span.lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      opacity: 0.82;
    }
    .sw-chip.light-txt { color: #0B1215; text-shadow: none; }
  </style>
</head>
<body>
  <div class="stage" data-scene="1" data-hero-mode="svg">
    <!-- 1. Ambient Background Layer -->
    <div class="sky"></div>
    <div class="starfield">${buildSeededForestStars(2026, 48)}</div>
    <div class="ambient-halo"></div>
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="rings-spin">
        <circle cx="540" cy="610" r="405" stroke="#2DD4BF" stroke-width="1.6" stroke-dasharray="10 16" opacity="0.34"/>
        <circle cx="540" cy="610" r="320" stroke="#F1F5F9" stroke-width="1.2" opacity="0.16"/>
        <circle cx="540" cy="610" r="485" stroke="#F59E0B" stroke-width="1.3" stroke-dasharray="6 18" opacity="0.24"/>
      </g>
    </svg>
    <div class="vignette"></div>

    <!-- 2. Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <span class="topic-pill">OPSC CULTURE</span>
    </div>

    <!-- 3. SVG Hero: 6-Tradition Concentric Venn Syncretism Diagram -->
    <div class="hero-stage">
      <svg class="hero-svg hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="coreTealGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.48"/>
            <stop offset="55%" stop-color="#F59E0B" stop-opacity="0.16"/>
            <stop offset="100%" stop-color="#0B1215" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="centerDisc" cx="45%" cy="40%" r="60%">
            <stop offset="0%" stop-color="#1D333A"/>
            <stop offset="100%" stop-color="#0B1215"/>
          </radialGradient>
          <filter id="tealGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="10" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- Ambient Core Halo -->
        <circle cx="540" cy="440" r="375" fill="url(#coreTealGlow)"/>

        <!-- 6 Overlapping Syncretism Venn Circles (Centered around 540, 440) -->
        <!-- 1. Tribal (Top) -->
        <circle cx="540" cy="242" r="146" fill="#2DD4BF" fill-opacity="0.12" stroke="#2DD4BF" stroke-width="3.2"/>
        <!-- 2. Vaishnava (Top Right) -->
        <circle cx="712" cy="340" r="146" fill="#38BDF8" fill-opacity="0.10" stroke="#38BDF8" stroke-width="2.8"/>
        <!-- 3. Shaiva (Bottom Right) -->
        <circle cx="712" cy="540" r="146" fill="#94A3B8" fill-opacity="0.10" stroke="#94A3B8" stroke-width="2.8"/>
        <!-- 4. Shakta (Bottom) -->
        <circle cx="540" cy="638" r="146" fill="#F59E0B" fill-opacity="0.12" stroke="#F59E0B" stroke-width="3"/>
        <!-- 5. Buddhist (Bottom Left) -->
        <circle cx="368" cy="540" r="146" fill="#FB923C" fill-opacity="0.10" stroke="#FB923C" stroke-width="2.8"/>
        <!-- 6. Jain (Top Left) -->
        <circle cx="368" cy="340" r="146" fill="#F1F5F9" fill-opacity="0.08" stroke="#F1F5F9" stroke-width="2.6" stroke-dasharray="9 7"/>

        <!-- Outer Orbit Labels (Centered cleanly inside each Venn ring) -->
        <g font-family="Segoe UI, Arial, sans-serif" font-weight="800" text-anchor="middle">
          <text x="540" y="198" fill="#2DD4BF" font-size="30" letter-spacing="0.08em">TRIBAL</text>
          <text x="540" y="230" fill="#CBD5E1" font-size="22">Savara • Nilamadhaba</text>

          <text x="748" y="314" fill="#38BDF8" font-size="27" letter-spacing="0.05em">VAISHNAVA</text>
          <text x="748" y="346" fill="#CBD5E1" font-size="21">Gita Govinda</text>

          <text x="748" y="556" fill="#F1F5F9" font-size="28" letter-spacing="0.05em">SHAIVA</text>
          <text x="748" y="588" fill="#CBD5E1" font-size="21">Sankarshana</text>

          <text x="540" y="676" fill="#F59E0B" font-size="30" letter-spacing="0.08em">SHAKTA</text>
          <text x="540" y="708" fill="#CBD5E1" font-size="22">Vimala Peetha</text>

          <text x="332" y="556" fill="#FB923C" font-size="27" letter-spacing="0.05em">BUDDHIST</text>
          <text x="332" y="588" fill="#CBD5E1" font-size="21">Triratna</text>

          <text x="332" y="314" fill="#F1F5F9" font-size="28" letter-spacing="0.06em">JAIN</text>
          <text x="332" y="346" fill="#CBD5E1" font-size="21">Kaivalya</text>
        </g>

        <!-- Central Sanctum Core -->
        <g filter="url(#tealGlow)">
          <circle cx="540" cy="440" r="138" fill="url(#centerDisc)" stroke="#2DD4BF" stroke-width="5"/>
          <circle cx="540" cy="440" r="122" fill="none" stroke="#F59E0B" stroke-width="2.5" stroke-dasharray="7 7" opacity="0.88"/>
        </g>

        <!-- Iconic Stylized Jagannath Motif (Minimal Flat-Vector) -->
        <g>
          <!-- Head Base -->
          <rect x="492" y="376" width="96" height="68" rx="22" fill="#0B1215" stroke="#2DD4BF" stroke-width="3"/>
          <!-- Iconic Round Eyes -->
          <circle cx="517" cy="406" r="15" fill="#F1F5F9"/>
          <circle cx="517" cy="406" r="7.5" fill="#0B1215"/>
          <circle cx="563" cy="406" r="15" fill="#F1F5F9"/>
          <circle cx="563" cy="406" r="7.5" fill="#0B1215"/>
          <!-- Sacred Tilak / Crescent -->
          <path d="M532 382 L540 400 L548 382" stroke="#F59E0B" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- Sacred Smile -->
          <path d="M519 428 Q540 442 561 428" stroke="#F59E0B" stroke-width="5" stroke-linecap="round"/>
        </g>

        <!-- Center Label (Comfortably inside inner dashed ring) -->
        <text x="540" y="482" text-anchor="middle" fill="#F1F5F9" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" letter-spacing="0.08em">JAGANNATH</text>
        <text x="540" y="510" text-anchor="middle" fill="#2DD4BF" font-family="Consolas, monospace" font-size="20" font-weight="700" letter-spacing="0.14em">SYNCRETISM</text>

        <!-- Bottom Caption Subtitle -->
        <text x="540" y="830" text-anchor="middle" fill="#94A3B8" font-family="Consolas, monospace" font-size="24" letter-spacing="0.12em">6 TRADITIONS • 1 SANCTUM • ODISHA</text>
      </svg>
    </div>

    <!-- 4. Non-Crossing Dashed Leader Lines & Callout Pills -->
    <svg id="leader-svg" class="leader-layer" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M236 286 L432 316" stroke="#2DD4BF" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="432" cy="316" r="8" fill="#2DD4BF"/>
      <path d="M844 286 L648 316" stroke="#F59E0B" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="648" cy="316" r="8" fill="#F59E0B"/>
    </svg>
    <div class="callout-layer">
      <div class="callout-pill mint" style="left: 44px; top: 212px;">TRIBAL ROOTS</div>
      <div class="callout-pill gold" style="right: 44px; top: 212px;">6 TRADITIONS</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      Puri ka sabse purana link kisi <span class="hl-amber">raja</span> se nahi,<br/>Odisha ki <span class="hl-teal">Savara tribe</span> se hai!
    </div>

    <!-- 5. Side-by-Side Comparison Card Preview -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card left">
        <span class="compare-badge">TRIBAL ROOTS</span>
        <div class="compare-title">Savara • Wood</div>
        <div class="compare-desc">Nilamadhaba &amp; Daitapati continuity</div>
      </div>
      <div class="compare-card preview-card right">
        <span class="compare-badge">CLASSICAL</span>
        <div class="compare-title">6-Tradition Fusion</div>
        <div class="compare-desc">Vaishnava, Shaiva, Shakta, Jain</div>
      </div>
    </div>

    <!-- 6. Roman Hinglish Bottom Captions (NO .dot-progress bar, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word done">Puri</span>
        <span class="word done">ke</span>
        <span class="word done">Lord</span>
        <span class="word active">Jagannath</span>
        <span class="word">ka</span>
        <span class="word">purana</span>
        <span class="word">link</span>
        <span class="word">tribe</span>
        <span class="word">se</span>
        <span class="word">hai?</span>
      </div>
    </div>

    <!-- Palette Swatch Strip (Step A Review Only) -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0B1215"}"><span class="lbl">bg</span>${p.bg || "#0B1215"}</div>
      <div class="sw-chip" style="background:${p.surface || "#132024"}"><span class="lbl">surface</span>${p.surface || "#132024"}</div>
      <div class="sw-chip light-txt" style="background:${p.primary || "#2DD4BF"}"><span class="lbl">primary</span>${p.primary || "#2DD4BF"}</div>
      <div class="sw-chip light-txt" style="background:${p.secondary || "#F59E0B"}"><span class="lbl">secondary</span>${p.secondary || "#F59E0B"}</div>
      <div class="sw-chip light-txt" style="background:${p.text || "#F1F5F9"}"><span class="lbl">text</span>${p.text || "#F1F5F9"}</div>
      <div class="sw-chip light-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri03ShankaracharyaHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-03-shankaracharya */
    :root {
      --ground: ${p.bg || "#0E0B16"};
      --ground-inner: #161029;
      --surface: ${p.surface || "#191428"};
      --surface-hi: #241D38;
      --border: rgba(255, 140, 66, 0.34);

      --ink: ${p.text || "#F8FAFC"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #08060D;

      --cyan: ${p.secondary || "#38BDF8"};
      --coral: ${p.primary || "#FF8C42"};
      --gold: ${p.primary || "#FF8C42"};
      --mint: ${p.secondary || "#38BDF8"};
      --glow-warm: rgba(255, 140, 66, 0.24);
      --glow-warm-soft: rgba(56, 189, 248, 0.12);
      --glow-cool: rgba(56, 189, 248, 0.16);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(25, 20, 40, 0.94);
      border: 2.5px solid rgba(255, 140, 66, 0.72);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55), 0 0 30px rgba(255, 140, 66, 0.2);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.12em;
      padding: 18px 40px;
    }
    .topic-pill::before {
      background: var(--coral);
      box-shadow: 0 0 18px rgba(255, 140, 66, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 34px;
      font-weight: 800;
      padding: 16px 28px;
      background: rgba(25, 20, 40, 0.94);
    }
    .callout-pill.cyan {
      border-color: rgba(56, 189, 248, 0.78);
      color: #38BDF8;
      box-shadow: 0 12px 28px rgba(0,0,0,0.48), 0 0 22px rgba(56,189,248,0.2);
    }
    .callout-pill.coral {
      border-color: rgba(255, 140, 66, 0.82);
      color: #FF8C42;
      box-shadow: 0 12px 28px rgba(0,0,0,0.48), 0 0 22px rgba(255,140,66,0.22);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-saffron { color: #FF8C42; }
    .hook-headline .hl-sky { color: #38BDF8; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }
    .compare-card.preview-card {
      background: rgba(25, 20, 40, 0.95);
      padding: 24px 26px;
      min-height: 0;
      height: auto;
      border-radius: 28px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.5);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.left { border-color: rgba(255, 140, 66, 0.78); }
    .compare-card.right { border-color: rgba(56, 189, 248, 0.74); }
    .compare-card.left .compare-badge { background: rgba(255, 140, 66, 0.16); color: #FF8C42; font-size: 24px; padding: 8px 16px; }
    .compare-card.right .compare-badge { background: rgba(56, 189, 248, 0.16); color: #38BDF8; font-size: 24px; padding: 8px 16px; }
    .compare-title { font-size: 38px; margin-top: 12px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 27px; margin-top: 8px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 196px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 62px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
    }
    .caption-v2 .word.active {
      color: #FACC15;
      text-shadow: 0 0 26px rgba(250, 204, 21, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(248, 250, 252, 0.2);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 8px 12px;
      font-family: var(--font-mono);
      font-size: 17px;
      font-weight: 700;
      color: var(--ink);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
    }
    .sw-chip span.lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      opacity: 0.82;
    }
    .sw-chip.light-txt { color: #0E0B16; text-shadow: none; }
  </style>
</head>
<body>
  <div class="stage" data-scene="1" data-hero-mode="svg">
    <!-- 1. Ambient Background Layer -->
    <div class="sky"></div>
    <div class="starfield">${buildSeededForestStars(3088, 52)}</div>
    <div class="ambient-halo"></div>
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="rings-spin">
        <circle cx="540" cy="610" r="405" stroke="#FF8C42" stroke-width="1.6" stroke-dasharray="10 16" opacity="0.34"/>
        <circle cx="540" cy="610" r="320" stroke="#F8FAFC" stroke-width="1.2" opacity="0.14"/>
        <circle cx="540" cy="610" r="485" stroke="#38BDF8" stroke-width="1.3" stroke-dasharray="6 18" opacity="0.26"/>
      </g>
    </svg>
    <div class="vignette"></div>

    <!-- 2. Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <span class="topic-pill">OPSC HERITAGE</span>
    </div>

    <!-- 3. SVG Hero: Char Dham Compass Circuit spotlighting Puri East Peetha -->
    <div class="hero-stage">
      <svg class="hero-svg hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="saffronCoreGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FF8C42" stop-opacity="0.46"/>
            <stop offset="52%" stop-color="#38BDF8" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#0E0B16" stop-opacity="0"/>
          </radialGradient>
          <radialGradient id="puriPulseGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#FF8C42" stop-opacity="0.65"/>
            <stop offset="60%" stop-color="#FF8C42" stop-opacity="0.18"/>
            <stop offset="100%" stop-color="#0E0B16" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="indiaMapGrad" x1="360" y1="120" x2="720" y2="730" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#241D38" stop-opacity="0.96"/>
            <stop offset="100%" stop-color="#191428" stop-opacity="0.94"/>
          </linearGradient>
          <filter id="saffronGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="11" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
          <filter id="skyGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="7" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- Ambient Core Halo -->
        <circle cx="540" cy="430" r="370" fill="url(#saffronCoreGlow)"/>

        <!-- Compass Rose Crosshair -->
        <line x1="540" y1="92" x2="540" y2="762" stroke="#38BDF8" stroke-width="1.6" stroke-dasharray="6 10" opacity="0.28"/>
        <line x1="170" y1="430" x2="910" y2="430" stroke="#38BDF8" stroke-width="1.6" stroke-dasharray="6 10" opacity="0.28"/>

        <!-- Outer Sacred Circuit Ring -->
        <circle cx="540" cy="430" r="292" stroke="#38BDF8" stroke-width="2" stroke-dasharray="10 12" opacity="0.38"/>

        <!-- Stylized India Map Silhouette (Flat-Vector Geometric) -->
        <path d="M510 128 L552 134 L574 166 L568 198 L608 228 L646 254 L688 264 L728 286 L712 318 L678 332 L666 364 L688 386 L678 424 L652 464 L622 508 L592 562 L566 626 L546 692 L528 708 L508 662 L482 596 L458 532 L432 478 L412 432 L364 422 L338 388 L356 356 L392 344 L378 310 L408 272 L446 242 L478 206 L468 168 L488 140 Z"
              fill="url(#indiaMapGrad)" stroke="#94A3B8" stroke-width="3.2" stroke-linejoin="round" opacity="0.92"/>

        <!-- Char Dham Sacred Circuit Connecting Arcs (Badrinath - Dwarka - Rameswaram - Puri) -->
        <path d="M522 184 Q422 252 386 382" stroke="#38BDF8" stroke-width="3.5" stroke-dasharray="9 9" fill="none" opacity="0.8"/>
        <path d="M386 382 Q418 552 536 680" stroke="#38BDF8" stroke-width="3.5" stroke-dasharray="9 9" fill="none" opacity="0.8"/>
        <path d="M536 680 Q636 588 656 446" stroke="#FF8C42" stroke-width="4" stroke-dasharray="9 9" fill="none" opacity="0.95"/>
        <path d="M656 446 Q622 292 522 184" stroke="#FF8C42" stroke-width="4" stroke-dasharray="9 9" fill="none" opacity="0.95"/>

        <!-- Highlight Pulse Behind Puri (East Peetha) -->
        <circle cx="656" cy="446" r="108" fill="url(#puriPulseGlow)"/>
        <circle cx="656" cy="446" r="66" stroke="#FF8C42" stroke-width="2.5" stroke-dasharray="6 8" opacity="0.85"/>

        <!-- Node 1: North — Badrinath -->
        <g filter="url(#skyGlow)">
          <circle cx="522" cy="184" r="16" fill="#0E0B16" stroke="#38BDF8" stroke-width="4.5"/>
          <circle cx="522" cy="184" r="6.5" fill="#38BDF8"/>
        </g>
        <g font-family="Segoe UI, Arial, sans-serif" font-weight="800" text-anchor="middle">
          <text x="522" y="136" fill="#F8FAFC" font-size="28">BADRINATH</text>
          <text x="522" y="160" fill="#38BDF8" font-size="20" letter-spacing="0.1em">NORTH • UTTARA</text>
        </g>

        <!-- Node 2: West — Dwarka -->
        <g filter="url(#skyGlow)">
          <circle cx="386" cy="382" r="16" fill="#0E0B16" stroke="#38BDF8" stroke-width="4.5"/>
          <circle cx="386" cy="382" r="6.5" fill="#38BDF8"/>
        </g>
        <g font-family="Segoe UI, Arial, sans-serif" font-weight="800" text-anchor="end">
          <text x="348" y="378" fill="#F8FAFC" font-size="28">DWARKA</text>
          <text x="348" y="406" fill="#38BDF8" font-size="20" letter-spacing="0.08em">WEST • PASCHIMA</text>
        </g>

        <!-- Node 3: South — Rameswaram -->
        <g filter="url(#skyGlow)">
          <circle cx="536" cy="680" r="16" fill="#0E0B16" stroke="#38BDF8" stroke-width="4.5"/>
          <circle cx="536" cy="680" r="6.5" fill="#38BDF8"/>
        </g>
        <g font-family="Segoe UI, Arial, sans-serif" font-weight="800" text-anchor="middle">
          <text x="536" y="732" fill="#F8FAFC" font-size="28">RAMESWARAM</text>
          <text x="536" y="758" fill="#38BDF8" font-size="20" letter-spacing="0.1em">SOUTH • DAKSHINA</text>
        </g>

        <!-- Node 4 (HERO SPOTLIGHT): East — Puri / Govardhana Matha -->
        <g filter="url(#saffronGlow)">
          <circle cx="656" cy="446" r="28" fill="#FF8C42" stroke="#F8FAFC" stroke-width="4"/>
          <!-- Minimalist Temple Spire Inside Node -->
          <path d="M645 456 L656 432 L667 456 Z" fill="#0E0B16"/>
          <rect x="653" y="427" width="6" height="6" rx="1" fill="#F8FAFC"/>
        </g>
        <g font-family="Segoe UI, Arial, sans-serif" font-weight="800" text-anchor="start">
          <text x="706" y="426" fill="#FF8C42" font-size="34" letter-spacing="0.04em">PURI (EAST)</text>
          <text x="706" y="458" fill="#F8FAFC" font-size="24">Govardhana Matha</text>
          <text x="706" y="486" fill="#94A3B8" font-size="19" letter-spacing="0.05em">8TH C. CE • RIGVEDA</text>
        </g>

        <!-- Center Subtle Emblem -->
        <g opacity="0.92" font-family="Consolas, monospace" text-anchor="middle">
          <text x="526" y="438" fill="#FF8C42" font-size="21" font-weight="700" letter-spacing="0.16em">ADVAITA</text>
          <text x="526" y="464" fill="#F8FAFC" font-size="18" letter-spacing="0.14em">UNITY</text>
        </g>

        <!-- Bottom Caption Subtitle -->
        <text x="540" y="832" text-anchor="middle" fill="#94A3B8" font-family="Consolas, monospace" font-size="24" letter-spacing="0.12em">PURVA AMNAYA PEETHA • ADI SHANKARACHARYA</text>
      </svg>
    </div>

    <!-- 4. Non-Crossing Dashed Leader Lines & Callout Pills -->
    <svg id="leader-svg" class="leader-layer" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M210 286 L342 406" stroke="#38BDF8" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="342" cy="406" r="8" fill="#38BDF8"/>
      <path d="M844 286 L678 594" stroke="#FF8C42" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="678" cy="594" r="8" fill="#FF8C42"/>
    </svg>
    <div class="callout-layer">
      <div class="callout-pill cyan" style="left: 44px; top: 212px;">CHAR DHAM</div>
      <div class="callout-pill coral" style="right: 44px; top: 212px;">EAST PEETHA</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      Sirf <span class="hl-saffron">Puri</span> hi bana Adi Shankaracharya ka<br/><span class="hl-sky">East Peetha</span> — Purva Amnaya!
    </div>

    <!-- 5. Side-by-Side Comparison Card Preview -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card left">
        <span class="compare-badge">PURVA AMNAYA</span>
        <div class="compare-title">Govardhana Matha</div>
        <div class="compare-desc">Rigveda • Prajnanam Brahma</div>
      </div>
      <div class="compare-card preview-card right">
        <span class="compare-badge">CHAR DHAM</span>
        <div class="compare-title">4 Sacred Seats</div>
        <div class="compare-desc">Badrinath, Dwarka, Puri, South</div>
      </div>
    </div>

    <!-- 6. Roman Hinglish Bottom Captions (NO .dot-progress bar, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word done">Sirf</span>
        <span class="word active">Puri</span>
        <span class="word">ko</span>
        <span class="word">East</span>
        <span class="word">Peetha</span>
        <span class="word">kyun</span>
        <span class="word">chuna?</span>
      </div>
    </div>

    <!-- Palette Swatch Strip (Step A Review Only) -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0E0B16"}"><span class="lbl">bg</span>${p.bg || "#0E0B16"}</div>
      <div class="sw-chip" style="background:${p.surface || "#191428"}"><span class="lbl">surface</span>${p.surface || "#191428"}</div>
      <div class="sw-chip light-txt" style="background:${p.primary || "#FF8C42"}"><span class="lbl">primary</span>${p.primary || "#FF8C42"}</div>
      <div class="sw-chip light-txt" style="background:${p.secondary || "#38BDF8"}"><span class="lbl">secondary</span>${p.secondary || "#38BDF8"}</div>
      <div class="sw-chip light-txt" style="background:${p.text || "#F8FAFC"}"><span class="lbl">text</span>${p.text || "#F8FAFC"}</div>
      <div class="sw-chip light-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri04ArchitectureHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-04-architecture */
    :root {
      --ground: ${p.bg || "#120E0C"};
      --ground-inner: #211814;
      --surface: ${p.surface || "#1F1815"};
      --surface-hi: #2B221D;
      --border: rgba(224, 122, 95, 0.36);

      --ink: ${p.text || "#F8F5F2"};
      --muted: ${p.muted || "#A89F91"};
      --deep-ink: #0C0907;

      --cyan: ${p.secondary || "#F2CC8F"};
      --coral: ${p.primary || "#E07A5F"};
      --gold: ${p.secondary || "#F2CC8F"};
      --mint: ${p.secondary || "#F2CC8F"};
      --glow-warm: rgba(224, 122, 95, 0.25);
      --glow-warm-soft: rgba(242, 204, 143, 0.14);
      --glow-cool: rgba(242, 204, 143, 0.12);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(31, 24, 21, 0.94);
      border: 2.5px solid rgba(224, 122, 95, 0.72);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.58), 0 0 30px rgba(224, 122, 95, 0.22);
      color: var(--ink);
      font-size: 44px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 40px;
    }
    .topic-pill::before {
      background: var(--coral);
      box-shadow: 0 0 18px rgba(224, 122, 95, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(31, 24, 21, 0.95);
    }
    .callout-pill.gold {
      border-color: rgba(242, 204, 143, 0.8);
      color: #F2CC8F;
      box-shadow: 0 12px 28px rgba(0,0,0,0.5), 0 0 22px rgba(242,204,143,0.18);
    }
    .callout-pill.coral {
      border-color: rgba(224, 122, 95, 0.85);
      color: #E07A5F;
      box-shadow: 0 12px 28px rgba(0,0,0,0.5), 0 0 22px rgba(224,122,95,0.22);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-coral { color: #E07A5F; }
    .hook-headline .hl-gold { color: #F2CC8F; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }
    .compare-card.preview-card {
      background: rgba(31, 24, 21, 0.95);
      padding: 24px 26px;
      min-height: 0;
      height: auto;
      border-radius: 28px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0,0,0,0.52);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.left { border-color: rgba(224, 122, 95, 0.78); }
    .compare-card.right { border-color: rgba(242, 204, 143, 0.74); }
    .compare-card.left .compare-badge { background: rgba(224, 122, 95, 0.16); color: #E07A5F; font-size: 23px; padding: 8px 16px; }
    .compare-card.right .compare-badge { background: rgba(242, 204, 143, 0.15); color: #F2CC8F; font-size: 23px; padding: 8px 16px; }
    .compare-title { font-size: 38px; margin-top: 12px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 27px; margin-top: 8px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 196px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 62px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
    }
    .caption-v2 .word.active {
      color: #FACC15;
      text-shadow: 0 0 26px rgba(250, 204, 21, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(248, 245, 242, 0.22);
      display: flex;
      flex-direction: column;
      justify-content: flex-end;
      padding: 8px 12px;
      font-family: var(--font-mono);
      font-size: 17px;
      font-weight: 700;
      color: var(--ink);
      text-shadow: 0 1px 4px rgba(0, 0, 0, 0.85);
    }
    .sw-chip span.lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      opacity: 0.82;
    }
    .sw-chip.light-txt { color: #120E0C; text-shadow: none; }
  </style>
</head>
<body>
  <div class="stage" data-scene="1" data-hero-mode="svg">
    <!-- 1. Ambient Background Layer -->
    <div class="sky"></div>
    <div class="starfield">${buildSeededForestStars(4096, 52)}</div>
    <div class="ambient-halo"></div>
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <g class="rings-spin">
        <circle cx="540" cy="610" r="405" stroke="#E07A5F" stroke-width="1.6" stroke-dasharray="10 16" opacity="0.34"/>
        <circle cx="540" cy="610" r="315" stroke="#F8F5F2" stroke-width="1.2" opacity="0.14"/>
        <circle cx="540" cy="610" r="485" stroke="#F2CC8F" stroke-width="1.3" stroke-dasharray="6 18" opacity="0.26"/>
      </g>
    </svg>
    <div class="vignette"></div>

    <!-- 2. Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <span class="topic-pill">OPSC ARCHITECTURE</span>
    </div>

    <!-- 3. SVG Hero: Kalinga Rekha Deula Elevation with 214 FT Scale -->
    <div class="hero-stage">
      <svg class="hero-svg hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="templeGlow" cx="50%" cy="48%" r="50%">
            <stop offset="0%" stop-color="#E07A5F" stop-opacity="0.42"/>
            <stop offset="50%" stop-color="#F2CC8F" stop-opacity="0.14"/>
            <stop offset="100%" stop-color="#120E0C" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="stoneBody" x1="0" y1="150" x2="0" y2="750" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#E07A5F"/>
            <stop offset="48%" stop-color="#8C4838"/>
            <stop offset="100%" stop-color="#3D261F"/>
          </linearGradient>
          <linearGradient id="stoneHighlight" x1="0" y1="150" x2="0" y2="750" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#F2CC8F" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#C88D55" stop-opacity="0.45"/>
          </linearGradient>
          <filter id="chakraGlow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="8" result="blur"/>
            <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
          </filter>
        </defs>

        <!-- Radial Halo -->
        <circle cx="540" cy="445" r="370" fill="url(#templeGlow)"/>

        <!-- Subtle Architectural Blueprint Grid -->
        <g opacity="0.16" stroke="#F2CC8F" stroke-width="1">
          <line x1="150" y1="746" x2="930" y2="746"/>
          <line x1="210" y1="585" x2="870" y2="585" stroke-dasharray="6 10"/>
          <line x1="210" y1="305" x2="870" y2="305" stroke-dasharray="6 10"/>
        </g>

        <!-- Vertical 214 FT Ruler (Left Side) -->
        <g opacity="0.9">
          <line x1="264" y1="168" x2="264" y2="746" stroke="#F2CC8F" stroke-width="3" stroke-dasharray="8 8"/>
          <line x1="246" y1="168" x2="282" y2="168" stroke="#F2CC8F" stroke-width="3.5"/>
          <line x1="246" y1="746" x2="282" y2="746" stroke="#F2CC8F" stroke-width="3.5"/>
          <!-- Intermediate tick marks -->
          <line x1="254" y1="305" x2="274" y2="305" stroke="#F2CC8F" stroke-width="2.5"/>
          <line x1="254" y1="585" x2="274" y2="585" stroke="#F2CC8F" stroke-width="2.5"/>
          <rect x="196" y="420" width="136" height="54" rx="14" fill="#1F1815" stroke="#F2CC8F" stroke-width="2.5"/>
          <text x="264" y="456" text-anchor="middle" fill="#F2CC8F" font-family="Consolas, monospace" font-size="28" font-weight="800">214 FT</text>
        </g>

        <!-- Ground Platform / Plinth (Pista) -->
        <rect x="332" y="724" width="468" height="22" rx="6" fill="#2B221D" stroke="#F2CC8F" stroke-width="2.2"/>
        <rect x="304" y="746" width="524" height="16" rx="5" fill="#1F1815" stroke="#A89F91" stroke-width="1.6"/>

        <!-- PIDHA DEULA (Jagamohana - Secondary Hall on Right) -->
        <g opacity="0.88">
          <rect x="652" y="618" width="128" height="106" rx="4" fill="#2B221D" stroke="#F2CC8F" stroke-width="2.2"/>
          <!-- Stepped Pyramidal Roof (Pidha) -->
          <polygon points="638,618 794,618 776,584 656,584" fill="#5D352A" stroke="#F2CC8F" stroke-width="2"/>
          <polygon points="656,584 776,584 760,554 672,554" fill="#734031" stroke="#F2CC8F" stroke-width="2"/>
          <polygon points="672,554 760,554 744,526 688,526" fill="#8C4838" stroke="#F2CC8F" stroke-width="2"/>
          <polygon points="688,526 744,526 730,502 702,502" fill="#A65542" stroke="#F2CC8F" stroke-width="2"/>
          <!-- Small Kalasa -->
          <ellipse cx="716" cy="494" rx="14" ry="7" fill="#F2CC8F"/>
          <circle cx="716" cy="482" r="6" fill="#E07A5F"/>
          <!-- Arch Entrance -->
          <path d="M698 724 L698 672 Q716 656 734 672 L734 724 Z" fill="#120E0C" stroke="#F2CC8F" stroke-width="1.8"/>
        </g>

        <!-- REKHA DEULA (Main Vimana Sanctum - Hero) -->
        <g>
          <!-- Bada (Lower Wall Base) -->
          <rect x="412" y="585" width="232" height="139" rx="6" fill="#3D261F" stroke="#F2CC8F" stroke-width="2.8"/>
          <!-- Pancharatha vertical pilasters on Bada -->
          <rect x="436" y="585" width="26" height="139" fill="#5D352A" stroke="#E07A5F" stroke-width="1.5"/>
          <rect x="478" y="585" width="28" height="139" fill="#734031" stroke="#F2CC8F" stroke-width="1.5"/>
          <rect x="518" y="585" width="22" height="139" fill="#8C4838" stroke="#F2CC8F" stroke-width="1.5"/>
          <rect x="554" y="585" width="28" height="139" fill="#734031" stroke="#F2CC8F" stroke-width="1.5"/>
          <rect x="598" y="585" width="26" height="139" fill="#5D352A" stroke="#E07A5F" stroke-width="1.5"/>
          <!-- Sanctum Inner Doorway -->
          <path d="M500 724 L500 658 Q528 636 556 658 L556 724 Z" fill="#120E0C" stroke="#F2CC8F" stroke-width="2.4"/>

          <!-- Gandi (Curvilinear Shikhara Tower) -->
          <path d="M412 585 C420 440, 444 330, 474 265 L582 265 C612 330, 636 440, 644 585 Z"
                fill="url(#stoneBody)" stroke="#F2CC8F" stroke-width="3" stroke-linejoin="round"/>

          <!-- Pancharatha Vertical Ribs (Rathas) inside Gandi -->
          <path d="M446 585 C454 445, 470 335, 492 265" stroke="#F2CC8F" stroke-width="2.2" opacity="0.65" fill="none"/>
          <path d="M492 585 C496 445, 504 335, 514 265" stroke="#F2CC8F" stroke-width="2.4" opacity="0.85" fill="none"/>
          <path d="M528 585 L528 265" stroke="#F8F5F2" stroke-width="2.2" opacity="0.45"/>
          <path d="M564 585 C560 445, 552 335, 542 265" stroke="#F2CC8F" stroke-width="2.4" opacity="0.85" fill="none"/>
          <path d="M610 585 C602 445, 586 335, 564 265" stroke="#F2CC8F" stroke-width="2.2" opacity="0.65" fill="none"/>

          <!-- Subtle Horizontal Bhumi Course Lines (Dry Masonry Tiers) -->
          <line x1="422" y1="530" x2="634" y2="530" stroke="#120E0C" stroke-width="2.5" opacity="0.5"/>
          <line x1="431" y1="472" x2="625" y2="472" stroke="#120E0C" stroke-width="2.5" opacity="0.5"/>
          <line x1="444" y1="412" x2="612" y2="412" stroke="#120E0C" stroke-width="2.5" opacity="0.5"/>
          <line x1="458" y1="354" x2="598" y2="354" stroke="#120E0C" stroke-width="2.5" opacity="0.5"/>
          <line x1="468" y1="304" x2="588" y2="304" stroke="#120E0C" stroke-width="2.5" opacity="0.5"/>

          <!-- Mastaka: Beki (Neck), Amalaka (Ribbed Disc), Khapuri (Cap), Kalasa -->
          <rect x="494" y="246" width="68" height="20" rx="4" fill="#5D352A" stroke="#F2CC8F" stroke-width="2.2"/>
          <ellipse cx="528" cy="236" rx="54" ry="15" fill="url(#stoneHighlight)" stroke="#120E0C" stroke-width="2"/>
          <path d="M484 228 Q528 202 572 228 Z" fill="#8C4838" stroke="#F2CC8F" stroke-width="2.2"/>
          <!-- Kalasa -->
          <ellipse cx="528" cy="205" rx="14" ry="10" fill="#F2CC8F" stroke="#120E0C" stroke-width="1.6"/>
          <polygon points="522,196 534,196 528,180" fill="#F2CC8F"/>

          <!-- Nilachakra (Ashtadhatu Wheel) -->
          <g filter="url(#chakraGlow)">
            <circle cx="528" cy="158" r="24" fill="none" stroke="#F2CC8F" stroke-width="4.5"/>
            <circle cx="528" cy="158" r="7" fill="#E07A5F"/>
            <line x1="528" y1="134" x2="528" y2="182" stroke="#F2CC8F" stroke-width="2.5"/>
            <line x1="504" y1="158" x2="552" y2="158" stroke="#F2CC8F" stroke-width="2.5"/>
            <line x1="511" y1="141" x2="545" y2="175" stroke="#F2CC8F" stroke-width="2.2"/>
            <line x1="545" y1="141" x2="511" y2="175" stroke="#F2CC8F" stroke-width="2.2"/>
          </g>

          <!-- Patitapabana Bana (Flowing Sacred Flag) -->
          <path d="M538 134 C576 122, 616 144, 658 130 L610 156 L646 170 C606 164, 572 152, 536 160 Z"
                fill="#E07A5F" stroke="#F2CC8F" stroke-width="2"/>
        </g>

        <!-- Vertical Tier Labels (Right Margin) -->
        <g font-family="Consolas, monospace" font-weight="800" font-size="22" letter-spacing="0.08em">
          <text x="615" y="238" fill="#F2CC8F">MASTAKA</text>
          <text x="652" y="425" fill="#E07A5F">GANDI</text>
          <text x="802" y="666" fill="#F2CC8F">BADA</text>
        </g>

        <!-- Bottom Subtitle -->
        <text x="540" y="832" text-anchor="middle" fill="#A89F91" font-family="Consolas, monospace" font-size="24" letter-spacing="0.12em">KALINGA STYLE • DRY MASONRY • KHONDALITE STONE</text>
      </svg>
    </div>

    <!-- 4. Non-Crossing Dashed Leader Lines & Callout Pills -->
    <svg id="leader-svg" class="leader-layer" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M185 288 L264 343" stroke="#F2CC8F" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="264" cy="343" r="8" fill="#F2CC8F"/>
      <path d="M845 288 L628 602" stroke="#E07A5F" stroke-width="3.5" stroke-dasharray="10 10" stroke-linecap="round"/>
      <circle cx="628" cy="602" r="8" fill="#E07A5F"/>
    </svg>
    <div class="callout-layer">
      <div class="callout-pill gold" style="left: 44px; top: 212px;">214 FT HEIGHT</div>
      <div class="callout-pill coral" style="right: 44px; top: 212px;">0 CEMENT / NAILS</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-gold">214 feet</span> ka vishal temple —<br/>aur <span class="hl-coral">ek bhi cement ya iron nail</span> nahi?
    </div>

    <!-- 5. Side-by-Side Comparison Card Preview -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card left">
        <span class="compare-badge">SANCTUM • VIMANA</span>
        <div class="compare-title">Rekha Deula</div>
        <div class="compare-desc">Curvilinear tower • Main garbhagriha</div>
      </div>
      <div class="compare-card preview-card right">
        <span class="compare-badge">ASSEMBLY HALL</span>
        <div class="compare-title">Pidha Deula</div>
        <div class="compare-desc">Pyramidal roof • Jagamohana</div>
      </div>
    </div>

    <!-- 6. Roman Hinglish Bottom Captions (NO .dot-progress bar, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word done">Height</span>
        <span class="word active">214 feet</span>
        <span class="word">—</span>
        <span class="word">cement</span>
        <span class="word">ya</span>
        <span class="word">nail</span>
        <span class="word">nahi!</span>
      </div>
    </div>

    <!-- Palette Swatch Strip (Step A Review Only) -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#120E0C"}"><span class="lbl">bg</span>${p.bg || "#120E0C"}</div>
      <div class="sw-chip" style="background:${p.surface || "#1F1815"}"><span class="lbl">surface</span>${p.surface || "#1F1815"}</div>
      <div class="sw-chip light-txt" style="background:${p.primary || "#E07A5F"}"><span class="lbl">primary</span>${p.primary || "#E07A5F"}</div>
      <div class="sw-chip light-txt" style="background:${p.secondary || "#F2CC8F"}"><span class="lbl">secondary</span>${p.secondary || "#F2CC8F"}</div>
      <div class="sw-chip light-txt" style="background:${p.text || "#F8F5F2"}"><span class="lbl">text</span>${p.text || "#F8F5F2"}</div>
      <div class="sw-chip light-txt" style="background:${p.muted || "#A89F91"}"><span class="lbl">muted</span>${p.muted || "#A89F91"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri05NabakalebaraHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-05-nabakalebara */
    :root {
      --ground: ${p.bg || "#0D0A14"};
      --ground-inner: #1D1430;
      --surface: ${p.surface || "#1A1326"};
      --surface-hi: #251B37;
      --border: rgba(192, 132, 252, 0.36);

      --ink: ${p.text || "#F8FAFC"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #08060D;

      --cyan: ${p.secondary || "#34D399"};
      --coral: ${p.primary || "#C084FC"};
      --gold: #FACC15;
      --mint: ${p.secondary || "#34D399"};
      --glow-warm: rgba(192, 132, 252, 0.26);
      --glow-warm-soft: rgba(52, 211, 153, 0.14);
      --glow-cool: rgba(52, 211, 153, 0.16);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(26, 19, 38, 0.94);
      border: 2.5px solid rgba(192, 132, 252, 0.72);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6), 0 0 30px rgba(192, 132, 252, 0.24);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--mint);
      box-shadow: 0 0 18px rgba(52, 211, 153, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(26, 19, 38, 0.95);
    }
    .callout-pill.mint {
      border-color: rgba(52, 211, 153, 0.82);
      color: #34D399;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 22px rgba(52, 211, 153, 0.22);
    }
    .callout-pill.coral {
      border-color: rgba(192, 132, 252, 0.85);
      color: #C084FC;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 24px rgba(192, 132, 252, 0.26);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-lavender { color: #C084FC; }
    .hook-headline .hl-emerald { color: #34D399; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 22px;
    }
    .compare-card.preview-card {
      background: rgba(26, 19, 38, 0.95);
      padding: 24px 26px;
      min-height: 0;
      height: auto;
      border-radius: 28px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.left { border-color: rgba(192, 132, 252, 0.78); }
    .compare-card.right { border-color: rgba(52, 211, 153, 0.78); }
    .compare-card.left .compare-badge { background: rgba(192, 132, 252, 0.16); color: #C084FC; font-size: 23px; padding: 8px 16px; }
    .compare-card.right .compare-badge { background: rgba(52, 211, 153, 0.15); color: #34D399; font-size: 23px; padding: 8px 16px; }
    .compare-title { font-size: 38px; margin-top: 12px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 27px; margin-top: 8px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 214px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 58px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
      white-space: normal;
    }
    .caption-v2 .word.active {
      color: #FACC15;
      text-shadow: 0 0 26px rgba(250, 204, 21, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(248, 250, 252, 0.2);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 700;
      color: #F8FAFC;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.78;
      margin-bottom: 2px;
    }
    .sw-chip.dark-txt { color: #0D0A14; }
  </style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="ambient-halo"></div>

    <!-- Concentric Orbital Rings -->
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="395" stroke="rgba(192,132,252,0.22)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="315" stroke="rgba(52,211,153,0.18)" stroke-width="2" />
      <circle cx="540" cy="610" r="235" stroke="rgba(192,132,252,0.16)" stroke-width="1.5" stroke-dasharray="6 10" />
    </svg>

    <!-- Deterministic subtle starfield -->
    <div class="starfield">
      <div class="star-dot" style="left:112px;top:164px;width:5px;height:5px;opacity:0.55"></div>
      <div class="star-dot" style="left:264px;top:248px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:820px;top:198px;width:6px;height:6px;opacity:0.52"></div>
      <div class="star-dot" style="left:940px;top:312px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:142px;top:690px;width:5px;height:5px;opacity:0.48"></div>
      <div class="star-dot" style="left:918px;top:650px;width:5px;height:5px;opacity:0.44"></div>
      <div class="star-dot" style="left:208px;top:880px;width:4px;height:4px;opacity:0.36"></div>
      <div class="star-dot" style="left:868px;top:912px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:410px;top:142px;width:3px;height:3px;opacity:0.45"></div>
      <div class="star-dot" style="left:678px;top:158px;width:3px;height:3px;opacity:0.40"></div>
    </div>

    <div class="vignette"></div>

    <!-- Clean Consistent Top Topic Pill (no SCENE X prefix) -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC RITUALS</div>
    </div>

    <!-- Hero Visual Stage -->
    <div class="hero-stage">
      <svg class="hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="daruAura" cx="50%" cy="46%" r="48%">
            <stop offset="0%" stop-color="#C084FC" stop-opacity="0.48" />
            <stop offset="48%" stop-color="#34D399" stop-opacity="0.22" />
            <stop offset="100%" stop-color="#0D0A14" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="trunkGrad" x1="540" y1="300" x2="540" y2="755" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4A2E66" />
            <stop offset="55%" stop-color="#2D1B42" />
            <stop offset="100%" stop-color="#1A1326" />
          </linearGradient>
          <linearGradient id="leafGrad" x1="390" y1="220" x2="690" y2="480" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#34D399" />
            <stop offset="100%" stop-color="#059669" />
          </linearGradient>
          <radialGradient id="orbCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#F8FAFC" />
            <stop offset="45%" stop-color="#C084FC" />
            <stop offset="100%" stop-color="#7E22CE" stop-opacity="0.1" />
          </radialGradient>
        </defs>

        <!-- Back aura glow -->
        <circle cx="540" cy="435" r="320" fill="url(#daruAura)" />

        <!-- Subtle sacred lotus halo behind Daru Brahma -->
        <g opacity="0.52" stroke="#C084FC" stroke-width="2">
          <ellipse cx="540" cy="430" rx="185" ry="185" stroke-dasharray="8 10" />
          <ellipse cx="540" cy="430" rx="132" ry="132" stroke="#34D399" stroke-opacity="0.6" />
        </g>

        <!-- Sacred Neem Canopy (layered rounded flat-vector clusters) -->
        <g>
          <circle cx="430" cy="340" r="88" fill="#0B3B2E" stroke="#34D399" stroke-width="2.5" stroke-opacity="0.55" />
          <circle cx="650" cy="340" r="88" fill="#0B3B2E" stroke="#34D399" stroke-width="2.5" stroke-opacity="0.55" />
          <circle cx="540" cy="268" r="108" fill="#0F4C3A" stroke="#34D399" stroke-width="3" stroke-opacity="0.8" />
          <circle cx="465" cy="295" r="64" fill="url(#leafGrad)" opacity="0.28" />
          <circle cx="615" cy="295" r="64" fill="url(#leafGrad)" opacity="0.28" />
        </g>

        <!-- Stylized Sacred Neem Trunk / Daru Brahma Pillar -->
        <path d="M465 375 C478 465 480 560 448 730 L632 730 C600 560 602 465 615 375 Z"
              fill="url(#trunkGrad)" stroke="#C084FC" stroke-width="3.5" stroke-linejoin="round" />

        <!-- Sacred glowing trunk markings (Shankha, Chakra, Gada, Padma hint) -->
        <circle cx="540" cy="472" r="34" fill="#1A1326" stroke="#C084FC" stroke-width="3" />
        <circle cx="540" cy="472" r="22" fill="url(#orbCore)" />
        <line x1="540" y1="432" x2="540" y2="512" stroke="#F8FAFC" stroke-width="2" stroke-opacity="0.4" />
        <line x1="500" y1="472" x2="580" y2="472" stroke="#F8FAFC" stroke-width="2" stroke-opacity="0.4" />

        <!-- Roots & sacred altar pedestal -->
        <path d="M352 738 Q540 714 728 738 L748 766 L332 766 Z"
              fill="#1A1326" stroke="#C084FC" stroke-width="2.5" stroke-opacity="0.7" />
        <path d="M398 766 L682 766" stroke="#34D399" stroke-width="4" stroke-linecap="round" stroke-opacity="0.8" />

        <!-- Floating sacred neem leaf sparkles -->
        <path d="M372 478 C392 462 414 472 412 496 C388 504 374 494 372 478 Z" fill="#34D399" opacity="0.85" />
        <path d="M708 492 C688 476 666 486 668 510 C692 518 706 508 708 492 Z" fill="#34D399" opacity="0.85" />

        <!-- Cycle Badge under pedestal -->
        <rect x="424" y="790" width="232" height="50" rx="25" fill="#1A1326" stroke="#C084FC" stroke-width="2" />
        <text x="540" y="823" text-anchor="middle" fill="#F8FAFC" font-size="24" font-weight="800" letter-spacing="2.5">2015 → ~2034</text>

        <!-- Non-crossing dashed leader lines -->
        <polyline points="292,162 342,162 426,274" fill="none" stroke="#34D399" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="426" cy="274" r="6" fill="#34D399" />

        <polyline points="790,174 740,174 632,442" fill="none" stroke="#C084FC" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="632" cy="442" r="6" fill="#C084FC" />
      </svg>

      <!-- Callout Pills -->
      <div class="callout-pill mint" style="left:58px;top:128px;">12–19 YR CYCLE</div>
      <div class="callout-pill coral" style="right:58px;top:140px;">SECRET RITUAL</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-lavender">Nabakalebara</span> &amp; <span class="hl-emerald">Daru Brahma</span><br />
      Sacred Re-embodiment Ritual
    </div>

    <!-- Compare Preview Cards (Old Idols vs New Daru Idols) -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card left">
        <div class="compare-badge">KOILI VAIKUNTHA</div>
        <div class="compare-title">Old Idols</div>
        <div class="compare-desc">Buried inside temple complex</div>
      </div>
      <div class="compare-card preview-card right">
        <div class="compare-badge">GARBHAGRIHA</div>
        <div class="compare-title">New Daru Idols</div>
        <div class="compare-desc">Sacred Neem • Brahma Padartha</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Apna</span> <span class="word active">wooden body</span><br />
        <span class="word">kyun</span> <span class="word">change</span> <span class="word">karte</span> <span class="word">hain?</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0D0A14"}"><span class="lbl">bg</span>${p.bg || "#0D0A14"}</div>
      <div class="sw-chip" style="background:${p.surface || "#1A1326"}"><span class="lbl">surface</span>${p.surface || "#1A1326"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#C084FC"}"><span class="lbl">primary</span>${p.primary || "#C084FC"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#34D399"}"><span class="lbl">secondary</span>${p.secondary || "#34D399"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#F8FAFC"}"><span class="lbl">text</span>${p.text || "#F8FAFC"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri06RathyatraHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-06-rathyatra */
    :root {
      --ground: ${p.bg || "#140B0B"};
      --ground-inner: #2A1416;
      --surface: ${p.surface || "#241313"};
      --surface-hi: #341B1B;
      --border: rgba(244, 63, 94, 0.42);

      --ink: ${p.text || "#FFFBEB"};
      --muted: ${p.muted || "#A8A29E"};
      --deep-ink: #0E0707;

      --cyan: ${p.secondary || "#FACC15"};
      --coral: ${p.primary || "#F43F5E"};
      --gold: ${p.secondary || "#FACC15"};
      --mint: ${p.secondary || "#FACC15"};
      --glow-warm: rgba(244, 63, 94, 0.28);
      --glow-warm-soft: rgba(250, 204, 21, 0.16);
      --glow-cool: rgba(250, 204, 21, 0.14);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(36, 19, 19, 0.94);
      border: 2.5px solid rgba(244, 63, 94, 0.78);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 32px rgba(244, 63, 94, 0.26);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(250, 204, 21, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(36, 19, 19, 0.95);
    }
    .callout-pill.gold {
      border-color: rgba(250, 204, 21, 0.85);
      color: #FACC15;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 22px rgba(250, 204, 21, 0.24);
    }
    .callout-pill.coral {
      border-color: rgba(244, 63, 94, 0.88);
      color: #F43F5E;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 24px rgba(244, 63, 94, 0.28);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-crimson { color: #F43F5E; }
    .hook-headline .hl-gold { color: #FACC15; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(36, 19, 19, 0.95);
      padding: 20px 18px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(250, 204, 21, 0.85); }
    .compare-card.c2 { border-color: rgba(244, 63, 94, 0.82); }
    .compare-card.c3 { border-color: rgba(168, 162, 158, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(250, 204, 21, 0.16); color: #FACC15; font-size: 19px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(244, 63, 94, 0.18); color: #F43F5E; font-size: 19px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(168, 162, 158, 0.18); color: #FFFBEB; font-size: 19px; padding: 6px 12px; }
    .compare-title { font-size: 31px; margin-top: 10px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 22px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 214px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 58px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
      white-space: normal;
    }
    .caption-v2 .word.active {
      color: #FACC15;
      text-shadow: 0 0 26px rgba(250, 204, 21, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(255, 251, 235, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 700;
      color: #FFFBEB;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.8;
      margin-bottom: 2px;
    }
    .sw-chip.dark-txt { color: #140B0B; }
  </style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="ambient-halo"></div>

    <!-- Concentric Orbital Rings -->
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="395" stroke="rgba(244,63,94,0.24)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="315" stroke="rgba(250,204,21,0.22)" stroke-width="2" />
      <circle cx="540" cy="610" r="235" stroke="rgba(244,63,94,0.18)" stroke-width="1.5" stroke-dasharray="6 10" />
    </svg>

    <!-- Deterministic subtle starfield -->
    <div class="starfield">
      <div class="star-dot" style="left:110px;top:172px;width:5px;height:5px;opacity:0.55;background:#FACC15"></div>
      <div class="star-dot" style="left:258px;top:244px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:822px;top:194px;width:6px;height:6px;opacity:0.54;background:#F43F5E"></div>
      <div class="star-dot" style="left:942px;top:316px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:140px;top:692px;width:5px;height:5px;opacity:0.48"></div>
      <div class="star-dot" style="left:916px;top:648px;width:5px;height:5px;opacity:0.46;background:#FACC15"></div>
      <div class="star-dot" style="left:204px;top:876px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:864px;top:908px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:412px;top:144px;width:3px;height:3px;opacity:0.45"></div>
      <div class="star-dot" style="left:676px;top:160px;width:3px;height:3px;opacity:0.42"></div>
    </div>

    <div class="vignette"></div>

    <!-- Clean Consistent Top Topic Pill (identical across ALL scenes) -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC FESTIVALS</div>
    </div>

    <!-- Hero Visual Stage: Stylized Nandighosha Chariot Silhouette -->
    <div class="hero-stage">
      <svg class="hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="rathAura" cx="50%" cy="48%" r="48%">
            <stop offset="0%" stop-color="#F43F5E" stop-opacity="0.44" />
            <stop offset="52%" stop-color="#FACC15" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#140B0B" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="canopyRed" x1="540" y1="190" x2="540" y2="540" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#F43F5E" />
            <stop offset="100%" stop-color="#881337" />
          </linearGradient>
          <linearGradient id="canopyGold" x1="540" y1="220" x2="540" y2="560" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FACC15" />
            <stop offset="100%" stop-color="#B45309" />
          </linearGradient>
          <linearGradient id="woodBase" x1="340" y1="540" x2="740" y2="660" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#4C1D24" />
            <stop offset="100%" stop-color="#241313" />
          </linearGradient>
        </defs>

        <!-- Back aura glow -->
        <circle cx="540" cy="435" r="325" fill="url(#rathAura)" />

        <!-- Flag / Dadhinauti / Chakra Apex -->
        <line x1="540" y1="126" x2="540" y2="196" stroke="#FACC15" stroke-width="5" stroke-linecap="round" />
        <path d="M540 132 L616 154 L540 176 Z" fill="#F43F5E" stroke="#FACC15" stroke-width="2" />
        <circle cx="540" cy="196" r="14" fill="#FACC15" />

        <!-- Stepped Chariot Canopy (Red & Yellow Nandighosha stripes) -->
        <path d="M474 252 Q540 202 606 252 L626 306 L454 306 Z" fill="url(#canopyRed)" stroke="#FACC15" stroke-width="2.5" />
        <rect x="434" y="306" width="212" height="44" rx="10" fill="url(#canopyGold)" stroke="#FFFBEB" stroke-opacity="0.4" stroke-width="2" />
        <path d="M402 350 L678 350 L702 418 L378 418 Z" fill="url(#canopyRed)" stroke="#FACC15" stroke-width="2.5" />
        <rect x="358" y="418" width="364" height="36" rx="8" fill="url(#canopyGold)" stroke="#FFFBEB" stroke-opacity="0.4" stroke-width="2" />

        <!-- Sanctum Pillars & Archway -->
        <rect x="380" y="454" width="320" height="106" rx="8" fill="#1F0E10" stroke="#FACC15" stroke-width="3" />
        <path d="M466 560 L466 502 Q540 458 614 502 L614 560 Z" fill="#140B0B" stroke="#F43F5E" stroke-width="3" />
        <!-- Radiant Deity Aura Inside Sanctum -->
        <circle cx="540" cy="516" r="24" fill="#FACC15" opacity="0.9" />
        <circle cx="540" cy="516" r="14" fill="#FFFBEB" />

        <!-- Four Decorative Pillars -->
        <rect x="396" y="454" width="16" height="106" fill="#F43F5E" />
        <rect x="440" y="454" width="12" height="106" fill="#FACC15" />
        <rect x="628" y="454" width="12" height="106" fill="#FACC15" />
        <rect x="668" y="454" width="16" height="106" fill="#F43F5E" />

        <!-- Chariot Wooden Platform -->
        <rect x="316" y="560" width="448" height="46" rx="10" fill="url(#woodBase)" stroke="#FACC15" stroke-width="3" />
        <line x1="336" y1="583" x2="744" y2="583" stroke="#F43F5E" stroke-width="4" stroke-dasharray="18 14" />

        <!-- Iconic Carved Wooden Wheels (Foreground 4 representing 16-wheel structure) -->
        <g stroke="#FACC15" stroke-width="4" fill="#241313">
          <circle cx="386" cy="648" r="56" />
          <circle cx="386" cy="648" r="14" fill="#F43F5E" />
          <line x1="386" y1="592" x2="386" y2="704" stroke-width="2.5" />
          <line x1="330" y1="648" x2="442" y2="648" stroke-width="2.5" />
          <line x1="346" y1="608" x2="426" y2="688" stroke-width="2.5" />
          <line x1="426" y1="608" x2="346" y2="688" stroke-width="2.5" />

          <circle cx="502" cy="648" r="46" stroke="#F43F5E" />
          <circle cx="502" cy="648" r="11" fill="#FACC15" />

          <circle cx="578" cy="648" r="46" stroke="#F43F5E" />
          <circle cx="578" cy="648" r="11" fill="#FACC15" />

          <circle cx="694" cy="648" r="56" />
          <circle cx="694" cy="648" r="14" fill="#F43F5E" />
          <line x1="694" y1="592" x2="694" y2="704" stroke-width="2.5" />
          <line x1="638" y1="648" x2="750" y2="648" stroke-width="2.5" />
          <line x1="654" y1="608" x2="734" y2="688" stroke-width="2.5" />
          <line x1="734" y1="608" x2="654" y2="688" stroke-width="2.5" />
        </g>

        <!-- Grand Road (Bada Danda) base line -->
        <line x1="250" y1="712" x2="830" y2="712" stroke="#F43F5E" stroke-width="4" stroke-linecap="round" stroke-opacity="0.7" />

        <!-- Badge under chariot -->
        <rect x="320" y="754" width="440" height="54" rx="27" fill="#241313" stroke="#FACC15" stroke-width="2.5" />
        <text x="540" y="789" text-anchor="middle" fill="#FFFBEB" font-size="24" font-weight="800" letter-spacing="2">NANDIGHOSHA • 45.6 FT</text>

        <!-- Non-crossing dashed leader lines -->
        <polyline points="282,162 342,162 436,274" fill="none" stroke="#FACC15" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="436" cy="274" r="6" fill="#FACC15" />

        <polyline points="798,174 748,174 684,562" fill="none" stroke="#F43F5E" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="684" cy="562" r="6" fill="#F43F5E" />
      </svg>

      <!-- Callout Pills -->
      <div class="callout-pill gold" style="left:58px;top:128px;">BUILT YEARLY</div>
      <div class="callout-pill coral" style="right:58px;top:140px;">NO IRON NAILS</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-crimson">Rath Yatra</span> — Chariots, <span class="hl-gold">Wheels</span><br />
      &amp; Sacred Symbolism
    </div>

    <!-- 3 Sacred Chariots Preview Cards -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">JAGANNATH</div>
        <div class="compare-title">Nandighosha</div>
        <div class="compare-desc">16 Wheels • 45.6 ft<br />Red &amp; Yellow</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">BALABHADRA</div>
        <div class="compare-title">Taladhwaja</div>
        <div class="compare-desc">14 Wheels • 45 ft<br />Red &amp; Green</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">SUBHADRA</div>
        <div class="compare-title">Darpadalana</div>
        <div class="compare-desc">12 Wheels • 44.6 ft<br />Red &amp; Black</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Har</span> <span class="word">saal</span> <span class="word active">bilkul naya</span><br />
        <span class="word">bina</span> <span class="word">ek</span> <span class="word">iron</span> <span class="word">nail</span> <span class="word">ke?</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#140B0B"}"><span class="lbl">bg</span>${p.bg || "#140B0B"}</div>
      <div class="sw-chip" style="background:${p.surface || "#241313"}"><span class="lbl">surface</span>${p.surface || "#241313"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#F43F5E"}"><span class="lbl">primary</span>${p.primary || "#F43F5E"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#FACC15"}"><span class="lbl">secondary</span>${p.secondary || "#FACC15"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#FFFBEB"}"><span class="lbl">text</span>${p.text || "#FFFBEB"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#A8A29E"}"><span class="lbl">muted</span>${p.muted || "#A8A29E"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri07MahaprasadHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
${v2BaseCss}
  </style>
  <style>
    /* Override ONLY :root palette tokens for puri-07-mahaprasad */
    :root {
      --ground: ${p.bg || "#130E0A"};
      --ground-inner: #2A1C12;
      --surface: ${p.surface || "#211711"};
      --surface-hi: #302118;
      --border: rgba(217, 119, 6, 0.44);

      --ink: ${p.text || "#FAF7F2"};
      --muted: ${p.muted || "#9CA3AF"};
      --deep-ink: #0C0906;

      --cyan: ${p.secondary || "#FBBF24"};
      --coral: ${p.primary || "#D97706"};
      --gold: ${p.secondary || "#FBBF24"};
      --mint: ${p.secondary || "#FBBF24"};
      --glow-warm: rgba(217, 119, 6, 0.30);
      --glow-warm-soft: rgba(251, 191, 36, 0.16);
      --glow-cool: rgba(251, 191, 36, 0.12);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(33, 23, 17, 0.94);
      border: 2.5px solid rgba(217, 119, 6, 0.80);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 32px rgba(217, 119, 6, 0.28);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(251, 191, 36, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(33, 23, 17, 0.95);
    }
    .callout-pill.gold {
      border-color: rgba(251, 191, 36, 0.85);
      color: #FBBF24;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 22px rgba(251, 191, 36, 0.24);
    }
    .callout-pill.coral {
      border-color: rgba(217, 119, 6, 0.88);
      color: #D97706;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 24px rgba(217, 119, 6, 0.28);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-amber { color: #D97706; }
    .hook-headline .hl-gold { color: #FBBF24; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(33, 23, 17, 0.95);
      padding: 20px 18px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(251, 191, 36, 0.85); }
    .compare-card.c2 { border-color: rgba(217, 119, 6, 0.85); }
    .compare-card.c3 { border-color: rgba(156, 163, 175, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(251, 191, 36, 0.16); color: #FBBF24; font-size: 18px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(217, 119, 6, 0.18); color: #D97706; font-size: 18px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(156, 163, 175, 0.18); color: #FAF7F2; font-size: 18px; padding: 6px 12px; }
    .compare-title { font-size: 30px; margin-top: 10px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 21px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 214px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 56px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
      white-space: normal;
    }
    .caption-v2 .word.active {
      color: #FBBF24;
      text-shadow: 0 0 26px rgba(251, 191, 36, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(250, 247, 242, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 700;
      color: #FAF7F2;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.8;
      margin-bottom: 2px;
    }
    .sw-chip.dark-txt { color: #130E0A; }
  </style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="ambient-halo"></div>

    <!-- Concentric Orbital Rings -->
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="395" stroke="rgba(217,119,6,0.24)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="315" stroke="rgba(251,191,36,0.22)" stroke-width="2" />
      <circle cx="540" cy="610" r="235" stroke="rgba(217,119,6,0.18)" stroke-width="1.5" stroke-dasharray="6 10" />
    </svg>

    <!-- Deterministic subtle warm ember starfield -->
    <div class="starfield">
      <div class="star-dot" style="left:110px;top:172px;width:5px;height:5px;opacity:0.58;background:#FBBF24"></div>
      <div class="star-dot" style="left:258px;top:244px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:822px;top:194px;width:6px;height:6px;opacity:0.56;background:#D97706"></div>
      <div class="star-dot" style="left:942px;top:316px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:140px;top:692px;width:5px;height:5px;opacity:0.48"></div>
      <div class="star-dot" style="left:916px;top:648px;width:5px;height:5px;opacity:0.48;background:#FBBF24"></div>
      <div class="star-dot" style="left:204px;top:876px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:864px;top:908px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:412px;top:144px;width:3px;height:3px;opacity:0.46"></div>
      <div class="star-dot" style="left:676px;top:160px;width:3px;height:3px;opacity:0.42"></div>
    </div>

    <div class="vignette"></div>

    <!-- Clean Consistent Top Topic Pill (identical across ALL scenes) -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC CULTURE</div>
    </div>

    <!-- Hero Visual Stage: 7 Stacked Clay Pots (Kuduas) on Single Sacred Wood Fire -->
    <div class="hero-stage">
      <svg class="hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="fireAura" cx="50%" cy="62%" r="46%">
            <stop offset="0%" stop-color="#D97706" stop-opacity="0.48" />
            <stop offset="50%" stop-color="#FBBF24" stop-opacity="0.18" />
            <stop offset="100%" stop-color="#130E0A" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="clayPot" x1="420" y1="200" x2="660" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#6B3418" />
            <stop offset="42%" stop-color="#B45309" />
            <stop offset="72%" stop-color="#92400E" />
            <stop offset="100%" stop-color="#4A210D" />
          </linearGradient>
          <linearGradient id="flameOuter" x1="540" y1="540" x2="540" y2="700" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FBBF24" />
            <stop offset="55%" stop-color="#D97706" />
            <stop offset="100%" stop-color="#7C2D12" />
          </linearGradient>
        </defs>

        <!-- Back radial fire glow -->
        <circle cx="540" cy="465" r="335" fill="url(#fireAura)" />

        <!-- Subtle rising steam wisps from top pot -->
        <path d="M510 175 Q495 145 516 118 Q530 96 514 76" stroke="#FAF7F2" stroke-opacity="0.32" stroke-width="5" stroke-linecap="round" fill="none" />
        <path d="M542 168 Q558 134 538 106 Q526 86 544 64" stroke="#FBBF24" stroke-opacity="0.45" stroke-width="5" stroke-linecap="round" fill="none" />
        <path d="M572 178 Q588 148 566 122 Q554 102 570 84" stroke="#FAF7F2" stroke-opacity="0.28" stroke-width="4" stroke-linecap="round" fill="none" />

        <!-- 7 Vertically Stacked Clay Pots (Kuduas) -->
        <!-- Pot 7 (Bottom, largest) -->
        <ellipse cx="540" cy="574" rx="116" ry="30" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.35" stroke-width="2" />
        <rect x="478" y="544" width="124" height="12" rx="6" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 6 -->
        <ellipse cx="540" cy="518" rx="106" ry="28" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.35" stroke-width="2" />
        <rect x="484" y="490" width="112" height="12" rx="6" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 5 -->
        <ellipse cx="540" cy="464" rx="96" ry="26" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.38" stroke-width="2" />
        <rect x="490" y="438" width="100" height="11" rx="5.5" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 4 -->
        <ellipse cx="540" cy="412" rx="86" ry="24" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.42" stroke-width="2" />
        <rect x="496" y="388" width="88" height="10" rx="5" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 3 -->
        <ellipse cx="540" cy="362" rx="76" ry="22" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.48" stroke-width="2" />
        <rect x="502" y="340" width="76" height="10" rx="5" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 2 -->
        <ellipse cx="540" cy="314" rx="66" ry="20" fill="url(#clayPot)" stroke="#FBBF24" stroke-opacity="0.58" stroke-width="2" />
        <rect x="508" y="294" width="64" height="9" rx="4.5" fill="#7C3A16" stroke="#D97706" stroke-width="1.5" />
        <!-- Pot 1 (Top pot — glowing highlight: cooks first!) -->
        <circle cx="540" cy="260" r="68" fill="#FBBF24" opacity="0.16" />
        <ellipse cx="540" cy="266" rx="56" ry="21" fill="url(#clayPot)" stroke="#FBBF24" stroke-width="3.5" />
        <ellipse cx="540" cy="245" rx="34" ry="8" fill="#92400E" stroke="#FBBF24" stroke-width="2.5" />

        <!-- Clay Chulha (Hearth) Base & Single Wood Fire -->
        <path d="M368 698 L404 606 L676 606 L712 698 Z" fill="#211711" stroke="#D97706" stroke-width="3" stroke-linejoin="round" />
        <path d="M446 698 L462 630 Q540 598 618 630 L634 698 Z" fill="#130E0A" stroke="#FBBF24" stroke-opacity="0.5" stroke-width="2" />

        <!-- Glowing Fire Flames -->
        <path d="M490 692 Q478 656 508 632 Q508 650 524 636 Q532 612 544 600 Q556 622 552 640 Q574 628 576 654 Q598 666 590 692 Z" fill="url(#flameOuter)" />
        <path d="M518 692 Q514 668 538 648 Q548 662 560 648 Q572 670 562 692 Z" fill="#FEF3C7" opacity="0.92" />

        <!-- Wooden Logs -->
        <rect x="448" y="688" width="184" height="16" rx="8" fill="#4A2511" stroke="#D97706" stroke-width="2" />
        <line x1="250" y1="712" x2="830" y2="712" stroke="#D97706" stroke-width="4" stroke-linecap="round" stroke-opacity="0.7" />

        <!-- Badge under hearth -->
        <rect x="302" y="752" width="476" height="56" rx="28" fill="#211711" stroke="#FBBF24" stroke-width="2.5" />
        <text x="540" y="788" text-anchor="middle" fill="#FAF7F2" font-size="24" font-weight="800" letter-spacing="2">ROSHA GHARA • 7 KUDUAS</text>

        <!-- Non-crossing dashed leader lines -->
        <polyline points="292,162 360,162 480,256" fill="none" stroke="#FBBF24" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="480" cy="256" r="6" fill="#FBBF24" />

        <polyline points="796,174 736,174 680,582" fill="none" stroke="#D97706" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="680" cy="582" r="6" fill="#D97706" />
      </svg>

      <!-- Callout Pills -->
      <div class="callout-pill gold" style="left:54px;top:128px;">50,000+ DAILY</div>
      <div class="callout-pill coral" style="right:54px;top:140px;">WORLD'S LARGEST</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-amber">Rosha Ghara</span> — World's Largest<br />
      <span class="hl-gold">Sacred Kitchen</span> &amp; Mahaprasad
    </div>

    <!-- 3 Key Pillars Preview Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">ROSHA GHARA</div>
        <div class="compare-title">~752 Chulhas</div>
        <div class="compare-desc">600+ Suaras<br />7 stacked kuduas</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">CHHAPANA</div>
        <div class="compare-title">56 Bhoga</div>
        <div class="compare-desc">Pure veg only<br />No onion or garlic</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">EQUALITY</div>
        <div class="compare-title">Anand Bazar</div>
        <div class="compare-desc">Open-air market<br />Zero caste barrier</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Duniya</span> <span class="word">ki</span> <span class="word active">sabse badi</span><br />
        <span class="word">sacred</span> <span class="word">kitchen</span> <span class="word">—</span> <span class="word">50,000+</span> <span class="word">daily!</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#130E0A"}"><span class="lbl">bg</span>${p.bg || "#130E0A"}</div>
      <div class="sw-chip" style="background:${p.surface || "#211711"}"><span class="lbl">surface</span>${p.surface || "#211711"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#D97706"}"><span class="lbl">primary</span>${p.primary || "#D97706"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#FBBF24"}"><span class="lbl">secondary</span>${p.secondary || "#FBBF24"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#FAF7F2"}"><span class="lbl">text</span>${p.text || "#FAF7F2"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#9CA3AF"}"><span class="lbl">muted</span>${p.muted || "#9CA3AF"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri08MysteriesHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    ${fs.readFileSync(path.join(process.cwd(), "src/templates/v2/base.css"), "utf8")}
    :root {
      --bg: ${p.bg || "#070D14"};
      --bg-deep: #04080D;
      --surface: ${p.surface || "#101C2B"};
      --surface-hi: #16263A;
      --border: rgba(6, 182, 212, 0.44);

      --ink: ${p.text || "#F8FAFC"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #04080D;

      --cyan: ${p.primary || "#06B6D4"};
      --coral: ${p.secondary || "#F59E0B"};
      --gold: ${p.secondary || "#F59E0B"};
      --mint: ${p.primary || "#06B6D4"};
      --glow-warm: rgba(245, 158, 11, 0.24);
      --glow-warm-soft: rgba(245, 158, 11, 0.14);
      --glow-cool: rgba(6, 182, 212, 0.22);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(16, 28, 43, 0.94);
      border: 2.5px solid rgba(6, 182, 212, 0.80);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 32px rgba(6, 182, 212, 0.28);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(245, 158, 11, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(16, 28, 43, 0.95);
    }
    .callout-pill.cyan {
      border-color: rgba(6, 182, 212, 0.88);
      color: #06B6D4;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 24px rgba(6, 182, 212, 0.28);
    }
    .callout-pill.gold {
      border-color: rgba(245, 158, 11, 0.88);
      color: #F59E0B;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 22px rgba(245, 158, 11, 0.26);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-cyan { color: #06B6D4; }
    .hook-headline .hl-gold { color: #F59E0B; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(16, 28, 43, 0.95);
      padding: 20px 18px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(6, 182, 212, 0.85); }
    .compare-card.c2 { border-color: rgba(245, 158, 11, 0.85); }
    .compare-card.c3 { border-color: rgba(148, 163, 184, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(6, 182, 212, 0.16); color: #06B6D4; font-size: 18px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(245, 158, 11, 0.18); color: #F59E0B; font-size: 18px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(148, 163, 184, 0.18); color: #F8FAFC; font-size: 18px; padding: 6px 12px; }
    .compare-title { font-size: 30px; margin-top: 10px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 21px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 214px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 56px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
      white-space: normal;
    }
    .caption-v2 .word.active {
      color: #F59E0B;
      text-shadow: 0 0 26px rgba(245, 158, 11, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(248, 250, 252, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 700;
      color: #F8FAFC;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.8;
      margin-bottom: 2px;
    }
    .sw-chip.dark-txt { color: #070D14; }
  </style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="ambient-halo"></div>

    <!-- Concentric Orbital Rings -->
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="395" stroke="rgba(6,182,212,0.24)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="315" stroke="rgba(245,158,11,0.20)" stroke-width="2" />
      <circle cx="540" cy="610" r="235" stroke="rgba(6,182,212,0.18)" stroke-width="1.5" stroke-dasharray="6 10" />
    </svg>

    <!-- Deterministic subtle midnight coastal starfield -->
    <div class="starfield">
      <div class="star-dot" style="left:110px;top:172px;width:5px;height:5px;opacity:0.58;background:#06B6D4"></div>
      <div class="star-dot" style="left:258px;top:244px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:822px;top:194px;width:6px;height:6px;opacity:0.56;background:#F59E0B"></div>
      <div class="star-dot" style="left:942px;top:316px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:140px;top:692px;width:5px;height:5px;opacity:0.48;background:#06B6D4"></div>
      <div class="star-dot" style="left:916px;top:648px;width:5px;height:5px;opacity:0.48;background:#F59E0B"></div>
      <div class="star-dot" style="left:204px;top:876px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:864px;top:908px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:412px;top:144px;width:3px;height:3px;opacity:0.46"></div>
      <div class="star-dot" style="left:676px;top:160px;width:3px;height:3px;opacity:0.42"></div>
    </div>

    <div class="vignette"></div>

    <!-- Clean Consistent Top Topic Pill (identical across ALL scenes) -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC HERITAGE</div>
    </div>

    <!-- Hero Visual Stage: Srimandir Rekha Deula Silhouette, Nilachakra, Flag & Acoustic/Wind Arcs -->
    <div class="hero-stage">
      <svg class="hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="spireAura" cx="50%" cy="48%" r="46%">
            <stop offset="0%" stop-color="#06B6D4" stop-opacity="0.34" />
            <stop offset="52%" stop-color="#F59E0B" stop-opacity="0.16" />
            <stop offset="100%" stop-color="#070D14" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="deulaBody" x1="420" y1="220" x2="660" y2="720" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1E324B" />
            <stop offset="50%" stop-color="#101C2B" />
            <stop offset="100%" stop-color="#09111B" />
          </linearGradient>
          <linearGradient id="goldWheel" x1="500" y1="160" x2="580" y2="250" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FDE68A" />
            <stop offset="50%" stop-color="#F59E0B" />
            <stop offset="100%" stop-color="#B45309" />
          </linearGradient>
        </defs>

        <!-- Back radial aura -->
        <circle cx="540" cy="435" r="340" fill="url(#spireAura)" />

        <!-- Subtle cyan coastal wind streamlines -->
        <path d="M180 330 Q320 290 435 320" stroke="#06B6D4" stroke-opacity="0.52" stroke-width="3.5" stroke-dasharray="12 10" stroke-linecap="round" />
        <path d="M160 390 Q310 355 425 385" stroke="#06B6D4" stroke-opacity="0.36" stroke-width="2.5" stroke-dasharray="8 10" stroke-linecap="round" />
        <path d="M645 360 Q760 325 900 355" stroke="#06B6D4" stroke-opacity="0.46" stroke-width="3.5" stroke-dasharray="12 10" stroke-linecap="round" />

        <!-- Acoustic Barrier Waves curving off perimeter wall -->
        <path d="M235 618 Q260 580 235 542" stroke="#06B6D4" stroke-opacity="0.65" stroke-width="4" stroke-linecap="round" fill="none" />
        <path d="M205 636 Q240 580 205 524" stroke="#06B6D4" stroke-opacity="0.38" stroke-width="3" stroke-linecap="round" fill="none" />

        <!-- Rekha Deula Curvilinear Spire -->
        <path d="M405 680 Q416 490 458 340 Q482 258 510 238 L570 238 Q598 258 622 340 Q664 490 675 680 Z"
              fill="url(#deulaBody)" stroke="#F59E0B" stroke-opacity="0.72" stroke-width="3" stroke-linejoin="round" />

        <!-- Architectural ribs / tier lines -->
        <path d="M448 410 Q540 396 632 410" stroke="#06B6D4" stroke-opacity="0.34" stroke-width="2" fill="none" />
        <path d="M432 490 Q540 474 648 490" stroke="#06B6D4" stroke-opacity="0.34" stroke-width="2" fill="none" />
        <path d="M420 570 Q540 554 660 570" stroke="#F59E0B" stroke-opacity="0.34" stroke-width="2" fill="none" />
        <line x1="540" y1="242" x2="540" y2="680" stroke="#F59E0B" stroke-opacity="0.24" stroke-width="2" />

        <!-- Amalaka Crown -->
        <ellipse cx="540" cy="238" rx="44" ry="12" fill="#101C2B" stroke="#F59E0B" stroke-width="2.5" />
        <ellipse cx="540" cy="222" rx="22" ry="9" fill="#F59E0B" opacity="0.88" />

        <!-- Sacred Nilachakra (Ashtadhatu Wheel) -->
        <circle cx="540" cy="176" r="36" fill="none" stroke="url(#goldWheel)" stroke-width="6" />
        <circle cx="540" cy="176" r="10" fill="#F59E0B" />
        <line x1="540" y1="140" x2="540" y2="212" stroke="#F59E0B" stroke-width="3" />
        <line x1="504" y1="176" x2="576" y2="176" stroke="#F59E0B" stroke-width="3" />
        <line x1="515" y1="151" x2="565" y2="201" stroke="#F59E0B" stroke-width="2.5" />
        <line x1="565" y1="151" x2="515" y2="201" stroke="#F59E0B" stroke-width="2.5" />

        <!-- Patitapabana Bana Flag fluttering opposite wind -->
        <path d="M540 140 L540 112" stroke="#F59E0B" stroke-width="4" stroke-linecap="round" />
        <path d="M540 112 Q595 92 648 118 Q604 128 540 132 Z" fill="#F59E0B" stroke="#FDE68A" stroke-width="1.5" />

        <!-- Meghanada Prachira Perimeter Wall Base -->
        <rect x="275" y="654" width="530" height="58" rx="6" fill="#101C2B" stroke="#06B6D4" stroke-width="3" />
        <path d="M500 712 L500 664 Q540 644 580 664 L580 712 Z" fill="#070D14" stroke="#F59E0B" stroke-width="2.5" />
        <line x1="210" y1="712" x2="870" y2="712" stroke="#06B6D4" stroke-width="3.5" stroke-linecap="round" stroke-opacity="0.78" />

        <!-- No-fly zone dashed halo above Nilachakra -->
        <ellipse cx="540" cy="112" rx="168" ry="44" fill="none" stroke="#06B6D4" stroke-opacity="0.52" stroke-width="2.5" stroke-dasharray="10 8" />

        <!-- Badge under wall -->
        <rect x="284" y="748" width="512" height="56" rx="28" fill="#101C2B" stroke="#06B6D4" stroke-width="2.5" />
        <text x="540" y="784" text-anchor="middle" fill="#F8FAFC" font-size="24" font-weight="800" letter-spacing="2">SRIMANDIR • ~214 FT SHIKHARA</text>

        <!-- Non-crossing dashed leader lines -->
        <polyline points="292,162 356,162 405,120" fill="none" stroke="#06B6D4" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="405" cy="120" r="6" fill="#06B6D4" />

        <polyline points="790,170 726,170 582,176" fill="none" stroke="#F59E0B" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="582" cy="176" r="6" fill="#F59E0B" />
      </svg>

      <!-- Callout Pills -->
      <div class="callout-pill cyan" style="left:54px;top:128px;">NO-FLY ZONE</div>
      <div class="callout-pill gold" style="right:54px;top:138px;">5 MYSTERIES</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-cyan">Srimandir Mysteries</span> — Faith &amp;<br />
      <span class="hl-gold">Kalinga Architecture</span> Science
    </div>

    <!-- 3 Key Pillars Preview Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">ACOUSTICS</div>
        <div class="compare-title">Silent Gate</div>
        <div class="compare-desc">~22 ft wall muffles<br />ocean wave roar</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">GEOMETRY</div>
        <div class="compare-title">No Shadow</div>
        <div class="compare-desc">Rekha Deula curve<br />&amp; peak solar angle</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">OPTICS</div>
        <div class="compare-title">Nilachakra</div>
        <div class="compare-desc">20 ft Ashtadhatu<br />360° perspective</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Mandir</span> <span class="word">ke</span> <span class="word">upar</span> <span class="word active">no-fly zone</span><br />
        <span class="word">—</span> <span class="word">5</span> <span class="word">shocking</span> <span class="word">facts!</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#070D14"}"><span class="lbl">bg</span>${p.bg || "#070D14"}</div>
      <div class="sw-chip" style="background:${p.surface || "#101C2B"}"><span class="lbl">surface</span>${p.surface || "#101C2B"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#06B6D4"}"><span class="lbl">primary</span>${p.primary || "#06B6D4"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#F59E0B"}"><span class="lbl">secondary</span>${p.secondary || "#F59E0B"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#F8FAFC"}"><span class="lbl">text</span>${p.text || "#F8FAFC"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri09AdministrationHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    ${fs.readFileSync(path.join(process.cwd(), "src/templates/v2/base.css"), "utf8")}
    :root {
      --bg: ${p.bg || "#09100E"};
      --bg-deep: #050A08;
      --surface: ${p.surface || "#121E1B"};
      --surface-hi: #192B26;
      --border: rgba(16, 185, 129, 0.44);

      --ink: ${p.text || "#F0FDF4"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #050A08;

      --cyan: ${p.primary || "#10B981"};
      --coral: ${p.secondary || "#EAB308"};
      --gold: ${p.secondary || "#EAB308"};
      --mint: ${p.primary || "#10B981"};
      --glow-warm: rgba(234, 179, 8, 0.22);
      --glow-warm-soft: rgba(234, 179, 8, 0.12);
      --glow-cool: rgba(16, 185, 129, 0.24);
    }

    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(18, 30, 27, 0.94);
      border: 2.5px solid rgba(16, 185, 129, 0.82);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 32px rgba(16, 185, 129, 0.26);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(234, 179, 8, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 30px;
      font-weight: 800;
      padding: 14px 24px;
      background: rgba(18, 30, 27, 0.95);
    }
    .callout-pill.mint {
      border-color: rgba(16, 185, 129, 0.90);
      color: #10B981;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 24px rgba(16, 185, 129, 0.28);
    }
    .callout-pill.gold {
      border-color: rgba(234, 179, 8, 0.90);
      color: #EAB308;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.52), 0 0 22px rgba(234, 179, 8, 0.26);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-mint { color: #10B981; }
    .hook-headline .hl-gold { color: #EAB308; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(18, 30, 27, 0.95);
      padding: 20px 18px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(234, 179, 8, 0.85); }
    .compare-card.c2 { border-color: rgba(16, 185, 129, 0.85); }
    .compare-card.c3 { border-color: rgba(148, 163, 184, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(234, 179, 8, 0.16); color: #EAB308; font-size: 18px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(16, 185, 129, 0.16); color: #10B981; font-size: 18px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(148, 163, 184, 0.18); color: #F0FDF4; font-size: 18px; padding: 6px 12px; }
    .compare-title { font-size: 29px; margin-top: 10px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 21px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 54px;
      right: 54px;
      bottom: 214px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 56px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 972px;
      white-space: normal;
    }
    .caption-v2 .word.active {
      color: #EAB308;
      text-shadow: 0 0 26px rgba(234, 179, 8, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(240, 253, 244, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: var(--font-mono);
      font-size: 16px;
      font-weight: 700;
      color: #F0FDF4;
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: var(--font-sans);
      font-size: 13px;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      opacity: 0.8;
      margin-bottom: 2px;
    }
    .sw-chip.dark-txt { color: #09100E; }
  </style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="ambient-halo"></div>

    <!-- Concentric Orbital Rings -->
    <svg class="concentric-rings" viewBox="0 0 1080 1920" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="395" stroke="rgba(16,185,129,0.24)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="315" stroke="rgba(234,179,8,0.22)" stroke-width="2" />
      <circle cx="540" cy="610" r="235" stroke="rgba(16,185,129,0.18)" stroke-width="1.5" stroke-dasharray="6 10" />
    </svg>

    <!-- Deterministic subtle forest-emerald starfield -->
    <div class="starfield">
      <div class="star-dot" style="left:110px;top:172px;width:5px;height:5px;opacity:0.56;background:#10B981"></div>
      <div class="star-dot" style="left:258px;top:244px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:822px;top:194px;width:6px;height:6px;opacity:0.56;background:#EAB308"></div>
      <div class="star-dot" style="left:942px;top:316px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:140px;top:692px;width:5px;height:5px;opacity:0.48;background:#10B981"></div>
      <div class="star-dot" style="left:916px;top:648px;width:5px;height:5px;opacity:0.48;background:#EAB308"></div>
      <div class="star-dot" style="left:204px;top:876px;width:4px;height:4px;opacity:0.38"></div>
      <div class="star-dot" style="left:864px;top:908px;width:4px;height:4px;opacity:0.42"></div>
      <div class="star-dot" style="left:412px;top:144px;width:3px;height:3px;opacity:0.46"></div>
      <div class="star-dot" style="left:676px;top:160px;width:3px;height:3px;opacity:0.42"></div>
    </div>

    <div class="vignette"></div>

    <!-- Clean Consistent Top Topic Pill (identical across ALL scenes) -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC POLITY</div>
    </div>

    <!-- Hero Visual Stage: Governance Crest, Royal Seal & Srimandir Spire -->
    <div class="hero-stage">
      <svg class="hero-svg-fallback" viewBox="0 0 1080 870" fill="none" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="govAura" cx="50%" cy="48%" r="46%">
            <stop offset="0%" stop-color="#10B981" stop-opacity="0.32" />
            <stop offset="52%" stop-color="#EAB308" stop-opacity="0.16" />
            <stop offset="100%" stop-color="#09100E" stop-opacity="0" />
          </radialGradient>
          <linearGradient id="shieldBody" x1="380" y1="160" x2="700" y2="700" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#1B352E" />
            <stop offset="50%" stop-color="#121E1B" />
            <stop offset="100%" stop-color="#0A1210" />
          </linearGradient>
          <linearGradient id="goldSeal" x1="480" y1="130" x2="600" y2="250" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stop-color="#FEF08A" />
            <stop offset="50%" stop-color="#EAB308" />
            <stop offset="100%" stop-color="#A16207" />
          </linearGradient>
        </defs>

        <!-- Back radial aura -->
        <circle cx="540" cy="435" r="340" fill="url(#govAura)" />

        <!-- Sovereign outer governance emblem shield -->
        <path d="M540 165 L750 236 L750 458 C750 584 652 678 540 726 C428 678 330 584 330 458 L330 236 Z"
              fill="url(#shieldBody)" stroke="#10B981" stroke-width="4" stroke-linejoin="round" />
        <path d="M540 188 L726 251 L726 452 C726 565 638 650 540 694 C442 650 354 565 354 452 L354 251 Z"
              fill="none" stroke="#EAB308" stroke-opacity="0.62" stroke-width="2" stroke-dasharray="10 8" />

        <!-- Royal Crown / Gajapati Seal above shield apex -->
        <path d="M476 168 L492 126 L518 152 L540 112 L562 152 L588 126 L604 168 Z"
              fill="url(#goldSeal)" stroke="#FEF08A" stroke-width="2" stroke-linejoin="round" />
        <rect x="476" y="168" width="128" height="14" rx="7" fill="#EAB308" />

        <!-- Srimandir Spire inside governance crest -->
        <path d="M446 604 Q454 468 486 356 Q502 296 520 282 L560 282 Q578 296 594 356 Q626 468 634 604 Z"
              fill="#09100E" stroke="#EAB308" stroke-width="3" stroke-linejoin="round" />
        <path d="M474 420 Q540 408 606 420" stroke="#10B981" stroke-opacity="0.55" stroke-width="2.5" fill="none" />
        <path d="M462 490 Q540 476 618 490" stroke="#10B981" stroke-opacity="0.55" stroke-width="2.5" fill="none" />
        <path d="M454 552 Q540 538 626 552" stroke="#EAB308" stroke-opacity="0.45" stroke-width="2.5" fill="none" />

        <!-- Amalaka & Nilachakra -->
        <ellipse cx="540" cy="282" rx="30" ry="8" fill="#EAB308" />
        <circle cx="540" cy="242" r="24" fill="none" stroke="url(#goldSeal)" stroke-width="5" />
        <circle cx="540" cy="242" r="7" fill="#EAB308" />
        <line x1="540" y1="218" x2="540" y2="266" stroke="#EAB308" stroke-width="2.5" />
        <line x1="516" y1="242" x2="564" y2="242" stroke="#EAB308" stroke-width="2.5" />

        <!-- Legal Scroll & Statute Pillars flanking spire -->
        <rect x="386" y="456" width="38" height="148" rx="8" fill="#121E1B" stroke="#10B981" stroke-width="2.5" />
        <rect x="656" y="456" width="38" height="148" rx="8" fill="#121E1B" stroke="#10B981" stroke-width="2.5" />
        <line x1="396" y1="478" x2="414" y2="478" stroke="#EAB308" stroke-width="2.5" stroke-linecap="round" />
        <line x1="396" y1="498" x2="414" y2="498" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" />
        <line x1="666" y1="478" x2="684" y2="478" stroke="#EAB308" stroke-width="2.5" stroke-linecap="round" />
        <line x1="666" y1="498" x2="684" y2="498" stroke="#10B981" stroke-width="2.5" stroke-linecap="round" />

        <!-- Base line -->
        <rect x="374" y="604" width="332" height="24" rx="10" fill="#10B981" fill-opacity="0.24" stroke="#10B981" stroke-width="2.5" />

        <!-- Bottom badge -->
        <rect x="242" y="756" width="596" height="58" rx="29" fill="#121E1B" stroke="#10B981" stroke-width="2.5" />
        <text x="540" y="793" text-anchor="middle" fill="#F0FDF4" font-size="24" font-weight="800" letter-spacing="2">SJTA • TEMPLE ACT, 1955 • ODISHA</text>

        <!-- Non-crossing dashed leader lines -->
        <polyline points="268,148 318,148 356,232" fill="none" stroke="#10B981" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="356" cy="232" r="6" fill="#10B981" />

        <polyline points="812,148 762,148 724,232" fill="none" stroke="#EAB308" stroke-width="2.5" stroke-dasharray="8 8" stroke-linecap="round" />
        <circle cx="724" cy="232" r="6" fill="#EAB308" />
      </svg>

      <!-- Callout Pills -->
      <div class="callout-pill mint" style="left:46px;top:92px;font-size:26px;padding:12px 22px;">1955 ACT</div>
      <div class="callout-pill gold" style="right:42px;top:92px;font-size:26px;padding:12px 22px;">MINI-CONSTITUTION</div>
    </div>

    <!-- Hook Headline -->
    <div class="hook-headline">
      <span class="hl-mint">Temple Administration</span> —<br />
      <span class="hl-gold">Chhatisa Nijoga</span> &amp; 1955 Act
    </div>

    <!-- 3 Key Pillars Preview Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">CHAIRMAN</div>
        <div class="compare-title">Gajapati</div>
        <div class="compare-desc">Adya Sevaka &amp;<br />Permanent Head</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">NIJOGAS</div>
        <div class="compare-title">36 → 100+</div>
        <div class="compare-desc">Sevayat groups<br />via Swatwalipi</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">STATUTE</div>
        <div class="compare-title">SJTA Act</div>
        <div class="compare-desc">1955 Odisha law<br />&amp; IAS Admin</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Mandir</span> <span class="word">ka</span> <span class="word">governance</span><br />
        <span class="word active">1955 ke kanoon</span> <span class="word">se</span> <span class="word">chalta</span> <span class="word">hai!</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#09100E"}"><span class="lbl">bg</span>${p.bg || "#09100E"}</div>
      <div class="sw-chip" style="background:${p.surface || "#121E1B"}"><span class="lbl">surface</span>${p.surface || "#121E1B"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#10B981"}"><span class="lbl">primary</span>${p.primary || "#10B981"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#EAB308"}"><span class="lbl">secondary</span>${p.secondary || "#EAB308"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#F0FDF4"}"><span class="lbl">text</span>${p.text || "#F0FDF4"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri10CultureHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    ${fs.readFileSync(path.join(process.cwd(), "src/templates/v2/base.css"), "utf8")}
    :root {
      --bg: ${p.bg || "#120A10"};
      --bg-deep: #0B0509;
      --surface: ${p.surface || "#21121C"};
      --surface-hi: #2E1927;
      --border: rgba(236, 72, 153, 0.44);

      --ink: ${p.text || "#FDF2F8"};
      --muted: ${p.muted || "#9CA3AF"};
      --deep-ink: #0B0509;

      --cyan: ${p.primary || "#EC4899"};
      --coral: ${p.primary || "#EC4899"};
      --gold: ${p.secondary || "#FCD34D"};
      --mint: ${p.secondary || "#FCD34D"};
      --glow-warm: rgba(252, 211, 77, 0.24);
      --glow-warm-soft: rgba(252, 211, 77, 0.14);
      --glow-cool: rgba(236, 72, 153, 0.24);
    }

    .stage-v2 {
      background: #120A10;
    }
    .ambient-bg {
      background:
        radial-gradient(ellipse 72% 48% at 50% 34%, rgba(236, 72, 153, 0.24) 0%, rgba(18, 10, 16, 0) 70%),
        radial-gradient(ellipse 68% 42% at 50% 78%, rgba(252, 211, 77, 0.14) 0%, rgba(18, 10, 16, 0) 72%),
        radial-gradient(circle at 50% 42%, #24121E 0%, #120A10 68%, #0B0509 100%);
    }
    .topbar-v2 {
      top: 76px;
    }
    .topic-pill {
      background: rgba(33, 18, 28, 0.94);
      border: 2.5px solid rgba(236, 72, 153, 0.85);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 34px rgba(236, 72, 153, 0.28);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 42px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(252, 211, 77, 0.95);
    }

    .hero-stage {
      top: 175px;
      height: 870px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 30px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(33, 18, 28, 0.95);
    }
    .callout-pill.coral {
      border-color: rgba(236, 72, 153, 0.90);
      color: #EC4899;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.54), 0 0 24px rgba(236, 72, 153, 0.30);
    }
    .callout-pill.gold {
      border-color: rgba(252, 211, 77, 0.90);
      color: #FCD34D;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.54), 0 0 24px rgba(252, 211, 77, 0.28);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1068px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-pink { color: #EC4899; }
    .hook-headline .hl-gold { color: #FCD34D; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      top: 1200px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(33, 18, 28, 0.95);
      padding: 20px 18px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.55);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(236, 72, 153, 0.88); }
    .compare-card.c2 { border-color: rgba(252, 211, 77, 0.88); }
    .compare-card.c3 { border-color: rgba(156, 163, 175, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(236, 72, 153, 0.16); color: #EC4899; font-size: 18px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(252, 211, 77, 0.18); color: #FCD34D; font-size: 18px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(156, 163, 175, 0.18); color: #FDF2F8; font-size: 18px; padding: 6px 12px; }
    .compare-title { font-size: 30px; margin-top: 10px; color: var(--ink); line-height: 1.12; }
    .compare-desc { font-size: 21px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions */
    .caption-zone {
      position: absolute;
      left: 48px;
      right: 48px;
      bottom: 205px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 52px;
      line-height: 1.22;
      font-weight: 800;
      text-align: center;
      max-width: 984px;
      white-space: normal;
      overflow: visible;
    }
    .caption-v2 .word.active {
      color: #FCD34D;
      text-shadow: 0 0 26px rgba(252, 211, 77, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 56px;
      right: 56px;
      bottom: 58px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(253, 242, 248, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: Consolas, monospace;
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: "Segoe UI", sans-serif;
      font-size: 12px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .sw-chip.dark-txt { color: #120A10; }
  </style>
</head>
<body>
  <div class="stage-v2">
    <div class="ambient-bg"></div>
    <div class="ambient-vignette"></div>

    <!-- Ambient drifting stars & subtle mandala orbital rings -->
    <svg class="ambient-canvas" viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="610" r="390" fill="none" stroke="rgba(236,72,153,0.16)" stroke-width="2" stroke-dasharray="10 14" />
      <circle cx="540" cy="610" r="310" fill="none" stroke="rgba(252,211,77,0.16)" stroke-width="1.5" />
      <circle cx="540" cy="610" r="465" fill="none" stroke="rgba(253,242,248,0.06)" stroke-width="1.5" stroke-dasharray="4 18" />
      <circle cx="140" cy="240" r="3.5" fill="#FCD34D" opacity="0.58" />
      <circle cx="940" cy="210" r="2.8" fill="#EC4899" opacity="0.62" />
      <circle cx="195" cy="840" r="3.0" fill="#FDF2F8" opacity="0.34" />
      <circle cx="890" cy="790" r="3.2" fill="#FCD34D" opacity="0.50" />
      <circle cx="110" cy="1420" r="2.4" fill="#EC4899" opacity="0.38" />
      <circle cx="965" cy="1490" r="3.0" fill="#FCD34D" opacity="0.46" />
      <circle cx="310" cy="160" r="2.4" fill="#FDF2F8" opacity="0.35" />
      <circle cx="770" cy="155" r="2.5" fill="#EC4899" opacity="0.48" />
    </svg>

    <!-- Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC ART &amp; CULTURE</div>
    </div>

    <!-- Hero Visual Stage: Odissi, Pattachitra & Gita Govinda Cultural Emblem -->
    <div class="hero-stage">
      <div class="hero-halo"></div>
      <div class="hero-svg-fallback">
        <svg viewBox="0 0 1080 870" width="1080" height="870" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="culAura" cx="50%" cy="50%" r="46%">
              <stop offset="0%" stop-color="#EC4899" stop-opacity="0.36" />
              <stop offset="52%" stop-color="#FCD34D" stop-opacity="0.16" />
              <stop offset="100%" stop-color="#120A10" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="goldArc" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#FEF08A" />
              <stop offset="50%" stop-color="#FCD34D" />
              <stop offset="100%" stop-color="#D97706" />
            </linearGradient>
            <linearGradient id="pinkFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#F472B6" />
              <stop offset="55%" stop-color="#EC4899" />
              <stop offset="100%" stop-color="#9D174D" />
            </linearGradient>
            <linearGradient id="archFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#351C2D" />
              <stop offset="100%" stop-color="#1A0E16" />
            </linearGradient>
          </defs>

          <!-- Radiant Temple Art Aura -->
          <circle cx="540" cy="445" r="355" fill="url(#culAura)" />

          <!-- Outer Pattachitra Scalloped Floral Frame -->
          <circle cx="540" cy="445" r="286" fill="url(#archFill)" stroke="url(#goldArc)" stroke-width="5" />
          <circle cx="540" cy="445" r="264" fill="none" stroke="#EC4899" stroke-width="3" stroke-dasharray="14 10" opacity="0.82" />
          <circle cx="540" cy="445" r="240" fill="none" stroke="#FCD34D" stroke-width="1.5" opacity="0.45" />

          <!-- Lotus Petals Ring (8 symmetrical temple motifs) -->
          <g opacity="0.28" fill="#EC4899">
            <ellipse cx="540" cy="200" rx="18" ry="38" />
            <ellipse cx="540" cy="690" rx="18" ry="38" />
            <ellipse cx="295" cy="445" rx="38" ry="18" />
            <ellipse cx="785" cy="445" rx="38" ry="18" />
            <ellipse cx="367" cy="272" rx="18" ry="38" transform="rotate(-45 367 272)" />
            <ellipse cx="713" cy="618" rx="18" ry="38" transform="rotate(-45 713 618)" />
            <ellipse cx="713" cy="272" rx="18" ry="38" transform="rotate(45 713 272)" />
            <ellipse cx="367" cy="618" rx="18" ry="38" transform="rotate(45 367 618)" />
          </g>

          <!-- Stylized Odissi Temple Dancer Silhouette in Tribhanga Posture (Center) -->
          <g transform="translate(540, 448)">
            <!-- Silver Odissi Crown (Tahia) -->
            <path d="M-26 -144 L0 -186 L26 -144 Z" fill="url(#goldArc)" />
            <circle cx="0" cy="-190" r="8" fill="#FDF2F8" />
            <!-- Head -->
            <circle cx="-6" cy="-120" r="24" fill="#FDF2F8" />
            <!-- Graceful Raised Arms (Mudra Arc) -->
            <path d="M-12 -82 C-58 -118, -96 -96, -110 -46" stroke="#FCD34D" stroke-width="11" stroke-linecap="round" fill="none" />
            <path d="M12 -82 C62 -68, 92 -106, 108 -142" stroke="#FCD34D" stroke-width="11" stroke-linecap="round" fill="none" />
            <circle cx="-112" cy="-42" r="9" fill="#EC4899" />
            <circle cx="110" cy="-146" r="9" fill="#EC4899" />
            <!-- Torso & S-curve Tribhanga Body -->
            <path d="M-26 -86 Q-6 -40 16 -6 L-28 24 Q-32 -28 -26 -86 Z" fill="url(#pinkFill)" />
            <path d="M22 -86 Q4 -40 16 -6 L34 24 Q34 -28 22 -86 Z" fill="url(#pinkFill)" />
            <!-- Flared Odissi Pleated Fan Skirt -->
            <path d="M-32 16 L36 16 L76 116 Q0 144 -76 116 Z" fill="url(#pinkFill)" stroke="#FCD34D" stroke-width="3" />
            <path d="M0 18 L0 128 M-24 20 L-44 122 M24 20 L44 122" stroke="#FCD34D" stroke-width="2" opacity="0.7" />
            <!-- Bent Knees & Feet -->
            <path d="M-40 120 L-58 156 L-36 162" stroke="#FDF2F8" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none" />
            <path d="M40 120 L58 156 L36 162" stroke="#FDF2F8" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" fill="none" />
            <!-- Delicate Tribhanga 3-bend guideline -->
            <path d="M-8 -122 C-24 -76, 36 -20, -2 72 C-22 118, -32 140, -40 156" stroke="#FCD34D" stroke-width="2.5" stroke-dasharray="6 8" opacity="0.75" fill="none" />
          </g>

          <!-- Left Orbit Icon: Pattachitra Scroll Brush -->
          <g transform="translate(268, 445)">
            <rect x="-44" y="-58" width="88" height="116" rx="16" fill="#21121C" stroke="#EC4899" stroke-width="3.5" />
            <rect x="-32" y="-44" width="64" height="88" rx="8" fill="#351C2D" stroke="#FCD34D" stroke-width="2" />
            <circle cx="0" cy="-12" r="14" fill="#FCD34D" />
            <circle cx="-12" cy="18" r="6" fill="#EC4899" />
            <circle cx="0" cy="18" r="6" fill="#FDF2F8" />
            <circle cx="12" cy="18" r="6" fill="#EC4899" />
          </g>

          <!-- Right Orbit Icon: Gita Govinda Palm-Leaf Pothi & Lamp -->
          <g transform="translate(812, 445)">
            <rect x="-54" y="-36" width="108" height="72" rx="14" fill="#21121C" stroke="#FCD34D" stroke-width="3.5" />
            <line x1="-38" y1="-12" x2="38" y2="-12" stroke="#FCD34D" stroke-width="4" stroke-linecap="round" />
            <line x1="-38" y1="4" x2="26" y2="4" stroke="#EC4899" stroke-width="4" stroke-linecap="round" />
            <line x1="-38" y1="20" x2="34" y2="20" stroke="#FDF2F8" stroke-width="3" stroke-linecap="round" opacity="0.7" />
            <!-- Glowing Oil Lamp Flame above Pothi -->
            <path d="M0 -84 C14 -66, 12 -52, 0 -46 C-12 -52, -14 -66, 0 -84 Z" fill="#FCD34D" />
            <path d="M0 -74 C6 -64, 6 -56, 0 -52 C-6 -56, -6 -64, 0 -74 Z" fill="#FDF2F8" />
          </g>

          <!-- Pedestal Base Tag -->
          <rect x="330" y="756" width="420" height="58" rx="29" fill="#21121C" stroke="#FCD34D" stroke-width="2.5" />
          <text x="540" y="794" text-anchor="middle" fill="#FCD34D" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="800" letter-spacing="2">PURI LIVING HERITAGE</text>

          <!-- Non-crossing Dashed Leader Lines -->
          <line x1="255" y1="168" x2="425" y2="288" stroke="#EC4899" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="425" cy="288" r="8" fill="#EC4899" />

          <line x1="825" y1="168" x2="655" y2="288" stroke="#FCD34D" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="655" cy="288" r="8" fill="#FCD34D" />
        </svg>
      </div>

      <!-- Callout Pills -->
      <div class="callout-pill coral" style="left:48px; top:76px;">ODISSI &amp; PATTACHITRA</div>
      <div class="callout-pill gold" style="right:48px; top:76px;">GITA GOVINDA</div>
    </div>

    <!-- Scene 1 Key Hook Headline -->
    <div class="hook-headline">
      <span class="hl-pink">Odissi</span>, <span class="hl-gold">Pattachitra</span> &amp; Literature —<br />
      Sabka seedha connection Puri Mandir se!
    </div>

    <!-- 3-Pillar Preview Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">DANCE</div>
        <div class="compare-title">Odissi</div>
        <div class="compare-desc">Mahari seva &amp; Gotipua acrobats</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">ART</div>
        <div class="compare-title">Pattachitra</div>
        <div class="compare-desc">Raghurajpur cloth scrolls</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">TEXT</div>
        <div class="compare-title">Literature</div>
        <div class="compare-desc">Gita Govinda &amp; Panchasakhas</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Odissi</span> <span class="word">aur</span> <span class="word active">Pattachitra</span> <span class="word">ka</span><br />
        <span class="word">janm</span> <span class="word">Puri</span> <span class="word">Mandir</span> <span class="word">se</span> <span class="word">juda</span> <span class="word">hai!</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#120A10"}"><span class="lbl">bg</span>${p.bg || "#120A10"}</div>
      <div class="sw-chip" style="background:${p.surface || "#21121C"}"><span class="lbl">surface</span>${p.surface || "#21121C"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#EC4899"}"><span class="lbl">primary</span>${p.primary || "#EC4899"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#FCD34D"}"><span class="lbl">secondary</span>${p.secondary || "#FCD34D"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#FDF2F8"}"><span class="lbl">text</span>${p.text || "#FDF2F8"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#9CA3AF"}"><span class="lbl">muted</span>${p.muted || "#9CA3AF"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri11HeritageHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    ${fs.readFileSync(path.join(process.cwd(), "src/templates/v2/base.css"), "utf8")}
    :root {
      --bg: ${p.bg || "#0A1118"};
      --bg-deep: #050A0F;
      --surface: ${p.surface || "#13202C"};
      --surface-hi: #1B2D3D;
      --border: rgba(56, 189, 248, 0.42);

      --ink: ${p.text || "#F8FAFC"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #050A0F;

      --cyan: ${p.primary || "#38BDF8"};
      --coral: ${p.primary || "#38BDF8"};
      --gold: ${p.secondary || "#F59E0B"};
      --mint: ${p.primary || "#38BDF8"};
      --glow-warm: rgba(245, 158, 11, 0.24);
      --glow-warm-soft: rgba(245, 158, 11, 0.14);
      --glow-cool: rgba(56, 189, 248, 0.24);
    }

    .stage-v2 {
      background: #0A1118;
    }
    .ambient-bg {
      background:
        radial-gradient(ellipse 72% 48% at 50% 34%, rgba(56, 189, 248, 0.20) 0%, rgba(10, 17, 24, 0) 70%),
        radial-gradient(ellipse 68% 42% at 50% 78%, rgba(245, 158, 11, 0.14) 0%, rgba(10, 17, 24, 0) 72%),
        radial-gradient(circle at 50% 42%, #13202C 0%, #0A1118 68%, #050A0F 100%);
    }
    .blueprint-grid {
      position: absolute;
      inset: 0;
      z-index: 1;
      opacity: 0.22;
      background-image:
        linear-gradient(to right, rgba(56, 189, 248, 0.24) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(56, 189, 248, 0.24) 1px, transparent 1px);
      background-size: 72px 72px;
      pointer-events: none;
    }
    .topbar-v2 {
      top: 72px;
    }
    .topic-pill {
      background: rgba(19, 32, 44, 0.95);
      border: 2.5px solid rgba(56, 189, 248, 0.85);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.62), 0 0 34px rgba(56, 189, 248, 0.26);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 44px;
    }
    .topic-pill::before {
      background: var(--gold);
      box-shadow: 0 0 18px rgba(245, 158, 11, 0.95);
    }

    .hero-stage {
      top: 170px;
      height: 850px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(19, 32, 44, 0.95);
    }
    .callout-pill.cyan {
      border-color: rgba(56, 189, 248, 0.92);
      color: #38BDF8;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.56), 0 0 24px rgba(56, 189, 248, 0.30);
    }
    .callout-pill.gold {
      border-color: rgba(245, 158, 11, 0.92);
      color: #F59E0B;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.56), 0 0 24px rgba(245, 158, 11, 0.28);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      top: 1044px;
      text-align: center;
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-cyan { color: #38BDF8; }
    .hook-headline .hl-gold { color: #F59E0B; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      top: 1180px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
    }
    .compare-card.preview-card {
      background: rgba(19, 32, 44, 0.96);
      padding: 24px 26px;
      min-height: 0;
      height: auto;
      border-radius: 28px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.56);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(245, 158, 11, 0.90); }
    .compare-card.c2 { border-color: rgba(56, 189, 248, 0.90); }
    .compare-card.c1 .compare-badge { background: rgba(245, 158, 11, 0.16); color: #F59E0B; font-size: 22px; padding: 6px 14px; }
    .compare-card.c2 .compare-badge { background: rgba(56, 189, 248, 0.16); color: #38BDF8; font-size: 22px; padding: 6px 14px; }
    .compare-title { font-size: 36px; margin-top: 12px; color: var(--ink); line-height: 1.12; font-weight: 800; }
    .compare-desc { font-size: 26px; margin-top: 8px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions; max 2 short lines, mobile-first size */
    .caption-zone {
      position: absolute;
      left: 44px;
      right: 44px;
      bottom: 185px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 62px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 992px;
      white-space: normal;
      overflow: visible;
    }
    .caption-v2 .word.active {
      color: #F59E0B;
      text-shadow: 0 0 28px rgba(245, 158, 11, 0.72);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      bottom: 56px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(248, 250, 252, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: Consolas, monospace;
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.45);
    }
    .sw-chip .lbl {
      font-family: "Segoe UI", sans-serif;
      font-size: 12px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .sw-chip.dark-txt { color: #0A1118; }
  </style>
</head>
<body>
  <div class="stage-v2">
    <div class="ambient-bg"></div>
    <div class="blueprint-grid"></div>
    <div class="ambient-vignette"></div>

    <!-- Ambient drifting blueprint stars & concentric orbital arcs -->
    <svg class="ambient-canvas" viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="595" r="400" fill="none" stroke="rgba(56,189,248,0.18)" stroke-width="2" stroke-dasharray="12 12" />
      <circle cx="540" cy="595" r="320" fill="none" stroke="rgba(245,158,11,0.16)" stroke-width="1.5" />
      <circle cx="540" cy="595" r="470" fill="none" stroke="rgba(248,250,252,0.06)" stroke-width="1.5" stroke-dasharray="4 18" />
      <circle cx="130" cy="230" r="3.4" fill="#38BDF8" opacity="0.62" />
      <circle cx="945" cy="215" r="3.0" fill="#F59E0B" opacity="0.60" />
      <circle cx="190" cy="830" r="2.8" fill="#F8FAFC" opacity="0.34" />
      <circle cx="895" cy="795" r="3.2" fill="#38BDF8" opacity="0.52" />
      <circle cx="115" cy="1440" r="2.6" fill="#F59E0B" opacity="0.38" />
      <circle cx="960" cy="1490" r="3.0" fill="#38BDF8" opacity="0.46" />
    </svg>

    <!-- Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <div class="topic-pill">OPSC HERITAGE</div>
    </div>

    <!-- Hero Visual Stage: Puri Shikhara inside 75m Conservation Blueprint Ring -->
    <div class="hero-stage">
      <div class="hero-halo"></div>
      <div class="hero-svg-fallback">
        <svg viewBox="0 0 1080 850" width="1080" height="850" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="herAura" cx="50%" cy="50%" r="48%">
              <stop offset="0%" stop-color="#38BDF8" stop-opacity="0.30" />
              <stop offset="56%" stop-color="#F59E0B" stop-opacity="0.14" />
              <stop offset="100%" stop-color="#0A1118" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="stoneGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FCD34D" />
              <stop offset="50%" stop-color="#F59E0B" />
              <stop offset="100%" stop-color="#B45309" />
            </linearGradient>
            <linearGradient id="bpFrame" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#192B3B" />
              <stop offset="100%" stop-color="#0C1620" />
            </linearGradient>
          </defs>

          <!-- Radiant Aura -->
          <circle cx="540" cy="435" r="350" fill="url(#herAura)" />

          <!-- Outer 75m Parikrama Corridor Buffer Ring -->
          <circle cx="540" cy="435" r="282" fill="url(#bpFrame)" stroke="#38BDF8" stroke-width="5" />
          <circle cx="540" cy="435" r="258" fill="none" stroke="#38BDF8" stroke-width="2.5" stroke-dasharray="14 10" opacity="0.82" />
          <circle cx="540" cy="435" r="218" fill="none" stroke="#F59E0B" stroke-width="2.5" opacity="0.62" />

          <!-- Blueprint Compass Ticks -->
          <line x1="540" y1="140" x2="540" y2="168" stroke="#38BDF8" stroke-width="3" />
          <line x1="540" y1="702" x2="540" y2="730" stroke="#38BDF8" stroke-width="3" />
          <line x1="245" y1="435" x2="273" y2="435" stroke="#38BDF8" stroke-width="3" />
          <line x1="807" y1="435" x2="835" y2="435" stroke="#38BDF8" stroke-width="3" />

          <!-- Meghanada Prachira Wall Base (~22 ft) -->
          <rect x="366" y="542" width="348" height="32" rx="6" fill="#1E3142" stroke="#38BDF8" stroke-width="3" />
          <path d="M366 542 L386 522 L406 542 L426 522 L446 542 L466 522 L486 542 L506 522 L526 542 L546 522 L566 542 L586 522 L606 542 L626 522 L646 542 L666 522 L686 542 L706 522 L714 530" stroke="#F59E0B" stroke-width="2.5" opacity="0.8" fill="none" />

          <!-- Iconic Puri Jagannath Rekha Deula Shikhara Silhouette -->
          <g transform="translate(540, 542)">
            <!-- Nilachakra & Flag -->
            <circle cx="0" cy="-312" r="18" fill="none" stroke="#F8FAFC" stroke-width="4" />
            <line x1="0" y1="-330" x2="0" y2="-294" stroke="#F8FAFC" stroke-width="3" />
            <line x1="-18" y1="-312" x2="18" y2="-312" stroke="#F8FAFC" stroke-width="3" />
            <path d="M18 -318 L72 -306 L18 -294 Z" fill="#38BDF8" />
            <!-- Kalasha & Amalaka -->
            <ellipse cx="0" cy="-276" rx="28" ry="12" fill="url(#stoneGrad)" />
            <rect x="-20" y="-264" width="40" height="14" rx="4" fill="#B45309" />
            <!-- Curvilinear Rekha Deula Tower -->
            <path d="M-76 0 L-72 -120 Q-66 -212 -32 -254 L32 -254 Q66 -212 72 -120 L76 0 Z" fill="url(#stoneGrad)" stroke="#F8FAFC" stroke-width="3" />
            <!-- Subtle horizontal architectural tiers (Khondalite courses) -->
            <line x1="-70" y1="-60" x2="70" y2="-60" stroke="#0A1118" stroke-width="3" opacity="0.45" />
            <line x1="-66" y1="-112" x2="66" y2="-112" stroke="#0A1118" stroke-width="3" opacity="0.45" />
            <line x1="-58" y1="-162" x2="58" y2="-162" stroke="#0A1118" stroke-width="3" opacity="0.45" />
            <line x1="-46" y1="-210" x2="46" y2="-210" stroke="#0A1118" stroke-width="3" opacity="0.45" />
            <!-- Side Pidha Deula (Jagamohana) -->
            <path d="M-138 0 L-134 -68 L-84 -102 L-74 -68 L-74 0 Z" fill="#D97706" stroke="#F8FAFC" stroke-width="2.5" />
            <path d="M74 0 L74 -68 L84 -102 L134 -68 L138 0 Z" fill="#D97706" stroke="#F8FAFC" stroke-width="2.5" />
            <!-- Sanctum Arch Doorway -->
            <path d="M-20 0 L-20 -48 Q0 -70 20 -48 L20 0 Z" fill="#0A1118" stroke="#38BDF8" stroke-width="2.5" />
          </g>

          <!-- Deflected Coastal Wind / Salt-Air Vector Arcs (Left) -->
          <path d="M210 385 Q275 385 316 345" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="8 8" />
          <path d="M195 435 Q270 435 310 435" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" fill="none" />
          <path d="M210 485 Q275 485 316 525" stroke="#38BDF8" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="8 8" />

          <!-- Shield & Sensor Pulse Arcs (Right) -->
          <path d="M768 355 A120 120 0 0 1 768 515" stroke="#F59E0B" stroke-width="4" stroke-linecap="round" fill="none" stroke-dasharray="10 8" />
          <circle cx="808" cy="435" r="10" fill="#F59E0B" />
          <circle cx="808" cy="435" r="22" fill="none" stroke="#F59E0B" stroke-width="2.5" opacity="0.55" />

          <!-- Dimension Bracket Badge -->
          <rect x="295" y="742" width="490" height="58" rx="29" fill="#13202C" stroke="#38BDF8" stroke-width="2.5" />
          <text x="540" y="780" text-anchor="middle" fill="#38BDF8" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" letter-spacing="2">75M PARIKRAMA BLUEPRINT</text>

          <!-- Non-crossing Dashed Leader Lines -->
          <line x1="255" y1="168" x2="415" y2="285" stroke="#38BDF8" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="415" cy="285" r="8" fill="#38BDF8" />

          <line x1="825" y1="168" x2="665" y2="285" stroke="#F59E0B" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="665" cy="285" r="8" fill="#F59E0B" />
        </svg>
      </div>

      <!-- Callout Pills -->
      <div class="callout-pill cyan" style="left:48px; top:70px;">75M BUFFER ZONE</div>
      <div class="callout-pill gold" style="right:48px; top:70px;">ASI PROTECTION</div>
    </div>

    <!-- Scene 1 Key Hook Headline -->
    <div class="hook-headline">
      Salt air aur cyclone se <span class="hl-gold">12th-century Mandir</span><br />
      ko <span class="hl-cyan">modern conservation</span> kaise bacha raha hai?
    </div>

    <!-- 2-Column Synthesis Preview Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">TRADITIONAL</div>
        <div class="compare-title">Khondalite Care</div>
        <div class="compare-desc">Lime-plaster removal &amp; rituals</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">MODERN</div>
        <div class="compare-title">Parikrama Zone</div>
        <div class="compare-desc">75m buffer, safety &amp; amenities</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Puri</span> <span class="word">Mandir</span> <span class="word">ko</span> <span class="word active">salt</span> <span class="word active">air</span><br />
        <span class="word">se</span> <span class="word">kaise</span> <span class="word">bachaya</span> <span class="word">jaata</span> <span class="word">hai?</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0A1118"}"><span class="lbl">bg</span>${p.bg || "#0A1118"}</div>
      <div class="sw-chip" style="background:${p.surface || "#13202C"}"><span class="lbl">surface</span>${p.surface || "#13202C"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#38BDF8"}"><span class="lbl">primary</span>${p.primary || "#38BDF8"}</div>
      <div class="sw-chip dark-txt" style="background:${p.secondary || "#F59E0B"}"><span class="lbl">secondary</span>${p.secondary || "#F59E0B"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#F8FAFC"}"><span class="lbl">text</span>${p.text || "#F8FAFC"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const puri12RevisionHtml = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <style>
    ${fs.readFileSync(path.join(process.cwd(), "src/templates/v2/base.css"), "utf8")}
    :root {
      --bg: ${p.bg || "#0B0B10"};
      --bg-deep: #050508;
      --surface: ${p.surface || "#171722"};
      --surface-hi: #222233;
      --border: rgba(245, 158, 11, 0.45);

      --ink: ${p.text || "#FAFAFA"};
      --muted: ${p.muted || "#94A3B8"};
      --deep-ink: #0B0B10;

      --cyan: ${p.secondary || "#8B5CF6"};
      --coral: ${p.primary || "#F59E0B"};
      --gold: ${p.primary || "#F59E0B"};
      --mint: ${p.secondary || "#8B5CF6"};
      --glow-warm: rgba(245, 158, 11, 0.28);
      --glow-warm-soft: rgba(245, 158, 11, 0.16);
      --glow-cool: rgba(139, 92, 246, 0.28);
    }

    .stage-v2 {
      background: #0B0B10;
    }
    .ambient-bg {
      background:
        radial-gradient(ellipse 74% 48% at 50% 34%, rgba(245, 158, 11, 0.20) 0%, rgba(11, 11, 16, 0) 70%),
        radial-gradient(ellipse 68% 42% at 50% 78%, rgba(139, 92, 246, 0.20) 0%, rgba(11, 11, 16, 0) 72%),
        radial-gradient(circle at 50% 42%, #171722 0%, #0B0B10 68%, #050508 100%);
    }
    .finale-grid {
      position: absolute;
      inset: 0;
      z-index: 1;
      opacity: 0.18;
      background-image:
        linear-gradient(to right, rgba(139, 92, 246, 0.28) 1px, transparent 1px),
        linear-gradient(to bottom, rgba(139, 92, 246, 0.28) 1px, transparent 1px);
      background-size: 72px 72px;
      pointer-events: none;
    }
    .topbar-v2 {
      top: 72px;
    }
    .topic-pill {
      background: rgba(23, 23, 34, 0.96);
      border: 2.5px solid rgba(245, 158, 11, 0.88);
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.68), 0 0 38px rgba(245, 158, 11, 0.28);
      color: var(--ink);
      font-size: 46px;
      font-weight: 800;
      letter-spacing: 0.11em;
      padding: 18px 44px;
    }
    .topic-pill::before {
      display: none;
    }

    .hero-stage {
      top: 170px;
      height: 850px;
    }
    .hero-svg-fallback {
      display: block !important;
      width: 100%;
      height: 100%;
    }

    .callout-pill {
      font-size: 32px;
      font-weight: 800;
      padding: 15px 26px;
      background: rgba(23, 23, 34, 0.96);
    }
    .callout-pill.gold {
      border-color: rgba(245, 158, 11, 0.94);
      color: #F59E0B;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.58), 0 0 26px rgba(245, 158, 11, 0.30);
    }
    .callout-pill.cyan {
      border-color: rgba(139, 92, 246, 0.94);
      color: #C4B5FD;
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.58), 0 0 26px rgba(139, 92, 246, 0.34);
    }

    .hook-headline {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      top: 1044px;
      text-align: center;
      font-size: 42px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
      line-height: 1.24;
    }
    .hook-headline .hl-gold { color: #F59E0B; }
    .hook-headline .hl-violet { color: #A78BFA; }

    .compare-grid.preview-strip {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      top: 1180px;
      bottom: auto;
      height: auto;
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 16px;
    }
    .compare-card.preview-card {
      background: rgba(23, 23, 34, 0.96);
      padding: 22px 20px;
      min-height: 0;
      height: auto;
      border-radius: 26px;
      border-width: 2.5px;
      box-shadow: 0 16px 40px rgba(0, 0, 0, 0.58);
      align-items: flex-start;
      text-align: left;
    }
    .compare-card.c1 { border-color: rgba(245, 158, 11, 0.92); }
    .compare-card.c2 { border-color: rgba(139, 92, 246, 0.92); }
    .compare-card.c3 { border-color: rgba(245, 158, 11, 0.72); }
    .compare-card.c1 .compare-badge { background: rgba(245, 158, 11, 0.16); color: #F59E0B; font-size: 20px; padding: 6px 12px; }
    .compare-card.c2 .compare-badge { background: rgba(139, 92, 246, 0.18); color: #C4B5FD; font-size: 20px; padding: 6px 12px; }
    .compare-card.c3 .compare-badge { background: rgba(245, 158, 11, 0.14); color: #FBBF24; font-size: 20px; padding: 6px 12px; }
    .compare-title { font-size: 30px; margin-top: 10px; color: var(--ink); line-height: 1.14; font-weight: 800; }
    .compare-desc { font-size: 22px; margin-top: 6px; color: var(--muted); line-height: 1.28; }

    /* NO .dot-progress bar above captions; max 2 short lines, mobile-first size */
    .caption-zone {
      position: absolute;
      left: 44px;
      right: 44px;
      bottom: 185px;
      width: auto;
      text-align: center;
      display: flex;
      justify-content: center;
    }
    .caption-v2 {
      font-size: 62px;
      line-height: 1.18;
      font-weight: 800;
      text-align: center;
      max-width: 992px;
      white-space: normal;
      overflow: visible;
    }
    .caption-v2 .word.active {
      color: #F59E0B;
      text-shadow: 0 0 28px rgba(245, 158, 11, 0.78);
    }

    .palette-bar {
      position: absolute;
      z-index: 6;
      left: 52px;
      right: 52px;
      bottom: 56px;
      display: flex;
      gap: 12px;
      align-items: center;
    }
    .sw-chip {
      flex: 1;
      height: 70px;
      border-radius: 16px;
      border: 1.5px solid rgba(250, 250, 250, 0.22);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      font-family: Consolas, monospace;
      font-size: 17px;
      font-weight: 800;
      color: var(--ink);
      box-shadow: 0 8px 20px rgba(0, 0, 0, 0.48);
    }
    .sw-chip .lbl {
      font-family: "Segoe UI", sans-serif;
      font-size: 12px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      opacity: 0.85;
    }
    .sw-chip.dark-txt { color: #0B0B10; }
  </style>
</head>
<body>
  <div class="stage-v2">
    <div class="ambient-bg"></div>
    <div class="finale-grid"></div>
    <div class="ambient-vignette"></div>

    <!-- Ambient drifting finale particles & concentric orbital rings -->
    <svg class="ambient-canvas" viewBox="0 0 1080 1920" width="1080" height="1920" xmlns="http://www.w3.org/2000/svg">
      <circle cx="540" cy="595" r="405" fill="none" stroke="rgba(245,158,11,0.20)" stroke-width="2" stroke-dasharray="12 12" />
      <circle cx="540" cy="595" r="325" fill="none" stroke="rgba(139,92,246,0.22)" stroke-width="1.5" />
      <circle cx="540" cy="595" r="475" fill="none" stroke="rgba(250,250,250,0.06)" stroke-width="1.5" stroke-dasharray="4 18" />
      <circle cx="128" cy="228" r="3.4" fill="#F59E0B" opacity="0.72" />
      <circle cx="948" cy="212" r="3.2" fill="#8B5CF6" opacity="0.72" />
      <circle cx="188" cy="832" r="2.8" fill="#FAFAFA" opacity="0.38" />
      <circle cx="892" cy="792" r="3.2" fill="#F59E0B" opacity="0.60" />
      <circle cx="118" cy="1445" r="2.8" fill="#8B5CF6" opacity="0.46" />
      <circle cx="958" cy="1495" r="3.0" fill="#F59E0B" opacity="0.52" />
    </svg>

    <!-- Clean Consistent Top Topic Pill -->
    <div class="topbar-v2">
      <div class="topic-pill">• OPSC REVISION</div>
    </div>

    <!-- Hero Visual Stage: Royal Finale Medallion with 10 Orbital Fact Nodes -->
    <div class="hero-stage">
      <div class="hero-halo"></div>
      <div class="hero-svg-fallback">
        <svg viewBox="0 0 1080 850" width="1080" height="850" fill="none" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <radialGradient id="finAura" cx="50%" cy="50%" r="48%">
              <stop offset="0%" stop-color="#F59E0B" stop-opacity="0.34" />
              <stop offset="56%" stop-color="#8B5CF6" stop-opacity="0.20" />
              <stop offset="100%" stop-color="#0B0B10" stop-opacity="0" />
            </radialGradient>
            <linearGradient id="finGold" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FDE68A" />
              <stop offset="48%" stop-color="#F59E0B" />
              <stop offset="100%" stop-color="#B45309" />
            </linearGradient>
            <linearGradient id="finFrame" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#222233" />
              <stop offset="100%" stop-color="#0F0F18" />
            </linearGradient>
          </defs>

          <!-- Radiant Aura -->
          <circle cx="540" cy="435" r="360" fill="url(#finAura)" />

          <!-- Outer Finale Medallion Ring -->
          <circle cx="540" cy="435" r="286" fill="url(#finFrame)" stroke="#F59E0B" stroke-width="5" />
          <circle cx="540" cy="435" r="260" fill="none" stroke="#8B5CF6" stroke-width="2.5" stroke-dasharray="14 10" opacity="0.88" />
          <circle cx="540" cy="435" r="214" fill="none" stroke="#F59E0B" stroke-width="2" opacity="0.55" />

          <!-- 10 Numbered Orbital Fact Nodes (representing the 10 rapid-fire exam facts) -->
          <g font-family="Segoe UI, Arial, sans-serif" font-size="20" font-weight="800" text-anchor="middle">
            <g transform="translate(540,149)"><circle r="22" fill="#171722" stroke="#F59E0B" stroke-width="3"/><text y="7" fill="#FAFAFA">1</text></g>
            <g transform="translate(708,204)"><circle r="22" fill="#171722" stroke="#8B5CF6" stroke-width="3"/><text y="7" fill="#FAFAFA">2</text></g>
            <g transform="translate(812,347)"><circle r="22" fill="#171722" stroke="#F59E0B" stroke-width="3"/><text y="7" fill="#FAFAFA">3</text></g>
            <g transform="translate(812,523)"><circle r="22" fill="#171722" stroke="#8B5CF6" stroke-width="3"/><text y="7" fill="#FAFAFA">4</text></g>
            <g transform="translate(708,666)"><circle r="22" fill="#171722" stroke="#F59E0B" stroke-width="3"/><text y="7" fill="#FAFAFA">5</text></g>
            <g transform="translate(540,721)"><circle r="22" fill="#171722" stroke="#8B5CF6" stroke-width="3"/><text y="7" fill="#FAFAFA">6</text></g>
            <g transform="translate(372,666)"><circle r="22" fill="#171722" stroke="#F59E0B" stroke-width="3"/><text y="7" fill="#FAFAFA">7</text></g>
            <g transform="translate(268,523)"><circle r="22" fill="#171722" stroke="#8B5CF6" stroke-width="3"/><text y="7" fill="#FAFAFA">8</text></g>
            <g transform="translate(268,347)"><circle r="22" fill="#171722" stroke="#F59E0B" stroke-width="3"/><text y="7" fill="#FAFAFA">9</text></g>
            <g transform="translate(372,204)"><circle r="24" fill="#F59E0B" stroke="#FAFAFA" stroke-width="3"/><text y="7" fill="#0B0B10">10</text></g>
          </g>

          <!-- Iconic Champion Gold Puri Jagannath Shikhara Crest -->
          <g transform="translate(540, 560)">
            <!-- Nilachakra & Flag -->
            <circle cx="0" cy="-296" r="18" fill="none" stroke="#FAFAFA" stroke-width="4" />
            <line x1="0" y1="-314" x2="0" y2="-278" stroke="#FAFAFA" stroke-width="3" />
            <line x1="-18" y1="-296" x2="18" y2="-296" stroke="#FAFAFA" stroke-width="3" />
            <path d="M18 -302 L74 -290 L18 -278 Z" fill="#8B5CF6" />
            <!-- Kalasha & Amalaka -->
            <ellipse cx="0" cy="-260" rx="28" ry="12" fill="url(#finGold)" />
            <rect x="-20" y="-248" width="40" height="14" rx="4" fill="#B45309" />
            <!-- Curvilinear Rekha Deula Tower -->
            <path d="M-74 0 L-70 -114 Q-64 -202 -30 -238 L30 -238 Q64 -202 70 -114 L74 0 Z" fill="url(#finGold)" stroke="#FAFAFA" stroke-width="3" />
            <line x1="-68" y1="-56" x2="68" y2="-56" stroke="#0B0B10" stroke-width="3" opacity="0.45" />
            <line x1="-64" y1="-108" x2="64" y2="-108" stroke="#0B0B10" stroke-width="3" opacity="0.45" />
            <line x1="-56" y1="-156" x2="56" y2="-156" stroke="#0B0B10" stroke-width="3" opacity="0.45" />
            <line x1="-44" y1="-200" x2="44" y2="-200" stroke="#0B0B10" stroke-width="3" opacity="0.45" />
            <!-- Side Pidha Deula -->
            <path d="M-130 0 L-126 -64 L-80 -96 L-72 -64 L-72 0 Z" fill="#8B5CF6" stroke="#FAFAFA" stroke-width="2.5" opacity="0.92" />
            <path d="M72 0 L72 -64 L80 -96 L126 -64 L130 0 Z" fill="#8B5CF6" stroke="#FAFAFA" stroke-width="2.5" opacity="0.92" />
            <!-- Sanctum Arch -->
            <path d="M-19 0 L-19 -46 Q0 -66 19 -46 L19 0 Z" fill="#0B0B10" stroke="#F59E0B" stroke-width="2.5" />
            <!-- Base Plinth -->
            <rect x="-152" y="0" width="304" height="18" rx="6" fill="#222233" stroke="#F59E0B" stroke-width="2.5" />
          </g>

          <!-- Dimension / Series Badge -->
          <rect x="285" y="762" width="510" height="58" rx="29" fill="#171722" stroke="#F59E0B" stroke-width="2.5" />
          <text x="540" y="800" text-anchor="middle" fill="#F59E0B" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" letter-spacing="2">PART 12 · MASTER REVISION</text>

          <!-- Non-crossing Dashed Leader Lines (stop cleanly outside orbital nodes) -->
          <line x1="215" y1="146" x2="295" y2="210" stroke="#F59E0B" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="295" cy="210" r="8" fill="#F59E0B" />

          <line x1="865" y1="146" x2="785" y2="210" stroke="#8B5CF6" stroke-width="3.5" stroke-dasharray="9 9" stroke-linecap="round" />
          <circle cx="785" cy="210" r="8" fill="#8B5CF6" />
        </svg>
      </div>

      <!-- Callout Pills -->
      <div class="callout-pill gold" style="left:48px; top:60px;">10 EXAM FACTS</div>
      <div class="callout-pill cyan" style="right:48px; top:60px;">MASTER FINALE</div>
    </div>

    <!-- Scene 1 Key Hook Headline -->
    <div class="hook-headline">
      OPSC ASO &amp; Prelims mein <span class="hl-gold">Puri Mandir</span> se<br />
      <span class="hl-violet">10 Rapid-Fire Facts</span> — 60s Master Revision!
    </div>

    <!-- 3-Column Finale Recap Strip -->
    <div class="compare-grid preview-strip">
      <div class="compare-card preview-card c1">
        <div class="compare-badge">HISTORY</div>
        <div class="compare-title">Origin &amp; Matha</div>
        <div class="compare-desc">Ganga, Savara &amp; Rigveda</div>
      </div>
      <div class="compare-card preview-card c2">
        <div class="compare-badge">RITUALS</div>
        <div class="compare-title">Rath &amp; Prasad</div>
        <div class="compare-desc">16/14/12w &amp; 752 hearths</div>
      </div>
      <div class="compare-card preview-card c3">
        <div class="compare-badge">POLITY</div>
        <div class="compare-title">Act &amp; Heritage</div>
        <div class="compare-desc">1955 SJTA &amp; 75m corridor</div>
      </div>
    </div>

    <!-- Roman Hinglish Caption (NO .dot-progress above captions, max 2 short lines) -->
    <div class="caption-zone">
      <div class="caption-v2">
        <span class="word">Ye</span> <span class="word active">10</span> <span class="word active">facts</span> <span class="word">baar-baar</span><br />
        <span class="word">exam</span> <span class="word">mein</span> <span class="word">pooche</span> <span class="word">jaate</span> <span class="word">hain!</span>
      </div>
    </div>

    <!-- Palette Swatch Footer -->
    <div class="palette-bar">
      <div class="sw-chip" style="background:${p.bg || "#0B0B10"}"><span class="lbl">bg</span>${p.bg || "#0B0B10"}</div>
      <div class="sw-chip" style="background:${p.surface || "#171722"}"><span class="lbl">surface</span>${p.surface || "#171722"}</div>
      <div class="sw-chip dark-txt" style="background:${p.primary || "#F59E0B"}"><span class="lbl">primary</span>${p.primary || "#F59E0B"}</div>
      <div class="sw-chip" style="background:${p.secondary || "#8B5CF6"}"><span class="lbl">secondary</span>${p.secondary || "#8B5CF6"}</div>
      <div class="sw-chip dark-txt" style="background:${p.text || "#FAFAFA"}"><span class="lbl">text</span>${p.text || "#FAFAFA"}</div>
      <div class="sw-chip dark-txt" style="background:${p.muted || "#94A3B8"}"><span class="lbl">muted</span>${p.muted || "#94A3B8"}</div>
    </div>
  </div>
</body>
</html>`;

  const html = topic === "indian-monsoon"
    ? indianMonsoonHtml
    : topic === "himalayas-origin"
      ? himalayasOriginHtml
    : topic === "pangaea-story"
      ? pangaeaStoryHtml
      : topic === "india-mini-continent"
        ? indiaMiniContinentHtml
        : topic === "rag-explained"
          ? ragPreviewHtml
          : topic === "puri-01-history"
            ? puri01HistoryHtml
            : topic === "puri-02-tribal-origins"
              ? puri02TribalOriginsHtml
              : topic === "puri-03-shankaracharya"
                ? puri03ShankaracharyaHtml
                : topic === "puri-04-architecture"
                  ? puri04ArchitectureHtml
                  : topic === "puri-05-nabakalebara"
                    ? puri05NabakalebaraHtml
                    : topic === "puri-06-rathyatra"
                      ? puri06RathyatraHtml
                      : topic === "puri-07-mahaprasad"
                        ? puri07MahaprasadHtml
                        : topic === "puri-08-mysteries"
                          ? puri08MysteriesHtml
                          : topic === "puri-09-administration"
                            ? puri09AdministrationHtml
                            : topic === "puri-10-culture"
                              ? puri10CultureHtml
                              : topic === "puri-11-heritage"
                                ? puri11HeritageHtml
                                : topic === "puri-12-revision"
                                  ? puri12RevisionHtml
              : `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${WIDTH}px; height: ${HEIGHT}px; overflow: hidden; }
  body {
    background: ${palette.ground};
    font-family: "Segoe UI", Arial, sans-serif;
    color: ${palette.ink};
  }
  .stage { position: relative; width: 100%; height: 100%; padding: 96px 84px; display: flex; flex-direction: column; }
  .sky {
    position: absolute; inset: 0;
    background:
      radial-gradient(900px 700px at 82% 10%, ${palette.accent}55 0%, transparent 62%),
      radial-gradient(1000px 900px at 8% 88%, ${palette.accent2}44 0%, transparent 60%),
      radial-gradient(600px 500px at 15% 18%, ${palette.glow}22 0%, transparent 65%),
      radial-gradient(1400px 1200px at 50% 55%, #ffffff08 0%, transparent 70%);
  }
  .dots {
    position: absolute; inset: 0; opacity: .35;
    background-image: radial-gradient(${palette.ink}14 2px, transparent 2px);
    background-size: 56px 56px;
  }
  .blob { position: absolute; border-radius: 999px; filter: blur(2px); }
  .b1 { width: 420px; height: 420px; right: -120px; top: 300px;
        background: linear-gradient(145deg, ${palette.accent}, ${palette.accent2});
        opacity: .22; box-shadow: 0 0 160px 40px ${palette.glow}55; }
  .b2 { width: 260px; height: 260px; left: -90px; top: 1080px;
        background: ${palette.accent2}; opacity: .16; box-shadow: 0 0 120px 30px ${palette.accent2}44; }
  .b3 { width: 140px; height: 140px; right: 120px; bottom: 420px; border-radius: 44px;
        background: ${palette.accent}; opacity: .3; box-shadow: 0 0 90px 20px ${palette.glow}66;
        transform: rotate(18deg); }
  .content { position: relative; display: flex; flex-direction: column; height: 100%; }
  .top { display: flex; align-items: center; justify-content: space-between; }
  .pill {
    display: inline-block; padding: 18px 30px; border-radius: 999px;
    border: 2px solid ${palette.ink}22; background: ${palette.ink}0d;
    font-size: 30px; letter-spacing: .14em; text-transform: uppercase; color: ${palette.muted};
  }
  .scene-tag {
    padding: 18px 28px; border-radius: 999px; font-size: 30px; font-weight: 700;
    color: ${palette.ground}; background: linear-gradient(120deg, ${palette.accent}, ${palette.accent2});
    box-shadow: 0 0 60px ${palette.glow}66;
  }
  .middle { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 60px; }
  .kicker { display: flex; align-items: center; gap: 24px; font-size: 32px; letter-spacing: .2em;
            text-transform: uppercase; color: ${palette.accent2}; font-weight: 700; }
  .kicker::before { content: ""; width: 74px; height: 6px; border-radius: 3px;
                    background: linear-gradient(90deg, ${palette.accent}, ${palette.accent2}); }
  .hook {
    font-size: 118px; line-height: 1.05; font-weight: 800; letter-spacing: -0.02em;
    text-wrap: balance;
    text-shadow: 0 0 70px ${palette.glow}44;
  }
  .hook .accent { color: ${palette.accent2}; }
  .card {
    border-radius: 44px; border: 2px solid ${palette.ink}1f;
    background: ${palette.ink}08; backdrop-filter: blur(6px);
    padding: 44px 48px; display: flex; align-items: center; gap: 36px;
  }
  .icon {
    width: 96px; height: 96px; border-radius: 28px; flex: none;
    background: radial-gradient(circle at 30% 30%, ${palette.accent2}, ${palette.accent});
    box-shadow: 0 0 60px ${palette.glow}88;
    display: flex; align-items: center; justify-content: center;
    font-size: 48px; font-weight: 800; color: ${palette.ground};
  }
  .card-text { font-size: 36px; line-height: 1.35; color: ${palette.muted}; }
  .card-text b { color: ${palette.ink}; }
  .bottom { display: flex; flex-direction: column; gap: 30px; }
  .swatches { display: flex; gap: 18px; }
  .sw { flex: 1; height: 84px; border-radius: 22px; border: 2px solid ${palette.ink}1a;
        display: flex; align-items: flex-end; padding: 12px 16px;
        font-size: 24px; font-family: Consolas, monospace; color: ${palette.ink}cc; }
  .footer { display: flex; justify-content: space-between; font-size: 28px; color: ${palette.muted};
            letter-spacing: .08em; text-transform: uppercase; }
  ${light ? `
  .sky, .blob { display: none; }
  .dots { opacity: 1; background-image: radial-gradient(#E2E8F0 2px, transparent 2px); }
  .scene-tag, .icon { background: ${palette.accent}; box-shadow: none; }
  .kicker { color: ${palette.ink}; }
  .kicker::before { background: ${palette.accent2}; }
  .hook { text-shadow: none; }
  .card { background: #F8FAFC; border-color: ${palette.ink}; }
  .equation { display: flex; align-items: center; justify-content: space-around; width: 100%; font-size: 46px; font-weight: 700; }
  .tile { display: grid; place-items: center; padding: 28px; border: 4px solid ${palette.ink}; border-radius: 30px; }
  .sw:nth-child(2), .sw:last-child { color: white; }
  ` : ""}
</style>
</head>
<body>
  <div class="stage">
    <div class="sky"></div>
    <div class="dots"></div>
    <div class="blob b1"></div>
    <div class="blob b2"></div>
    <div class="blob b3"></div>
    <div class="content">
      <div class="top">
        <span class="pill">${escapeHtml(title)}</span>
        <span class="scene-tag">Scene ${sceneNo} / ${totalScenes}</span>
      </div>
      <div class="middle">
        <div class="kicker">Palette preview</div>
        <div class="hook">${escapeHtml(hook)}</div>
        <div class="card">
          ${light ? `<div class="equation"><span class="tile" style="background:${palette.accent};color:white">AI</span> + <span class="tile" style="background:${palette.accent2}">Plugin</span> = <span class="tile" style="background:${palette.glow}">Upgrade</span></div>` : `<div class="icon">▶</div>
          <div class="card-text"><b>1080 × 1920</b> · 30 fps · flat-vector explainer<br />dark atmosphere · rounded shapes · glowing accents</div>`}
        </div>
      </div>
      <div class="bottom">
        <div class="swatches">
          <div class="sw" style="background:${palette.ground}">ground</div>
          <div class="sw" style="background:${palette.accent}">accent</div>
          <div class="sw" style="background:${palette.accent2}">accent2</div>
          ${light ? `<div class="sw" style="background:${palette.glow}">emerald</div>` : ""}
          <div class="sw" style="background:${palette.ink}">ink</div>
        </div>
        <div class="footer"><span>HyperFrames-Shorts</span><span>${escapeHtml(topic)}</span></div>
      </div>
    </div>
  </div>
</body>
</html>`;

  const browser = await puppeteer.launch({ headless: true, args: ["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"] });
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: WIDTH, height: HEIGHT, deviceScaleFactor: 1 });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready.then(() => true));
    await page.screenshot({ path: outFile, type: "png" });
  } finally {
    await browser.close();
  }

  console.log(`✓ Scene 1 preview: ${rel(outFile)}  (${WIDTH}x${HEIGHT})`);
} catch (err) {
  console.error(`\n✗ ${err.message}`);
  process.exit(1);
}
