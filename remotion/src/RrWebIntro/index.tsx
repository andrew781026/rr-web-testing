import React from "react";
import { AbsoluteFill } from "remotion";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { Appear, Heading, ProgressBar, Scene } from "../MockSentryIntro/anim";
import { COLORS, FPS, MONO, TRANSITION } from "../MockSentryIntro/theme";

export { FPS };

/** 各幕長度（格，30fps）。沒有口播，長度固定。 */
const SCENES = {
  title: 360,
  record: 540,
  replay: 540,
  sentry: 480,
  weather: 420,
} as const;
const ORDER = Object.keys(SCENES) as (keyof typeof SCENES)[];
export const RR_TOTAL_FRAMES =
  Object.values(SCENES).reduce((a, b) => a + b, 0) -
  TRANSITION * (ORDER.length - 1);

const Card: React.FC<{
  title: string;
  desc: string;
  delay: number;
  color?: string;
}> = ({ title, desc, delay, color = COLORS.accent }) => (
  <Appear delay={delay} style={{ flex: 1 }}>
    <div
      style={{
        background: COLORS.panel,
        border: `1px solid ${COLORS.border}`,
        borderTop: `5px solid ${color}`,
        borderRadius: 16,
        padding: "28px 30px",
        height: "100%",
        boxSizing: "border-box",
      }}
    >
      <div style={{ fontSize: 40, fontWeight: 700, color: COLORS.heading }}>
        {title}
      </div>
      <div style={{ fontSize: 30, marginTop: 14, lineHeight: 1.5 }}>{desc}</div>
    </div>
  </Appear>
);

const Code: React.FC<{ lines: string[]; delay?: number }> = ({
  lines,
  delay = 0,
}) => (
  <Appear delay={delay}>
    <pre
      style={{
        margin: 0,
        background: COLORS.code,
        border: `1px solid ${COLORS.border}`,
        borderRadius: 14,
        padding: "24px 30px",
        fontFamily: MONO,
        fontSize: 28,
        lineHeight: 1.6,
        color: COLORS.text,
      }}
    >
      {lines.join("\n")}
    </pre>
  </Appear>
);

const Row: React.FC<{ children: React.ReactNode; top?: number }> = ({
  children,
  top = 60,
}) => (
  <div style={{ display: "flex", gap: 36, marginTop: top }}>{children}</div>
);

const Bullet: React.FC<{ delay: number; children: React.ReactNode }> = ({
  delay,
  children,
}) => (
  <Appear delay={delay} distance={24}>
    <div style={{ fontSize: 36, margin: "0 0 22px", display: "flex", gap: 18 }}>
      <span style={{ color: COLORS.accent }}>●</span>
      <span>{children}</span>
    </div>
  </Appear>
);

const TitleScene: React.FC = () => (
  <Scene style={{ justifyContent: "center" }}>
    <Heading>rr-web 功能介紹</Heading>
    <Appear delay={20}>
      <div style={{ fontSize: 40, color: COLORS.muted, marginTop: 20 }}>
        錄製使用者操作、回放、錯誤回報，一個 Nuxt 4 範例專案
      </div>
    </Appear>
    <Row top={70}>
      <Card delay={50} title="Nuxt 4" desc="應用框架" />
      <Card delay={65} title="Vue 3" desc="前端與 Composition API" />
      <Card delay={80} title="Element Plus" desc="按鈕、上傳、卡片元件" />
      <Card
        delay={95}
        title="rrweb / Sentry"
        desc="錄製回放與錯誤追蹤"
        color={COLORS.error}
      />
    </Row>
  </Scene>
);

const RecordScene: React.FC = () => (
  <Scene>
    <Heading>1. 錄製：rrweb</Heading>
    <Row top={40}>
      <div style={{ flex: 1 }}>
        <Bullet delay={20}>首頁的「Start Recording」按鈕啟動 rrweb</Bullet>
        <Bullet delay={50}>
          事件暫存在記憶體，rrweb 延遲載入、只在 client 端執行
        </Bullet>
        <Bullet delay={80}>停止後出現「Export (N events)」與「Clear」</Bullet>
        <Bullet delay={110}>匯出 .txt：每行一個 JSON 事件</Bullet>
      </div>
      <div style={{ flex: 1 }}>
        <Code
          delay={40}
          lines={[
            "// useRecorder.ts",
            "const { record } = await import('rrweb')",
            "stopFn = record({",
            "  emit(event) { events.value.push(event) },",
            "})",
            "",
            "events.map(e => JSON.stringify(e))",
            "      .join('\\n')   // rrweb-events-<時間>.txt",
          ]}
        />
      </div>
    </Row>
    <Appear delay={150}>
      <div style={{ display: "flex", gap: 20, marginTop: 40 }}>
        {[
          ["Start Recording", COLORS.accentStrong],
          ["Stop Recording", COLORS.error],
          ["Export (128 events)", COLORS.ok],
        ].map(([t, c]) => (
          <div
            key={t}
            style={{
              background: c,
              color: "#101014",
              fontSize: 30,
              fontWeight: 700,
              padding: "14px 28px",
              borderRadius: 10,
            }}
          >
            {t}
          </div>
        ))}
      </div>
    </Appear>
  </Scene>
);

const ReplayScene: React.FC = () => (
  <Scene>
    <Heading>2. 回放：/replay 頁面</Heading>
    <Row top={40}>
      <div style={{ flex: 1 }}>
        <Bullet delay={20}>拖放或選擇剛匯出的 .txt 檔</Bullet>
        <Bullet delay={50}>以換行分割，逐行 JSON.parse 還原事件</Bullet>
        <Bullet delay={80}>
          交給 rrweb-player 播放（延遲載入，僅 client 端）
        </Bullet>
        <Bullet delay={110}>格式不符時顯示錯誤提示</Bullet>
      </div>
      <div style={{ flex: 1 }}>
        <Appear delay={40}>
          <div
            style={{
              border: `3px dashed ${COLORS.accent}`,
              borderRadius: 18,
              padding: "60px 30px",
              textAlign: "center",
              fontSize: 34,
              background: COLORS.panel,
            }}
          >
            Drop rrweb <b style={{ color: COLORS.accent }}>.txt</b> file here
            <div style={{ fontSize: 26, color: COLORS.muted, marginTop: 14 }}>
              or click to upload
            </div>
          </div>
        </Appear>
        <div style={{ height: 24 }} />
        <Code
          delay={90}
          lines={[
            "lines = text.trim().split('\\n')",
            "events = lines.map(JSON.parse)",
          ]}
        />
      </div>
    </Row>
    <Appear delay={170}>
      <div style={{ fontSize: 32, color: COLORS.warning, marginTop: 36 }}>
        匯出與讀取的格式必須同步：每行一個 JSON 事件
      </div>
    </Appear>
  </Scene>
);

const SentryScene: React.FC = () => (
  <Scene>
    <Heading>3. 錯誤回報：Sentry</Heading>
    <Row top={40}>
      <div style={{ flex: 1 }}>
        <Bullet delay={20}>
          @sentry/nuxt 模組，client 與 server 各有 init 設定
        </Bullet>
        <Bullet delay={50}>
          client 啟用 replayIntegration（Session Replay）
        </Bullet>
        <Bullet delay={80}>tracesSampleRate 1.0、enableLogs 開啟</Bullet>
        <Bullet delay={110}>錯誤取樣：一般 session 10%，發生錯誤時 100%</Bullet>
        <Bullet delay={140}>「Throw Sample Error」按鈕丟出範例錯誤</Bullet>
      </div>
      <div style={{ flex: 1 }}>
        <Code
          delay={40}
          lines={[
            "Sentry.init({",
            "  tracesSampleRate: 1.0,",
            "  replaysSessionSampleRate: 0.1,",
            "  replaysOnErrorSampleRate: 1.0,",
            "  integrations: [Sentry.replayIntegration()],",
            "  enableLogs: true,",
            "})",
          ]}
        />
        <Appear delay={170}>
          <div
            style={{
              marginTop: 24,
              background: COLORS.error,
              color: "#101014",
              fontSize: 30,
              fontWeight: 700,
              padding: "14px 28px",
              borderRadius: 10,
              width: "max-content",
            }}
          >
            Error: Sentry Example Error
          </div>
        </Appear>
      </div>
    </Row>
  </Scene>
);

const WeatherScene: React.FC = () => (
  <Scene>
    <Heading>4. 天氣元件與總結</Heading>
    <Row top={40}>
      <div style={{ flex: 1 }}>
        <Bullet delay={20}>Weather 元件呼叫 OpenWeather One Call 3.0</Bullet>
        <Bullet delay={50}>瀏覽器定位取得座標，單位為攝氏</Bullet>
        <Bullet delay={80}>顯示氣溫、體感、濕度、風速、氣壓與未來幾小時</Bullet>
        <Bullet delay={110}>需設定 OPENWEATHER_API_KEY（runtimeConfig）</Bullet>
      </div>
      <div style={{ flex: 1 }}>
        <Appear delay={40}>
          <div
            style={{
              background: COLORS.panel,
              border: `1px solid ${COLORS.border}`,
              borderRadius: 16,
              padding: 30,
              fontSize: 30,
            }}
          >
            <div
              style={{ fontSize: 72, fontWeight: 700, color: COLORS.heading }}
            >
              26°C
            </div>
            <div style={{ color: COLORS.muted }}>
              Feels like 28°C · Humidity 70%
            </div>
            <div style={{ color: COLORS.muted }}>
              Wind 3 m/s · Pressure 1012 hPa
            </div>
          </div>
        </Appear>
      </div>
    </Row>
    <Appear delay={160}>
      <div style={{ fontSize: 36, color: COLORS.heading, marginTop: 40 }}>
        錄製 → 匯出 → 回放，加上 Sentry 錯誤回報：重現問題不再靠猜
      </div>
    </Appear>
  </Scene>
);

const COMPONENTS = {
  title: TitleScene,
  record: RecordScene,
  replay: ReplayScene,
  sentry: SentryScene,
  weather: WeatherScene,
};

export const RrWebIntro: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: COLORS.bg }}>
    <TransitionSeries>
      {ORDER.flatMap((key, i) => {
        const C = COMPONENTS[key];
        const items = [
          <TransitionSeries.Sequence key={key} durationInFrames={SCENES[key]}>
            <C />
          </TransitionSeries.Sequence>,
        ];
        if (i < ORDER.length - 1)
          items.push(
            <TransitionSeries.Transition
              key={`${key}-t`}
              presentation={fade()}
              timing={linearTiming({ durationInFrames: TRANSITION })}
            />,
          );
        return items;
      })}
    </TransitionSeries>
    <ProgressBar />
  </AbsoluteFill>
);
