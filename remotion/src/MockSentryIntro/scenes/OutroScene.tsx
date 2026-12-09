import React from "react";
import { Appear, Scene, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";
import { BreadcrumbMark } from "./TitleScene";

const TAGS = ["本機自架", "一個 Node 程序", "breadcrumbs 時間軸", "Playwright e2e 驗證"];

export const OutroScene: React.FC = () => {
  const title = useEnter(5, 14);
  return (
    <Scene
      style={{
        justifyContent: "center",
        alignItems: "center",
        gap: 50,
        background: `radial-gradient(circle at 50% 50%, #2a1f3d 0%, ${COLORS.bg} 60%)`,
      }}
    >
      <BreadcrumbMark size={26} />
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
          <Appear key={t} delay={20 + i * 8} distance={20}>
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
      <Appear delay={60}>
        <div style={{ fontSize: 40, color: COLORS.text, marginTop: 20 }}>
          準備好了？把 <span style={{ fontFamily: MONO, color: COLORS.accent }}>DSN</span>{" "}
          換成自架 Sentry，程式碼不用改。
        </div>
      </Appear>
    </Scene>
  );
};
