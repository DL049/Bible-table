"use strict";
/* Offline shell for the self-hosted app: scripts and page from the network when possible,
   the large scripture files from the cache. Data requests (/api) are never cached. */
const CACHE = "bible-table-v5";
const BIG = /\/(bible|kjv|simp|xref)\.json$/;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.includes("/api/")) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request);
    if (hit && BIG.test(url.pathname)) return hit;
    try {
      const fresh = await fetch(e.request);
      if (fresh.ok) cache.put(e.request, fresh.clone());
      return fresh;
    } catch (err) {
      if (hit) return hit;
      throw err;
    }
  })());
});
