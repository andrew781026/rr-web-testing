import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Appear, Scene, clamp, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";

/** Frame each beat appears, following the voice-over ("凌晨兩點四十七分，客服傳來訊息…"). */
const AT = {
  clock: 0,
  message: 45,
  screenshot: 150,
  terminal: 210,
  stamp: 330,
  questions: [375, 425, 470],
};

const TERMINAL = [
  { text: "$ npm run dev", color: COLORS.text },
  { text: "  ready in 312 ms", color: COLORS.muted },
  { text: "$ 點擊「送出」× 20", color: COLORS.text },
  { text: "  ✓ 一切正常", color: COLORS.ok },
];

const QUESTIONS = ["使用者做了什麼？", "哪一行出錯？", "當時畫面長怎樣？"];

const Panel: React.FC<{ title: string; children: React.ReactNode; style?: React.CSSProperties }> = ({
  title,
  children,
  style,
}) => (
  <div
    style={{
      background: COLORS.panel,
      border: `2px solid ${COLORS.border}`,
      borderRadius: 24,
      padding: "28px 34px",
      boxSizing: "border-box",
      height: 420,
      ...style,
    }}
  >
    <div style={{ fontSize: 26, color: COLORS.muted, marginBottom: 22, letterSpacing: 2 }}>{title}</div>
    {children}
  </div>
);

/** A screenshot too blurry to tell anything from. */
const BlurryShot: React.FC = () => (
  <div
    style={{
      width: 300,
      height: 170,
      borderRadius: 12,
      overflow: "hidden",
      background: "#e9e4da",
      filter: "blur(5px)",
      padding: 18,
      boxSizing: "border-box",
    }}
  >
    <div style={{ height: 18, width: "60%", background: "#9a8f80", borderRadius: 4 }} />
    <div style={{ display: "flex", gap: 10, marginTop: 18 }}>
      <div style={{ flex: 1, height: 70, background: "#c9a26a" }} />
      <div style={{ flex: 1, height: 70, background: "#d45d4f" }} />
      <div style={{ flex: 1, height: 70, background: "#c9a26a" }} />
    </div>
    <div style={{ height: 16, width: "40%", background: "#d45d4f", marginTop: 16, borderRadius: 4 }} />
  </div>
);

export const PainScene: React.FC = () => {
  const frame = useCurrentFrame();
  const clock = useEnter(AT.clock + 5, 12);
  const stamp = useEnter(AT.stamp, 10);
  // the clock's colon blinks once per second
  const colon = Math.floor(frame / 15) % 2 === 0 ? 1 : 0.25;
  return (
    <Scene
      style={{
        gap: 44,
        justifyContent: "center",
        background: `radial-gradient(circle at 20% 10%, #2a1a1d 0%, ${COLORS.bg} 55%)`,
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "baseline",
          gap: 28,
          opacity: clock,
          transform: `scale(${0.9 + clock * 0.1})`,
          transformOrigin: "left center",
        }}
      >
        <div style={{ fontFamily: MONO, fontSize: 110, fontWeight: 700, color: COLORS.heading }}>
          02<span style={{ opacity: colon }}>:</span>47
        </div>
        <div style={{ fontSize: 40, color: COLORS.muted }}>🌙 凌晨，手機亮了</div>
      </div>

      <div style={{ display: "flex", gap: 44 }}>
        <Appear delay={AT.message} style={{ flex: 1 }}>
          <Panel title="客服｜使用者回報">
            <div
              style={{
                display: "inline-block",
                background: "#3a2a2e",
                borderRadius: "22px 22px 22px 6px",
                padding: "18px 28px",
                fontSize: 40,
                color: COLORS.heading,
              }}
            >
              按了「送出」就壞了 😡
            </div>
            <Appear delay={AT.screenshot - AT.message} distance={20} style={{ marginTop: 24 }}>
              <div style={{ display: "flex", alignItems: "flex-end", gap: 20 }}>
                <BlurryShot />
                <div style={{ fontSize: 26, color: COLORS.muted }}>📷 截圖.jpg</div>
              </div>
            </Appear>
          </Panel>
        </Appear>

        <Appear delay={AT.terminal} style={{ flex: 1, position: "relative" }}>
          <Panel title="你的電腦" style={{ background: COLORS.code }}>
            {TERMINAL.map((l, i) => (
              <div
                key={l.text}
                style={{
                  fontFamily: MONO,
                  fontSize: 32,
                  lineHeight: 1.75,
                  color: l.color,
                  whiteSpace: "pre",
                  opacity: interpolate(frame, [AT.terminal + 15 + i * 20, AT.terminal + 22 + i * 20], [0, 1], clamp),
                }}
              >
                {l.text}
              </div>
            ))}
          </Panel>
          <div
            style={{
              position: "absolute",
              right: 40,
              bottom: 50,
              fontSize: 60,
              fontWeight: 900,
              color: COLORS.error,
              border: `6px solid ${COLORS.error}`,
              borderRadius: 14,
              padding: "6px 26px",
              opacity: stamp,
              transform: `rotate(-8deg) scale(${2 - stamp})`,
              letterSpacing: 6,
            }}
          >
            無法重現
          </div>
        </Appear>
      </div>

      <div style={{ display: "flex", gap: 30 }}>
        {QUESTIONS.map((q, i) => (
          <Appear key={q} delay={AT.questions[i]} distance={25} style={{ flex: 1 }}>
            <div
              style={{
                fontSize: 42,
                fontWeight: 700,
                color: COLORS.heading,
                borderLeft: `6px solid ${COLORS.error}`,
                padding: "10px 0 10px 26px",
              }}
            >
              {q}
            </div>
          </Appear>
        ))}
      </div>
    </Scene>
  );
};
