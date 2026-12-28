/* ============================================================================
   HyperFrames-Shorts — Global v2 Motion Runtime (Deterministic GSAP)
   Zero Math.random() / Date.now() — safe for Puppeteer frame-by-frame seek.
   Supports:
     - Dual-mode hero (heroMode: "image" | "svg") with automatic SVG fallback
     - Seeded ambient drifting starfield + breathing halo + concentric rings
     - Continuous hero micro-animations (float, rotate, pulse, meter fills)
     - Dashed leader lines & circular zoom-in loupe connector
     - Word-by-word Roman Hinglish captions (max 2 short lines, gold active word)
     - Optional src/scenes/<topic>/scene.json override merge
   ============================================================================ */

(function () {
  "use strict";

  // Seeded Mulberry32 PRNG for deterministic star/particle placement
  function createRng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashString(str) {
    let h = 2166136261;
    const s = String(str || "hf-v2");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  // --------------------------------------------------------------------------
  // 1. Ambient Starfield / Particles + Rings + Halo
  // --------------------------------------------------------------------------
  function buildAmbientLayer(stage, tl, duration, seedStr, opts) {
    const options = opts || {};
    const count = options.starCount || 54;
    const rng = createRng(hashString(seedStr));

    let starfield = stage.querySelector(".starfield");
    if (!starfield) {
      starfield = document.createElement("div");
      starfield.className = "starfield";
      stage.insertBefore(starfield, stage.firstChild.nextSibling);
    }

    // Generate deterministic drifting stars and sparkle crosses
    if (!starfield.dataset.seeded) {
      starfield.dataset.seeded = "1";
      for (let i = 0; i < count; i++) {
        const x = rng() * 1080;
        const y = rng() * 1920;
        const isPlus = i % 9 === 0;
        const driftX = (rng() - 0.5) * 28;
        const driftY = -12 - rng() * 32;
        const baseAlpha = 0.25 + rng() * 0.55;
        const period = Math.max(1.8, Math.min(duration, 2.2 + rng() * 2.8));
        const repeats = Math.max(1, Math.floor(duration / period));

        const el = document.createElement("span");
        if (isPlus) {
          const size = 12 + Math.round(rng() * 10);
          el.className = "star-plus";
          el.style.left = x.toFixed(1) + "px";
          el.style.top = y.toFixed(1) + "px";
          el.style.width = size + "px";
          el.style.height = size + "px";
          el.style.opacity = baseAlpha.toFixed(2);
          el.innerHTML =
            '<svg viewBox="0 0 24 24" width="' + size + '" height="' + size + '" fill="none">' +
            '<path d="M12 1v22M1 12h22" stroke="#E2F4F8" stroke-width="2.4" stroke-linecap="round"/></svg>';
        } else {
          const size = 2.5 + rng() * 4.5;
          el.className = "star-dot";
          el.style.left = x.toFixed(1) + "px";
          el.style.top = y.toFixed(1) + "px";
          el.style.width = size.toFixed(1) + "px";
          el.style.height = size.toFixed(1) + "px";
          el.style.opacity = baseAlpha.toFixed(2);
          if (i % 7 === 0) el.style.background = "#FACC15";
          else if (i % 5 === 0) el.style.background = "#7DD3FC";
        }
        starfield.appendChild(el);

        // Continuous drift over the full scene duration
        tl.to(
          el,
          { x: driftX, y: driftY, duration: duration, ease: "none" },
          0
        );
        // Subtle deterministic twinkle
        tl.fromTo(
          el,
          { opacity: baseAlpha * 0.45 },
          {
            opacity: Math.min(1, baseAlpha * 1.2),
            duration: period / 2,
            yoyo: true,
            repeat: repeats * 2 - 1,
            ease: "sine.inOut",
          },
          rng() * 0.6
        );
      }
    }

    // Breathing warm radial halo behind the hero
    const halo = stage.querySelector(".ambient-halo");
    if (halo) {
      const pulseDur = Math.min(duration, 3.2);
      const reps = Math.max(1, Math.floor(duration / pulseDur));
      tl.fromTo(
        halo,
        { scale: 0.94, opacity: 0.72 },
        {
          scale: 1.08,
          opacity: 1,
          duration: pulseDur / 2,
          yoyo: true,
          repeat: reps * 2 - 1,
          ease: "sine.inOut",
        },
        0
      );
    }

    // Slowly rotating concentric orbital rings
    const ringGroup = stage.querySelector(".concentric-rings .rings-spin");
    if (ringGroup) {
      tl.to(
        ringGroup,
        {
          rotation: options.ringRotation != null ? options.ringRotation : 22,
          duration: duration,
          ease: "none",
          transformOrigin: "540px 740px",
        },
        0
      );
    }
  }

  // --------------------------------------------------------------------------
  // 2. Dual-Mode Hero Controller (image | svg with safe fallback)
  // --------------------------------------------------------------------------
  function initHeroMode(stage, tl, duration, cfg) {
    const requestedMode =
      (cfg && cfg.heroMode) ||
      stage.getAttribute("data-hero-mode") ||
      "svg";
    const imgWrap = stage.querySelector(".hero-img-wrap");
    const imgEl = stage.querySelector(".hero-img");
    const svgFallback = stage.querySelector(".hero-svg-fallback");

    function activateSvg() {
      stage.setAttribute("data-hero-mode", "svg");
      if (imgWrap) imgWrap.style.display = "none";
      if (svgFallback) svgFallback.style.display = "block";
    }

    function activateImage() {
      stage.setAttribute("data-hero-mode", "image");
      if (imgWrap) imgWrap.style.display = "flex";
      if (svgFallback) svgFallback.style.display = "none";

      // Ambient float + slow zoom/parallax on custom transparent PNG/WebP
      const floatTarget = imgWrap || imgEl;
      if (floatTarget) {
        const floatDur = Math.min(duration, 3.6);
        const floatReps = Math.max(1, Math.floor(duration / floatDur));
        tl.to(
          floatTarget,
          {
            y: -12,
            duration: floatDur / 2,
            yoyo: true,
            repeat: floatReps * 2 - 1,
            ease: "sine.inOut",
          },
          0
        );
        tl.fromTo(
          floatTarget,
          { scale: 1.0 },
          { scale: 1.045, duration: duration, ease: "none" },
          0
        );
      }
    }

    if (requestedMode === "image" && imgEl) {
      if (cfg && cfg.heroAsset) imgEl.setAttribute("src", cfg.heroAsset);
      const src = imgEl.getAttribute("src") || "";
      if (!src) {
        activateSvg();
      } else {
        // Fallback immediately if image fails to load
        imgEl.addEventListener("error", activateSvg, { once: true });
        if (imgEl.complete && imgEl.naturalWidth === 0) {
          activateSvg();
        } else {
          activateImage();
        }
      }
    } else {
      activateSvg();
    }
  }

  // --------------------------------------------------------------------------
  // 3. Continuous Hero Micro-Animation Helpers
  // --------------------------------------------------------------------------
  window.hfAmbient = {
    float: function (tl, target, duration, amp, period) {
      const p = Math.min(duration, period || 3.0);
      const r = Math.max(1, Math.floor(duration / p));
      tl.to(target, {
        y: amp != null ? amp : -10,
        duration: p / 2,
        yoyo: true,
        repeat: r * 2 - 1,
        ease: "sine.inOut",
      }, 0);
    },
    rotate: function (tl, target, duration, deg) {
      tl.to(target, {
        rotation: deg != null ? deg : 18,
        duration: duration,
        ease: "none",
        transformOrigin: "center center",
      }, 0);
    },
    pulse: function (tl, target, duration, scaleMax, period) {
      const p = Math.min(duration, period || 2.4);
      const r = Math.max(1, Math.floor(duration / p));
      tl.to(target, {
        scale: scaleMax || 1.06,
        duration: p / 2,
        yoyo: true,
        repeat: r * 2 - 1,
        ease: "sine.inOut",
        transformOrigin: "center center",
      }, 0);
    },
    meterFill: function (tl, target, targetRatio, startAt, dur) {
      tl.fromTo(
        target,
        { scaleX: 0 },
        { scaleX: targetRatio != null ? targetRatio : 1, duration: dur || 1.4, ease: "power2.out" },
        startAt != null ? startAt : 0.4
      );
    },
    drawLine: function (tl, pathEl, startAt, dur) {
      if (!pathEl) return;
      const len = typeof pathEl.getTotalLength === "function" ? pathEl.getTotalLength() : 260;
      pathEl.style.strokeDasharray = pathEl.getAttribute("data-dash") || "10 10";
      tl.fromTo(
        pathEl,
        { opacity: 0, strokeDashoffset: len * 0.35 },
        { opacity: 1, strokeDashoffset: 0, duration: dur || 0.55, ease: "power2.out" },
        startAt != null ? startAt : 0.5
      );
    },
  };

  // --------------------------------------------------------------------------
  // 4. Dashed Yellow Zoom-In Loupe Connector
  // --------------------------------------------------------------------------
  window.renderLoupeConnector = function (svgEl, x1, y1, x2, y2, tl, startAt) {
    if (!svgEl) return;
    const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
    line.setAttribute("x1", x1);
    line.setAttribute("y1", y1);
    line.setAttribute("x2", x2);
    line.setAttribute("y2", y2);
    line.setAttribute("stroke", "#FACC15");
    line.setAttribute("stroke-width", "4");
    line.setAttribute("stroke-dasharray", "12 10");
    line.setAttribute("stroke-linecap", "round");
    svgEl.appendChild(line);
    if (tl) {
      tl.fromTo(line, { opacity: 0 }, { opacity: 0.95, duration: 0.45, ease: "power2.out" }, startAt || 1.2);
    }
  };

  // --------------------------------------------------------------------------
  // 5. Roman Hinglish Word-Highlight Captions (Max 2 Short Lines, Gold Active Word)
  //    Groups words into compact 2-line chunks so text NEVER wraps to 3 lines.
  // --------------------------------------------------------------------------
  function chunkCaptionWords(words, maxCharsPerChunk, maxWordsPerChunk) {
    const chunks = [];
    let current = [];
    let charLen = 0;

    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      const nextLen = charLen + (current.length ? 1 : 0) + w.length;
      if (
        current.length > 0 &&
        (current.length >= maxWordsPerChunk || nextLen > maxCharsPerChunk)
      ) {
        chunks.push(current);
        current = [w];
        charLen = w.length;
      } else {
        current.push(w);
        charLen = nextLen;
      }
    }
    if (current.length) chunks.push(current);
    return chunks;
  }

  window.renderTimedCaptions = function (el, text, duration, tl, wordTimings, opts) {
    if (!el || !text) return;
    const words = String(text).trim().split(/\s+/).filter(Boolean);
    if (!words.length) return;

    const options = opts || {};
    const zone = el.closest(".caption-zone");
    const isFullWidth = zone && zone.classList.contains("full-width");
    // Conservative limits guarantee max 2 short lines on 1080px mobile viewport
    const maxCharsPerChunk = options.maxCharsPerChunk || (isFullWidth ? 36 : 24);
    const maxWordsPerChunk = options.maxWordsPerChunk || (isFullWidth ? 6 : 4);

    const chunks = chunkCaptionWords(words, maxCharsPerChunk, maxWordsPerChunk);
    const hasTimings = Array.isArray(wordTimings) && wordTimings.length === words.length;
    const safeDur = Math.max(0.5, duration - 0.15);

    el.innerHTML = "";
    let globalIdx = 0;

    const chunkEls = chunks.map((chunkWords) => {
      const wrapper = document.createElement("span");
      wrapper.className = "caption-chunk";
      wrapper.style.display = "none";

      const spans = chunkWords.map((w) => {
        const s = document.createElement("span");
        s.className = "word";
        s.textContent = w;
        wrapper.appendChild(s);

        const idx = globalIdx++;
        const tStart = hasTimings ? wordTimings[idx].start : (idx / words.length) * safeDur;
        const tEnd = hasTimings ? wordTimings[idx].end : ((idx + 1) / words.length) * safeDur;
        return { el: s, start: tStart, end: tEnd };
      });

      el.appendChild(wrapper);
      return {
        wrapper,
        spans,
        start: spans[0].start,
        end: spans[spans.length - 1].end,
      };
    });

    // Show one compact 2-line chunk at a time & highlight active word in gold
    chunkEls.forEach((chunk, cIdx) => {
      tl.set(chunk.wrapper, { display: "inline" }, cIdx === 0 ? 0 : chunk.start);
      if (cIdx < chunkEls.length - 1) {
        tl.set(chunk.wrapper, { display: "none" }, chunkEls[cIdx + 1].start);
      }

      chunk.spans.forEach((item, wIdx) => {
        tl.set(item.el, { className: "word active" }, item.start);
        if (wIdx < chunk.spans.length - 1) {
          tl.set(item.el, { className: "word done" }, item.end);
        }
      });
    });
  };

  // --------------------------------------------------------------------------
  // 6. Primary Scene Registration (compatible with scripts/render.mjs)
  // --------------------------------------------------------------------------
  window.registerScene = function (id, duration, build, opts) {
    const stage = document.querySelector(".stage") || document.body;
    const tl = gsap.timeline({ paused: true });
    const config = opts || {};

    // Read optional embedded override config (data-scene-config JSON)
    const rawCfg = stage.getAttribute("data-scene-config");
    let mergedCfg = config;
    if (rawCfg) {
      try {
        mergedCfg = Object.assign({}, config, JSON.parse(rawCfg));
      } catch {
        /* ignore malformed inline json */
      }
    }

    // 1) Continuous ambient layer (stars, halo, rings)
    buildAmbientLayer(stage, tl, duration, id, mergedCfg);

    // 2) Dual-mode hero (image with fallback to svg)
    initHeroMode(stage, tl, duration, mergedCfg);

    // 3) Auto Roman Hinglish word-highlighted captions (max 2 short lines)
    const capEl = document.querySelector(".caption-v2");
    if (capEl && capEl.getAttribute("data-caption")) {
      window.renderTimedCaptions(
        capEl,
        capEl.getAttribute("data-caption"),
        duration,
        tl,
        mergedCfg.wordTimings,
        mergedCfg.captionOptions
      );
    }

    // 4) Scene-specific choreography
    if (typeof build === "function") {
      build(tl, { stage, config: mergedCfg, ambient: window.hfAmbient });
    }

    // 5) Register paused root timeline for Puppeteer / HyperFrames seeking
    window.__timelines = window.__timelines || {};
    window.__timelines[id] = tl;
    tl.seek(0);
  };
})();
