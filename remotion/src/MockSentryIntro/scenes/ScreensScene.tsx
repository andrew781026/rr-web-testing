import React from "react";
import {
  Easing,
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
/** Screenshots are 1440px wide; mock-sentry's page column spans x = 144…1296 of that (cropped with a margin). */
const SHOT_W = 1440;
const MOCK_SENTRY_COLUMN = { x: 128, w: 1184 };
/**
 * mock-sentry's nav bar (with its logo) is the top 62px of each screenshot. It is cut off so the
 * name isn't given away before the reveal at the end of this scene.
 */
const MOCK_SENTRY_NAV = 62;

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
  /**
   * Unnumbered opening part of the shot (same screenshot): the label reads "示範專案 <name>"
   * and everything else (outline, overlays) starts once it is over. `share` is part of the shot's.
   */
  intro?: { share: number; name: string };
  /** a second beat: pan down by `scroll` starting `share` frames in, then outline `focus` */
  then?: { share: number; scroll: number; focus: Rect };
  /** animation drawn over the screenshot */
  overlay?: "error" | "replay";
};

/** Frames of the scene per share unit; shares are frames at the voice-over's natural length. */
const useShareScale = () => {
  const { durationInFrames } = useVideoConfig();
  return durationInFrames / TOTAL_SHARE;
};

/** Purple outline around `rect` (screenshot px), dimming the rest of the page. */
const Outline: React.FC<{ rect: Rect; scale: number; amount: number }> = ({
  rect,
  scale,
  amount,
}) => (
  <div
    style={{
      position: "absolute",
      left: (rect.x - 8) * scale,
      top: (rect.y - 8) * scale,
      width: (rect.w + 16) * scale,
      height: (rect.h + 16) * scale,
      border: `5px solid ${COLORS.accentStrong}`,
      borderRadius: 14,
      boxShadow: `0 0 0 4000px rgba(10,10,14,${0.35 * amount})`,
      opacity: amount,
    }}
  />
);

/** A cursor glides onto the "送出測試錯誤" button and clicks it. */
const ClickCursor: React.FC<{ target?: Rect; scale: number; at: number }> = ({
  target,
  scale,
  at,
}) => {
  const frame = useCurrentFrame();
  if (!target) return null;
  const cx = target.x + target.w * 0.6;
  const cy = target.y + target.h * 0.6;
  const move = interpolate(frame, [at + 5, at + 30], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const press = interpolate(
    frame,
    [at + 34, at + 37, at + 41],
    [1, 0.85, 1],
    clamp,
  );
  const ripple = interpolate(frame, [at + 36, at + 56], [0, 1], clamp);
  const x = cx + (1 - move) * 160;
  const y = cy + (1 - move) * 120;
  return (
    <>
      {ripple > 0 && ripple < 1 ? (
        <div
          style={{
            position: "absolute",
            left: (cx - 40 * ripple) * scale,
            top: (cy - 40 * ripple) * scale,
            width: 80 * ripple * scale,
            height: 80 * ripple * scale,
            borderRadius: "50%",
            border: `4px solid ${COLORS.error}`,
            opacity: 1 - ripple,
          }}
        />
      ) : null}
      <svg
        width={30 * scale}
        height={40 * scale}
        viewBox="0 0 30 40"
        style={{
          position: "absolute",
          left: x * scale,
          top: y * scale,
          opacity: interpolate(frame, [at + 5, at + 12], [0, 1], clamp),
          transform: `scale(${press})`,
          transformOrigin: "top left",
          filter: "drop-shadow(0 3px 4px rgba(0,0,0,0.35))",
        }}
      >
        <path
          d="M2 2 L2 32 L10 25 L15 37 L21 34 L16 23 L27 23 Z"
          fill="#111"
          stroke="#fff"
          strokeWidth={2.5}
          strokeLinejoin="round"
        />
      </svg>
    </>
  );
};

/**
 * The game shows nothing when it throws (Sentry reports it in the background), so the error is
 * drawn the way the browser console would print it.
 */
const ErrorToast: React.FC<{ at: number }> = ({ at }) => {
  const frame = useCurrentFrame();
  const enter = interpolate(frame, [at, at + 12], [0, 1], {
    ...clamp,
    easing: Easing.out(Easing.cubic),
  });
  const sent = interpolate(frame, [at + 30, at + 40], [0, 1], clamp);
  return (
    <div
      style={{
        position: "absolute",
        left: 60,
        right: 60,
        top: 30,
        display: "flex",
        alignItems: "center",
        gap: 22,
        padding: "22px 30px",
        borderRadius: 16,
        background: "#2b1215",
        border: `2px solid ${COLORS.error}`,
        boxShadow: "0 20px 50px rgba(0,0,0,0.45)",
        fontFamily: MONO,
        fontSize: 30,
        color: "#fecaca",
        opacity: enter,
        transform: `translateY(${(enter - 1) * 60}px)`,
      }}
    >
      <span style={{ color: COLORS.error, fontSize: 34 }}>✕</span>
      <span>Uncaught Error: 華容道測試錯誤（第 2 步）</span>
      <span
        style={{
          marginLeft: "auto",
          fontFamily: "inherit",
          fontSize: 24,
          color: COLORS.muted,
          whiteSpace: "nowrap",
          opacity: sent,
        }}
      >
        已送出到 Sentry ↗
      </span>
    </div>
  );
};

/** replay.png's progress bar (screenshot px) and where the error sits on it. */
const REPLAY_BAR = { x: 342, y: 829, w: 630 };
const REPLAY_ERROR_AT = 0.82;

/** The replay plays: its progress head runs up to the red error marker, which then pulses. */
const ReplayProgress: React.FC<{ scale: number; at: number }> = ({
  scale,
  at,
}) => {
  const frame = useCurrentFrame();
  const head = interpolate(
    frame,
    [at, at + 50],
    [0.09, REPLAY_ERROR_AT],
    clamp,
  );
  const hit = interpolate(frame, [at + 50, at + 56], [0, 1], clamp);
  const pulse = 0.6 + 0.4 * Math.abs(Math.sin((frame - at) / 5));
  const { x, y, w } = REPLAY_BAR;
  return (
    <>
      {/* cover the screenshot's own (paused) bar */}
      <div
        style={{
          position: "absolute",
          left: (x - 4) * scale,
          top: (y - 13) * scale,
          width: (w + 8) * scale,
          height: 26 * scale,
          background: "#fff",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x * scale,
          top: (y - 2) * scale,
          width: w * scale,
          height: 4 * scale,
          borderRadius: 2,
          background: "#e5e4e7",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: x * scale,
          top: (y - 2) * scale,
          width: w * head * scale,
          height: 4 * scale,
          borderRadius: 2,
          background: "#4f46e5",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: (x + w * REPLAY_ERROR_AT - 3) * scale,
          top: (y - 8) * scale,
          width: 6 * scale,
          height: 16 * scale,
          borderRadius: 2,
          background: COLORS.error,
          boxShadow: `0 0 ${18 * hit * pulse}px ${COLORS.error}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          left: (x + w * head - 8) * scale,
          top: (y - 8) * scale,
          width: 16 * scale,
          height: 16 * scale,
          borderRadius: "50%",
          background: "#4f46e5",
        }}
      />
      <div
        style={{
          position: "absolute",
          left: (x + w * REPLAY_ERROR_AT) * scale,
          top: (y - 58) * scale,
          transform: "translateX(-50%)",
          padding: "6px 16px",
          borderRadius: 10,
          background: COLORS.error,
          color: "#fff",
          fontSize: 24 * scale,
          fontWeight: 700,
          whiteSpace: "nowrap",
          opacity: hit,
        }}
      >
        ⚠ Error
      </div>
    </>
  );
};

/** Screenshot shown inside a simple browser window, panning down and outlining its `focus`. */
const BrowserShot: React.FC<{
  shot: Shot;
  index: number;
  count: number;
  /** frames per share unit, from the scene */
  k: number;
}> = ({ shot, index, count, k }) => {
  const {
    src,
    url,
    name,
    crop,
    cropTop = 0,
    scroll = 0,
    viewHeight = VIEW_H,
    focus,
    intro,
    then,
    overlay,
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
  /** frame the numbered part starts; outlines and overlays count from here */
  const start = intro ? Math.round(intro.share * k) : 0;
  // without a second beat, push it past the end of the shot
  const thenAt = then ? Math.round(then.share * k) : durationInFrames + 100;
  const y =
    cropTop +
    (then
      ? interpolate(frame, [thenAt, thenAt + 30], [0, then.scroll], clamp)
      : interpolate(frame, [15, durationInFrames - 15], [0, scroll], clamp));
  const zoom = interpolate(frame, [0, durationInFrames], [0.98, 1], clamp);
  const outlineAt = start + (intro ? 8 : 25);
  // the first outline gives way when the second beat pans in
  const outline =
    interpolate(frame, [outlineAt, outlineAt + 10], [0, 1], clamp) *
    interpolate(frame, [thenAt, thenAt + 8], [1, 0], clamp);
  const outline2 = interpolate(
    frame,
    [thenAt + 30, thenAt + 40],
    [0, 1],
    clamp,
  );
  const numbered = frame >= start;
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
        {numbered ? "實際畫面" : "示範專案"}
        {numbered ? (
          <span
            style={{ color: COLORS.muted, fontWeight: 400, margin: "0 14px" }}
          >
            {index + 1}/{count}
          </span>
        ) : (
          <span style={{ margin: "0 7px" }} />
        )}
        <span style={{ color: COLORS.heading }}>
          {numbered ? name : intro?.name}
        </span>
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
              <Outline rect={focus} scale={scale} amount={outline} />
            ) : null}
            {then ? (
              <Outline rect={then.focus} scale={scale} amount={outline2} />
            ) : null}
            {overlay === "error" ? (
              <ClickCursor target={focus} scale={scale} at={start} />
            ) : null}
            {overlay === "replay" ? (
              <ReplayProgress scale={scale} at={start + 12} />
            ) : null}
          </div>
          {overlay === "error" ? <ErrorToast at={start + 56} /> : null}
        </div>
      </div>
    </div>
  );
};

/**
 * Shares are the frames between the voice-over phrases that introduce each screen
 * (measured at the narration's natural length; scaled to the scene's actual length).
 */
const SHOTS: Shot[] = [
  {
    // "實際操作看看。華容道是測試用的示範專案，" then "按下「送出測試錯誤」，就會丟出一個 JavaScript 錯誤。"
    share: 320,
    intro: { share: 167, name: "華容道" },
    src: "screens/game-played.png",
    url: "http://localhost:5174",
    name: "錯誤發生",
    focus: { x: 775, y: 635, w: 126, h: 36 },
    overlay: "error",
  },
  {
    // "錯誤馬上出現在儀表板，"
    share: 69,
    src: "screens/dashboard.png",
    url: "http://localhost:5173",
    name: "儀表板",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    // pan down to the "最常發生的 Issues" card at the bottom of the page
    scroll: 254,
    focus: { x: 144, y: 685, w: 1152, h: 205 },
  },
  {
    // "同類錯誤會合併成 Issue，"
    share: 61,
    src: "screens/issues.png",
    url: "http://localhost:5173/issues",
    name: "Issues",
    crop: MOCK_SENTRY_COLUMN,
    cropTop: MOCK_SENTRY_NAV,
    viewHeight: 600,
    focus: { x: 146, y: 362, w: 1148, h: 119 },
  },
  {
    // "事件詳情有堆疊和完整的操作時間軸，": the issue page's Stack Trace first, then down to the Breadcrumbs
    share: 109,
    src: "screens/event-detail.png",
    url: "http://localhost:5173/issues/…?event=…",
    name: "事件詳情",
    crop: MOCK_SENTRY_COLUMN,
    // below the "Issues / 專案 1" breadcrumb, so the issue header and its section tabs open the shot
    cropTop: 120,
    focus: { x: 144, y: 540, w: 1152, h: 150 },
    then: {
      share: 50,
      scroll: 680,
      focus: { x: 144, y: 822, w: 1152, h: 550 },
    },
  },
  {
    // "還能直接重播出錯前的畫面。"
    share: 99,
    src: "screens/replay.png",
    url: "http://localhost:5173/replays/e4eeb3b0…",
    name: "Session Replay",
    // zoomed out a little (crop wider than the screenshot) so the player's progress bar clears the window edge
    crop: { x: -60, w: 1560 },
    // start just above the page's "Session Replay" heading, below the nav bar
    cropTop: 130,
    focus: { x: 190, y: 240, w: 934, h: 640 },
    overlay: "replay",
  },
];

/** Share of the closing reveal: these screens run on localhost, not on sentry.io. */
const REVEAL_SHARE = 209;
const TOTAL_SHARE = SHOTS.reduce((a, s) => a + s.share, 0) + REVEAL_SHARE;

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
  const k = useShareScale();
  const shares = [...SHOTS.map((s) => s.share), REVEAL_SHARE];
  const starts = shares.map((_, i) =>
    Math.round(shares.slice(0, i).reduce((a, b) => a + b, 0) * k),
  );
  return (
    <Scene style={{ padding: 0 }}>
      {SHOTS.map((shot, i) => (
        <Sequence
          key={shot.src}
          from={starts[i]}
          durationInFrames={(starts[i + 1] ?? durationInFrames) - starts[i]}
        >
          <BrowserShot shot={shot} index={i} count={SHOTS.length} k={k} />
        </Sequence>
      ))}
      <Sequence from={starts[SHOTS.length]}>
        <Reveal />
      </Sequence>
    </Scene>
  );
};
