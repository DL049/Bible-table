"use strict";
/* Provides `window.backend.use(...)` (db, user, downloads), backed by server.js.
   Loaded before app.js by the self-hosted server only. */
(() => {
  window.__selfhost = true;   // lets the app word its invitation for a self-hosted group
  // what the account screens (account.js) need
  window.__server = { request: (...a) => request(...a), forget: () => { forget(); clearCache(); } };
  const KEY = "bp.selfhost";
  const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };
  const forget = () => { try { localStorage.removeItem(KEY); } catch {} };

  async function request(method, url, body) {
    const s = saved();
    let r;
    try { r = await fetch(url, { method, headers: { ...(s ? { authorization: "Bearer " + s.token } : {}), ...(body ? { "content-type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined }); }
    catch { throw { code: "unavailable", message: "network" }; }
    if (r.status === 401) { forget(); location.reload(); throw { code: "not_granted" }; }
    const out = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: out.code || "unavailable", message: out.message };
    return out;
  }

  /* ---------- sign in with the group's invite code ---------- */
  function signIn() {
    return new Promise((resolve) => {
      const wrap = document.createElement("div");
      wrap.style.cssText = "position:fixed;inset:0;z-index:100;background:var(--bg,#f6f6f3);color:var(--ink,#232527);display:grid;place-items:center;padding:24px";
      wrap.innerHTML = '<form style="display:flex;flex-direction:column;gap:14px;width:100%;max-width:320px">' +
        '<h2 style="margin:0;text-align:center">同讀聖經</h2>' +
        '<label class="f">邀請碼或裝置代碼<input type="text" id="shCode" autocomplete="off" required></label>' +
        '<label class="f">你的名字（用代碼登入可以留空）<input type="text" id="shName" maxlength="20"></label>' +
        '<button class="btn primary" type="submit">加入</button>' +
        '<p id="shErr" role="alert" style="margin:0;min-height:1.4em;text-align:center;font-size:.86rem"></p></form>';
      document.body.append(wrap);
      // an invitation link carries the code after "#", which browsers never send to the server
      const linked = /^#join=([^&]{4,100})$/.exec(location.hash);
      if (linked) {
        try { wrap.querySelector("#shCode").value = decodeURIComponent(linked[1]); } catch {}
        history.replaceState(null, "", location.pathname + location.search);
        setTimeout(() => wrap.querySelector("#shName").focus(), 50);
      }
      wrap.querySelector("form").addEventListener("submit", async (e) => {
        e.preventDefault();
        const err = wrap.querySelector("#shErr"); err.textContent = "";
        try {
          const r = await request("POST", "api/join", { code: wrap.querySelector("#shCode").value, name: wrap.querySelector("#shName").value });
          localStorage.setItem(KEY, JSON.stringify(r)); wrap.remove(); resolve(r);
        } catch (x) { err.textContent = x.code === "invalid_argument" ? "請填上你的名字" : x.code === "invalid_invite" ? "邀請碼不對" : x.code === "resource_exhausted" ? "試太多次了，等一下再試" : "連不上伺服器"; }
      });
    });
  }
  const session = (async () => {
    if (!document.body) await new Promise(r => addEventListener("DOMContentLoaded", r, { once: true }));
    return saved() || signIn();
  })();

  /* ---------- documents, with live updates ---------- */
  const watchers = new Set();   // { path, depth, run }
  const snapshot = (path, r) => ({ id: path.split("/").pop(), exists: !!r.exists, data: () => r.data && JSON.parse(JSON.stringify(r.data)), metadata: { fromCache: false, hasPendingWrites: false } });
  const q = (p) => "?path=" + encodeURIComponent(p);
  // only what the whole group shares is kept; private notes are never written to this cache
  const CACHE_KEY = "bp.cache:";
  const cacheable = (path) => !path.startsWith("data/");
  function clearCache() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(CACHE_KEY)) localStorage.removeItem(k); } catch {} }
  const toCache = (path, depth, value) => {
    if (!cacheable(path)) return;
    try { localStorage.setItem(CACHE_KEY + path, JSON.stringify(depth ? { docs: value.docs.map(d => ({ id: d.id, data: d.data() })) } : { exists: value.exists, data: value.data() })); } catch {}
  };
  const fromCache = (path, depth) => {
    let c; try { c = JSON.parse(localStorage.getItem(CACHE_KEY + path)); } catch { return null; }
    if (!c) return null;
    const meta = { fromCache: true, hasPendingWrites: false };
    if (!depth) return { ...snapshot(path, c), metadata: meta };
    const docs = c.docs.map(d => ({ ...snapshot(path + "/" + d.id, { exists: true, data: d.data }), metadata: meta }));
    return { docs, size: docs.length, empty: !docs.length, metadata: meta, docChanges: () => [] };
  };
  function watch(path, depth, load, next, onError) {
    let seq = 0, loaded = false;
    const w = { path, depth, run: async () => {
      const mine = ++seq;
      try { const value = await load(); if (mine !== seq) return; loaded = true; toCache(path, depth, value); next(value); }
      catch (e) {
        if (e.code === "unavailable") { const old = !loaded && cacheable(path) && fromCache(path, depth); if (old) { loaded = true; next(old); } }
        else if (onError) onError(e);
      }
    } };
    watchers.add(w); w.run();
    return () => watchers.delete(w);
  }
  function docRef(path) {
    return {
      path, id: path.split("/").pop(),
      get: async () => snapshot(path, await request("GET", "api/doc" + q(path))),
      set: (value) => request("PUT", "api/doc" + q(path), value).then(() => {}),
      delete: () => request("DELETE", "api/doc" + q(path)).then(() => {}),
      onSnapshot(next, onError) { return watch(path, 0, () => this.get(), next, onError); },
      collection: (name) => collectionRef(path + "/" + name),
    };
  }
  function collectionRef(path) {
    return {
      path, doc: (id) => docRef(path + "/" + id),
      onSnapshot(next, onError) {
        return watch(path, 1, async () => {
          const r = await request("GET", "api/list" + q(path));
          const docs = r.docs.map(d => snapshot(path + "/" + d.id, { exists: true, data: d.data }));
          return { docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => [] };
        }, next, onError);
      },
    };
  }
  function changed(path) {
    const parent = path.split("/").slice(0, -1).join("/");
    for (const w of watchers) if ((w.depth === 0 && w.path === path) || (w.depth === 1 && w.path === parent)) w.run();
  }
  // one long event stream, a "data:" line per change; reconnects and reloads everything after a drop
  async function listen() {
    for (let wait = 1000; ; wait = Math.min(30000, wait * 2)) {
      try {
        const r = await fetch("api/events", { headers: { authorization: "Bearer " + saved().token } });
        if (!r.ok) throw new Error(r.status);
        wait = 1000;
        for (const w of watchers) w.run();
        const reader = r.body.getReader(), decoder = new TextDecoder(); let buffer = "";
        for (;;) {
          const { done, value } = await reader.read(); if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n"); buffer = lines.pop();
          for (const line of lines) if (line.startsWith("data: ")) { const e = JSON.parse(line.slice(6)); if (e.path) changed(e.path); }
        }
      } catch {}
      await new Promise(r => setTimeout(r, wait));
    }
  }

  const db = { doc: docRef, collection: collectionRef };
  const user = {
    id: async () => (await session).id,
    isOwner: async () => !!(await session).owner,
    canEdit: async () => !!(await session).owner,
    can: async () => true,
    profiles: async (ids) => {
      let all;
      try { all = await request("GET", "api/profiles"); try { localStorage.setItem("bp.cache:profiles", JSON.stringify(all)); } catch {} }
      catch (e) { try { all = JSON.parse(localStorage.getItem("bp.cache:profiles")); } catch {} if (!all) throw e; } return Object.fromEntries([].concat(ids).map(id => [id, all[id] || { id, name: "", avatarUrl: "" }])); },
  };
  const downloads = {
    save: async ({ filename, data }) => {
      const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type: "text/plain;charset=utf-8" }));
      const a = Object.assign(document.createElement("a"), { href: url, download: filename });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    },
  };
  let listening = false;
  window.backend = {
    use: async (name) => {
      if (name === "downloads") return downloads;
      if (name !== "db" && name !== "user") return null;
      await session;
      if (!listening) { listening = true; listen(); }
      return name === "db" ? db : user;
    },
  };
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
