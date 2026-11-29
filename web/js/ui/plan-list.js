"use strict";
/* The list of plans: search when there are many, mine apart from the others, starters when there are none. */

function addPlanSearch(v) {
  const cards = [...v.querySelectorAll(".plan-card")]; if (cards.length <= 5) return;
  const q = h("input", { type: "search", id: "planQ", placeholder: "找計劃", "aria-label": "找計劃" });
  q.addEventListener("input", () => { const s = q.value.trim(); for (const c of v.querySelectorAll(".plan-card")) c.hidden = !!s && !c.textContent.includes(s); });
  cards[0].before(q);
}
// the tab header already says 讀經計劃, so the list's own title goes
function lighterHeader(v) {
  const button = v.querySelector("#newPlan"); if (!button) return;
  const row = button.closest(".toprow"), title = row && row.querySelector("h2");
  if (title) { title.remove(); row.style.justifyContent = "flex-end"; }
}
function groupByJoined(v) {
  const cards = [...v.querySelectorAll(":scope > .plan-card")];
  const mine = cards.filter(c => c.textContent.includes("已加入")), others = cards.filter(c => c.querySelector(".chip.talk"));
  if (!mine.length || !others.length) return;
  mine[0].before(h("div", { class: "gh", text: "我參加的" }));
  mine[mine.length - 1].after(h("div", { class: "gh", text: "其他可以加入的" }), ...others);
}

const baseViewPlans = viewPlans;
viewPlans = function (v) {
  baseViewPlans(v);
  addPlanSearch(v);
  lighterHeader(v);
  groupByJoined(v);
  if (!sortedPlans().length) v.append(h("section", { class: "card", style: "gap:8px" }, h("div", { class: "eyebrow", text: "熱門起點" }), starterChips()));
};
