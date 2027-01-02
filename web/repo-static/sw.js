/* novel.global, the offline cache.
   The app itself: network first, so an edit to config.js or examples.js shows on the next load; the cached copy when there is no signal.
   Its libraries and type (vendor/): kept first, since they change only with a release, and a release renames the cache.
   Imagery, land and photos: kept once seen. Live data: network first, the last answer when offline. Since stage 4 iNaturalist and
   OpenStreetMap come through novel.global's own /api/inat/ and /api/osm, and photographs through /api/img: kept the same way */
const V = 'da-v493';
const SHELL = ['./', 'index.html', 'base.css', 'base.js', 'aura.css', 'aura.js', 'home.css', 'home.js', 'base-db.json', 'studio', 'style.css', 'config.js', 'at.js', 'home-back.js', 'info.js', 'bookclub-card.svg', 'class-card.svg', 'cards/species.svg', 'cards/noticings.svg', 'cards/conifers.svg', 'noticings', 'noticings.js', 'conifers', 'pinetum', 'pinetum-guide', 'pinetum-history', 'vendor/lottie_light.min.js', 'pinetum-history/cone.json', 'pinetum-history/cone.webp', 'pinetum-history/1984.webp', 'pinetum-history/2026.webp', 'pinetum-photos', 'pinetum-land.js', 'pinetum-pages.js?v=493', 'pinetum-more/grow.webp', 'pinetum-more/kinds.webp', 'pinetum-more/photos.webp', 'pinetum-more/story.webp', 'pinetum-more/v-hills.webp', 'pinetum-more/v-land.webp', 'pinetum-more/v-photo.webp', 'pinetum-more/v-plan.webp', 'pinetum-more/walks.webp', 'pinetum-cone.svg', 'pinetum-192.png', 'pinetum.webmanifest', 'tree-art.js?v=493', 'conifers.js?v=493', 'map-ui.css?v=493', 'pinetum-look.css?v=493', 'vendor/newsreader.woff2', 'vendor/newsreader-italic.woff2', 'map-walks.js?v=493', 'map-face.js?v=493', 'pinetum-lidar.json', 'pinetum-ground.jpg', 'pinetum-art.webp', 'pinetum-bare.webp', 'pinetum-contours.png', 'pinetum-1994.json', 'pinetum-trees.json', 'pinetum-height.png', 'farm', 'farm.js?v=493', 'farm-core.js?v=462', 'farm-marks.js?v=462', 'farm-air.js', 'pics.js', 'farm-in.js', 'farm-trees.bin', 'farm-map.json', 'farm-ground.png', 'farm-all.webp', 'farm.webmanifest', 'vendor/d3-contour.js', 'cards/sis.svg', 'cards/fai.svg', 'cards/make.svg', 'places.js', 'examples.js', 'field.js', 'briefs.js', 'marks.js', 'app.js', 'away.js', 'vendor/maplibre-gl.js', 'vendor/maplibre-gl.css', 'vendor/qrcode.js', 'ladder.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'printer-top.jpg', 'twin', 'twin.js', 'isle-art.js', 'card-art.js', 'twin-theme.js', 'mesh.js', 'parts.js', 'vendor/rough.js', 'islands', 'islands.js', 'archipelagos', 'archipelagos.js', 'bench', 'bench.js', 'bench-plus.js', 'bench-plus.css', 'play-kit.js', 'play-kit.css', 'starters.js', 'island', 'kit', 'build-a-solar-printer.txt', 'paper', 'paper.js', 'leave.js', 'tex.svg', 'tex-192.png'];
const KEEP = /arcgisonline\.com|elevation-tiles-prod|inaturalist-open-data|static\.inaturalist\.org/;
const LIVE = /api\.inaturalist\.org|open-meteo\.com|overpass|data\.melbourne\.vic\.gov\.au/;
const OWN_LIVE = /^\/api\/(inat\/|osm$|posters$)/, OWN_KEEP = /^\/api\/(img|posters\/[A-Za-z0-9_-]+)$/;   // the wall of posters: its list fresh, each poster kept once seen
const MAX_KEPT = 3000;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(`${V}-shell`).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
/* a release lets go of the old caches, but not the conifer list's land, kept for a walk with no signal */
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => !k.startsWith(V) && (!k.startsWith('conifers-') || /^conifers-farm-v[12]$/.test(k))).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
async function trim(cache) {
  const keys = await cache.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_KEPT))) await cache.delete(k);
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const own = url.origin === location.origin;
  /* the app's own server and the approval page are never kept (stories waiting for approval stay off every device), but for the
     open data it passes on */
  if (own && !OWN_LIVE.test(url.pathname) && !OWN_KEEP.test(url.pathname) && (url.pathname.startsWith('/api/') || url.pathname.startsWith('/admin'))) return;
  /* the farm's map: drawn once, kept first (its own cache, let go of only when the drawing changes) */
  if (own && url.pathname.startsWith('/farm-t/')) {
    e.respondWith(caches.open('conifers-farm-v3').then(async c => (await c.match(url.pathname)) || fetch(req).then(r => { if (r.ok) c.put(url.pathname, r.clone()); return r; }).catch(() => Response.error())));
    return;
  }
  /* the land in 3D and the old photographs: kept once seen, from release to release */
  if (own && /^\/pinetum-(land|photos)\/.+\.(webp|png|bin)$/.test(url.pathname)) {
    e.respondWith(caches.open('conifers-land-v1').then(async c => (await c.match(url.pathname)) || fetch(req).then(r => { if (r.ok) c.put(url.pathname, r.clone()); return r; }).catch(() => Response.error())));
    return;
  }
  if (own && !url.pathname.startsWith('/api/')) {
    e.respondWith((async () => {
      const c = await caches.open(`${V}-shell`);
      /* code named with its release (?v=) is only ever met by that same release, so a slow signal cannot give a new page old code; with no
         signal at all, any kept copy is better than none */
      const ver = url.searchParams.has('v'), hit = await c.match(req, { ignoreSearch: !ver });
      /* the libraries and type change only with a release, and each release renames the cache: kept first */
      if (hit && url.pathname.startsWith('/vendor/')) return hit;
      const net = fetch(req).then(r => { if (r.ok && !/private/.test(r.headers.get('cache-control') || '')) c.put(req, r.clone()); return r; });
      if (!hit) return net.catch(async () => (ver && await c.match(req, { ignoreSearch: true })) || Response.error());
      const slow = new Promise(res => setTimeout(() => res(hit), 3500));
      return Promise.race([net.catch(() => hit), slow]);
    })());
    return;
  }
  if (KEEP.test(url.host + url.pathname) || (own && OWN_KEEP.test(url.pathname))) {
    e.respondWith(caches.open(`${V}-kept`).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      try {
        const r = await fetch(req);
        if (r.ok) { c.put(req, r.clone()); if (Math.random() < 0.02) trim(c); }
        return r;
      } catch (err) { return Response.error(); }
    }));
    return;
  }
  if (LIVE.test(url.host) || (own && OWN_LIVE.test(url.pathname))) {
    e.respondWith(caches.open(`${V}-live`).then(async c => {
      try { const r = await fetch(req); if (r.ok) c.put(req, r.clone()); return r; }
      catch (err) { return (await c.match(req)) || Response.error(); }
    }));
  }
});
