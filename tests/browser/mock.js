// TEST ONLY (not published): an in-memory stand-in for the server's db + user backend.
(() => {
  const as = new URLSearchParams(location.search).get("as") || "me";
  const data = new Map(Object.entries({
    "plan/current": { createdAt: "2026-11-28T16:02:37.111Z", id: "pmx0lmoc7", perDay: 3, startDate: "2026-11-28" },
    "members/u_me": { done: { 0: "2026-11-28T16:02:43Z", 1: "2026-11-28T16:59:16Z", 86: "2026-11-28T16:59:24Z" }, joinedAt: "2026-11-28T16:02:37Z", nickname: "", planId: "pmx0lmoc7" },
    "members/u_friend": { nickname: "小明", plans: { pmx0lmoc7: { done: { 0: "x", 1: "x" }, joinedAt: "x" } } },
    "notes/u_friend": { msgs: { a1: { planId: "pmx0lmoc7", day: 1, text: "第二天的心得 <b>test</b>", at: "2026-11-29T01:00:00Z" } } },
  }));
  const subs = new Set();
  const emit = () => setTimeout(() => subs.forEach(f => f()), 0);
  const cl = (v) => v == null ? v : JSON.parse(JSON.stringify(v));
  const snapDoc = (path) => { const d = data.get(path); return { id: path.split("/").pop(), exists: !!d, data: () => cl(d), metadata: { fromCache: false, hasPendingWrites: false } }; };
  window.__data = data; window.__writes = [];
  function docRef(path) {
    return { path, id: path.split("/").pop(),
      get: async () => snapDoc(path),
      set: async (v) => { data.set(path, cl(v)); __writes.push(["set", path]); emit(); },
      update: async (v) => { data.set(path, { ...data.get(path), ...cl(v) }); __writes.push(["update", path]); emit(); },
      delete: async () => { data.delete(path); __writes.push(["delete", path]); emit(); },
      onSnapshot(next) { const f = () => next(snapDoc(path)); subs.add(f); setTimeout(f, 30); return () => subs.delete(f); },
      collection: (p) => colRef(path + "/" + p) };
  }
  function colRef(path) {
    const depth = path.split("/").length + 1;
    return { path, doc: (id) => docRef(path + "/" + id),
      onSnapshot(next) {
        const f = () => { const docs = [...data.keys()].filter(k => k.startsWith(path + "/") && k.split("/").length === depth).map(snapDoc); next({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: () => [] }); };
        subs.add(f); setTimeout(f, 30); return () => subs.delete(f);
      } };
  }
  const db = { doc: docRef, collection: colRef };
  const names = { u_me: "Hana", u_friend: "Ming" };
  const user = { id: async () => "u_" + as, isOwner: async () => as === "me", canEdit: async () => as === "me", can: async () => true,
    profiles: async (ids) => Object.fromEntries([].concat(ids).map(id => [id, { id, name: names[id] || "", avatarUrl: "", color: "#888", isMe: id === "u_" + as }])) };
  window.backend = { use: async (n) => n === "db" ? db : n === "user" ? user : null };
})();
