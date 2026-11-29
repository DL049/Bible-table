# 架設教學

照順序做就好。第 1、2 步所有人都要做，之後依你要放在哪裡挑一種。

- [1. 準備](#1-準備)
- [2. 下載程式](#2-下載程式)
- [3-A. Windows 電腦](#3-a-windows-電腦)
- [3-B. Mac 或 Linux（試用）](#3-b-mac-或-linux試用)
- [3-C. 樹莓派（長期使用）](#3-c-樹莓派長期使用)
- [3-D. Docker](#3-d-docker)
- [3-E. 只放靜態網頁（一個人用）](#3-e-只放靜態網頁一個人用)
- [4. 讓朋友從外面連進來](#4-讓朋友從外面連進來)
- [5. 邀請朋友](#5-邀請朋友)
- [更新與備份](#更新與備份)
- [遇到問題](#遇到問題)

## 1. 準備

- 一台會一直開著的電腦（Windows、Mac、Linux 或樹莓派）。
- [Node.js](https://nodejs.org) 18 或更新版本。裝好後打 `node --version` 確認。
- [Git](https://git-scm.com)（也可以在 GitHub 頁面按 **Code → Download ZIP** 下載後解壓縮）。

不需要資料庫，也不需要 `npm install`。

## 2. 下載程式

```sh
git clone https://github.com/DL049/bible-table.git
cd bible-table
```

如果儲存庫是私有的，`git clone` 會要你登入有權限的 GitHub 帳號。

## 3-A. Windows 電腦

在專案資料夾開 PowerShell：

```powershell
powershell -ExecutionPolicy Bypass -File deploy\start-windows.ps1
```

畫面會印出**邀請碼**（第一次自動產生，之後沿用），然後打開 <http://localhost:8080>。

- 要停止：在那個視窗按 `Ctrl+C`。視窗關掉，服務就停了。
- 資料放在 `%LOCALAPPDATA%\bible-table`。
- 換埠號：在指令後面加 `-Port 9000`。

## 3-B. Mac 或 Linux（試用）

```sh
INVITE_CODE="換成你自己的一長串邀請碼" npm start
```

邀請碼至少 8 個字。打開 <http://localhost:8080>。資料放在專案裡的 `data/`。

## 3-C. 樹莓派（長期使用）

會裝成開機自動啟動的服務：

```sh
sudo apt update && sudo apt install -y nodejs git
git clone https://github.com/DL049/bible-table.git
cd bible-table
sudo sh deploy/install-pi.sh
sudo cat /etc/bible-table.env        # 看邀請碼
curl -I http://127.0.0.1:8080        # 應該回 200
```

之後的網域、穿透、備份、管理指令見 [deploy/PI.md](../deploy/PI.md)。

## 3-D. Docker

```sh
INVITE_CODE="換成你自己的一長串邀請碼" docker compose up -d
```

打開 <http://localhost:8080>。資料放在 Docker volume，重建容器不會不見。

管理指令要在容器裡跑：

```sh
docker compose exec bible-table node server/admin.js list --data /data
```

## 3-E. 只放靜態網頁（一個人用）

把 `web/` 資料夾的內容放到任何靜態網頁主機即可。這種模式**沒有伺服器**：資料只存在那台裝置的瀏覽器，不能和朋友一起讀，也不能跨裝置同步。

直接雙擊 `index.html` 打不開（瀏覽器不讓本機檔案讀取經文資料），一定要經過網頁伺服器。

## 4. 讓朋友從外面連進來

app 預設只接受本機連線。對外開放**一定要用 HTTPS**，因為登入權杖放在請求標頭裡。挑一種：

| 方式 | 適合 | 重點 |
| --- | --- | --- |
| Cloudflare Tunnel | 有自己的網域，不想開路由器的埠 | 步驟見 [deploy/PI.md](../deploy/PI.md#3-穿透cloudflare-tunnel建議)，其他系統做法相同 |
| frp、ngrok 等 | 已經在用 | 把流量轉到 `127.0.0.1:8080`，對外要是 HTTPS |
| Caddy | 有固定 IP 或 DDNS | 改 [deploy/Caddyfile](../deploy/Caddyfile) 裡的網域後啟動，憑證自動申請 |
| nginx | 已經在用 | 參考 [deploy/nginx.conf](../deploy/nginx.conf) |
| Tailscale | 只有自己和家人 | 不用公開在網路上 |

代理或穿透程式和 app 在**同一台**機器時，啟動加上 `--trust-proxy`（或 `TRUST_PROXY=1`），限速才認得出不同訪客。

只想在家裡的 Wi-Fi 試手機版，可以讓它接受區網連線（沒有加密，只在自己信任的網路這樣做）：

```sh
node server/server.js --host 0.0.0.0 --invite "換成你自己的邀請碼"
```

手機打開 `http://電腦的區網IP:8080`。

## 5. 邀請朋友

1. **你要第一個加入**：打開網址，輸入邀請碼和你的名字。第一個加入的人是擁有者。
2. 到「工具 → 成員與邀請 → 複製邀請連結」，傳給朋友。
3. 朋友點開連結、填名字就加入了。
4. 到「計劃」建立或選一個計劃，大家按「加入」。

換手機或多一台裝置：「工具 → 帳號與裝置 → 在另一台裝置登入」。

手機上可以用瀏覽器的「加到主畫面」，用起來像一個 app。

## 更新與備份

更新：

```sh
git pull
```

然後重新啟動服務（樹莓派：`sudo sh deploy/install-pi.sh`；Docker：`docker compose up -d --build`）。資料不會動。

備份（`--data` 指到你的資料夾）：

```sh
node server/admin.js backup 備份.json --data ./data
```

備份檔裡有大家的私人筆記（明文），請收好。

## 遇到問題

| 狀況 | 看這裡 |
| --- | --- |
| `An invite code of at least 8 characters is required` | 沒給邀請碼，或太短 |
| `Another server is already using ...` | 同一個資料夾已經有服務在跑 |
| `EADDRINUSE` | 埠號被占用，換 `--port` |
| 手機連不上 | 預設只聽本機，見第 4 步 |
| 朋友的進度要重新整理才看得到 | 代理把回應緩衝住了，對 `/api/events` 關掉緩衝 |
| 朗讀沒有聲音 | 檢查靜音鍵和音量；裝置要有中文語音；用系統瀏覽器開 |
| 忘記登入 | 擁有者補發一次性代碼，見 [deploy/PI.md](../deploy/PI.md#忘記登入換手機) |

> Windows 啟動腳本和直接執行已實際跑過，Docker 由 GitHub 自動測試建置並啟動；樹莓派腳本、Caddy、nginx **還沒在真實環境驗證過**，遇到問題歡迎開 issue。
