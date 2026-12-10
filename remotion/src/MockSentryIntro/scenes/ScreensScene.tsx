import React from "react";
import {
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Appear, Scene, clamp, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";

const WINDOW_W = 1500;
const VIEW_H = 740;
/** Screenshots are 1440px wide; mock-sentry's page column spans x = 158…1282 of that. */
const SHOT_W = 1440;
const MOCK_SENTRY_COLUMN = { x: 158, w: 1124 };
/**
 * mock-sentry's nav bar (with its logo) is the top 56px of each screenshot. It is cut off so the
 * name isn't given away before the reveal at the end of this scene.
 */
const MOCK_SENTRY_NAV = 56;

type Rect = { x: number; y: number; w: number; h: number };

type Shot = {
  /** frames this shot gets: the frames between the voice-over phrases that introduce each screen */
  share: number;
  src: string;
  url: string;
  /** short name shown next to the "實際畫面" label */
  name: string;
  /** horizontal slice of the screenshot to zoom into */
  crop?: { x: number; w: number };
  /** screenshot px cut off the top */
  cropTop?: number;
  /** screenshot px to pan down by over the shot */
  scroll?: number;
  viewHeight?: number;
  /** the part the voice-over is talking about, in screenshot px; outlined after a moment */
  focus?: Rect;
};

/** Screenshot shown inside a simple browser window, panning down and outlining its `focus`. */
const BrowserShot: React.FC<{ shot: Shot; index: number; count: number }> = ({
  shot,
  index,
  count,
}) => {
  const {
    src,
    url,
    name,
    crop,
    cropTop = 0,
    scroll = 0,
    viewHeight = VIEW_H,
    focus,
  } = shot;
  const scale = crop ? WINDOW_W / crop.w : WINDOW_W / SHOT_W;
  const left = crop ? crop.x : 0;
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(
    frame,
    [0, 10, durationInFrames - 8, durationInFrames],
    [0, 1, 1, 0],
    clamp,
  );
  const y =
    cropTop +
    interpolate(frame, [15, durationInFrames - 15], [0, scroll], clamp);
  const zoom = interpolate(frame, [0, durationInFrames], [0.98, 1], clamp);
  const outline = interpolate(frame, [25, 35], [0, 1], clamp);
  // centre the window in the space above the subtitles; the label sits just above it
  const windowTop = 90 + (860 - (56 + viewHeight)) / 2;
  return (
    <div style={{ position: "absolute", inset: 0, opacity }}>
      <div
        style={{
          position: "absolute",
          top: windowTop - 58,
          left: (1920 - WINDOW_W) / 2,
          fontSize: 30,
          fontWeight: 700,
          letterSpacing: 2,
          color: COLORS.accent,
        }}
      >
        實際畫面
        <span
          style={{ color: COLORS.muted, fontWeight: 400, margin: "0 14px" }}
        >
          {index + 1}/{count}
        </span>
        <span style={{ color: COLORS.heading }}>{name}</span>
      </div>
      <div
        style={{
          position: "absolute",
          top: windowTop,
          left: (1920 - WINDOW_W) / 2,
          width: WINDOW_W,
          borderRadius: 18,
          overflow: "hidden",
          border: `2px solid ${COLORS.border}`,
          boxShadow: "0 30px 80px rgba(0,0,0,0.55)",
          transform: `scale(${zoom})`,
          background: "#fff",
        }}
      >
        <div
          style={{
            height: 54,
            background: COLORS.panel,
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "0 22px",
          }}
        >
          {["#f87171", "#facc15", "#4ade80"].map((c) => (
            <div
              key={c}
              style={{
                width: 16,
                height: 16,
                borderRadius: "50%",
                background: c,
              }}
            />
          ))}
          <div
            style={{
              marginLeft: 20,
              flex: 1,
              height: 32,
              borderRadius: 8,
              background: COLORS.code,
              color: COLORS.muted,
              fontFamily: MONO,
              fontSize: 20,
              display: "flex",
              alignItems: "center",
              padding: "0 16px",
            }}
          >
            {url}
          </div>
        </div>
        <div
          style={{
            height: viewHeight,
            overflow: "hidden",
            position: "relative",
          }}
        >
          {/* the screenshot and its focus outline pan together */}
          <div
            style={{
              position: "absolute",
              left: -left * scale,
              top: -y * scale,
            }}
          >
            <Img
              src={staticFile(src)}
              style={{ display: "block", width: SHOT_W * scale }}
            />
            {focus ? (
              <div
                style={{
                  position: "absolute",
                  left: (focus.x - 8) * scale,
                  top: (focus.y - 8) * scale,
                  width: (focus.w + 16) * scale,
                  height: (focus.h + 16) * scale,
                  border: `5px solid ${COLORS.accentStrong}`,
                  borderRadius: 14,
                  boxShadow: `0 0 0 4000px rgba(10,10,14,${0.35 * outline})`,
                  opacity: outline,
                }}
              />
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
};

const SHOTS: Shot[] = [
  {
    share: 183,
    src: "screens/game-played.png",
    url: "http://localhost:5174",
    name: "華容道（內建 Sentry SDK）",
    focus: { x: 778, y: 634, w: 124, h: 30 },
  },
  {
    share: 86,
    src: "screens/dashboard.png",
    url: "http://localhost:5173",
    name: "儀表板",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    scroll: 130,
    focus: { x: 190, y: 537, w: 1060, h: 186 },
  },
  {
    share: 66,
    src: "screens/issues.png",
    url: "http://localhost:5173/issues",
    name: "Issues",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    viewHeight: 400,
    focus: { x: 190, y: 254, w: 1060, h: 41 },
  },
  {
    share: 108,
    src: "screens/event-detail.png",
    url: "http://localhost:5173/events/d12a264a…",
    name: "事件詳情",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    scroll: 300,
    focus: { x: 190, y: 464, w: 1060, h: 127 },
  },
  {
    share: 100,
    src: "screens/vitals.png",
    url: "http://localhost:5173/vitals",
    name: "Web Vitals",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    focus: { x: 190, y: 205, w: 1060, h: 93 },
  },
];

/** Share of the closing reveal: these screens run on localhost, not on sentry.io. */
const REVEAL_SHARE = 197;

/** The twist before the title scene: it was mock-sentry on localhost all along. */
const Reveal: React.FC = () => {
  const frame = useCurrentFrame();
  const strike = interpolate(frame, [40, 55], [0, 100], clamp);
  const local = useEnter(65, 12);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 40,
        paddingBottom: 60,
      }}
    >
      <Appear>
        <div
          style={{
            position: "relative",
            fontFamily: MONO,
            fontSize: 64,
            color: COLORS.muted,
          }}
        >
          https://sentry.io
          <div
            style={{
              position: "absolute",
              left: 0,
              top: "52%",
              height: 6,
              width: `${strike}%`,
              background: COLORS.error,
              borderRadius: 3,
            }}
          />
        </div>
      </Appear>
      <div
        style={{
          fontFamily: MONO,
          fontSize: 96,
          fontWeight: 700,
          color: COLORS.accent,
          padding: "18px 48px",
          borderRadius: 24,
          background: "#2a1f3d",
          border: `3px solid ${COLORS.accent}`,
          boxShadow: "0 0 80px rgba(192,132,252,0.3)",
          opacity: local,
          transform: `scale(${0.8 + local * 0.2})`,
        }}
      >
        http://localhost:5173
      </div>
      <Appear delay={100}>
        <div style={{ fontSize: 48, color: COLORS.heading }}>
          這些畫面不在雲端，而是跑在
          <span style={{ color: COLORS.accent }}>你自己的電腦</span>上。
        </div>
      </Appear>
    </div>
  );
};

export const ScreensScene: React.FC = () => {
  const { durationInFrames } = useVideoConfig();
  const shares = [...SHOTS.map((s) => s.share), REVEAL_SHARE];
  const total = shares.reduce((a, b) => a + b, 0);
  const starts = shares.map((_, i) =>
    Math.round(
      (shares.slice(0, i).reduce((a, b) => a + b, 0) / total) *
        durationInFrames,
    ),
  );
  return (
    <Scene style={{ padding: 0 }}>
      {SHOTS.map((shot, i) => (
        <Sequence
          key={shot.src}
          from={starts[i]}
          durationInFrames={(starts[i + 1] ?? durationInFrames) - starts[i]}
        >
          <BrowserShot shot={shot} index={i} count={SHOTS.length} />
        </Sequence>
      ))}
      <Sequence from={starts[SHOTS.length]}>
        <Reveal />
      </Sequence>
    </Scene>
  );
};
