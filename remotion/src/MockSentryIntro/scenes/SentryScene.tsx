import React from "react";
import { Appear, Heading, Scene } from "../anim";
import { COLORS } from "../theme";

/** Each card answers one of the opening scene's questions; `delay` follows the voice-over. */
const FEATURES = [
  { q: "哪一行出錯？", icon: "🐞", title: "例外與堆疊", body: "錯誤類型、訊息與出錯的程式碼位置", delay: 200 },
  { q: "使用者做了什麼？", icon: "👣", title: "Breadcrumbs", body: "出錯前的點擊、請求與換頁", delay: 284 },
  { q: "當時畫面長怎樣？", icon: "🎬", title: "Session Replay", body: "像影片一樣重播出錯前的操作", delay: 368 },
  { q: "影響了多少人？", icon: "📊", title: "Issue 分組", body: "同類錯誤合併計數、通知與分析", delay: 460 },
];

export const SentryScene: React.FC = () => (
  <Scene style={{ gap: 56, justifyContent: "center" }}>
    <Heading>
      Sentry：把<span style={{ color: COLORS.accent }}>現場</span>帶回來
    </Heading>
    <Appear delay={10}>
      <div style={{ fontSize: 44, color: COLORS.text }}>
        開源的錯誤監控平台：程式出錯時，自動把現場資訊送到伺服器。
      </div>
    </Appear>
    <div style={{ display: "flex", gap: 32 }}>
      {FEATURES.map((f) => (
        <Appear key={f.title} delay={f.delay} style={{ flex: 1 }}>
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
            <div style={{ fontSize: 28, color: COLORS.error, fontWeight: 700, marginBottom: 14 }}>
              {f.q}
            </div>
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
