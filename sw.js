// BufferMaker — service worker (fonctionnement hors ligne).
// Copyright (C) 2026 BridgEnzo — AGPL-3.0-or-later.
// Les scripts et styles portent la version dans leur adresse (?v=) : une page neuve ne peut
// pas charger un ancien fichier resté en cache. tests/release.test.js vérifie la cohérence.
const VERSION = '3.0.0', V = `?v=${VERSION}`, CACHE = `buffermaker-v${VERSION}`;
const CORE = [
  './', './index.html', './manifest.webmanifest',
  './css/app.css' + V, './js/products.js' + V, './js/chem.js' + V, './js/recipes.js' + V,
  './js/knowledge.js' + V, './js/glass.js' + V, './js/ui.js' + V, './js/app.js' + V, './js/recipes-ui.js' + V, './js/pages.js' + V, './js/notebook.js' + V, './js/example.js' + V,
  './assets/fonts/bm-cond-500.woff2', './assets/fonts/bm-cond-600.woff2', './assets/fonts/bm-sans-500.woff2', './assets/fonts/bm-sans-600.woff2',
  './assets/icons/icon-192.png', './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png', './assets/icons/apple-touch-icon.png'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Page, scripts et styles : réseau d'abord, mais le cache prend le relais après 2,5 s
  // (Wi-Fi de labo faible) et une réponse en erreur ou redirigée n'est jamais mise en cache.
  if (req.mode === 'navigate' || (url.origin === location.origin && /\.(js|css|webmanifest)$/.test(url.pathname))) {
    const key = req.mode === 'navigate' ? './index.html' : req;
    const net = fetch(req).then(r => {
      if (r.ok && !r.redirected && r.type === 'basic') { const cp = r.clone(); caches.open(CACHE).then(c => c.put(key, cp)); return r; }
      return caches.match(key).then(hit => hit || r);
    });
    const slow = new Promise(res => setTimeout(res, 2500)).then(() => caches.match(key));
    e.respondWith(Promise.race([net.catch(() => null), slow]).then(r => r || caches.match(key)).then(r => r || net));
    return;
  }
  // Icônes et polices (embarquées) : cache d'abord.
  if (url.origin === location.origin) {
    e.respondWith(caches.match(req).then(hit => hit || fetch(req).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { const cp = r.clone(); caches.open(CACHE).then(c => c.put(req, cp)); }
      return r;
    })));
  }
});
