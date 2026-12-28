#!/usr/bin/env python
"""Word-level timestamps for a voiceover using faster-whisper (CPU, int8).

Reads a 16 kHz mono 16-bit PCM WAV (convert with ffmpeg first) so it does not
depend on the `av` package for decoding.

Usage: python whisper-words.py <audio.wav> [--model base] [--language hi]

Prints JSON to stdout:
  { "model": "base", "language": "hi", "words": [ { "word": "...", "start": 1.23, "end": 1.45 }, ... ] }
Logs / model download progress go to stderr.
"""
import argparse
import json
import sys
import wave


def load_wav(path: str):
    import numpy as np

    with wave.open(path, "rb") as w:
        if w.getsampwidth() != 2:
            raise SystemExit(f"Expected 16-bit PCM WAV, got sampwidth={w.getsampwidth()}")
        rate = w.getframerate()
        channels = w.getnchannels()
        raw = w.readframes(w.getnframes())
    audio = np.frombuffer(raw, dtype=np.int16).astype(np.float32) / 32768.0
    if channels > 1:
        audio = audio.reshape(-1, channels).mean(axis=1)
    if rate != 16000:
        raise SystemExit(f"Expected 16 kHz WAV, got {rate} Hz - resample with ffmpeg first")
    return audio


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("audio")
    ap.add_argument("--model", default="base")
    ap.add_argument("--language", default="hi")
    ap.add_argument("--initial-prompt", default=None)
    args = ap.parse_args()
    try:
        sys.stdout.reconfigure(encoding="utf-8")
    except Exception:
        pass

    try:
        from faster_whisper import WhisperModel
    except ImportError:
        print("faster-whisper is not installed (pip install faster-whisper)", file=sys.stderr)
        return 2

    audio = load_wav(args.audio)
    model = WhisperModel(args.model, device="cpu", compute_type="int8")
    segments, info = model.transcribe(
        audio,
        language=args.language,
        initial_prompt=args.initial_prompt,
        word_timestamps=True,
        vad_filter=False,
        beam_size=5,
    )
    words = []
    for seg in segments:
        for w in seg.words or []:
            words.append({"word": w.word.strip(), "start": round(w.start, 3), "end": round(w.end, 3)})
    json.dump({"model": args.model, "language": info.language, "words": words}, sys.stdout, ensure_ascii=False)
    print()
    return 0


if __name__ == "__main__":
    sys.exit(main())
