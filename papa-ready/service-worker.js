/* Service Worker · papa-ready · 离线缓存 */

const CACHE_NAME = 'papa-ready-v1.0.0';

const STATIC_ASSETS = [
  './',
  './index.html',
  './search.html',
  './qa.html',
  './browse.html',
  './checklist.html',
  './emergency.html',
  './checkups.html',
  './settings.html',
  './about.html',
  './manifest.json',
  './assets/styles.css',
  './assets/app.js',
  './assets/search.js',
  './assets/fuse.min.js',
  './assets/icons/favicon.svg',
  './assets/icons/icon-192.svg',
  './assets/icons/icon-512.svg',
  // 内容数据（相对路径上一级）
  '../content/qa.json',
  '../content/synonyms.json',
  '../content/checklist-mom.json',
  '../content/checklist-baby.json',
  '../content/checklist-newborn.json',
  '../content/emergency.json',
  '../content/checkups.json',
  '../content/weekly.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      // 单独 add 失败不影响整体
      return Promise.all(
        STATIC_ASSETS.map(url => cache.add(url).catch(err => {
          console.warn('cache failed for', url, err);
        }))
      );
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(names => Promise.all(
      names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  // cache-first 策略
  e.respondWith(
    caches.match(req).then(cached => {
      if (cached) return cached;
      return fetch(req).then(res => {
        if (!res || res.status !== 200) return res;
        const clone = res.clone();
        caches.open(CACHE_NAME).then(cache => cache.put(req, clone));
        return res;
      }).catch(() => {
        // 离线 fallback
        if (req.mode === 'navigate') {
          return caches.match('./index.html');
        }
      });
    })
  );
});
