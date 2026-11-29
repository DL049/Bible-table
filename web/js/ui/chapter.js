"use strict";
/* How a chapter is arranged, on the Bible tab and in the plan reader, and the "本章工具" menu.
   The pieces (reflection question, jump to verse, reading aloud…) live in the feature files. */

/* ---------- the menu ---------- */
// full pages open on top of the Bible tab, so leave the plan reader first
function fromChapter(page, arg) { if (!$("reader").hidden) closeReader(true); openPage(page, arg); }
// every chapter action in one place; `label` is read by screen readers when the button shows a shorter word
function chapterActions(bi, ci, root) {
  const speaking = ttsState !== "idle";
  const whole = () => copyText(selText(bi, ci, range(0, BIBLE.books[bi].chapters[ci].length - 1)), `已複製 ${BIBLE.books[bi].name} ${ci + 1}`);
  return [
    { text: "跳到節", label: "跳到第幾節", run: () => jumpVerse(bi, ci, root) },
    { text: "自動捲動", run: startAuto },
    { text: "本章資訊", run: () => chapterFacts(bi, ci) },
    { text: `複製整${unitOf(bi)}`, run: whole },
    ttsCap && { text: speaking ? "停止朗讀" : "朗讀", label: speaking ? "停止朗讀" : null, run: () => speakChapter(bi, ci) },
    { text: "默想", label: "寫默想回應", run: () => noteWithQuestion(bi, ci) },
    { text: "默想指引", id: "lectioHere", run: () => fromChapter("lectio", { r: chapterPassage(bi, ci) }) },
    { text: "查經單", id: "sheetHere", run: () => fromChapter("studysheet", { r: chapterPassage(bi, ci) }) },
    mapsFor(bi, ci).length && { text: "看地圖", id: "mapHere", run: () => fromChapter("atlas", { id: mapsFor(bi, ci)[0].id }) },
    { text: "逐節閱讀", id: "oneByOne", run: () => { if (!$("reader").hidden) closeReader(true); openPage("focusread", { bi, ci, v: 0 }); } },
    { text: "我的記號", label: "我在這章的記號", id: "myMarks", run: () => chapterMarks(bi, ci) },
    { text: "本卷搜尋", label: `在${BIBLE.books[bi].name}裡搜尋`, id: "inBook", run: () => searchInBook(bi) },
    ttsCap && { text: "朗讀設定", label: "朗讀設定（聲音、速度）", id: "voiceSettings", run: () => playerSettings() },
    !ttsCap && { text: "朗讀說明", label: "為什麼不能朗讀？", id: "whyNoVoice", run: () => whyNoVoice() },
  ].filter(Boolean);
}
function chapterMenu(bi, ci, root) {
  openDialog(h("h3", { text: `${BIBLE.books[bi].name} ${ci + 1}` }),
    h("div", { class: "menu grid" }, ...chapterActions(bi, ci, root).map(a => h("button", { class: "menurow", id: a.id || null, "aria-label": a.label || null, onclick: () => { closeDialog(); a.run(); }, text: a.text }))),
    h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: closeDialog, text: "關閉" })));
}

/* ---------- shared pieces ---------- */
// under the heading: the menu button and how long the chapter takes
function chapterBar(bi, ci, root) {
  return h("div", { class: "chaptools" }, h("button", { class: "amen", id: "chapMenu", onclick: () => chapterMenu(bi, ci, root), text: "本章工具 ⋯" }),
    h("span", { class: "muted small", text: `約 ${readMinutes([{ bi, ci }])} 分鐘` }));
}
// the chapter note is drawn by the core, either as a button or as a card with the note
const chapterNoteIn = (box) => box.querySelector("#chapNoteBtn") || [...box.children].find(el => el.classList.contains("card") && el.querySelector(".eyebrow") && el.querySelector(".eyebrow").textContent.endsWith("筆記"));
// reflection question (open) and note, kept together
function afterReading(id, bi, ci, note) {
  const box = h("section", { class: "after", id, "aria-label": "默想與筆記" }, questionLine(bi, ci));
  if (note) box.append(note);
  return box;
}

/* ---------- Bible tab: text, think, then finish ---------- */
EXT.chapterEnd.push((v, bi, ci, art) => {
  const head = art.querySelector(".chap-h"); if (head) head.after(chapterBar(bi, ci, art));
  const mark = v.querySelector("#markRead"); if (!mark) return;
  mark.removeAttribute("style");
  const row = h("div", { class: "endrow" });
  mark.before(afterReading("afterRead", bi, ci, chapterNoteIn(v)), row);
  row.append(mark);
  // not yet read, and there is a next chapter: finishing and moving on is the main button
  if (!isRead(bi, ci) && !(bi === 65 && ci === nCh(bi) - 1)) {
    mark.className = "btn"; mark.textContent = "只標記已讀";
    row.append(h("button", { class: "btn primary", id: "readNext", onclick: () => {
      setRead([{ bi, ci }], true); stepChapter(1);
      toast(`已讀 ${BIBLE.books[bi].name} ${ci + 1} ✓`, { label: "復原", run: () => setRead([{ bi, ci }], false) });
    }, text: "讀完，下一章 →" }));
  }
  const copy = v.querySelector("#copyChap"); if (copy) copy.parentElement.remove();   // copying lives in the menu
});

/* ---------- plan reader: text, think, then the day's sharing ---------- */
EXT.readerEnd.push((body, p, c) => {
  const head = body.querySelector(".chap-h"); if (head) head.after(chapterBar(c.bi, c.ci, body));
  const wrap = body.querySelector(".wrap"), source = wrap.querySelector(".source"); if (!source) return;
  source.before(afterReading("readerAfter", c.bi, c.ci, chapterNoteIn(wrap)));
});
