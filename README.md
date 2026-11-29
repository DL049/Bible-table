# Bible Table（同讀聖經）

和朋友一起讀聖經：讀經計劃、打卡、每天分享、代禱。手機優先的網頁，介面為繁體中文（經文可切換簡體與英文）。

*A phone-first web app for reading the Bible with friends: shared reading plans, daily check-ins, comments and prayer requests. The interface is in Traditional Chinese. No build step and no runtime dependencies.*

## 功能

- **聖經**：和合本（1919）全 66 卷，可中英對照（KJV）、簡體顯示；搜尋出處或關鍵字；重點、書籤、筆記；朗讀（裝置語音）。
- **讀經計劃**：多條讀經線、休息日、跳過日期、依章數或閱讀時間分配、逐天調整、範本。
- **一起讀**：打卡、月曆、每天的留言與回覆、阿們、代禱、聚會模式與出席、小組目標與金句。
- **查經**：串珠、聖經地圖、查經單、原文字詞。
- **靈修**：默想、禱告時間、禱告簿、感恩日記、背經（間隔複習）、講道筆記、主題經文、四福音對照。
- **自架**：邀請連結加入、多裝置、擁有者管理成員、離線可讀、備份與還原。

完整清單見 [ROADMAP.md](ROADMAP.md)。

## 快速開始

**第一次架設請照 [架設教學](docs/SETUP.md) 一步一步做**（Windows、Mac、樹莓派、Docker、對外開放、邀請朋友）。

熟悉的話：需要 Node.js 18 以上。

```sh
git clone https://github.com/DL049/bible-table.git
cd bible-table
INVITE_CODE="換成你自己的一長串邀請碼" npm start
```

打開 `http://localhost:8080`，**第一個加入的人是擁有者**。

## 部署方式

| 方式 | 適合 | 怎麼做 |
| --- | --- | --- |
| 直接執行 | 試用 | 上面的快速開始 |
| Raspberry Pi／Linux 服務 | 長期自架 | `sudo sh deploy/install-pi.sh`，見 [deploy/PI.md](deploy/PI.md) |
| Docker | 已經在用容器 | `INVITE_CODE=... docker compose up -d` |
| Windows | 家裡的電腦 | `powershell -ExecutionPolicy Bypass -File deploy\start-windows.ps1` |
| 只有靜態網頁 | 一個人用 | 把 `web/` 放到任何靜態主機；資料只存在瀏覽器（本機模式） |

對外開放一定要用 **HTTPS**（登入權杖放在標頭）：

- 穿透服務（Cloudflare Tunnel、frp…）指到 `127.0.0.1:8080`；
- 或反向代理：[deploy/Caddyfile](deploy/Caddyfile)、[deploy/nginx.conf](deploy/nginx.conf)。

> Docker、Caddy、nginx 與 Pi 安裝腳本目前**還沒在真實環境驗證過**，歡迎回報。

### 設定

| 參數 | 環境變數 | 預設 | 說明 |
| --- | --- | --- | --- |
| `--invite` | `INVITE_CODE` | （必填，8 字以上） | 新成員加入用 |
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

見 [SECURITY.md](SECURITY.md)。重點：沒有密碼，用邀請碼和一次性代碼；架設者技術上讀得到所有資料。

## 開發

沒有打包步驟，改完重新整理就好。架構見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)，參與方式見 [CONTRIBUTING.md](CONTRIBUTING.md)。

```sh
npm run check        # 語法與檔案引用
npm test             # 伺服器測試
npm run test-pages   # 產生瀏覽器測試頁
```

## 經文與授權

- 和合本（1919）與 King James Version 為公有領域，資料由 [bolls.life](https://bolls.life) 的公開檔案整理（`tools/`）。
- 串珠資料來自 [OpenBible.info](https://www.openbible.info/labs/cross-references/)，授權 CC BY（使用與散布時須標明出處）。
- **程式碼的授權條款尚未決定**（公開發布前需補上 `LICENSE` 檔）。
- 字型由 Google Fonts 載入。
