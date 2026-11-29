"use strict";
/* Round 20 — 清爽與舒適: a shorter Today, readable contrast and tap targets, calmer dialogs and toasts,
   friendlier empty states. Loaded after the other feature files so it arranges their output. */

/* ---------- 365, 370: say where we are ---------- */
const _inner = renderInner;
renderInner = function () {
  _inner();
  for (const b of document.querySelectorAll("nav.tabs button")) { if (b.dataset.tab === S.tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current"); }
  $("view").setAttribute("aria-label", { today: "今天", bible: "聖經", plan: "讀經計劃", tools: "工具", friends: "朋友" }[S.tab] || "");
};
document.querySelector("main").setAttribute("tabindex", "-1");

/* ---------- 360–363: dialogs and toasts ---------- */
const _toast = toast;
toast = function (msg, action) {
  _toast(msg, action);
  clearTimeout(toastTimer);
  const ms = Math.min(8000, Math.max(action ? 5000 : 2200, String(msg).length * 140));
  toastTimer = setTimeout(() => { $("toast").hidden = true; }, ms);
  // sit above whatever floating bar is showing
  const bar = $("player") || (!$("selbar").hidden && $("selbar"));
  $("toast").style.bottom = bar ? `${Math.round(innerHeight - bar.getBoundingClientRect().top + 10)}px` : "";
};
new MutationObserver(() => document.body.classList.toggle("has-player", !!$("player"))).observe(document.body, { childList: true });

/* ---------- 364: respect "reduce motion" ---------- */
if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const nativeInto = Element.prototype.scrollIntoView;
  Element.prototype.scrollIntoView = function (o) { return nativeInto.call(this, o && typeof o === "object" ? { ...o, behavior: "auto" } : o); };
  const nativeTo = window.scrollTo.bind(window);
  window.scrollTo = (a, b) => (a && typeof a === "object" ? nativeTo({ ...a, behavior: "auto" }) : nativeTo(a, b));
}

/* ---------- 371: stronger contrast ---------- */
const applyContrast = () => document.documentElement.classList.toggle("contrast", !!store("bp.contrast"));
applyContrast();
LOOK_LABELS.push("高對比");
EXT.display.push((seg) => seg("高對比", [["off", "關"], ["on", "開"]], () => (store("bp.contrast") ? "on" : "off"), (k) => { store("bp.contrast", k === "on"); applyContrast(); }));

/* ---------- 368: about ---------- */
EXT.pages.about = { title: "關於同讀聖經", build(body) {
  body.append(h("p", { style: "margin:0;line-height:1.9", text: "和朋友一起讀聖經的小工具：自己讀、一起打卡、分享和代禱。" }),
    h("div", { class: "list" }, ...[["中文經文", "和合本（1919），公有領域"], ["英文經文", "King James Version，公有領域"], ["資料來源", "bolls.life 公開經文檔"], ["串珠資料", "OpenBible.info（CC BY）"], ["英文名稱", "Bible Table"], ["目前功能版本", `第 ${APP_ROUND} 輪`], ["資料存放", S.mode === "local" ? "只在這台裝置" : "小組的伺服器；私人筆記只有你讀得到"]].map(([a, b]) => h("div", { class: "toprow", style: "padding:10px 0" }, h("span", { text: a }), h("span", { class: "muted small", style: "text-align:right", text: b })))),
    h("button", { class: "btn", onclick: () => openPage("news"), text: "最近的新功能" }), h("button", { class: "btn", onclick: () => openPage("privacy"), text: "誰看得到什麼" }));
} };
const settingsGroup = CATALOG.find(g => g[0] === "設定與說明")[1];
const aboutTool = ["關於", () => openPage("about"), "經文來源與版本"];
settingsGroup.push(aboutTool); TOOLS.push(aboutTool);

/* ---------- 369: something to read while the text downloads ---------- */
const LOADING_VERSES = ["你的話是我腳前的燈，是我路上的光。（詩 119:105）", "人活著，不是單靠食物，乃是靠神口裡所出的一切話。（太 4:4）", "你們要休息，要知道我是神。（詩 46:10）"];
const skeleton = !BIBLE && $("view").querySelector(".skeleton");
if (skeleton) skeleton.after(h("p", { class: "loading-verse", text: LOADING_VERSES[new Date().getDate() % LOADING_VERSES.length] }));
NEWS.unshift("「今天」更清爽：小組的事併成一張卡；文字對比更清楚、按鈕更好點；新增高對比模式");
