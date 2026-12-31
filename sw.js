'use strict';
// ShelfReady offline shell: cache the app, never candidate/seller photos.
// Network-first for code so updates land; cache fallback keeps it working
// in aeroplane mode after the first load.
var CACHE = 'shelfready-v2';
var SHELL = ['./', 'index.html', 'styles.css', 'core.js', 'app.js',
  'logo-mark.svg', 'favicon.svg', 'manifest.webmanifest',
  'proofs/backpack-before.jpg', 'proofs/backpack-after.jpg',
  'proofs/kurti-before.jpg', 'proofs/kurti-after.jpg',
  'proofs/shoe-before.jpg', 'proofs/shoe-after.jpg'];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.allSettled(SHELL.map(function (u) { return c.add(u); }));
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone();
    caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () { return caches.match(e.request); }));
});
