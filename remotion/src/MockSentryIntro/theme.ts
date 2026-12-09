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

/** Scene lengths in frames (30 fps). */
export const SCENES = {
  sentry: 180,
  selfHost: 210,
  title: 90,
  flow: 210,
  breadcrumbs: 225,
  screens: 240,
  setup: 195,
  outro: 150,
} as const;

export const FPS = 30;
export const TOTAL_FRAMES = Object.values(SCENES).reduce((a, b) => a + b, 0);
