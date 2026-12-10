# 部署到 DigitalOcean Droplet

每次合併到 `main` 且 CI 通過後，`.github/workflows/release.yml` 會：

1. 建置 `mock-sentry` 與 `huarongdao` 的 Docker 映像，推到 GHCR（`ghcr.io/<owner>/rr-web-testing/<專案>:<commit>` 與 `:latest`）。
2. 自動安裝 DigitalOcean CLI（`doctl`），依 Droplet 名稱查出它的 IP；再透過 SSH 把 `deploy/docker-compose.yml` 複製到 Droplet 的 `~/rr-web-testing/`，寫好 `.env`，執行 `docker compose pull && up -d`，再檢查兩個服務是否回應。
3. 在 CI 上 render 介紹影片。
4. 建立 GitHub Release（標籤 `vYYYY.MM.DD.<執行編號>`），附上 `mock-sentry-intro.mp4`。

沒有設定 Droplet 相關的 Secrets 時會略過第 2 步，其餘照常執行。也可以在 Actions 頁面手動執行 Release workflow。

## 一次性設定

### Droplet
1. 建立 Ubuntu Droplet，安裝 Docker（含 Compose 外掛），例如使用 DigitalOcean Marketplace 的 Docker 映像。
2. 建立部署用的使用者並加入 `docker` 群組：`adduser deploy && usermod -aG docker deploy`。
3. 產生一組部署專用的 SSH 金鑰：`ssh-keygen -t ed25519 -f droplet-deploy -N ""`，把 `droplet-deploy.pub` 加到 Droplet 上該使用者的 `~/.ssh/authorized_keys`。
4. 開放連入埠號：mock-sentry 預設 `3001`、華容道預設 `8080`（DigitalOcean Cloud Firewall 或 `ufw allow 3001,8080/tcp`）。

### GitHub（Settings → Secrets and variables → Actions）
| 類型 | 名稱 | 內容 |
| --- | --- | --- |
| Secret | `DIGITALOCEAN_ACCESS_TOKEN` | DigitalOcean API token（控制台左下 **API → Tokens → Generate New Token**，只需 Read 權限） |
| Secret | `DROPLET_USER` | 上面建立的使用者，例如 `deploy` |
| Secret | `DROPLET_SSH_KEY` | `droplet-deploy` 私鑰的完整內容 |
| Variable | `DROPLET_NAME` | Droplet 在控制台上的名稱；預設 `rr-web-testing` |
| Secret（選用） | `DROPLET_HOST` | 直接指定 IP 或網域；有設定時就不用 doctl 查詢 |
| Variable（選用） | `MOCK_SENTRY_PORT` | 預設 `3001` |
| Variable（選用） | `HUARONGDAO_PORT` | 預設 `8080` |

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
