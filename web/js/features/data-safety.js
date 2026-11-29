"use strict";
/* Round 17 — 資料安全: size meters and archiving, backup preview, erasing, privacy notes, undo. */

/* ---------- 275: the shared comment document has a size limit too ---------- */
const myNotesDoc = () => S.notes[S.meId] || {};
const notesSize = () => byteSize(myNotesDoc());
// move comments older than `days` into the private journal, where only I can see them
function archiveComments(days) {
  const msgs = { ...objOr(myNotesDoc().msgs) }, old = Object.entries(msgs).filter(([, m]) => m && diffDays(ymd(new Date(m.at)), S.today) > days);
  if (!old.length) return 0;
  for (const [id, m] of old) {
    const p = allPlans()[m.planId];
    MARKS.pj["kept_" + id] = { kept: p ? `我在「${p.name}」第 ${m.day + 1} 天` : "我的舊留言", text: m.text, at: m.at };
    delete msgs[id];
  }
  const recent = (field) => Object.fromEntries(Object.entries(objOr(myNotesDoc()[field])).filter(([, at]) => diffDays(ymd(new Date(at)), S.today) <= days));
  saveMarks();
  writeNotes(S.meId, { msgs, amen: recent("amen"), cheers: recent("cheers") });
  return old.length;
}
function archiveDialog() {
  const seg = h("div", { class: "seg" }); let days = 180;
  const out = h("p", { class: "muted small", style: "margin:0" });
  const show = () => { const n = Object.values(objOr(myNotesDoc().msgs)).filter(m => m && diffDays(ymd(new Date(m.at)), S.today) > days).length; out.textContent = `會移動 ${n} 則留言。朋友之後看不到它們，你可以在「禱告簿」下面的收藏裡看到。`; };
  for (const [d, label] of [[365, "一年前"], [180, "半年前"], [60, "兩個月前"]]) seg.append(h("button", { "aria-pressed": String(d === days), onclick: (e) => { days = d; for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); show(); }, text: label }));
  show();
  openDialog(h("h3", { text: "收起舊留言" }), h("p", { style: "margin:0", text: "把較舊的分享從共用空間移到只有你看得到的地方。" }), seg, out,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "archiveOk", style: "flex:1", onclick: () => { closeDialog(); const n = archiveComments(days); toast(n ? `收起了 ${n} 則` : "沒有那麼舊的留言"); }, text: "移動" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
EXT.today.push((v) => {
  if (S.mode === "shared" && notesSize() > DOC_LIMIT * .85) v.prepend(h("button", { class: "nudge nudge-btn", id: "fullNudge", onclick: archiveDialog }, h("b", { text: "你的留言空間快滿了" }), "，把舊的收起來 ›"));
});

/* ---------- 279, 285, 297: what I have stored ---------- */
const COUNT_LABELS = [["rd", "讀過的章"], ["hl", "重點（節）"], ["bm", "書籤"], ["nt", "經文筆記"], ["cn", "整章筆記"], ["mem", "背經（節）"], ["pj", "禱告與收藏"], ["gr", "感恩日記"], ["sn", "講道筆記"], ["ms", "信仰足跡"]];
const countRows = (m) => h("div", { class: "list" }, ...COUNT_LABELS.filter(([k]) => Object.keys(m[k] || {}).length).map(([k, label]) => h("div", { class: "toprow", style: "padding:6px 0" }, h("span", { text: label }), h("span", { class: "muted", text: Object.keys(m[k]).length }))));
function myCommentsText() {
  const msgs = Object.values(objOr(myNotesDoc().msgs)).filter(m => m && typeof m.text === "string").sort((a, b) => String(a.at).localeCompare(String(b.at)));
  return msgs.map(m => { const p = allPlans()[m.planId]; return `${fmtFull(ymd(new Date(m.at)))}　${p ? p.name + "・第 " + (m.day + 1) + " 天" : ""}\n${m.text}`; }).join("\n\n");
}
const meter = (label, bytes, limit) => h("div", {}, h("div", { class: "toprow small" }, h("span", { text: label }), h("span", { class: "muted", text: `${(bytes / 1024).toFixed(0)} KB` + (limit ? ` / ${limit / 1024} KB` : "") })), limit ? h("div", { class: "bar", style: "margin-top:4px" }, h("i", { style: `width:${Math.min(100, bytes / limit * 100)}%` })) : null);
EXT.pages.mydata = {
  title: "我的資料",
  build(body) {
    const rows = countRows(MARKS);
    body.append(rows.children.length ? rows : h("p", { class: "hint", text: "目前還沒有個人資料。" }));
    body.append(h("div", { class: "gh", text: "用量" }), meter("私人筆記與紀錄", byteSize(MARKS)));
    if (S.mode === "shared") body.append(meter("我的分享（朋友看得到）", notesSize(), DOC_LIMIT), h("button", { class: "btn sm", id: "archiveBtn", style: "align-self:flex-start", onclick: archiveDialog, text: "收起舊留言" }));
    body.append(h("div", { class: "gh", text: "帶走" }),
      h("button", { class: "btn", onclick: exportNotes, text: "匯出筆記與重點" }),
      h("button", { class: "btn", id: "exportCmt", onclick: () => { const t = myCommentsText(); if (!t) return toast("你還沒有留言"); offerFile(`我的分享-${S.today}.txt`, t, "我的分享"); }, text: "匯出我的留言" }),
      h("button", { class: "btn", onclick: backupData, text: "完整備份" }),
      h("button", { class: "btn", onclick: restoreData, text: "從備份還原" }));
    const gone = deadRecords();
    if (gone.length) body.append(h("button", { class: "btn", id: "cleanDead", onclick: () => { saveMe(m => { for (const id of gone) delete m.plans[id]; return m; }); toast("已清理"); renderSheet(); }, text: `清掉 ${gone.length} 個已刪除計劃的打卡紀錄` }));
    body.append(h("div", { class: "gh", text: "隱私" }), h("button", { class: "btn", onclick: () => openPage("privacy"), text: "誰看得到什麼" }),
      h("button", { class: "btn danger", id: "eraseBtn", onclick: eraseDialog, text: "清除我的私人資料" }));
  },
};
// 294: check-ins for plans that no longer exist
const deadRecords = () => { const m = M(S.meId); return m && S.plansLoaded && !S.stale ? Object.keys(m.plans).filter(id => !allPlans()[id] && !S.rawPlans[id]) : []; };

/* ---------- 286, 296: erase my private data ---------- */
function eraseDialog() {
  const inp = h("input", { type: "text", id: "eraseWord", placeholder: "輸入「清除」", "aria-label": "輸入清除兩個字確認" });
  const ok = h("button", { class: "btn danger", id: "eraseOk", disabled: true, onclick: () => { for (const k of MARK_KEYS) MARKS[k] = {}; closeDialog(); saveMarks(); render(); toast("私人資料已清除"); }, text: "永久清除" });
  inp.addEventListener("input", () => { ok.disabled = inp.value.trim() !== "清除"; });
  openDialog(h("h3", { text: "清除我的私人資料？" }), h("p", { style: "margin:0;line-height:1.8", text: "重點、書籤、筆記、閱讀紀錄、背經、禱告簿、感恩日記、講道筆記都會刪除，無法復原。計劃打卡和給朋友看的留言不受影響。" }),
    h("button", { class: "btn", onclick: () => { closeDialog(); backupData(); }, text: "先備份一份" }), inp, h("div", { class: "row" }, ok, h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}

/* ---------- 287: who sees what ---------- */
const PRIVACY = [
  ["只有你看得到", "重點、書籤、經文筆記、整章筆記、閱讀紀錄、背經、禱告簿、感恩日記、講道筆記、信仰足跡、收藏。"],
  ["一起讀的人看得到", "你的顯示名字、哪些天打卡了、每天的留言與回覆、阿們、代禱事項、加油。"],
  ["所有能編輯的人可以改", "讀經計劃本身：名稱、內容、公告、聚會時間。"],
  ["只在這台裝置", "外觀與字體設定、閱讀時間、最近搜尋、草稿、置頂與隱藏的計劃。"],
  ["提醒", "擁有這個網頁的人可以刪除別人的留言和打卡紀錄。很私密的事請寫在禱告簿，不要寫在留言。"],
];
EXT.pages.privacy = { title: "誰看得到什麼", build(body) {
  if (S.mode === "local") body.append(h("p", { class: "intro", style: "margin:0", text: "目前是本機模式：所有資料都只存在這台裝置。" }));
  body.append(...PRIVACY.map(([t, d]) => h("section", {}, h("h3", { text: t }), h("p", { style: "margin:4px 0 0;line-height:1.85;color:var(--ink-2)", text: d }))));
} };
CATALOG[CATALOG.length - 1][1].push(["我的資料", () => openPage("mydata"), "用量、匯出、清除"]);
TOOLS.push(CATALOG[CATALOG.length - 1][1][CATALOG[CATALOG.length - 1][1].length - 1]);

/* ---------- 283, 284: look inside a backup before restoring it ---------- */
const _restore = restoreData;
function readBackup(file) {
  const r = new FileReader();
  r.onload = () => {
    let d; try { d = JSON.parse(String(r.result)); } catch { return toast("這不是備份檔"); }
    previewBackup(d);
  };
  r.readAsText(file);
}
function previewBackup(d) {
  if (!d || d.app !== "同讀聖經" || !d.marks) return toast("這不是同讀聖經的備份檔");
  const m = normMarks(d.marks);
  openDialog(h("h3", { text: "備份內容" }), h("p", { class: "muted small", style: "margin:0", text: d.at ? `備份於 ${fmtFull(ymd(new Date(d.at)))}` : "" }), countRows(m),
    h("p", { class: "muted small", style: "margin:0", text: "還原只會補上缺少的資料，不會覆蓋現有的。" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "restoreOk", style: "flex:1", onclick: () => { closeDialog(); applyBackup(d, m); }, text: "還原" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
function applyBackup(d, m) {
  for (const k of MARK_KEYS) for (const [id, v] of Object.entries(m[k])) if (/^[\w-]{1,40}$/.test(id) && !(id in MARKS[k])) MARKS[k][id] = v;
  if (S.mode === "local" && d.plans && typeof d.plans === "object") {
    const good = Object.fromEntries(Object.entries(d.plans).filter(([id, p]) => normPlan(p, id)));
    S.rawPlans = { ...good, ...S.rawPlans }; store("bp.plans", S.rawPlans);
    const me = normMember(d.me);
    if (me) { const cur = M(S.meId) || { nickname: "", plans: {} }; S.members = { ...S.members, me: { nickname: cur.nickname || me.nickname, plans: { ...me.plans, ...cur.plans } } }; store("bp.me", S.members.me); }
  }
  for (const k of PREF_KEYS) if (d.prefs && d.prefs[k] != null && store(k) == null) store(k, d.prefs[k]);
  saveMarks(); render(); toast("已從備份還原");
}
restoreData = function () {
  const input = h("input", { type: "file", id: "restoreFile", accept: "application/json,.json", style: "display:none" });
  input.addEventListener("change", () => { const f = input.files && input.files[0]; if (f) readBackup(f); });
  document.body.append(input); input.click(); setTimeout(() => input.remove(), 60000);
};
// 298: in shared mode a backup also keeps my own check-ins and comments for reference
const _backupS = backupData;
backupData = function () {
  if (S.mode !== "shared") return _backupS();
  store("bp.lastBackup", S.today);
  const data = { app: "同讀聖經", version: 1, at: new Date().toISOString(), marks: MARKS, prefs: Object.fromEntries(PREF_KEYS.map(k => [k, store(k)]).filter(([, v]) => v != null)), mine: { member: M(S.meId), notes: S.notes[S.meId] || null } };
  offerFile(`同讀聖經-備份-${S.today}.json`, JSON.stringify(data, null, 1), "備份");
};

/* ---------- 288, 289: new day, stale data ---------- */
setInterval(() => { if (todayStr() !== S.today) { S.today = todayStr(); S.votdPick = null; render(); } }, 60000);
const _renderInner = renderInner;
renderInner = function () {
  _renderInner();
  if (S.stale && S.tab !== "bible") { const banner = [...$("view").querySelectorAll(".banner")].pop(); if (banner) banner.append(" ", h("button", { class: "toast-act", id: "reconnect", onclick: () => location.reload(), text: "重新連線" })); }
};

/* ---------- 290–293: plans: undo, counts, duplicate names ---------- */
const _leave = leavePlan;
leavePlan = function (pid) {
  const before = clone((M(S.meId) || { plans: {} }).plans[pid] || null);
  _leave(pid);
  if (before) toast("已退出計劃", { label: "復原", run: () => saveMe(m => { m.plans[pid] = before; return m; }) });
};
const _delete = deletePlan;
deletePlan = function (p) {
  const raw = S.rawPlans[p.id] ? clone(S.rawPlans[p.id]) : null;
  // the plan from the very first version lives in plan/current and is put back exactly as it was
  const legacy = !raw && S.legacyPlan && (S.legacyPlan.id || "legacy") === p.id ? clone(S.legacyPlan) : null;
  _delete(p);
  if (raw) toast("計劃已刪除", { label: "復原", run: () => { const back = normPlan(raw, p.id); if (back) savePlanDoc(back); } });
  else if (legacy) toast("計劃已刪除", { label: "復原", run: () => {
    S.legacyPlan = legacy; plansCache = { raw: null, legacy: null, out: null }; render();
    if (S.mode === "local") store("bp.plan", legacy); else queueWrite(() => db.doc("plan/current").set(legacy));
  } });
};
const _designerS = designerSheet;
designerSheet = function (enter) {
  const el = _designerS(enter), name = el.querySelector("#dzName"); if (!name) return el;
  const warn = h("div", { class: "muted small", id: "dupName", style: "color:var(--warn)" });
  const check = () => { const t = name.value.trim(); warn.textContent = t && sortedPlans().some(p => p.name === t && p.id !== DZ.editId) ? "已經有同名的計劃，改一下比較不會混淆。" : ""; warn.hidden = !warn.textContent; };
  name.addEventListener("input", check); name.after(warn); check();
  return el;
};

/* ---------- 295: near the end of a comment ---------- */
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.tagName === "TEXTAREA" && t.maxLength > 0 && t.value.length >= t.maxLength - 20 && !t.dataset.warned) { t.dataset.warned = "1"; toast(`快到字數上限了（${t.maxLength} 字）`); }
});
NEWS.unshift("資料更安全：筆記很多也存得下；可以查看用量、匯出、清除；退出和刪除計劃可以復原");
