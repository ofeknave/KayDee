// בכל עדכון של האתר מעלים את המספר בארבעה מקומות: CACHE כאן, data-v וה־?v= ב־index.html, ו־VERSION ב־app.js.
// מטמון בסיסי כדי שהאתר ייפתח מהר וגם כמסך בית בטלפון. הנתונים עצמם תמיד חיים.
const CACHE = 'studio-revital-v13';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'data.js', 'app.js', 'icon.svg', 'icon-180.png', 'icon-512.png', 'wordmark.svg', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('studio-revital-') && k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
// קודם רשת, ואם אין — מהמטמון (כך עדכונים מגיעים מיד). no-cache: לא להסתפק בעותק הישן שהדפדפן שומר ל־10 דקות
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.mp3')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
