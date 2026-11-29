"use strict";
/* Round 18 — 聆聽與無障礙: a reading-aloud player, saving pictures, searching my own records,
   larger-text mode, keeping the screen on, and a few finding aids. */

/* ---------- 299–306: the player ---------- */
const PLAY = { queue: [], at: 0, run: 0, title: "", sleepAt: 0, wired: new WeakSet() };
const rate = () => +store("bp.rate") || 1;

// one line per few verses, so the page can mark where the voice is
function verseLines(bi, ci, from = 0) {
  const mode = langMode(), out = []; let buf = "", start = from;
  const verses = BIBLE.books[bi].chapters[ci];
  const push = (end) => { if (buf.trim()) out.push({ text: buf.trim(), id: `${bi}_${ci}_${start}_${end}`, language: mode === "en" ? "en" : "zh" }); buf = ""; start = end + 1; };
  for (let vi = from; vi < verses.length; vi++) {
    const [n, t] = verses[vi];
    const text = mode === "en" ? (kjvFor(bi, ci, n) || []).map(x => x[1]).join(" ") + " " : t.replace(/（[^）]*）/g, "");
    if (buf && (buf + text).length > 160) push(vi - 1);
    buf += text;
  }
  push(verses.length - 1);
  return out;
}
const chapterTrack = (bi, ci, from = 0) => ({ kind: "chapter", bi, ci, title: `${BIBLE.books[bi].name} ${ci + 1}`, lines: () => [{ text: `${BIBLE.books[bi].name}第${ci + 1}${unitOf(bi)}。`, language: "zh" }, ...verseLines(bi, ci, from)] });
function markSpoken(id) {
  for (const el of document.querySelectorAll(".v.spoken")) el.classList.remove("spoken");
  if (!id) return;
  const [b, c, a, z] = id.split("_").map(Number);
  let first = null;
  for (let v = a; v <= z; v++) for (const el of document.querySelectorAll(`.v[data-k="${mk(b, c, v)}"]`)) { el.classList.add("spoken"); first = first || el; }
  if (first && (first.getBoundingClientRect().top > innerHeight * .75 || first.getBoundingClientRect().bottom < 80)) first.scrollIntoView({ block: "center", behavior: "smooth" });
}
function wirePlayer() {
  if (!ttsCap || PLAY.wired.has(ttsCap)) return;
  PLAY.wired.add(ttsCap);
  try { ttsCap.onLine && ttsCap.onLine(({ id }) => markSpoken(id)); } catch {}
  try { ttsCap.onState(() => playerBar()); } catch {}
}
function playerBar() {
  let bar = $("player");
  const on = ttsCap && ttsState !== "idle" || PLAY.queue.length;
  if (!on) { if (bar) bar.remove(); markSpoken(null); return; }
  if (!bar) { bar = h("div", { id: "player", class: "player", role: "toolbar", "aria-label": "朗讀控制" }); document.body.append(bar); }
  const paused = ttsState === "paused";
  bar.replaceChildren(
    h("button", { class: "mini", id: "playPause", "aria-label": paused ? "繼續" : "暫停", onclick: async () => { try { await (paused ? ttsCap.resume() : ttsCap.pause()); ttsState = paused ? "speaking" : "paused"; playerBar(); } catch {} } }, svg(paused ? '<path d="M8 5l11 7-11 7z"/>' : '<path d="M8 5v14M16 5v14"/>')),
    h("span", { class: "grow" }, h("b", { text: PLAY.title }), h("small", { class: "muted", text: PLAY.queue.length > 1 ? `${PLAY.at + 1} / ${PLAY.queue.length}` : "朗讀中" })),
    h("button", { class: "mini", id: "playMore", "aria-label": "朗讀設定", onclick: playerSettings }, "⋯"),
    h("button", { class: "mini", id: "playStop", "aria-label": "停止", onclick: stopPlaying }, svg('<rect x="7" y="7" width="10" height="10" rx="2"/>')));
}
async function stopPlaying() {
  PLAY.run++; PLAY.queue = []; PLAY.sleepAt = 0;
  try { await ttsCap.stop(); } catch {}
  ttsState = "idle"; playerBar();
}
async function play(queue) {
  if (!ttsCap || !queue.length) return;
  wirePlayer();
  const run = ++PLAY.run;
  PLAY.queue = queue; PLAY.at = 0;
  for (; PLAY.at < PLAY.queue.length; PLAY.at++) {
    const track = PLAY.queue[PLAY.at];
    if (run !== PLAY.run) return;
    if (PLAY.sleepAt && Date.now() >= PLAY.sleepAt) break;
    PLAY.title = track.title; playerBar();
    if (track.kind === "chapter") {
      store("bp.heard", [track.bi, track.ci]);
      // follow the voice from chapter to chapter on the Bible page
      if (PLAY.at && S.tab === "bible" && $("reader").hidden && $("sheet").hidden) goTo(track.bi, track.ci);
    }
    try { await ttsCap.speak(track.lines(), { rate: rate() }); }
    catch (e) {
      if (run !== PLAY.run) return;
      if (e && e.code !== "stopped") toast("朗讀中斷了");
      break;
    }
    if (track.kind === "chapter" && run === PLAY.run) setRead([{ bi: track.bi, ci: track.ci }], true);
  }
  if (run === PLAY.run) { PLAY.queue = []; PLAY.sleepAt = 0; ttsState = "idle"; playerBar(); }
}
// the chapter and the ones after it, when continuous reading is on
function chapterQueue(bi, ci, from = 0) {
  const out = [chapterTrack(bi, ci, from)];
  if (store("bp.continuous")) { let b = bi, c = ci; for (let i = 0; i < 9; i++) { if (++c >= nCh(b)) { if (++b > 65) break; c = 0; } out.push(chapterTrack(b, c)); } }
  return out;
}
speakChapter = async function (bi, ci) { if (!ttsCap) return; if (PLAY.queue.length || ttsState !== "idle") return stopPlaying(); play(chapterQueue(bi, ci)); };
function playerSettings() {
  const seg = (label, options, cur, pick) => { const g = h("div", { class: "seg" }, ...options.map(([k, t]) => h("button", { "aria-pressed": String(cur === k), onclick: (e) => { pick(k); for (const b of g.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); }, text: t }))); return h("div", { class: "setrow" }, h("span", { text: label }), g); };
  openDialog(h("h3", { text: "朗讀設定" }),
    seg("速度", [[0.8, "慢"], [1, "一般"], [1.2, "稍快"], [1.4, "快"]], rate(), (k) => { store("bp.rate", k); try { ttsCap && ttsCap.setRate && ttsCap.setRate(k); } catch {} }),
    seg("讀完一章", [[false, "停下"], [true, "接著讀（最多 10 章）"]], !!store("bp.continuous"), (k) => store("bp.continuous", k)),
    seg("定時停止", [[0, "不設定"], [5, "5 分"], [10, "10 分"], [20, "20 分"]], PLAY.sleepAt ? -1 : 0, (k) => { PLAY.sleepAt = k ? Date.now() + k * 60000 : 0; if (k) toast(`${k} 分鐘後停止`); }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
}
setInterval(() => { if (PLAY.sleepAt && Date.now() >= PLAY.sleepAt && PLAY.queue.length) { stopPlaying(); toast("定時到了，已停止朗讀"); } }, 5000);
EXT.display.push(() => (ttsCap ? h("button", { class: "btn ghost sm", id: "ttsSettings", style: "align-self:flex-start;padding-left:0", onclick: playerSettings, text: "朗讀設定 ›" }) : null));

/* ---------- 303, 304, 307, 308: more things to listen to ---------- */
EXT.today.push((v) => {
  if (!ttsCap) return;
  for (const p of planOrder(sortedPlans().filter(x => isJoined(x.id) || S.mode === "local"))) {
    const st = planStatus(p); if (st.phase !== "read") continue;
    const card = [...v.querySelectorAll(".today")].find(el => el.querySelector(".eyebrow").textContent === p.name), row = card && card.querySelector(".row:not(.quick)");
    if (row) row.append(h("button", { class: "btn ghost listen-day", onclick: () => play(dayFlat(p, st.t).map(c => chapterTrack(c.bi, c.ci))), text: "聽今天的" }));
  }
  const vcard = v.querySelector("#votd"), pick = S.votdPick || verseOfDay();
  if (vcard && pick) vcard.append(h("button", { class: "btn ghost sm", id: "listenVotd", style: "align-self:flex-start;padding-left:0;min-height:28px", onclick: () => { const [b, c, x] = pick; play([{ title: refStr(b, c, [x]), lines: () => [{ text: verseText({ bi: b, ci: c, vis: [x] }), language: "zh" }, { text: refStr(b, c, [x]), language: "zh" }] }]); }, text: "聽這節" }));
});
const _practise = practise;
practise = function (g) {
  _practise(g);
  if (!ttsCap) return;
  const text = verseText({ bi: g.b, ci: g.c, vis: g.vs }), title = refStr(g.b, g.c, g.vs);
  $("dialog").querySelector(".dialog").lastElementChild.prepend(h("button", { class: "btn", id: "listen3", onclick: () => play([{ title, lines: () => [1, 2, 3].map(() => ({ text, language: "zh" })) }]), text: "聽三遍" }));
};
function listenBook(b) { play(range(0, Math.min(nCh(b), 30) - 1).map(c => chapterTrack(b, c))); closeSheet(); switchTab("bible"); }

/* ---------- 309: Escape closes our own things without ending the reading ---------- */
window.addEventListener("keydown", (e) => { if (e.key === "Escape" && (!$("dialog").hidden || SEL.set.size || !$("sheet").hidden || !$("reader").hidden)) e.preventDefault(); }, true);

/* ---------- 310, 311: save a card as a picture ---------- */
function dataUrlBlob(url) {
  const [head, data] = url.split(","), bin = atob(data), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: head.slice(5, head.indexOf(";")) });
}
function addSaveButton(filename) {
  const box = $("dialog").querySelector(".dialog"); if (!box || !downloadsCap) return;
  const img = box.querySelector("img"); if (!img) return;
  box.lastElementChild.prepend(h("button", { class: "btn", id: "saveImg", onclick: async () => {
    if (!img.src.startsWith("data:")) return toast("圖片還在產生，請再按一次");
    try { await downloadsCap.save({ filename, data: dataUrlBlob(img.src) }); toast("已儲存圖片"); }
    catch (e) { if (!e || e.code !== "declined") toast("無法直接存檔，請長按圖片儲存"); }
  }, text: "儲存圖片" }));
}
const _card = openCard;
openCard = function (bi, ci, vis) { _card(bi, ci, vis); addSaveButton(`經文-${BIBLE.books[bi].abbr}${ci + 1}.png`); };
const _progress = openProgressCard;
openProgressCard = function (p) { _progress(p); addSaveButton(`讀經進度-${S.today}.png`); };
const _year = yearCard;
yearCard = function (y) { _year(y); addSaveButton(`讀經回顧-${y.year}.png`); };

/* ---------- 312: search everything I have written ---------- */
function myRecords() {
  const out = [], push = (kind, title, text, run) => out.push({ kind, title, text, run });
  for (const [k, x] of Object.entries(MARKS.nt)) { const [b, c, v] = unmk(k); if (BIBLE.books[b] && BIBLE.books[b].chapters[c] && BIBLE.books[b].chapters[c][v]) push("經文筆記", refStr(b, c, [v]), x.text, () => goTo(b, c, v)); }
  for (const [k, x] of Object.entries(MARKS.cn)) { const [b, c] = k.split("_").map(Number); if (BIBLE.books[b]) push("整章筆記", `${BIBLE.books[b].name} ${c + 1}`, x.text, () => goTo(b, c)); }
  for (const x of Object.values(MARKS.sn)) push("講道筆記", `${x.date}　${x.title}`, [x.speaker, x.ref, x.body].filter(Boolean).join(" "), () => openPage("sermons"));
  for (const x of Object.values(MARKS.pj)) push(x.kept ? "收藏" : "禱告簿", x.kept || fmtMD(ymd(new Date(x.at))), x.text, () => openPage("journal"));
  for (const [d, x] of Object.entries(MARKS.gr)) push("感恩日記", d, x.text, () => openPage("thanks"));
  for (const x of Object.values(MARKS.ms)) push("信仰足跡", x.date, x.text, () => openPage("journey"));
  for (const m of Object.values(objOr((S.notes[S.meId] || {}).msgs))) { const p = allPlans()[m.planId]; if (p && typeof m.text === "string") push("我的留言", `${p.name}・第 ${m.day + 1} 天`, m.text, () => { closeSheet(); openReader(p.id, m.day, Math.max(0, dayFlat(p, m.day).length - 1)); }); }
  return out;
}
const mineQuery = { q: "" };
EXT.pages.mine = { title: "搜尋我的紀錄", build(body) {
  const all = myRecords(), out = h("div", {});
  const q = h("input", { type: "search", id: "mineQ", placeholder: "在筆記、禱告、感恩、講道裡找…", "aria-label": "搜尋我的紀錄", value: mineQuery.q });
  const draw = () => {
    const s = mineQuery.q.trim();
    const hit = s ? all.filter(x => (x.title + " " + x.text + " " + x.kind).includes(s)) : [];
    out.replaceChildren(...(s ? [h("div", { class: "gh", text: `找到 ${hit.length} 筆` }), h("div", { class: "list" }, ...hit.slice(0, 80).map(x => h("button", { class: "item", style: "align-items:flex-start", onclick: x.run }, h("span", { class: "grow" }, h("div", { class: "t", text: x.title }), h("div", { class: "s clip", text: x.text })), h("span", { class: "chip talk", text: x.kind }))))] : [h("p", { class: "hint", text: `共有 ${all.length} 筆紀錄可以找。` })]));
  };
  q.addEventListener("input", () => { mineQuery.q = q.value; draw(); });
  draw(); body.append(q, out);
} };

/* ---------- 313, 314: easier to read ---------- */
function setEasy(on) {
  if (on) { store("bp.easyBefore", { ui: store("bp.ui"), fs: store("bp.fs"), bold: store("bp.bold") }); store("bp.ui", "1.22"); store("bp.fs", 1.44); store("bp.bold", true); }
  else { const b = objOr(store("bp.easyBefore")); store("bp.ui", b.ui || "1"); store("bp.fs", b.fs || 1.12); store("bp.bold", !!b.bold); }
  store("bp.easy", on);
  document.documentElement.style.setProperty("--rs", (store("bp.fs") || 1.12) + "rem");
  applyUiScale(); applyLook();
}
EXT.display.push((seg) => seg("大字好讀模式", [["off", "關"], ["on", "開"]], () => (store("bp.easy") ? "on" : "off"), (k) => { if ((k === "on") !== !!store("bp.easy")) setEasy(k === "on"); }));
const _welcome = maybeWelcome;
maybeWelcome = function () {
  const first = !store("bp.welcomed");
  _welcome();
  if (!first) return;
  const box = $("dialog").querySelector(".dialog"); if (!box) return;
  const g = h("div", { class: "seg", id: "welcomeSize" }, ...[[false, "一般字"], [true, "大字好讀"]].map(([k, label]) => h("button", { "aria-pressed": String(!!store("bp.easy") === k), onclick: (e) => { if (k !== !!store("bp.easy")) setEasy(k); for (const b of g.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); }, text: label })));
  box.lastElementChild.before(g);
};

/* ---------- 315: keep the screen on while reading a plan or one verse at a time ---------- */
let wake = null;
async function keepAwake() {
  const want = !!store("bp.awake") && !document.hidden && (!$("reader").hidden || SH.kind === "focusread" || PLAY.queue.length > 0);
  try {
    if (want && !wake && navigator.wakeLock) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => { wake = null; }); }
    else if (!want && wake) { await wake.release(); wake = null; }
  } catch { wake = null; }
}
setInterval(keepAwake, 4000);
if (navigator.wakeLock) EXT.display.push((seg) => seg("讀經時螢幕保持開著", [["off", "關"], ["on", "開"]], () => (store("bp.awake") ? "on" : "off"), (k) => { store("bp.awake", k === "on"); keepAwake(); }));

/* ---------- 316, 317: the chapter grid shows my marks and moves between books ---------- */
const _pickerL = pickerSheet;
pickerSheet = function (enter) {
  const el = _pickerL(enter);
  if (SH.tab === "books" && SH.book != null) {
    const b = SH.book, cells = el.querySelectorAll(".cgrid button"), marked = new Set();
    for (const k of [...Object.keys(MARKS.hl), ...Object.keys(MARKS.bm), ...Object.keys(MARKS.nt)]) { const [bb, c] = unmk(k); if (bb === b) marked.add(c); }
    for (const k of Object.keys(MARKS.cn)) { const [bb, c] = k.split("_").map(Number); if (bb === b) marked.add(c); }
    cells.forEach((btn, i) => { if (marked.has(i)) { btn.classList.add("marked"); btn.setAttribute("aria-label", btn.getAttribute("aria-label") + "，有記號"); } });
    const wrap = el.querySelector(".body .wrap");
    wrap.append(h("div", { class: "row" },
      h("button", { class: "btn sm", id: "prevBook", style: "flex:1", disabled: b === 0, onclick: () => { SH.book = b - 1; SH.keepScroll = false; renderSheet(); }, text: b ? "← " + BIBLE.books[b - 1].name : "←" }),
      h("button", { class: "btn sm", id: "nextBook", style: "flex:1", disabled: b === 65, onclick: () => { SH.book = b + 1; SH.keepScroll = false; renderSheet(); }, text: b < 65 ? BIBLE.books[b + 1].name + " →" : "→" })),
      ttsCap ? h("button", { class: "btn", onclick: () => listenBook(b), text: `聽整卷${nCh(b) > 30 ? "（前 30 章）" : ""}` }) : null);
  }
  return el;
};

/* ---------- 307, 318–320: from the chapter menu and the selection bar ---------- */
function searchInBook(bi) {
  const inp = h("input", { type: "search", id: "bookWord", placeholder: "要找的字詞", "aria-label": "要找的字詞" });
  const go = () => { const t = inp.value.trim(); if (!t) return; closeDialog(); if (!$("reader").hidden) closeReader(true); SH.q = t; SH.scope = "b:" + bi; SH.filter = "all"; SH.limit = 200; openSearch(); };
  inp.addEventListener("keydown", (e) => { if (e.key === "Enter") go(); });
  openDialog(h("h3", { text: `在${BIBLE.books[bi].name}裡搜尋` }), inp, h("div", { class: "row" }, h("button", { class: "btn primary", id: "bookWordOk", style: "flex:1", onclick: go, text: "搜尋" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => inp.focus(), 50);
}
// which topics and people include this verse
function topicsOf(bi, ci, vi) {
  const has = (ref) => { const r = refOf(ref); return r && r.bi === bi && r.ci === ci && r.vis.includes(vi); };
  return [...TOPICS.map(([n, refs], i) => (refs.some(has) ? [zh(n), () => openPage("topics", { i })] : null)),
    ...PEOPLE.map(([n, , refs], i) => (refs.some(has) ? [zh(n), () => openPage("people", { i })] : null)),
    ...HARMONY.map(([n, ...refs], i) => (refs.some(r => r && has(r)) ? [zh(n), () => openPage("harmony", { i })] : null))].filter(Boolean);
}
/* ---------- 321, 322: where my marks are, and pick up listening ---------- */
const _mydata = EXT.pages.mydata.build;
EXT.pages.mydata.build = function (body, a) {
  _mydata.call(this, body, a);
  const per = new Map();
  for (const k of [...Object.keys(MARKS.hl), ...Object.keys(MARKS.bm), ...Object.keys(MARKS.nt)]) { const [b] = unmk(k); if (BIBLE.books[b]) per.set(b, (per.get(b) || 0) + 1); }
  const top = [...per].sort((x, y) => y[1] - x[1]).slice(0, 6);
  if (top.length) { const max = top[0][1]; body.append(h("div", { class: "gh", text: "我最常畫記的書卷" }), h("div", { class: "dist", id: "topBooks" }, ...top.map(([b, n]) => h("button", { onclick: () => goTo(b, 0) }, h("span", { text: BIBLE.books[b].name }), h("span", { class: "d-bar" }, h("i", { style: `width:${n / max * 100}%` })), h("span", { class: "muted", text: n }))))); }
};
const recordGroup = CATALOG.find(g => g[0] === "我的紀錄")[1];
const mineTool = ["搜尋紀錄", () => openPage("mine"), "找以前寫的"];
recordGroup.unshift(mineTool); TOOLS.push(mineTool);
const _toolsView = viewTools;
viewTools = function (v) {
  _toolsView(v);
  const heard = store("bp.heard");
  if (ttsCap && Array.isArray(heard) && BIBLE.books[heard[0]]) v.querySelector("#toolQ").after(h("button", { class: "planchip", id: "resumeListen", onclick: () => { goTo(heard[0], heard[1]); play(chapterQueue(heard[0], heard[1])); } }, h("span", { class: "muted", text: "繼續聽" }), h("b", { text: `${BIBLE.books[heard[0]].name} ${heard[1] + 1}` }), h("span", { class: "go", text: "播放 →" })));
};
NEWS.unshift("朗讀有播放列：暫停、聲音、速度、連續播放、定時停止，並標示讀到哪裡；新增大字好讀模式、搜尋我的紀錄");
