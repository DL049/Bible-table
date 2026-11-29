"use strict";
/* Round 14 — 整理: grouped reminders and tools, settings tabs, searchable help, what's new, backup reminder,
   per-device plan order, reading flow shortcuts and protection against losing typed text.
   This file registers its Today hook last, so it can arrange what the others added. */
const APP_ROUND = 21;

/* ---------- 203–205: favourite tools ---------- */
const FAV_DEFAULT = ["靈修時間", "主題經文", "背經", "禱告簿", "講道筆記", "感恩日記"];
const favTools = () => { const f = store("bp.fav"); return Array.isArray(f) && f.length ? f : FAV_DEFAULT; };
const toolByName = (n) => TOOLS.find(t => t[0] === n);
toolbox = function () {
  return h("section", { class: "card", id: "toolbox", style: "gap:10px" },
    h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: "靈修工具" }), h("button", { class: "btn ghost sm", id: "allTools", style: "min-height:26px;padding:0", onclick: () => openPage("tools"), text: "全部 ›" })),
    chipGrid(favTools().map(toolByName).filter(Boolean)));
};
const TOOL_GROUPS = [["靈修", ["靈修時間", "禱告簿", "感恩日記", "背經", "代禱清單"]], ["查經", ["主題經文", "聖經人物", "四福音對照", "詩篇指南", "全本地圖", "講道筆記", "更多資料", "小問答"]], ["回顧", ["年度回顧", "里程碑"]]];
EXT.pages.tools = {
  title: "所有工具",
  build(body, a) {
    const fav = favTools();
    const grouped = new Set(TOOL_GROUPS.flatMap(g => g[1]));
    const groups = [...TOOL_GROUPS, ["其他", TOOLS.map(t => t[0]).filter(n => !grouped.has(n))]];
    body.append(h("div", { class: "toprow" }, h("span", { class: "muted small", text: a.edit ? "點工具加到「今天」或移除" : "常用的可以放到「今天」" }),
      h("button", { class: "btn ghost sm", id: "editFav", onclick: () => { SH.arg = { edit: !a.edit }; renderSheet(); }, text: a.edit ? "完成" : "編輯常用" })));
    for (const [name, list] of groups) {
      const tools = list.map(toolByName).filter(Boolean); if (!tools.length) continue;
      body.append(h("div", {}, h("div", { class: "gh", text: name }), a.edit
        ? h("div", { class: "bgrid" }, ...tools.map(([n]) => h("button", { "aria-pressed": String(fav.includes(n)), onclick: () => { store("bp.fav", fav.includes(n) ? fav.filter(x => x !== n) : [...fav, n]); renderSheet(); render(); }, text: (fav.includes(n) ? "✓ " : "") + n })))
        : chipGrid(tools)));
    }
  },
};

/* ---------- 206: settings in three tabs ---------- */
const LOOK_LABELS = ["外觀", "介面文字", "點綴色", "月曆每週從", "專注模式（往下讀時收起工具列）"];
const _display = openDisplay;
let displayTab = "read";
openDisplay = function () {
  _display();
  const box = $("dialog").querySelector(".dialog"); if (!box) return;
  const title = box.querySelector("h3"), kids = [...box.children];
  const kind = (el) => {
    if (el === title || el.classList.contains("dlg-x")) return null;
    const label = el.classList.contains("setrow") ? el.firstElementChild.textContent : "";
    if (label === "我的資料" || el.id === "deviceBtn") return "data";
    if (el === kids[kids.length - 1]) return null;   // the 完成 button
    return LOOK_LABELS.includes(label) ? "look" : "read";
  };
  const show = () => { for (const el of kids) { const k = kind(el); if (k) el.hidden = k !== displayTab; } };
  const seg = h("div", { class: "seg", id: "setTabs", role: "tablist" }, ...[["read", "閱讀"], ["look", "外觀"], ["data", "資料"]].map(([k, label]) =>
    h("button", { "aria-pressed": String(displayTab === k), onclick: (e) => { displayTab = k; for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); show(); }, text: label })));
  title.after(seg); show();
};

/* ---------- 207: search the help ---------- */
const _help = helpSheet;
helpSheet = function (enter) {
  const el = _help(enter), wrap = el.querySelector(".body .wrap"), secs = [...wrap.querySelectorAll("section")];
  const q = h("input", { type: "search", id: "helpQ", placeholder: "想找什麼功能？", "aria-label": "搜尋使用說明" });
  q.addEventListener("input", () => { const s = q.value.trim(); for (const x of secs) x.hidden = !!s && !x.textContent.includes(s); });
  wrap.prepend(q);
  return el;
};

/* ---------- 208: what is new ---------- */
const NEWS = [
  "靈修工具：靈修時間、主題經文、人物、福音對照、禱告簿、感恩日記、講道筆記",
  "背經有間隔複習和默寫；小問答認識聖經",
  "小組：聚會模式、公告、順延、為朋友加油、最近動態",
  "經文出處可以直接點；長按一節就複製；可以匯入以前讀過的章節",
  "設定分成三頁；提醒會收在一起；常用工具可以自己挑",
];
EXT.pages.news = { title: "最近的新功能", build(body) { store("bp.seenRound", APP_ROUND); body.append(h("div", { class: "list" }, ...NEWS.map(n => h("div", { class: "item", style: "line-height:1.8", text: n }))), h("button", { class: "btn", onclick: openHelp, text: "看完整使用說明" })); } };

/* ---------- 209: remind to back up ---------- */
const _backup = backupData;
backupData = function () { store("bp.lastBackup", S.today); _backup(); };
const personalCount = () => ["nt", "cn", "pj", "gr", "sn", "hl"].reduce((n, k) => n + Object.keys(MARKS[k]).length, 0);
function needsBackup() {
  const last = store("bp.lastBackup");
  return S.mode === "local" && personalCount() >= 20 && (!last || diffDays(last, S.today) >= 30);
}

/* ---------- 211–215: which plans come first on Today ---------- */
const planPref = (pid) => objOr(objOr(store("bp.planPrefs"))[pid]);
function setPlanPref(pid, patch) { const all = objOr(store("bp.planPrefs")); all[pid] = { ...objOr(all[pid]), ...patch }; store("bp.planPrefs", all); render(); }
const dueNow = (p) => { const st = planStatus(p); return st.phase === "read" && !doneOf(p.id)[st.t]; };
planOrder = (list) => list.filter(p => !planPref(p.id).hide).sort((a, b) => (!!planPref(b.id).pin - !!planPref(a.id).pin) || (dueNow(b) - dueNow(a)));
EXT.planDetail.push((v, p) => {
  if (!(isJoined(p.id) || S.mode === "local")) return;
  const pref = planPref(p.id), row = h("div", { class: "row", style: "justify-content:center;gap:4px" },
    h("button", { class: "btn ghost sm", id: "pinPlan", onclick: () => { setPlanPref(p.id, { pin: !pref.pin }); toast(pref.pin ? "已取消置頂" : "會排在「今天」最上面"); }, text: pref.pin ? "取消置頂" : "在今天置頂" }),
    h("button", { class: "btn ghost sm", id: "hidePlan", onclick: () => { setPlanPref(p.id, { hide: !pref.hide }); toast(pref.hide ? "會出現在「今天」" : "已從「今天」隱藏（打卡紀錄保留）"); }, text: pref.hide ? "放回今天" : "從今天隱藏" }));
  v.append(row);
});
/* ---------- 216: long comment lists open a few days at a time ---------- */
const _comments = commentsSheet;
commentsSheet = function (enter) {
  const el = _comments(enter), wrap = el.querySelector(".body .wrap"), secs = wrap ? [...wrap.querySelectorAll("section")] : [];
  if (secs.length > 12 && !SH.allComments) {
    secs.slice(12).forEach(s => s.classList.add("later"));
    const more = h("button", { class: "btn", id: "moreCmt", onclick: () => { SH.allComments = true; renderSheet(); }, text: `顯示更早的 ${secs.length - 12} 天` });
    wrap.append(more);
    const q = wrap.querySelector("#cmtQ");
    if (q) q.addEventListener("input", () => { const on = !!q.value.trim(); wrap.classList.toggle("showall", on); more.hidden = on; });
  }
  return el;
};

/* ---------- 217: find a book in the reading record ---------- */
const _recordSheet = recordSheet;
recordSheet = function (enter) {
  const el = _recordSheet(enter), wrap = el.querySelector(".body .wrap"), first = wrap.querySelector(".seg");
  const q = h("input", { type: "search", id: "recQ", placeholder: "找書卷", "aria-label": "在紀錄中找書卷", value: SH.recQ || "" });
  const apply = () => { const s = zh(q.value.trim()); for (const row of wrap.querySelectorAll(".rec")) row.hidden = !!s && !row.querySelector(".nm").textContent.includes(s); for (const sec of wrap.querySelectorAll("section")) { const rows = sec.querySelectorAll(".rec"); if (rows.length) sec.hidden = ![...rows].some(r => !r.hidden); } };
  q.addEventListener("input", () => { SH.recQ = q.value; apply(); });
  if (first) first.before(q);
  apply();
  return el;
};

/* ---------- 220, 221: get back to the top ---------- */
for (const b of document.querySelectorAll("nav.tabs button")) b.addEventListener("click", () => { if (S.lastTab === b.dataset.tab) window.scrollTo({ top: 0, behavior: "smooth" }); S.lastTab = b.dataset.tab; });
S.lastTab = S.tab;
const topBtn = h("button", { id: "toTop", class: "totop", "aria-label": "回到最上面", hidden: true, onclick: () => window.scrollTo({ top: 0, behavior: "smooth" }) }, svg(ICON.up));
document.body.append(topBtn);
window.addEventListener("scroll", () => { topBtn.hidden = window.scrollY < 1400 || !!$("autoBar") || SEL.set.size > 0; }, { passive: true });

/* ---------- 223: lists keep their place when you come back ---------- */
const pageScroll = new Map();
const _openPage = openPage;
openPage = function (kind, arg) {
  const body = $("sheet").querySelector(".body");
  if (body && !$("sheet").hidden && EXT.pages[SH.kind]) pageScroll.set(SH.kind + (SH.arg && SH.arg.i != null ? ":" + SH.arg.i : ""), body.scrollTop);
  const fromDetail = SH.kind === kind && SH.arg && SH.arg.i != null && (!arg || arg.i == null);
  _openPage(kind, arg);
  if (fromDetail) { const y = pageScroll.get(kind), b = $("sheet").querySelector(".body"); if (y && b) b.scrollTop = y; }
};

/* ---------- 201, 202: greeting, and reminders gathered together ---------- */
const greeting = () => { const hr = new Date().getHours(); return hr < 5 ? "夜深了" : hr < 11 ? "早安" : hr < 14 ? "午安" : hr < 18 ? "下午好" : "晚安"; };
const _header = renderHeader;
renderHeader = function () { _header(); const d = $("hdrDate"); if (d) d.textContent += "・" + greeting(); };
EXT.today.push((v) => {
  if (needsBackup()) v.append(h("button", { class: "nudge nudge-btn", id: "backupNudge", onclick: () => backupData() }, "你已經累積了不少筆記，", h("b", { text: "備份一下" }), " ›"));
  const seen = +store("bp.seenRound") || 0;
  if (seen < APP_ROUND && store("bp.welcomed")) v.append(h("button", { class: "nudge nudge-btn", id: "newsNudge", onclick: () => { openPage("news"); render(); } }, h("b", { text: "有新功能" }), "：看看多了什麼 ›"));
});
