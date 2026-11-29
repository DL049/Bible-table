# 架在樹莓派上，用穿透對外

結構：手機 → HTTPS → 穿透服務 → 樹莓派上的 `cloudflared` → `127.0.0.1:8080`（本 app）。
不用在路由器開任何埠，app 本身也只聽本機。

## 1. 把檔案放到 Pi

在電腦上（把 `pi@raspberrypi.local` 換成你的）：

```sh
scp -r bible-table pi@raspberrypi.local:~/
```

## 2. 安裝 app

在 Pi 上：

```sh
sudo apt update && sudo apt install -y nodejs
cd ~/bible-table
sudo sh deploy/install-pi.sh
sudo cat /etc/bible-table.env        # 邀請碼
curl -I http://127.0.0.1:8080   # 應該回 200
```

開機會自動啟動。看紀錄：`journalctl -u bible-table -f`

## 3. 穿透（Cloudflare Tunnel，建議）

需要一個託管在 Cloudflare 的網域。先照 Cloudflare 官方文件安裝 `cloudflared`
（https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/），然後：

```sh
cloudflared tunnel login
cloudflared tunnel create bible-table
cloudflared tunnel route dns bible-table bible.你的網域
```

建立 `/etc/cloudflared/config.yml`（`<TUNNEL-ID>` 換成上一步印出的 ID，憑證檔複製到同一資料夾）：

```yaml
tunnel: <TUNNEL-ID>
credentials-file: /etc/cloudflared/<TUNNEL-ID>.json
ingress:
  - hostname: bible.你的網域
    service: http://127.0.0.1:8080
  - service: http_status:404
```

```sh
sudo cloudflared service install
sudo systemctl status cloudflared
```

打開 `https://bible.你的網域`，用邀請碼加入。**第一個加入的人是擁有者，上線後你要第一個加入。**

### 其他穿透方式

- **frp／ngrok 等**：只要把流量轉到 `127.0.0.1:8080`，並且對外是 **HTTPS**。
  如果代理不在同一台機器，拿掉 service 裡的 `--trust-proxy`。
- **DDNS + 路由器轉埠**：需要自己用 Caddy 或 nginx 做 HTTPS，不要直接把 8080 開到外網。
- **只有自己和家人**：Tailscale 更簡單，也不用公開在網路上。

即時更新用的是一條長連線（`/api/events`）。如果朋友的進度要重新整理才看得到，
多半是代理把回應緩衝住了，請關掉該路徑的緩衝。

## 更新

把新檔案 `scp` 過去，再跑一次 `sudo sh deploy/install-pi.sh`。資料和邀請碼不會動。

## 備份與還原

資料在 `/var/lib/bible-table/store.json`，每天第一次有變動前會留一份到 `backups/`（保留 14 份）。
SD 卡會壞，請定期抄一份到別台機器：

```sh
sudo cp /var/lib/bible-table/store.json ~/bible-table-$(date +%F).json
```

如果服務起不來、紀錄顯示 JSON 錯誤，代表 `store.json` 壞了；程式刻意不會用空資料蓋掉它，請用最近的備份還原。

還原：`sudo systemctl stop bible-table`，覆蓋 `store.json`（擁有者保持 `bible-table`），再 `start`。

自動抄到隨身碟或網路磁碟（保留 30 份）：

```sh
sudo sh deploy/backup.sh /mnt/usb/bible-table
```

排程寫法在 `deploy/backup.sh` 開頭。用指令還原（先停服務；現有資料會另存一份）：

```sh
sudo systemctl stop bible-table
sudo -u bible-table node /opt/bible-table/server/admin.js restore /tmp/備份.json --data /var/lib/bible-table
sudo systemctl start bible-table
```

## 平常管理（不用 SSH）

- 換手機、多台裝置：本人在「工具 → 帳號與裝置 → 在另一台裝置登入」。
- 邀請朋友：「工具 → 成員與邀請 → 複製邀請連結」，對方點開填名字就加入。連結等同邀請碼，只傳給要邀請的人。
- 擁有者在「工具 → 成員與邀請」可以換邀請碼、補發代碼、移除成員、下載共用資料。
- 健康檢查：`https://你的網址/api/health` 回 `{"ok":true}`。
- 有人亂猜邀請碼時，`journalctl -u bible-table` 看得到來源位址。

下面的指令是擁有者自己登不進去時用的。

## 忘記登入／換手機

下面指令印出一組一次性代碼，對方在登入畫面的「邀請碼」欄輸入，就接回原本的帳號（名字可留空）。

```sh
sudo systemctl stop bible-table
sudo -u bible-table node /opt/bible-table/server/admin.js code 小明 --data /var/lib/bible-table
sudo systemctl start bible-table
```

## 移除某人

```sh
sudo systemctl stop bible-table
sudo -u bible-table node /opt/bible-table/server/admin.js list --data /var/lib/bible-table
sudo -u bible-table node /opt/bible-table/server/admin.js remove 小明 --data /var/lib/bible-table
sudo systemctl start bible-table
```

這會刪掉他的帳號、打卡、留言和私人筆記，無法復原（先備份 `store.json`）。計劃保留。不想讓他再加入就一起換邀請碼。

## 注意

- `store.json` 裡有大家的**私人筆記（明文）**。Pi 和備份要保管好，也該讓朋友知道你技術上看得到。
- 邀請碼外流時：改 `/etc/bible-table.env` 後 `sudo systemctl restart bible-table`（已加入的人不受影響）。
- 朋友清掉瀏覽器資料後，不要讓他用邀請碼重新加入（會變成新成員），補發代碼給他。
- 沒有密碼，但忘了或換手機可以補發一次性代碼（見下面）。
