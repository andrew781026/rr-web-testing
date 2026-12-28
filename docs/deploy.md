# Docker 設定一覽

部署流程與一次性設定（Secrets、DNS、Droplet）見 [`deploy/README.md`](../deploy/README.md)。

以下依實際檔案整理：`deploy/docker-compose.yml`、release workflow 寫到 Droplet 的 `.env`（`.github/workflows/release.yml` 的「Copy compose file and start the new images」步驟）、`mock-sentry/Dockerfile`、`huarongdao/Dockerfile`、`storefront/Dockerfile`、`session-viewer/Dockerfile`、`huarongdao/docker/`、`storefront/docker/`、`session-viewer/docker/`、`deploy/nginx/`。設定改動時請一併更新這裡。

## 服務一覽（`deploy/docker-compose.yml`）
所有服務的 restart 策略都是 `unless-stopped`。「內部埠」是容器之間（compose 網路）使用的埠；「主機埠」只有 `edge` 對外，其他都綁在 `127.0.0.1`，只能在 Droplet 本機連線。

| Service | 映像 | 內部埠 | 主機埠 | Volume | 依賴（`depends_on`） | 網址路徑 |
| --- | --- | --- | --- | --- | --- | --- |
| `edge` | `nginx:1.27-alpine` | 80、443 | `80:80`、`443:443`（對外） | `./nginx/edge/templates` → `/etc/nginx/templates`（ro）、`./nginx/edge/certs.sh` → `/opt/certs.sh`（ro）、`letsencrypt` → `/etc/letsencrypt`（ro）、`certbot-www` → `/var/www/certbot`（ro） | `demo-sentry` | 所有網域的入口：80 只回 ACME 驗證、其餘 301 轉 HTTPS；443 依 `server_name` 分流，`DEMO_DOMAIN` 轉給 `demo-sentry`，不認識的網域回 444 |
| `demo-sentry`（router） | `nginx:1.27-alpine` | 80 | `127.0.0.1:8090:80` | `./nginx/demo-sentry/default.conf` → `/etc/nginx/conf.d/default.conf`（ro） | `mock-sentry`、`huarongdao`、`storefront`、`session-viewer` | `https://${DEMO_DOMAIN}/` 底下依路徑分流（去掉前綴）；`/` 302 轉介紹影片頁，`/mock-sentry` 等不帶斜線的路徑 301 補斜線 |
| `mock-sentry` | `${IMAGE_PREFIX}/mock-sentry:${TAG:-latest}` | 3001 | `127.0.0.1:3001:3001` | `mock-sentry-data` → `/data` | — | `/mock-sentry/`（檢視器、`/mock-sentry/api/...`、Sentry 接收端 `/mock-sentry/<專案 ID>/envelope`） |
| `huarongdao` | `${IMAGE_PREFIX}/huarongdao:${TAG:-latest}` | 80 | `127.0.0.1:8080:80` | — | `mock-sentry` | `/huarongdao/` |
| `storefront` | `${IMAGE_PREFIX}/storefront:${TAG:-latest}` | 80 | `127.0.0.1:8081:80` | — | `mock-sentry` | `/storefront/` |
| `session-viewer` | `${IMAGE_PREFIX}/session-viewer:${TAG:-latest}` | 80 | `127.0.0.1:8082:80` | — | — | `/session-viewer/`（純靜態檔，沒有環境變數） |
| `certbot` | `certbot/certbot:latest` | — | — | `letsencrypt` → `/etc/letsencrypt`、`certbot-www` → `/var/www/certbot` | — | 不提供網址；每 12 小時 `certbot renew --webroot`（第一次申請由 `issue-certs.sh` 執行） |

- `IMAGE_PREFIX` 是 `ghcr.io/<owner>/rr-web-testing`（release workflow 以 `ghcr.io/${GITHUB_REPOSITORY,,}` 轉成小寫），映像推到 GHCR 時同時標 `:<commit SHA>` 與 `:latest`，Droplet 上的 `.env` 固定用 `TAG=<commit SHA>`。
- `edge` 的 `command` 會先跑 `certs.sh`（有 Let's Encrypt 憑證就連結過去，沒有就產生自簽憑證），再每 6 小時重跑並 `nginx -s reload`；nginx 官方映像會把 `templates/*.conf.template` 以環境變數（`DEMO_DOMAIN`）展開成設定檔。
- `mock-sentry` 映像另有 `HEALTHCHECK`（每 30 秒 `wget http://localhost:3001/api/health`）；compose 沒有另外設定 healthcheck，`depends_on` 只保證啟動順序。

## 環境變數
**Droplet 上的 `.env`**（由 release workflow 每次部署時重寫，compose 以 `${...}` 帶入；手動在 Droplet 上改的內容會被覆蓋）：

| 變數 | 用在 | 預設值／寫入的值 | 用途 | 必填 |
| --- | --- | --- | --- | --- |
| `IMAGE_PREFIX` | compose：`mock-sentry`、`huarongdao`、`storefront`、`session-viewer` 的 `image` | `ghcr.io/<owner 小寫>/rr-web-testing` | 映像的 registry 路徑 | 是（compose 沒有預設值） |
| `TAG` | compose：同上 | compose 預設 `latest`；workflow 寫入部署的 commit SHA | 映像標籤 | 否 |
| `DEMO_DOMAIN` | compose：`edge` 的 `environment`、`mock-sentry` 的 `MOCK_SENTRY_SOURCEMAP_ORIGINS`；`nginx/edge/templates/demo-sentry.conf.template` 的 `server_name` 與憑證路徑 | GitHub Variable `DEMO_DOMAIN`，預設 `demo-sentry.andrewdeveloper.tw` | 整個示範站的網域 | 是 |
| `EDGE_DOMAINS` | compose：`edge` 的 `environment`；`nginx/edge/certs.sh`、`issue-certs.sh` | 目前等於 `DEMO_DOMAIN` | 需要憑證的網域清單（空白分隔），每個網域一張憑證 | 是 |
| `HUARONGDAO_SENTRY_DSN` | compose：`huarongdao` 的 `SENTRY_DSN` | `https://public@${DEMO_DOMAIN}/mock-sentry/1` | 華容道送往 mock-sentry 專案 1 | 否（沒設時用建置時的預設 DSN，見下表） |
| `STOREFRONT_SENTRY_DSN` | compose：`storefront` 的 `SENTRY_DSN` | `https://public@${DEMO_DOMAIN}/mock-sentry/2` | storefront 送往 mock-sentry 專案 2 | 否（同上） |
| `LETSENCRYPT_EMAIL` | `issue-certs.sh`（compose 沒有用到） | GitHub Variable `LETSENCRYPT_EMAIL`，可為空 | 憑證到期通知信箱；空的時候以 `--register-unsafely-without-email` 申請 | 否 |

**容器內的環境變數**：

| 變數 | Service／檔案 | 預設值 | 用途 | 必填 |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | `mock-sentry`（`mock-sentry/Dockerfile`） | `production` | 正式環境模式 | 否 |
| `PORT` | `mock-sentry`（`Dockerfile`；`server/index.js`） | 映像內 `3001`（程式預設也是 3001） | Express 監聽的埠；改了要一併改 compose 的埠對應與 router 的 `proxy_pass` | 否 |
| `MOCK_SENTRY_DATA_DIR` | `mock-sentry`（`Dockerfile`；`server/index.js`） | 映像內 `/data`（程式預設 `mock-sentry/.data`） | 持久化檔案 `store.json` 的目錄，對應 volume `mock-sentry-data` | 否 |
| `MOCK_SENTRY_PERSIST` | `mock-sentry`（`server/index.js`） | 未設定＝開啟 | 設成 `0`／`false`／`off` 時不寫磁碟，只存在記憶體 | 否 |
| `MOCK_SENTRY_SOURCEMAPS` | `mock-sentry`（`server/sourcemaps.js`） | 未設定＝開啟 | 設成 `0`／`false`／`off` 時不做 source map 還原，stack frame 保留瀏覽器回報的位置 | 否 |
| `MOCK_SENTRY_SOURCEMAP_ORIGINS` | `mock-sentry`（compose；`server/sourcemaps.js`） | compose 設成 `https://${DEMO_DOMAIN}`；程式預設（未設定）只允許事件自帶的 `request.url` 的 origin | 還原 stack frame 時允許抓取腳本與 `.map` 的 origin（逗號分隔，或 `*`）。接收端是公開的，未設定時會信任事件自己宣稱的 `request.url`，任何人都能送一個事件讓伺服器去連任意網址（SSRF 風險），所以正式站固定只允許自己的網域 | 否（正式站建議設定） |
| `SENTRY_DSN` | `huarongdao`、`storefront`（`Dockerfile` 的 `ENV`；`docker/entrypoint.sh`） | `""` | 容器啟動時 `entrypoint.sh` 把它寫進 `config.js`（`window.__HUARONGDAO_CONFIG__`／`window.__STOREFRONT_CONFIG__` 的 `sentryDsn`），空字串時 SDK 退回建置時的 `VITE_SENTRY_DSN`，再退回 `http://public@localhost:3001/1`（storefront 為 `/2`） | 否（部署時由 `.env` 提供） |
| `DEMO_DOMAIN`、`EDGE_DOMAINS` | `edge`（compose） | 來自 `.env` | 展開 nginx 設定範本、決定要處理的憑證 | 是 |

## 建置參數與 Dockerfile
四個 Dockerfile 都是兩段式（multi-stage），build stage 用 `node:22-alpine` 執行 `npm ci` 與 `npm run build`（`vue-tsc -b && vite build`）。

| 專案 | Build arg | Build stage | 執行階段映像與輸出 | 啟動方式 |
| --- | --- | --- | --- | --- |
| `mock-sentry` | `BASE`（預設 `/`）→ `ENV VITE_BASE=$BASE` → `vite.config.ts` 的 `base` | `node:22-alpine`：`npm ci`、`npm run build` 產生 `dist/` | `node:22-alpine`：`npm ci --omit=dev`，複製 `server/` 與 `dist/`；`VOLUME /data`、`EXPOSE 3001`、`HEALTHCHECK` | `node server/index.js`（Express 同時提供 API 與 `dist/` 靜態檔、SPA fallback） |
| `huarongdao` | 同上 | 同上（`vite.config.ts` 設 `build: { sourcemap: true }`） | `nginx:1.27-alpine`：`dist/` → `/usr/share/nginx/html`，`docker/nginx.conf` → `conf.d/default.conf`；`EXPOSE 80` | `ENTRYPOINT /entrypoint.sh`（寫 `config.js` 後 `exec nginx`） |
| `storefront` | 同上 | 同上（`build: { sourcemap: true }`） | 同 huarongdao | 同 huarongdao |
| `session-viewer` | 同上 | 同上（沒有開 `sourcemap`） | `nginx:1.27-alpine`：`dist/` → `/usr/share/nginx/html`，`docker/nginx.conf` → `conf.d/default.conf`；`EXPOSE 80` | nginx 映像預設的 `CMD`（不接 Sentry，沒有 `entrypoint.sh`／`config.js`） |

- **`BASE`／`VITE_BASE`**：release workflow 以 `build-args: BASE=/<專案>/` 建成子路徑版（`/mock-sentry/`、`/huarongdao/`、`/storefront/`、`/session-viewer/`）；router 轉發時會去掉前綴，但 HTML 裡的資源網址要帶前綴。本機直接 `docker build` 不帶 build arg 時是根路徑版（`/`）。
- **Source map 會公開**：huarongdao 與 storefront 開了 `build.sourcemap`，`dist/assets/*.js.map` 會跟著打包進 nginx，線上任何人都能下載 `https://${DEMO_DOMAIN}/<專案>/assets/<檔名>.js.map` 看到原始碼。這是刻意的，mock-sentry 要靠它把壓縮後的 stack frame 還原成 `App.vue` 等原始位置（示範專案的原始碼本來就在公開 repo）；若之後部署不想公開原始碼的專案，請關掉 `sourcemap` 或改成 `'hidden'` 並另外提供 map。mock-sentry 本身沒有開 `sourcemap`。
- huarongdao／storefront 的 `docker/nginx.conf`：`try_files $uri $uri/ /index.html`（SPA fallback）、`/config.js` 一律 `Cache-Control: no-store`、`/assets/` 為一年 `immutable` 快取。session-viewer 的 `docker/nginx.conf` 相同，但沒有 `/config.js` 區塊。

## Volume 與資料
| Volume | 掛載位置 | 內容 | 注意 |
| --- | --- | --- | --- |
| `mock-sentry-data` | `mock-sentry` 的 `/data`（`MOCK_SENTRY_DATA_DIR`） | `store.json`：事件、日誌、replay、Web Vitals 的快照（1 秒 debounce 寫入，關閉容器時立即寫入） | 重新部署不會遺失；畫面上「清除全部資料」（`DELETE /api/events`）會一併刪除。`docker compose down -v` 也會刪掉 |
| `letsencrypt` | `certbot` 的 `/etc/letsencrypt`（讀寫）、`edge` 的 `/etc/letsencrypt`（唯讀） | Let's Encrypt 帳號與各網域憑證 | 刪掉會重新申請，注意 Let's Encrypt 的申請次數限制 |
| `certbot-www` | `certbot` 與 `edge` 的 `/var/www/certbot` | HTTP-01 驗證用的暫存檔（`edge` 在 80 埠提供 `/.well-known/acme-challenge/`） | 可隨時重建 |

自簽憑證（`certs.sh` 產生的 `/etc/nginx/certs/`）放在 `edge` 容器自己的檔案系統，容器重建後會重新產生。
