import React from "react";
import { Appear, Heading, Scene } from "../anim";
import { COLORS } from "../theme";

const FEATURES = [
  { icon: "🐞", title: "捕捉錯誤", body: "前後端拋出的例外與堆疊" },
  { icon: "👣", title: "Breadcrumbs", body: "記錄出錯前的點擊、請求與換頁" },
  { icon: "🎬", title: "Session Replay", body: "像影片一樣重播出錯前的畫面操作" },
  { icon: "📊", title: "集中檢視", body: "搜尋、通知、分析" },
];

export const SentryScene: React.FC = () => (
  <Scene style={{ gap: 56, justifyContent: "center" }}>
    <Heading>Sentry 是什麼？</Heading>
    <Appear delay={10}>
      <div style={{ fontSize: 44, color: COLORS.text }}>
        開源的錯誤監控平台：程式出錯時，自動把現場資訊送到伺服器。
      </div>
    </Appear>
    <div style={{ display: "flex", gap: 32 }}>
      {FEATURES.map((f, i) => (
        <Appear key={f.title} delay={30 + i * 12} style={{ flex: 1 }}>
          <div
            style={{
              background: COLORS.panel,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "36px 32px",
              height: "100%",
              minHeight: 300,
              boxSizing: "border-box",
            }}
          >
            <div style={{ fontSize: 64 }}>{f.icon}</div>
            <div
              style={{
                fontSize: 38,
                fontWeight: 700,
                color: COLORS.heading,
                margin: "18px 0 12px",
              }}
            >
              {f.title}
            </div>
            <div style={{ fontSize: 28, color: COLORS.muted, lineHeight: 1.5 }}>{f.body}</div>
          </div>
        </Appear>
      ))}
    </div>
  </Scene>
);
