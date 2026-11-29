"use strict";
// node --test server/test.js
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createServer, createStore, parsePath, clientAddress } = require("../server/server.js");
const { reissue, remove, backup, restore } = require("../server/admin.js");

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "bible-table-test-"));
const invite = "test-invite-code";
let base, server, owner, friend;

const call = async (url, { method = "GET", token, body, raw } = {}) => {
  const r = await fetch(base + url, { method, headers: token ? { authorization: "Bearer " + token } : {}, body: raw ?? (body ? JSON.stringify(body) : undefined) });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text, headers: r.headers };
};
const doc = (p) => "/api/doc?path=" + encodeURIComponent(p);
const start = () => new Promise(resolve => { ({ server } = createServer({ dataDir, invite })); server.listen(0, "127.0.0.1", () => { base = "http://127.0.0.1:" + server.address().port; resolve(); }); });
const stop = () => new Promise(resolve => { server.closeAllConnections(); server.close(resolve); });

test.before(start);
test.after(async () => { await stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });

test("an invite code is required to start", () => {
  assert.throws(() => createServer({ dataDir, invite: "short" }));
});

test("joining: wrong code refused, first member becomes owner", async () => {
  assert.equal((await call("/api/join", { method: "POST", body: { code: "nope-nope", name: "a" } })).status, 403);
  assert.equal((await call("/api/join", { method: "POST", body: { code: invite, name: " " } })).status, 400);
  owner = (await call("/api/join", { method: "POST", body: { code: invite, name: "Owner" } })).json;
  friend = (await call("/api/join", { method: "POST", body: { code: invite, name: "Friend" } })).json;
  assert.equal(owner.owner, true);
  assert.equal(friend.owner, false);
});

test("requests without a valid token are refused", async () => {
  assert.equal((await call("/api/me")).status, 401);
  assert.equal((await call("/api/me", { token: "0".repeat(64) })).status, 401);
  assert.equal((await call("/api/me", { token: friend.token })).json.name, "Friend");
});

test("tokens are not stored in clear text", async () => {
  await new Promise(r => setTimeout(r, 300));
  const saved = fs.readFileSync(path.join(dataDir, "store.json"), "utf8");
  assert.ok(!saved.includes(owner.token) && !saved.includes(friend.token));
});

test("plans are shared and listable", async () => {
  assert.equal((await call(doc("plans/p1"), { method: "PUT", token: friend.token, body: { name: "x" } })).status, 200);
  const list = (await call("/api/list?path=plans", { token: owner.token })).json.docs;
  assert.deepEqual(list.map(d => d.id), ["p1"]);
});

test("people write only their own member and notes documents; the owner may moderate", async () => {
  assert.equal((await call(doc("notes/" + friend.id), { method: "PUT", token: friend.token, body: { msgs: {} } })).status, 200);
  assert.equal((await call(doc("notes/" + owner.id), { method: "PUT", token: friend.token, body: { msgs: {} } })).status, 403);
  assert.equal((await call(doc("members/" + owner.id), { method: "DELETE", token: friend.token })).status, 403);
  assert.equal((await call(doc("notes/" + friend.id), { method: "PUT", token: owner.token, body: { msgs: {} } })).status, 200);
  assert.equal((await call(doc("notes/" + friend.id), { token: owner.token })).json.exists, true);
});

test("private data is private, even from the owner", async () => {
  const p = `data/users/${friend.id}/marks`;
  assert.equal((await call(doc(p), { method: "PUT", token: friend.token, body: { hl: {} } })).status, 200);
  assert.equal((await call(doc(p), { token: owner.token })).status, 403);
  assert.equal((await call("/api/list?path=" + encodeURIComponent("data/users/" + friend.id), { token: owner.token })).status, 403);
  assert.equal((await call(doc(p), { token: friend.token })).json.exists, true);
});

test("unknown collections and bad paths are refused", async () => {
  for (const p of ["secrets/a", "members/a/b/c", "data/other/x/y", "plan/else"]) assert.equal((await call(doc(p), { method: "PUT", token: owner.token, body: {} })).status, 403, p);
  for (const p of ["plans/..", "plans//x", "plans/a b", "x".repeat(1200)]) assert.equal(parsePath(p), null, p);
  assert.equal((await call(doc("plans"), { token: owner.token })).status, 400);
});

test("document limits", async () => {
  assert.equal((await call(doc("plans/big"), { method: "PUT", token: owner.token, body: { t: "x".repeat(256 * 1024) } })).status, 413);
  assert.equal((await call(doc("plans/arr"), { method: "PUT", token: owner.token, raw: "[1]" })).status, 400);
  assert.equal((await call(doc("plans/bad"), { method: "PUT", token: owner.token, raw: "{" })).status, 400);
});

test("__proto__ style ids do not reach object internals", async () => {
  assert.equal((await call(doc("plans/__proto__"), { token: owner.token })).json.exists, false);
});

test("only app files are served", async () => {
  const page = await call("/");
  assert.equal(page.status, 200);
  assert.ok(page.text.indexOf("selfhost.js") < page.text.indexOf("js/core/app.js"));
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  assert.equal((await call("/js/core/app.js")).status, 200);
  assert.equal((await call("/styles.css")).status, 200);
  for (const p of ["/server.js", "/data/store.json", "/../server.js", "/%2e%2e/%2e%2e/etc/passwd", "/_mock.js", "/README.md", "/js/../../server/server.js", "/tests/browser/mock.js", "/js/core/nothing.js"]) assert.equal((await call(p)).status, 404, p);
});

test("changes are streamed to those allowed to see them", async () => {
  const controller = new AbortController();
  const r = await fetch(base + "/api/events", { headers: { authorization: "Bearer " + owner.token }, signal: controller.signal });
  const reader = r.body.getReader();
  await reader.read();   // greeting line
  await call(doc(`data/users/${friend.id}/marks`), { method: "PUT", token: friend.token, body: { hl: {} } });
  await call(doc("plans/p2"), { method: "PUT", token: friend.token, body: { name: "y" } });
  const { value } = await reader.read();
  assert.equal(r.headers.get("content-type"), "text/event-stream");
  assert.equal(new TextDecoder().decode(value).trim(), "data: " + JSON.stringify({ path: "plans/p2" }));
  controller.abort();
});

test("data survives a restart", async () => {
  await stop();
  await start();
  assert.equal((await call(doc("plans/p1"), { token: owner.token })).json.data.name, "x");
});

test("proxy headers are believed only from a local proxy, and only when asked", () => {
  const req = (peer, headers) => ({ socket: { remoteAddress: peer }, headers });
  const h = { "x-forwarded-for": "6.6.6.6, 9.9.9.9", "cf-connecting-ip": "8.8.8.8" };
  assert.equal(clientAddress(req("127.0.0.1", h), false), "127.0.0.1");
  assert.equal(clientAddress(req("5.5.5.5", h), true), "5.5.5.5");
  assert.equal(clientAddress(req("127.0.0.1", h), true), "8.8.8.8");
  assert.equal(clientAddress(req("::1", { "x-forwarded-for": "6.6.6.6, 9.9.9.9" }), true), "9.9.9.9");
  assert.equal(clientAddress(req("127.0.0.1", {}), true), "127.0.0.1");
  for (const peer of ["172.18.0.5", "::ffff:10.0.0.2", "192.168.1.9", "fd00::2"]) assert.equal(clientAddress(req(peer, h), "private"), "8.8.8.8", peer);
  for (const peer of ["172.32.0.1", "8.8.4.4", "2001:db8::1"]) assert.equal(clientAddress(req(peer, h), "private"), peer, peer);
  assert.equal(clientAddress(req("172.18.0.5", h), true), "172.18.0.5", "plain --trust-proxy stays local only");
});

test("a daily copy of the store is kept", async () => {
  await call(doc("plans/p3"), { method: "PUT", token: owner.token, body: { name: "z" } });
  await new Promise(r => setTimeout(r, 300));
  assert.ok(fs.readdirSync(path.join(dataDir, "backups")).some(f => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(f)));
});

test("the page restricts where scripts come from", async () => {
  assert.match((await call("/")).headers.get("content-security-policy"), /script-src 'self'/);
});

test("files are compressed and revalidated", async () => {
  const r = await fetch(base + "/bible.json", { headers: { "accept-encoding": "gzip" } });
  assert.equal(r.headers.get("content-encoding"), "gzip");
  assert.ok(Number(r.headers.get("content-length") || 0) < 2_000_000);
  assert.equal((await r.json()).books.length, 66);   // fetch unpacks it
  const again = await fetch(base + "/bible.json", { headers: { "if-none-match": r.headers.get("etag") } });
  assert.equal(again.status, 304);
});

test("a locked-out member can be given a new code", async () => {
  await stop();
  const store = createStore(dataDir), code = reissue(store, "Friend");
  store.save(); store.flush();
  await start();
  const back = await call("/api/join", { method: "POST", body: { code } });
  assert.equal(back.json.id, friend.id);
  assert.equal((await call("/api/me", { token: friend.token })).status, 401, "the old sign-in stops working");
  assert.equal(back.status, 200);
  assert.equal((await call("/api/join", { method: "POST", body: { code } })).status, 403, "one time only");
  friend = back.json;
});

test("every script and data file the page asks for is served", async () => {
  const page = (await call("/")).text;
  const scripts = [...page.matchAll(/<(?:script src|link rel="stylesheet" href)="((?!https:)[^"]+)"/g)].map(m => m[1]);
  assert.ok(scripts.length > 10);
  for (const f of [...scripts, "bible.json", "kjv.json", "simp.json", "xref.json", "sw.js", "manifest.webmanifest", "icon.svg"]) assert.equal((await call("/" + f)).status, 200, f);
});

test("removing an account takes its documents and sign-in, not the shared plans", async () => {
  await call(doc("members/" + friend.id), { method: "PUT", token: friend.token, body: { plans: {} } });
  await stop();
  const store = createStore(dataDir);
  assert.throws(() => remove(store, "Owner"), /owner/);
  assert.ok(remove(store, "Friend") >= 1);
  store.save(); store.flush();
  await start();
  assert.equal((await call("/api/me", { token: friend.token })).status, 401);
  assert.equal((await call(doc("members/" + friend.id), { token: owner.token })).json.exists, false);
  assert.equal((await call(doc("plans/p1"), { token: owner.token })).json.exists, true);
});

test("health check needs no sign-in", async () => {
  assert.deepEqual((await call("/api/health")).json, { ok: true });
});

test("a second device signs in with a one-time code and both keep working", async () => {
  const { code, minutes } = (await call("/api/devicecode", { method: "POST", token: owner.token })).json;
  assert.equal(minutes, 10);
  const second = await call("/api/join", { method: "POST", body: { code: code.toUpperCase() } });
  assert.equal(second.status, 200);
  assert.equal(second.json.id, owner.id);
  assert.notEqual(second.json.token, owner.token);
  assert.equal((await call("/api/me", { token: owner.token })).status, 200);
  assert.equal((await call("/api/me", { token: second.json.token })).status, 200);
  const list = (await call("/api/sessions", { token: owner.token })).json.sessions;
  assert.ok(list.length >= 2 && list.filter(s => s.current).length === 1);
  assert.ok(list.every(s => s.key.length === 12 && !("hash" in s)));
  await call("/api/signout", { method: "POST", token: owner.token, body: { key: list.find(s => !s.current).key } });
  assert.equal((await call("/api/me", { token: second.json.token })).status, 401);
  assert.equal((await call("/api/me", { token: owner.token })).status, 200);
});

test("only the owner manages members", async () => {
  const guest = (await call("/api/join", { method: "POST", body: { code: invite, name: "Guest" } })).json;
  assert.equal((await call("/api/admin/members", { token: guest.token })).status, 403);
  assert.equal((await call("/api/admin/export", { token: guest.token })).status, 403);
  const members = (await call("/api/admin/members", { token: owner.token })).json.members;
  assert.ok(members.some(m => m.id === guest.id && m.devices === 1));
  assert.ok(!JSON.stringify(members).includes("hash"));

  await call(doc(`data/users/${guest.id}/marks`), { method: "PUT", token: guest.token, body: { hl: {} } });
  const exported = (await call("/api/admin/export", { token: owner.token })).json.docs;
  assert.ok(!Object.keys(exported).some(k => k.startsWith("data/")), "no private notes in the export");

  const code = (await call("/api/admin/code", { method: "POST", token: owner.token, body: { id: guest.id } })).json.code;
  assert.equal((await call("/api/me", { token: guest.token })).status, 401);
  const again = (await call("/api/join", { method: "POST", body: { code } })).json;
  assert.equal(again.id, guest.id);

  assert.equal((await call("/api/admin/remove", { method: "POST", token: owner.token, body: { id: owner.id } })).status, 400);
  assert.equal((await call("/api/admin/remove", { method: "POST", token: owner.token, body: { id: "__proto__" } })).status, 400);
  assert.equal((await call("/api/admin/remove", { method: "POST", token: owner.token, body: { id: guest.id } })).status, 200);
  assert.equal((await call("/api/me", { token: again.token })).status, 401);
});

test("the owner can change the invite code", async () => {
  assert.equal((await call("/api/admin/invite", { method: "POST", token: owner.token, body: { code: "short" } })).status, 400);
  assert.equal((await call("/api/admin/invite", { method: "POST", token: owner.token, body: { code: "another-long-code" } })).status, 200);
  assert.equal((await call("/api/join", { method: "POST", body: { code: invite, name: "x" } })).status, 403);
  assert.equal((await call("/api/join", { method: "POST", body: { code: "another-long-code", name: "x" } })).status, 200);
});

test("backup and restore round-trip, keeping the old data aside", async () => {
  await new Promise(r => setTimeout(r, 300));
  const copy = path.join(dataDir, "copy.json");
  assert.ok(backup(dataDir, copy) > 0);
  assert.throws(() => backup(dataDir, copy), /EEXIST/);
  await stop();
  assert.ok(restore(dataDir, copy) >= 1);
  assert.ok(fs.readdirSync(dataDir).some(f => f.startsWith("store.before-restore-")));
  const junk = path.join(dataDir, "junk.json"); fs.writeFileSync(junk, "{}");
  assert.throws(() => restore(dataDir, junk), /not a backup/);
  await start();
  assert.equal((await call(doc("plans/p1"), { token: owner.token })).json.data.name, "x");
});

test("a flood of writes from one person is refused", async () => {
  let refused = 0;
  for (let i = 0; i < 260; i++) if ((await call(doc("plans/flood"), { method: "PUT", token: owner.token, body: { i } })).status === 429) refused++;
  assert.ok(refused >= 10);
  assert.equal((await call(doc("plans/flood"), { token: owner.token })).status, 200, "reading still works");
});

const rawGet = (requestPath) => new Promise((resolve, reject) => {
  const { port } = server.address();
  require("node:http").request({ host: "127.0.0.1", port, path: requestPath }, (r) => { r.resume(); resolve(r.statusCode); }).on("error", reject).end();
});

test("a malformed address gets an answer instead of stopping the server", async () => {
  for (const p of ["//[", "//%", "/%zz", "//a:99999999/"]) assert.ok((await rawGet(p)) >= 200, p);
  assert.equal((await call("/api/health")).status, 200);
});

test("a stream closed by the server is not written to again", async () => {
  const second = (await call("/api/devicecode", { method: "POST", token: owner.token })).json.code;
  const dev = (await call("/api/join", { method: "POST", body: { code: second } })).json;
  const r = await fetch(base + "/api/events", { headers: { authorization: "Bearer " + dev.token } });
  const reader = r.body.getReader(); await reader.read();
  const errors = [], onError = (e) => errors.push(e.code || e.message);
  process.on("uncaughtException", onError);
  await call("/api/signout", { method: "POST", token: dev.token });
  for (let i = 0; i < 3; i++) await call(doc("plans/p1"), { method: "PUT", token: owner.token, body: { name: "x" } });
  await new Promise(res => setTimeout(res, 100));
  process.off("uncaughtException", onError);
  assert.deepEqual(errors, []);
  assert.equal((await call("/api/health")).status, 200);
});

test("control characters are removed from names", async () => {
  const code = (await call("/api/admin/members", { token: owner.token })).json.invite;
  const me = (await call("/api/join", { method: "POST", body: { code, name: "a\u001b[2Jb\n" } })).json;
  assert.equal((await call("/api/me", { token: me.token })).json.name, "a[2Jb");
});

test("repeated wrong codes are slowed down", async () => {
  let last;
  for (let i = 0; i < 12; i++) last = (await call("/api/join", { method: "POST", body: { code: "wrong-code-" + i, name: "a" } })).status;
  assert.equal(last, 429);
});
