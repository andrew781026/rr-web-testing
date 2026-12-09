import React from "react";
import { Appear, Heading, Scene } from "../anim";
import { COLORS } from "../theme";

const PAINS = [
  { icon: "🔑", title: "需要帳號與網路", body: "每次開發都得連到 sentry.io" },
  { icon: "🧪", title: "測試資料混進正式專案", body: "練習用的錯誤也被記錄下來" },
  { icon: "🔍", title: "很難驗證送出了什麼", body: "e2e 測試看不到 SDK 送出的內容" },
];

export const ProblemScene: React.FC = () => (
  <Scene style={{ gap: 70, justifyContent: "center" }}>
    <Heading>開發時，錯誤要送去哪裡？</Heading>
    <div style={{ display: "flex", gap: 40 }}>
      {PAINS.map((p, i) => (
        <Appear key={p.title} delay={15 + i * 12} style={{ flex: 1 }}>
          <div
            style={{
              background: COLORS.panel,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "44px 40px",
              height: 300,
              boxSizing: "border-box",
            }}
          >
            <div style={{ fontSize: 64 }}>{p.icon}</div>
            <div
              style={{
                fontSize: 42,
                fontWeight: 700,
                color: COLORS.heading,
                margin: "20px 0 14px",
              }}
            >
              {p.title}
            </div>
            <div style={{ fontSize: 30, color: COLORS.muted }}>{p.body}</div>
          </div>
        </Appear>
      ))}
    </div>
    <Appear delay={70}>
      <div style={{ fontSize: 50, color: COLORS.heading }}>
        → 用 <span style={{ color: COLORS.accent, fontWeight: 700 }}>mock-sentry</span>{" "}
        在本機把它們接住
      </div>
    </Appear>
  </Scene>
);
