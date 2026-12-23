// Offline support: the guide keeps working without network (prepaid data, no Wi-Fi).
// Texts and code: network first, so changes show up at once; the cache is only the fallback.
// Fonts and images rarely change: cache first.
// Raise CACHE when files are renamed or removed, so old copies are dropped.

const CACHE = 'morsbach-guide-v3';
const LANGS = ['de', 'uk', 'en', 'ar'];  // same as in app.js, for the topic files below

const SHELL = [
    './',
    'index.html',
    'app.js',
    'style.css',
    'impressum.html',
    'manifest.webmanifest',
    'content/ui.json',
    'content/topics.json',
    'fonts/noto-sans-latin-400.woff2',
    'fonts/noto-sans-latin-700.woff2',
    '../LogoMorsbach.png'
];

// Topic files that exist in some languages only: whatever loads is kept.
async function cacheTopicFiles(cache) {
    const data = await (await fetch('content/topics.json')).json();
    const files = [];
    const collect = topics => topics.forEach(t => {
        if (t.bodyFile) LANGS.forEach(l => files.push(t.bodyFile.replace('{lang}', l)));
        collect(t.children || []);
    });
    collect(data.topics);
    await Promise.all(files.map(f => cache.add(f).catch(() => {})));
}

self.addEventListener('install', event => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        await cache.addAll(SHELL);
        await cacheTopicFiles(cache).catch(() => {});
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', event => {
    event.waitUntil((async () => {
        for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
        await self.clients.claim();
    })());
});

// On the first visit the page loads its fonts before this worker runs. The page then sends
// the files it already has, so only the fonts of the chosen language end up in the cache.
self.addEventListener('message', event => {
    if (!Array.isArray(event.data?.cache)) return;
    const urls = event.data.cache.filter(u => new URL(u).origin === location.origin);
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE);
        for (const u of urls) if (!(await cache.match(u))) await cache.add(u).catch(() => {});
    })());
});

self.addEventListener('fetch', event => {
    const url = new URL(event.request.url);
    if (event.request.method !== 'GET' || url.origin !== location.origin) return;
    const cacheFirst = /\.(woff2|png|jpe?g|svg)$/.test(url.pathname);
    event.respondWith(cacheFirst ? fromCache(event.request) : fromNetwork(event.request));
});

async function fromNetwork(request) {
    const cache = await caches.open(CACHE);
    try {
        const response = await fetch(request);
        if (response.ok) cache.put(request, response.clone());
        return response;
    } catch (e) {
        // ignoreSearch: "?lang=uk" is the same page as "./"
        const cached = await cache.match(request, { ignoreSearch: true });
        if (cached) return cached;
        // Like a missing file, so the page can fall back to the German text if that is cached
        return new Response('', { status: 504, statusText: 'Offline' });
    }
}

async function fromCache(request) {
    const cached = await caches.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
    return response;
}
