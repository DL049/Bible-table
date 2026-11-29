"use strict";
/* How the plan page is arranged: a header card and four parts (進度 / 小組 / 代禱 / 更多).
   The core draws the cards and feature files add theirs through EXT.planDetail; order is decided here, once. */

const planTabOf = new Map();   // which part of each plan was last open
const PLAN_TABS = [["progress", "進度"], ["group", "小組"], ["pray", "代禱"], ["more", "更多"]];
const headingOf = (el) => { const h3 = el.querySelector(":scope > h3"); return h3 ? h3.textContent : ""; };
const isRisky = (button) => button.textContent === "刪除計劃" || button.textContent === "退出";

// deal the cards the core drew into the four parts
function sortIntoPanes(cards, panes) {
  for (const el of cards) {
    if (el.id === "dayList" || el.querySelector(":scope > .cal")) panes.progress.append(el);
    else if (el.id === "groupTools" || headingOf(el).startsWith("參加的人")) panes.group.append(el);
    else if (el.classList.contains("thread")) panes.pray.append(el);
    else panes.more.append(el);
  }
}
// the row of buttons on the header becomes a plain list under 更多; joining stays up front
function moveActions(head, pane) {
  const actions = head.querySelector(":scope > .row"); if (!actions) return;
  const buttons = [...actions.children], join = buttons.find(b => b.classList.contains("primary"));
  const asRows = (list, cls) => h("section", { class: "card " + cls, style: "gap:0;padding-block:6px" }, ...list.map(b => { b.className = "menurow" + (isRisky(b) ? " warn" : ""); b.removeAttribute("style"); return b; }));
  const rest = buttons.filter(b => b !== join), risky = rest.filter(isRisky);
  pane.prepend(asRows(rest.filter(b => !isRisky(b)), "menu"));
  if (risky.length) pane.append(asRows(risky, "menu danger-zone"));
  if (join) actions.replaceChildren(join); else actions.remove();
}
function addProgressExtras(p, panes) {
  const catchUp = catchUpCard(p), chart = progressChart(p);
  if (catchUp) panes.progress.prepend(catchUp);
  if (chart) { const days = panes.progress.querySelector("#dayList"); if (days) days.before(chart); else panes.progress.append(chart); }
  const menu = panes.more.querySelector(".menu");
  if (menu && S.canWrite) menu.append(h("button", { class: "menurow", id: "clearChecks", onclick: () => clearMyChecks(p), text: "清除我的打卡（重新讀一遍）" }));
}
// say how many others are reading before a plan is deleted
function countOthersOnDelete(head, p) {
  const confirm = head.querySelector(".confirm");
  if (!confirm || S.confirm !== "del:" + p.id || S.mode !== "shared") return;
  const others = membersOf(p.id).filter(id => id !== S.meId).length;
  if (others) confirm.firstElementChild.textContent += `（另外有 ${others} 人正在讀。）`;
}
function addMemberSort(pane, p) {
  const card = [...pane.querySelectorAll(".card")].find(el => headingOf(el).startsWith("參加的人"));
  const list = card && card.querySelector(".list"); if (!list || list.children.length < 3) return;
  const sel = h("select", { id: "memberSort", "aria-label": "成員排序" }, ...[["done", "照進度"], ["name", "照名字"], ["today", "今天還沒讀的在前"]].map(([k, t]) => h("option", { value: k, text: t, selected: (store("bp.memberSort") || "done") === k })));
  const apply = () => {
    const mode = sel.value, st = planStatus(p);
    const rows = [...list.children].map(el => ({ el, name: el.querySelector(".t").textContent, pct: parseInt(el.lastElementChild.textContent, 10) || 0 }));
    const idOf = (name) => membersOf(p.id).find(id => name === displayName(id) + (id === S.meId ? "（你）" : ""));
    rows.sort((a, b) => (mode === "name" ? a.name.localeCompare(b.name, "zh-Hant") : mode === "today" && st.phase === "read" ? !!doneOf(p.id, idOf(a.name))[st.t] - !!doneOf(p.id, idOf(b.name))[st.t] : b.pct - a.pct));
    list.append(...rows.map(r => r.el));
  };
  sel.addEventListener("change", () => { store("bp.memberSort", sel.value); apply(); });
  list.before(sel); apply();
}

const basePlanDetail = viewPlanDetail;
viewPlanDetail = function (v, p) {
  const before = v.children.length;
  basePlanDetail(v, p);
  const [back, head, ...cards] = [...v.children].slice(before);
  if (!head) return;
  const joined = isJoined(p.id) || S.mode === "local";
  const panes = Object.fromEntries(PLAN_TABS.map(([k]) => [k, h("div", { class: "pane" })]));
  sortIntoPanes(cards, panes);
  moveActions(head, panes.more);
  if (!joined) panes.progress.prepend(h("p", { class: "muted small", style: "margin:0", text: "加入後就能打卡，月曆也會顯示你的進度。" }));
  else addProgressExtras(p, panes);
  const groupTools = panes.group.querySelector("#groupTools"); if (groupTools) panes.group.prepend(groupTools);
  addMemberSort(panes.group, p);
  countOthersOnDelete(head, p);
  let cur = planTabOf.get(p.id) || "progress";
  const seg = h("div", { class: "seg plantabs", id: "planTabs", role: "tablist" });
  const show = () => { for (const [k] of PLAN_TABS) panes[k].hidden = k !== cur; for (const b of seg.children) b.setAttribute("aria-pressed", String(b.dataset.k === cur)); };
  for (const [k, label] of PLAN_TABS) seg.append(h("button", { "data-k": k, onclick: () => { cur = k; planTabOf.set(p.id, k); show(); }, text: label }));
  v.append(back, head, seg, ...PLAN_TABS.map(([k]) => panes[k]));
  show();
};
// asking "are you sure" happens on the top card, so bring it into view
document.addEventListener("click", (e) => { if (e.target.closest && e.target.closest(".menurow.warn")) setTimeout(() => { const c = $("view").querySelector(".confirm"); if (c) c.scrollIntoView({ block: "center" }); }, 30); });
