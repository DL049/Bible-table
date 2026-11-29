"use strict";
/* Account screens for the self-hosted app (served by server.js only, loaded before boot.js). */
(() => {
  const api = window.__server;
  if (!api) return;
  const post = (url, body) => api.request("POST", url, body || {});
  const failed = (e) => toast(e && e.message === "network" ? "連不上伺服器" : (e && e.message) || "沒有成功");
  const when = (iso) => (iso ? fmtMD(ymd(new Date(iso.length === 10 ? iso + "T12:00:00" : iso))) : "—");
  const redraw = () => { if (SH.kind === "account" || SH.kind === "serveradmin") renderSheet(); };

  const joinLink = (code) => location.origin + location.pathname + "#join=" + encodeURIComponent(code);
  function showCode(title, code, note) {
    openDialog(h("h3", { text: title }), h("div", { class: "bigcode", id: "oneCode", text: code }), h("p", { class: "muted small", style: "margin:0;line-height:1.8", text: note }),
      h("div", { class: "row" }, h("button", { class: "btn primary", style: "flex:1", onclick: () => copyText(joinLink(code), "已複製連結"), text: "複製登入連結" }), h("button", { class: "btn", onclick: () => copyText(code, "已複製代碼"), text: "只複製代碼" }), h("button", { class: "btn", onclick: closeDialog, text: "完成" })));
  }
  function confirmThen(title, text, label, run) {
    openDialog(h("h3", { text: title }), h("p", { style: "margin:0;line-height:1.8", text }),
      h("div", { class: "row" }, h("button", { class: "btn danger", id: "confirmOk", onclick: () => { closeDialog(); run(); }, text: label }), h("button", { class: "btn", onclick: closeDialog, text: "取消" })));
  }
  const signOutHere = () => confirmThen("登出這台裝置？", "資料留在伺服器上。要再登入，需要另一台裝置產生代碼，或請擁有者補發。", "登出",
    () => post("api/signout").then(() => { api.forget(); location.reload(); }).catch(failed));

  EXT.pages.account = { title: "帳號與裝置", build(body) {
    const list = h("div", { class: "list" }, h("p", { class: "hint", text: "讀取中…" }));
    body.append(
      h("button", { class: "btn primary", id: "addDevice", onclick: () => post("api/devicecode").then(r => showCode("在另一台裝置登入", r.code, `在另一台裝置打開同一個網址，把這組代碼打在「邀請碼或裝置代碼」欄，名字留空。${r.minutes} 分鐘內有效，只能用一次。`)).catch(failed), text: "在另一台裝置登入" }),
      h("div", { class: "gh", text: "我登入中的裝置" }), list,
      h("button", { class: "btn danger", id: "signOut", onclick: signOutHere, text: "登出這台裝置" }));
    api.request("GET", "api/sessions").then(r => {
      list.replaceChildren(...r.sessions.map(s => h("div", { class: "item" }, h("div", { class: "grow" }, h("div", { class: "t", text: s.label + (s.current ? "（這台）" : "") }), h("div", { class: "s", text: `${when(s.at)} 登入・最近 ${when(s.seen || s.at)}` })),
        s.current ? null : h("button", { class: "btn sm", onclick: () => confirmThen("讓這台裝置登出？", `${s.label}（${when(s.at)} 登入）`, "登出", () => post("api/signout", { key: s.key }).then(() => { toast("已登出那台裝置"); redraw(); }).catch(failed)), text: "登出" }))));
    }).catch(() => list.replaceChildren(h("p", { class: "hint", text: "連不上伺服器。" })));
  } };

  EXT.pages.serveradmin = { title: "成員與邀請", build(body) {
    const out = h("div", { style: "display:flex;flex-direction:column;gap:14px" }, h("p", { class: "hint", text: "讀取中…" }));
    body.append(out);
    api.request("GET", "api/admin/members").then(r => {
      const inv = h("input", { type: "text", id: "inviteIn", maxlength: "100", value: r.invite, "aria-label": "邀請碼", autocomplete: "off" });
      out.replaceChildren(
        h("div", { class: "gh", text: "邀請碼（新朋友用）" }), inv,
        h("div", { class: "row" },
          h("button", { class: "btn sm primary", id: "inviteLink", onclick: () => copyText(`邀請你一起讀聖經：${joinLink(r.invite)}\n打開後填上你的名字就可以了。`, "已複製邀請連結，傳給朋友"), text: "複製邀請連結" }),
          h("button", { class: "btn sm", onclick: () => copyText(r.invite, "已複製邀請碼"), text: "只複製邀請碼" }),
          h("button", { class: "btn sm", onclick: () => { inv.value = [...crypto.getRandomValues(new Uint8Array(9))].map(x => x.toString(36).padStart(2, "0")).join("").slice(0, 14); }, text: "產生新的" }),
          h("button", { class: "btn sm primary", id: "inviteSave", onclick: () => post("api/admin/invite", { code: inv.value }).then(() => { toast("邀請碼已更換"); redraw(); }).catch(failed), text: "儲存" })),
        h("div", { class: "gh", text: `成員（${r.members.length}）` }),
        h("div", { class: "list" }, ...r.members.map(m => h("div", { class: "item", style: "flex-wrap:wrap" },
          h("div", { class: "grow" }, h("div", { class: "t", text: m.name + (m.owner ? "（擁有者）" : "") }), h("div", { class: "s", text: `${m.devices} 台裝置・加入 ${when(m.joinedAt)}・最近 ${when(m.seen)}` })),
          m.owner ? null : h("button", { class: "btn sm", onclick: () => confirmThen(`補發代碼給 ${m.name}？`, "用在換手機或忘了登入。他目前登入中的裝置會登出。", "補發", () => post("api/admin/code", { id: m.id }).then(x => { showCode(`給 ${m.name} 的代碼`, x.code, "24 小時內有效，只能用一次。對方打在「邀請碼或裝置代碼」欄。"); redraw(); }).catch(failed)), text: "補發代碼" }),
          m.owner ? null : h("button", { class: "btn sm ghost", style: "color:var(--warn)", onclick: () => confirmThen(`移除 ${m.name}？`, "他的帳號、打卡、留言和私人筆記會刪除，無法復原。想避免他重新加入，記得換邀請碼。", "移除", () => post("api/admin/remove", { id: m.id }).then(() => { toast("已移除"); redraw(); }).catch(failed)), text: "移除" })))),
        h("button", { class: "btn", id: "exportAll", onclick: () => api.request("GET", "api/admin/export").then(x => offerFile(`同讀聖經-共用資料-${S.today}.json`, JSON.stringify(x), "共用資料")).catch(failed), text: "下載共用資料備份" }),
        h("p", { class: "muted small", style: "margin:0", text: "備份包含計劃、打卡、留言和代禱，不含任何人的私人筆記。完整備份請看 deploy/PI.md。" }));
    }).catch((e) => out.replaceChildren(h("p", { class: "hint", text: e && e.message === "network" ? "連不上伺服器。" : "只有擁有者可以管理。" })));
  } };

  const group = CATALOG.find(g => g[0] === "設定與說明")[1];
  const tools = [["帳號與裝置", () => openPage("account"), "換手機、多台裝置"], ["成員與邀請", () => openPage("serveradmin"), "擁有者管理"]];
  const session = (() => { try { return JSON.parse(localStorage.getItem("bp.selfhost")) || {}; } catch { return {}; } })();
  const add = session.owner ? tools : tools.slice(0, 1);
  group.unshift(...add); TOOLS.push(...add);

  // sharing and privacy wording that fits a server of one's own
  PRIVACY[PRIVACY.length - 1] = ["提醒", "架設這台伺服器的人，技術上讀得到所有資料（包括私人筆記）。很在意的內容不要寫在這裡。"];
  HELP.push(["換手機或多台裝置", "「工具 → 帳號與裝置 → 在另一台裝置登入」會給一組代碼。裝置都不在手邊時，請擁有者補發。"]);
})();
