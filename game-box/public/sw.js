// Offline support for every Game Box page. Pages are network-first (so updates
// arrive); everything else (hashed JS/CSS, map data, icons) is cache-first.
const CACHE = 'game-box-v1';
const PAGES = ['./', './globe/', './crossword/'];
const CORE = [...PAGES, './data/world-50m.json', './data/countries.json', './manifest.webmanifest', './icons/icon-192.png'];

// Also precache the hashed JS/CSS each page points at, so one visit is enough
// to play every game offline afterwards.
async function precache() {
  const cache = await caches.open(CACHE);
  await cache.addAll(CORE);
  const assets = new Set();
  for (const page of PAGES) {
    const html = await (await cache.match(page)).text();
    for (const m of html.matchAll(/(?:src|href)="([^"]*\/assets\/[^"]+)"/g)) assets.add(new URL(m[1], new URL(page, location)).href);
  }
  await cache.addAll([...assets]);
}

self.addEventListener('install', (e) => {
  e.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const key = url.origin + url.pathname.replace(/index\.html$/, '');
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(key, copy));
          }
          return res;
        })
        .catch(async () => (await caches.match(key, { ignoreVary: true, ignoreSearch: true })) || caches.match('./', { ignoreVary: true })),
    );
    return;
  }
  e.respondWith(
    caches.match(req, { ignoreVary: true }).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
