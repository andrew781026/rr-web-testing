import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Appear, Heading, Scene, clamp } from "../anim";
import { COLORS, MONO } from "../theme";

/** Frame each beat appears, following the voice-over. */
const AT = {
  events: 107,
  card: 216,
  merge: 305,
};
/** Frames between incoming events, and how long each takes to fly into the issue. */
const GAP = 14;
const FLY = 18;

/** Events from different players: different step numbers, same error type and throw site. */
const EVENTS = [1, 2, 5, 2, 8, 3, 12, 4];

/** Where the count ends up once the sample events have landed. */
const TOTAL = 128;
/** Distinct users behind those events: answers the heading's "影響了多少人？" */
const TOTAL_USERS = 41;

const ISSUE_TITLE = "Error: 華容道測試錯誤（第 <n> 步）";

export const IssueScene: React.FC = () => {
  const frame = useCurrentFrame();
  // how many events have landed in the issue so far
  const landed = EVENTS.filter(
    (_, i) => frame >= AT.merge + i * GAP + FLY,
  ).length;
  // after the samples land, the count keeps climbing: "可能一天發生上百次"
  const allIn = AT.merge + (EVENTS.length - 1) * GAP + FLY;
  const count = Math.round(
    landed +
      interpolate(
        frame,
        [allIn + 5, allIn + 65],
        [0, TOTAL - EVENTS.length],
        clamp,
      ),
  );
  // each sample event comes from a different player, then users climb with the count
  const users = Math.round(
    landed +
      interpolate(
        frame,
        [allIn + 5, allIn + 65],
        [0, TOTAL_USERS - EVENTS.length],
        clamp,
      ),
  );
  const summary = interpolate(frame, [allIn + 10, allIn + 25], [0, 1], clamp);
  const bump = EVENTS.some((_, i) => {
    const t = frame - (AT.merge + i * GAP + FLY);
    return t >= 0 && t < 6;
  });
  return (
    <Scene style={{ gap: 44 }}>
      <Heading settleAt={AT.events}>
        Issue 分組：影響了<span style={{ color: COLORS.accent }}>多少人</span>？
      </Heading>
      <div style={{ display: "flex", gap: 60, alignItems: "center" }}>
        {/* incoming events */}
        <div style={{ width: 640, position: "relative", height: 560 }}>
          {EVENTS.map((step, i) => {
            const fly = interpolate(
              frame,
              [AT.merge + i * GAP, AT.merge + i * GAP + FLY],
              [0, 1],
              clamp,
            );
            const appear = interpolate(
              frame,
              [AT.events + i * 6, AT.events + i * 6 + 10],
              [0, 1],
              clamp,
            );
            return (
              <div
                key={i}
                style={{
                  position: "absolute",
                  top: i * 68,
                  left: 0,
                  fontFamily: MONO,
                  fontSize: 24,
                  padding: "12px 22px",
                  borderRadius: 12,
                  background: COLORS.panel,
                  border: `2px solid ${COLORS.border}`,
                  color: COLORS.text,
                  whiteSpace: "nowrap",
                  opacity: appear * (1 - fly),
                  transform: `translate(${fly * 700}px, ${fly * (230 - i * 68)}px) scale(${1 - fly * 0.4})`,
                }}
              >
                <span style={{ color: COLORS.error }}>●</span> Error:
                華容道測試錯誤（第 {step} 步）
              </div>
            );
          })}
          <div
            style={{
              position: "absolute",
              top: 200,
              width: "100%",
              textAlign: "center",
              fontSize: 48,
              fontWeight: 700,
              color: COLORS.heading,
              opacity: summary,
            }}
          >
            {TOTAL} 個事件
            <div
              style={{ fontSize: 64, color: COLORS.accent, margin: "6px 0" }}
            >
              ↓
            </div>
            1 個 Issue
          </div>
        </div>

        {/* the issue they group into */}
        <Appear delay={AT.card} style={{ flex: 1 }}>
          <div
            style={{
              background: "#2a1f3d",
              border: `3px solid ${COLORS.accent}`,
              borderRadius: 24,
              padding: "34px 40px",
              boxShadow: `0 0 ${bump ? 70 : 40}px rgba(192,132,252,${bump ? 0.45 : 0.2})`,
            }}
          >
            <div
              style={{ fontSize: 24, color: COLORS.muted, letterSpacing: 2 }}
            >
              ISSUE
            </div>
            <div
              style={{
                fontSize: 36,
                fontWeight: 700,
                color: COLORS.heading,
                margin: "12px 0 28px",
              }}
            >
              {ISSUE_TITLE}
            </div>
            <div style={{ display: "flex", gap: 60 }}>
              <div>
                <div
                  style={{
                    fontSize: 96,
                    fontWeight: 800,
                    color: COLORS.accent,
                    lineHeight: 1,
                    transform: `scale(${bump ? 1.08 : 1})`,
                    transformOrigin: "left bottom",
                  }}
                >
                  {count}
                </div>
                <div
                  style={{ fontSize: 26, color: COLORS.muted, marginTop: 8 }}
                >
                  次發生
                </div>
              </div>
              <div>
                <div
                  style={{
                    fontSize: 96,
                    fontWeight: 800,
                    color: COLORS.heading,
                    lineHeight: 1,
                  }}
                >
                  {users}
                </div>
                <div
                  style={{ fontSize: 26, color: COLORS.muted, marginTop: 8 }}
                >
                  位使用者受影響
                </div>
              </div>
            </div>
          </div>
          <Appear delay={20} distance={15}>
            <div
              style={{
                fontSize: 30,
                color: COLORS.text,
                marginTop: 30,
                lineHeight: 1.6,
              }}
            >
              分組依據：<span style={{ color: COLORS.heading }}>錯誤類型</span>{" "}
              + <span style={{ color: COLORS.heading }}>出錯位置</span>
              <br />
              <span style={{ color: COLORS.muted }}>訊息裡的數字換成</span>{" "}
              <span style={{ fontFamily: MONO, color: COLORS.accent }}>
                {"<n>"}
              </span>
              <span style={{ color: COLORS.muted }}>
                ，不會因步數不同而拆開
              </span>
            </div>
          </Appear>
        </Appear>
      </div>
    </Scene>
  );
};
