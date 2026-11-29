"use strict";
/* 同讀聖經 self-hosted server. No dependencies; Node 18+.
   Stores the app's documents and enforces who may read and write them.

   Usage:  INVITE_CODE="something long" node server/server.js [--port 8080] [--data ./data] [--invite CODE] [--trust-proxy]
           (TRUST_PROXY=1: a proxy on this machine; TRUST_PROXY=private: a proxy on a private network, e.g. Docker)
   Put it behind HTTPS (Caddy, nginx, a tunnel) before using it outside your own machine. */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const zlib = require("node:zlib");

const ROOT_DIR = path.join(__dirname, "..");
const APP_DIR = path.join(ROOT_DIR, "web");
const MAX_DOC = 256 * 1024;
const MAX_BODY = MAX_DOC + 1024;
const MAX_USERS = 200;
const MAX_DOCS = 5000;
const WRITES_PER_MINUTE = 240;       // per person; ordinary use is a few a minute

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json; charset=utf-8", ".svg": "image/svg+xml", ".png": "image/png", ".webmanifest": "application/manifest+json", ".css": "text/css; charset=utf-8" };
// Only the page, the files it names, and the scripture data are ever served.
const DATA_FILES = ["bible.json", "kjv.json", "simp.json", "xref.json"];
function appFiles() {
  const page = fs.readFileSync(path.join(APP_DIR, "index.html"), "utf8");
  const named = [...page.matchAll(/<(?:script src|link rel="stylesheet" href)="([A-Za-z0-9_\-./]+\.(?:js|css))"/g)].map(m => m[1]).filter(f => !f.includes(".."));
  return new Set([...named, ...DATA_FILES]);
}
const HOST_FILES = ["selfhost.js", "account.js", "sw.js", "manifest.webmanifest", "icon.svg", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "apple-touch-icon.png"];
const MAX_SESSIONS = 8;              // devices per person
const DEVICE_CODE_MINUTES = 10;

const SEGMENT = /^[A-Za-z0-9_.~:@+-]{1,200}$/;
function parsePath(p) {
  if (typeof p !== "string" || p.length > 1000) return null;
  const seg = p.split("/");
  if (!seg.length || seg.length > 8 || !seg.every(s => SEGMENT.test(s) && s !== "." && s !== "..")) return null;
  return seg;
}
// the access rules of the app's data (see README "Storage and self-hosting")
function allowed(seg, user, op) {
  const [top, a, b] = seg;
  if (top === "data") return a === "users" && b === user.id && seg.length >= 3;   // private, even from the owner
  if (top === "plans") return seg.length <= 2;
  if (top === "plan") return seg.length <= 2 && (seg.length === 1 || a === "current");
  if (top === "members" || top === "notes") {
    if (seg.length > 2) return false;
    if (op === "read") return true;
    return seg.length === 2 && (a === user.id || user.owner);
  }
  return false;
}

function createStore(dir) {
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "store.json");
  let state = { users: {}, docs: {} };
  if (fs.existsSync(file)) state = JSON.parse(fs.readFileSync(file, "utf8"));   // a damaged file should stop the server, not be replaced
  let timer = null;
  // before the first change of a day, keep a copy of how things were; the last 14 are kept
  const backup = () => {
    if (!fs.existsSync(file)) return;
    const dir2 = path.join(dir, "backups"), copy = path.join(dir2, "store-" + new Date().toISOString().slice(0, 10) + ".json");
    if (fs.existsSync(copy)) return;
    fs.mkdirSync(dir2, { recursive: true });
    fs.copyFileSync(file, copy);
    fs.chmodSync(copy, 0o600);
    for (const old of fs.readdirSync(dir2).filter(f => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().slice(0, -14)) fs.unlinkSync(path.join(dir2, old));
  };
  const flush = () => {
    clearTimeout(timer); timer = null;
    backup();
    const tmp = file + ".tmp";
    // on a Pi the power can go at any moment: make sure the bytes are on disk before they replace the old file
    const fd = fs.openSync(tmp, "w", 0o600);
    try { fs.writeFileSync(fd, JSON.stringify(state)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, file);
  };
  return { state, save() { if (!timer) timer = setTimeout(flush, 200); }, flush() { if (timer) flush(); } };
}

// the admin tool must not edit the store while a server holds it in memory
function serverRunning(dir) {
  try { const pid = Number(fs.readFileSync(path.join(dir, "server.pid"), "utf8")); if (pid && pid !== process.pid) { process.kill(pid, 0); return true; } }
  catch (e) { return e.code === "EPERM"; }
  return false;
}

const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const safeEqual = (a, b) => crypto.timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

// Behind a tunnel or reverse proxy on the same machine every request arrives from 127.0.0.1, so the
// visitor's address is taken from the proxy's header — only when asked to, and only from a local proxy.
const LOCAL = /^(127\.|::1$|::ffff:127\.)/;
const PRIVATE = /^(::ffff:)?(127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)|^(::1$|f[cd][0-9a-f]{2}:)/i;
function clientAddress(req, trustProxy) {
  const peer = req.socket.remoteAddress || "?";
  if (!trustProxy || !(trustProxy === "private" ? PRIVATE : LOCAL).test(peer)) return peer;
  const forwarded = String(req.headers["x-forwarded-for"] || "").split(",").pop().trim();
  return String(req.headers["cf-connecting-ip"] || forwarded || peer).slice(0, 64);
}

// scripts only from this server; fonts from Google
const CSP = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'";

function createServer({ dataDir, invite, trustProxy = false, log = () => {} }) {
  if (!invite || invite.length < 8) throw new Error("An invite code of at least 8 characters is required (INVITE_CODE or --invite).");
  const store = createStore(dataDir);
  const { users, docs } = store.state;
  for (const u of Object.values(users)) if (!u.sessions) { u.sessions = u.tokenHash ? [{ hash: u.tokenHash, label: "", at: u.joinedAt }] : []; delete u.tokenHash; }
  const inviteNow = () => store.state.invite || invite;   // the owner may change it from the app
  const listeners = new Set();   // open change streams
  const attempts = new Map();    // join attempts per address
  let wrongRecent = [];          // all wrong codes, whatever address they claim
  const writes = new Map();      // recent write times per person, to protect a small machine
  const tooFast = (id) => {
    const now = Date.now(), list = (writes.get(id) || []).filter(t => now - t < 60000);
    list.push(now); writes.set(id, list);
    return list.length > WRITES_PER_MINUTE;
  };
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  const send = (res, status, body, type = "application/json; charset=utf-8", extra = {}) => {
    res.writeHead(status, { "content-type": type, "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "x-frame-options": "DENY", ...extra });
    res.end(typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body));
  };
  const fail = (res, status, code, message) => send(res, status, { code, message });
  const readBody = (req) => new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on("data", c => { size += c.length; if (size > MAX_BODY) { reject(Object.assign(new Error("too large"), { status: 413 })); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "null")); } catch { reject(Object.assign(new Error("not JSON"), { status: 400 })); } });
    req.on("error", reject);
  });
  const whoami = (req) => {
    const m = /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || "");
    if (!m) return null;
    const hash = sha(m[1]);
    for (const [id, u] of Object.entries(users)) {
      const session = u.sessions.find(s => s.hash === hash);
      if (session) { const day = new Date().toISOString().slice(0, 10); if (session.seen !== day) { session.seen = day; store.save(); } return { id, name: u.name, owner: !!u.owner, session: hash }; }
    }
    return null;
  };
  const notify = (docPath, seg) => {
    for (const l of listeners) if (!l.res.writableEnded && allowed(seg, l.user, "read")) l.res.write("data: " + JSON.stringify({ path: docPath }) + "\n\n");
  };

  // a new sign-in for a person; the oldest device is dropped when there are too many
  const addSession = (id, req) => {
    const token = crypto.randomBytes(32).toString("hex"), ua = String(req.headers["user-agent"] || "");
    const label = /iPhone|iPad/.test(ua) ? "iPhone／iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows 電腦" : /Macintosh/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "其他裝置";
    users[id].sessions = [...users[id].sessions, { hash: sha(token), label, at: new Date().toISOString() }].slice(-MAX_SESSIONS);
    store.save();
    return { id, token, owner: !!users[id].owner };
  };
  // one-time codes: random, hashed at rest, optionally expiring
  const giveCode = (id, minutes) => {
    const code = crypto.randomBytes(6).toString("hex");
    users[id].claimHash = sha(code); users[id].claimUntil = minutes ? Date.now() + minutes * 60000 : null;
    store.save();
    return code;
  };
  const dropStreams = (match) => { for (const l of listeners) if (match(l.user)) { l.res.end(); listeners.delete(l); } };

  async function api(req, res, url) {
    if (url.pathname === "/api/health") return send(res, 200, { ok: true });
    if (url.pathname === "/api/join" && req.method === "POST") {
      const ip = clientAddress(req, trustProxy), now = Date.now();
      wrongRecent = wrongRecent.filter(t => now - t < 10 * 60 * 1000);
      if (wrongRecent.length >= 200) return fail(res, 429, "resource_exhausted", "Too many attempts; try again later.");
      if (attempts.size > 2000) attempts.clear();
      const recent = (attempts.get(ip) || []).filter(t => now - t < 10 * 60 * 1000);
      if (recent.length >= 10) return fail(res, 429, "resource_exhausted", "Too many attempts; try again later.");
      const body = await readBody(req);
      if (body && typeof body.code === "string") {
        // a one-time code signs the person into their existing account
        const hash = sha(body.code.trim().toLowerCase()), known = Object.keys(users).find(k => users[k].claimHash === hash);
        if (known && !(users[known].claimUntil && users[known].claimUntil < now)) {
          users[known].claimHash = null; users[known].claimUntil = null;
          return send(res, 200, addSession(known, req));
        }
      }
      if (!body || typeof body.code !== "string" || !safeEqual(body.code, inviteNow())) { attempts.set(ip, [...recent, now]); wrongRecent.push(now); log("wrong code from " + ip); return fail(res, 403, "invalid_invite", "Wrong invite code."); }
      const name = typeof body.name === "string" ? body.name.replace(/[\u0000-\u001f\u007f-\u009f]/g, "").trim().slice(0, 20) : "";
      if (!name) return fail(res, 400, "invalid_argument", "A name is required.");
      if (Object.keys(users).length >= MAX_USERS) return fail(res, 403, "quota_exceeded", "This server is full.");
      const id = "u_" + crypto.randomBytes(8).toString("hex");
      users[id] = { name, sessions: [], owner: !Object.values(users).some(u => u.owner), joinedAt: new Date().toISOString() };
      return send(res, 200, addSession(id, req));
    }

    const user = whoami(req);
    if (!user) return fail(res, 401, "not_granted", "Sign in again.");

    if (url.pathname === "/api/me") return send(res, 200, { id: user.id, name: user.name, owner: user.owner });
    const post = req.method === "POST";
    if (url.pathname === "/api/devicecode" && post) return send(res, 200, { code: giveCode(user.id, DEVICE_CODE_MINUTES), minutes: DEVICE_CODE_MINUTES });
    if (url.pathname === "/api/sessions" && !post) return send(res, 200, { sessions: users[user.id].sessions.map(s => ({ key: s.hash.slice(0, 12), label: s.label, at: s.at, seen: s.seen || "", current: s.hash === user.session })) });
    if (url.pathname === "/api/signout" && post) {
      // this device, or another of my own devices by its short key
      const body = await readBody(req), key = body && typeof body.key === "string" ? body.key : null;
      const gone = users[user.id].sessions.filter(s => (key ? s.hash.slice(0, 12) === key : s.hash === user.session)).map(s => s.hash);
      users[user.id].sessions = users[user.id].sessions.filter(s => !gone.includes(s.hash));
      store.save(); dropStreams(u => gone.includes(u.session));
      return send(res, 200, {});
    }
    if (url.pathname.startsWith("/api/admin/")) {
      if (!user.owner) return fail(res, 403, "invalid_argument", "Only the owner can do this.");
      if (url.pathname === "/api/admin/members" && !post) return send(res, 200, { invite: inviteNow(), members: Object.entries(users).map(([id, u]) => ({ id, name: u.name, owner: !!u.owner, devices: u.sessions.length, joinedAt: u.joinedAt, seen: u.sessions.map(s => s.seen || "").sort().pop() || "" })) });
      if (url.pathname === "/api/admin/export" && !post) return send(res, 200, { app: "同讀聖經", at: new Date().toISOString(), docs: Object.fromEntries(Object.entries(docs).filter(([k]) => !k.startsWith("data/"))) });
      if (!post) return fail(res, 404, "invalid_argument", "Unknown request.");
      const body = (await readBody(req)) || {};
      if (url.pathname === "/api/admin/invite") {
        const next = typeof body.code === "string" ? body.code.trim() : "";
        if (next.length < 8 || next.length > 100) return fail(res, 400, "invalid_argument", "An invite code needs 8 to 100 characters.");
        store.state.invite = next; store.save();
        return send(res, 200, {});
      }
      const target = typeof body.id === "string" && has(users, body.id) ? body.id : null;
      if (!target) return fail(res, 400, "invalid_argument", "No such member.");
      if (url.pathname === "/api/admin/code") {
        // for a lost phone: old sign-ins stop working
        users[target].sessions = target === user.id ? users[target].sessions : [];
        if (target !== user.id) dropStreams(u => u.id === target);
        return send(res, 200, { code: giveCode(target, 60 * 24) });
      }
      if (url.pathname === "/api/admin/remove") {
        if (users[target].owner) return fail(res, 400, "invalid_argument", "The owner cannot be removed.");
        delete users[target];
        const mine = Object.keys(docs).filter(k => k === "members/" + target || k === "notes/" + target || k.startsWith("data/users/" + target + "/"));
        for (const k of mine) delete docs[k];
        store.save(); dropStreams(u => u.id === target);
        for (const k of mine) notify(k, k.split("/"));
        return send(res, 200, {});
      }
      return fail(res, 404, "invalid_argument", "Unknown request.");
    }
    if (url.pathname === "/api/profiles") return send(res, 200, Object.fromEntries(Object.entries(users).map(([id, u]) => [id, { id, name: u.name, avatarUrl: "", isMe: id === user.id }])));
    if (url.pathname === "/api/events") {
      if ([...listeners].filter(l => l.user.id === user.id).length >= 8) return fail(res, 429, "resource_exhausted", "Too many open streams.");
      // the event-stream type is what proxies and tunnels recognise as "do not buffer"
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", "x-accel-buffering": "no" });
      res.write(": connected\n\n");
      const l = { res, user }; listeners.add(l);
      const beat = setInterval(() => { if (!res.writableEnded) res.write(": still here\n\n"); }, 25000);
      res.on("error", () => {});
      const done = () => { clearInterval(beat); listeners.delete(l); };
      req.on("close", done); res.on("close", done);
      return;
    }

    const docPath = url.searchParams.get("path"), seg = parsePath(docPath);
    if (!seg) return fail(res, 400, "invalid_argument", "Bad path.");

    if (url.pathname === "/api/list" && req.method === "GET") {
      if (seg.length % 2 !== 1 || !allowed(seg, user, "read")) return fail(res, 403, "invalid_argument", "Not allowed.");
      const prefix = docPath + "/", depth = seg.length + 1;
      const list = Object.keys(docs).filter(k => k.startsWith(prefix) && k.split("/").length === depth).map(k => ({ id: k.slice(prefix.length), data: docs[k] }));
      return send(res, 200, { docs: list });
    }
    if (url.pathname === "/api/doc") {
      if (seg.length % 2 !== 0) return fail(res, 400, "invalid_argument", "Not a document path.");
      if (!allowed(seg, user, req.method === "GET" ? "read" : "write")) return fail(res, 403, "invalid_argument", "Not allowed.");
      if (req.method === "GET") return send(res, 200, has(docs, docPath) ? { exists: true, data: docs[docPath] } : { exists: false });
      if (tooFast(user.id)) return fail(res, 429, "resource_exhausted", "Too many changes at once; try again shortly.");
      if (req.method === "DELETE") { delete docs[docPath]; store.save(); notify(docPath, seg); return send(res, 200, {}); }
      if (req.method === "PUT") {
        const body = await readBody(req);
        if (!body || typeof body !== "object" || Array.isArray(body)) return fail(res, 400, "invalid_argument", "A document must be an object.");
        if (Buffer.byteLength(JSON.stringify(body)) > MAX_DOC) return fail(res, 413, "invalid_argument", "Document too large.");
        if (!has(docs, docPath) && Object.keys(docs).length >= MAX_DOCS) return fail(res, 403, "quota_exceeded", "Too many documents.");
        docs[docPath] = body; store.save(); notify(docPath, seg);
        return send(res, 200, {});
      }
    }
    return fail(res, 404, "invalid_argument", "Unknown request.");
  }

  const APP = appFiles();
  const packed = new Map();   // file -> {mtime, raw, gzip, tag}
  function sendFile(req, res, file, type, extra) {
    const mtime = fs.statSync(file).mtimeMs;
    let entry = packed.get(file);
    if (!entry || entry.mtime !== mtime) { const raw = fs.readFileSync(file); entry = { mtime, raw, gzip: zlib.gzipSync(raw, { level: 6 }), tag: '"' + crypto.createHash("sha1").update(raw).digest("hex") + '"' }; packed.set(file, entry); }
    const headers = { "cache-control": "no-cache", etag: entry.tag, vary: "accept-encoding", ...extra };
    if (req.headers["if-none-match"] === entry.tag) { res.writeHead(304, headers); return res.end(); }
    if (/\bgzip\b/.test(req.headers["accept-encoding"] || "")) return send(res, 200, entry.gzip, type, { ...headers, "content-encoding": "gzip" });
    return send(res, 200, entry.raw, type, headers);
  }

  function statics(req, res, url) {
    if (req.method !== "GET" && req.method !== "HEAD") return fail(res, 405, "invalid_argument", "Method not allowed.");
    const name = url.pathname === "/" ? "index.html" : url.pathname.slice(1);
    if (name === "index.html") {
      const page = fs.readFileSync(path.join(APP_DIR, "index.html"), "utf8")
        // the manifest and icons must sit in the <head> (before the first visible element), or browsers ignore them
        .replace("<title>", '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon.svg">\n<link rel="apple-touch-icon" href="apple-touch-icon.png">\n<meta name="theme-color" content="#f6f6f3">\n<meta name="mobile-web-app-capable" content="yes">\n<meta name="apple-mobile-web-app-title" content="同讀聖經">\n<title>')
        .replace('<script src="js/core/app.js"></script>', '<script src="selfhost.js"></script>\n<script src="js/core/app.js"></script>')
        .replace('<script src="js/boot.js"></script>', '<script src="account.js"></script>\n<script src="js/boot.js"></script>');
      return send(res, 200, "<!doctype html>\n" + page, TYPES[".html"], { "cache-control": "no-cache", "content-security-policy": CSP });
    }
    const dir = APP.has(name) ? APP_DIR : HOST_FILES.includes(name) ? __dirname : null;
    if (!dir) return fail(res, 404, "invalid_argument", "Not found.");
    sendFile(req, res, path.join(dir, name), TYPES[path.extname(name)]);
  }

  const server = http.createServer((req, res) => {
    // anything can be typed into an address; a bad one must not take the server down
    let url;
    try { url = new URL(req.url.replace(/^\/+/, "/"), "http://localhost"); }
    catch { return fail(res, 400, "invalid_argument", "Bad address."); }
    const run = url.pathname.startsWith("/api/") ? api(req, res, url) : Promise.resolve().then(() => statics(req, res, url));
    run.catch(e => { if (!res.headersSent) fail(res, e.status || 500, e.status ? "invalid_argument" : "unavailable", e.status ? e.message : "Server error."); if (!e.status) console.error(e); });
  });
  server.on("close", () => { for (const l of listeners) l.res.end(); store.flush(); });
  return { server, store };
}

if (require.main === module) {
  const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i > 0 ? process.argv[i + 1] : fallback; };
  const port = Number(arg("port", process.env.PORT || 8080));
  const trustProxy = process.env.TRUST_PROXY === "private" ? "private" : process.argv.includes("--trust-proxy") || process.env.TRUST_PROXY === "1";
  const { server, store } = createServer({ dataDir: arg("data", process.env.DATA_DIR || path.join(ROOT_DIR, "data")), invite: arg("invite", process.env.INVITE_CODE), trustProxy, log: (m) => console.log(m) });
  const dataDir = arg("data", process.env.DATA_DIR || path.join(ROOT_DIR, "data")), pidFile = path.join(dataDir, "server.pid");
  if (serverRunning(dataDir)) { console.error("Another server is already using " + dataDir); process.exit(1); }
  server.listen(port, arg("host", process.env.HOST || "127.0.0.1"), () => { fs.writeFileSync(pidFile, String(process.pid)); console.log(`同讀聖經 on http://localhost:${port}`); });
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { store.flush(); try { fs.unlinkSync(pidFile); } catch {} process.exit(0); });
}

module.exports = { createServer, createStore, allowed, parsePath, clientAddress, serverRunning };
