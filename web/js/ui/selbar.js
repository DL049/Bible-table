"use strict";
/* The toolbar for selected verses: the reference on its own line, extra actions in one scrolling row. */

function relatedDialog(related) {
  openDialog(h("h3", { text: "和這節有關" }), h("div", { class: "menu" }, ...related.map(([n, run]) => h("button", { class: "menurow", onclick: () => { closeDialog(); clearSel(); run(); }, text: n }))),
    h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: closeDialog, text: "關閉" })));
}
async function systemShare(bi, ci, vis) {
  const text = selText(bi, ci, vis);
  try { await navigator.share({ text }); clearSel(); }
  catch (e) { if (!e || e.name !== "AbortError") copyText(text, "已複製，貼到想分享的地方"); }
}
// actions that only make sense sometimes, after the ones the core always shows
function extraSelectionActions(bi, ci, vis) {
  const one = vis.length === 1, related = one ? topicsOf(bi, ci, vis[0]) : [];
  return [
    one && { id: "xrefSel", text: "串珠", run: () => { const vi = vis[0]; clearSel(); if (!$("reader").hidden) closeReader(true); openXref(bi, ci, vi); } },
    ttsCap && one && { id: "listenFrom", text: "從這節聽", run: () => { clearSel(); play(chapterQueue(bi, ci, vis[0])); } },
    { id: "lectioSel", text: "默想", run: () => { const r = { bi, ci, vis: [...vis] }; clearSel(); if (!$("reader").hidden) closeReader(true); openPage("lectio", { r }); } },
    related.length && { id: "related", text: "相關", run: () => relatedDialog(related) },
    navigator.share && { id: "shareSel", text: "分享", run: () => systemShare(bi, ci, vis) },
    S.canWrite && S.mode === "shared" && { id: "toGroup", text: "給小組", run: () => shareToGroup(SEL.bi, SEL.ci, [...SEL.set]) },
  ].filter(Boolean);
}

const baseRenderSelbar = renderSelbar;
renderSelbar = function () {
  baseRenderSelbar();
  if (!SEL.set.size) return;
  const ref = $("selbar").querySelector(".ref"), row = ref && ref.querySelector(":scope > span.row"); if (!row) return;
  const close = row.lastElementChild, vis = [...SEL.set].sort((a, b) => a - b);
  close.before(...extraSelectionActions(SEL.bi, SEL.ci, vis).map(a => h("button", { class: "amen", id: a.id, onclick: a.run, text: a.text })));
  ref.append(close);
  row.className = "selmore"; row.removeAttribute("style");
  ref.after(row);
};
