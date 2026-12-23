// Offline copy of Super Strike. Change VERSION on every deploy.
// Files live in IndexedDB, not the Cache API: Captain Asher shares this web origin and its
// service worker deletes every cache that is not its own.
const VERSION = 'v3';
const FILES = ['index.html', 'game.js', 'themes.js', 'physics.js', 'audio.js', 'three-lib.js', 'cannon-es.js', 'bowlby-one.woff2', 'rubik-700.woff2', 'rubik-900.woff2', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', woff2: 'font/woff2', png: 'image/png', webmanifest: 'application/manifest+json' };
let dbp;
const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open('super-strike-offline', 1); r.onupgradeneeded = () => r.result.createObjectStore('files'); r.onsuccess = () => ok(r.result); r.onerror = () => { dbp = null; no(r.error); }; });
const run = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('files', mode), q = f(t.objectStore('files')); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error); }); };
const get = n => run('readonly', s => s.get(VERSION + '/' + n));
const fill = async () => {
  for (const n of FILES) {
    if (await get(n)) continue;
    const r = await fetch(n, { cache: 'no-cache' }); if (!r.ok) throw new Error(n + ' ' + r.status);
    const buf = await r.arrayBuffer(); await run('readwrite', s => s.put(buf, VERSION + '/' + n));
  }
};
self.addEventListener('install', e => e.waitUntil(fill()));
self.addEventListener('activate', e => e.waitUntil((async () => {
  const keys = await run('readonly', s => s.getAllKeys());
  await run('readwrite', s => { keys.filter(k => !k.startsWith(VERSION + '/')).forEach(k => s.delete(k)); });
  await self.clients.claim();
})()));
self.addEventListener('message', e => {
  if (e.data === 'update') self.skipWaiting();
  if (e.data === 'check') e.waitUntil(fill().then(() => e.source.postMessage('offline-ready'), () => {}));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;
  const n = u.pathname.slice(base.pathname.length) || 'index.html'; if (!FILES.includes(n)) return;
  e.respondWith(get(n).catch(() => null).then(b => b ? new Response(b, { headers: { 'content-type': TYPES[n.split('.').pop()] } }) : fetch(e.request)));
});
