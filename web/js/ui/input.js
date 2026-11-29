"use strict";
/* Round 12 — 打磨: tappable references, forgiving reference input, search commands, drafts, offline and retry,
   appearance options, gestures and keys, importing an old reading record, device storage. */

/* ---------- 150, 151: English and simplified book names in references ---------- */
const EN_BOOKS = "Genesis,Exodus,Leviticus,Numbers,Deuteronomy,Joshua,Judges,Ruth,1 Samuel,2 Samuel,1 Kings,2 Kings,1 Chronicles,2 Chronicles,Ezra,Nehemiah,Esther,Job,Psalms,Proverbs,Ecclesiastes,Song of Songs,Isaiah,Jeremiah,Lamentations,Ezekiel,Daniel,Hosea,Joel,Amos,Obadiah,Jonah,Micah,Nahum,Habakkuk,Zephaniah,Haggai,Zechariah,Malachi,Matthew,Mark,Luke,John,Acts,Romans,1 Corinthians,2 Corinthians,Galatians,Ephesians,Philippians,Colossians,1 Thessalonians,2 Thessalonians,1 Timothy,2 Timothy,Titus,Philemon,Hebrews,James,1 Peter,2 Peter,1 John,2 John,3 John,Jude,Revelation".split(",");
const EN_ALIAS = { gn: 0, ex: 1, lv: 2, nm: 3, dt: 4, jos: 5, jdg: 6, ps: 18, psalm: 18, prov: 19, pr: 19, eccl: 20, song: 21, isa: 22, jer: 23, mt: 39, matt: 39, mk: 40, mr: 40, lk: 41, jn: 42, jhn: 42, ac: 43, rm: 44, ro: 44, phil: 49, php: 49, phm: 56, jas: 58, rev: 65, rv: 65 };
function findEnBook(s) {
  const t = s.toLowerCase().replace(/[\s.]/g, "");
  if (t in EN_ALIAS) return EN_ALIAS[t];
  const names = EN_BOOKS.map(n => n.toLowerCase().replace(/\s/g, ""));
  let i = names.indexOf(t);
  if (i < 0 && t.length >= 3) i = names.findIndex(n => n.startsWith(t));
  return i;
}
const SIMP_REF = { 创: "創", 记: "記", 书: "書", 约: "約", 历: "歷", 传: "傳", 赛: "賽", 结: "結", 诗: "詩", 亚: "亞", 该: "該", 玛: "瑪", 马: "馬", 鲁: "魯", 罗: "羅", 来: "來", 启: "啟", 数: "數", 师: "師", 纪: "紀", 弥: "彌", 鸿: "鴻", 后: "後", 门: "門", 犹: "猶", 贴: "帖", 参: "參", 贰: "貳", 节: "節" };
const _parseRef = parseRef;
parseRef = function (q) {
  const s = String(q).trim();
  const m = s.match(/^((?:[123]\s*)?[A-Za-z][A-Za-z .]*?)\s*(\d+)?(?:\s*[:.：]\s*(\d+))?$/);
  if (m) {
    const bi = findEnBook(m[1]);
    if (bi >= 0 && (m[2] || m[1].trim().length >= 4)) return _parseRef(BIBLE.books[bi].name + (m[2] || "") + (m[3] ? ":" + m[3] : ""));
    return null;
  }
  return _parseRef(s) || (S.script === "trad" ? _parseRef(s.replace(/./g, c => SIMP_REF[c] || c)) : null);
};

/* ---------- 149: references written in comments, prayers and notes can be tapped ---------- */
let refRe = null, refReFor = null;
function refPattern() {
  if (refReFor !== BIBLE) {
    const names = BIBLE.books.flatMap(b => [b.name, b.abbr]).sort((a, b) => b.length - a.length);
    refRe = new RegExp(`(?:${names.join("|")})\\s?\\d{1,3}[:：]\\d{1,3}(?:[-–]\\d{1,3})?`, "g");
    refReFor = BIBLE;
  }
  return refRe;
}
function previewRef(text) {
  const r = refOf(text.replace(/\s/g, "").replace("：", ":").replace("–", "-"));
  if (!r) return toast("找不到這節經文");
  openDialog(h("h3", { text: refStr(r.bi, r.ci, r.vis) }), h("div", { class: "quote", style: "color:var(--ink)", text: verseText(r) }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => { closeDialog(); if (!$("reader").hidden) closeReader(true); goTo(r.bi, r.ci, r.vis[0]); }, text: "打開這章" }),
      h("button", { class: "btn", onclick: () => copyText(selText(r.bi, r.ci, r.vis), "已複製經文"), text: "複製" }), h("button", { class: "btn", onclick: closeDialog, text: "關閉" })));
}
function linkRefs(root, selector) {
  if (!BIBLE || !root) return root;
  for (const el of root.querySelectorAll(selector)) {
    for (const node of [...el.childNodes]) {
      if (node.nodeType !== 3) continue;
      const text = node.textContent, found = [...text.matchAll(refPattern())];
      if (!found.length) continue;
      const frag = document.createDocumentFragment(); let last = 0;
      for (const m of found) {
        frag.append(text.slice(last, m.index), h("span", { class: "reflink", role: "button", tabindex: "0", onclick: (e) => { e.stopPropagation(); previewRef(m[0]); }, onkeydown: (e) => { if (e.key === "Enter") previewRef(m[0]); }, text: m[0] }));
        last = m.index + m[0].length;
      }
      frag.append(text.slice(last));
      node.replaceWith(frag);
    }
  }
  return root;
}
const _thread = threadCard;
threadCard = function (p, d, opts) {
  const box = linkRefs(_thread(p, d, opts), ".msg .txt");
  const compose = box.querySelector(".compose"), ta = compose && compose.querySelector("textarea");
  if (ta) compose.querySelector(".row > span").append(h("button", { class: "amen", onclick: () => insertVerse(p.id + ":" + d, ta.id), text: "插入經文" }));   // 153
  return box;
};
const _prayer2 = prayerCard;
prayerCard = (p) => linkRefs(_prayer2(p), ".msg .txt, .quote-re");
const _chapNote = chapterNoteCard;
chapterNoteCard = function (bi, ci) { const el = _chapNote(bi, ci); const wrap = h("div", {}, el); linkRefs(wrap, ".card > div:last-child"); return el; };
function insertVerse(draftKey, id) {
  const inp = h("input", { type: "text", id: "insRef", placeholder: "例如 約3:16、腓4:6-7", "aria-label": "經文出處" });
  const out = h("p", { class: "muted small", style: "margin:0;min-height:1.4em" });
  const get = () => { const t = inp.value.trim().replace(/\s/g, "").replace("：", ":"); if (!t) return null; const r = refOf(t.replace(/./g, c => SIMP_REF[c] || c)) || refOf(t); return r; };
  inp.addEventListener("input", () => { const r = get(); out.textContent = r ? verseText(r).slice(0, 60) : ""; });
  const add = () => {
    const r = get(); if (!r) { out.textContent = "找不到，格式像 約3:16"; return; }
    S.drafts[draftKey] = (S.drafts[draftKey] ? S.drafts[draftKey].trimEnd() + "\n" : "") + selText(r.bi, r.ci, r.vis) + "\n";
    closeDialog(); rerenderAll();
    setTimeout(() => { const t = $(id); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 60);
  };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") add(); });
  openDialog(h("h3", { text: "插入經文" }), inp, out, h("div", { class: "row" }, h("button", { class: "btn primary", id: "insOk", style: "flex:1", onclick: add, text: "插入" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => inp.focus(), 50);
}

/* ---------- 152: search also opens tools and tabs ---------- */
// every tool by name, plus designing a plan; sheets are closed first for the ones that open over them
const COMMANDS = () => [...new Map([...TOOLS.map(t => [t[0], t[0] === "閱讀設定" || t[0] === "備份資料" || t[0] === "裝置與回報" ? () => { closeSheet(); t[1](); } : t[1]]), ["設計新計劃", () => { closeSheet(); openDesigner(); }]])];
const _results = renderResults;
renderResults = function (out) {
  _results(out);
  const q = SH.q.trim();
  if (q.length < 2) return;
  const hit = COMMANDS().filter(([label]) => label.includes(q));
  if (hit.length) out.prepend(h("div", { class: "quick", id: "cmds" }, ...hit.map(([label, run]) => h("button", { onclick: run, text: "打開「" + label + "」→" }))));
};

/* ---------- 154: unfinished comments survive a reload ---------- */
Object.assign(S.drafts, objOr(store("bp.drafts")));
let draftTimer;
const saveDrafts = () => store("bp.drafts", Object.fromEntries(Object.entries(S.drafts).filter(([, v]) => v && v !== SOAP).slice(-20)));
document.addEventListener("input", (e) => { if (e.target.tagName === "TEXTAREA") { clearTimeout(draftTimer); draftTimer = setTimeout(saveDrafts, 500); } });
document.addEventListener("click", () => { clearTimeout(draftTimer); draftTimer = setTimeout(saveDrafts, 800); });
window.addEventListener("pagehide", saveDrafts);

/* ---------- 155–157: offline, retry, saving state ---------- */
function netBar() {
  let el = $("netbar");
  const offline = navigator.onLine === false, failed = Object.keys(FAILED).length;
  if (!offline && !failed) { if (el) el.remove(); return; }
  if (!el) { el = h("div", { id: "netbar", class: "netbar", role: "status" }); document.body.append(el); }
  el.replaceChildren(h("span", { text: failed ? "有資料還沒存到雲端" : "目前離線：可以繼續讀經" }),
    failed && !offline ? h("button", { class: "toast-act", onclick: retryFailed, text: "重試" }) : null);
}
function retryFailed() { for (const [path, body] of Object.entries(FAILED)) writeDoc(path, body); toast("重新儲存中…"); }
window.addEventListener("offline", netBar);
window.addEventListener("online", () => { if (Object.keys(FAILED).length) retryFailed(); netBar(); });

/* ---------- 158–160: accent colour, bolder scripture, wider margins ---------- */
const ACCENTS = [["lake", "湖藍"], ["sage", "鼠尾草"], ["clay", "陶土"], ["plum", "梅紫"]];
function applyLook() {
  const a = store("bp.accent") || "lake";
  for (const [k] of ACCENTS) document.documentElement.classList.toggle("accent-" + k, k === a && k !== "lake");
  document.body.classList.toggle("bold-scripture", !!store("bp.bold"));
  document.body.classList.toggle("wide-margin", !!store("bp.margin"));
}
applyLook();
EXT.display.push((seg) => seg("點綴色", ACCENTS, () => store("bp.accent") || "lake", (k) => { store("bp.accent", k); applyLook(); }));
EXT.display.push((seg) => seg("經文筆畫", [["off", "標準"], ["on", "加粗"]], () => (store("bp.bold") ? "on" : "off"), (k) => { store("bp.bold", k === "on"); applyLook(); }));
EXT.display.push((seg) => seg("左右留白", [["off", "標準"], ["on", "寬"]], () => (store("bp.margin") ? "on" : "off"), (k) => { store("bp.margin", k === "on"); applyLook(); }));

/* ---------- 161: press and hold a verse to copy it ---------- */
let pressTimer = 0, pressAt = null, swallowClick = false;
const cancelPress = () => { clearTimeout(pressTimer); pressAt = null; };
document.addEventListener("pointerdown", (e) => {
  swallowClick = false;
  const v = e.target.closest && e.target.closest(".v");
  if (!v || e.button) return;
  pressAt = [e.clientX, e.clientY];
  pressTimer = setTimeout(() => {
    if (window.getSelection && String(window.getSelection()).length) return;
    const [b, c, x] = unmk(v.dataset.k); swallowClick = true; copyText(selText(b, c, [x]), "已複製這一節");
  }, 650);
});
document.addEventListener("pointermove", (e) => { if (pressAt && Math.hypot(e.clientX - pressAt[0], e.clientY - pressAt[1]) > 10) cancelPress(); });
for (const t of ["pointerup", "pointercancel", "scroll"]) document.addEventListener(t, cancelPress, true);
document.addEventListener("click", (e) => { if (swallowClick) { swallowClick = false; e.stopPropagation(); e.preventDefault(); } }, true);

/* ---------- 162, 163: more keys ---------- */
document.addEventListener("keydown", (e) => {
  if (!BIBLE || e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target && e.target.tagName) || "") || !$("dialog").hidden) return;
  if (SEL.set.size) {
    const color = { 1: "y", 2: "g", 3: "b", 4: "p" }[e.key];
    if (color) applyHL(color); else if (e.key === "0") applyHL(null); else if (e.key === "b") toggleBM(); else if (e.key === "c") copySel(); else if (e.key === "n") openNote(SEL.bi, SEL.ci, [...SEL.set]); else return;
    e.preventDefault(); return;
  }
  if (!$("sheet").hidden || !$("reader").hidden) return;
  if (e.key === "g") openPicker("books"); else if (e.key === "?") openHelp(); else if (e.key === "t") switchTab("today"); else if (e.key === "r") switchTab("bible"); else return;
  e.preventDefault();
});

/* ---------- 166: bring in an old reading record ---------- */
// "創1-11、太、詩1,3,5" -> chapter list
function parseRecord(text) {
  const out = [], bad = []; let book = -1;
  for (const raw of text.split(/[、,，;；\n]+/).map(s => s.trim()).filter(Boolean)) {
    const m = raw.replace(/\s+/g, "").replace(/[~～–—至到]/g, "-").replace(/[章篇]/g, "").match(/^(\D*?)(\d+)?(?:-(\d+))?$/);
    if (!m) { bad.push(raw); continue; }
    let bi = book;
    if (m[1]) { const name = m[1].replace(/./g, c => SIMP_REF[c] || c); bi = findBook(zh(name)); if (bi < 0) bi = findEnBook(name); }
    if (bi < 0 || (!m[1] && !m[2])) { bad.push(raw); continue; }
    book = bi;
    const a = m[2] ? +m[2] : 1, z = m[3] ? +m[3] : m[2] ? +m[2] : nCh(bi);
    if (a < 1 || a > nCh(bi) || z < a) { bad.push(raw); continue; }
    for (let c = a; c <= Math.min(z, nCh(bi)); c++) out.push({ bi, ci: c - 1 });
  }
  return { list: out, bad };
}
function importRecord() {
  const ta = h("textarea", { class: "ta", id: "recText", placeholder: "例如：\n創1-11、出、太、約1-10\n詩1,3,23", style: "min-height:120px" });
  const out = h("p", { class: "muted small", style: "margin:0;min-height:1.4em" });
  ta.addEventListener("input", () => { const r = parseRecord(ta.value); out.textContent = (r.list.length ? `共 ${r.list.length} 章` : "") + (r.bad.length ? `・看不懂：${r.bad.slice(0, 4).join("、")}` : ""); });
  openDialog(h("h3", { text: "匯入以前讀過的章節" }), h("p", { class: "muted small", style: "margin:0", text: "從別的 app 換過來？打書卷名和章數，用逗號或換行分開。只寫書卷名代表整卷。" }), ta, out,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "recOk", style: "flex:1", onclick: () => {
      const r = parseRecord(ta.value); if (!r.list.length) { out.textContent = "還沒有看得懂的章節"; return; }
      const fresh = r.list.filter(c => !isRead(c.bi, c.ci));
      closeDialog(); setRead(r.list, true);
      toast(`標記了 ${fresh.length} 章`, { label: "復原", run: () => setRead(fresh, false) });
    }, text: "標記為讀過" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
const _record = recordSheet;
recordSheet = function (enter) {
  const el = _record(enter);
  el.querySelector(".body .wrap").append(h("button", { class: "btn", id: "importRec", onclick: importRecord, text: "匯入以前讀過的章節" }));
  return el;
};

/* ---------- 167: "I have already read up to day N" ---------- */
function catchUpTo(p) {
  const st = planStatus(p), max = Math.max(1, st.phase === "read" ? st.t + 1 : st.past);
  const inp = h("input", { type: "number", id: "upto", min: "1", max: String(p.days), value: String(max), inputmode: "numeric", "aria-label": "讀到第幾天" });
  openDialog(h("h3", { text: "我已經讀到第幾天？" }), h("p", { class: "muted small", style: "margin:0", text: "第 1 天到這一天會全部打卡，也記進你的閱讀紀錄。可以超過今天。" }), inp,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "uptoOk", style: "flex:1", onclick: () => {
      const n = Math.max(1, Math.min(p.days, parseInt(inp.value, 10) || 0)), before = clone(doneOf(p.id)), now = new Date().toISOString();
      closeDialog();
      saveMe(m => { if (!m.plans[p.id]) m.plans[p.id] = { done: {}, joinedAt: now }; for (let i = 0; i < n; i++) if (!m.plans[p.id].done[i]) m.plans[p.id].done[i] = now; return m; });
      const list = []; for (let i = 0; i < n; i++) if (!before[i]) list.push(...dayFlat(p, i));
      const fresh = list.filter(c => !isRead(c.bi, c.ci));
      setRead(list, true);
      toast(`已打卡到第 ${n} 天`, { label: "復原", run: () => { saveMe(m => { m.plans[p.id].done = before; return m; }); setRead(fresh, false); } });
    }, text: "打卡" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
EXT.planDetail.push((v, p) => {
  if (!(isJoined(p.id) || S.mode === "local") || !S.canWrite) return;
  const list = v.querySelector("#dayList");
  if (list) list.append(h("button", { class: "btn ghost sm", id: "catchUpTo", style: "align-self:center", onclick: () => catchUpTo(p), text: "我已經讀到第幾天…" }));
});

/* ---------- 168: copy all highlights or bookmarks ---------- */
const _picker = pickerSheet;
pickerSheet = function (enter) {
  const el = _picker(enter), wrap = el.querySelector(".body .wrap");
  if ((SH.tab === "hl" || SH.tab === "bm") && wrap) {
    const src = SH.tab === "hl" ? MARKS.hl : MARKS.bm, f = SH.tab === "hl" ? SH.hlFilter || "all" : "all";
    const keys = Object.keys(src).filter(k => f === "all" || src[k] === f).map(unmk).filter(([b, c, v]) => BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v]).sort((x, y) => x[0] - y[0] || x[1] - y[1] || x[2] - y[2]);
    if (keys.length) wrap.append(h("button", { class: "btn", id: "copyMarks", onclick: () => copyText(keys.map(([b, c, v]) => `${refStr(b, c, [v])}　${BIBLE.books[b].chapters[c][v][1]}`).join("\n"), `已複製 ${keys.length} 節`), text: `複製這 ${keys.length} 節` }));
  }
  return el;
};

/* ---------- 169, 170: storage on this device, and a note for reporting problems ---------- */
function deviceInfo() {
  const size = h("p", { class: "muted small", style: "margin:0", text: "計算中…" });
  openDialog(h("h3", { text: "這台裝置" }), size,
    h("p", { class: "muted small", style: "margin:0", text: "經文存在這台裝置上，下次打開比較快。清除後會重新下載，你的筆記和進度不受影響。" }),
    h("button", { class: "btn", onclick: () => { try { const r = indexedDB.deleteDatabase("bible-table"); r.onsuccess = r.onerror = () => location.reload(); r.onblocked = () => location.reload(); } catch { location.reload(); } }, text: "重新下載經文" }),
    h("button", { class: "btn", id: "copyDiag", onclick: () => copyText(diagnostics(), "已複製，貼給開發的人"), text: "複製問題回報資訊" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "關閉" })));
  if (navigator.storage && navigator.storage.estimate) navigator.storage.estimate().then(e => { size.textContent = `目前使用約 ${((e.usage || 0) / 1048576).toFixed(1)} MB`; }).catch(() => { size.textContent = ""; });
  else size.textContent = "";
}
const ERRORS = [];
window.addEventListener("error", (e) => { ERRORS.push(String(e.message).slice(0, 200)); if (ERRORS.length > 5) ERRORS.shift(); });
window.addEventListener("unhandledrejection", (e) => { ERRORS.push(String((e.reason && (e.reason.message || e.reason.code)) || e.reason).slice(0, 200)); if (ERRORS.length > 5) ERRORS.shift(); });
// no names, notes or other personal content — only what helps reproduce a problem
function diagnostics() {
  return ["同讀聖經 問題回報", "模式：" + S.mode + (S.canWrite ? "" : "（唯讀）"), "分頁：" + S.tab, "語言：" + S.lang + "／" + S.script, `畫面：${innerWidth}×${innerHeight}`, "瀏覽器：" + navigator.userAgent, `計劃 ${sortedPlans().length}、成員 ${Object.keys(S.members).length}`, "最近錯誤：" + (ERRORS.join(" | ") || "無")].join("\n");
}
EXT.display.push(() => h("button", { class: "btn ghost sm", id: "deviceBtn", style: "align-self:flex-start;padding-left:0", onclick: deviceInfo, text: "裝置儲存與問題回報 ›" }));

/* ---------- 171: English book names when reading English only ---------- */
const _head = chapHead;
chapHead = function (bi, ci) { const el = _head(bi, ci); if (langMode() === "en") el.querySelector(".bk b").textContent = EN_BOOKS[bi]; return el; };

/* ---------- 172: back to where you were after a jump ---------- */
const _goTo = goTo;
goTo = function (bi, ci, vi) {
  const prev = { ...S.pos };
  const jumped = vi != null && (prev.bi !== bi || prev.ci !== ci);
  S.back = jumped ? { ...prev, to: bi + "_" + ci } : null;
  _goTo(bi, ci, vi);
};
EXT.chapterEnd.push((v) => {
  const b = S.back;
  if (b && b.to === ck(S.pos.bi, S.pos.ci)) v.prepend(h("button", { class: "planchip", id: "backChip", onclick: () => { S.back = null; _goTo(b.bi, b.ci); }, }, h("span", { class: "muted", text: "↩ 回到" }), h("b", { text: `${BIBLE.books[b.bi].name} ${b.ci + 1}` })));
});

/* ---------- 173: the plan reader remembers where you were in each chapter ---------- */
const readerPos = new Map();
EXT.readerEnd.push((body) => {
  const key = `${R.pid}:${R.day}:${R.idx}`;
  body.addEventListener("scroll", () => readerPos.set(key, body.scrollTop), { passive: true });
  const y = readerPos.get(key);
  if (y) requestAnimationFrame(() => { if (!body.scrollTop) body.scrollTop = y; });
});
