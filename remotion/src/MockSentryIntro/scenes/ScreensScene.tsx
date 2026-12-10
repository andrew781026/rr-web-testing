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

const WINDOW_W = 1280;
/** Screenshots are 1440px wide; mock-sentry's page column spans x = 158…1282 of that. */
const SHOT_W = 1440;
const MOCK_SENTRY_COLUMN = { x: 158, w: 1124 };

/**
 * Screenshot shown inside a simple browser window.
 * `crop` zooms into a horizontal slice of the screenshot; `scroll` pans it up by that many (displayed) px.
 */
const BrowserShot: React.FC<{
  src: string;
  url: string;
  caption: string;
  scroll?: number;
  viewHeight?: number;
  crop?: { x: number; w: number };
}> = ({ src, url, caption, scroll = 0, viewHeight = 640, crop }) => {
  const scale = crop ? WINDOW_W / crop.w : WINDOW_W / SHOT_W;
  const imgStyle: React.CSSProperties = {
    display: "block",
    width: SHOT_W * scale,
    marginLeft: crop ? -crop.x * scale : 0,
  };
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const opacity = interpolate(
    frame,
    [0, 10, durationInFrames - 8, durationInFrames],
    [0, 1, 1, 0],
    clamp,
  );
  const y = interpolate(frame, [25, durationInFrames - 10], [0, scroll], clamp);
  const zoom = interpolate(frame, [0, durationInFrames], [0.97, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 34,
        opacity,
      }}
    >
      <div
        style={{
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
        <div style={{ height: viewHeight, overflow: "hidden" }}>
          <Img
            src={staticFile(src)}
            style={{ ...imgStyle, transform: `translateY(${-y}px)` }}
          />
        </div>
      </div>
      <div style={{ fontSize: 40, color: COLORS.heading }}>{caption}</div>
    </div>
  );
};

/**
 * Screenshots in order, with each one's share of the scene (the scene stretches to fit its voice-over).
 * Shares are the frames between the voice-over phrases that introduce each screen.
 */
const SHOTS: (React.ComponentProps<typeof BrowserShot> & { share: number })[] = [
  {
    share: 183,
    src: "screens/game-played.png",
    url: "http://localhost:5174",
    caption: "華容道：內建 Sentry SDK 的測試用遊戲",
  },
  {
    share: 86,
    src: "screens/dashboard.png",
    url: "http://localhost:5173",
    caption: "儀表板：事件、Issues、Replay 與 Web Vitals 一覽",
    scroll: 180,
    crop: MOCK_SENTRY_COLUMN,
  },
  {
    share: 66,
    src: "screens/issues.png",
    url: "http://localhost:5173/issues",
    caption: "Issues：同類錯誤合併並累計次數",
    viewHeight: 420,
    crop: MOCK_SENTRY_COLUMN,
  },
  {
    share: 108,
    src: "screens/event-detail.png",
    url: "http://localhost:5173/events/d12a264a…",
    caption: "事件詳情：Stack Trace 與完整的操作時間軸",
    scroll: 560,
    crop: MOCK_SENTRY_COLUMN,
  },
  {
    share: 100,
    src: "screens/vitals.png",
    url: "http://localhost:5173/vitals",
    caption: "Web Vitals：每個頁面的 p75 與評等",
    scroll: 100,
    crop: MOCK_SENTRY_COLUMN,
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
        <div style={{ position: "relative", fontFamily: MONO, fontSize: 64, color: COLORS.muted }}>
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
          這些畫面不在雲端，而是跑在<span style={{ color: COLORS.accent }}>你自己的電腦</span>上。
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
    Math.round((shares.slice(0, i).reduce((a, b) => a + b, 0) / total) * durationInFrames),
  );
  return (
    <Scene style={{ padding: 0 }}>
      <Appear style={{ position: "absolute", top: 50, left: 140 }}>
        <div
          style={{
            fontSize: 34,
            color: COLORS.accent,
            fontWeight: 700,
            letterSpacing: 4,
          }}
        >
          實際畫面
        </div>
      </Appear>
      {SHOTS.map((shot, i) => (
        <Sequence
          key={shot.src}
          from={starts[i]}
          durationInFrames={(starts[i + 1] ?? durationInFrames) - starts[i]}
        >
          <BrowserShot
            src={shot.src}
            url={shot.url}
            caption={shot.caption}
            scroll={shot.scroll}
            viewHeight={shot.viewHeight}
            crop={shot.crop}
          />
        </Sequence>
      ))}
      <Sequence from={starts[SHOTS.length]}>
        <Reveal />
      </Sequence>
    </Scene>
  );
};
