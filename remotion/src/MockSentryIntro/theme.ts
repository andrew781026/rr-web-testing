export const COLORS = {
  bg: "#16171d",
  panel: "#1f2028",
  border: "#2e303a",
  text: "#c9ccd6",
  heading: "#f3f4f6",
  muted: "#8b8f9c",
  accent: "#c084fc",
  accentStrong: "#aa3bff",
  error: "#f87171",
  warning: "#facc15",
  ok: "#4ade80",
  code: "#0f1015",
};

export const FONT =
  "'Microsoft JhengHei', 'Noto Sans TC', 'PingFang TC', system-ui, sans-serif";
export const MONO = "'Cascadia Code', Consolas, ui-monospace, monospace";

import narration from "./narration.json";

/** Minimum scene lengths in frames (30 fps): long enough for each scene's animation. */
const BASE_SCENES = {
  sentry: 180,
  selfHost: 210,
  title: 90,
  flow: 210,
  breadcrumbs: 225,
  screens: 240,
  setup: 195,
  outro: 150,
} as const;

export type SceneKey = keyof typeof BASE_SCENES;

export const FPS = 30;
/** Voice-over starts once the scene has faded in… */
export const NARRATION_LEAD = 12;
/** …and leaves this many frames of quiet (incl. the fade-out) before the next scene. */
const NARRATION_TAIL = 24;

/** Scene lengths in frames: stretched so each scene's voice-over (`npm run narration`) fits. */
export const SCENES = Object.fromEntries(
  (Object.keys(BASE_SCENES) as SceneKey[]).map((key) => {
    const voice = narration[key]
      ? NARRATION_LEAD + Math.ceil(narration[key] * FPS) + NARRATION_TAIL
      : 0;
    return [key, Math.max(BASE_SCENES[key], voice)];
  }),
) as Record<SceneKey, number>;

export const TOTAL_FRAMES = Object.values(SCENES).reduce((a, b) => a + b, 0);
