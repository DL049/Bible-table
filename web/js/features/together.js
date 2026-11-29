"use strict";
/* Round 11 — 一起讀: activity, encouragement, group notice and meeting, care list, prayer follow-ups,
   plan shifting, seasonal templates, weekly goal, milestones and Today layout. */

const nameOf = (id) => (id === S.meId ? "你" : displayName(id));
const daysAgo = (iso) => { const d = new Date(iso); return isNaN(d) ? 999 : diffDays(ymd(d), S.today); };

/* ---------- 124: what happened lately ---------- */
function activity(limitDays = 7) {
  const out = [], plans = allPlans();
  for (const id of Object.keys(S.members)) for (const [pid, v] of Object.entries((M(id) || { plans: {} }).plans)) {
    const p = plans[pid]; if (!p) continue;
    // several days marked at once read as one line
    const byDay = new Map();
    for (const [k, iso] of Object.entries(v.done)) {
      if (typeof iso !== "string" || +k >= p.days || daysAgo(iso) > limitDays) continue;
      const day = ymd(new Date(iso)), g = byDay.get(day) || { at: "", ds: [] };
      g.ds.push(+k); if (iso > g.at) g.at = iso; byDay.set(day, g);
    }
    for (const g of byDay.values()) out.push({ at: g.at, who: id, p, kind: "done", text: g.ds.length > 1 ? `讀完了 ${g.ds.length} 天的進度` : `讀完了第 ${g.ds[0] + 1} 天`, day: Math.max(...g.ds) });
  }
  for (const [id, doc] of Object.entries(S.notes)) {
    for (const m of Object.values(objOr(doc && doc.msgs))) if (m && plans[m.planId] && typeof m.text === "string" && daysAgo(m.at) <= limitDays)
      out.push({ at: m.at, who: id, p: plans[m.planId], kind: "msg", text: m.text, day: m.day });
    for (const pr of Object.values(objOr(doc && doc.prayers))) if (pr && plans[pr.planId] && typeof pr.text === "string") {
      if (daysAgo(pr.at) <= limitDays) out.push({ at: pr.at, who: id, p: plans[pr.planId], kind: "prayer", text: pr.text });
      if (pr.answered && typeof pr.answered === "string" && daysAgo(pr.answered) <= limitDays) out.push({ at: pr.answered, who: id, p: plans[pr.planId], kind: "answered", text: pr.text });
    }
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function openPlanPage(p) { closeSheet(); S.tab = "plan"; S.detail = p.id; render(); window.scrollTo(0, 0); }
function activityRow(a) {
  const verb = { done: a.text, msg: "留言", prayer: "請大家代禱", answered: "的代禱蒙應允了" }[a.kind];
  return h("button", { class: "item", style: "align-items:flex-start", onclick: () => (a.kind === "msg" ? (closeSheet(), openReader(a.p.id, a.day, Math.max(0, dayFlat(a.p, a.day).length - 1))) : openPlanPage(a.p)) },
    avatar(a.who, 30), h("span", { class: "grow" },
      h("div", {}, h("b", { style: "font-weight:500", text: nameOf(a.who) }), " " + verb),
      a.kind !== "done" ? h("div", { class: "s clip", text: a.text }) : null,
      h("div", { class: "s", text: `${a.p.name}・${fmtTime(a.at)}` })));
}
EXT.pages.activity = {
  title: "最近動態",
  build(body) {
    const list = activity(14);
    if (!list.length) { body.append(h("p", { class: "hint", text: "這兩週還沒有動態。打個卡或留一句話，朋友就看得到了。" })); return; }
    body.append(h("div", { class: "list" }, ...list.slice(0, 80).map(activityRow)));
  },
};
EXT.friends.push((v) => {
  if (S.mode !== "shared") return;
  const list = activity(7).slice(0, 4);
  if (list.length) v.append(h("section", { class: "card", id: "activityCard", style: "gap:4px" },
    h("div", { class: "toprow" }, h("h3", { text: "最近動態" }), h("button", { class: "btn ghost sm", onclick: () => openPage("activity"), text: "全部 ›" })),
    h("div", { class: "list" }, ...list.map(activityRow))));
});

/* ---------- 125–127: responses to you, and encouragement ---------- */
function responsesToMe() {
  const mine = objOr((S.notes[S.meId] || {}).msgs), seen = store("bp.respSeen") || addDays(S.today, -3), out = [];
  for (const [uid, doc] of Object.entries(S.notes)) {
    if (uid === S.meId || !doc) continue;
    for (const [key, at] of Object.entries(objOr(doc.amen))) { const [a, id] = key.split(":"); if (a === S.meId && mine[id] && String(at) > seen) out.push({ who: uid, at, kind: "amen", m: mine[id] }); }
    for (const m of Object.values(objOr(doc.msgs))) if (m && m.re && m.re.a === S.meId && String(m.at) > seen) out.push({ who: uid, at: m.at, kind: "reply", m });
    const c = objOr(doc.cheers)[S.meId]; if (typeof c === "string" && c > seen) out.push({ who: uid, at: c, kind: "cheer" });
  }
  return out.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function openResponses(list) {
  const label = { amen: "對你的分享說阿們", reply: "回覆了你", cheer: "為你加油" };
  store("bp.respSeen", new Date().toISOString());
  openDialog(h("h3", { text: "給你的回應" }), h("div", { class: "list" }, ...list.slice(0, 30).map(r => {
    const p = r.m && allPlans()[r.m.planId];
    return h(p ? "button" : "div", { class: "item", style: "align-items:flex-start", onclick: p ? () => { closeDialog(); openReader(p.id, r.m.day, Math.max(0, dayFlat(p, r.m.day).length - 1)); } : null },
      avatar(r.who, 30), h("span", { class: "grow" }, h("div", {}, h("b", { style: "font-weight:500", text: displayName(r.who) }), " " + label[r.kind]),
        r.m ? h("div", { class: "s clip", text: r.m.text }) : null, h("div", { class: "s", text: fmtTime(r.at) })));
  })), h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => { closeDialog(); render(); }, text: "知道了" })));
}
EXT.today.push((v) => {
  if (S.mode !== "shared") return;
  const list = responsesToMe(); if (!list.length) return;
  const names = [...new Set(list.map(r => displayName(r.who)))];
  v.prepend(h("button", { class: "nudge nudge-btn", id: "responses", onclick: () => openResponses(list) }, h("b", { text: names.slice(0, 2).join("、") + (names.length > 2 ? ` 等 ${names.length} 人` : "") }), ` 回應了你（${list.length}）›`));
});
function cheer(id) {
  const m = { ...objOr((S.notes[S.meId] || {}).cheers) };
  m[id] = new Date().toISOString();
  writeNotes(S.meId, { cheers: m });
  toast(`已為 ${displayName(id)} 加油`);
}
const cheeredToday = (id) => { const c = objOr((S.notes[S.meId] || {}).cheers)[id]; return !!c && daysAgo(c) === 0; };
function cheerBtn(id) {
  if (id === S.meId || !S.canWrite) return null;
  const b = h("button", { class: "amen" + (cheeredToday(id) ? " on" : ""), onclick: (e) => { e.stopPropagation(); if (!cheeredToday(id)) { cheer(id); b.classList.add("on"); b.textContent = "今天已加油 ✓"; } }, text: cheeredToday(id) ? "今天已加油 ✓" : "為他加油" });
  b.textContent = cheeredToday(id) ? "今天已加油 ✓" : "加油 ♡";
  return b;
}
// 146: in a friend's profile, show how far apart you are in shared plans, and the cheer button
const _openFriend = openFriend;
openFriend = function (id) {
  _openFriend(id);
  const box = $("dialog").querySelector(".dialog"); if (!box || id === S.meId || S.mode !== "shared") return;
  const shared = sortedPlans().filter(p => isJoined(p.id, id) && isJoined(p.id));
  const lines = shared.map(p => { const a = stats(p).count, b = stats(p, id).count; return h("div", { class: "muted small", text: `${p.name}：你 ${a} 天・${displayName(id)} ${b} 天` }); });
  const row = box.lastElementChild;
  for (const l of lines) box.insertBefore(l, row);
  const c = cheerBtn(id); if (c) row.prepend(c);
};

/* ---------- 128, 129: notice and meeting time on a plan ---------- */
function editPlanNotice(p) {
  const ta = h("textarea", { class: "ta", id: "noticeIn", maxlength: "300", placeholder: "例如：這週六改到晚上 8 點；記得帶一節最有感動的經文。", style: "min-height:90px" });
  ta.value = p.notice || "";
  const wd = h("select", { id: "meetWd", "aria-label": "聚會星期" }, h("option", { value: "", text: "不設定" }), ...[0, 1, 2, 3, 4, 5, 6].map(d => h("option", { value: String(d), text: "週" + WD[d], selected: p.meet && p.meet.wd === d })));
  const time = h("input", { type: "text", id: "meetInfo", maxlength: "40", placeholder: "時間與地點，例如 晚上 8 點・Zoom", value: (p.meet && p.meet.info) || "" });
  openDialog(h("h3", { text: "公告與聚會時間" }), h("label", { class: "f" }, "公告（所有參加的人都看得到）", ta), h("label", { class: "f" }, "每週聚會", wd), time,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "noticeSave", style: "flex:1", onclick: () => {
      const cur = allPlans()[p.id]; if (!cur) return closeDialog();
      closeDialog();
      savePlanDoc({ ...cur, notice: ta.value.trim(), meet: wd.value === "" ? null : { wd: +wd.value, info: time.value.trim() } });
      toast("已更新");
    }, text: "儲存" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}
const meetText = (p) => (p.meet ? `每週${WD[p.meet.wd]}聚會${p.meet.info ? "・" + p.meet.info : ""}` : "");
EXT.today.push((v, mine) => {
  for (const p of [...mine].reverse()) {
    if (p.meet && p.meet.wd === wday(S.today)) v.prepend(h("button", { class: "nudge nudge-btn", onclick: () => openPage("meeting", { pid: p.id }) }, h("b", { text: "今天小組聚會" }), `・${p.name}${p.meet.info ? "・" + p.meet.info : ""} ›`));
    if (p.notice) v.prepend(h("div", { class: "nudge notice" }, h("b", { text: p.name + " 公告　" }), p.notice));
  }
});

/* ---------- 130, 131: meeting mode and weekly summary ---------- */
function weekOf(p) {
  const from = addDays(S.today, -6), dates = planDates(p);
  const days = dates.map((d, i) => ({ d, i })).filter(x => x.d >= from && x.d <= S.today);
  const chapters = days.flatMap(x => dayFlat(p, x.i));
  const msgs = [];
  for (const [a, doc] of Object.entries(S.notes)) for (const m of Object.values(objOr(doc && doc.msgs))) if (m && m.planId === p.id && typeof m.text === "string" && daysAgo(m.at) <= 6) msgs.push({ a, ...m });
  msgs.sort((x, y) => String(x.at).localeCompare(String(y.at)));
  const prayers = prayersOf(p.id).filter(x => !x.answered || daysAgo(x.answered) <= 6);
  return { from, days, chapters, msgs, prayers };
}
const DISCUSS = ["這週讀的經文裡，哪一節最抓住你？", "你看見神是怎樣的神？", "有沒有看不明白、想一起討論的地方？", "下週想怎麼活出一件事？", "有什麼需要大家為你禱告？"];
function weekText(p) {
  const w = weekOf(p), line = (x) => x.replace(/\s+/g, " ");
  const out = [`「${p.name}」本週回顧（${fmtMD(w.from)}–${fmtMD(S.today)}）`, "", "讀經：" + (w.chapters.length ? refLabel(w.chapters) : "本週沒有排進度")];
  if (w.msgs.length) out.push("", "大家的分享：", ...w.msgs.slice(-10).map(m => `・${displayName(m.a)}：${line(m.text).slice(0, 80)}`));
  if (w.prayers.length) out.push("", "代禱：", ...w.prayers.map(x => `・${displayName(x.author)}：${line(x.text)}${x.answered ? "（已蒙應允）" : ""}`));
  out.push("", "——同讀聖經");
  return out.join("\n");
}
EXT.pages.meeting = {
  title: "聚會模式",
  build(body, a) {
    const p = allPlans()[a.pid]; if (!p) { body.append(h("p", { class: "hint", text: "找不到這個計劃。" })); return; }
    const w = weekOf(p);
    body.append(h("h2", { style: "font-size:1.4rem", text: p.name }), p.meet ? h("div", { class: "muted small", text: meetText(p) }) : null);
    body.append(h("div", { class: "gh", text: "本週讀的經文" }));
    if (w.days.length) body.append(h("div", { class: "list" }, ...w.days.map(x => h("button", { class: "item", onclick: () => { closeSheet(); openReader(p.id, x.i, 0); } }, h("span", { class: "daynum", text: fmtMD(x.d) }), h("span", { class: "grow", text: dayLines(p, x.i).map(l => l.text).join("；") }), h("span", { class: "muted", text: "›" })))));
    else body.append(h("p", { class: "hint", text: "這一週沒有排讀經。" }));
    body.append(h("div", { class: "gh", text: "討論問題" }), h("ol", { class: "discuss" }, ...DISCUSS.map(q => h("li", { text: zh(q) }))));
    body.append(h("div", { class: "gh", text: `本週分享（${w.msgs.length}）` }));
    if (!w.msgs.length) body.append(h("p", { class: "hint", text: "這週還沒有人留言。" }));
    else body.append(h("div", { class: "msgs" }, ...w.msgs.map(m => h("div", { class: "msg" }, avatar(m.a, 28), h("div", { class: "grow" }, h("div", { class: "who" }, h("b", { text: nameOf(m.a) }), h("time", { text: `第 ${m.day + 1} 天` })), h("div", { class: "txt", text: m.text }))))));
    body.append(h("div", { class: "gh", text: `代禱事項（${w.prayers.length}）` }));
    if (w.prayers.length) body.append(h("div", { class: "msgs" }, ...w.prayers.map(x => h("div", { class: "msg" + (x.answered ? " answered" : "") }, avatar(x.author, 28), h("div", { class: "grow" }, h("div", { class: "who" }, h("b", { text: nameOf(x.author) }), x.answered ? h("span", { class: "chip", text: "已蒙應允" }) : null), h("div", { class: "txt", text: x.text }))))));
    body.append(h("button", { class: "btn primary", id: "copyWeek", onclick: () => copyText(weekText(p), "已複製本週摘要"), text: "複製本週摘要，貼到群組" }));
  },
};

/* ---------- 132, 133: group grid and who might need a word ---------- */
function groupGrid(p, ids) {
  const st = planStatus(p), upto = st.phase === "read" ? st.t + 1 : st.past, days = range(Math.max(0, upto - 14), upto - 1);
  if (!days.length) return null;
  const dates = planDates(p);
  return h("div", { class: "ggrid-wrap" }, h("table", { class: "ggrid" },
    h("thead", {}, h("tr", {}, h("th", {}), ...days.map(d => h("th", { text: +dates[d].slice(8) })))),
    h("tbody", {}, ...ids.map(id => { const done = doneOf(p.id, id); return h("tr", {}, h("th", { text: nameOf(id) }), ...days.map(d => h("td", { class: done[d] ? "on" : "", title: `第 ${d + 1} 天${done[d] ? "已讀" : "未讀"}` }, h("i", {})))); }))));
}
// quiet members: behind and silent for 3 days or more
function needCare(p, ids) {
  return ids.filter(id => {
    if (id === S.meId) return false;
    const s = stats(p, id); if (!s.behind) return false;
    const last = Object.values(doneOf(p.id, id)).filter(x => typeof x === "string").sort().pop() || M(id).plans[p.id].joinedAt;
    return daysAgo(last) >= 3;
  });
}
EXT.planDetail.push((v, p) => {
  const joined = isJoined(p.id) || S.mode === "local";
  const card = h("section", { class: "card", id: "groupTools", style: "gap:10px" }, h("h3", { text: "小組" }));
  if (p.notice) card.append(h("div", { class: "nudge notice", text: p.notice }));
  if (p.meet) card.append(h("div", { class: "muted small", text: meetText(p) }));
  card.append(h("div", { class: "row", style: "gap:8px" },
    h("button", { class: "btn sm", id: "meetingBtn", onclick: () => openPage("meeting", { pid: p.id }), text: "聚會模式" }),
    h("button", { class: "btn sm", id: "copyTodayRef", onclick: () => { const st = planStatus(p), d = st.phase === "read" ? st.t : st.next; if (d == null || d >= st.N) return toast("目前沒有要讀的進度"); copyText(`${p.name}・第 ${d + 1} 天（${fmtMDW(planDates(p)[d])}）\n今天讀：${refLabel(dayFlat(p, d))}（約 ${readMinutes(dayFlat(p, d))} 分鐘）`, "已複製今天的進度"); }, text: "複製今天讀什麼" }),
    S.canWrite ? h("button", { class: "btn sm", id: "noticeBtn", onclick: () => editPlanNotice(p), text: "公告・聚會時間" }) : null,
    S.canWrite && planStatus(p).phase !== "ended" ? h("button", { class: "btn sm", id: "shiftBtn", onclick: () => shiftDialog(p), text: "全組順延" }) : null));
  if (S.mode === "shared" && joined) {
    const ids = membersOf(p.id), grid = ids.length > 1 ? groupGrid(p, ids) : null;
    if (grid) card.append(h("div", { class: "muted small", text: "最近 14 個讀經日" }), grid);
    const care = needCare(p, ids);
    if (care.length) card.append(h("div", { class: "muted small", text: "好幾天沒看到了，也許可以問候一下：" }), ...care.slice(0, 6).map(id => h("div", { class: "toprow" }, h("span", { class: "row", style: "gap:8px;align-items:center" }, avatar(id, 26), displayName(id)), cheerBtn(id))));
  }
  const dayList = v.querySelector("#dayList");
  if (dayList) v.insertBefore(card, dayList); else v.append(card);
});

/* ---------- 137: push the whole plan back ---------- */
function upcomingSkips(p, n) {
  // the next n reading dates from today become rest dates, so everything after moves later
  const dates = planDates(p).filter(d => d >= S.today).slice(0, n);
  const missing = [];
  let d = dates.length ? addDays(dates[dates.length - 1], 1) : S.today;
  const rs = new Set(p.readDays), skip = new Set([...(p.skip || []), ...dates]);
  while (dates.length + missing.length < n) { if (rs.has(wday(d)) && !skip.has(d)) missing.push(d); d = addDays(d, 1); }
  return [...dates, ...missing];
}
function shiftDialog(p) {
  const out = h("p", { class: "muted small", style: "margin:0" });
  let n = 1;
  const show = () => {
    const skips = upcomingSkips(p, n), next = { ...p, skip: [...(p.skip || []), ...skips].sort() }, a = planDates(p), b = planDates(next);
    out.textContent = `${skips.map(fmtMDW).join("、")} 改為休息；結束日期從 ${fmtMD(a[a.length - 1])} 延到 ${fmtMD(b[b.length - 1])}。已打卡的紀錄不受影響。`;
  };
  const seg = h("div", { class: "seg" }, ...[1, 2, 3, 7].map(k => h("button", { "aria-pressed": String(k === n), onclick: (e) => { n = k; for (const b of seg.children) b.setAttribute("aria-pressed", String(b === e.currentTarget)); show(); }, text: `${k} 天` })));
  show();
  openDialog(h("h3", { text: "全組順延" }), h("p", { style: "margin:0", text: "大家一起喘口氣。這會改到每個參加者看到的進度。" }), seg, out,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "shiftOk", style: "flex:1", onclick: () => {
      const cur = allPlans()[p.id]; if (!cur) return closeDialog();
      const before = cur.skip || [];
      closeDialog();
      savePlanDoc({ ...cur, skip: [...new Set([...before, ...upcomingSkips(cur, n)])].sort() });
      toast(`已順延 ${n} 天`, { label: "復原", run: () => savePlanDoc({ ...allPlans()[p.id], skip: before }) });
    }, text: "順延" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
}

/* ---------- 134–136: prayer follow-ups, all requests in one place ---------- */
function addPrayerUpdate(pr) {
  const ta = h("textarea", { class: "ta", id: "prUp", maxlength: "200", placeholder: "後來怎麼樣了？", style: "min-height:80px" });
  openDialog(h("h3", { text: "代禱後續" }), h("div", { class: "quote", text: pr.text }), ta,
    h("div", { class: "row" }, h("button", { class: "btn primary", id: "prUpSave", style: "flex:1", onclick: () => {
      const t = ta.value.trim(); if (!t) return;
      const cur = objOr((S.notes[pr.author] || {}).prayers)[pr.id]; if (!cur) return closeDialog();
      closeDialog();
      updatePrayer(pr.author, pr.id, { updates: [...(Array.isArray(cur.updates) ? cur.updates : []), { text: t.slice(0, 200), at: new Date().toISOString() }].slice(-8) });
      if (SH.kind === "prayers") renderSheet();
      toast("已加上後續");
    }, text: "加上" }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  setTimeout(() => ta.focus(), 50);
}
const prayerUpdates = (pr) => (Array.isArray(pr.updates) ? pr.updates.filter(u => u && typeof u.text === "string").map(u => h("div", { class: "quote-re" }, h("b", { text: fmtTime(u.at) + "　" }), u.text)) : []);
const _prayerCard = prayerCard;
prayerCard = function (p) {
  const box = _prayerCard(p), list = prayersOf(p.id), rows = box.querySelectorAll(".msgs > .msg");
  list.forEach((pr, i) => {
    const row = rows[i]; if (!row) return;
    const acts = row.querySelector(".amen-row");
    for (const el of prayerUpdates(pr)) acts.before(el);
    if (pr.author === S.meId && S.canWrite) acts.append(h("button", { class: "amen", onclick: () => addPrayerUpdate(pr), text: "後續" }));
  });
  return box;
};
function allOpenPrayers() {
  return sortedPlans().filter(p => isJoined(p.id) || S.mode === "local").flatMap(p => prayersOf(p.id).filter(x => !x.answered).map(x => ({ ...x, p })));
}
EXT.pages.prayers = {
  title: "代禱清單",
  build(body) {
    const list = allOpenPrayers();
    if (!list.length) { body.append(h("p", { class: "hint", text: "目前沒有代禱中的事項。到計劃頁就能寫下需要。" })); return; }
    body.append(h("div", { class: "msgs" }, ...list.map(pr => {
      const who = whoMarked("prayed", pr.author, pr.id), me = who.includes(S.meId);
      return h("div", { class: "msg" }, avatar(pr.author), h("div", { class: "grow" },
        h("div", { class: "who" }, h("b", { text: nameOf(pr.author) }), h("time", { text: pr.p.name })),
        h("div", { class: "txt", text: pr.text }), ...prayerUpdates(pr),
        h("div", { class: "amen-row" }, h("button", { class: "amen" + (me ? " on" : ""), disabled: !S.canWrite, onclick: () => { toggleMark("prayed", pr.author, pr.id); renderSheet(); } }, me ? "已為此禱告" : "為此禱告", who.length ? h("b", { text: who.length }) : null),
          pr.author === S.meId && S.canWrite ? h("button", { class: "amen", onclick: () => addPrayerUpdate(pr), text: "後續" }) : null)));
    })));
    body.append(h("button", { class: "btn", id: "copyPrayers", onclick: () => copyText(["代禱事項（" + fmtMD(S.today) + "）", ...list.map(x => `・${displayName(x.author)}：${x.text}`)].join("\n"), "已複製代禱清單"), text: "複製代禱清單" }));
  },
};

/* ---------- 147, 148: search comments, keep a friend's words ---------- */
const _commentsSheet = commentsSheet;
commentsSheet = function (enter) {
  const el = _commentsSheet(enter), wrap = el.querySelector(".body .wrap");
  if (wrap && wrap.querySelector(".msg")) {
    const q = h("input", { type: "search", id: "cmtQ", placeholder: "搜尋留言或名字", "aria-label": "搜尋留言" });
    q.addEventListener("input", () => {
      const t = q.value.trim();
      for (const sec of wrap.querySelectorAll("section")) { let any = false; for (const m of sec.querySelectorAll(".msg")) { const hit = !t || m.textContent.includes(t); m.hidden = !hit; if (hit) any = true; } sec.hidden = !any; }
    });
    wrap.prepend(q);
    for (const m of wrap.querySelectorAll(".msg")) {
      const who = m.querySelector(".who b"), txt = m.querySelector(".txt");
      if (!who || !txt || who.textContent === "你") continue;
      who.parentElement.append(h("button", { class: "del", style: "margin-left:auto", onclick: () => keepWords(who.textContent, txt.textContent), text: "收藏" }));
    }
  }
  return el;
};
function keepWords(name, text) {
  if (Object.values(MARKS.pj).some(x => x && x.kept && x.text === text)) return toast("已經收藏過了");
  MARKS.pj[newId()] = { kept: name, text: text.slice(0, 500), at: new Date().toISOString() };
  saveMarks(); toast("已收藏，在禱告簿下面看得到");
}
const _journal = EXT.pages.journal.build;
EXT.pages.journal.build = function (body) {
  const kept = Object.entries(MARKS.pj).filter(([, x]) => x && x.kept);
  const all = MARKS.pj;
  MARKS.pj = Object.fromEntries(Object.entries(all).filter(([, x]) => !(x && x.kept)));
  try { _journal.call(this, body); } finally { MARKS.pj = all; }
  // buttons inside write to MARKS.pj when clicked, which is the full set again by then
  if (kept.length) body.append(h("div", { class: "gh", text: `收藏的分享（${kept.length}）` }), h("div", { class: "list" }, ...kept.map(([id, x]) => h("div", { class: "item", style: "align-items:flex-start" },
    h("div", { class: "grow" }, h("div", { style: "white-space:pre-wrap;line-height:1.7", text: x.text }), h("div", { class: "s", text: `${x.kept}・${fmtMD(ymd(new Date(x.at)))} 收藏` })),
    h("button", { class: "icon", "aria-label": "移除收藏", onclick: () => { delete MARKS.pj[id]; saveMarks(); } }, svg(ICON.close))))));
};

/* ---------- 138–141: seasonal and themed templates ---------- */
// one chapter per day, in the listed order (a "3-5" range stays on consecutive days)
function chapterItems(list) {
  return list.split(" ").map(s => { const m = s.match(/^(\D+)(\d+)(?:-(\d+))?$/); return { b: findBook(zh(m[1])), from: +m[2], to: +(m[3] || m[2]) }; });
}
const themed = (key, name, sub, list) => ({ key, name, sub, make: () => { const items = chapterItems(list); return { name, days: items.reduce((n, it) => n + it.to - it.from + 1, 0), tracks: [{ name: "讀經", items }] }; } });
TEMPLATES.push(
  themed("advent", "降臨期 25 天", "預備迎接聖誕", "賽7 賽9 賽11 賽40 賽42 賽49 賽52-53 賽60-61 彌5 瑪3-4 路1 太1 路2 太2 約1 腓2 西1 來1 加4 約壹4 啟21"),
  themed("passion", "受難週 8 天", "從榮入聖城到復活", "太21 可11 太23 太24 太26 約17 約19 約20"),
  themed("sermon", "登山寶訓 3 天", "太 5–7", "太5-7"),
  themed("john21", "約翰福音 21 天", "認識耶穌", "約1-21"),
  themed("love14", "認識福音 14 天", "給剛信主的朋友", "約1 約3 羅1 羅3 羅5 羅6 羅8 羅10 羅12 弗1-2 林前13 約壹4 腓4"),
);
// Advent starts on the 4th Sunday before Christmas: offer it on Today around that time
EXT.today.push((v) => {
  const md = S.today.slice(5);
  if (!(md >= "11-24" && md <= "12-05") || !S.canWrite) return;
  if (sortedPlans().some(p => p.name.includes("降臨")) || store("bp.adventDismiss") === S.today.slice(0, 4)) return;
  v.append(h("section", { class: "card", id: "advent", style: "gap:8px" }, h("div", { class: "eyebrow", text: "降臨期" }), h("div", { text: "聖誕快到了。和朋友一起用 25 天預備心迎接？" }),
    h("div", { class: "row" }, h("button", { class: "btn primary sm", onclick: () => { openDesigner(); Object.assign(DZ, TEMPLATES.find(t => t.key === "advent").make(), { tpl: "advent", startDate: S.today.slice(5) < "12-01" ? S.today.slice(0, 4) + "-12-01" : S.today, overrides: {} }); renderSheet(); }, text: "看看這個計劃" }),
      h("button", { class: "btn ghost sm", onclick: () => { store("bp.adventDismiss", S.today.slice(0, 4)); render(); }, text: "今年不用" }))));
});

/* ---------- 142: weekly chapter goal ---------- */
function weekRead() {
  const monday = addDays(S.today, -((wday(S.today) + 6) % 7));
  return Object.values(MARKS.rd).filter(v => { const d = new Date(v); if (isNaN(d)) return false; const k = ymd(d); return k >= monday && k <= S.today; }).length;
}
function setWeekGoal() {
  const cur = +store("bp.goal") || 0;
  const pick = (n) => { store("bp.goal", n); closeDialog(); render(); toast(n ? `每週目標：${n} 章` : "已關閉每週目標"); };
  openDialog(h("h3", { text: "每週讀經目標" }), h("p", { class: "muted small", style: "margin:0", text: "只在這台裝置上，給自己的小目標。重讀的章節要先在「本章資訊」按「今天又讀了一次」才會算。" }),
    h("div", { class: "quick" }, ...[3, 7, 14, 21, 35].map(n => h("button", { "aria-pressed": String(cur === n), onclick: () => pick(n), text: `${n} 章` })), h("button", { "aria-pressed": String(!cur), onclick: () => pick(0), text: "不設定" })),
    h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: closeDialog, text: "取消" })));
}
EXT.today.push((v) => {
  const goal = +store("bp.goal") || 0; if (!goal) return;
  const n = weekRead(), pct = Math.min(100, Math.round(n / goal * 100));
  const card = h("section", { class: "card", id: "weekGoal", style: "gap:8px" },
    h("div", { class: "toprow" }, h("div", { class: "eyebrow", text: "本週目標" }), h("button", { class: "btn ghost sm", style: "min-height:26px;padding:0", onclick: setWeekGoal, text: "調整" })),
    h("div", { text: n >= goal ? `達成了！這週讀了 ${n} 章。` : `${n} / ${goal} 章，還差 ${goal - n} 章。` }), h("div", { class: "bar" }, h("i", { style: `width:${pct}%` })));
  const box = v.querySelector("#toolbox"); if (box) v.insertBefore(card, box); else v.append(card);
});

/* ---------- 143, 144: finishing a book, and milestones ---------- */
const bookDone = () => range(0, 65).filter(b => readCount(b) === nCh(b));
const _setRead = setRead;
setRead = function (list, value) {
  const before = value && BIBLE ? new Set(bookDone()) : null;
  _setRead(list, value);
  if (!before) return;
  const fresh = bookDone().filter(b => !before.has(b));
  // marking many books at once (catching up the record) stays quiet
  if (fresh.length === 1 && list.length <= 12) setTimeout(() => { if ($("dialog").hidden) celebrateBook(fresh[0]); }, 500);
};
function celebrateBook(b) {
  openDialog(h("div", { class: "celebrate" }, h("div", { class: "eyebrow", text: "讀完一卷" }), h("h2", { text: BIBLE.books[b].name }), h("p", { class: "muted", style: "margin:0", text: `全卷 ${nCh(b)} ${unitOf(b)}。整本聖經 66 卷，你讀完了 ${bookDone().length} 卷。` })),
    h("div", { class: "row" }, h("button", { class: "btn", style: "flex:1", onclick: () => { closeDialog(); openPage("milestones"); }, text: "看里程碑" }), h("button", { class: "btn primary", style: "flex:1", onclick: closeDialog, text: "感謝主" })));
}
function milestones() {
  const total = readTotal(), done = new Set(bookDone()), all = (a, b) => range(a, b).every(x => done.has(x));
  const count = (a, b) => range(a, b).filter(x => done.has(x)).length;
  return [
    ["起步", "讀完第一章", total, 1], ["十章", "讀了 10 章", total, 10], ["百章", "讀了 100 章", total, 100], ["五百章", "讀了 500 章", total, 500],
    ["第一卷", "讀完任何一卷", done.size, 1], ["四福音", "太、可、路、約", count(39, 42), 4], ["摩西五經", "創世記到申命記", count(0, 4), 5], ["智慧書", "約伯記到雅歌", count(17, 21), 5],
    ["詩篇", "150 篇", readCount(18), 150], ["保羅書信", "羅馬書到腓利門書", count(44, 56), 13], ["先知書", "以賽亞到瑪拉基", count(22, 38), 17],
    ["新約", "27 卷", count(39, 65), 27], ["舊約", "39 卷", count(0, 38), 39], ["全本聖經", "1189 章", total, 1189],
    ["七天", "連續讀經 7 天", readingStreak(), 7], ["三十天", "連續讀經 30 天", readingStreak(), 30],
  ].map(([name, sub, have, need]) => ({ name, sub, have: Math.min(have, need), need, got: have >= need }));
}
EXT.pages.milestones = {
  title: "里程碑",
  build(body) {
    const list = milestones();
    body.append(h("p", { class: "muted small", style: "margin:0", text: `達成 ${list.filter(x => x.got).length} / ${list.length}。不是比賽，只是記念走過的路。` }),
      h("div", { class: "list" }, ...list.map(m => h("div", { class: "item" }, h("span", { class: "dot " + (m.got ? "on" : ""), text: m.got ? "✓" : "" }), h("div", { class: "grow" }, h("div", { class: "t", text: m.name }), h("div", { class: "s", text: m.sub }), m.got ? null : h("div", { class: "bar", style: "margin-top:6px" }, h("i", { style: `width:${m.have / m.need * 100}%` }))), h("span", { class: "s", text: m.got ? "" : `${m.have}/${m.need}` })))));
  },
};

/* ---------- 145: choose what Today shows ---------- */
const TODAY_CARDS = [["votd", "今日經文"], ["lookback", "回顧重點"], ["toolbox", "靈修工具"]];
function todayLayout() {
  const hidden = new Set(store("bp.hideCards") || []);
  openDialog(h("h3", { text: "今天頁要顯示什麼" }),
    ...TODAY_CARDS.map(([id, label]) => { const sw = h("button", { class: "switch", role: "switch", "aria-checked": String(!hidden.has(id)), onclick: () => { hidden.has(id) ? hidden.delete(id) : hidden.add(id); sw.setAttribute("aria-checked", String(!hidden.has(id))); store("bp.hideCards", [...hidden]); } }, h("span", { text: label }), h("i")); return sw; }),
    h("button", { class: "btn", onclick: () => { closeDialog(); setWeekGoal(); }, text: "設定每週讀經目標" }),
    h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => { closeDialog(); render(); }, text: "完成" })));
}
TOOLS.push(["代禱清單", () => openPage("prayers"), "所有代禱中的事"], ["里程碑", () => openPage("milestones"), "記念走過的路"]);
EXT.today.push((v) => {
  for (const id of store("bp.hideCards") || []) { const el = v.querySelector("#" + id); if (el) el.remove(); }
  v.append(h("button", { class: "btn ghost sm", id: "layoutBtn", style: "align-self:center", onclick: todayLayout, text: "自訂今天頁" }));
});
