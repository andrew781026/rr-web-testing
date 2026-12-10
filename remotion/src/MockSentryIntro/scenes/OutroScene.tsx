import React from "react";
import { interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import { Appear, Scene, clamp, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";
import { BreadcrumbMark } from "./TitleScene";

const TAGS = ["一個 Node 程序", "Breadcrumbs", "Session Replay", "Issue 分組", "Web Vitals"];

export const OutroScene: React.FC = () => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const title = useEnter(138, 14);
  // the last scene fades to black on its own
  const out = interpolate(frame, [durationInFrames - 20, durationInFrames], [1, 0], clamp);
  return (
    <Scene
      style={{
        justifyContent: "center",
        alignItems: "center",
        gap: 50,
        opacity: out,
        background: `radial-gradient(circle at 50% 50%, #2a1f3d 0%, ${COLORS.bg} 60%)`,
      }}
    >
      <Appear delay={5}>
        <div style={{ fontSize: 46, color: COLORS.heading }}>
          下次使用者說「壞了」，你已經<span style={{ color: COLORS.accent }}>知道發生了什麼</span>。
        </div>
      </Appear>
      <BreadcrumbMark size={26} delay={130} />
      <div
        style={{
          fontSize: 130,
          fontWeight: 800,
          color: COLORS.heading,
          opacity: title,
          transform: `scale(${0.85 + title * 0.15})`,
        }}
      >
        mock-<span style={{ color: COLORS.accent }}>sentry</span>
      </div>
      <div style={{ display: "flex", gap: 24 }}>
        {TAGS.map((t, i) => (
          <Appear key={t} delay={175 + i * 8} distance={20}>
            <div
              style={{
                fontSize: 34,
                padding: "14px 30px",
                borderRadius: 999,
                border: `2px solid ${COLORS.accent}`,
                color: COLORS.heading,
              }}
            >
              {t}
            </div>
          </Appear>
        ))}
      </div>
      <Appear delay={291}>
        <div style={{ fontSize: 40, color: COLORS.text, marginTop: 20 }}>
          準備好了？把 <span style={{ fontFamily: MONO, color: COLORS.accent }}>DSN</span>{" "}
          換成自架 Sentry，程式碼不用改。
        </div>
      </Appear>
    </Scene>
  );
};
