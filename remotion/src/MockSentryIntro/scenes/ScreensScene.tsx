import React from "react";
import {
  Img,
  Sequence,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { Appear, Scene, clamp } from "../anim";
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

/** Share of the scene each screenshot gets; the scene stretches to fit its voice-over. */
const SHARES = [75, 70, 95];

export const ScreensScene: React.FC = () => {
  const { durationInFrames } = useVideoConfig();
  const total = SHARES.reduce((a, b) => a + b, 0);
  const lengths = SHARES.map((s) => Math.round((s / total) * durationInFrames));
  const starts = lengths.map((_, i) =>
    lengths.slice(0, i).reduce((a, b) => a + b, 0),
  );
  lengths[2] = durationInFrames - starts[2];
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
      <Sequence durationInFrames={lengths[0]}>
        <BrowserShot
          src="screens/game-played.png"
          url="http://localhost:5174"
          caption="華容道：內建 Sentry SDK 的測試用遊戲"
        />
      </Sequence>
      <Sequence from={starts[1]} durationInFrames={lengths[1]}>
        <BrowserShot
          src="screens/events.png"
          url="http://localhost:5173"
          caption="事件列表：等級、標題與 breadcrumbs 數量"
          viewHeight={330}
          crop={MOCK_SENTRY_COLUMN}
        />
      </Sequence>
      <Sequence from={starts[2]} durationInFrames={lengths[2]}>
        <BrowserShot
          src="screens/event-detail.png"
          url="http://localhost:5173/events/44fa747f…"
          caption="事件詳情：每一步操作都在時間軸上"
          scroll={380}
          crop={MOCK_SENTRY_COLUMN}
        />
      </Sequence>
    </Scene>
  );
};
