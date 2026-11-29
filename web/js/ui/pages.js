"use strict";
/* Round 15 — 版面重整: a Tools tab of its own, a lighter Today, a plan page in four parts,
   a quieter chapter page and tidier friends and plan lists. Loaded after tidy.js. */

/* ---------- 224–230, 245–247: the Tools tab ---------- */
const pageTool = (name, key, sub) => [name, () => openPage(key), sub];
const CATALOG = [
  ["靈修", [pageTool("靈修時間", "quiet", "五步親近神"), pageTool("背經", "memory", "複習與默寫"), pageTool("禱告簿", "journal", "只有你看得到"), pageTool("感恩日記", "thanks", "每天一句"), pageTool("講道筆記", "sermons", "記下聚會重點"), pageTool("詩篇指南", "psalms", "依心情與日期")]],
  ["查經", [pageTool("主題經文", "topics", "焦慮、盼望…"), pageTool("聖經人物", "people", "他們的故事"), pageTool("四福音對照", "harmony", "同一件事四個角度"), pageTool("常找的經文", "lists", "十誡、八福…"), pageTool("全本地圖", "map", "66 卷一眼看"), pageTool("小問答", "quiz", "輕鬆認識聖經")]],
  ["認識聖經", [pageTool("信仰詞彙", "glossary", "稱義是什麼？"), pageTool("聖經年表", "timeline", "大事順序"), pageTool("聖經節期", "feasts", "逾越節等"), pageTool("教會節期", "church", "復活節是哪天"), pageTool("度量衡", "measures", "一肘有多長"), pageTool("認識福音", "gospel", "分享給朋友")]],
  ["我的紀錄", [["閱讀紀錄", () => openRecord(), "哪些章讀過"], ["重點", () => openPicker("hl"), "畫過的經文"], ["書籤", () => openPicker("bm"), "做的記號"], ["筆記", () => openPicker("nt"), "寫下的想法"], pageTool("年度回顧", "year", "今年讀了多少"), pageTool("里程碑", "milestones", "走過的路"), pageTool("信仰足跡", "journey", "重要的日子")]],
  ["小組", [pageTool("代禱清單", "prayers", "代禱中的事"), pageTool("最近動態", "activity", "朋友的近況"), pageTool("破冰問題", "ice", "小組開場")]],
  ["設定與說明", [["閱讀設定", () => openDisplay(), "字體、外觀、語言"], ["使用說明", () => openHelp(), "每個功能怎麼用"], pageTool("最近的新功能", "news", "更新了什麼"), ["備份資料", () => backupData(), "存一份在身邊"], ["裝置與回報", () => deviceInfo(), "儲存空間、問題"]]],
];
// every tool is known by name, so favourites and search can find it
TOOLS.splice(0, TOOLS.length, ...CATALOG.flatMap(g => g[1]));
function runTool(t) {
  const recent = [t[0], ...(store("bp.toolRecent") || []).filter(n => n !== t[0])].slice(0, 4);
  store("bp.toolRecent", recent);
  t[1]();
}
const toolTiles = (list) => h("div", { class: "tiles" }, ...list.map(t => h("button", { class: "tile", onclick: () => runTool(t) }, h("b", { text: t[0] }), h("small", { text: t[2] || "" }))));
const toolQuery = { q: "", editing: false };
function viewTools(v) {
  const fav = favTools(), folded = new Set(store("bp.folded") || []);
  const body = h("div", { style: "display:flex;flex-direction:column;gap:22px" });
  const q = h("input", { type: "search", id: "toolQ", placeholder: "找工具，例如 背經、代禱", "aria-label": "找工具", value: toolQuery.q });
  const draw = () => {
    body.replaceChildren();
    const s = toolQuery.q.trim();
    if (s) {
      const hit = TOOLS.filter(t => (t[0] + (t[2] || "")).includes(s));
      body.append(hit.length ? toolTiles(hit) : h("p", { class: "hint", text: "沒有這個工具。要找經文請用聖經頁右上角的搜尋。" }));
      return;
    }
    if (toolQuery.editing) {
      body.append(h("p", { class: "muted small", style: "margin:0", text: "點一下加入或移出「常用」。" }));
      for (const [name, list] of CATALOG) body.append(h("div", {}, h("div", { class: "gh", text: name }), h("div", { class: "bgrid" }, ...list.map(([n]) => h("button", { "aria-pressed": String(fav.includes(n)), onclick: () => { store("bp.fav", fav.includes(n) ? fav.filter(x => x !== n) : [...fav, n]); render(); }, text: (fav.includes(n) ? "✓ " : "") + n })))));
      return;
    }
    body.append(h("section", { id: "favTools" }, h("div", { class: "gh", text: "常用" }), toolTiles(fav.map(toolByName).filter(Boolean))));
    const recent = (store("bp.toolRecent") || []).filter(n => !fav.includes(n)).map(toolByName).filter(Boolean).slice(0, 3);
    if (recent.length) body.append(h("section", {}, h("div", { class: "gh", text: "最近用過" }), h("div", { class: "quick" }, ...recent.map(t => h("button", { onclick: () => runTool(t), text: t[0] })))));
    for (const [name, list] of CATALOG) {
      const closed = folded.has(name);
      body.append(h("section", {},
        h("button", { class: "foldhead", "aria-expanded": String(!closed), onclick: () => { closed ? folded.delete(name) : folded.add(name); store("bp.folded", [...folded]); draw(); } }, h("span", { text: name }), h("span", { class: "muted", text: closed ? `${list.length} 項 ›` : "收起" })),
        closed ? null : toolTiles(list)));
    }
  };
  q.addEventListener("input", () => { toolQuery.q = q.value; draw(); });
  draw();
  v.append(q, body, h("button", { class: "btn ghost sm", id: "editFavTab", style: "align-self:center", onclick: () => { toolQuery.editing = !toolQuery.editing; toolQuery.q = ""; render(); window.scrollTo(0, 0); }, text: toolQuery.editing ? "完成" : "調整常用工具" }));
}

/* ---------- 231, 232, 248: Today keeps only today's things ---------- */
const _toolbox = toolbox;
toolbox = () => (store("bp.todayTools") ? _toolbox() : h("span", { id: "toolbox", hidden: true }));
TODAY_CARDS.splice(0, TODAY_CARDS.length, ["votd", "今日經文"], ["lookback", "回顧重點"]);
const _layoutDialog = todayLayout;
todayLayout = function () {
  _layoutDialog();
  const box = $("dialog").querySelector(".dialog"), row = box.lastElementChild;
  const sw = h("button", { class: "switch", role: "switch", id: "todayToolsSw", "aria-checked": String(!!store("bp.todayTools")), onclick: () => { store("bp.todayTools", !store("bp.todayTools")); sw.setAttribute("aria-checked", String(!!store("bp.todayTools"))); } }, h("span", { text: "常用工具" }), h("i"));
  box.insertBefore(sw, row.previousElementSibling);
};
/* ---------- 233: each tab says where you are ---------- */
const TAB_TITLES = { plan: "讀經計劃", tools: "工具", friends: "朋友" };
const _headerL = renderHeader;
renderHeader = function () {
  _headerL();
  const t = TAB_TITLES[S.tab];
  if (t) { const inn = $("topIn"), g = inn.querySelector(".hgroup"); if (g) g.replaceChildren(h("h1", { text: t })); }
};

/* ---------- 241, 242: the friends page ---------- */
const _friends = viewFriends;
viewFriends = function (v) {
  const before = v.children.length;
  _friends(v);
  if (S.mode !== "shared") return;
  const added = [...v.children].slice(before);
  const list = added.find(el => el.querySelector(":scope > h3") && el.querySelector(":scope > h3").textContent.startsWith("一起讀的人"));
  const act = added.find(el => el.id === "activityCard");
  const sorter = added.find(el => el.classList.contains("filters"));
  if (list) { v.append(list); if (sorter) list.before(sorter); }
  if (act) v.append(act);
  const open = allOpenPrayers().length;
  if (open) v.append(h("button", { class: "card plan-card", id: "toPrayers", style: "padding:14px 18px", onclick: () => openPage("prayers") }, h("div", { class: "toprow" }, h("span", { text: "代禱清單" }), h("span", { class: "muted small", text: `${open} 項 ›` }))));
  const rest = added.filter(el => el !== list && el !== act && el !== sorter && !el.classList.contains("banner"));
  if (rest.length) { const d = h("details", { class: "after", id: "meBox" }, h("summary", { text: "我的名字與邀請朋友" }), ...rest); v.append(d); }
};

/* ---------- 243, 244: plan list in two groups ---------- */
/* news and help reflect the new layout */
NEWS.unshift("新版面：底部多了「工具」分頁；計劃頁分成 進度／小組／代禱／更多；聖經頁的工具收進「本章工具」");
for (const entry of HELP) if (entry[0] === "靈修工具") { entry[0] = "工具"; entry[1] = "底部「工具」分頁：靈修、查經、認識聖經、我的紀錄、小組、設定。常用的放在最上面，可以自己調整；也能搜尋。想在「今天」也放工具，到「自訂今天頁」打開。"; }
for (const entry of HELP) if (entry[0] === "計劃") entry[1] += " 計劃頁分四頁：進度、小組、代禱、更多（編輯、分享、匯出、退出都在這裡）。";
