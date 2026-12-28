// Runs after `next build`. Lists every exported file so the first visit caches the whole app.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";

const files = readdirSync("out", { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => `${d.parentPath}/${d.name}`.replaceAll("\\", "/").replace(/^out/, ""))
  .filter((f) => !/\.(map|txt)$|^\/(sw\.js|404\.html|404\/|_not-found)|\/\.DS_Store$/.test(f))
  .sort();
const hash = createHash("sha256");
for (const f of files) hash.update(f).update(readFileSync(`out${f}`));
const urls = files.map((f) => (f === "/index.html" ? "/" : encodeURI(f)));

writeFileSync("out/sw.js", `const CACHE = "cheedi-daana-${hash.digest("hex").slice(0, 16)}";
const URLS = ${JSON.stringify(urls)};
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(URLS.map((u) => new Request(u, { cache: "reload" })))));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("cheedi-daana-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("message", (e) => { if (e.data === "activate") self.skipWaiting(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  const key = e.request.mode === "navigate" ? "/" : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(key, { ignoreSearch: true })).then((r) => r ?? fetch(e.request)));
});
`);
console.log(`Offline cache lists ${urls.length} files.`);
