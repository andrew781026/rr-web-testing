# 部署到 DigitalOcean Droplet

每次合併到 `main` 且 CI 通過後，`.github/workflows/release.yml` 會：

1. 建置 `mock-sentry`、`huarongdao`、`storefront`、`session-viewer` 的 Docker 映像（以 build arg `BASE=/<專案>/` 建成子路徑版），推到 GHCR（`ghcr.io/<owner>/rr-web-testing/<專案>:<commit>` 與 `:latest`）。
2. 自動安裝 DigitalOcean CLI（`doctl`），依 Droplet 名稱查出它的 IP；**找不到就自動建立一台**（Ubuntu，開機時由 `deploy/cloud-init.sh` 安裝 Docker 並建立部署使用者）。等 SSH 可以連線後，確認主機上有 Docker（手動建立的主機若還沒裝，會自動安裝），再透過 SSH 把 `deploy/docker-compose.yml`、`deploy/issue-certs.sh` 與 `deploy/nginx/` 複製到 Droplet 的 `~/rr-web-testing/`（`nginx/` 會整個換新），寫好 `.env`，執行 `docker compose pull && docker compose up -d --remove-orphans`，再重啟 `demo-sentry` 與 `edge` 讓兩層 nginx 重新讀設定；接著用 certbot 申請 Let's Encrypt 憑證，由兩層 nginx 提供服務（外層 `edge` 在 443 以 HTTPS 依網域分流，內層 `demo-sentry` 在同一個網域下依路徑分流到四個服務），最後檢查兩層是否都有回應。
3. 在 CI 上 render 介紹影片。
4. 建立 GitHub Release（標籤 `vYYYY.MM.DD.<執行編號>`），附上 `mock-sentry-intro.mp4`。

沒有設定 Droplet 相關的 Secrets 時會略過第 2 步，其餘照常執行。也可以在 Actions 頁面手動執行 Release workflow。

## 一次性設定

### 1. 產生部署用的 SSH 金鑰（在自己電腦上）
```
ssh-keygen -t ed25519 -f droplet-deploy -N "" -C rr-web-testing-deploy
```
私鑰 `droplet-deploy` 放進 GitHub Secret；公鑰會由 workflow 自動加到 DigitalOcean 帳號，並放到新建立的 Droplet 上。金鑰不可設密碼。

### 2. 建立 DigitalOcean API token
控制台左下 **API → Tokens → Generate New Token**，勾選 **Full Access**（要能建立 Droplet 與匯入 SSH 金鑰，Read 權限不夠）。

### 3. GitHub（Settings → Secrets and variables → Actions）
| 類型 | 名稱 | 內容 |
| --- | --- | --- |
| Secret | `DIGITALOCEAN_ACCESS_TOKEN` | 上一步的 token |
| Secret | `DROPLET_SSH_KEY` | `droplet-deploy` 私鑰的完整內容 |
| Secret（選用） | `DROPLET_USER` | SSH 使用者，預設 `deploy`（自動建立的 Droplet 會建好這個使用者並加入 `docker` 群組） |
| Secret（選用） | `DROPLET_HOST` | 直接指定 IP 或網域；有設定時就不用 doctl，也不會自動建立 Droplet |
| Variable（選用） | `DROPLET_NAME` | Droplet 名稱，預設 `rr-web-testing` |
| Variable（選用） | `DROPLET_REGION` | 建立時的區域，預設 `sgp1`（新加坡） |
| Variable（選用） | `DROPLET_SIZE` | 建立時的規格，預設 `s-1vcpu-1gb` |
| Variable（選用） | `DROPLET_IMAGE` | 建立時的映像，預設 `ubuntu-24-04-x64` |
| Variable（選用） | `DEMO_DOMAIN` | 整個站台的網域，預設 `demo-sentry.andrewdeveloper.tw` |
| Variable（選用） | `LETSENCRYPT_EMAIL` | 憑證快到期時 Let's Encrypt 通知的信箱；不設也能申請 |

設定好之後第一次執行 Release workflow 就會建立 Droplet；第一次開機加上安裝 Docker 約需 3–5 分鐘。新的 Ubuntu Droplet 沒有啟用防火牆；若另外加了 DigitalOcean Cloud Firewall，請開放 22、80、443。

### 4. DNS（Cloudflare）
在 `andrewdeveloper.tw` 的 DNS 新增一筆 A 紀錄，指向 Droplet 的 IP：

| 類型 | 名稱 | 內容 | Proxy status |
| --- | --- | --- | --- |
| A | `demo-sentry` | Droplet IP | **DNS only**（灰色雲朵） |

舊的 `sentry`、`game` 網域不再使用，可以刪除。

要用 DNS only：HTTPS 憑證由 Droplet 上的 nginx + Let's Encrypt 提供；開啟 Cloudflare Proxy 時，Let's Encrypt 的驗證與 HTTPS 轉址可能會互相衝突。DNS 還沒生效時部署仍會完成，只是暫時使用自簽憑證（瀏覽器顯示不安全），下次部署會自動補申請。

### 使用既有的 Droplet
把 `DROPLET_NAME` 設成它的名稱即可。`droplet-deploy.pub` 要先加到該主機 `DROPLET_USER` 的 `~/.ssh/authorized_keys`。沒有 Docker 時 workflow 會自動安裝，但這個使用者必須是 root 或有免密碼 sudo；否則請先自行安裝 Docker 並把使用者加入 `docker` 群組。

## 部署後
同一個網域 `https://demo-sentry.andrewdeveloper.tw`，依路徑分成四個專案（nginx 轉發時會去掉路徑前綴）：
- `/mock-sentry/`：檢視器與 Sentry 接收端（API 在 `/mock-sentry/api/...`）。
- `/huarongdao/`：華容道，Sentry SDK 送到 `/mock-sentry/1`。
- `/storefront/`：示範電商網站，Sentry SDK 送到 `/mock-sentry/2`。
- `/session-viewer/`：Claude Code session 紀錄檢視器（純靜態，不接 Sentry）；線上只能用「看範例」（`?sample`）或選擇本機的 `session.json`，`docs/sessions/` 的紀錄不會放上去。
- `/`：302 轉到 GitHub Pages 上的介紹影片頁 `https://andrew781026.github.io/rr-web-testing/video.html`。
- 只有 `edge` 對外（80 轉址到 HTTPS、443）；內層 router 與四個應用只在 Droplet 本機的 `127.0.0.1:8090`（router）、`3001`、`8080`、`8081`、`8082`，除錯時可 SSH 進去 `curl`。
- 憑證由 `certbot` 容器每 12 小時檢查續期，`edge` 每 6 小時重新載入。
- mock-sentry 的資料存在 Docker volume `mock-sentry-data`，重新部署不會遺失；在畫面上按「清除全部」才會刪除。
- 其他應用程式要送資料到線上的 mock-sentry，把 DSN 設成 `https://public@demo-sentry.andrewdeveloper.tw/mock-sentry/<專案 ID>` 即可。

### 兩層 nginx
```
瀏覽器 ──80/443──▶ edge ──HTTP──▶ demo-sentry（router） ──▶ mock-sentry:3001 / huarongdao:80 / storefront:80
                                                                    / session-viewer:80
                  依網域分流、TLS、         依路徑分流、去掉前綴、
                  ACME、未知網域回 444      / → 302 介紹影片頁
```
- **外層 `edge`**（`deploy/nginx/edge/`）：`templates/default.conf.template` 是 80（ACME 驗證、其餘轉 HTTPS）與 443 的 catch-all（不認識的網域回 444，用自簽憑證）；每個網站一份 `templates/<網站>.conf.template`，以 `server_name` 對應網域並轉給該網站的 router。憑證每個網域各一張，清單是 `.env` 的 `EDGE_DOMAINS`（空白分隔），`certs.sh` 與 `../issue-certs.sh` 都依它處理。
- **內層 `demo-sentry`**（`deploy/nginx/demo-sentry/default.conf`）：只收 `edge` 轉來的 HTTP，不需要知道網域；`Host`、`X-Forwarded-For`、`X-Forwarded-Proto` 原樣往下傳，轉址一律用相對網址（`absolute_redirect off`）。
- 兩層都設 `client_max_body_size 20m`（replay 上傳）與 `proxy_read_timeout 1h`（SSE）；SSE 不緩衝是靠 mock-sentry 回應的 `X-Accel-Buffering: no`，router 以 `proxy_pass_header` 把它交給 `edge`，所以兩層都不會緩衝。

### 新增一個網域
1. 在 `deploy/nginx/edge/templates/` 加一份 `<網站>.conf.template`（參考 `demo-sentry.conf.template`，`server_name` 用新的環境變數），並在 `docker-compose.yml` 加上該網站的服務（自己的 router 或直接是 app），傳入 `edge` 的 `environment`。
2. `release.yml` 寫 `.env` 時把網域加進 `EDGE_DOMAINS`。
3. DNS 加一筆指向 Droplet 的 A 紀錄（DNS only）。下次部署會自動申請它的憑證。

## Docker 設定一覽
各 service、環境變數、建置參數與 volume 的對照表見 [`docs/deploy.md`](../docs/deploy.md)。

## 本機試跑
```
docker build -t mock-sentry mock-sentry
docker run -p 3001:3001 -v mock-sentry-data:/data mock-sentry
docker build -t huarongdao huarongdao
docker run -p 8080:80 -e SENTRY_DSN=http://public@localhost:3001/1 huarongdao
docker build -t storefront storefront
docker run -p 8081:80 -e SENTRY_DSN=http://public@localhost:3001/2 storefront
docker build -t session-viewer session-viewer
docker run -p 8082:80 session-viewer
# 子路徑版（與線上相同）：加 --build-arg BASE=/<專案>/，並放在會去掉前綴的反向代理後面
```

驗證兩層 nginx：在 Droplet（或本機設好 `.env` 後）`docker compose up -d`，在 DNS 生效、或 Let's Encrypt 尚未發證時，用 `--resolve` 把網域指到主機並以 `-k` 接受自簽憑證：
```
H=demo-sentry.andrewdeveloper.tw
curl -k --resolve $H:443:127.0.0.1 https://$H/mock-sentry/api/health                     # 兩層 → mock-sentry
curl -k --resolve $H:443:127.0.0.1 -o /dev/null -w '%{http_code} %{redirect_url}\n' https://$H/   # 302 → 介紹影片頁（router）
curl -k --resolve unknown.invalid:443:127.0.0.1 https://unknown.invalid/                 # Empty reply（edge 回 444）
curl http://127.0.0.1:8090/mock-sentry/api/health                                        # 略過 edge，直接打 router
```
