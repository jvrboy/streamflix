self.__PRECACHE__ = [];
/* StreamFlix service worker — offline app shell + asset cache */
const VERSION = 'streamflix-v2.15.0';
const PRECACHE = self.__PRECACHE__ || [];
const SHELL = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
  '/brand/logo-96.png',
  '/brand/logo-512.png',
  '/brand/apple-touch-icon.png',
  '/brand/favicon-32.png',
  '/fonts/Inter-normal.woff2',
  '/fonts/SpaceGrotesk-normal.woff2',
  '/fonts/InstrumentSerif-normal.woff2',
  ...PRECACHE,
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

const cacheFirst = async (request) => {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response && response.status === 200 && response.type === 'basic') {
    const copy = response.clone();
    caches.open(VERSION).then(cache => cache.put(request, copy));
  }
  return response;
};

const networkFirst = async (request) => {
  try {
    const response = await fetch(request);
    const copy = response.clone();
    caches.open(VERSION).then(cache => cache.put('/index.html', copy));
    return response;
  } catch (error) {
    return (await caches.match('/index.html')) || (await caches.match('/')) || Response.error();
  }
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(networkFirst(request));
    return;
  }
  if (/\.(?:js|css|mp4|jpg|jpeg|png|webp|woff2?|svg)$/.test(url.pathname) || url.pathname.startsWith('/assets/')) {
    event.respondWith(cacheFirst(request));
  }
});
