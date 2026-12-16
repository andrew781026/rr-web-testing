// Lists when each narration phrase starts, measured from the pauses in the generated audio, so the
// scenes' hard-coded `delay`s can be checked against the voice-over (each scene is timed by hand).
//   narration/lines.json            text per scene, split into phrases at ，。？！：；、
//   public/narration/<scene>.wav    16-bit PCM mono (as `npm run narration` writes it)
//
// Usage: npm run cues [-- pain stack]
// Frames are relative to the scene's start and include NARRATION_LEAD (the voice starts at frame 15),
// i.e. the same numbers the scenes' `delay`s use. When the detected pauses don't match the phrase
// count, the row is marked "?" and the phrase mapping from that point on is unreliable.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const FPS = 30;
const NARRATION_LEAD = 15; // keep in sync with src/MockSentryIntro/theme.ts
const WINDOW = 0.01; // seconds per loudness window
const THRESHOLD = 300; // peak amplitude below which a window counts as silent
const MIN_PAUSE = 0.15; // shorter gaps are between words, not at punctuation

/** Minimal WAV reader: returns sample rate and 16-bit samples of the first channel. */
const readWav = (file) => {
  const buf = readFileSync(file);
  let pos = 12;
  let rate = 0;
  let channels = 1;
  while (pos + 8 <= buf.length) {
    const id = buf.toString("ascii", pos, pos + 4);
    const size = buf.readUInt32LE(pos + 4);
    if (id === "fmt ") {
      channels = buf.readUInt16LE(pos + 10);
      rate = buf.readUInt32LE(pos + 12);
      if (buf.readUInt16LE(pos + 22) !== 16) throw new Error(`${file}: only 16-bit PCM is supported`);
    } else if (id === "data") {
      const count = Math.floor(size / 2 / channels);
      const samples = new Int16Array(count);
      for (let i = 0; i < count; i++) samples[i] = buf.readInt16LE(pos + 8 + i * 2 * channels);
      return { rate, samples };
    }
    pos += 8 + size + (size % 2);
  }
  throw new Error(`${file}: no data chunk`);
};

/** Start times (seconds) of the speech after each pause long enough to be punctuation. */
const phraseStarts = ({ rate, samples }) => {
  const n = Math.round(rate * WINDOW);
  const loud = [];
  for (let i = 0; i < samples.length; i += n) {
    let peak = 0;
    for (let j = i; j < Math.min(i + n, samples.length); j++) peak = Math.max(peak, Math.abs(samples[j]));
    loud.push(peak > THRESHOLD);
  }
  const first = loud.indexOf(true);
  const starts = [first * WINDOW];
  for (let i = first; i < loud.length; i++) {
    if (loud[i]) continue;
    let j = i;
    while (j < loud.length && !loud[j]) j++;
    if (j < loud.length && (j - i) * WINDOW >= MIN_PAUSE) starts.push(j * WINDOW);
    i = j;
  }
  return starts;
};

const lines = JSON.parse(readFileSync(join(root, "narration/lines.json"), "utf8"));
const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(lines);
for (const key of keys) {
  if (!(key in lines)) throw new Error(`unknown scene "${key}"; known: ${Object.keys(lines).join(", ")}`);
  const phrases = lines[key].match(/[^，。？！：；、]+[，。？！：；、]?/g) ?? [];
  const starts = phraseStarts(readWav(join(root, `public/narration/${key}.wav`)));
  const ok = starts.length === phrases.length;
  console.log(`\n${key}${ok ? "" : `  ? ${starts.length} pauses for ${phrases.length} phrases`}`);
  starts.forEach((s, i) => {
    const frame = String(NARRATION_LEAD + Math.round(s * FPS)).padStart(4);
    console.log(`  ${frame}  ${s.toFixed(2).padStart(6)}s  ${phrases[i] ?? "?"}`);
  });
}
