# 架構

## 目錄

```
web/                 整個前端（可單獨當靜態網站）
  index.html         頁面骨架與載入順序
  styles.css         全部樣式（設計代幣在最上面）
  bible.json kjv.json simp.json xref.json
  js/core/app.js     資料模型、排程、主要畫面、讀經器、計劃設計器、EXT 擴充點
  js/features/       一個主題一個檔案的功能
  js/ui/             版面、可及性、手勢、整理畫面
  js/boot.js         啟動（一定最後載入）
server/              零依賴後端與瀏覽器端接頭
deploy/              部署腳本與設定範例
tests/               伺服器測試；browser/ 是在瀏覽器裡跑的測試
tools/               重建經文資料、檢查、產生測試頁
```

## 載入方式

沒有模組系統與打包：每個檔案是一般 `<script>`，共用全域範圍，**順序就是 `index.html` 裡的順序**。
新增功能 = 在 `js/features/` 新增檔案，並在 `boot.js` 之前加一行 `<script>`。伺服器只提供 `index.html` 有列出的檔案，不用另外登記。

功能檔用兩種方式接上核心：

1. **`EXT` 掛鉤**（`app.js` 最上面）：`today`、`chapterEnd`、`readerEnd`、`planDetail`、`friends`、`display`、`results`，以及 `EXT.pages[key] = { title, build(body, arg) }` 的全頁面。**新功能請優先用這個。**
2. **包住既有函式**：`const _x = viewToday; viewToday = function (v) { _x(v); … }`。很多早期的版面調整用這種方式。

### 各畫面的版面在哪裡

| 畫面／元件 | 檔案 |
| --- | --- |
| 今天 | `js/ui/today.js` |
| 章節頁、計劃讀經器、本章工具選單 | `js/ui/chapter.js` |
| 計劃詳情（進度／小組／代禱／更多） | `js/ui/plan.js` |
| 計劃列表 | `js/ui/plan-list.js` |
| 對話框行為 | `js/ui/dialog.js` |
| 選經文工具列 | `js/ui/selbar.js` |

要改這些畫面的順序或分組，改上面的檔案就好；功能檔只提供卡片和動作。

### 還沒整理的部分

少數函式仍有兩三層包裝（例如 `designerSheet`、`recordSheet`、`renderHeader`、`openCard`、`pickerSheet`），
`js/ui/organise.js`、`pages.js`、`comfort.js`、`focus.js`、`input.js` 裡也還留著混合主題的調整。
改它們之前先用 `tests/browser/snapshot*.js` 拍下畫面結構，改完比對（`compare…()` 回 `{}` 代表完全一致）。

## 資料

app 只透過 `window.backend.use("db")`（`doc`、`collection`、`onSnapshot`）和 `use("user")` 存取共用資料。
`server/selfhost.js` 用 HTTP 提供這個介面；沒有提供時是本機模式（`localStorage`）。

| 路徑 | 內容 | 誰能寫 |
| --- | --- | --- |
| `plans/<planId>` | `{id, name, desc, notice, meet: {wd, info}, extra: {verse, goal, agenda}, tone, balance, skip, startDate, days, readDays, tracks: [{name, items: [{b, from, to}]}], overrides, createdBy, createdAt}` | 群組任何人 |
| `members/<userId>` | `{nickname, plans: {<planId>: {done: {<day>: iso}, joinedAt, from?}}}` | 本人（擁有者可刪） |
| `notes/<userId>` | `{msgs, amen, prayers, prayed, cheers, rsvp}` | 本人（擁有者可刪） |
| `data/users/<userId>/marks` | `{hl, bm, nt, rd, mem, cn, sr, pj, gr, sn, ms, split?}` | 只有本人讀寫 |
| `data/users/<userId>/marks_<key>_<n>` | `{items}`：超過大小上限時分拆 | 只有本人 |

- 書卷與章在資料裡從 0 起算（`b` 0 = 創世記）；計劃 `items` 的 `from`/`to` 是從 1 起算的章號。
- 單筆文件上限 256 KiB。私人資料超過 200 KiB 會分拆；載入完成前不會寫回，避免蓋掉舊資料。
- 讀到的共用資料一律視為不可信（`normPlan`、`normMember`、`normMarks`），文字只用 `textContent`。
- 舊格式（`plan/current`、成員的單一 `planId`）仍會讀取並轉換。

## 排程

每條讀經線的章節平均分到讀經日：第 *i* 章（共 *n* 章）放在第 ⌊i·D/n⌋ 天。讀經日是 `startDate` 起、星期在 `readDays` 且不在 `skip` 的日期。
`balance: "time"` 時依經文長度分配，並保證章數不少於天數時沒有空白日。`overrides` 指定的那天完全照指定內容。

## 測試

- `npm test`：伺服器（權限、限速、帳號、備份、惡意輸入）。
- 瀏覽器：`npm run test-pages`，用任何靜態伺服器在專案根目錄服務，打開 `/web/_test.html`（`?as=friend` 扮演第二人），
  在主控台載入 `tests/browser/` 的腳本後執行：
  - `await runTests()`：排程、出處解析、資料分拆、經文完整性、朗讀分段
  - `await walk()`：走遍每個畫面
  - `await monkey()`：按下每個畫面上的按鈕
