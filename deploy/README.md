# 部署到 DigitalOcean Droplet

每次合併到 `main` 且 CI 通過後，`.github/workflows/release.yml` 會：

1. 建置 `mock-sentry` 與 `huarongdao` 的 Docker 映像，推到 GHCR（`ghcr.io/<owner>/rr-web-testing/<專案>:<commit>` 與 `:latest`）。
2. 自動安裝 DigitalOcean CLI（`doctl`），依 Droplet 名稱查出它的 IP；**找不到就自動建立一台**（Ubuntu，開機時由 `deploy/cloud-init.sh` 安裝 Docker 並建立部署使用者）。等 SSH 可以連線後，確認主機上有 Docker（手動建立的主機若還沒裝，會自動安裝），再透過 SSH 把 `deploy/docker-compose.yml` 複製到 Droplet 的 `~/rr-web-testing/`，寫好 `.env`，執行 `docker compose pull && up -d`，再檢查兩個服務是否回應。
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
| Variable（選用） | `MOCK_SENTRY_PORT` | 預設 `3001` |
| Variable（選用） | `HUARONGDAO_PORT` | 預設 `8080` |

設定好之後第一次執行 Release workflow 就會建立 Droplet；第一次開機加上安裝 Docker 約需 3–5 分鐘。新的 Ubuntu Droplet 沒有啟用防火牆，3001、8080 可直接連線；若另外加了 DigitalOcean Cloud Firewall，記得開放這兩個埠號與 22。

### 使用既有的 Droplet
把 `DROPLET_NAME` 設成它的名稱即可。`droplet-deploy.pub` 要先加到該主機 `DROPLET_USER` 的 `~/.ssh/authorized_keys`。沒有 Docker 時 workflow 會自動安裝，但這個使用者必須是 root 或有免密碼 sudo；否則請先自行安裝 Docker 並把使用者加入 `docker` 群組。

## 部署後
- mock-sentry：`http://<DROPLET_HOST>:3001`（檢視器與 Sentry 接收端在同一個埠）
- 華容道：`http://<DROPLET_HOST>:8080`，它的 Sentry SDK 會送到上面的 mock-sentry。
- mock-sentry 的資料存在 Docker volume `mock-sentry-data`，重新部署不會遺失；在畫面上按「清除全部」才會刪除。
- 其他應用程式要送資料到線上的 mock-sentry，把 DSN 設成 `http://public@<DROPLET_HOST>:3001/<專案 ID>` 即可。

## 本機試跑
```
docker build -t mock-sentry mock-sentry
docker run -p 3001:3001 -v mock-sentry-data:/data mock-sentry
docker build -t huarongdao huarongdao
docker run -p 8080:80 -e SENTRY_DSN=http://public@localhost:3001/1 huarongdao
```
