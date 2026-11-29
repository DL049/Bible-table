"use strict";
/* Round 19 — 小組同行: attendance, a monthly goal and weekly verse, sharing verses to the group,
   live hints, a reading partner, and small comforts in the comment thread. */

const extraOf = (p) => p.extra || {};
const joinedPlans = () => planOrder(sortedPlans().filter(p => isJoined(p.id) || S.mode === "local"));
function saveExtra(pid, patch) { const cur = allPlans()[pid]; if (cur) savePlanDoc({ ...cur, extra: { ...extraOf(cur), ...patch } }); }

/* ---------- 324, 325, 344: who is coming this week ---------- */
const nextMeeting = (p) => (p.meet ? addDays(S.today, (p.meet.wd - wday(S.today) + 7) % 7) : null);
const RSVP = [["yes", "會到"], ["maybe", "不確定"], ["no", "這次缺席"]];
const rsvpOf = (id, p) => { const r = objOr((S.notes[id] || {}).rsvp)[p.id]; return r && r.d === nextMeeting(p) ? r.a : null; };
function setRsvp(p, a) { const rsvp = { ...objOr((S.notes[S.meId] || {}).rsvp) }; rsvp[p.id] = { d: nextMeeting(p), a }; writeNotes(S.meId, { rsvp }); }
function rsvpBox(p) {
  const d = nextMeeting(p), mine = rsvpOf(S.meId, p), left = diffDays(S.today, d);
  const lists = RSVP.map(([k, label]) => { const who = membersOf(p.id).filter(id => rsvpOf(id, p) === k); return who.length ? `${label}：${who.map(nameOf).join("、")}` : ""; }).filter(Boolean);
  return h("div", { class: "rsvp", id: "rsvp-" + p.id },
    h("div", { class: "muted small", text: `下次聚會 ${fmtMDW(d)}${left ? `（${left} 天後）` : "（今天）"}` }),
    S.canWrite && isJoined(p.id) ? h("div", { class: "filters" }, ...RSVP.map(([k, label]) => h("button", { "data-a": k, "aria-pressed": String(mine === k), onclick: () => { setRsvp(p, k); if (SH.kind === "meeting") renderSheet(); }, text: label }))) : null,
    lists.length ? h("div", { class: "muted small", text: lists.join("　") }) : null);
}

/* ---------- 326, 327, 345: the group's goal, verse and agenda ---------- */
function monthChapters(p) {
  const month = S.today.slice(0, 7); let n = 0;
  for (const id of membersOf(p.id)) for (const [k, iso] of Object.entries(doneOf(p.id, id))) { const d = new Date(iso); if (!isNaN(d) && ymd(d).startsWith(month) && +k < p.days) n += dayFlat(p, +k).length; }
  return n;
}
function editGroup(p) {
  const x = extraOf(p);
  const verse = h("input", { type: "text", id: "gVerse", maxlength: "30", placeholder: "例如 腓4:13", value: x.verse || "", "aria-label": "本週金句出處" });
  const goal = h("input", { type: "number", id: "gGoal", min: "0", max: "20000", inputmode: "numeric", class: "numin", value: x.goal || "", placeholder: "例如 200", "aria-label": "本月章數目標" });
  const agenda = h("textarea", { class: "ta", id: "gAgenda", maxlength: "500", placeholder: "例如：1. 唱詩 2. 分享本週經文 3. 彼此代禱", style: "min-height:90px" }); agenda.value = x.agenda || "";
  const err = h("p", { class: "muted small", style: "margin:0;color:var(--warn)" });
  openDialog(h("h3", { text: "小組金句・目標・流程" }), h("label", { class: "f" }, "本週金句", verse), h("label", { class: "f" }, "本月一起讀幾章（0 或空白代表不設）", goal), h("label", { class: "f" }, "聚會流程", agenda), err,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "gSave", style: "flex:1", onclick: () => {
      const v = verse.value.trim().replace("：", ":").replace(/\s/g, "");
      if (v && !refOf(v)) { err.textContent = "看不懂這個出處，格式像 腓4:13"; return; }
      closeDialog(); saveExtra(p.id, { verse: v, goal: Math.max(0, parseInt(goal.value, 10) || 0), agenda: agenda.value.trim() }); toast("已更新");
    }, text: "儲存" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
function goalBar(p) {
  const goal = extraOf(p).goal; if (!goal) return null;
  const n = monthChapters(p);
  return h("div", { class: "goalbar" }, h("div", { class: "toprow small" }, h("span", { text: `本月一起讀 ${goal} 章` }), h("span", { class: "muted", text: n >= goal ? `達成！${n} 章` : `${n} / ${goal}` })), h("div", { class: "bar", style: "margin-top:6px" }, h("i", { style: `width:${Math.min(100, n / goal * 100)}%` })));
}
function groupVerse(p) {
  const r = extraOf(p).verse && refOf(extraOf(p).verse); if (!r) return null;
  return h("div", { class: "groupverse" }, h("div", { class: "eyebrow", text: "小組本週金句" }), h("div", { class: "votd-text", text: verseText(r) }), h("button", { class: "passage-ref", onclick: () => previewRef(extraOf(p).verse), text: refStr(r.bi, r.ci, r.vis) + " ›" }));
}
EXT.today.push((v, mine) => {
  for (const p of mine) {
    const verse = groupVerse(p);
    if (verse) { const votd = v.querySelector("#votd"), card = h("section", { class: "card", style: "gap:8px" }, verse); if (votd) votd.before(card); else v.append(card); }
    if (S.mode === "shared" && p.meet && isJoined(p.id) && diffDays(S.today, nextMeeting(p)) <= 3) {
      const card = h("section", { class: "card", style: "gap:8px;padding:14px 18px" }, h("div", { class: "eyebrow", text: p.name }), rsvpBox(p));
      const hero = [...v.querySelectorAll(".today")].pop(); if (hero) hero.after(card); else v.append(card);
    }
  }
});

/* ---------- 334, 340, 343: the plan page for a group ---------- */
const GROUP_MARKS = [100, 500, 1000, 2000, 5000, 10000];
function togetherChapters(p) { let n = 0; for (const id of membersOf(p.id)) for (const k of Object.keys(doneOf(p.id, id))) if (+k < p.days) n += dayFlat(p, +k).length; return n; }
function togetherMap(p) {
  const per = {};
  for (const id of membersOf(p.id)) for (const iso of Object.values(doneOf(p.id, id))) { const d = new Date(iso); if (!isNaN(d)) { const k = ymd(d); (per[k] = per[k] || new Set()).add(id); } }
  const total = Math.max(1, membersOf(p.id).length), days = range(0, 27).map(i => addDays(S.today, i - 27));
  return h("div", { class: "gmap", role: "img", "aria-label": `最近四週有 ${days.filter(d => per[d]).length} 天有人讀` }, ...days.map(d => { const n = per[d] ? per[d].size : 0, lv = n ? Math.ceil(n / total * 4) : 0; return h("i", { class: "heat-key l" + Math.min(4, lv), title: `${fmtMD(d)}：${n} 人` }); }));
}
EXT.planDetail.push((v, p) => {
  const card = v.querySelector("#groupTools"); if (!card) return;
  if (S.canWrite) card.querySelector(".row").append(h("button", { class: "btn sm", id: "groupEdit", onclick: () => editGroup(p), text: "金句・目標・流程" }));
  for (const el of [groupVerse(p), goalBar(p), S.mode === "shared" && p.meet ? rsvpBox(p) : null]) if (el) card.append(el);
  if (S.mode === "shared") {
    const st = planStatus(p), ids = membersOf(p.id);
    if (st.phase === "read" && ids.length) card.append(h("div", { class: "muted small", id: "todayCount", text: `今天 ${ids.filter(id => doneOf(p.id, id)[st.t]).length} / ${ids.length} 人讀完了` }));
    const n = togetherChapters(p), hit = GROUP_MARKS.filter(m => n >= m).pop(), next = GROUP_MARKS.find(m => n < m);
    if (ids.length > 1 && n) card.append(h("div", { class: "muted small", id: "together", text: `大家合起來讀了 ${n} 章` + (hit ? `，跨過了 ${hit} 章` : "") + (next ? `；距離 ${next} 章還有 ${next - n}。` : "。") }), h("div", { class: "muted small", text: "最近四週，每天有多少人讀：" }), togetherMap(p));
  }
});

/* ---------- 328: share a passage into a plan's thread ---------- */
function shareToGroup(bi, ci, vis) {
  const plans = joinedPlans().filter(p => planStatus(p).phase !== "before");
  if (!plans.length) return toast("先加入一個進行中的計劃");
  const quote = selText(bi, ci, vis);
  const note = h("textarea", { class: "ta", id: "shareNote", maxlength: "200", placeholder: "想說的話（可以留空）", style: "min-height:60px" });
  const pick = h("select", { id: "sharePlan", "aria-label": "分享到哪個計劃" }, ...plans.map(p => h("option", { value: p.id, text: p.name })));
  openDialog(h("h3", { text: "分享到小組" }), h("div", { class: "quote", text: quote }), plans.length > 1 ? pick : null, note,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "shareOk", style: "flex:1", onclick: () => {
      const p = allPlans()[plans.length > 1 ? pick.value : plans[0].id], st = planStatus(p);
      const day = st.phase === "read" ? st.t : Math.max(0, st.past - 1), dk = p.id + ":" + day;
      const text = (note.value.trim() ? note.value.trim() + "\n" : "") + quote;
      closeDialog(); clearSel(); addNote(p.id, day, text); S.drafts[dk] = ""; toast(`已分享到「${p.name}」第 ${day + 1} 天`);
    }, text: "分享" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
/* ---------- 329: someone to pray for today ---------- */
EXT.today.push((v) => {
  if (S.mode !== "shared") return;
  const list = allOpenPrayers().filter(x => x.author !== S.meId).sort((a, b) => a.id.localeCompare(b.id));
  if (!list.length) return;
  const pr = list[Math.floor(parseYmd(S.today) / 864e5) % list.length], done = whoMarked("prayed", pr.author, pr.id).includes(S.meId);
  const card = h("section", { class: "card", id: "prayFor", style: "gap:8px" }, h("div", { class: "eyebrow", text: `今天可以為 ${displayName(pr.author)} 禱告` }), h("div", { style: "line-height:1.8;white-space:pre-wrap", text: pr.text }),
    h("button", { class: "amen" + (done ? " on" : ""), style: "align-self:flex-start", disabled: !S.canWrite, onclick: () => toggleMark("prayed", pr.author, pr.id), text: done ? "已為此禱告 ✓" : "為此禱告" }));
  const votd = v.querySelector("#votd"); if (votd) votd.before(card); else v.append(card);
});

/* ---------- 330–332, 347: hints while the app is open ---------- */
const seenEvents = new Set();
let hintsArmed = false;
const eventKey = (e) => [e.kind, e.who, e.p.id, e.at].join("|");
function liveHints() {
  if (S.mode !== "shared" || !BIBLE || !S.gotMembers || !S.gotNotes) return;
  const events = activity(1);
  const joined = [];
  for (const id of Object.keys(S.members)) for (const [pid, v] of Object.entries((M(id) || { plans: {} }).plans)) if (allPlans()[pid]) joined.push({ kind: "join", who: id, p: allPlans()[pid], at: v.joinedAt });
  const fresh = [...events, ...joined].filter(e => !seenEvents.has(eventKey(e)));
  fresh.forEach(e => seenEvents.add(eventKey(e)));
  if (!hintsArmed) { hintsArmed = true; return; }
  const news = fresh.filter(e => e.who !== S.meId && isJoined(e.p.id) && (e.kind !== "join" || daysAgo(e.at) === 0));
  if (!news.length || store("bp.hints") === "off" || !$("dialog").hidden) return;
  const e = news[0], what = { done: "打卡了", msg: "留言了", prayer: "請大家代禱", answered: "的代禱蒙應允了", join: "加入了計劃" }[e.kind];
  toast(`${displayName(e.who)} ${what}・${e.p.name}` + (news.length > 1 ? `（還有 ${news.length - 1} 則）` : ""));
}
const _schedule = scheduleRender;
scheduleRender = function () { _schedule(); setTimeout(liveHints, 60); };
EXT.display.push((seg) => seg("朋友的即時提示", [["on", "開"], ["off", "關"]], () => (store("bp.hints") === "off" ? "off" : "on"), (k) => store("bp.hints", k)));

/* ---------- 335: a reading partner ---------- */
const partner = () => { const id = store("bp.partner"); return id && S.members[id] && id !== S.meId ? id : null; };
const _friend = openFriend;
openFriend = function (id) {
  _friend(id);
  if (id === S.meId || S.mode !== "shared") return;
  const row = $("dialog").querySelector(".dialog").lastElementChild, on = partner() === id;
  row.before(h("button", { class: "btn" + (on ? " done" : ""), id: "partnerBtn", onclick: () => { store("bp.partner", on ? null : id); closeDialog(); render(); toast(on ? "已取消讀經夥伴" : `「今天」會顯示 ${displayName(id)} 的進度`); }, text: on ? "取消讀經夥伴" : "設為讀經夥伴" }));
};
EXT.today.push((v) => {
  const id = partner(); if (!id) return;
  const rows = joinedPlans().filter(p => isJoined(p.id, id)).map(p => { const s = stats(p, id), mine = stats(p); return h("div", { class: "toprow small" }, h("span", { text: p.name }), h("span", { class: "muted", text: (s.st.phase === "read" ? (s.todayDone ? "今天讀了 ✓" : "今天還沒") : `${s.pct}%`) + (s.st.phase === "read" && mine.todayDone && !s.todayDone ? "，邀他一起" : "") })); });
  if (!rows.length) return;
  const card = h("section", { class: "card", id: "partnerCard", style: "gap:10px" }, h("div", { class: "toprow" }, h("span", { class: "row", style: "gap:8px;align-items:center" }, avatar(id, 28), h("span", { text: "讀經夥伴・" + displayName(id) })), cheerBtn(id)), ...rows);
  const votd = v.querySelector("#votd"); if (votd) votd.before(card); else v.append(card);
});

/* ---------- 333, 346: a picture and a text of the group's week ---------- */
function weekCard(p) {
  const w = weekOf(p), ids = membersOf(p.id), from = w.from;
  let checks = 0, chapters = 0; const people = new Set();
  for (const id of ids) for (const [k, iso] of Object.entries(doneOf(p.id, id))) { const d = new Date(iso); if (!isNaN(d) && ymd(d) >= from && +k < p.days) { checks++; people.add(id); chapters += dayFlat(p, +k).length; } }
  const canvas = document.createElement("canvas"), W = 1080, H = 1350, P = 110, st = CARD_STYLES[store("bp.cardStyle")] || CARD_STYLES.paper;
  const img = h("img", { alt: `${p.name}本週回顧圖卡`, style: "width:100%;border-radius:14px;display:block;aspect-ratio:4/5;background:var(--accent-soft)" });
  const draw = async () => {
    try { await document.fonts.load('80px "LXGW WenKai TC"', p.name + "本週一起讀章次打卡人同聖經"); } catch {}
    canvas.width = W; canvas.height = H; const x = canvas.getContext("2d"), g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, st.bg[0]); g.addColorStop(1, st.bg[1]);
    x.fillStyle = g; x.fillRect(0, 0, W, H); x.textBaseline = "top";
    x.fillStyle = st.soft; x.font = '400 36px "LXGW WenKai TC", serif'; x.fillText(`本週回顧　${fmtMD(from)}–${fmtMD(S.today)}`, P, P);
    x.fillStyle = st.ink; x.font = '400 68px "LXGW WenKai TC", serif'; wrapLines(x, p.name, W - P * 2).slice(0, 2).forEach((l, i) => x.fillText(l, P, P + 70 + i * 88));
    let y = 480;
    for (const [n, label] of [[chapters, "章，一起讀的"], [checks, "次打卡"], [people.size, "人參與"]]) { x.fillStyle = st.accent; x.font = '300 170px "Cormorant Garamond", Georgia, serif'; x.fillText(String(n), P, y); const wd = x.measureText(String(n)).width; x.fillStyle = st.ink; x.font = '400 46px "LXGW WenKai TC", serif'; x.fillText(label, P + wd + 30, y + 90); y += 220; }
    x.fillStyle = st.soft; x.font = '400 30px "LXGW WenKai TC", serif'; x.fillText("同讀聖經", P, H - P - 30);
    try { img.src = canvas.toDataURL("image/png"); } catch {}
  };
  openDialog(h("h3", { text: "本週回顧圖卡" }), img, h("p", { class: "muted small", style: "margin:0", text: "只放合計數字，不含名字和留言。長按圖片就能分享。" }), h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "完成" })));
  addSaveButton(`本週回顧-${S.today}.png`);
  draw();
}
const _meeting = EXT.pages.meeting.build;
EXT.pages.meeting.build = function (body, a) {
  _meeting.call(this, body, a);
  const p = allPlans()[a.pid]; if (!p) return;
  const first = body.querySelector(".gh");
  if (S.mode === "shared" && p.meet && first) first.before(rsvpBox(p));
  const agenda = extraOf(p).agenda;
  if (agenda && first) first.before(h("div", { class: "intro", style: "margin:0;white-space:pre-wrap", id: "agenda", text: agenda }));
  const verse = groupVerse(p); if (verse && first) first.before(verse);
  body.append(h("button", { class: "btn", id: "weekCardBtn", onclick: () => weekCard(p), text: "做成本週回顧圖卡" }));
};

/* ---------- 336–338: the comment thread ---------- */
const _threadG = threadCard;
threadCard = function (p, d, opts) {
  const box = _threadG(p, d, opts), msgs = box.querySelector(".msgs"), rows = [...msgs.querySelectorAll(":scope > .msg")];
  if (rows.length > 1) {
    const newest = store("bp.newestFirst");
    if (newest) msgs.append(...rows.reverse());
    box.querySelector(".head").append(h("button", { class: "del", id: "msgOrder", onclick: () => { store("bp.newestFirst", !newest); rerenderAll(); }, text: newest ? "新的在上" : "舊的在上" }));
  }
  for (const row of rows) {
    const txt = row.querySelector(".txt"), acts = row.querySelector(".amen-row"); if (!txt || !acts) continue;
    const full = txt.textContent;
    acts.querySelector(".amen").after(h("button", { class: "amen copy-msg", onclick: () => copyText(full, "已複製留言"), text: "複製" }));
    if (full.length > 180) { txt.classList.add("clamp"); acts.before(h("button", { class: "del", style: "padding:2px 0;margin:0", onclick: (e) => { const on = txt.classList.toggle("clamp"); e.currentTarget.textContent = on ? "展開全文" : "收起"; }, text: "展開全文" })); }
  }
  return box;
};

/* ---------- 339: keep a verse you meet in someone's words ---------- */
const _preview = previewRef;
previewRef = function (text) {
  _preview(text);
  const r = refOf(text.replace(/\s/g, "").replace("：", ":").replace("–", "-")); if (!r || $("dialog").hidden) return;
  const row = $("dialog").querySelector(".dialog").lastElementChild;
  row.before(h("div", { class: "row", style: "gap:8px" },
    h("button", { class: "btn sm", id: "refHl", onclick: () => { for (const v of r.vis) MARKS.hl[mk(r.bi, r.ci, v)] = "y"; closeDialog(); saveMarks(); toast("已畫上重點"); }, text: "畫重點" }),
    h("button", { class: "btn sm", onclick: () => { closeDialog(); addMemory(r); }, text: "加入背經" }),
    h("button", { class: "btn sm", onclick: () => { closeDialog(); openCard(r.bi, r.ci, r.vis); }, text: "圖卡" })));
};

/* ---------- 342, 348: invitation with today's reading; thank-you for a cheer ---------- */
const _invite = inviteText;
inviteText = function () {
  const p = joinedPlans().find(x => planStatus(x).phase === "read");
  return _invite() + (p ? `\n\n我們現在讀到「${p.name}」第 ${planStatus(p).t + 1} 天：${refLabel(dayFlat(p, planStatus(p).t))}` : "");
};
const _responses = openResponses;
openResponses = function (list) {
  _responses(list);
  const cheers = [...new Set(list.filter(r => r.kind === "cheer").map(r => r.who))].filter(id => !cheeredToday(id));
  if (cheers.length && S.canWrite) $("dialog").querySelector(".dialog").lastElementChild.prepend(h("button", { class: "btn", id: "thankCheer", onclick: (e) => { for (const id of cheers) cheer(id); e.currentTarget.disabled = true; toast("也為他加油了"); }, text: "回個加油 ♡" }));
};
NEWS.unshift("小組：聚會出席回覆、每月目標、本週金句、聚會流程、即時提示、讀經夥伴、本週回顧圖卡；經文可以直接分享給小組");
