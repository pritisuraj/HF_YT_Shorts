# Style Guide & Permanent Workflow Rules

These rules apply to every topic, every time. Do not skip or reorder steps.

## Visual Style (v2 Standard — All New Videos)

> All **new** videos must inherit the global v2 foundation at `src/templates/v2/` (`base.css`, `motion.js`, `scene-template.html`, `scene.schema.json`). Do **not** modify previously rendered v1 videos (e.g., `pangaea-story`, `himalayas-origin`, `indian-monsoon`, etc.).

- Original flat-vector / layered motion-graphics educational explainer look.
- Dark atmospheric background with unique color palette per topic — NEVER reuse the exact palette of the previous topic (override only `:root` palette tokens).
- Rounded vector shapes, glowing accents, crisp readable typography.
- Format: 1080x1920, 30 fps.

### 1. Dual-Mode Hero Asset Architecture (`heroMode`)
- Configure `heroMode` per scene in `topics/<topic>.json` (primary source). Optionally override in `src/scenes/<topic>/scene.json`.
- **`"image"` mode:** When a custom transparent PNG/WebP is placed in `src/scenes/<topic>/assets/`, load it inside `.hero-img-wrap` with continuous ambient GSAP motion (gentle float/drift + slow zoom/parallax) and a warm radial halo behind it.
- **`"svg"` mode (default fallback):** Render animated inline SVG directly. If `"image"` mode is set and the image file is missing or fails to load, `motion.js` automatically falls back to inline SVG.

### 2. Continuous Motion & Ambient Layer (No Static Slides)
- Every scene background includes a **deterministic** seeded drifting star/particle field (zero `Math.random()` / `Date.now()`), breathing radial glow halo, subtle vignette, and slowly rotating concentric orbital rings.
- Every hero element must have continuous GSAP micro-animations (rotate, pulse, float, dissolve, or live meter/pressure fills via `window.hfAmbient`).

### 3. Reusable v2 Infographic UI Components
- **Clean & Consistent Top Topic Pill:** `.topic-pill` — NO `SCENE X •` prefix. Keep only a clean uppercase pill (e.g., `• TOPIC NAME`). **The `.topic-pill` text must remain identical across ALL scenes of a video** — do not change it on middle comparison/quiz scenes.
- **Color-Coded Callout Pills + Dashed Leader Lines:** `.callout-pill` (`.cyan`, `.coral`, `.gold`, `.mint`) connected by thin dashed SVG leader lines pointing directly to visual features.
- **Circular Zoom-In Loupe (`zoom karke dekho`):** `.loupe-target` + `.loupe-wrap` with yellow dashed ring and dashed yellow connector line (`renderLoupeConnector`) to highlight micro-details.
- **Side-by-Side Comparison / Analogy Cards:** `.compare-grid` / `.compare-card` for 2-column visual metaphors.
- **No Dotted Progress Bar:** Do NOT include any dotted progress bar (`.dot-progress`) above captions.
- **Roman Hinglish Captions:** `.caption-v2` bottom captions with active-word gold/yellow (`#FACC15`) highlight driven by `renderTimedCaptions`. **Max 2 short lines on screen at any time** (rolling word chunks — never wrap to 3 lines).
- **Ending Binary-Choice CTA:** `.cta-binary` — clean A vs B binary prompt to drive comments on the final scene.

### 4. Mobile-First Typography Minimums (1080x1920)
All v2 UI text uses generous mobile-first sizing so shorts stay crisp and readable on small screens without overflow:
- `.caption-v2`: **72px** (`62px` compact), `line-height: 1.18`, max 2 lines
- `.topic-pill`: **46px** bold uppercase
- `.callout-pill`: **36px** (`.callout-sub`: **26px**), `.loupe-label`: **32px**
- `.compare-card`: title **44px**, body **32px**, badge **27px**
- `.cta-binary`: question **48px**, A/B buttons **38px** (key badge **30px**), hint **32px**
- SVG timeline / flow-chart labels: default **30px**, `.svg-label` **34px**, `.svg-sublabel` **26px**

## Dual Script Format

Every topic JSON contains both scripts:

| Field             | Language / Script                    | Used for                        |
| ----------------- | ------------------------------------ | ------------------------------- |
| `text_devanagari` | Hindi in Devanagari (देवनागरी)        | Google AI Studio TTS voiceover   |
| `text_caption`    | Clean plain-letter Roman Hinglish    | On-screen video captions        |

- `text_devanagari` is what the voiceover is generated from.
- `text_caption` is plain English letters only (no Devanagari) and is what appears
  on screen as captions.

## Step A - Draft & Preview

Triggered when a new topic is given. Do ALL of the following:

1. Draft a 60-90 second script: ~140-210 words, 7-10 scenes.
2. Start with a punchy curiosity hook under 2 seconds.
3. Save the script as `topics/<topic>.json` (with `text_devanagari`, `text_caption`,
   scenes, palette).
4. Output the FULL Devanagari voiceover script in ONE clean copy-paste code block -
   no scene labels, no commentary inside the block.
5. Auto-create `public/audio/vo/<topic>/`.
6. Generate ONE static Scene 1 color preview PNG (1080x1920) so palette can be judged.
7. STOP. Wait for human approval on: script, palette, audio file.

## Step B - Build & Render

Only after approval AND the audio file is placed at
`public/audio/vo/<topic>/voice.wav` (or `.mp3`):

1. Sync the scenes to the audio with `npm run audio -- --topic <topic>`. Scene
   boundaries are aligned automatically to the real speech (faster-whisper word
   timestamps via phonetic cross-script matching; ffmpeg `silencedetect` pauses as
   fallback). Never time captions by hand and never trust plain word counts.
2. Build all scenes.
3. Generate a thumbnail PNG (1080x1920).
4. Render the final MP4:
   - 1080x1920, 30 fps
   - Voiceover muxed and normalized to -14 LUFS
   - Append a 0.1s thumbnail frame at the end of the video.
