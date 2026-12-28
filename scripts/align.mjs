// Phonetic cross-script word alignment.
//
// Whisper often transcribes Hindi speech in Urdu script. To align the expected
// Devanagari script with what was actually spoken we reduce both sides to a
// consonant skeleton (a rough phonetic form), then run a Needleman-Wunsch
// alignment over the word sequences.

const DEV_CONSONANTS = {
  "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
  "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n",
  "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
  "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
  "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
  "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh",
  "स": "s", "ह": "h", "ळ": "l", "क़": "q", "ख़": "kh", "ग़": "g",
  "ज़": "z", "ड़": "r", "ढ़": "rh", "फ़": "f", "य़": "y", "ऱ": "r", "ऩ": "n",
};

const DEV_MATRAS = {
  "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "ॄ": "ri",
  "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
  "ं": "n", "ँ": "n", "ः": "h", "्": "", "ऽ": "", "ॐ": "om",
};

const DEV_VOWELS = new Set("अआइईउऊऋॠऌएऐओऔऑऍ");

const UR_LETTERS = {
  "ا": "a", "آ": "a", "ب": "b", "پ": "p", "ت": "t", "ٹ": "t", "ث": "s",
  "ج": "j", "چ": "ch", "ح": "h", "خ": "kh", "د": "d", "ڈ": "d", "ذ": "z",
  "ر": "r", "ڑ": "r", "ز": "z", "ژ": "zh", "س": "s", "ش": "sh", "ص": "s",
  "ض": "z", "ط": "t", "ظ": "z", "ع": "a", "غ": "gh", "ف": "f", "ق": "q",
  "ک": "k", "گ": "g", "ل": "l", "م": "m", "ن": "n", "ں": "n", "و": "v",
  "ہ": "h", "ھ": "h", "ء": "", "ی": "y", "ے": "e", "ۓ": "e", "ئ": "y",
  "ؤ": "v", "ۃ": "h", "ۂ": "h",
};

const UR_DIACRITICS = {
  "َ": "a", "ِ": "i", "ُ": "u", "ّ": "", "ْ": "", "ٰ": "a", "ٗ": "o", "ٖ": "e",
};

const VOWEL_TOKENS = new Set(["a", "e", "i", "o", "u", "ai", "au", "ri"]);

/** Consonant skeleton of a Devanagari word, e.g. "रावण" -> "rvn". */
export function devanagariSkeleton(text) {
  const chars = [...String(text).normalize("NFC").toLowerCase()];
  let out = "";
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const cons = DEV_CONSONANTS[c];
    if (cons) {
      out += cons;
      const next = chars[i + 1];
      if (next && DEV_MATRAS[next] !== undefined) i++; // matra / virama consumed
      continue;
    }
    if (DEV_VOWELS.has(c)) continue;
    if (DEV_MATRAS[c]) {
      const t = DEV_MATRAS[c];
      if (!VOWEL_TOKENS.has(t)) out += t; // nasal / visarga stay
      continue;
    }
    if (/[0-9]/.test(c)) out += c;
    else if (/[a-z]/.test(c)) out += c;
  }
  return out;
}

/** Consonant skeleton of an Urdu-script word, e.g. "راون" -> "rvn". */
export function urduSkeleton(text) {
  const chars = [...String(text).normalize("NFC").toLowerCase()];
  let out = "";
  for (const c of chars) {
    if (UR_LETTERS[c] !== undefined) {
      const t = UR_LETTERS[c];
      if (!VOWEL_TOKENS.has(t)) out += t;
      continue;
    }
    if (UR_DIACRITICS[c] !== undefined) {
      const t = UR_DIACRITICS[c];
      if (t && !VOWEL_TOKENS.has(t)) out += t;
      continue;
    }
    if (/[0-9]/.test(c)) out += c;
    else if (/[a-z]/.test(c)) out += c;
  }
  return out;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  const n = a.length;
  const m = b.length;
  if (!n) return m;
  if (!m) return n;
  let prev = Array.from({ length: m + 1 }, (_, j) => j);
  for (let i = 1; i <= n; i++) {
    const cur = [i];
    for (let j = 1; j <= m; j++) {
      cur[j] = Math.min(
        prev[j] + 1,
        cur[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = cur;
  }
  return prev[m];
}

/** Rough phonetic similarity of two skeletons, 0..1. */
export function phoneticSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const dist = levenshtein(a, b);
  const base = 1 - dist / Math.max(a.length, b.length);
  // Merged words ("film aayi" -> "filmai") share a prefix with one side.
  const prefix = a.startsWith(b) || b.startsWith(a) ? 0.15 : 0;
  return Math.max(0, Math.min(1, base + prefix));
}

/**
 * Needleman-Wunsch alignment of two token sequences.
 * scoreFn(a, b) returns a match score; gaps cost gapPenalty.
 * Returns { map: Int32Array (for each index in a, aligned index in b or -1), score, quality }.
 */
export function alignSequences(a, b, scoreFn, gapPenalty = -0.9) {
  const n = a.length;
  const m = b.length;
  const map = new Int32Array(n).fill(-1);
  if (!n || !m) return { map, score: 0, quality: 0 };

  const NEG = -1e9;
  const dp = Array.from({ length: n + 1 }, () => new Float64Array(m + 1).fill(NEG));
  const move = Array.from({ length: n + 1 }, () => new Int8Array(m + 1));
  dp[0][0] = 0;
  for (let i = 1; i <= n; i++) { dp[i][0] = dp[i - 1][0] + gapPenalty; move[i][0] = 1; }
  for (let j = 1; j <= m; j++) { dp[0][j] = dp[0][j - 1] + gapPenalty; move[0][j] = 2; }

  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const diag = dp[i - 1][j - 1] + scoreFn(a[i - 1], b[j - 1]);
      const up = dp[i - 1][j] + gapPenalty;
      const left = dp[i][j - 1] + gapPenalty;
      let best = diag;
      let mv = 0;
      if (up > best) { best = up; mv = 1; }
      if (left > best) { best = left; mv = 2; }
      dp[i][j] = best;
      move[i][j] = mv;
    }
  }

  let i = n;
  let j = m;
  let matched = 0;
  let simSum = 0;
  while (i > 0 || j > 0) {
    const mv = move[i][j];
    if (i > 0 && j > 0 && mv === 0) {
      map[i - 1] = j - 1;
      const s = scoreFn(a[i - 1], b[j - 1]);
      if (s > 0) { matched++; simSum += s; }
      i--; j--;
    } else if (i > 0 && (j === 0 || mv === 1)) {
      i--;
    } else {
      j--;
    }
  }
  return {
    map,
    score: dp[n][m],
    quality: matched ? simSum / matched : 0,
    matchedFraction: matched / n,
  };
}
