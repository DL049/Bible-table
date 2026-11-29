"use strict";
/* How the Today page is arranged. The core draws the cards and feature files add theirs through EXT.today;
   everything about order, grouping and folding happens here, once. Loaded after the feature files. */

/* ---------- the card for each plan ---------- */
const openHero = new Set();
const readToday = (c) => { const v = MARKS.rd[ck(c.bi, c.ci)]; if (!v) return false; const d = new Date(v); return !isNaN(d) && ymd(d) === S.today; };

// with several plans, the ones already finished for today shrink to one line
function compactCard(p) {
  return h("button", { class: "card plan-card compact", onclick: () => { openHero.add(p.id); render(); } },
    h("div", { class: "toprow" }, h("span", {}, h("i", { class: "tdot tone-" + p.tone }), p.name), h("span", { class: "muted small", text: "今天已完成 ✓" })));
}
// today's chapters as chips, with what is left
function addChapterChips(card, p, st) {
  const list = dayFlat(p, st.t); if (list.length < 2 || list.length > 12) return;
  const left = list.filter(c => !readToday(c));
  const chips = h("div", { class: "quick daychips" }, ...list.map((c, i) => h("button", { class: readToday(c) ? "done" : "", onclick: () => openReader(p.id, st.t, i), "aria-label": `${BIBLE.books[c.bi].name} ${c.ci + 1}${readToday(c) ? "，已讀" : ""}`, text: `${readToday(c) ? "✓ " : ""}${BIBLE.books[c.bi].abbr} ${c.ci + 1}` })));
  card.querySelector(".hero-top").after(chips);
  if (left.length && left.length < list.length) chips.append(h("span", { class: "muted small", style: "align-self:center", text: `還剩 ${left.length} 章・約 ${readMinutes(left)} 分` }));
}
const baseHeroCard = heroCard;
heroCard = function (p) {
  const st = planStatus(p), finished = st.phase === "read" && !!doneOf(p.id)[st.t];
  const joinedCount = sortedPlans().filter(x => isJoined(x.id) || S.mode === "local").length;
  if (joinedCount > 2 && finished && !openHero.has(p.id)) return compactCard(p);
  const card = baseHeroCard(p);
  if (st.phase === "read" && !finished) addChapterChips(card, p, st);
  return card;
};

/* ---------- the page ---------- */
const subcard = (from, id) => { const d = h("div", { class: "subcard", id: id || from.id || null }); d.append(...from.childNodes); from.remove(); return d; };
const cardsOf = (v) => [...v.querySelectorAll(":scope > .card")];
const continueCard = (v) => cardsOf(v).find(el => el.classList.contains("plan-card") && el.firstElementChild && el.firstElementChild.textContent === "自由讀經");
const heroesOf = (v) => [...v.children].filter(el => el.classList.contains("today") || el.classList.contains("compact") || el.classList.contains("thread") || el.querySelector(":scope > .threadbtn"));

// "continue reading" sits right under today's plans
function placeContinueCard(v) {
  const cont = continueCard(v), last = heroesOf(v).pop();
  if (cont && last) last.after(cont);
}

// people, meeting, prayer and reading partner share one card
function groupPeopleCards(v) {
  const faces = cardsOf(v).find(el => el.querySelector(":scope > .faces"));
  if (faces) faces.firstElementChild.after(h("button", { class: "btn ghost sm", id: "toFriends", style: "align-self:flex-end;margin:-30px 0 -6px;min-height:26px;padding:0", onclick: () => switchTab("friends"), text: "看大家 ›" }));
  const parts = [faces, ...cardsOf(v).filter(el => el.querySelector(":scope > .rsvp")), v.querySelector(":scope > #prayFor"), v.querySelector(":scope > #partnerCard")].filter(Boolean);
  if (parts.length < 2) return;
  const box = h("section", { class: "card", id: "togetherCard", style: "gap:0" });
  parts[0].before(box);
  for (const el of parts) box.append(subcard(el));
}

// the group's weekly verse sits behind a switch on the daily verse
function mergeVerseCards(v) {
  const votd = v.querySelector(":scope > #votd"), group = cardsOf(v).find(el => el.querySelector(":scope > .groupverse"));
  if (!votd || !group) return;
  const day = h("div", { class: "pane", style: "gap:12px" }); day.append(...votd.childNodes);
  const grp = subcard(group, "groupVerseCard"); grp.className = "pane";
  let cur = store("bp.verseTab") === "group" ? "group" : "day";
  const seg = h("div", { class: "seg", id: "verseSeg" }, ...[["day", "今日經文"], ["group", "小組金句"]].map(([k, label]) => h("button", { "data-k": k, onclick: () => { cur = k; store("bp.verseTab", k); show(); }, text: label })));
  const show = () => { day.hidden = cur !== "day"; grp.hidden = cur !== "group"; for (const b of seg.children) b.setAttribute("aria-pressed", String(b.dataset.k === cur)); };
  votd.append(seg, day, grp); show();
}

// the weekly goal is a line on the "continue reading" card
function mergeWeekGoal(v) {
  const card = v.querySelector(":scope > #weekGoal"), cont = continueCard(v);
  if (!card || !cont) return;
  const n = weekRead(), goal = +store("bp.goal");
  cont.append(h("div", { id: "weekGoal", style: "width:100%" }, h("div", { class: "muted small", text: n >= goal ? `本週目標達成（${n} 章）` : `本週目標 ${n} / ${goal} 章` }), h("div", { class: "bar", style: "margin-top:6px" }, h("i", { style: `width:${Math.min(100, n / goal * 100)}%` }))));
  card.remove();
}

/* nothing joined yet? start with one tap */
const STARTERS = ["gos30", "john21", "ps30", "nt90"];
function starterChips() {
  return h("div", { class: "quick starters" }, ...STARTERS.map(k => TEMPLATES.find(t => t.key === k)).filter(Boolean).map(t => h("button", { "data-k": t.key, disabled: !S.canWrite, onclick: () => {
    openDesigner(); Object.assign(DZ, t.make(), { tpl: t.key, overrides: {} }); renderSheet();
  }, text: t.name })));
}
function offerStarters(v) {
  const cta = !sortedPlans().length && v.querySelector("#newPlanCta");
  if (cta) cta.closest(".card").append(h("div", { class: "muted small", text: "或直接從這裡挑一個：" }), starterChips());
}

/* reminders: at most one urgent one above today's reading, the rest folded under it */
const NUDGE_RANK = ["responses", "feastDay", "memDue", "nightPsalm"];
const nudgeRank = (el) => (el.id === "fullNudge" ? -2 : el.classList.contains("notice") ? -1 : NUDGE_RANK.includes(el.id) ? NUDGE_RANK.indexOf(el.id) : 10);
const isUrgent = (el) => el.classList.contains("notice") || el.id === "responses" || el.id === "fullNudge";
function foldableNotice(el) {
  if (el.textContent.length <= 60) return;
  el.classList.add("fold"); el.setAttribute("role", "button"); el.tabIndex = 0;
  el.addEventListener("click", () => el.classList.toggle("fold"));
}
// a seasonal suggestion is a reminder too, not a whole card
function seasonalAsNudge(v) {
  const card = v.querySelector(":scope > #advent"); if (!card) return null;
  card.className = "nudge advent";
  const eyebrow = card.querySelector(".eyebrow"); if (eyebrow) eyebrow.remove();
  card.remove();
  return card;
}
function placeReminders(v) {
  const list = [...v.querySelectorAll(":scope > .nudge")].sort((a, b) => nudgeRank(a) - nudgeRank(b));
  const seasonal = seasonalAsNudge(v); if (seasonal) list.push(seasonal);
  for (const el of list) { el.remove(); if (el.classList.contains("notice")) foldableNotice(el); }
  const top = list.find(isUrgent);
  // someone with no plan yet has nothing to be reminded of
  const rest = sortedPlans().length ? list.filter(el => el !== top) : [];
  const anchor = v.querySelector(":scope > .today, :scope > .compact, :scope > .card");
  if (top) { if (anchor) anchor.before(top); else v.prepend(top); }
  if (!rest.length) return;
  const box = h("details", { class: "after", id: "reminders", open: !!S.remindersOpen }, h("summary", { text: `提醒（${rest.length}）` }), h("div", { class: "nudges" }, ...rest));
  box.addEventListener("toggle", () => { S.remindersOpen = box.open; });
  const last = heroesOf(v).pop() || anchor;
  if (last) last.after(box); else v.append(box);
}

// the local-mode explanation is not worth the top of the screen
function quietLocalBanner(v) {
  const banner = [...v.querySelectorAll(":scope > .banner")].find(b => b.textContent.startsWith("本機模式"));
  if (!banner) return;
  banner.className = "muted small"; banner.style.textAlign = "center"; banner.textContent = "本機模式：資料只存在這台裝置";
  v.append(banner);
}

const baseViewToday = viewToday;
viewToday = function (v) {
  baseViewToday(v);
  placeContinueCard(v);
  groupPeopleCards(v);
  mergeVerseCards(v);
  mergeWeekGoal(v);
  offerStarters(v);
  placeReminders(v);
  quietLocalBanner(v);
};
