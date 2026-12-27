import React from "react";
import { Img, interpolate, staticFile, useCurrentFrame } from "remotion";
import { Appear, Heading, Scene, clamp, useEnter } from "../anim";
import { COLORS } from "../theme";

/** The rrweb player inside public/screens/replay.png (1440×900): x 244…1160, y 300…870. */
const PLAYER = { x: 244, y: 300, w: 916, h: 570 };
const VIEW_W = 900;
const SCALE = VIEW_W / PLAYER.w;

/** Where on the timeline the error happened (0…1), and when the playhead starts / reaches it. */
const ERROR_AT = 0.82;
const PLAY_FROM = 88;
const PLAY_HIT = 320;

/**
 * The player's page is huarongdao's 1440-wide viewport scaled to fit, so game-played.png (same page,
 * after two moves) lines up with it at this scale. Positions below are in that page's px.
 */
const PAGE_SCALE = VIEW_W / 1440;
/** The replay shows the moves: a click on a soldier, the board changes, then the test-error button. */
const CLICKS = [
  { x: 606, y: 517, at: 150 }, // the bottom-left soldier
  { x: 838, y: 653, at: 292 }, // 送出測試錯誤
];
const BOARD_CHANGES_AT = 162;

const Ripple: React.FC<{ x: number; y: number; at: number }> = ({ x, y, at }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [at, at + 20], [0, 1], clamp);
  if (frame < at || t >= 1) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: x * PAGE_SCALE - 30,
        top: y * PAGE_SCALE - 30,
        width: 60,
        height: 60,
        borderRadius: "50%",
        border: `4px solid ${COLORS.accentStrong}`,
        opacity: 1 - t,
        transform: `scale(${0.4 + t})`,
      }}
    />
  );
};

const POINTS = [
  { text: "不用再請使用者描述", delay: 98 },
  { text: "錄下出錯前的每個動作", delay: 177 },
  { text: "從錯誤直接跳到重播", delay: 268 },
];

export const ReplayScene: React.FC = () => {
  const frame = useCurrentFrame();
  const head = interpolate(frame, [PLAY_FROM, PLAY_HIT], [0, ERROR_AT], clamp);
  const hit = useEnter(PLAY_HIT, 12);
  const played = interpolate(frame, [BOARD_CHANGES_AT, BOARD_CHANGES_AT + 8], [0, 1], clamp);
  const pulse = frame >= PLAY_HIT ? 0.5 + 0.5 * Math.sin((frame - PLAY_HIT) / 4) : 0;
  return (
    <Scene style={{ gap: 44 }}>
      <Heading>
        Session Replay：當時<span style={{ color: COLORS.accent }}>畫面</span>長怎樣？
      </Heading>
      <div style={{ display: "flex", gap: 70, alignItems: "center" }}>
        <Appear delay={10}>
          <div
            style={{
              width: VIEW_W,
              borderRadius: 18,
              overflow: "hidden",
              border: `3px solid ${hit > 0.5 ? COLORS.error : COLORS.border}`,
              boxShadow: `0 0 ${60 * hit * pulse}px rgba(248,113,113,0.6), 0 30px 80px rgba(0,0,0,0.5)`,
              background: COLORS.panel,
            }}
          >
            <div style={{ height: PLAYER.h * SCALE, overflow: "hidden", position: "relative" }}>
              <Img
                src={staticFile("screens/replay.png")}
                style={{
                  position: "absolute",
                  width: 1440 * SCALE,
                  left: -PLAYER.x * SCALE,
                  top: -PLAYER.y * SCALE,
                }}
              />
              <Img
                src={staticFile("screens/game-played.png")}
                style={{ position: "absolute", left: 0, top: 0, width: VIEW_W, opacity: played }}
              />
              {CLICKS.map((c) => (
                <Ripple key={c.at} {...c} />
              ))}
            </div>
            {/* our own timeline: the playhead runs up to the error marker */}
            <div style={{ position: "relative", height: 64, margin: "0 36px" }}>
              <div
                style={{
                  position: "absolute",
                  top: 29,
                  left: 0,
                  right: 0,
                  height: 6,
                  borderRadius: 3,
                  background: COLORS.border,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 29,
                  left: 0,
                  width: `${head * 100}%`,
                  height: 6,
                  borderRadius: 3,
                  background: COLORS.accent,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 18,
                  left: `calc(${ERROR_AT * 100}% - 4px)`,
                  width: 8,
                  height: 28,
                  borderRadius: 4,
                  background: COLORS.error,
                }}
              />
              <div
                style={{
                  position: "absolute",
                  top: 20,
                  left: `calc(${head * 100}% - 12px)`,
                  width: 24,
                  height: 24,
                  borderRadius: "50%",
                  background: COLORS.heading,
                }}
              />
            </div>
          </div>
          <div
            style={{
              marginTop: 22,
              fontSize: 32,
              color: COLORS.error,
              fontWeight: 700,
              opacity: hit,
              transform: `translateY(${(1 - hit) * 15}px)`,
            }}
          >
            ⚠ Error: 華容道測試錯誤（第 2 步）
          </div>
        </Appear>
        <div style={{ display: "flex", flexDirection: "column", gap: 34 }}>
          {POINTS.map((p) => (
            <Appear key={p.text} delay={p.delay} distance={20}>
              <div style={{ fontSize: 40, color: COLORS.heading }}>
                <span style={{ color: COLORS.ok, marginRight: 18 }}>✓</span>
                {p.text}
              </div>
            </Appear>
          ))}
        </div>
      </div>
    </Scene>
  );
};
