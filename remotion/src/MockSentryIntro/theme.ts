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
  pain: 300,
  sentry: 180,
  stack: 240,
  breadcrumbs: 225,
  replay: 240,
  issue: 240,
  screens: 300,
  title: 90,
  selfHost: 210,
  flow: 210,
  setup: 195,
  outro: 150,
} as const;

export type SceneKey = keyof typeof BASE_SCENES;

export const FPS = 30;
/** Cross-fade between scenes, in frames: consecutive scenes overlap by this much. */
export const TRANSITION = 15;
/** Voice-over starts once the cross-fade into the scene is over… */
export const NARRATION_LEAD = TRANSITION;
/** …and leaves this many frames of quiet (incl. the fade-out) before the next scene. */
const NARRATION_TAIL = 24;

/** Frames each scene's voice-over lasts (0 when it has none). */
export const voiceFrames = (key: SceneKey) =>
  key in narration ? Math.ceil(narration[key as keyof typeof narration] * FPS) : 0;

/** Scene lengths in frames: stretched so each scene's voice-over (`npm run narration`) fits. */
export const SCENES = Object.fromEntries(
  (Object.keys(BASE_SCENES) as SceneKey[]).map((key) => {
    const voice = voiceFrames(key) ? NARRATION_LEAD + voiceFrames(key) + NARRATION_TAIL : 0;
    return [key, Math.max(BASE_SCENES[key], voice)];
  }),
) as Record<SceneKey, number>;

export const SCENE_ORDER = Object.keys(BASE_SCENES) as SceneKey[];

export const TOTAL_FRAMES =
  Object.values(SCENES).reduce((a, b) => a + b, 0) - TRANSITION * (SCENE_ORDER.length - 1);
