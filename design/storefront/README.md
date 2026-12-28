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
| 商品詳情（陶瓷馬克杯） | `SfProduct.dc.html` | `src/views/ProductView.vue` |
| 空購物車 | `SfCartEmpty.dc.html` | `src/views/CartView.vue`（`cart.lines` 為空） |
| 購物車（馬克杯 ×2、LED 檯燈 ×1） | `SfCart.dc.html` | `src/views/CartView.vue`、`src/stores/cart.ts` |
| 結帳 | `SfCheckout.dc.html` | `src/views/CheckoutView.vue` |
| 模擬付款失敗（現況） | `SfPaymentFailed.dc.html` | `CheckoutView.vue` 的 `simulatePaymentFailure()`：丟出錯誤送到 mock-sentry project 2，畫面不變，所以和「結帳」相同 |
| 送出成功 | `SfOrderPlaced.dc.html` | `CheckoutView.vue` 的 `submit()`（`done` 訂單編號、清空購物車） |
| storefront 元件（按鈕、徽章、商品卡片、表單、色票） | `SfComponents.dc.html` | `src/style.css` 的 `button`／`.primary`／`.danger`、`.badge`、`.card`、`.qty`、`.checkout` |
| 付款失敗提示（**建議**，未實作） | `SfPaymentFailedProposal.dc.html` | 無；見下方改善建議 |

## 設計稿和實作不同的地方

- **字型**：程式用 `system-ui, -apple-system, 'Noto Sans TC'`；畫布另外載入 Noto Sans TC，各平台的字形可能略有不同。
- **商品圖**：和程式一樣用 emoji，匯出圖片時依系統的 emoji 字型顯示。
- **訂單編號**：程式由 `Date.now()` 產生（`ORD-xxxx`），設計稿寫 `ORD-[訂單編號]`。
- **輸入框**：程式是瀏覽器原生樣式，設計稿以灰框近似；設計稿的數量輸入框多了 `aria-label="數量"`（程式沒有）。
- **深色模式**：程式與設計稿都沒有。

## 改善建議（未實作）

畫布上「改善建議（未實作）」標題下的畫板與橘色便利貼，和現況分開。尚未決定是否要做：

1. **付款失敗要有回饋**（畫板 `SfPaymentFailedProposal`）：在表單上方顯示錯誤提示並保留購物車。目前是直接 `throw`，要顯示提示需由 `pg` 改成先設定錯誤狀態再丟出錯誤（或改用 `captureException`），並確認 e2e 的付款失敗測試仍能收到錯誤事件。
2. 購物車表格沒有表頭（商品、數量、小計）；數量輸入框沒有 label。
3. 數量輸入框約 32px、按鈕約 40px，都低於 44px 的觸控建議，且樣式不一致。
4. 加入購物車後沒有提示；商品圖用 emoji 各平台不一；結帳頁的危險按鈕可改外框樣式（與 mock-sentry 規則一致）。

## 更新設計稿時

1. 在畫布的「storefront」page 修改。
2. 從 Share › Export 匯出圖片，放到 `export/`。
3. 用 Artifact 工具讀回畫布的 `project/Sf*.dc.html` 更新 `source/`，`project/canvas.json` 更新到 `../mock-sentry/source/canvas.json`。
4. 介面也跟著改的話，更新上面的對應表與差異。
