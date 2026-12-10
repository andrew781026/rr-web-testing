// Generates the AI voice-over with the OS's built-in speech voices (no network, no extra packages).
//   narration/lines.json                 scene key -> narration text (edit this)
//   public/narration/<scene>.wav         generated audio
//   src/MockSentryIntro/narration.json   generated durations; scene lengths stretch to fit them
//
// Usage: npm run narration [-- --voice <name> --rate <n> --only pain,replay]
//   macOS:   `say` + `afconvert`. Default voice Meijia (zh_TW); rate in words per minute (default 190).
//   Windows: scripts/narration.ps1 (OneCore). Default voice Yating; rate 0.5–6.0 (default 1.15).
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const outDir = join(root, "public/narration");
const durationsFile = join(root, "src/MockSentryIntro/narration.json");

const { values: args } = parseArgs({
  options: { voice: { type: "string" }, rate: { type: "string" }, only: { type: "string" } },
});

const lines = JSON.parse(readFileSync(join(root, "narration/lines.json"), "utf8"));
const only = args.only?.split(",").map((s) => s.trim());
for (const key of only ?? []) {
  if (!(key in lines)) throw new Error(`Unknown scene "${key}" in --only`);
}
const keys = Object.keys(lines).filter((k) => !only || only.includes(k));
mkdirSync(outDir, { recursive: true });

if (process.platform === "darwin") {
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
} else {
  throw new Error(
    `No built-in voice support for ${process.platform}: run this on macOS or Windows (the generated wav files are committed).`,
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
