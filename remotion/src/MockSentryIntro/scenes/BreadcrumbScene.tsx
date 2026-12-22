import React from "react";
import { useCurrentFrame } from "remotion";
import { Appear, Heading, Scene, useEnter } from "../anim";
import { COLORS, MONO } from "../theme";

type Level = "info" | "warning";

/** Condensed from breadcrumbs mock-sentry captured from a huarongdao session (see public/screens/event-detail.png). */
type Crumb = { time: string; category: string; text: string; level: Level };

const GAME: Crumb[] = [
  { time: "05:48:49.983", category: "ui.click", text: "點擊 piece-soldier3", level: "info" },
  { time: "05:48:49.984", category: "game.select", text: "選取 兵", level: "info" },
  { time: "05:48:49.990", category: "game.move", text: "兵 往 right 移動", level: "info" },
  { time: "05:48:50.265", category: "ui.click", text: "點擊 piece-guanyu", level: "info" },
  { time: "05:48:50.273", category: "game.move", text: "關羽 無法往 down 移動", level: "warning" },
  { time: "05:48:51.012", category: "ui.click", text: "點擊 throw-test-error", level: "info" },
];

/** Second example, from the storefront demo (cart.add / cart.update / checkout.submit in storefront/src/sentry.ts). */
const SHOP: Crumb[] = [
  { time: "10:21:07.402", category: "ui.click", text: "點擊 add-to-cart", level: "info" },
  { time: "10:21:07.405", category: "cart.add", text: "加入購物車：mug", level: "info" },
  { time: "10:21:12.118", category: "cart.update", text: "修改數量：mug", level: "info" },
  { time: "10:21:15.730", category: "ui.click", text: "點擊 simulate-payment-failure", level: "info" },
  { time: "10:21:15.733", category: "checkout.submit", text: "送出訂單（模擬付款失敗）", level: "warning" },
];

const ROW_H = 74;
/** Frame cues (scene frames incl. the 15-frame lead) from `npm run cues breadcrumbs`. */
const GAME_ROWS = [110, 128, 146, 164, 182, 200];
const GAME_ERROR = 224;
const WARNING_FOCUS = 330; // "連『無法移動』的警告也會記下來"
const CARD_AT = 434; // "在按鈕上加一個 data sentry id 屬性"
const SWITCH_AT = 638; // "換成電商網站也一樣"
const SHOP_ROWS = [700, 716, 740, 775, 792];
const SHOP_ERROR = 878; // "最後付款失敗"

const Row: React.FC<{ crumb: Crumb; delay: number; focusAt?: number }> = ({ crumb, delay, focusAt }) => {
  const frame = useCurrentFrame();
  const p = useEnter(delay);
  const color = crumb.level === "warning" ? COLORS.warning : COLORS.accent;
  const focus = focusAt !== undefined && frame >= focusAt && frame < focusAt + 120;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 28,
        opacity: p,
        transform: `translateX(${(1 - p) * -60}px)`,
        fontSize: 34,
        height: ROW_H,
        background: focus ? "rgba(250,204,21,0.14)" : "transparent",
        borderRadius: 14,
        marginLeft: -16,
        paddingLeft: 16,
      }}
    >
      <div
        style={{
          width: 22,
          height: 22,
          borderRadius: "50%",
          background: color,
          boxShadow: `0 0 18px ${color}`,
          flexShrink: 0,
        }}
      />
      <span style={{ fontFamily: MONO, fontSize: 26, color: COLORS.muted, width: 220, flexShrink: 0 }}>
        {crumb.time}
      </span>
      <span style={{ fontFamily: MONO, fontSize: 28, color, width: 270, flexShrink: 0 }}>{crumb.category}</span>
      <span style={{ color: COLORS.heading, whiteSpace: "nowrap" }}>{crumb.text}</span>
    </div>
  );
};

const Timeline: React.FC<{
  crumbs: Crumb[];
  rows: number[];
  errorAt: number;
  errorText: string;
  focusAt?: number;
  /** Frame at which the whole timeline fades out (omit to keep it). */
  hideAt?: number;
}> = ({ crumbs, rows, errorAt, errorText, focusAt, hideAt }) => {
  const frame = useCurrentFrame();
  const err = useEnter(errorAt, 12);
  const rail = useEnter(rows[0]); // the rail shows up with the first crumb
  const hide = hideAt === undefined ? 0 : Math.min(1, Math.max(0, (frame - hideAt) / 12));
  return (
    <div style={{ position: "absolute", inset: 0, paddingTop: 20, opacity: 1 - hide }}>
      {/* timeline rail */}
      <div
        style={{
          position: "absolute",
          left: 10,
          top: 20 + ROW_H / 2,
          height: (crumbs.length - 1) * ROW_H,
          width: 2,
          background: COLORS.border,
          opacity: rail,
        }}
      />
      {crumbs.map((c, i) => (
        <Row
          key={c.time}
          crumb={c}
          delay={rows[i]}
          focusAt={c.level === "warning" ? focusAt : undefined}
        />
      ))}
      <div
        style={{
          marginTop: 24,
          opacity: err,
          transform: `scale(${0.9 + err * 0.1})`,
          transformOrigin: "left center",
          background: "rgba(248,113,113,0.12)",
          border: `3px solid ${COLORS.error}`,
          borderRadius: 18,
          padding: "20px 30px",
          fontSize: 40,
          fontWeight: 700,
          color: COLORS.error,
          display: "inline-block",
        }}
      >
        {errorText}
      </div>
    </div>
  );
};

export const BreadcrumbScene: React.FC = () => {
  const frame = useCurrentFrame();
  // The card's example follows whichever timeline is on screen
  const example = frame >= SWITCH_AT ? "點擊 add-to-cart" : "點擊 throw-test-error";
  return (
    <Scene style={{ gap: 40 }}>
      <Heading settleAt={GAME_ROWS[0]} settleScale={1}>Breadcrumbs：錯誤發生前，使用者做了什麼？</Heading>
      <div style={{ display: "flex", gap: 56, flex: 1 }}>
        <div style={{ flex: 1, position: "relative" }}>
          <Timeline
            crumbs={GAME}
            rows={GAME_ROWS}
            errorAt={GAME_ERROR}
            errorText="Error: 華容道測試錯誤（第 2 步）"
            focusAt={WARNING_FOCUS}
            hideAt={SWITCH_AT - 12}
          />
          <Shop />
        </div>
        <Appear delay={CARD_AT} style={{ width: 480, flexShrink: 0 }}>
          <div
            style={{
              background: COLORS.panel,
              border: `2px solid ${COLORS.border}`,
              borderRadius: 24,
              padding: "36px 36px",
              fontSize: 30,
              lineHeight: 1.6,
            }}
          >
            <div style={{ color: COLORS.heading, fontWeight: 700, fontSize: 34, marginBottom: 14 }}>
              data-sentry-id
            </div>
            點擊紀錄不再是一長串 CSS 路徑，而是一眼看懂的
            <span style={{ fontFamily: MONO, color: COLORS.accent }}> {example}</span>。
          </div>
        </Appear>
      </div>
    </Scene>
  );
};

/** Storefront example: shown once the voice-over says "換成電商網站也一樣". */
const Shop: React.FC = () => {
  const frame = useCurrentFrame();
  if (frame < SWITCH_AT - 12) return null;
  return (
    <>
      <Appear delay={SWITCH_AT} distance={0} style={{ position: "absolute", top: -4, right: 0 }}>
        <span
          style={{
            fontSize: 24,
            color: COLORS.accent,
            border: `2px solid ${COLORS.accent}`,
            borderRadius: 999,
            padding: "4px 18px",
          }}
        >
          storefront 範例
        </span>
      </Appear>
      <Timeline
        crumbs={SHOP}
        rows={SHOP_ROWS}
        errorAt={SHOP_ERROR}
        errorText="Error: 付款失敗：金流回應 402"
      />
    </>
  );
};
