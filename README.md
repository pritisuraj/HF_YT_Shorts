# HyperFrames-Shorts

Automated YouTube Shorts / Reels explainer video pipeline.

- Output: 1080x1920 (vertical), 30 fps, MP4
- Audio target: -14 LUFS muxed voiceover
- Language: Hindi voiceover (Devanagari script) + Roman Hinglish captions

## Project Structure

```
HyperFrames-Shorts/
├── topics/            # One JSON per topic (script, scenes, palette)
├── public/
│   └── audio/
│       └── vo/        # Voiceover audio per topic: <topic>/voice.wav or voice.mp3
├── scripts/           # Automation / helper scripts
├── src/               # Video scene source code
│   ├── templates/v2/  # Global v2 base.css, motion.js, scene-template.html & schema (ALL new videos)
│   └── scenes/        # Per-topic scenes (existing v1 videos kept untouched)
├── out/               # Rendered MP4s, thumbnails, previews
├── README.md
└── style-guide.md     # Permanent workflow rules (READ BEFORE EVERY TASK)
```

## Required Tools (Windows)

Install with winget / pip:

```powershell
winget install OpenJS.NodeJS.LTS
winget install Gyan.FFmpeg
winget install Python.Python.3.12
pip install edge-tts
pip install faster-whisper
```

After installing, close and reopen the terminal, then verify:

```powershell
node --version; npm --version; ffmpeg -version; python --version; edge-tts --version
```

Tools are resolved by the scripts from `PATH` first, then from a PATH refreshed
straight out of the Windows registry (so a stale terminal still works), then from
known install locations (winget FFmpeg, `%LOCALAPPDATA%\Programs\Python`).

## Helper Scripts

| Command | Script | What it does |
| --- | --- | --- |
| `npm run audio -- --topic <topic> [--tts]` | `scripts/audio-sync.mjs` | Finds (or generates via edge-tts) the voiceover, measures it, aligns every scene boundary to the actual speech, writes the frame-aligned scene map `public/audio/vo/<topic>/sync.json` |
| `npm run preview -- --topic <topic>` | `scripts/preview-scene1.mjs` | Renders `out/preview_palette_<topic>.png` - the 1080x1920 Scene 1 color preview |
| `npm run render -- --topic <topic> [--dry-run] [--resume]` | `scripts/render.mjs` | Renders the 30 fps MP4, normalizes/muxes audio to -14 LUFS, makes the 1080x1920 thumbnail, appends the 0.1 s thumbnail tail (`--resume` reuses verified frames left in the work dir after an interrupted render) |

## Automatic caption sync

`scripts/audio-sync.mjs` aligns scene boundaries to the real speech - no manual
caption timing:

1. **whisper-text (default):** `scripts/whisper-words.py` runs faster-whisper on CPU
   and returns word-level timestamps. Whisper may transcribe Hindi in Urdu script,
   so the expected `text_devanagari` and the transcribed words are both reduced to
   consonant skeletons (`scripts/align.mjs`) and matched with a Needleman-Wunsch
   alignment. Each scene boundary is read off the first spoken word of that scene.
2. **whisper-pause:** if the phonetic match is too weak, boundaries snap to the
   largest word gaps near their expected position.
3. **silencedetect:** if Whisper is unavailable, ffmpeg `silencedetect` pauses are
   used the same way.
4. **proportional:** last resort only, when no speech cues or pauses exist.

Options: `--align auto|whisper|silence` (default `auto`) and `--model base|small`
(default `base`). The chosen method is recorded under `alignment` in `sync.json`.

The HyperFrames composition lives in `src/` (portrait 1080x1920). Validate it with `npm run check`; open the preview studio with `npx hyperframes preview`.

## Workflow Overview

Every topic goes through two steps, with a hard stop for human approval in between:

1. **Step A - Draft & Preview:** Draft a 60-90s script, save the topic JSON, output the
   full Devanagari voiceover script, generate a Scene 1 color preview PNG, then STOP
   for approval on script, palette and audio file.
2. **Step B - Build & Render:** After approval and audio placement, sync audio, build
   all scenes, render the final 30 fps MP4 with -14 LUFS audio and a 0.1s thumbnail
   frame appended at the end.

See `style-guide.md` for the full rules.
