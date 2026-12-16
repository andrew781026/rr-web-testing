// Generates the AI voice-over with the OS's built-in speech voices (no network, no extra packages).
//   SCRIPT.md, section "## 口播稿"         narration text per scene (edit this)
//   narration/lines.json                 scene key -> text, extracted from SCRIPT.md (used for subtitles)
//   public/narration/<scene>.wav         generated audio
//   src/MockSentryIntro/narration.json   generated durations; scene lengths stretch to fit them
//   src/MockSentryIntro/cues.json        measured phrase starts; subtitles follow them (scripts/cues.mjs)
//
// Usage: npm run narration [-- --voice <name> --rate <n> --only pain,replay --all]
//   By default only scenes whose text changed (or whose wav is missing) are synthesized;
//   --all regenerates every scene, --only picks scenes explicitly.
//   macOS:   `say` + `afconvert`. Default voice Meijia (zh_TW); rate in words per minute (default 190).
//   Linux:   `edge-tts` (pip install edge-tts, needs network) + `ffmpeg`. Default voice zh-TW-HsiaoChenNeural;
//            rate is a percentage string like +10% / -5% (default +0%). Used by GitHub Actions.
//   Windows: scripts/narration.ps1 (OneCore). Default voice Yating; rate 0.5–6.0 (default 1.15).
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { writeCues } from "./cues.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/narration");
const durationsFile = join(root, "src/MockSentryIntro/narration.json");

const linesFile = join(root, "narration/lines.json");

const { values: args } = parseArgs({
  options: {
    voice: { type: "string" },
    rate: { type: "string" },
    only: { type: "string" },
    all: { type: "boolean" },
  },
});

/**
 * Reads SCRIPT.md: the "## 口播稿" section has one "### N. title（`key`）" heading per scene followed by
 * its narration. Each scene's table above ("| 畫面 | 口播 |") should split the same text by shot;
 * a mismatch only warns, since the 口播稿 is what gets spoken.
 */
const readScript = () => {
  const md = readFileSync(join(root, "SCRIPT.md"), "utf8");
  const [body, script] = md.split(/^## 口播稿\s*$/m);
  if (!script) throw new Error('SCRIPT.md has no "## 口播稿" section');
  const lines = {};
  for (const [, key, text] of script.matchAll(/^### .*（`(\w+)`）\s*$([\s\S]*?)(?=^### |(?![\s\S]))/gm)) {
    lines[key] = text.trim().split(/\s*\n\s*/).join("");
  }
  if (!Object.keys(lines).length) throw new Error("No scenes found under 口播稿 in SCRIPT.md");

  // per-scene tables, in the same order as the 口播稿
  const sections = body.split(/^## \d+\. /m).slice(1);
  Object.keys(lines).forEach((key, i) => {
    const cells = [...(sections[i] ?? "").matchAll(/^\|(.*)\|(.*)\|\s*$/gm)]
      .map((m) => m[2].trim())
      .filter((c) => c !== "口播" && !/^-+$/.test(c));
    const joined = cells.join("");
    if (joined !== lines[key]) {
      console.warn(`⚠ ${key}: the 口播 column of scene ${i + 1}'s table differs from its 口播稿`);
    }
  });
  return lines;
};

const lines = readScript();
const previous = existsSync(linesFile) ? JSON.parse(readFileSync(linesFile, "utf8")) : {};
writeFileSync(linesFile, JSON.stringify(lines, null, 2) + "\n");

const only = args.only?.split(",").map((s) => s.trim());
for (const key of only ?? []) {
  if (!(key in lines)) throw new Error(`Unknown scene "${key}" in --only`);
}
mkdirSync(outDir, { recursive: true });
const keys = Object.keys(lines).filter((k) =>
  only
    ? only.includes(k)
    : args.all || lines[k] !== previous[k] || !existsSync(join(outDir, `${k}.wav`)),
);
if (!keys.length) {
  console.log("Narration is up to date (use --all to regenerate everything).");
}

if (!keys.length) {
  // nothing to synthesize
} else if (process.platform === "darwin") {
  const voice = args.voice ?? "Meijia";
  const rate = args.rate ?? "190";
  const tmp = mkdtempSync(join(tmpdir(), "narration-"));
  try {
    for (const key of keys) {
      const aiff = join(tmp, `${key}.aiff`);
      execFileSync("say", ["-v", voice, "-r", rate, "-o", aiff, lines[key]]);
      execFileSync("afconvert", ["-f", "WAVE", "-d", "LEI16@24000", aiff, join(outDir, `${key}.wav`)]);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`voice: ${voice}, rate: ${rate}`);
} else if (process.platform === "win32") {
  const ps = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(root, "scripts/narration.ps1")];
  if (args.voice) ps.push("-Voice", args.voice);
  if (args.rate) ps.push("-Rate", args.rate);
  ps.push("-Only", keys.join(","));
  execFileSync("powershell", ps, { stdio: "inherit" });
} else if (process.platform === "linux") {
  const voice = args.voice ?? "zh-TW-HsiaoChenNeural";
  const rate = args.rate ?? "+0%";
  const tmp = mkdtempSync(join(tmpdir(), "narration-"));
  try {
    for (const key of keys) {
      const mp3 = join(tmp, `${key}.mp3`);
      execFileSync("edge-tts", ["--voice", voice, `--rate=${rate}`, "--text", lines[key], "--write-media", mp3], {
        stdio: ["ignore", "ignore", "inherit"],
      });
      execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", mp3, "-ac", "1", "-ar", "24000", "-c:a", "pcm_s16le", join(outDir, `${key}.wav`)]);
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  console.log(`voice: ${voice}, rate: ${rate}`);
} else {
  throw new Error(
    `No voice support for ${process.platform}: run this on macOS, Windows or Linux (the generated wav files are committed).`,
  );
}

/** Seconds of audio in a PCM wav: walk the RIFF chunks to "data", divide by the byte rate. */
const wavSeconds = (file) => {
  const buf = readFileSync(file);
  const byteRate = buf.readUInt32LE(28);
  for (let pos = 12; pos + 8 <= buf.length; ) {
    const id = buf.toString("ascii", pos, pos + 4);
    const len = buf.readUInt32LE(pos + 4);
    if (id === "data") return Math.round((len / byteRate) * 1000) / 1000;
    pos += 8 + len + (len % 2);
  }
  throw new Error(`No data chunk in ${file}`);
};

// Durations for every scene (re-read so --only keeps the others), in lines.json order.
const durations = Object.fromEntries(
  Object.keys(lines).map((key) => [key, wavSeconds(join(outDir, `${key}.wav`))]),
);
for (const key of keys) console.log(`${key.padEnd(12)} ${durations[key].toFixed(2).padStart(6)} s`);
writeFileSync(durationsFile, JSON.stringify(durations, null, 2) + "\n");
// subtitles follow the measured start of each phrase (see scripts/cues.mjs)
writeCues(lines);
