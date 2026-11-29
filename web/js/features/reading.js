"use strict";
/* Round 16 — 讀經與計劃: verse-by-verse mode, chapter marks, today's chapter chips, catching up,
   progress chart, more templates, reading minutes, night dimming, pinch to resize, card and copy formats. */

/* ---------- 249: one verse at a time ---------- */
EXT.pages.focusread = {
  title: (a) => `${BIBLE.books[a.bi].name} ${a.ci + 1}`,
  build(body, a) {
    const verses = BIBLE.books[a.bi].chapters[a.ci], i = Math.max(0, Math.min(verses.length - 1, a.v || 0));
    const move = (d) => { const n = i + d; if (n < 0 || n >= verses.length) return; SH.arg = { ...a, v: n }; renderSheet(); };
    const stage = h("div", { class: "onev", tabindex: "0", "aria-live": "polite" }, h("div", { class: "eyebrow", text: `第 ${verses[i][0]} 節` }), h("div", { class: "onev-t", text: verses[i][1] }),
      S.en && KJV ? h("div", { class: "en", lang: "en", text: (kjvFor(a.bi, a.ci, verses[i][0]) || []).map(x => x[1]).join(" ") }) : null);
    stage.addEventListener("click", (e) => move(e.clientX < stage.getBoundingClientRect().left + stage.clientWidth / 3 ? -1 : 1));
    stage.addEventListener("keydown", (e) => { if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); move(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); move(-1); } });
    swipeable(stage, () => move(1), () => move(-1));
    body.append(h("div", { class: "bar" }, h("i", { style: `width:${(i + 1) / verses.length * 100}%` })), stage,
      h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", disabled: i === 0, onclick: () => move(-1), text: "← 上一節" }),
        i < verses.length - 1 ? h("button", { class: "btn primary", id: "oneNext", style: "flex:1", onclick: () => move(1), text: "下一節 →" })
          : h("button", { class: "btn primary", style: "flex:1", onclick: () => { setRead([{ bi: a.bi, ci: a.ci }], true); closeSheet(); toast("本章讀完 ✓"); }, text: "讀完本章 ✓" })),
      h("p", { class: "muted small", style: "margin:0;text-align:center", text: "點右邊往下、點左邊往回，也可以左右滑。" }));
    setTimeout(() => stage.focus({ preventScroll: true }), 30);
  },
};

/* ---------- 250: my marks in this chapter ---------- */
function chapterMarks(bi, ci) {
  const rows = BIBLE.books[bi].chapters[ci].map(([n, t], vi) => ({ n, t, vi, k: mk(bi, ci, vi) })).filter(x => MARKS.hl[x.k] || MARKS.bm[x.k] || MARKS.nt[x.k]);
  openDialog(h("h3", { text: `我的記號・${BIBLE.books[bi].name} ${ci + 1}` }),
    rows.length ? h("div", { class: "list" }, ...rows.map(x => h("button", { class: "item", style: "align-items:flex-start", onclick: () => { closeDialog(); closeSheet(); if (!$("reader").hidden) closeReader(true); goTo(bi, ci, x.vi); } },
      h("span", { class: "daynum", text: `${x.n} 節` }), h("span", { class: "grow" }, h("div", { class: "votd-text" + (MARKS.hl[x.k] ? " hl-" + MARKS.hl[x.k] : ""), style: "font-size:.95rem;line-height:1.7", text: x.t }),
        MARKS.nt[x.k] ? h("div", { class: "s", text: "✎ " + MARKS.nt[x.k].text }) : null, MARKS.bm[x.k] ? h("div", { class: "s", text: "書籤" }) : null))))
      : h("p", { class: "hint", text: "這一章還沒有重點、書籤或筆記。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "關閉" })));
}
// moving on to the next chapter counts the one just read
EXT.readerEnd.push((body, p, c) => {
  const next = $("reader").querySelector("#nextChap") || null;
  setTimeout(() => { const b = $("reader").querySelector("#nextChap"); if (b && !b.dataset.marks) { b.dataset.marks = "1"; b.addEventListener("click", () => setRead([c], true)); } }, 0);
});

/* ---------- 254: check off every plan at once ---------- */
EXT.today.push((v, mine) => {
  const due = mine.filter(p => (isJoined(p.id) || S.mode === "local") && dueNow(p));
  if (due.length < 2 || !S.canWrite) return;
  const first = v.querySelector(".today"); if (!first) return;
  first.before(h("button", { class: "btn ghost sm", id: "checkAll", style: "align-self:flex-end;margin-bottom:-8px", onclick: () => openDialog(h("h3", { text: "全部標記完成？" }), h("p", { style: "margin:0", text: due.map(p => `${p.name}：${refLabel(dayFlat(p, planStatus(p).t))}`).join("；") }),
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "checkAllOk", style: "flex:1", onclick: () => { closeDialog(); for (const p of due) toggleDone(p.id, planStatus(p).t, true); toast(`${due.length} 個計劃都打卡了`, { label: "復原", run: () => { for (const p of due) toggleDone(p.id, planStatus(p).t, false); } }); }, text: "全部完成" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" }))), text: `今天的 ${due.length} 個計劃一起打卡` }));
});

/* ---------- 255–257: catching up, a progress chart, clearing my check-ins ---------- */
function progressChart(p) {
  const st = planStatus(p), N = st.N, upto = Math.min(N, st.phase === "read" ? st.t + 1 : st.past), from = fromOf(p.id), done = doneOf(p.id);
  if (upto - from < 5) return null;
  const W = 320, H = 100, pts = []; let n = 0;
  for (let d = from; d < upto; d++) { if (done[d]) n++; pts.push(n); }
  const total = upto - from, x = (i) => (i / (total - 1) * (W - 4) + 2).toFixed(1), y = (v) => (H - 4 - v / total * (H - 8)).toFixed(1);
  const el = svg(`<polyline points="${x(0)},${y(1)} ${x(total - 1)},${y(total)}" style="stroke:var(--line-2)" stroke-dasharray="4 4"/><polyline points="${pts.map((v, i) => x(i) + "," + y(v)).join(" ")}" style="stroke:var(--accent)"/>`, `0 0 ${W} ${H}`);
  el.setAttribute("class", "chart"); el.setAttribute("role", "img"); el.setAttribute("aria-label", `到目前 ${total} 天中讀了 ${n} 天`);
  return h("section", { class: "card", id: "progChart", style: "gap:8px" }, h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: "進度走勢" }), h("div", { class: "muted small", text: `${n} / ${total} 天` })), el, h("div", { class: "muted small", text: "虛線是照表走的進度。" }));
}
function catchUpCard(p) {
  const s = stats(p); if (s.behind < 2 || planStatus(p).phase === "ended") return null;
  const left = planDates(p).filter(d => d > S.today).length;
  const tip = (extra) => `每天多補 ${extra} 天，${Math.ceil(s.behind / extra)} 個讀經日追上`;
  return h("section", { class: "card", id: "catchCard", style: "gap:8px" }, h("div", { class: "eyebrow", text: "追上進度" }), h("div", { text: `落後 ${s.behind} 天。不用一次補完：` }),
    h("div", { class: "muted small", text: [tip(1), s.behind > 4 ? tip(2) : "", left && s.behind > left ? "剩下的天數不多，也可以請小組「全組順延」。" : ""].filter(Boolean).join("；") }),
    h("button", { class: "btn sm", style: "align-self:flex-start", onclick: () => { const first = nextMissed(p, -1); if (first != null) { R.catchup = true; openReader(p.id, first, 0); } }, text: "從最早漏掉的那天開始" }));
}
function clearMyChecks(p) {
  const before = clone(doneOf(p.id)), n = Object.keys(before).length;
  if (!n) return toast("目前沒有打卡紀錄");
  openDialog(h("h3", { text: "清除我的打卡？" }), h("p", { style: "margin:0", text: `「${p.name}」裡你的 ${n} 天打卡會清空，方便重新讀一遍。聖經的閱讀紀錄不受影響。` }),
    h("div", { class: "row" }, h("button", { class: "btn danger", id: "clearOk", onclick: () => { closeDialog(); saveMe(m => { m.plans[p.id].done = {}; return m; }); toast("已清除", { label: "復原", run: () => saveMe(m => { m.plans[p.id].done = before; return m; }) }); }, text: "清除" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
/* ---------- 258: finished plans are remembered with the milestones ---------- */
const _milestones = EXT.pages.milestones.build;
EXT.pages.milestones.build = function (body, a) {
  _milestones.call(this, body, a);
  const finished = sortedPlans().filter(p => isJoined(p.id) || S.mode === "local").filter(p => { const s = stats(p); return s.count >= s.goal; });
  if (finished.length) body.append(h("div", { class: "gh", text: "讀完的計劃" }), h("div", { class: "list" }, ...finished.map(p => { const d = planDates(p); return h("div", { class: "item" }, h("div", { class: "grow" }, h("div", { class: "t", text: p.name }), h("div", { class: "s", text: `${fmtFull(d[0])} – ${fmtFull(d[d.length - 1])}` })), h("button", { class: "btn sm", onclick: () => openProgressCard(p), text: "圖卡" })); })));
};

/* ---------- 259, 260: more templates ---------- */
const bookPlan = (key, name, sub, books, days) => ({ key, name, sub, make: () => ({ name, days, tracks: [{ name: "讀經", items: books.map(fullItem) }], balance: "time" }) });
const CHRONO = [0, 17, 1, 2, 3, 4, 5, 6, 7, 8, 9, 18, 12, 19, 21, 20, 10, 13, 11, 31, 28, 29, 27, 22, 32, 33, 35, 34, 23, 24, 30, 25, 26, 36, 37, 14, 16, 15, 38, 39, 40, 41, 42, 43, 58, 47, 50, 51, 52, 45, 46, 44, 48, 49, 56, 53, 55, 59, 54, 60, 57, 64, 61, 62, 63, 65];
TEMPLATES.push(
  bookPlan("chrono", "大致按年代讀一年", "以書卷為單位排序", CHRONO, 365),
  bookPlan("mark16", "馬可福音 16 天", "最短的福音書", [40], 16),
  bookPlan("acts28", "使徒行傳 28 天", "教會的開始", [43], 28),
  bookPlan("paul", "保羅書信 60 天", "羅馬書到腓利門書", range(44, 56), 60),
  bookPlan("prophets", "先知書 90 天", "以賽亞到瑪拉基", range(22, 38), 90),
);

/* ---------- 261, 262: design by chapters a day, with the daily time ---------- */
const _designer = designerSheet;
designerSheet = function (enter) {
  const el = _designer(enter);
  if (DZ.view !== "main") return el;
  const daysIn = el.querySelector("#dzDays"); if (!daysIn) return el;
  const sec = daysIn.closest("section"), p = dzPlan(), list = planTracks(p).flatMap(t => t.list), total = list.length;
  if (!total) return el;
  const per = h("input", { type: "number", id: "dzPer", min: "1", max: "50", inputmode: "numeric", class: "numin", value: String(Math.max(1, Math.round(total / p.days))) });
  per.addEventListener("change", () => { const n = Math.max(1, Math.min(50, parseInt(per.value, 10) || 1)); DZ.days = Math.max(1, Math.ceil(total / n)); dzRerender(); });
  const mins = Math.max(1, Math.round(list.reduce((n, c) => n + chapChars(c.bi, c.ci), 0) / readSpeed() / p.days));
  sec.append(h("label", { class: "f" }, "或者：每天大約讀幾章", per), h("div", { class: "muted small", id: "dzMins", text: `共 ${total} 章，平均每天約 ${mins} 分鐘` }));
  return el;
};

/* ---------- 263, 264: how long you read ---------- */
let lastTouch = Date.now();
for (const t of ["pointerdown", "keydown", "scroll", "wheel", "touchmove"]) document.addEventListener(t, () => { lastTouch = Date.now(); }, { passive: true, capture: true });
const timeLog = () => objOr(store("bp.time"));
function tickReading(seconds = 15) {
  const reading = !$("reader").hidden || (S.tab === "bible" && $("sheet").hidden) || SH.kind === "focusread";
  if (!reading || document.hidden || (Date.now() - lastTouch > 120000 && !AUTO.on)) return;
  const log = timeLog(); log[S.today] = (log[S.today] || 0) + seconds;
  for (const d of Object.keys(log)) if (diffDays(d, S.today) > 120) delete log[d];
  store("bp.time", log);
}
setInterval(tickReading, 15000);
const _recordT = recordSheet;
recordSheet = function (enter) {
  const el = _recordT(enter), wrap = el.querySelector(".body .wrap"), log = timeLog();
  const days = range(0, 13).map(i => addDays(S.today, i - 13)), mins = days.map(d => Math.round((log[d] || 0) / 60)), max = Math.max(...mins);
  if (max > 0) wrap.children[1].after(h("section", { class: "card", id: "timeCard", style: "gap:8px" },
    h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: "最近 14 天讀經時間" }), h("div", { class: "muted small", text: `今天 ${mins[13]} 分・共 ${mins.reduce((a, b) => a + b, 0)} 分` })),
    h("div", { class: "months", style: "grid-template-columns:repeat(14,minmax(0,1fr))", role: "img", "aria-label": "每天分鐘數：" + days.map((d, i) => `${fmtMD(d)} ${mins[i]} 分`).join("，") }, ...days.map((d, i) => h("div", {}, h("span", { text: mins[i] || "" }), h("i", { style: `height:${Math.round(mins[i] / max * 60)}px` }), h("span", { text: +d.slice(8) })))),
    h("div", { class: "muted small", text: "只記在這台裝置上。" })));
  return el;
};

/* ---------- 265: dim the screen for night reading ---------- */
const dimEl = h("div", { class: "dimmer", "aria-hidden": "true" });
document.body.append(dimEl);
const applyDim = () => { const v = Math.max(0, Math.min(60, +store("bp.dim") || 0)); dimEl.style.opacity = String(v / 100); dimEl.hidden = !v; };
applyDim();
LOOK_LABELS.push("夜讀調暗");
EXT.display.push(() => {
  const r = h("input", { type: "range", id: "dimRange", min: "0", max: "60", step: "5", value: String(+store("bp.dim") || 0), "aria-label": "夜讀調暗" });
  r.addEventListener("input", () => { store("bp.dim", +r.value); applyDim(); });
  return h("div", { class: "setrow" }, h("span", { text: "夜讀調暗" }), r);
});

/* ---------- 266: pinch the text to resize it ---------- */
let pinch = 0;
const spread = (e) => Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
document.addEventListener("touchstart", (e) => { pinch = e.touches.length === 2 && e.target.closest && e.target.closest(".scripture") ? spread(e) : 0; }, { passive: true });
document.addEventListener("touchmove", (e) => {
  if (!pinch || e.touches.length !== 2) return;
  const d = spread(e);
  if (Math.abs(d - pinch) > 40) { fontStep(d > pinch ? .08 : -.08); pinch = d; }
}, { passive: true });

/* ---------- 267–269: more verse-card choices ---------- */
Object.assign(CARD_STYLES, {
  sage: { name: "青苔", bg: ["#e8eee6", "#d6e0d3"], ink: "#27322a", soft: "#647266", accent: "#4f7457" },
  ink: { name: "墨藍", bg: ["#1d2733", "#121a24"], ink: "#eef0f2", soft: "#97a4b3", accent: "#c9b98f" },
});
const _openCard = openCard;
openCard = function (bi, ci, vis) {
  _openCard(bi, ci, vis);
  const box = $("dialog").querySelector(".dialog"), seg = box.querySelector(".seg"), img = box.querySelector("img");
  seg.style.cssText = "grid-auto-flow:row;grid-template-columns:repeat(3,1fr)";
  const redraw = () => { img.style.aspectRatio = store("bp.cardTall") ? "9/16" : "4/5"; img.style.maxHeight = "46vh"; img.style.objectFit = "contain"; const cur = seg.querySelector('[aria-pressed="true"]') || seg.firstElementChild; cur.click(); };
  const toggle = (key, a, b) => { const g = h("div", { class: "seg" }, ...[[false, a], [true, b]].map(([val, label]) => h("button", { "aria-pressed": String(!!store(key) === val), onclick: (e) => { store(key, val); for (const x of g.children) x.setAttribute("aria-pressed", String(x === e.currentTarget)); redraw(); }, text: label }))); return g; };
  seg.after(toggle("bp.cardTall", "貼文 4:5", "限時動態 9:16"), toggle("bp.cardKai", "宋體", "楷體"));
  redraw();
};

/* ---------- 270, 271: how copied verses look ---------- */
const copyFmt = () => ({ front: false, nums: true, ...objOr(store("bp.copyFmt")) });
const _selText = selText;
selText = function (bi, ci, vis) {
  const f = copyFmt();
  if (!f.front && f.nums) return _selText(bi, ci, vis);
  const s = [...vis].sort((a, b) => a - b), verses = BIBLE.books[bi].chapters[ci];
  const body = s.map(vi => (f.nums && s.length > 1 ? verses[vi][0] + " " : "") + verses[vi][1]).join(f.nums ? " " : "");
  const en = S.en && KJV ? "\n" + s.flatMap(vi => kjvFor(bi, ci, verses[vi][0]) || []).map(x => x[1]).join(" ") : "";
  return f.front ? `【${refStr(bi, ci, s)}】${body}${en}` : `${body}${en}\n——${refStr(bi, ci, s)}（和合本${en ? " / KJV" : ""}）`;
};
EXT.display.push((seg) => seg("複製經文：出處位置", [["back", "放後面"], ["front", "放前面"]], () => (copyFmt().front ? "front" : "back"), (k) => store("bp.copyFmt", { ...copyFmt(), front: k === "front" })));
EXT.display.push((seg) => seg("複製經文：節號", [["on", "保留"], ["off", "不要"]], () => (copyFmt().nums ? "on" : "off"), (k) => store("bp.copyFmt", { ...copyFmt(), nums: k === "on" })));

/* ---------- 272, 273: where the daily verse comes from, and the past week ---------- */
const _votd = verseOfDay;
verseOfDay = function () {
  const src = store("bp.votdSrc");
  if (src === "mine") {
    const keys = [...new Set([...Object.keys(MARKS.mem), ...Object.keys(MARKS.hl)])].sort().map(unmk).filter(([b, c, v]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v]);
    if (keys.length) return keys[Math.floor(parseYmd(S.today) / 864e5) % keys.length];
  }
  return _votd();
};
EXT.pages.votd = { title: "今日經文", build(body) {
  const src = store("bp.votdSrc") === "mine" ? "mine" : "pick";
  body.append(h("div", { class: "seg" }, ...[["pick", "精選經文"], ["mine", "我的重點與背經"]].map(([k, label]) => h("button", { "aria-pressed": String(src === k), onclick: () => { store("bp.votdSrc", k); renderSheet(); render(); }, text: label }))), h("div", { class: "gh", text: "最近七天" }));
  const today = S.today;
  try {
    for (let i = 0; i < 7; i++) {
      S.today = addDays(today, -i);
      const pick = verseOfDay(); if (!pick) continue;
      const r = { bi: pick[0], ci: pick[1], vis: [pick[2]] };
      body.append(h("div", { class: "muted small", style: "margin-bottom:-10px", text: i ? fmtMDW(S.today) : "今天" }), passageCard(r));
    }
  } finally { S.today = today; }
} };
EXT.today.push((v) => {
  const card = v.querySelector("#votd"); if (card) card.append(h("button", { class: "btn ghost sm", id: "votdMore", style: "align-self:flex-start;padding-left:0;min-height:28px", onclick: () => openPage("votd"), text: "前幾天與來源 ›" }));
});

NEWS.unshift("本章工具多了「逐節閱讀」；今天的計劃可以逐章看進度；新增進度走勢圖、更多計劃範本、圖卡 9:16");
