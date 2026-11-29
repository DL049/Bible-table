"use strict";
/* 串珠: other places in the Bible related to a verse.
   Data: xref.json, built from OpenBible.info's cross references (CC BY) by tools/build-xref.py;
   loaded the first time it is asked for. */

let XREF = null, xrefLoading = null;
function loadXref() {
  if (!xrefLoading) {
    xrefLoading = cachedJSON("xref.json").then((x) => { XREF = x; })
      .catch(() => { xrefLoading = null; throw new Error("xref"); });
  }
  return xrefLoading;
}
// targets for a verse (by its index in the chapter; one entry can cover "1-2"), in the order the data ranks them
function xrefsOf(bi, ci, vi) {
  const [a, b] = String(BIBLE.books[bi].chapters[ci][vi][0]).split("-").map(Number);
  const chapter = (XREF.d[bi] && XREF.d[bi][ci]) || [];
  const seen = new Set(), out = [];
  for (let n = a; n <= (b || a); n++) {
    for (const item of (chapter[n - 1] || "").split(" ")) {
      const m = item.match(/^(\d+)\.(\d+)\.(\d+)(?:-(\d+))?$/);
      if (!m || seen.has(item)) continue;
      seen.add(item);
      const tb = +m[1], tc = +m[2] - 1;
      if (!BIBLE.books[tb] || !BIBLE.books[tb].chapters[tc]) continue;
      const vis = [];
      for (let v = +m[3]; v <= +(m[4] || m[3]); v++) { const i = findVi(tb, tc, v); if (i >= 0 && !vis.includes(i)) vis.push(i); }
      if (vis.length) out.push({ bi: tb, ci: tc, vis });
    }
  }
  return out.slice(0, 12);
}
// trail: the verses looked at on the way here, so that you can step back
const openXref = (bi, ci, vi, trail = []) => openPage("xref", { at: { bi, ci, vi }, trail });

function xrefStart(body) {
  const inp = h("input", { type: "text", id: "xrefRef", placeholder: "一節經文，例如 約3:16", "aria-label": "經文出處" });
  const go = () => { const r = refOf(inp.value.trim()); if (!r) return toast("看不懂這個出處"); openXref(r.bi, r.ci, r.vis[0]); };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  body.append(h("p", { class: "muted small", style: "margin:0", text: "看聖經其他地方怎麼說到同一件事。讀經時點一節經文，再按「串珠」。" }), inp,
    h("button", { class: "btn primary", id: "xrefGo", onclick: go, text: "查串珠" }));
}
EXT.pages.xref = {
  title: (a) => (a.at ? "串珠・" + refStr(a.at.bi, a.at.ci, [a.at.vi]) : "串珠"),
  build(body, a) {
    if (!a.at) return xrefStart(body);
    const { bi, ci, vi } = a.at, trail = a.trail || [];
    if (trail.length) {
      const prev = trail[trail.length - 1];
      body.append(h("button", { class: "btn ghost sm", id: "xrefBack", style: "align-self:flex-start;padding-left:0", onclick: () => openXref(prev.bi, prev.ci, prev.vi, trail.slice(0, -1)), text: "← " + refStr(prev.bi, prev.ci, [prev.vi]) }));
    }
    body.append(h("div", { class: "quote pt-text", text: BIBLE.books[bi].chapters[ci][vi][1] }));
    if (!XREF) {
      const note = h("p", { class: "hint", text: "載入串珠資料中…" });
      body.append(note);
      loadXref().then(() => { if (SH.kind === "xref") renderSheet(); }, () => {
        note.textContent = "串珠資料載入失敗，請檢查網路。";
        note.after(h("button", { class: "btn", onclick: () => renderSheet(), text: "再試一次" }));
      });
      return;
    }
    const list = xrefsOf(bi, ci, vi);
    if (!list.length) body.append(h("p", { class: "hint", text: "這節經文沒有收錄串珠。" }));
    for (const r of list) {
      body.append(h("section", { class: "passage" },
        h("button", { class: "passage-ref", onclick: () => { if (!$("reader").hidden) closeReader(true); goTo(r.bi, r.ci, r.vis[0]); }, text: refStr(r.bi, r.ci, r.vis) + " ›" }),
        h("div", { class: "votd-text", text: verseText(r) }),
        h("div", { class: "row", style: "gap:6px" },
          h("button", { class: "amen xref-chain", onclick: () => openXref(r.bi, r.ci, r.vis[0], [...trail, a.at].slice(-10)), text: "這節的串珠" }),
          h("button", { class: "amen", onclick: () => copyText(selText(r.bi, r.ci, r.vis), "已複製經文"), text: "複製" }))));
    }
    body.append(h("p", { class: "source", text: "串珠資料：OpenBible.info（CC BY），順序依其網友投票；僅供參考，請對照上下文。" }));
  },
};

addTools("查經", [["串珠", () => openPage("xref"), "相關的經文"]]);
HELP.push(["串珠", "點選一節經文，按「串珠」，看聖經其他相關的經文；每一節還可以繼續往下查。"]);
NEWS.unshift("新增串珠：點一節經文，查聖經裡相關的地方");
