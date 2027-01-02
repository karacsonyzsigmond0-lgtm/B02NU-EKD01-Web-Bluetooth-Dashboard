// E-bike Cockpit – telepíthetőség és net nélküli indulás
const CACHE = 'cockpit-v1';
const OWN = ['./', 'manifest.json', 'icon-192.png', 'icon-512.png'];
const CDN = [
  'https://cdn.tailwindcss.com/',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css',
  'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js',
];
const CDN_HOSTS = ['cdn.tailwindcss.com', 'cdnjs.cloudflare.com', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(async (c) => {
    await c.addAll(OWN);
    await Promise.allSettled(CDN.map(async (u) => c.put(u, await fetch(u, { mode: 'no-cors' }))));
    await self.skipWaiting();
  }));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cockpit-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const keep = async (req, res) => {
  if (res.ok || res.type === 'opaque') await (await caches.open(CACHE)).put(req, res.clone());
  return res;
};

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (url.origin === location.origin) {
    // saját fájlok: először a hálózat (így a frissítés rögtön látszik), ha nincs net, a mentett
    const net = fetch(req, { cache: 'no-cache' }).then((res) => keep(req, res));
    const saved = () => caches.match(req, { ignoreSearch: true });
    const slow = new Promise((resolve) => setTimeout(resolve, 3000)).then(saved);
    e.respondWith(Promise.race([net, slow.then((r) => r || net)]).catch(async () => (await saved()) || Response.error()));
    e.waitUntil(net.catch(() => {}));
  } else if (CDN_HOSTS.includes(url.hostname)) {
    // külső könyvtárak: a mentett azonnal, a háttérben frissül
    const net = fetch(req).then((res) => keep(req, res));
    e.respondWith(caches.match(req).then((r) => r || net));
    e.waitUntil(net.catch(() => {}));
  }
  // a térkép, a keresés és az útvonaltervezés mindig a hálózatról jön
});
