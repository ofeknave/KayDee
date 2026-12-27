// מטמון בסיסי כדי שהאתר ייפתח מהר וגם כמסך בית בטלפון. הנתונים עצמם תמיד חיים.
const CACHE = 'studio-revital-v4';
const FILES = ['./', 'index.html', 'style.css', 'config.js', 'data.js', 'app.js', 'icon.svg', 'icon-180.png', 'icon-512.png', 'wordmark.svg', 'manifest.json'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('studio-revital-') && k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
// קודם רשת, ואם אין — מהמטמון (כך עדכונים מגיעים מיד)
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.endsWith('.mp3')) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
