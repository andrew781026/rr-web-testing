import React from "react";
import { Appear, Heading, Scene, useEnter } from "../anim";
import { COLORS } from "../theme";

/** Each card answers one of the opening scene's questions; `delay` follows the voice-over. */
const FEATURES = [
  { q: "哪一行出錯？", icon: "🐞", title: "例外與堆疊", body: "錯誤類型、訊息與出錯的程式碼位置", delay: 215 },
  { q: "使用者做了什麼？", icon: "👣", title: "Breadcrumbs", body: "出錯前的點擊、請求與換頁", delay: 295 },
  { q: "當時畫面長怎樣？", icon: "🎬", title: "Session Replay", body: "像影片一樣重播出錯前的操作", delay: 366 },
  { q: "影響了多少人？", icon: "📊", title: "Issue 分組", body: "同類錯誤合併計數、通知與分析", delay: 437 },
];

/** "它會自動帶回現場：" — the opening's questions come back as empty cards waiting for answers. */
const QUESTIONS_AT = 157;

const Card: React.FC<{ feature: (typeof FEATURES)[number] }> = ({ feature: f }) => {
  const filled = useEnter(f.delay);
  return (
    <div
      style={{
        background: `rgba(31,32,40,${filled})`, // COLORS.panel, fading in
        border: `2px ${filled > 0.5 ? "solid" : "dashed"} ${COLORS.border}`,
        borderRadius: 24,
        padding: "36px 32px",
        height: "100%",
        minHeight: 300,
        boxSizing: "border-box",
      }}
    >
      <div style={{ fontSize: 28, color: COLORS.error, fontWeight: 700, marginBottom: 14 }}>{f.q}</div>
      <div style={{ opacity: filled, transform: `translateY(${(1 - filled) * 20}px)` }}>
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
    </div>
  );
};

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
        <Appear key={f.title} delay={QUESTIONS_AT} distance={20} style={{ flex: 1 }}>
          <Card feature={f} />
        </Appear>
      ))}
    </div>
  </Scene>
);
