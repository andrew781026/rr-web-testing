import React from "react";
import { interpolate, useCurrentFrame } from "remotion";
import { Appear, Heading, Scene, clamp, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";

/** Frame each beat appears, following the voice-over. */
const AT = {
  error: 130,
  frames: [236, 251, 266, 281],
  /** "略過函式庫的部分": library frames fade, your own frame gets outlined */
  mark: 337,
  code: 392,
  highlight: 424,
};

/** The stack Sentry captured for huarongdao's test error, newest frame first. */
const FRAMES = [
  { fn: "throwTestError", file: "src/App.vue:87", inApp: true },
  { fn: "callWithErrorHandling", file: "@vue/runtime-core", inApp: false },
  { fn: "callWithAsyncErrorHandling", file: "@vue/runtime-core", inApp: false },
  { fn: "HTMLButtonElement.invoker", file: "@vue/runtime-dom", inApp: false },
];

/** huarongdao/src/App.vue around the throw site. */
const CODE = [
  { n: 85, text: "function throwTestError() {" },
  { n: 86, text: "  // 由 Sentry 的 Vue errorHandler 捕捉" },
  {
    n: 87,
    text: "  throw new Error(`華容道測試錯誤（第 ${moves.value} 步）`)",
  },
  { n: 88, text: "}" },
];
const THROW_LINE = 87;

export const StackScene: React.FC = () => {
  const frame = useCurrentFrame();
  const hl = interpolate(
    frame,
    [AT.highlight, AT.highlight + 12],
    [0, 1],
    clamp,
  );
  const pointer = useEnter(AT.code - 20, 14);
  const mark = interpolate(frame, [AT.mark, AT.mark + 12], [0, 1], clamp);
  return (
    <Scene style={{ gap: 44 }}>
      <Heading settleAt={AT.error}>
        例外與堆疊：<span style={{ color: COLORS.accent }}>哪一行</span>出錯？
      </Heading>
      <div style={{ display: "flex", gap: 24, alignItems: "flex-start" }}>
        <Appear delay={AT.error} style={{ width: 600, flexShrink: 0 }}>
          <div
            style={{
              background: COLORS.panel,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "30px 36px",
            }}
          >
            <div
              style={{
                fontSize: 34,
                fontWeight: 700,
                color: COLORS.error,
                whiteSpace: "nowrap",
              }}
            >
              Error: 華容道測試錯誤（第 2 步）
            </div>
            <div
              style={{
                fontSize: 24,
                color: COLORS.muted,
                margin: "10px 0 24px",
              }}
            >
              Stack Trace（最新的呼叫在最上面）
            </div>
            {FRAMES.map((f, i) => (
              <Appear key={f.fn} delay={AT.frames[i] - AT.error} distance={12}>
                <div
                  style={{
                    padding: "8px 18px",
                    marginBottom: 8,
                    borderRadius: 12,
                    fontFamily: MONO,
                    background: f.inApp ? `rgba(42,31,61,${mark})` : "transparent",
                    border: `2px solid ${f.inApp ? `rgba(192,132,252,${mark})` : "transparent"}`,
                    opacity: f.inApp ? 1 : 1 - 0.45 * mark,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "baseline", gap: 20 }}>
                  <span
                    style={{
                      fontSize: 28,
                      color: f.inApp ? COLORS.heading : COLORS.text,
                    }}
                  >
                    {f.fn}
                  </span>
                  {f.inApp ? (
                    <span
                      style={{
                        marginLeft: "auto",
                        fontSize: 22,
                        color: COLORS.accent,
                        whiteSpace: "nowrap",
                        opacity: mark,
                      }}
                    >
                      你的程式碼
                    </span>
                  ) : null}
                  </div>
                  <div
                    style={{
                      fontSize: 22,
                      color: COLORS.muted,
                      whiteSpace: "nowrap",
                      marginTop: 2,
                    }}
                  >
                    {f.file}
                  </div>
                </div>
              </Appear>
            ))}
          </div>
        </Appear>

        <div
          style={{
            width: 56,
            alignSelf: "center",
            fontSize: 64,
            color: COLORS.accent,
            opacity: pointer,
            transform: `translateX(${(1 - pointer) * -20}px)`,
          }}
        >
          →
        </div>

        <Appear delay={AT.code} style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              background: COLORS.code,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "26px 0",
            }}
          >
            <div
              style={{
                fontSize: 24,
                color: COLORS.muted,
                padding: "0 30px 16px",
              }}
            >
              huarongdao/src/App.vue
            </div>
            {CODE.map((l) => {
              const hot = l.n === THROW_LINE;
              return (
                <div
                  key={l.n}
                  style={{
                    display: "flex",
                    fontFamily: MONO,
                    fontSize: 24,
                    lineHeight: 2,
                    whiteSpace: "pre",
                    background: hot
                      ? `rgba(248,113,113,${0.18 * hl})`
                      : undefined,
                    borderLeft: `6px solid ${hot ? `rgba(248,113,113,${hl})` : "transparent"}`,
                  }}
                >
                  <span
                    style={{
                      width: 44,
                      flexShrink: 0,
                      textAlign: "right",
                      color: COLORS.muted,
                      marginRight: 18,
                    }}
                  >
                    {l.n}
                  </span>
                  <span style={{ color: hot ? COLORS.heading : COLORS.text }}>
                    {l.text}
                  </span>
                </div>
              );
            })}
          </div>
        </Appear>
      </div>
    </Scene>
  );
};
