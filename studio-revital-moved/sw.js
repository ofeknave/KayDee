// האתר עבר ל־studiorevital.web.app. מנקה את מה שהאתר הישן שמר במכשיר, ומסיר את עצמו.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('studio-revital-')).map((k) => caches.delete(k)))).then(() => self.registration.unregister())));
