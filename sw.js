/* Keeps the app's own files on the phone so it opens without internet.
   It never touches your money data: that is in IndexedDB, which this file does not use.
   When any app file changes, raise VERSION. The app then offers the update. */
const VERSION = '4.4.1', CACHE = 'money-app-' + VERSION;
const FILES = ['./', 'index.html', 'app.css', 'main.js', 'i18n.js', 'more.js', 'debts.js', 'parse.js', 'util.js', 'model.js', 'db.js', 'store.js', 'finance.js', 'analytics.js', 'backup.js', 'lock.js', 'native.js', 'pwa.js', 'charts.js', 'currency.js', 'screens.js', 'sheets.js', 'sample.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.startsWith('money-app-') && n !== CACHE).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('message', e => { if (e.data === 'update') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  if (r.url.split(/[?#]/)[0].endsWith('/privacy.html')) return; // a page of its own, always read from the site
  e.respondWith(caches.open(CACHE).then(async c => (await c.match(r, { ignoreSearch: true })) || (r.mode === 'navigate' && await c.match('index.html')) || fetch(r)));
});
