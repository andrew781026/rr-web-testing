import React from "react";
import { Appear, Heading, Scene } from "../anim";
import { COLORS, MONO } from "../theme";

/** Minimum requirements per https://develop.sentry.dev/self-hosted/ */
const OPTIONS = [
  {
    name: "官方 self-hosted",
    highlight: false,
    delay: 96,
    /** the hardware requirements appear when the voice-over reaches "至少需要四核心" */
    pointDelays: [106, 112, 207, 213, 219],
    points: [
      "Docker Compose 部署",
      "資料庫、訊息佇列等多個服務",
      "最低 4 核 CPU",
      "16 GB RAM + 16 GB swap",
      "20 GB 磁碟",
    ],
  },
  {
    name: "mock-sentry",
    highlight: true,
    delay: 323,
    pointDelays: [333, 339, 345, 351, 357],
    points: [
      "一個 Node 程序",
      "資料存在本機檔案",
      "npm run dev 秒啟動",
      "接收同樣的 Sentry SDK 資料",
      "Issue、Replay、Web Vitals 檢視器",
    ],
  },
];

export const SelfHostScene: React.FC = () => (
  <Scene style={{ gap: 50, justifyContent: "center" }}>
    <Heading>為什麼不直接架官方版？</Heading>
    <div style={{ display: "flex", gap: 50 }}>
      {OPTIONS.map((o) => (
        <Appear key={o.name} delay={o.delay} style={{ flex: 1 }}>
          <div
            style={{
              background: o.highlight ? "#2a1f3d" : COLORS.panel,
              border: `3px solid ${o.highlight ? COLORS.accent : COLORS.border}`,
              boxShadow: o.highlight ? "0 0 60px rgba(192,132,252,0.25)" : undefined,
              borderRadius: 26,
              padding: "40px 48px",
              boxSizing: "border-box",
            }}
          >
            <div
              style={{
                fontSize: 50,
                fontWeight: 800,
                color: o.highlight ? COLORS.accent : COLORS.heading,
                marginBottom: 24,
              }}
            >
              {o.name}
            </div>
            {o.points.map((p, j) => (
              <Appear key={p} delay={o.pointDelays[j]} distance={15}>
                <div
                  style={{
                    fontSize: 34,
                    lineHeight: 1.75,
                    color: COLORS.text,
                    fontFamily: p.startsWith("npm ") ? MONO : undefined,
                  }}
                >
                  <span style={{ color: o.highlight ? COLORS.ok : COLORS.muted, marginRight: 16 }}>
                    {o.highlight ? "✓" : "•"}
                  </span>
                  {p}
                </div>
              </Appear>
            ))}
          </div>
        </Appear>
      ))}
    </div>
    <Appear delay={471}>
      <div style={{ fontSize: 40, color: COLORS.heading }}>
        先用 <span style={{ color: COLORS.accent, fontWeight: 700 }}>mock-sentry</span>{" "}
        在本機驗證 SDK，需要完整功能時再換成正式自架。
      </div>
    </Appear>
  </Scene>
);
