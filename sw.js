// Версия кеша изменяется при обновлении файлов приложения.
const CACHE_NAME = "krug-pwa-v2";
const PRECACHE = [
  "./",
  "./cart.html",
  "./catalog.html",
  "./checkout.html",
  "./contacts.html",
  "./css/style.css",
  "./images/anna.svg",
  "./images/dessert.svg",
  "./images/drink.svg",
  "./images/four-cheese.svg",
  "./images/garden.svg",
  "./images/icon-192.png",
  "./images/icon-512.png",
  "./images/icon.svg",
  "./images/maksim.svg",
  "./images/map.svg",
  "./images/margherita.svg",
  "./images/meat.svg",
  "./images/mushroom.svg",
  "./images/olga.svg",
  "./images/pepperoni.svg",
  "./images/snack.svg",
  "./index.html",
  "./js/app.js",
  "./js/products.js",
  "./manifest.webmanifest",
  "./product-dessert.html",
  "./product-drink.html",
  "./product-four-cheese.html",
  "./product-garden.html",
  "./product-margherita.html",
  "./product-meat.html",
  "./product-mushroom.html",
  "./product-pepperoni.html",
  "./product-snack.html",
  "./soon.html",
  "./team.html"
];

// При установке кешируются все страницы, стили, скрипты и изображения.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting())
  );
});

// Удаляются исключительно устаревшие версии кеша данного приложения.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key.startsWith("krug-pwa-") && key !== CACHE_NAME)
        .map(key => caches.delete(key))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

  // Навигация: при отсутствии сети используется сохранённая страница.
  if (request.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(request, response.clone());
        return response;
      } catch {
        const offline = await cache.match(request, { ignoreSearch: true });
        return offline || await cache.match(new URL("index.html", self.registration.scope).href);
      }
    })());
    return;
  }

  // CSS, изображения, JS и прочие локальные ресурсы: сначала кеш.
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
