"use strict";
// Writes web/_test.html (with the in-memory shared store) and web/_local.html, with fresh script URLs
// so a browser cache cannot hide changes. Serve the project folder and open /web/_test.html.
const fs = require("node:fs");
const path = require("node:path");
const web = path.join(__dirname, "..", "web");
const page = fs.readFileSync(path.join(web, "index.html"), "utf8");
const v = Date.now();
const fresh = page.replace(/(<script src|href)="((?:js\/[^"]+\.js)|styles\.css)"/g, (_, tag, file) => `${tag}="${file}?v=${v}"`);
fs.writeFileSync(path.join(web, "_local.html"), fresh);
fs.writeFileSync(path.join(web, "_test.html"), fresh.replace('<script src="js/core/app.js', `<script src="../tests/browser/mock.js?v=${v}"></script>\n<script src="js/core/app.js`));
console.log("wrote web/_test.html and web/_local.html");
