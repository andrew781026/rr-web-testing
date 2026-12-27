import React from "react";
import { useCurrentFrame } from "remotion";
import { Appear, Heading, Scene } from "../anim";
import { COLORS, MONO } from "../theme";

/** Reveals `text` one character every `speed` frames, starting at `start`. */
const Typed: React.FC<{ text: string; start: number; speed?: number }> = ({ text, start, speed = 1.2 }) => {
  const frame = useCurrentFrame();
  const shown = Math.max(0, Math.min(text.length, Math.floor((frame - start) / speed)));
  const typing = shown > 0 && shown < text.length;
  return (
    <>
      {text.slice(0, shown)}
      <span style={{ opacity: typing ? 1 : 0, color: COLORS.accent }}>▍</span>
    </>
  );
};

/** Each step appears as the voice-over names it. */
const STEP_DELAYS = [86, 129, 208];

const STEPS = [
  { title: "啟動 mock-sentry", code: "cd mock-sentry && npm run dev" },
  { title: "把 DSN 指向本機", code: "Sentry.init({ dsn: 'http://public@localhost:3001/1' })" },
  { title: "打開儀表板", code: "http://localhost:5173" },
];

export const SetupScene: React.FC = () => (
  <Scene style={{ gap: 56, justifyContent: "center" }}>
    <Heading>三步驟開始使用</Heading>
    {STEPS.map((s, i) => {
      const delay = STEP_DELAYS[i];
      return (
        <Appear key={s.title} delay={delay} style={{ display: "flex", alignItems: "center", gap: 40 }}>
          <div
            style={{
              width: 84,
              height: 84,
              borderRadius: "50%",
              background: COLORS.accentStrong,
              color: "#fff",
              fontSize: 46,
              fontWeight: 800,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            {i + 1}
          </div>
          <div style={{ width: 380, flexShrink: 0, whiteSpace: "nowrap", fontSize: 42, color: COLORS.heading, fontWeight: 700 }}>{s.title}</div>
          <div
            style={{
              flex: 1,
              minWidth: 0,
              background: COLORS.code,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 16,
              padding: "24px 32px",
              fontFamily: MONO,
              fontSize: 28,
              color: COLORS.ok,
              whiteSpace: "pre",
            }}
          >
            <Typed text={s.code} start={delay + 10} />
          </div>
        </Appear>
      );
    })}
  </Scene>
);
