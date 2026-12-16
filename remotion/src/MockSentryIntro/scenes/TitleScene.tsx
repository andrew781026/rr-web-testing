import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Scene, useEnter, clamp } from "../anim";
import { COLORS } from "../theme";

/** A trail of dots ending in an "error" dot: breadcrumbs leading to an event. */
export const BreadcrumbMark: React.FC<{ size?: number; delay?: number }> = ({
  size = 28,
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.6 }}>
      {[0, 1, 2, 3].map((i) => {
        const p = interpolate(frame - delay - i * 5, [0, 10], [0, 1], clamp);
        const last = i === 3;
        return (
          <div
            key={i}
            style={{
              width: last ? size * 1.6 : size,
              height: last ? size * 1.6 : size,
              borderRadius: "50%",
              background: last ? COLORS.error : COLORS.accent,
              opacity: p * (last ? 1 : 0.45 + i * 0.18),
              transform: `scale(${p})`,
              boxShadow: last ? `0 0 ${size}px ${COLORS.error}` : undefined,
            }}
          />
        );
      })}
    </div>
  );
};

export const TitleScene: React.FC = () => {
  // name and tagline land as the voice-over says them ("它叫做 mock sentry，在本機驗證…")
  const title = useEnter(38, 14);
  const sub = useEnter(65);
  return (
    <Scene
      style={{
        justifyContent: "center",
        alignItems: "center",
        gap: 48,
        background: `radial-gradient(circle at 50% 40%, #2a1f3d 0%, ${COLORS.bg} 60%)`,
      }}
    >
      <BreadcrumbMark size={34} />
      <div
        style={{
          fontSize: 170,
          fontWeight: 800,
          letterSpacing: 4,
          color: COLORS.heading,
          transform: `scale(${0.8 + title * 0.2})`,
          opacity: title,
        }}
      >
        mock-<span style={{ color: COLORS.accent }}>sentry</span>
      </div>
      <div style={{ fontSize: 52, opacity: sub, color: COLORS.text }}>
        在本機驗證 Sentry 整合的輕量工具
      </div>
    </Scene>
  );
};
