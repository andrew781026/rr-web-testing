# storefront

Vite + Vue 3（TS）的示範電商網站：商品列表、商品詳情、購物車與結帳（假資料，不接後端）。透過 `@sentry/vue` 把錯誤、breadcrumbs、日誌、Session Replay 與 Web Vitals 送到 mock-sentry（project 2），作為華容道之外的第二個測試資料來源。

```
npm install
npm run dev     # http://localhost:5175（先啟動 mock-sentry 的 npm run dev）
npm run build   # vue-tsc -b && vite build
```

DSN 預設 `http://public@localhost:3001/2`，可用 `VITE_SENTRY_DSN` 覆寫。結帳頁的「模擬付款失敗」會丟出錯誤，用來測試 mock-sentry。
