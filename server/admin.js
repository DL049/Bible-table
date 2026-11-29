"use strict";
/* Getting people back into their own account. Stop the server before using it.

   node server/admin.js code <name> --data <dir>    a new one-time code for someone who lost access
   node server/admin.js remove <name> --data <dir>  delete an account with its check-ins, comments and notes
   node server/admin.js list --data <dir>           who has an account
   node server/admin.js backup <file> --data <dir>  copy everything to a file (safe while running)
   node server/admin.js restore <file> --data <dir> put a backup back (the current data is kept aside) */
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { createStore, serverRunning } = require("./server.js");

const newCode = () => crypto.randomBytes(6).toString("hex");
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
function reissue(store, name) {
  const found = Object.entries(store.state.users).filter(([, u]) => u.name === name);
  if (found.length !== 1) throw new Error(found.length ? "More than one account has that name; use the id from `list`." : "No account with that name.");
  const code = newCode(), user = found[0][1];
  user.claimHash = sha(code); user.claimUntil = null; user.sessions = []; delete user.tokenHash;   // old sign-ins stop working
  return code;
}

// the person's own documents go with the account; shared plans stay
function remove(store, name) {
  const { users, docs } = store.state;
  const found = Object.entries(users).filter(([id, u]) => u.name === name || id === name);
  if (found.length !== 1) throw new Error(found.length ? "More than one account has that name; use the id from `list`." : "No account with that name.");
  const [id, user] = found[0];
  if (user.owner) throw new Error("The owner cannot be removed.");
  delete users[id];
  let count = 0;
  for (const key of Object.keys(docs)) if (key === "members/" + id || key === "notes/" + id || key.startsWith("data/users/" + id + "/")) { delete docs[key]; count++; }
  return count;
}

// the server replaces the store in one step, so copying the file is safe at any time
function backup(dir, target) {
  const text = fs.readFileSync(path.join(dir, "store.json"), "utf8");
  JSON.parse(text);   // never keep a damaged copy
  fs.writeFileSync(target, text, { mode: 0o600, flag: "wx" });
  return Buffer.byteLength(text);
}
function restore(dir, source) {
  const state = JSON.parse(fs.readFileSync(source, "utf8"));
  if (!state || typeof state.users !== "object" || typeof state.docs !== "object") throw new Error("That is not a backup of this app.");
  const file = path.join(dir, "store.json");
  fs.mkdirSync(dir, { recursive: true });
  if (fs.existsSync(file)) fs.copyFileSync(file, path.join(dir, "store.before-restore-" + Date.now() + ".json"));
  fs.writeFileSync(file, JSON.stringify(state), { mode: 0o600 });
  return Object.keys(state.users).length;
}

function main() {
  const argv = process.argv.slice(2), at = argv.indexOf("--data");
  const dir = path.resolve(at >= 0 ? argv.splice(at, 2)[1] : process.env.DATA_DIR || path.join(__dirname, "..", "data"));
  const [command, value] = argv;
  try {
    if (command === "backup" && value) return void console.log(`Saved ${backup(dir, path.resolve(value))} bytes to ${value}`);
    if (serverRunning(dir)) throw new Error("The server is running on this data folder. Stop it first.");
    if (command === "restore" && value) return void console.log(`Restored; ${restore(dir, path.resolve(value))} accounts.`);
    const store = createStore(dir);
    if (command === "code" && value) {
      const code = reissue(store, value); store.save(); store.flush(); console.log(`One-time code for ${value}: ${code}`);
    } else if (command === "remove" && value) {
      const n = remove(store, value); store.save(); store.flush(); console.log(`Removed ${value} and ${n} of their documents. Change INVITE_CODE if they should not join again.`);
    } else if (command === "list") {
      for (const [id, u] of Object.entries(store.state.users)) console.log(`${id}  ${u.name}${u.owner ? "  (owner)" : ""}${(u.sessions || []).length || u.tokenHash ? "" : "  — not signed in"}`);
    } else console.log("Usage: node server/admin.js code <name> | remove <name> | list | backup <file> | restore <file>   [--data <dir>]");
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}

if (require.main === module) main();

module.exports = { reissue, remove, backup, restore };
