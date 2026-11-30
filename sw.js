// BufferMaker — service worker (fonctionnement hors ligne).
// Copyright (C) 2026 BridgEnzo — GPL-3.0-or-later.
// Incrémenter CACHE à chaque version publiée pour forcer la mise à jour des fichiers.
const CACHE = 'buffermaker-v1.0.0';
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css', './js/products.js', './js/chem.js', './js/app.js',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png', './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Page, scripts et styles locaux : réseau d'abord (mises à jour), cache si hors ligne.
  if (req.mode === 'navigate' || (url.origin === location.origin && /\.(js|css|webmanifest)$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(r => {
      const cp = r.clone();
      caches.open(CACHE).then(c => c.put(req.mode === 'navigate' ? './index.html' : req, cp));
      return r;
    }).catch(() => caches.match(req.mode === 'navigate' ? './index.html' : req)));
    return;
  }
  // Icônes et polices : cache d'abord.
  if (url.origin === location.origin || url.host.endsWith('fonts.googleapis.com') || url.host.endsWith('fonts.gstatic.com')) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return r;
    })));
  }
});
