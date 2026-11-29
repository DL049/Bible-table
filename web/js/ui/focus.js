"use strict";
/* Experience pass: the main thing first, short menus, advanced choices folded away. Loaded before boot.js. */

/* someone brand new has nothing to be told is "new" */
if (!store("bp.welcomed")) store("bp.seenRound", APP_ROUND);

const fold = (label, id, kids, open) => h("details", { class: "after", id, open: !!open }, h("summary", { text: label }), ...kids);

/* ---------- settings: everyday choices first ---------- */
const COMMON = ["語言", "經文字體大小", "字體", "行距", "外觀", "介面文字", "大字好讀模式", "我的資料"];
const _displayU = openDisplay;
openDisplay = function () {
  _displayU();
  const box = $("dialog").querySelector(".dialog"), tabs = box && box.querySelector("#setTabs"); if (!tabs) return;
  const more = fold("更多選項", "moreSettings", [], S.moreSettings);
  more.addEventListener("toggle", () => { S.moreSettings = more.open; });
  const extra = [...box.children].filter(el => (el.classList.contains("setrow") && !COMMON.includes(el.firstElementChild.textContent)) || el.classList.contains("switch"));
  box.lastElementChild.before(more);
  more.append(...extra);
  // the tabs hide rows themselves; show the fold only when it has something visible
  const sync = () => { more.hidden = ![...more.children].some(el => el.tagName !== "SUMMARY" && !el.hidden); };
  tabs.addEventListener("click", () => {
    const active = [...tabs.children].findIndex(b => b.getAttribute("aria-pressed") === "true");
    for (const el of more.children) if (el.tagName !== "SUMMARY") el.hidden = el.dataset.tab !== String(active);
    sync();
  });
  const look = LOOK_LABELS;
  for (const el of extra) { const label = el.classList.contains("setrow") ? el.firstElementChild.textContent : ""; el.dataset.tab = look.includes(label) ? "1" : "0"; }
  const active = [...tabs.children].findIndex(b => b.getAttribute("aria-pressed") === "true");
  for (const el of extra) el.hidden = el.dataset.tab !== String(active);
  sync();
};

/* ---------- plan designer: name, dates, books — the rest under 進階 ---------- */
const _designerU = designerSheet;
designerSheet = function (enter) {
  const el = _designerU(enter);
  if (DZ.view !== "main") return el;
  const secs = [...el.querySelectorAll(".dz > .dz-sec")];
  const find = (title) => secs.find(s => { const t = s.querySelector("h3"); return t && t.firstChild.textContent === title; });
  const advanced = [find("跳過的日期"), find("每天怎麼分")].filter(Boolean);
  const nameSec = find("計劃名稱");
  if (nameSec) {
    const extra = [...nameSec.children].slice(2);   // description and colour
    if (extra.length) nameSec.append(fold("說明與顏色", "dzLook", extra, DZ.openLook || !!DZ.desc));
    const d = nameSec.querySelector("#dzLook"); if (d) d.addEventListener("toggle", () => { DZ.openLook = d.open; });
  }
  if (advanced.length) {
    const d = fold("進階：跳過日期、分配方式", "dzAdvanced", [], DZ.openAdv || (DZ.skip || []).length > 0 || DZ.balance === "time");
    d.addEventListener("toggle", () => { DZ.openAdv = d.open; });
    advanced[0].before(d); d.append(...advanced);
  }
  return el;
};

/* ---------- tools: show the favourites, keep the rest folded until wanted ---------- */
if (store("bp.folded") == null) store("bp.folded", CATALOG.map(g => g[0]));

/* ---------- help and news read as short lists ---------- */
const _helpU = helpSheet;
helpSheet = function (enter) {
  const el = _helpU(enter), wrap = el.querySelector(".body .wrap"), q = wrap.querySelector("#helpQ");
  const items = [...wrap.querySelectorAll(":scope > section")].map(sec => {
    const d = fold(sec.querySelector("h3").textContent, null, [sec.querySelector("p")]);
    d.removeAttribute("id"); sec.replaceWith(d); return d;
  });
  if (q) {
    const input = q.cloneNode(); q.replaceWith(input);
    input.addEventListener("input", () => { const s = input.value.trim(); for (const d of items) { d.hidden = !!s && !d.textContent.includes(s); d.open = !!s && !d.hidden; } });
  }
  return el;
};
const _news = EXT.pages.news.build;
EXT.pages.news.build = function (body, a) {
  _news.call(this, body, a);
  const rows = [...body.querySelectorAll(".list > .item")];
  if (rows.length > 4) body.querySelector(".list").after(fold(`更早的更新（${rows.length - 4}）`, "olderNews", rows.slice(4)));
};
