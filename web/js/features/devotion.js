"use strict";
/* Reflection kept open after reading, plus: look back on reflections, pray through the list one by one,
   verses for how you feel, a verse to keep from today's reading, and the month in review. Loaded before boot.js. */

/* ---------- the question stays open, with room to answer right there ---------- */
questionLine = function (bi, ci) {
  const k = ck(bi, ci), key = "q:" + k, q = questionFor(bi, ci);
  const ta = h("textarea", { class: "ta reflect-in", maxlength: "800", placeholder: "想一想，想寫就寫幾句（只有你看得到）", "aria-label": "默想回應" });
  ta.value = S.drafts[key] || "";
  const save = h("button", { class: "btn sm reflect-save", disabled: !ta.value.trim(), onclick: () => {
    const text = ta.value.trim(); if (!text) return;
    const old = MARKS.cn[k] ? MARKS.cn[k].text + "\n\n" : "";
    MARKS.cn[k] = { text: (old + q + "\n" + text).slice(-3000), at: new Date().toISOString() };
    delete S.drafts[key]; ta.value = ""; saveMarks(); toast("已存到本章筆記");
  }, text: "存起來" });
  ta.addEventListener("input", () => { S.drafts[key] = ta.value; save.disabled = !ta.value.trim(); });
  return h("div", { class: "reflect" }, h("div", { class: "eyebrow", text: "默想" }), h("div", { class: "reflect-q", text: q }), ta, h("div", { class: "row", style: "justify-content:flex-end" }, save));
};

/* ---------- look back on what you wrote ---------- */
EXT.pages.reflections = { title: "默想回顧", build(body) {
  const list = Object.entries(MARKS.cn).map(([k, x]) => { const [b, c] = k.split("_").map(Number); return { b, c, ...x }; })
    .filter(x => BIBLE.books[x.b] && x.c < nCh(x.b)).sort((a, z) => String(z.at).localeCompare(String(a.at)));
  if (!list.length) { body.append(h("p", { class: "hint", text: "讀完一章後，在「默想」下面寫幾句，就會收在這裡。" })); return; }
  let month = "";
  for (const x of list) {
    const m = isNaN(new Date(x.at)) ? "" : ymd(new Date(x.at)).slice(0, 7);
    if (m !== month) { month = m; body.append(h("div", { class: "gh", text: m ? `${+m.slice(0, 4)} 年 ${+m.slice(5)} 月` : "更早" })); }
    body.append(h("section", { class: "passage" }, h("button", { class: "passage-ref", onclick: () => goTo(x.b, x.c), text: `${BIBLE.books[x.b].name} ${x.c + 1}${m ? "・" + fmtMD(ymd(new Date(x.at))) : ""} ›` }),
      h("div", { style: "white-space:pre-wrap;line-height:1.85;color:var(--ink-2)", text: x.text })));
  }
} };

/* ---------- pray through the requests, one at a time ---------- */
function prayerQueue() {
  const mine = Object.values(MARKS.pj).filter(x => x && !x.kept && !x.answered).map(x => ({ who: "你的禱告簿", text: x.text }));
  const group = S.mode === "local" ? [] : allOpenPrayers().map(x => ({ who: nameOf(x.author) + "・" + x.p.name, text: x.text, pr: x }));
  const own = S.mode === "local" ? allOpenPrayers().map(x => ({ who: x.p.name, text: x.text })) : [];
  return [...group, ...own, ...mine];
}
EXT.pages.pray = { title: "禱告時間", build(body, a) {
  const list = a.list || prayerQueue(), i = a.i || 0;
  if (!list.length) { body.append(h("p", { class: "hint", text: "目前沒有代禱事項。到計劃頁的「代禱」，或工具裡的「禱告簿」寫下需要。" })); return; }
  if (i >= list.length) { body.append(h("div", { class: "celebrate" }, h("h2", { text: "阿們" }), h("p", { class: "muted", style: "margin:0", text: `為 ${list.length} 件事禱告了。「你們要將一切的憂慮卸給神，因為他顧念你們。」（彼前 5:7）` })), h("button", { class: "btn primary", onclick: closeSheet, text: "完成" })); return; }
  const item = list[i];
  const next = (prayed) => {
    if (prayed && item.pr && S.canWrite && !whoMarked("prayed", item.pr.author, item.pr.id).includes(S.meId)) toggleMark("prayed", item.pr.author, item.pr.id);
    SH.arg = { list, i: i + 1 }; renderSheet();
  };
  body.append(h("div", { class: "bar" }, h("i", { style: `width:${i / list.length * 100}%` })), h("div", { class: "eyebrow", text: item.who }),
    h("div", { class: "onev-t", style: "min-height:30vh;white-space:pre-wrap;display:flex;align-items:center", text: item.text }),
    h("div", { class: "row" }, h("button", { class: "btn", onclick: () => next(false), text: "先跳過" }), h("button", { class: "btn primary", id: "prayedNext", style: "flex:1", onclick: () => next(true), text: "禱告了，下一個" })));
} };

/* ---------- a verse for how you feel ---------- */
const MOODS = [["喜樂", "喜樂"], ["感恩", "感恩"], ["平靜", "平安"], ["焦慮", "焦慮擔心"], ["害怕", "懼怕"], ["疲倦", "疲倦"], ["難過", "憂傷難過"], ["孤單", "孤單"], ["迷惘", "智慧與抉擇"], ["虧欠", "饒恕"]];
EXT.pages.mood = { title: "此刻的心情", build(body, a) {
  body.append(h("p", { class: "muted small", style: "margin:0", text: "你現在感覺如何？" }), h("div", { class: "quick" }, ...MOODS.map(([label, topic], i) => h("button", { "aria-pressed": String(a.i === i), onclick: () => { SH.arg = { i, at: Math.floor(Math.random() * 6) }; renderSheet(); }, text: zh(label) }))));
  if (a.i == null) return;
  const topic = TOPICS.find(t => t[0] === MOODS[a.i][1]); if (!topic) return;
  const r = refOf(topic[1][a.at % topic[1].length]); if (!r) return;
  body.append(passageCard(r), h("div", { class: "row" }, h("button", { class: "btn", id: "moodAnother", onclick: () => { SH.arg = { i: a.i, at: a.at + 1 }; renderSheet(); }, text: "再給我一節" }), h("button", { class: "btn ghost", onclick: () => openPage("journal"), text: "跟神說 ›" })));
} };

/* ---------- finishing a day: keep one verse from it ---------- */
function keepVerse(p, day) {
  const chapters = dayFlat(p, day);
  const marked = chapters.flatMap(c => BIBLE.books[c.bi].chapters[c.ci].map((_, vi) => [c.bi, c.ci, vi])).filter(([b, c, v]) => MARKS.hl[mk(b, c, v)]);
  const inp = h("input", { type: "text", id: "keepRef", placeholder: `例如 ${BIBLE.books[chapters[0].bi].abbr}${chapters[0].ci + 1}:1`, "aria-label": "經文出處" });
  const take = (r) => { for (const v of r.vis) MARKS.hl[mk(r.bi, r.ci, v)] = MARKS.hl[mk(r.bi, r.ci, v)] || "y"; closeDialog(); addMemory(r); };
  openDialog(h("h3", { text: "帶走一節" }), h("p", { class: "muted small", style: "margin:0", text: `今天讀了 ${refLabel(chapters)}。哪一節想記住？會畫上重點並加入背經。` }),
    marked.length ? h("div", { class: "menu" }, ...marked.slice(0, 4).map(([b, c, v]) => h("button", { class: "menurow", onclick: () => take({ bi: b, ci: c, vis: [v] }), text: `${refStr(b, c, [v])}　${BIBLE.books[b].chapters[c][v][1].slice(0, 20)}…` }))) : null,
    inp,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "keepOk", style: "flex:1", onclick: () => { const r = refOf(inp.value.trim()); if (!r) return toast("看不懂這個出處"); take(r); }, text: "記住這節" }), h("button", { class: "btn", onclick: closeDialog, text: "今天不用" })));
}
const _finishDay = finishDay;
finishDay = function (p) {
  const day = R.day, catching = R.catchup;
  _finishDay(p);
  if (!catching && store("bp.keepAsk") !== "off") setTimeout(() => { if ($("dialog").hidden && $("reader").hidden) keepVerse(p, day); }, 600);
};
EXT.display.push((seg) => seg("讀完一天後問我帶走哪一節", [["on", "要"], ["off", "不用"]], () => (store("bp.keepAsk") === "off" ? "off" : "on"), (k) => store("bp.keepAsk", k)));

/* ---------- the month in review ---------- */
function monthStats(month) {
  const inMonth = (iso) => { const d = new Date(iso); return !isNaN(d) && ymd(d).startsWith(month); };
  const chapters = Object.values(MARKS.rd).filter(inMonth);
  return { chapters: chapters.length, days: new Set(chapters.map(x => ymd(new Date(x)))).size,
    reflections: Object.values(MARKS.cn).filter(x => inMonth(x.at)).length, notes: Object.values(MARKS.nt).filter(x => inMonth(x.at)).length,
    thanks: Object.keys(MARKS.gr).filter(d => d.startsWith(month)).length,
    answered: Object.values(MARKS.pj).filter(x => x && x.answered && inMonth(x.answered)).length };
}
EXT.pages.month = { title: "本月回顧", build(body, a) {
  const month = a.month || S.today.slice(0, 7), [y, m] = month.split("-").map(Number), s = monthStats(month);
  const shift = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); openPage("month", { month: d.toISOString().slice(0, 7) }); };
  body.append(h("div", { class: "toprow" }, h("button", { class: "icon", "aria-label": "上個月", onclick: () => shift(-1) }, svg(ICON.back)), h("h2", { style: "font-size:1.3rem", text: `${y} 年 ${m} 月` }), h("button", { class: "icon", "aria-label": "下個月", disabled: month >= S.today.slice(0, 7), onclick: () => shift(1) }, svg(ICON.chev))),
    h("div", { class: "stats" }, h("div", {}, h("b", { text: s.chapters }), h("span", { text: "讀了（章）" })), h("div", {}, h("b", { text: s.days }), h("span", { text: "天" })), h("div", {}, h("b", { text: s.reflections }), h("span", { text: "默想與章筆記" }))),
    h("p", { style: "margin:0;line-height:1.9", text: `經文筆記 ${s.notes} 則・感恩 ${s.thanks} 天・蒙應允的禱告 ${s.answered} 件。` }),
    h("button", { class: "btn", onclick: () => openPage("reflections"), text: "看寫過的默想" }));
} };

const addTools = (groupName, tools) => { CATALOG.find(g => g[0] === groupName)[1].push(...tools); TOOLS.push(...tools); };
addTools("靈修", [["默想回顧", () => openPage("reflections"), "寫過的回應"], ["禱告時間", () => openPage("pray"), "一件一件禱告"], ["心情經文", () => openPage("mood"), "照你的感覺"]]);
addTools("我的紀錄", [["本月回顧", () => openPage("month"), "這個月的足跡"]]);
HELP.push(["默想", "每章讀完會看到一個默想問題，直接在下面寫幾句就好，會存成本章筆記。工具裡的「默想回顧」可以回頭看。"]);
NEWS.unshift("默想直接打開、讀完就能寫；新增默想回顧、禱告時間、心情經文、本月回顧，讀完一天可以帶走一節");
