<div align="center">

# Bible Table · 同讀聖經

**和朋友一起讀聖經：讀經計劃、打卡、分享、代禱。架在你自己的機器上。**

[![test](https://github.com/DL049/bible-table/actions/workflows/test.yml/badge.svg)](https://github.com/DL049/bible-table/actions/workflows/test.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
![Node 18+](https://img.shields.io/badge/node-%3E%3D18-brightgreen)
![No dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)

[架設教學](docs/SETUP.md) · [English](README.en.md) · [架構](docs/ARCHITECTURE.md) · [參與開發](CONTRIBUTING.md)

<img src="docs/screenshots/today.png" width="19%" alt="今天：當日讀經與分享">
<img src="docs/screenshots/bible.png" width="19%" alt="聖經閱讀頁">
<img src="docs/screenshots/map.png" width="19%" alt="聖經地圖">
<img src="docs/screenshots/xref.png" width="19%" alt="串珠">
<img src="docs/screenshots/tools.png" width="19%" alt="工具頁">

</div>

## 為什麼做這個

給一小群互相認識的人用：小組、團契、家人。沒有廣告、不用 email 和密碼、不追蹤；資料放在你自己的樹莓派或電腦上。

- **手機優先**，可「加到主畫面」像 app 一樣用；日間、護眼、夜間三種外觀。
- **零依賴、免打包**：只要 Node.js，沒有 `npm install`、沒有資料庫。
- **離線可讀**：經文和上次的小組資料留在裝置上。

## 功能

| | |
| --- | --- |
| **讀經** | 和合本全 66 卷、中英對照（KJV）、簡體顯示、全文搜尋、重點／書籤／筆記、裝置語音朗讀 |
| **計劃** | 多條讀經線、休息日與跳過日期、依章數或閱讀時間分配、逐天調整、範本 |
| **一起讀** | 打卡與月曆、每日留言與回覆、阿們、代禱、聚會模式與出席、小組金句 |
| **查經** | 串珠、聖經地圖、查經單、原文字詞、四福音對照、主題經文 |
| **靈修** | 默想指引、禱告簿、感恩日記、背經（間隔複習）、講道筆記、親子靈修 |
| **自架** | 邀請連結加入、多裝置、擁有者管理成員、備份與還原 |

## 快速開始

需要 [Node.js](https://nodejs.org) 18 以上。

```sh
git clone https://github.com/DL049/bible-table.git
cd bible-table
INVITE_CODE="換成你自己的一長串邀請碼" npm start
```

打開 <http://localhost:8080>。**第一個加入的人是擁有者。**

Windows 用 PowerShell：

```powershell
powershell -ExecutionPolicy Bypass -File deploy\start-windows.ps1
```

**第一次架設請看 [架設教學](docs/SETUP.md)**，裡面有樹莓派、Docker、讓朋友從外面連進來、邀請成員、更新與備份。

## 部署

| 方式 | 適合 | 怎麼做 |
| --- | --- | --- |
| Raspberry Pi／Linux 服務 | 長期自架 | `sudo sh deploy/install-pi.sh`（[教學](deploy/PI.md)） |
| Docker | 已經在用容器 | `INVITE_CODE=... docker compose up -d` |
| Windows | 家裡的電腦 | `deploy\start-windows.ps1` |
| 靜態網頁 | 一個人用 | 把 `web/` 放到任何靜態主機（資料只存在瀏覽器） |

對外開放一定要用 **HTTPS**：穿透服務（Cloudflare Tunnel、frp…）指到 `127.0.0.1:8080`，或用反向代理（[Caddy](deploy/Caddyfile)、[nginx](deploy/nginx.conf)）。

> 樹莓派安裝腳本、Caddy 與 nginx 設定尚未在真實環境完整驗證，歡迎開 issue 回報。

## 設定

| 參數 | 環境變數 | 預設 | 說明 |
| --- | --- | --- | --- |
| `--invite` | `INVITE_CODE` | 必填，8 字以上 | 新成員加入用 |
| `--port` | `PORT` | `8080` | |
| `--host` | `HOST` | `127.0.0.1` | `0.0.0.0` 才接受其他機器 |
| `--data` | `DATA_DIR` | `./data` | 資料夾 |
| `--trust-proxy` | `TRUST_PROXY=1` | 關 | 代理在**同一台**機器時，取得訪客真實位址 |
| | `TRUST_PROXY=private` | | 代理在內網（例如另一個容器） |

擁有者也可以在 app 裡更換邀請碼（之後以 app 裡的為準）。

### 管理指令

```sh
node server/admin.js list
node server/admin.js code 名字          # 補發一次性登入代碼
node server/admin.js remove 名字
node server/admin.js backup 檔案.json   # 伺服器執行中也可以
node server/admin.js restore 檔案.json  # 要先停服務
```

加上 `--data <資料夾>` 指定位置。

## 安全與隱私

沒有密碼，用邀請碼和一次性代碼登入。重點、筆記、禱告簿只有本人在 app 裡看得到，**但架設者在主機上讀得到所有資料**，請讓朋友知道。詳見 [SECURITY.md](SECURITY.md)。

## 開發

沒有打包步驟，改完重新整理就好。

```sh
npm run check        # 語法與檔案引用
npm test             # 伺服器測試
npm run test-pages   # 產生瀏覽器測試頁
```

| 資料夾 | 內容 |
| --- | --- |
| `web/` | 前端（原生 JavaScript） |
| `server/` | 零依賴後端 |
| `deploy/` | 部署腳本與設定 |
| `tests/` | 伺服器與瀏覽器測試 |
| `tools/` | 經文資料與檢查工具 |
| `docs/` | 文件與截圖 |

見 [架構說明](docs/ARCHITECTURE.md)、[參與方式](CONTRIBUTING.md)、[版本紀錄](CHANGELOG.md)、[路線圖](ROADMAP.md)。

## 授權

程式碼採用 [MIT](LICENSE)。經文、串珠資料與字型依各自條款，見 [NOTICE.md](NOTICE.md)。
