import React from "react";
import { Appear, Heading, Scene, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";

type Level = "info" | "warning";

/** Condensed from breadcrumbs mock-sentry captured from a huarongdao session (see public/screens/event-detail.png). */
const CRUMBS: { time: string; category: string; text: string; level: Level }[] = [
  { time: "05:48:49.983", category: "ui.click", text: "點擊 piece-soldier3", level: "info" },
  { time: "05:48:49.984", category: "game.select", text: "選取 兵", level: "info" },
  { time: "05:48:49.990", category: "game.move", text: "兵 往 right 移動", level: "info" },
  { time: "05:48:50.265", category: "ui.click", text: "點擊 piece-guanyu", level: "info" },
  { time: "05:48:50.273", category: "game.move", text: "關羽 無法往 down 移動", level: "warning" },
  { time: "05:48:51.012", category: "ui.click", text: "點擊 throw-test-error", level: "info" },
];

const STEP = 18;
const ROW_H = 74;
/** Rows start when the voice-over reaches "Breadcrumbs 把…排成時間軸". */
const FIRST = 110;

const Row: React.FC<{ crumb: (typeof CRUMBS)[number]; delay: number }> = ({ crumb, delay }) => {
  const p = useEnter(delay);
  const color = crumb.level === "warning" ? COLORS.warning : COLORS.accent;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 34,
        opacity: p,
        transform: `translateX(${(1 - p) * -60}px)`,
        fontSize: 34,
        height: ROW_H,
      }}
    >
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: color,
          boxShadow: `0 0 18px ${color}`,
          flexShrink: 0,
        }}
      />
      <span style={{ fontFamily: MONO, fontSize: 26, color: COLORS.muted, width: 220 }}>
        {crumb.time}
      </span>
      <span style={{ fontFamily: MONO, fontSize: 28, color, width: 230 }}>{crumb.category}</span>
      <span style={{ color: COLORS.heading }}>{crumb.text}</span>
    </div>
  );
};

export const BreadcrumbScene: React.FC = () => {
  const errorDelay = FIRST + CRUMBS.length * STEP + 6;
  const err = useEnter(errorDelay, 12);
  return (
    <Scene style={{ gap: 40 }}>
      <Heading>Breadcrumbs：錯誤發生前，使用者做了什麼？</Heading>
      <div style={{ display: "flex", gap: 80, flex: 1 }}>
        <div style={{ flex: 1, position: "relative", paddingTop: 20 }}>
          {/* timeline rail */}
          <div
            style={{
              position: "absolute",
              left: 10,
              // from the centre of the first dot to the centre of the last one
              top: 20 + ROW_H / 2,
              height: (CRUMBS.length - 1) * ROW_H,
              width: 2,
              background: COLORS.border,
            }}
          />
          {CRUMBS.map((c, i) => (
            <Row key={c.time} crumb={c} delay={FIRST + i * STEP} />
          ))}
          <div
            style={{
              marginTop: 24,
              opacity: err,
              transform: `scale(${0.9 + err * 0.1})`,
              transformOrigin: "left center",
              background: "rgba(248,113,113,0.12)",
              border: `3px solid ${COLORS.error}`,
              borderRadius: 18,
              padding: "20px 30px",
              fontSize: 40,
              fontWeight: 700,
              color: COLORS.error,
              display: "inline-block",
            }}
          >
            Error: 華容道測試錯誤（第 2 步）
          </div>
        </div>
        <Appear delay={errorDelay + 20} style={{ width: 520 }}>
          <div
            style={{
              background: COLORS.panel,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "36px 36px",
              fontSize: 30,
              lineHeight: 1.6,
            }}
          >
            <div style={{ color: COLORS.heading, fontWeight: 700, fontSize: 34, marginBottom: 14 }}>
              data-sentry-id
            </div>
            點擊紀錄不再是一長串 CSS 路徑，而是一眼看懂的
            <span style={{ fontFamily: MONO, color: COLORS.accent }}> 點擊 throw-test-error</span>。
          </div>
        </Appear>
      </div>
    </Scene>
  );
};
