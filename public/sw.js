// Service worker Epic Travel: stránky ze sítě (offline z cache), obrázky a styly z cache
const VERSION = 'et-v2';
const PAGES = 'pages-' + VERSION;
const ASSETS = 'assets-' + VERSION;
const PRECACHE = ['/', '/zajezdy/', '/kontakt/', '/offline/', '/logo.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.endsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin')) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then((res) => {
      const copy = res.clone();
      caches.open(PAGES).then((c) => c.put(req, copy));
      return res;
    }).catch(() => caches.match(req).then((r) => r || caches.match('/offline/'))));
    return;
  }
  if (/\.(webp|png|jpg|jpeg|svg|css|js|woff2?)$/i.test(url.pathname)) {
    // stale-while-revalidate: hned z cache, na pozadí stáhne novou verzi
    e.respondWith(caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(ASSETS).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    }));
  }
});
