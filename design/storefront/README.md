# storefront 設計稿

示範電商網站（`storefront/`）的設計稿（2026-12），記錄**目前實作的樣子**，另外把改善建議和現況分開列出。畫在與 mock-sentry 共用的 Claude Design 畫布裡的「storefront」page。

- **設計稿**：<https://claude.ai/artifact/DwaVittcJU6upF49fvfhMZ#page-storefront>（只有擁有者與被分享的人打得開，其他人請看 `export/` 的圖片）
- 畫布的 page 結構與共用規則見 [`../mock-sentry/README.md`](../mock-sentry/README.md) 的「畫布與 page」。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `export/` | 從設計稿匯出的圖片（Share › Export），GitHub 上直接檢視；檔名建議見 `export/README.md` |
| `source/` | 這個 page 的畫板原始檔（`Sf*.dc.html`）。畫布的索引 `canvas.json` 只有一份，放在 `../mock-sentry/source/canvas.json`。這是 Design 畫布的格式，要在畫布裡才顯示得出來，不要手改 |

## 畫板與對應的程式

所有頁面共用 `storefront/src/App.vue` 的頂部列（品牌連結、購物車與數量徽章）與 `src/style.css`。畫板之間有連結，在畫布按 Play 可以點品牌、購物車、商品卡片、「前往結帳」切換。

| 畫板 | `source/` 檔案 | 實作 |
| --- | --- | --- |
| 商品列表 | `SfProducts.dc.html` | `src/views/ProductsView.vue`、`src/data/products.ts` |
| 商品詳情（陶瓷馬克杯，已加入購物車，底部提示「已加入購物車：陶瓷馬克杯 ×1」） | `SfProduct.dc.html` | `src/views/ProductView.vue`；提示是 `App.vue` 的 `role="status"` live region 與 `src/stores/toast.ts` |
| 空購物車 | `SfCartEmpty.dc.html` | `src/views/CartView.vue`（`cart.lines` 為空） |
| 購物車（馬克杯 ×2、LED 檯燈 ×1，表頭「商品／數量／小計」） | `SfCart.dc.html` | `src/views/CartView.vue`、`src/stores/cart.ts` |
| 結帳 | `SfCheckout.dc.html` | `src/views/CheckoutView.vue` |
| 模擬付款失敗（表單上方 `role="alert"` 提示，購物車保留） | `SfPaymentFailed.dc.html` | `CheckoutView.vue` 的 `simulatePaymentFailure()`：先設定 `paymentError` 顯示提示，再丟出錯誤送到 mock-sentry project 2；送出訂單成功時清掉提示 |
| 送出成功 | `SfOrderPlaced.dc.html` | `CheckoutView.vue` 的 `submit()`（`done` 訂單編號、清空購物車） |
| storefront 元件（按鈕與 `.danger` 外框、鍵盤聚焦、徽章、表單、商品卡片、購物車表頭、付款失敗提示、加入購物車提示、色票） | `SfComponents.dc.html` | `src/style.css` 的 `button`／`.primary`／`.danger`、`input`／`.qty`、`:focus-visible`、`.badge`、`.card`、`.cart th`、`.alert`、`.toast` |

原本的「付款失敗提示（建議）」畫板（`SfPaymentFailedProposal`）已實作，內容併入「模擬付款失敗」畫板後移除。

## 設計稿和實作不同的地方

- **字型**：程式用 `system-ui, -apple-system, 'Noto Sans TC'`；畫布另外載入 Noto Sans TC，各平台的字形可能略有不同。
- **商品圖**：和程式一樣用 emoji，匯出圖片時依系統的 emoji 字型顯示。
- **訂單編號**：程式由 `Date.now()` 產生（`ORD-xxxx`），設計稿寫 `ORD-[訂單編號]`。
- **加入購物車提示**：程式固定在視窗底部（`position: fixed`），3 秒後消失；設計稿畫在畫板底部，只畫出顯示中的狀態。
- **購物車表頭**：最後一欄「操作」程式用 `.visually-hidden` 只給報讀軟體，設計稿同樣隱藏，畫面上看不到。
- **頂部列**：程式的 `.topbar` 沒有 `flex-wrap`，設計稿為了窄畫面加了換行，桌面寬度看起來相同。
- **深色模式**：程式與設計稿都沒有。

## 改善建議

畫布上分成兩組便利貼（2026-12）：

**已實作**（「已實作（2026-12）」標題下的綠色便利貼，畫板已更新）：

1. 付款失敗要有回饋：表單上方顯示提示並保留購物車，再照舊 `throw`，由 Sentry 的 Vue errorHandler 送出。
2. 購物車表頭與數量 label：表頭「商品、數量、小計」；數量輸入框名稱為「<商品名稱> 的數量」，詳情頁為「數量」。
3. 尺寸一致：按鈕與輸入框都至少 44px 高、8px 圓角、灰框（`--tap`、`--border`），鍵盤聚焦有主色外框。
4. 加入購物車後的底部提示（會被報讀），以及「模擬付款失敗」改成 `.danger` 外框樣式。

**未實作**（「改善建議（未實作）」標題下的橘色便利貼）：

- 商品圖用 emoji、各平台不一：要換成圖片需要另外準備素材與設計，且 e2e 與 remotion 影片都依目前的畫面；需要時請 `designer` 先出稿。
- 深色模式：畫布沒有 storefront 的深色設計稿，依「設計先出稿再實作」的規則留給 `designer`。

## 更新設計稿時

1. 在畫布的「storefront」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Sf*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
4. 介面也跟著改的話，更新上面的對應表與差異。
