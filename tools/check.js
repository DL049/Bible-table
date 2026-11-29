"use strict";
// Syntax-check every script and confirm that what index.html names exists.
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const root = path.join(__dirname, "..");
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
let bad = 0;
for (const file of ["web", "server", "tests", "tools"].flatMap(d => walk(path.join(root, d))).filter(f => f.endsWith(".js"))) {
  try { execFileSync(process.execPath, ["--check", file], { stdio: "pipe" }); }
  catch (e) { bad++; console.error(String(e.stderr)); }
}
const page = fs.readFileSync(path.join(root, "web", "index.html"), "utf8");
for (const [, file] of page.matchAll(/<(?:script src|link rel="stylesheet" href)="((?!https:)[^"]+)"/g)) {
  if (!fs.existsSync(path.join(root, "web", file))) { bad++; console.error("index.html names a missing file: " + file); }
}
console.log(bad ? `${bad} problem(s)` : "all scripts parse and every file the page names exists");
process.exitCode = bad ? 1 : 0;
