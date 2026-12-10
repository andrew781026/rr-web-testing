import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Appear, Heading, Scene, clamp } from "../anim";
import { COLORS, MONO } from "../theme";

const BOX_W = 440;
const GAP = 170;

const Box: React.FC<{
  title: string;
  lines: string[];
  highlight?: boolean;
  delay: number;
}> = ({ title, lines, highlight, delay }) => (
  <Appear delay={delay}>
    <div
      style={{
        width: BOX_W,
        height: 330,
        boxSizing: "border-box",
        padding: "40px 36px",
        borderRadius: 26,
        background: highlight ? "#2a1f3d" : COLORS.panel,
        border: `3px solid ${highlight ? COLORS.accent : COLORS.border}`,
        boxShadow: highlight ? `0 0 60px rgba(192,132,252,0.25)` : undefined,
      }}
    >
      <div
        style={{
          fontSize: 44,
          fontWeight: 700,
          color: highlight ? COLORS.accent : COLORS.heading,
          marginBottom: 26,
        }}
      >
        {title}
      </div>
      {lines.map((l) => (
        <div
          key={l}
          style={{
            fontFamily: MONO,
            fontSize: 26,
            color: COLORS.text,
            lineHeight: 1.7,
          }}
        >
          {l}
        </div>
      ))}
    </div>
  </Appear>
);

/** Arrow that draws itself, then carries a moving "packet" labelled `label`. */
const Arrow: React.FC<{ start: number; label: string }> = ({
  start,
  label,
}) => {
  const frame = useCurrentFrame();
  const draw = interpolate(frame, [start, start + 15], [0, 1], clamp);
  // packet loops every 45 frames once the arrow is drawn
  const t = frame - start - 15;
  const packet = t < 0 ? -1 : (t % 45) / 45;
  return (
    <div style={{ width: GAP, position: "relative", height: 330 }}>
      <svg width={GAP} height={330} style={{ position: "absolute", inset: 0 }}>
        {/* a zero-length line with round caps would still show as a dot */}
        {draw > 0 ? (
          <line
            x1={10}
            y1={165}
            x2={10 + (GAP - 30) * draw}
            y2={165}
            stroke={COLORS.muted}
            strokeWidth={5}
            strokeLinecap="round"
          />
        ) : null}
        {draw >= 1 ? (
          <polygon
            points={`${GAP - 30},150 ${GAP - 6},165 ${GAP - 30},180`}
            fill={COLORS.muted}
          />
        ) : null}
        {packet >= 0 ? (
          <circle
            cx={10 + (GAP - 40) * packet}
            cy={165}
            r={12}
            fill={COLORS.accent}
            opacity={interpolate(packet, [0, 0.1, 0.85, 1], [0, 1, 1, 0])}
          />
        ) : null}
      </svg>
      <div
        style={{
          position: "absolute",
          top: 100,
          width: "100%",
          textAlign: "center",
          fontFamily: MONO,
          fontSize: 22,
          color: COLORS.muted,
          opacity: draw,
        }}
      >
        {label}
      </div>
    </div>
  );
};

export const FlowScene: React.FC = () => (
  <Scene style={{ gap: 80, justifyContent: "center" }}>
    <Heading>運作方式</Heading>
    <div style={{ display: "flex", alignItems: "center" }}>
      <Box
        title="你的 App"
        lines={["@sentry/vue", "@sentry/nuxt", "DSN → localhost"]}
        delay={55}
      />
      <Arrow start={150} label="envelope" />
      <Box
        title="mock-sentry"
        lines={[
          "Express :3001",
          "POST /api/:id/envelope",
          "event · replay · span",
        ]}
        highlight
        delay={165}
      />
      <Arrow start={370} label="/api + SSE" />
      <Box
        title="檢視器"
        lines={["Vue + Pinia :5173", "儀表板 · Issues", "Replay · Web Vitals"]}
        delay={380}
      />
    </div>
    <Appear delay={480}>
      <div style={{ fontSize: 36, color: COLORS.muted }}>
        資料只存在記憶體，重啟即清空；有新資料時透過 SSE 即時更新畫面。
      </div>
    </Appear>
  </Scene>
);
