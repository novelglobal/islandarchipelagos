// End-to-end check of dist/ in headless Chromium (software WebGL). Every outside host is mocked.
import { chromium } from 'playwright';
import zlib from 'node:zlib';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { observations, businesses, demTile, satTile, photo, ensemble, forecast, com, sensors, historic } from './fixtures.mjs';
import { createTestHarness } from 'wrangler';
const require = createRequire(import.meta.url);
const jsQR = require('jsqr');
const sharp = require('sharp');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const DIST = path.join(ROOT, 'dist');
const SHOTS = path.join(ROOT, 'test/shots'); if (!process.env.KEEP) fs.rmSync(SHOTS, { recursive: true, force: true }); fs.mkdirSync(SHOTS, { recursive: true });
/* the pinetum's one bar and its one panel over the map: the bar is out of the way on a phone while a panel or a card is open; every list, the guide and the old
   maps are faces of that panel, with ‹ back and × to the map as it was */
const UI = { shut: async p => { for (let i = 0; i < 3 && await p.evaluate(() => { const b = !document.getElementById('lg').hidden ? document.querySelector('#lg .lgz') : document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); return !!b; }); i++) await sleep(300); },
  nav: async (p, n) => { const f = await p.evaluate(() => { const l = document.getElementById('lg'); return l.hidden ? '' : l.dataset.face; }), up = { add: 'key', i: 'key', kinds: 'find', walks: 'key', list: 'key', old: 'key', look: 'key', guide: 'key', save: 'key' }; if (!await p.locator('#nav').isVisible() || f) await UI.shut(p); if (f && (up[f] || f) === n) return; await p.click(`#nav [data-n="${n}"]`); await sleep(200); },
  more: async p => { await UI.nav(p, 'key'); }, key: async p => { if (!await p.locator('#lgc').isVisible()) { await UI.shut(p); await UI.nav(p, 'key'); } }, face: async (p, f) => { await UI.key(p); await p.click(`#lgc [data-go="${f}"]`); await sleep(250); },
  jobs: async p => { if (!await p.locator('#lgc [data-go="add"]').isVisible()) await UI.key(p); await p.click('#lgc [data-go="add"]'); await sleep(150); }, about: async p => { if (!await p.locator('#lgc [data-fb]').isVisible()) await UI.key(p); await p.click('#lgc [data-fb]'); await sleep(150); },
  list: async p => { if (!await p.locator('#list1').isVisible()) { if (!await p.locator('#fnl [data-t="all"]').isVisible()) { await UI.shut(p); await UI.nav(p, 'find'); } await p.click('#fnl [data-t="all"]'); await sleep(200); } await p.click('.kds [data-s="all"]'); await sleep(200); }, q: async (p, t) => { await p.evaluate(t => { const q = document.getElementById('q'); q.value = t; q.dispatchEvent(new Event('input', { bubbles: true })); }, t); await sleep(120); }, map: async p => { if (await p.locator('#lg').isVisible()) await p.click('#lg .lgz'); await sleep(300); },
  ten: async p => { await UI.face(p, 'walks'); await p.click('#fxb [data-wk="ten"]'); await sleep(900); await p.click('#pk [data-a="kten"]'); await sleep(400); }, rec: async p => { if (await p.locator('#sh').isVisible()) { await p.click('#rec'); return; } if (!await p.locator('#neb').isVisible()) { await UI.shut(p); await UI.nav(p, 'new'); } await sleep(250); await p.click('#neb [data-e="tree"]'); }, whole: async p => { await UI.shut(p); for (let i = 0; i < 6 && !await p.locator('#me').isVisible(); i++) await sleep(250); if (await p.locator('#me').isVisible()) await p.click('#me'); }, find: async (p, q) => { if (!await p.locator('#q').isVisible()) { await UI.shut(p); await UI.nav(p, 'find'); } await p.fill('#q', q); await sleep(250); await p.locator('#fnr button').first().click(); await sleep(1300); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))); } };
/* the farm map's own ways: one bar, one SAVE at the foot of a panel, ADD HERE on what is open, and every layer behind MORE */
const FM = { W: { 'MORE': 'more|every other kind of record|add more details', 'ADD ANIMALS': 'add animals|put animals here', 'MOVE ANIMALS HERE': 'put animals here', 'PLACE ON MAP': 'add to the map', SURE: 'yes, remove it', 'ANOTHER PHONE': 'use this farm on another phone', 'SHOW EVERYONE': 'show this farm to everyone' },
  rx: (t, end = '$') => new RegExp('^\\s*(?:' + (FM.W[t] || String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')) + ')\\s*' + end, 'i'),
  off: w => w.evaluate(() => { let n = 0; while (!document.getElementById('lg').hidden && n++ < 9) document.querySelector('#lg [data-a="close"]').click(); }).then(() => sleep(200)),
  /* SAVE where something is being written, ADD HERE on a paddock, animals or a thing, else the bar's ADD */
  rec: async w => { for (const q of ['#sv', '#lg [data-a="addH"]', '#ft [data-a="lg"]', '#rec']) if (await w.locator(q).isVisible().catch(() => false)) return w.click(q, { timeout: 5000 }); await FM.off(w); return w.click('#rec', { timeout: 5000 }); },
  add: async w => { await FM.off(w); return w.click('#rec', { timeout: 5000 }); },
  nav: async (w, n) => { await FM.off(w); await sleep(150); await w.click('#nav [data-n="' + n + '"]', { timeout: 5000 }); await sleep(350); },
  seg: async (w, v) => { await FM.nav(w, 'find'); await w.click('#lg [data-a="seg"][data-v="' + v + '"]', { timeout: 5000 }); await sleep(250); },
  more: async (w, a, v) => { await FM.nav(w, 'more'); await w.locator('#lg [data-a="' + a + '"]' + (v ? '[data-v="' + v + '"]' : '')).first().click({ timeout: 5000 }); await sleep(300); },
  layer: async (w, g) => { await FM.more(w, 'looks'); return w.locator('#lg [data-a="ly"][data-v="' + g + '"]'); } };
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean); const run = name => (!ONLY.length && name !== 'dbg') || ONLY.includes(name);
/* the water OpenStreetMap would give: a bend of river between its two banks (120 m apart), and a pond */
const WATER = { elements: [
  { type: 'way', tags: { waterway: 'river', name: 'Yarra River' }, geometry: [[-37.8200, 144.9550], [-37.8210, 144.9600], [-37.8205, 144.9650], [-37.8190, 144.9700]].map(([lat, lon]) => ({ lat, lon })) },
  { type: 'relation', tags: { natural: 'water', water: 'river' }, members: [-0.00054, 0.00054].map(o => ({ type: 'way', role: 'outer', geometry: [[-37.8200, 144.9550], [-37.8210, 144.9600], [-37.8205, 144.9650], [-37.8190, 144.9700]].map(([lat, lon]) => ({ lat: lat + o, lon })) })) },
  { type: 'way', tags: { natural: 'water', water: 'pond' }, geometry: [[-37.7813, 144.9430], [-37.7810, 144.9438], [-37.7816, 144.9441], [-37.7819, 144.9433], [-37.7813, 144.9430]].map(([lat, lon]) => ({ lat, lon })) },
] };
const OBS = observations(230); const BIZ = businesses(); const HIST = [historic(1), historic(2)];
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.md': 'text/markdown' };
const cache = new Map(); const unexpected = new Set(); const direct = new Set();
const BASE_CONFIG = fs.readFileSync(path.join(DIST, 'config.js'), 'utf8');
/* the app's own server: the real Worker with a fresh local database, behind https://oan.test/api/ */
const ADMIN_KEY = 'test-admin-key-not-a-real-one';
const apiServer = createTestHarness({ root: ROOT, workers: [{ configPath: './wrangler.jsonc', secrets: { ADMIN_KEY, NO_NET: '1' } }] });
const API_O = (await apiServer.listen()).url.origin;
const admin = async (p, body) => { const r = await apiServer.fetch(new URL('/api/admin/' + p, API_O), { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${ADMIN_KEY}`, 'content-type': 'application/json', origin: API_O }, body: body ? JSON.stringify(body) : undefined }); return r.json(); };

async function wire(ctx, { inat = true, config = BASE_CONFIG, tmax = 33, night = 0, worst = 30, ens = true, comOK = true, overpass = true, net = { down: false }, first = false, nocode = false, dark = false, front = false, journey = false, plain = false, survey = false } = {}) {
  /* the label a first visit meets is put away, so each check sees the page under it */
  await ctx.addInitScript(() => { try { localStorage.setItem('da.label.never', '1'); } catch (e) { /* none */ } });
  /* the studio, the back of every page, unless a check is about the fronts */
  /* the radar stays where it is pinned, unless a check is about a first visit */
  /* and by day (night is the default), unless a check is about the night */
  /* and the first visit's simple way through already walked, unless a check is about the journey itself */
  if (!first) await ctx.addInitScript(p => { try { if (!localStorage.getItem('da.prefs')) localStorage.setItem('da.prefs', p); } catch (e) { /* no storage */ } }, (dark ? '{"found":true,"start2":true,"night":true,"time":false,"placed":true,"journey":4' : '{"found":true,"start2":true,"night":false,"time":false,"placed":true,"journey":4') + (front ? '}' : ',"face":{"0":"back","1":"back","2":"back"}}'));
  else if (!journey) await ctx.addInitScript(() => { try { if (!localStorage.getItem('da.prefs')) localStorage.setItem('da.prefs', '{"journey":4}'); } catch (e) { /* no storage */ } });
  /* the studio's devices as built, unless a check is about the plain studio (after the prefs above, so they still stand) */
  if (!plain) await ctx.addInitScript(() => { try { localStorage.setItem('da.devices.v2', '1'); } catch (e) { /* no storage */ } });
  /* a code printed at a printer on this phone (proof of presence: the devices open), unless a check is about a phone without one */
  if (!nocode) await ctx.addInitScript(() => { try { if (localStorage.getItem('da.who.ok') == null) localStorage.setItem('da.who.ok', '1'); } catch (e) { /* no storage */ } });
  /* the Country's veil over El Niño's map already seen (it holds the screen a few moments the first time) */
  await ctx.addInitScript(() => { try { if (localStorage.getItem('da.aura.sov') == null) localStorage.setItem('da.aura.sov', '1'); } catch (e) { /* no storage */ } });
  /* the site goes round to iNaturalist after eight seconds with no answer; here the answer always comes, and only a busy machine is slow: the wait is made longer, so the machine's queue is not taken for the site's silence */
  await ctx.addInitScript(() => { const t = AbortSignal.timeout.bind(AbortSignal); AbortSignal.timeout = n => t(n === 8000 ? 60000 : n); });
  await ctx.route('**/*', async route => {
    const url = route.request().url(); let u = new URL(url);
    if (u.protocol === 'data:' || u.protocol === 'blob:') return route.continue();
    /* stage 4: the browser asks novel.global for iNaturalist and OpenStreetMap, and the same stand-in answers come back; a browser
       asking either directly is noted, and fails the run */
    if ((u.host === 'api.inaturalist.org' && inat) || (u.host.includes('overpass') && overpass)) direct.add(u.host);   // asked directly while novel.global was answering
    const own = u.host === 'oan.test' || u.host === 'novel.global';
    if (own && u.pathname.startsWith('/api/inat/')) u = new URL('https://api.inaturalist.org/v1/' + u.pathname.slice('/api/inat/'.length) + u.search);
    else if (own && u.pathname === '/api/osm') u = new URL('https://overpass-api.de/api/interpreter?data=' + (u.searchParams.get('q') === 'water' ? 'waterway' : 'places'));
    if (net.down) return route.abort('internetdisconnected');
    /* the pinetum's survey is left out, so a tree recorded in a check is the only one; its own check (ONLY=survey) has it */
    if (own && u.pathname === '/pinetum-trees.json' && !survey) return route.fulfill({ status: 200, body: '{}', headers: { 'content-type': 'application/json' } });
    const ok = (body, type, extra = {}) => route.fulfill({ status: 200, body, headers: { 'content-type': type, 'access-control-allow-origin': '*', ...extra } });
    const json = o => ok(JSON.stringify(o), 'application/json');
    /* the conifer list's map: a stand-in height grid, and a track and the pinetum's edge as the ground */
    { const o1 = new URL(url); if (own && o1.pathname === '/api/terrain') { const tx = +o1.searchParams.get('x'), ty = +o1.searchParams.get('y'), raw = Buffer.alloc(256 * (1 + 256 * 3));
        for (let y = 0; y < 256; y++) { raw[y * 769] = 0; for (let x = 0; x < 256; x++) { const gx = tx * 256 + x, gy = ty * 256 + y, h = 450 + 60 * Math.sin(gx / 90) * Math.cos(gy / 110) + (gy % 5000) * 0.01, v = h + 32768, o = y * 769 + 1 + x * 3; raw[o] = Math.floor(v / 256); raw[o + 1] = Math.floor(v) % 256; raw[o + 2] = Math.floor((v % 1) * 256); } }
        const crc = b => { let c = ~0; for (const v of b) { c ^= v; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; } return ~c >>> 0; }, ch = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]), c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
        const ih = Buffer.alloc(13); ih.writeUInt32BE(256, 0); ih.writeUInt32BE(256, 4); ih[8] = 8; ih[9] = 2;
        return route.fulfill({ status: 200, body: Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ch('IHDR', ih), ch('IDAT', zlib.deflateSync(raw)), ch('IEND', Buffer.alloc(0))]), headers: { 'content-type': 'image/png' } }); } }
    { const o0 = new URL(url); if (own && o0.pathname === '/api/elev') { const [ti, tj] = (o0.searchParams.get('t') || '0,0').split(',').map(Number); return json({ elements: [{ t: [ti, tj], h: Array.from({ length: 100 }, (_, k) => 400 + (ti + 4000) * 0 + Math.floor(k / 10) * 4 + (k % 10) * 2) }] }); }
      if (own && o0.pathname === '/api/osm' && o0.searchParams.get('q') === 'ground') return json({ elements: [{ type: 'way', tags: { highway: 'track' }, geometry: [{ lat: -39.8779, lon: 175.9637 }, { lat: -39.8791, lon: 175.9669 }] },
        { type: 'way', tags: { leisure: 'park', name: 'Rawhiti J. D. (Ian) McKean Pinetum' }, geometry: [{ lat: -39.8769, lon: 175.9637 }, { lat: -39.8769, lon: 175.9667 }, { lat: -39.8799, lon: 175.9667 }, { lat: -39.8799, lon: 175.9637 }, { lat: -39.8769, lon: 175.9637 }] }, { type: 'node', lat: -39.8781, lon: 175.9652, tags: { natural: 'tree' } }] }); }
    try {
      /* a photograph through novel.global: the same fake photograph, readable by the page */
      if ((u.host === 'oan.test' || u.host === 'novel.global') && u.pathname === '/api/img') {
        const m = (u.searchParams.get('u') || '').match(/photos\/(\d+)\/(\w+)\./); if (!m) return route.fulfill({ status: 400, body: 'u' });
        const size = { square: 75, small: 240, medium: 500, large: 1024 }[m[2]] || 240; const k = `p${m[1]}-${size}`; if (!cache.has(k)) cache.set(k, await photo(+m[1], size));
        return ok(cache.get(k), 'image/jpeg');
      }
      if ((u.host === 'oan.test' || u.host === 'novel.global') && u.pathname.startsWith('/api/')) {
        const rq = route.request(); const headers = { ...rq.headers(), origin: API_O }; delete headers.host;
        const r = await apiServer.fetch(new URL(u.pathname + u.search, API_O), { method: rq.method(), headers, body: rq.postDataBuffer() || undefined });
        /* no printer answers here: a phone's code counts as printed at one, unless a check is about a phone without one */
        if (!nocode && rq.method() === 'GET' && /^\/api\/mine\/[^/]+$/.test(u.pathname) && r.ok) { const j = await r.json(); j.printed = true; return route.fulfill({ status: 200, body: JSON.stringify(j), headers: { 'content-type': 'application/json' } }); }
        return route.fulfill({ status: r.status, body: Buffer.from(await r.arrayBuffer()), headers: Object.fromEntries(r.headers) });
      }
      if (u.host === 'oan.test' || u.host === 'novel.global') {
        let p = decodeURIComponent(u.pathname); if (p.endsWith('/')) p += 'index.html'; if (!path.extname(p) && fs.existsSync(path.join(DIST, p + '.html'))) p += '.html';   /* /studio is studio.html, as Cloudflare serves it */
        if (p === '/config.js' && config) return ok(config, MIME['.js']);
        const f = path.join(DIST, p);
        if (!f.startsWith(DIST) || !fs.existsSync(f)) return route.fulfill({ status: 404, body: 'not found' });
        return ok(fs.readFileSync(f), MIME[path.extname(f)] || 'application/octet-stream');
      }
      if (u.host === 'api.open-meteo.com') return json(forecast(tmax, night));
      if (u.host === 'ensemble-api.open-meteo.com') { if (!ens) return route.abort(); return json(ensemble(worst)); }
      if (u.host === 'data.melbourne.vic.gov.au') {
        if (!comOK) return route.abort();
        const ds = (u.pathname.match(/datasets\/([^/]+)/) || [])[1] || '';
        if (u.pathname.endsWith('/records')) return json(sensors());
        return json(com(ds));
      }
      if (u.host === 'api.inaturalist.org') {
        if (!inat) return route.abort();
        const tx = u.pathname.match(/\/taxa\/(\d+)$/);
        if (tx) return json({ total_results: 1, results: [{ id: +tx[1], name: 'Taxon ' + tx[1], observations_count: 1234, wikipedia_summary: '<p>The <b>test taxon</b> lives along the creeks of the inner north and feeds at dusk. It is seen most in summer.</p>', wikipedia_url: 'https://en.wikipedia.org/wiki/Test', conservation_statuses: +tx[1] % 3 === 0 ? [{ place: { name: 'Victoria' }, status_name: 'vulnerable' }] : [], establishment_means: { establishment_means: 'native' } }] });
        if (u.pathname.endsWith('/observations/histogram')) return json({ total_results: 12, results: { month_of_year: { 1: 9, 2: 7, 3: 5, 4: 3, 5: 1, 6: 0, 7: 1, 8: 2, 9: 4, 10: 8, 11: 12, 12: 10 } } });
        const m = u.pathname.match(/\/observations\/(\d+)$/);
        if (m) { const r = OBS.find(o => o.id === +m[1]); return json({ total_results: r ? 1 : 0, results: r ? [r] : [] }); }
        const d2 = u.searchParams.get('d2'); if (d2 && Date.now() - Date.parse(d2) > 300 * 864e5) { const y = Date.now() - Date.parse(d2) > 600 * 864e5 ? 1 : 0; return json({ total_results: HIST[y].length, results: HIST[y] }); }
        const page = +(u.searchParams.get('page') || 1), per = +(u.searchParams.get('per_page') || 200), above = +(u.searchParams.get('id_above') || 0);
        const tn = u.searchParams.get('taxon_name');
        const list = tn ? OBS.filter(o => o.taxon.name === tn || o.taxon.preferred_common_name === tn) : above ? OBS.filter(o => o.id > above).sort((a, b) => a.id - b.id) : OBS;
        return json({ total_results: list.length, page, per_page: per, results: list.slice((page - 1) * per, page * per) });
      }
      if (u.host === 's3.amazonaws.com' && u.pathname.includes('terrarium')) {
        const [z, x, y] = u.pathname.match(/terrarium\/(\d+)\/(\d+)\/(\d+)/).slice(1).map(Number);
        const k = 'd' + url; if (!cache.has(k)) cache.set(k, await demTile(z, x, y)); return ok(cache.get(k), 'image/png');
      }
      if (u.host === 'server.arcgisonline.com') {
        const [z, y, x] = u.pathname.match(/tile\/(\d+)\/(\d+)\/(\d+)/).slice(1).map(Number);
        const k = 's' + url; if (!cache.has(k)) cache.set(k, await satTile(z, x, y)); return ok(cache.get(k), 'image/jpeg');
      }
      /* one of LINZ's survey files, made small: an index and two squares, handed out by the bytes asked for */
      if (u.host === 'services.arcgis.com') return json({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { id: 1, appellation: 'Section 1 Block I Test SD', titles: 'WN1/1', affected_surveys: 'SO 1', parcel_intent: 'DCDB' }, geometry: { type: 'Polygon', coordinates: [[[175.95, -39.865], [175.99, -39.865], [175.99, -39.89], [175.95, -39.89], [175.95, -39.865]]] } }] });
      if (u.host.startsWith('nz-imagery.s3')) { const five = /_5000_/.test(u.pathname), k = 'linz' + five + u.pathname.slice(-9); if (!cache.has(k)) { const q = await sharp({ create: { width: 512, height: 512, channels: 3, background: '#3E7A4A' } }).webp().toBuffer(), b = Buffer.alloc(4096 + q.length), T = [[256, 3, 1, five ? 480 : 960], [257, 3, 1, five ? 720 : 1440], [259, 3, 1, 50001], [322, 3, 1, 512], [323, 3, 1, 512], [324, 4, 6, 600], [325, 4, 6, 700], [33550, 12, 3, 800], [33922, 12, 6, 900]], m = /B([KLM])(\d\d)_\d+_(\d\d)(\d\d)/.exec(u.pathname), w = five ? 2400 : 4800, h = five ? 3600 : 7200;
        b.write('II', 0); b.writeUInt16LE(42, 2); b.writeUInt32LE(8, 4); b.writeUInt16LE(T.length, 8); T.forEach((t, i) => { const p = 10 + i * 12; b.writeUInt16LE(t[0], p); b.writeUInt16LE(t[1], p + 2); b.writeUInt32LE(t[2], p + 4); if (t[1] === 3) b.writeUInt16LE(t[3], p + 8); else b.writeUInt32LE(t[3], p + 8); }); for (let i = 0; i < 6; i++) { b.writeUInt32LE(4096, 600 + i * 4); b.writeUInt32LE(q.length, 700 + i * 4); } b.writeDoubleLE(5, 800); b.writeDoubleLE(1828000 + (m[2] - 35) * 24000 + (m[4] - 1) * w, 924); b.writeDoubleLE(5622000 - 'KLM'.indexOf(m[1]) * 36000 - (m[3] - 1) * h, 932); q.copy(b, 4096); cache.set(k, b); }
        const r = /bytes=(\d+)-(\d+)/.exec((await route.request().allHeaders()).range || ''), b = cache.get(k); return r ? route.fulfill({ status: 206, body: b.subarray(+r[1], +r[2] + 1), headers: { 'access-control-allow-origin': '*' } }) : route.fulfill({ status: 200, body: b }); }
      if (u.host === 'inaturalist-open-data.s3.amazonaws.com' || (u.host === 'static.inaturalist.org' && u.pathname.startsWith('/photos'))) {
        const m = u.pathname.match(/photos\/(\d+)\/(\w+)\./); const size = { square: 75, small: 240, medium: 500, large: 1024 }[m[2]] || 240;
        const k = `p${m[1]}-${size}`; if (!cache.has(k)) cache.set(k, await photo(+m[1], size));
        const headers = { 'content-type': 'image/jpeg' }; if (u.host !== 'static.inaturalist.org') headers['access-control-allow-origin'] = '*';
        return route.fulfill({ status: 200, body: cache.get(k), headers });
      }
      if (u.host === 'static.inaturalist.org' && u.pathname.startsWith('/sounds')) return route.fulfill({ status: 200, body: Buffer.alloc(64), headers: { 'content-type': 'audio/mpeg' } });
      if (u.host === 'en.wikipedia.org' && u.pathname.startsWith('/api/rest_v1/page/summary/')) return json({ type: 'standard', title: decodeURIComponent(u.pathname.split('/').pop()), extract: 'A conifer, here as a stand-in for its page.', thumbnail: { source: 'https://upload.wikimedia.org/stand-in/' + u.pathname.split('/').pop() + '.jpg' }, content_urls: { mobile: { page: 'https://en.m.wikipedia.org/wiki/' + u.pathname.split('/').pop() } } });
      if (u.host === 'upload.wikimedia.org') { const k = 'w' + url; if (!cache.has(k)) cache.set(k, await satTile(16, 1, 1)); return ok(cache.get(k), 'image/jpeg'); }
      if (u.host.includes('overpass')) { if (!overpass) return route.abort(); return json(/waterway/.test(u.searchParams.get('data') || '') ? WATER : BIZ); }
      if (u.host === 'sheet.test') return ok(`title,start,venue,lat,lng,tags,link\n"Frog count, Merri Creek",${soon(4, 19.5)},Merri Creek,-37.7744,144.9839,nature free,https://example.org/frogs\nOutside the map,${soon(4, 19.5)},Somewhere,-38.5,145.5,free,\nLate set for the bats,${soon(5, 21)},Howler,-37.7690,144.9610,gig rrr,https://example.org/gig\n`, 'text/csv');
      unexpected.add(u.host + u.pathname.slice(0, 40)); return route.abort();
    } catch (e) { console.log('route error', url, e.message); return route.abort(); }
  });
}
/* a date a few days from now, at an hour, in Melbourne's summer time */
const soon = (days, hour) => { const d = new Date(Date.now() + days * 864e5); const ymd = d.toISOString().slice(0, 10); const h = Math.floor(hour), m = Math.round((hour - h) * 60); return `${ymd}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+11:00`; };
const errors = [];
const watch = (page, tag) => { page.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|net::ERR/.test(m.text())) errors.push(`[${tag}] ${m.text()}`); }); page.on('pageerror', e => errors.push(`[${tag}] pageerror: ${e.message}`)); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = []; const check = (name, cond, info = '') => results.push(`${cond ? 'PASS' : 'FAIL'}  ${name}${info ? ' — ' + info : ''}`);
const shot = async (page, file, opt = {}) => { try { await page.screenshot({ path: `${SHOTS}/${file}`, animations: 'disabled', timeout: 90000, ...opt }); } catch (e) { results.push(`WARN  screenshot ${file}: ${e.message.split('\n')[0]}`); } };
/* loaded, with NOW closed again (the site lands on NOW), so each check starts from the bare radar; keep: leave it open */
const ready = (page, extra = '', keep = false) => page.waitForFunction(new Function(`return !!(window.__da && window.__da.S.obs.length > 100 && window.__da.S.mapReady && window.__da.life.items.length > 100${extra})`), null, { timeout: 90000 })
  .then(() => page.evaluate(() => { const da = window.__da; if (!window.__noStart && !da.S.started) da.startRadio(false); }))
  .then(() => (keep ? null : page.evaluate(() => { const da = window.__da; if (da.S.open && !da.S.mode) da.setOpen(false); })));
const FOLDED = /^#au-(paper|pnight|sigk|reset)$/;
const tap = async (page, sel, opt = {}) => { try { if (FOLDED.test(sel)) await page.evaluate(q => { const e = document.querySelector(q), m = e && e.closest('.au-more'); if (m && m.hidden) document.querySelector('#au-more').click(); }, sel); await page.click(sel, { timeout: 20000, ...opt }); } catch (e) { throw new Error(`click ${sel}: ${e.message.split('\n').find(l => /intercepts|Timeout|not/.test(l)) || e.message.split('\n')[0]}`); } };
const xy = (page, id) => page.evaluate(id => { const da = window.__da; const o = da.S.byId.get(id); if (!o) return null; const p = da.map.project([o.lng, o.lat]); const r = da.map.getContainer().getBoundingClientRect(); return [p.x + r.left, p.y + r.top]; }, id);
const settle = page => page.evaluate(() => new Promise(res => { const m = window.__da.map; if (!m.isMoving()) { m.once('idle', res); m.triggerRepaint(); } else m.once('idle', res); setTimeout(res, 12000); }));
const face = page => page.evaluate(() => document.querySelector('#record').dataset.face);
const tab = (page, i) => tap(page, `#rail .tab[data-i="${i}"]`).then(() => page.waitForFunction(i => window.__da.S.view === i, i, { timeout: 8000 }));
const qrOf = async (page, sel) => {
  const svg = await page.evaluate(sel => document.querySelector(sel + ' svg').outerHTML.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400" style="background:#fff" '), sel);
  const { data, info } = await sharp(Buffer.from(svg)).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const qr = jsQR(new Uint8ClampedArray(data), info.width, info.height); return qr ? qr.data : null;
};
/* a page of the approval page, by the rail: its group opened first if it is shut */
const deskTo = async (page, id) => { if (/^(quality|styles)$/.test(id)) { await page.evaluate(i => { location.hash = i; }, id); await sleep(900); await page.evaluate(() => document.querySelectorAll('main section.found details, main section.open details').forEach(d => { d.open = true; })); return; } const b = page.locator(`#tabs [data-tab="${id}"]`); if (!(await b.isVisible())) { await page.click(`#tabs [data-grp]:has(+ .pages [data-tab="${id}"])`); await b.waitFor({ state: 'visible' }); await sleep(500); } await b.click(); };
const newCtx = (opts = {}) => browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block', timezoneId: 'Australia/Melbourne', ...opts });

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'] });
const ORB = 284110000, FOX = 284110000 + 4 * 37;

// ───────── a scratch probe: ONLY=dbg DBG=file.js runs that file's body in the page and prints what it returns ─────────
if (ONLY.includes('dbg')) try {
  const ctx = await newCtx({ viewport: { width: +(process.env.W || 1440), height: +(process.env.H || 900) }, reducedMotion: process.env.REDUCED ? 'reduce' : 'no-preference', ...(process.env.PHONE ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) });
  await wire(ctx, { tmax: +(process.env.TMAX || 33), night: +(process.env.NIGHT || 0), dark: !!process.env.DARK, front: !!process.env.FRONT, first: !!process.env.FIRST, journey: !!process.env.JOURNEY }); const page = await ctx.newPage(); watch(page, 'dbg');
  if (process.env.NOSTART || process.env.JOURNEY) await ctx.addInitScript(() => { window.__noStart = true; });
  if (process.env.SEED) await ctx.addInitScript(fs.readFileSync(process.env.SEED, 'utf8'));
  await page.exposeFunction('__snap', (n, clip) => shot(page, n, clip ? { clip } : {}));
  if (process.env.AT) await page.clock.setFixedTime(new Date(process.env.AT));
  await page.goto('https://oan.test' + (process.env.URLP || '/studio') + (process.env.HASH || ''));
  /* ACT: a real click first, so the page may make sound (a browser allows none before a touch) */
  if (process.env.ACT) { await sleep(1500); await page.mouse.click(720, 450); }
  if (!process.env.URLP) await ready(page); await sleep(+(process.env.WAIT || 1500));
  const out = process.env.DBG ? await page.evaluate(new Function(`return (async () => { ${fs.readFileSync(process.env.DBG, 'utf8')} })()`)) : null;
  console.log(JSON.stringify(out, null, 1));
  if (process.env.SHOT) await shot(page, process.env.SHOT);
  await ctx.close();
} catch (e) { results.push(`FAIL  section dbg: ${e.message.split('\n')[0]}`); }

// ───────── the radio anywhere: ?at= in the link, or an island's own place, moves the radar, the sightings asked for and the weather (ONLY=anywhere) ─────────
if (run('anywhere')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'anywhere'); const asked = [];
  page.on('request', r => { const u = r.url(); if (/\/api\/inat\/observations\?/.test(u) || /open-meteo/.test(u)) asked.push(u); });
  await page.goto('https://oan.test/studio?at=-36.8485,174.7633,10'); await ready(page); await sleep(2500);
  const ak = await page.evaluate(() => { const C = window.DA_CONFIG, s = window.__da.S.scan; return { b: C.BBOX, at: C.AT, lat: s.lat, lng: s.lng, ov: C.OVERLAYS.length, co: C.COUNTRY, pp: C.PLACE_PREF }; });
  const inat = asked.filter(u => /inat/.test(u)), wx = asked.filter(u => /open-meteo/.test(u));
  await page.evaluate(() => localStorage.setItem('da.radio.at', JSON.stringify({ lat: 51.5072, lng: -0.1276, km: 3, country: 'Here' }))); asked.length = 0;
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await page.goto('https://oan.test/studio'); await ready(page); await sleep(1500);
  const ld = await page.evaluate(() => ({ b: window.DA_CONFIG.BBOX, co: window.DA_CONFIG.COUNTRY }));
  await page.evaluate(() => localStorage.removeItem('da.radio.at')); await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await page.goto('https://oan.test/studio'); await ready(page); await sleep(800);
  const mel = await page.evaluate(() => ({ b: window.DA_CONFIG.BBOX, at: window.DA_CONFIG.AT || null, ov: window.DA_CONFIG.OVERLAYS.length }));
  check('the radio anywhere: a link\'s place (Auckland, 10 km) moves its area, radar, sightings and weather, with no Melbourne-only data and Aotearoa\'s names',
    ak.b.s < -36.9 && ak.b.n > -36.8 && ak.b.w < 174.7 && ak.b.e > 174.8 && Math.abs(ak.lat + 36.8485) < 0.01 && Math.abs(ak.lng - 174.7633) < 0.01 && ak.ov === 0 && ak.co === '' && ak.pp === 6803
    && (!inat.length || inat.every(u => /nelat=-36\.7/.test(u))) && (!wx.length || wx.some(u => /latitude=-36\.84/.test(u) && /timezone=auto/.test(u))), JSON.stringify({ ak, inat: inat.slice(0, 2), wx: wx.slice(0, 1) }));
  check('an island\'s own place, kept on the phone, moves the radio the same way (London, its Country); with none, the site\'s own place stays',
    ld.b.s > 51.4 && ld.b.n < 51.6 && ld.co === 'HERE' && mel.b.s === -37.823 && !mel.at && mel.ov > 0, JSON.stringify({ ld, mel }));
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {}); await ctx.close();
} catch (e) { results.push(`FAIL  section anywhere: ${e.message.split('\n')[0]}`); }

// ───────── the way home: every page reached on its own has one small mark top left back to the home, never inside the home's own sheet;
// the home opens again on the island its visitor set as theirs (ONLY=ways) ─────────
if (run('ways')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'ways'); const out = {};
  for (const u of ['x', 'note', 'kit', 'desk', 'cart?c=weather', 'play', 'field', 'guide', 'paper', 'bookclub', 'archipelagos', 'islands', 'c', 'studio']) {
    await page.goto('https://oan.test/' + u).catch(() => {}); await sleep(900);
    out[u] = await page.evaluate(() => [...document.querySelectorAll('a[href="/"], a[href="./"], a[href="index.html"], [data-go=""], .back')].filter(a => { const r = a.getBoundingClientRect(); return r.width > 0 && r.height > 0; }).length);
  }
  /* the radio last, left as it is (leaving it mid-ask sends it round to iNaturalist itself, as it should when novel.global fails) */
  const p2 = await ctx.newPage(); await p2.goto('https://oan.test/x?in=1'); await sleep(600); const framed = await p2.evaluate(() => document.querySelectorAll('[data-home-back]').length);
  const none = Object.keys(out).filter(k => !out[k]);
  check('the way home: every page reached on its own has a way back to the home (one small mark top left where it had none); none inside the home\'s sheet', !none.length && framed === 0, JSON.stringify({ none, framed, out }));
  await ctx.close();
} catch (e) { results.push(`FAIL  section ways: ${e.message.split('\n')[0]}`); }

// ───────── smoke: the bare radar, then the four destinations ─────────
if (run('smoke')) try {
  /* the outlook's months are fixed data: the radio is seen on a fixed day before its extreme months, so it reads the same on any date */
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); await page.clock.install({ time: new Date('2026-11-20T10:00:00+11:00') }); watch(page, 'smoke');
  await page.goto('https://oan.test/studio#stories'); await ready(page, '', true); await settle(page);
  const land = await page.evaluate(() => { const da = window.__da; const c = da.map.project([da.S.scan.lng, da.S.scan.lat]); const panel = document.querySelector('#panel').getBoundingClientRect(); return { open: da.S.open, view: da.S.view, five: document.querySelectorAll('#sec-five .hero-row').length, radarLeftOfPage: c.x < panel.left, hash: location.hash }; });
  check('the site lands on RADIO, the radar beside it, even from a link to another page', land.open && land.view === 0 && land.radarLeftOfPage && land.hash === '#radio', JSON.stringify(land));
  const adm = await page.evaluate(() => { const a = document.querySelector('.maplibregl-ctrl-attrib a.da-admin'); return a ? { href: a.getAttribute('href'), text: a.textContent, nextTo: !!(a.previousElementSibling && a.previousElementSibling.classList.contains('da-build')) } : null; });
  check('a small ADMIN link sits beside the build in the information corner', adm && adm.href === 'admin' && adm.text === 'ADMIN' && adm.nextTo, JSON.stringify(adm));
  await page.evaluate(() => window.__da.setOpen(false)); await page.waitForFunction(() => getComputedStyle(document.querySelector('#panel')).visibility === 'hidden', null, { timeout: 5000 }).catch(() => {});
  const a = await page.evaluate(() => { const da = window.__da; const vis = el => !!el && !el.hidden && el.getBoundingClientRect().width > 0; const panel = document.querySelector('#panel').getBoundingClientRect();
    return { shut: document.body.classList.contains('shut'), panelOff: panel.left >= innerWidth - 2, tabs: document.querySelectorAll('#rail .tab').length, knots: document.querySelectorAll('#rail .tab .knot').length, knob: vis(document.querySelector('#knob')), ring: vis(document.querySelector('#ring')), seen: da.life.seen().size, sweep: da.life.sweep, words: document.body.innerText.replace(/\s+/g, ' ').trim().split(' ').filter(w => /[a-z]{3,}/i.test(w)).length }; });
  check('closed, the page leaves only the radar, its two handles and four destinations, three on a thread', a.shut && a.panelOff && a.tabs === 4 && a.knots === 3 && a.knob && a.ring && a.words <= 12, JSON.stringify(a));
  await sleep(3500);
  const b = await page.evaluate(() => ({ seen: window.__da.life.seen().size, sweep: window.__da.life.sweep }));
  check('with the radio off the radar stands still', b.sweep === a.sweep, `${JSON.stringify(a)} → ${JSON.stringify(b)}`);
  await page.evaluate(() => { window.__blips = 0; const s = window.__da.snd; const o = s.ping; s.ping = (...a) => { const r = o.apply(s, a); if (r) window.__blips++; return r; }; });
  await page.keyboard.press('a'); await sleep(1800);
  const quiet = await page.evaluate(() => window.__blips);
  await page.evaluate(() => { window.__da.setOpen(true); window.__da.setView(0); }); await sleep(500); await page.click('#sec-heat [data-radio]'); await sleep(1500);
  /* a turn of the hand is eight seconds; a slow machine draws fewer frames, so the first sound is waited for, not timed */
  await page.waitForFunction(() => window.__blips >= 1, null, { timeout: 16000 }).catch(() => {});
  const bl = await page.evaluate(() => ({ blips: window.__blips, radio: window.__da.S.radio, sweep: window.__da.life.sweep, found: window.__da.life.items.filter(it => it.inS && window.__da.life.seen().has(it.o.id) && window.__da.life.shown(it) && !it.o.hist && it.b.tone !== 'cold').length }));
  check('nothing plays until the radio is turned on; on, the radar plays what it has found and goes on as it sweeps', quiet === 0 && bl.radio && bl.sweep !== b.sweep && bl.blips >= 1, JSON.stringify({ quiet, bl }));
  await page.evaluate(() => window.__da.setOpen(false)); await sleep(500);
  const v = await page.evaluate(async () => { const da = window.__da; da.life.reveal(); await new Promise(r => setTimeout(r, 300)); const its = da.life.items; const shown = its.filter(it => da.life.shown(it)); const out = shown.filter(it => !it.inS);
    const fresh = its.filter(it => !it.inS && it.flag && !it.capped).length; return { inside: shown.length - out.length, outside: out.length, fresh, signals: da.life.signals.length, red: da.life.signals.filter(x => x.red).length }; });
  check('every mark stands on the map, inside the radar or out: the radar plays, it does not reveal', v.outside > 20 && v.inside > 5 && v.signals === 0, JSON.stringify(v));
  const corner = await page.evaluate(() => (document.querySelector('.maplibregl-ctrl-attrib .da-build') || {}).textContent || '');
  check('the information corner carries the build', /^BUILD \w{7}/.test(corner), corner);
  const sp = await page.evaluate(() => { const da = window.__da; const its = da.life.items.filter(it => da.life.shown(it) && !it.binned && it.b.tone !== 'hist'); let raw = 0, drawn = 0;
    for (let i = 0; i < its.length; i++) for (let j = i + 1; j < its.length; j++) { const a = its[i], b = its[j]; const need = (a.b.d + b.b.d) / 2 * 0.7; const pa = da.map.project([a.lng, a.lat]), pb = da.map.project([b.lng, b.lat]); if (Math.hypot(pa.x - pb.x, pa.y - pb.y) < need) raw++; if (Math.hypot(a.x - b.x, a.y - b.y) < need) drawn++; }
    return { n: its.length, raw, drawn }; });
  check('marks are never drawn more crowded than they lie', sp.drawn <= sp.raw, JSON.stringify(sp));
  await sleep(300);
  const dk = await page.evaluate(() => { const da = window.__da; const cv = document.querySelector('canvas.life:not(.fx)'); const x = cv.getContext('2d'); const k = cv.width / cv.clientWidth; const c = da.map.project([da.S.scan.lng, da.S.scan.lat]); const e = da.map.project([da.S.scan.lng + da.S.scan.r / (111320 * Math.cos(da.S.scan.lat * Math.PI / 180)), da.S.scan.lat]); const R = e.x - c.x;
    const out = [], inn = []; for (let a = 0; a < 360; a += 10) for (const [f, arr] of [[1.45, out], [0.6, inn]]) { const px = c.x + Math.cos(a * Math.PI / 180) * R * f, py = c.y + Math.sin(a * Math.PI / 180) * R * f; if (px < 4 || py < 4 || px > cv.clientWidth - 4 || py > cv.clientHeight - 4) continue; if (da.life.items.some(it => da.life.shown(it) && Math.hypot(it.x - px, it.y - py) < 40)) continue; arr.push(x.getImageData(Math.round(px * k), Math.round(py * k), 1, 1).data[3]); }
    out.sort((a, b) => a - b); return { n: out.length, outMax: out[out.length - 1], inMin: Math.min(...inn) }; });
  check('nothing outside the radar is darkened', dk.n > 6 && dk.outMax === 0 && dk.inMin > 0, JSON.stringify(dk));
  const sz = await page.evaluate(async () => { const da = window.__da; const pick = () => da.life.items.find(it => !it.hero && /^k-/.test(it.b.tone)).b.d; da.map.jumpTo({ zoom: 13 }); await new Promise(r => setTimeout(r, 500)); const far = pick(); da.map.jumpTo({ zoom: 15.6 }); await new Promise(r => setTimeout(r, 500)); const near = pick(); da.map.jumpTo({ zoom: 14.6 }); return { far, near }; });
  check('icons are half size from afar, full size close in', sz.far <= sz.near * 0.6, JSON.stringify(sz));
  await settle(page); await shot(page, '01-radar.png');
  await tab(page, 0); await sleep(600);
  const now = await page.evaluate(() => { const band = document.querySelector('#sec-heat'); const order = [...band.children].filter(e => !/^(mod-|flip-b|hack)/.test(e.className)).map(e => e.className.split(' ')[0]); return { open: !document.body.classList.contains('shut'), five: document.querySelectorAll('#sec-five .hero-row').length, months: document.querySelectorAll('#sec-heat .mo').length, order, steps: [...band.querySelectorAll('.st, .sn')].filter(e => !e.closest('.steps')).length, heads: band.querySelectorAll('h3, .lab').length, counts: band.querySelectorAll('.lyr .n').length, tags: document.querySelectorAll('#view .lab, #view .chips, #view .dg, #view .pill, #view .gigs').length }; });
  check('RADIO, top to bottom: the printers’ pager and its VU meter, El Niño’s countdown (the steps on its screen), the equaliser on its own, play between loop and next, the four-track, the layers; no headline, numbers, headings or tags', now.open && now.five === 0 && now.months === 12 && now.order.join() === 'gd-k,pager,vu,b-emerg,mstrip,hp-row,four,f4d,lyrs' && now.steps === 0 && now.heads === 0 && now.counts === 0 && now.tags === 0, JSON.stringify(now));
  const nw = await page.evaluate(() => { const band = document.querySelector('#sec-heat'); const five = document.querySelector('#sec-five'); const rows = five ? [...five.querySelectorAll('.hero-row')] : [];
    return { five: rows.length, why: five ? five.dataset.tip : '', names: rows.map(r => (r.querySelector('.nm b') || {}).textContent), chips: rows.some(r => r.querySelector('.chips')), pics: rows.filter(r => r.querySelector('.h-pic img, .h-pic canvas')).length, words: band.innerText }; });
  const eq = await page.evaluate(async () => { const cols = [...document.querySelectorAll('#sec-heat .mo')]; const lit = cols.map(c => c.querySelectorAll('.eq-c i.l:not(.up)').length); const none = !document.querySelector('.eq-read');
    cols[3].click(); await new Promise(r => setTimeout(r, 400)); const rd = document.querySelector('.eq-read');
    const out = { cols: cols.length, segs: cols[0].querySelectorAll('.eq-c i:not(.up):not(.eq-cap)').length, lit, none, read: rd ? rd.innerText : '', hud: !!rd && rd.classList.contains('eq-hud'), rows: rd ? rd.querySelectorAll('.hud-d dt').length : 0, life: rd ? rd.querySelectorAll('.hud-life svg').length : 0, jelly: !!(rd && rd.querySelector('.hud-spec svg')) };
    const mo = i => document.querySelectorAll('#sec-heat .mo')[i]; mo(4).click(); await new Promise(r => setTimeout(r, 400)); out.next = (document.querySelector('.eq-read') || {}).innerText || ''; mo(4).click(); await new Promise(r => setTimeout(r, 300)); mo(3).click(); await new Promise(r => setTimeout(r, 300));
    document.querySelectorAll('#sec-heat .mo')[3].click(); await new Promise(r => setTimeout(r, 300)); out.closed = !document.querySelector('.eq-read'); return out; });
  check('the outlook is an equaliser; pressed, a month reads as a data screen: its level, the source, Niño 3.4, the odds of heat and rain, the window and the lives in it, the jellyfish behind; no sentences; the next month the same', eq.cols === 12 && eq.segs === 11 && Math.max(...eq.lit) >= 6 && Math.min(...eq.lit) >= 1 && eq.none && eq.hud && /JAN 2027/.test(eq.read) && /EXTREME/.test(eq.read) && /NIÑO3\.4/.test(eq.read) && eq.rows === 9 && eq.life >= 3 && eq.jelly && !/[a-z]{3,} [a-z]{3,} [a-z]{3,}/.test(eq.read) && /FEB 2027/.test(eq.next) && eq.closed, JSON.stringify(eq));
  const fv = await page.evaluate(() => { const da = window.__da; return da.life.items.filter(it => it.hero && da.life.shown(it)).length; });
  check('the five in greatest need stand on the map, not in a list', nw.five === 0 && fv === 5, JSON.stringify({ five: nw.five, fv }));
  check('no watch chip, no stage names in the outlook', !/WATCH|EARLY HEAT|DRY FLOWERING|HOT NIGHTS|DROUGHT/.test(nw.words), nw.words.replace(/\s+/g, ' '));
  const hd = await page.evaluate(async () => { const ids = [...document.querySelectorAll('#view > section')].map(x => x.id).filter(Boolean); const d4 = [...document.querySelectorAll('#sec-heat .mo.d4 .eq-c i.l')]; const band = document.querySelector('#sec-heat'); const quiet = [...band.querySelectorAll('.cd, .hp-k small, .f4 small, .f4m small, .gd-k, .f4d')].map(e => [e, e.textContent]); quiet.forEach(([e]) => { e.textContent = ''; }); const bare = band.innerText; quiet.forEach(([e, t]) => { e.textContent = t; }); const clues = ''; const cd = document.querySelector('#sec-heat .b-emerg .cd');
    const cdx = () => (document.querySelector('#sec-heat .b-emerg .cd') || {}).textContent || ''; for (let i = 0; i < 12 && !/D \d/.test(cdx()); i++) await new Promise(r => setTimeout(r, 500)); const c0 = cdx(); let c1 = c0; for (let i = 0; i < 20 && c1 === c0; i++) { await new Promise(r => setTimeout(r, 250)); c1 = cdx(); }
    return { words: bare.replace((document.querySelector('#sec-heat .pager') || {}).innerText || '\u0000', '').replace(/[\d:]+D?|NOW/g, '').replace(/\b[JFMASOND]\b/g, '').trim(), sun: !!document.querySelector('#sec-heat .b-emerg .sun use[href="#g-heat"]'), orange: getComputedStyle(document.querySelector('#sec-heat .b-emerg .cd')).color, c0, c1, tip: (document.querySelector('#sec-heat .b-emerg') || {}).dataset ? document.querySelector('#sec-heat .b-emerg').dataset.tip : '',
      ids, d4: d4.length, d4bg: [...new Set(d4.map(i => getComputedStyle(i).backgroundColor))], yr: [...document.querySelectorAll('#sec-heat .mo')].map(m => [...m.querySelectorAll('.eq-c i.l')].map(i => getComputedStyle(i).backgroundColor.match(/\d+/g).map(Number)).filter(([r, g, b]) => r >= 180 && r > g + 40 && r > b + 40).length), up: Math.min(...[...document.querySelectorAll('#sec-heat .mo.d4')].map(m => +m.dataset.lit)) - Math.max(...[...document.querySelectorAll('#sec-heat .mo:not(.d4)')].map(m => +m.dataset.lit)), segs: [...new Set([...document.querySelectorAll('#sec-heat .mo .eq-c')].map(c => c.querySelectorAll('i:not(.eq-cap)').length))], box: [...document.querySelectorAll('#sec-heat .mo .eq-c')].every(c => { const r = c.getBoundingClientRect(); return [...c.children].every(i => { const q = i.getBoundingClientRect(); return !q.height || (q.top >= r.top - 1 && q.bottom <= r.bottom + 1); }); }), tel: document.querySelectorAll('#view a[href^="tel:"]').length, stations: !!document.querySelector('#sec-tracks, .tk-lvl') }; });
  check('no words on the radio but the steps and the names under loop and link: the countdown and the months are marks and numbers', hd.words === '', JSON.stringify({ words: hd.words }));
  check('El Niño’s emergency counting down in orange, alone, without a sun, ticking, the step waiting between; its name on a long hover', !hd.sun && hd.orange !== 'rgb(237, 237, 237)' && /^\d+D \d\d:\d\d:\d\d$/.test(hd.c0) && hd.c0 !== hd.c1 && hd.tip === 'El Niño emergency in', JSON.stringify({ c0: hd.c0, c1: hd.c1, tip: hd.tip }));
  check('one box: every month the same column, none above it; extreme months lit red and higher than the rest; every month of the year in colour, none blank', hd.d4 >= 1 && hd.d4bg.every(c => { const [r, g] = c.match(/\d+/g).map(Number); return r >= 140 && g < 90; }) && hd.up >= 1 && hd.segs.length === 1 && hd.box && hd.yr.length >= 12 && hd.yr.every(n => n >= 1), JSON.stringify({ d4bg: hd.d4bg, up: hd.up, segs: hd.segs, box: hd.box, yr: hd.yr }));
  const wt = await page.evaluate(() => { const t = Object.values(JSON.parse(localStorage.getItem('da.water.v1') || '{}')); const r = t.flatMap(x => x.rivers || []); return { tiles: t.length, widths: r.length ? r[0][1].map(p => p[2]) : [], pools: t.reduce((n, x) => n + (x.pools || []).length, 0) }; });
  check('the water as it is: a river along its own course, as wide as its banks are apart (120 m), a pond as its shape', wt.tiles >= 1 && wt.widths.length >= 4 && wt.widths.every(w => w >= 100 && w <= 135) && wt.pools >= 1, JSON.stringify(wt));
  check('no stations panel, no numbers to ring, nothing under the radio', !hd.stations && hd.tel === 0 && hd.ids.join() === 'sec-heat', JSON.stringify(hd.ids));
  /* the layers: four live data layers to mix, every one on; each with its meter, what it holds, and its level */
  const tk = await page.evaluate(() => { const ks = [...document.querySelectorAll('#sec-heat [data-t4]')]; return { keys: ks.map(k => k.dataset.t4), words: ks.map(k => k.getAttribute('aria-label') + (k.innerText.trim() ? '!' : '')), on: ks.map(k => k.getAttribute('aria-pressed')), meters: document.querySelectorAll('#sec-heat .lyr .lv').length, counts: document.querySelectorAll('#sec-heat .lyr .n').length, vols: document.querySelectorAll('#sec-heat .lyr [data-vol]').length, mood: document.querySelectorAll('#sec-heat [data-lmood]').length, radio: !!document.querySelector('#sec-heat .hero-play[data-radio]') }; });
  check('the layers, LIFE, COMMUNITY, WATER, POLLUTION and AIR, as marks with no words: each its key, its mood, its meter and a simple volume; no numbers; every one on but AIR (the plants breathing, turned to); the play button above', tk.keys.join() === 'life,community,water,pollution,air' && tk.words.join() === 'LIFE,COMMUNITY,WATER,POLLUTION,AIR' && tk.on.join() === 'true,true,true,true,false' && tk.meters === 5 && tk.counts === 0 && tk.vols === 5 && tk.mood === 5 && tk.radio, JSON.stringify(tk));
  const lives = () => page.evaluate(() => { const da = window.__da; da.life.reveal(); return da.life.items.filter(it => da.life.shown(it) && !it.o.story && !it.o.pack && !it.o.partner).length; });
  await page.evaluate(() => { window.__knots = []; const s = window.__da.snd; const o = s.ping; s.ping = (spec, ...a) => { window.__knots.push(spec); return o.call(s, spec, ...a); }; }); await sleep(6000);
  const ta = await page.evaluate(() => ({ n: window.__knots.length, lives: window.__knots.some(k => k.g) }));
  await page.click('#sec-heat [data-t4="life"]'); await sleep(300);
  const mu = await page.evaluate(() => ({ on: document.querySelector('#sec-heat [data-t4="life"]').getAttribute('aria-pressed'), kept: JSON.parse(localStorage.getItem('da.prefs')).mute }));
  const l0 = await lives();
  await admin('settings', { lifeLock: false }); await page.evaluate(() => window.__da.loadSettings()); await sleep(500);
  await page.click('#sec-heat [data-t4="life"]'); await sleep(300); const l1 = await lives(); await page.click('#sec-heat [data-t4="life"]'); await sleep(300); const l2 = await lives(); await page.click('#sec-heat [data-t4="life"]'); await sleep(300); const l3 = await lives();
  await admin('settings', { lifeLock: true }); await page.evaluate(() => window.__da.loadSettings()); await sleep(300);
  check('LIFE on air with the radio; off, it is muted and kept so, still on the map until unlocked on the approval page', ta.lives && ta.n >= 1 && mu.on === 'false' && mu.kept === true && l0 > 5 && l1 === l0 && l2 === 0 && l3 === l0, JSON.stringify({ ta, mu, l0, l1, l2, l3 }));
  await page.evaluate(() => { window.__da.setTrack4('community', false); window.__da.setTrack4('pollution', false); }); await sleep(200);
  await page.click('#sec-heat [data-t4="community"]'); await page.keyboard.press('4'); await page.evaluate(() => window.__da.setOpen(false)); await sleep(900);
  let pl; for (let i = 0; i < 6; i++) { pl = await page.evaluate(() => { const da = window.__da; const m = da.map.getContainer().getBoundingClientRect(); let n = 0; for (let x = 0; x < m.width; x += 6) for (let y = 0; y < m.height; y += 6) { const h = da.life.hit(x, y, true); if (h && h.kind === 'place') { n++; if (n > 3) break; } } return { n, kept: JSON.parse(localStorage.getItem('da.prefs')).t4 }; }); if (pl.n > 3) break; await sleep(500); }
  check('COMMUNITY by its key and POLLUTION by 4 on a keyboard bring the places onto the map, kept', pl.n > 3 && pl.kept.community === true && pl.kept.pollution === true, JSON.stringify(pl));
  const split = await page.evaluate(() => { const da = window.__da; da.setTrack4('pollution', false); return { t4: { ...da.T4 } }; });
  await page.evaluate(() => { window.__da.setOpen(true); window.__da.setView(0); }); await sleep(600);
  const cm0 = await page.evaluate(() => (document.querySelector('#sec-heat [data-lmood="community"]').getAttribute('aria-label').split(': ')[1] || '').toLowerCase());
  await page.click('#sec-heat [data-lmood="community"]'); await sleep(200);
  /* the hand turns once in eight seconds at one speed (stage C), so a whole turn is waited for, and a half more */
  await page.evaluate(() => { window.__knots = []; }); await page.waitForFunction(() => window.__knots.filter(k => k.fam).length >= 2, null, { timeout: 12000 }).catch(() => {});
  const tb = await page.evaluate(m0 => ({ n: window.__knots.filter(k => k.fam).length, m0, mood: (JSON.parse(localStorage.getItem('da.prefs')).lm || {}).community }), cm0);
  await page.click('#sec-heat [data-t4="community"]'); await sleep(400);
  const t0 = await page.evaluate(() => { const n = window.__knots.filter(k => k.fam).length; return new Promise(r => setTimeout(() => r({ still: window.__knots.filter(k => k.fam).length === n, on: !!window.__da.TRK.on.places }), 900)); });
  check('with COMMUNITY on, the sweep sounds each place it passes in its own small sound, in its own mood, and stops when off', !!tb.mood && tb.mood !== tb.m0 && tb.n >= 2 && t0.still && !t0.on && split.t4.pollution === false, JSON.stringify({ tb, t0, split }));
  const mo = await page.evaluate(() => { const was = window.__da.S.mo; document.querySelectorAll('#sec-heat .mo')[4].click(); return [was, window.__da.S.mo]; });
  check('a month on the strip moves the outlook', mo[1] === 4 && mo[0] !== 4, JSON.stringify(mo));
  /* time on the radar is kept for later: no play on the strip, and a turn leaves the outlook where it is */
  const tm = await page.evaluate(() => { const da = window.__da; const k0 = da.S.mo; da.turned(); return { k0, k1: da.S.mo, play: !!document.querySelector('#sec-heat [data-time]') }; });
  check('El Niño time is held back for now: no play, and a turn of the radar leaves the months as they are', tm.k1 === tm.k0 && !tm.play, JSON.stringify(tm));
  /* the dials alone are not a connection: the clue waits; a string tied is, and START follows */
  const cl0 = await page.evaluate(() => { const da = window.__da; da.setOpen(true); da.setView(0); return (() => { try { return JSON.parse(document.querySelector('#sec-heat .cd').dataset.st); } catch (e) { return {}; } })().w; });
  await page.evaluate(() => { const da = window.__da; da.markConnect(); da.setView(0); }); await sleep(400);
  check('turning the dials is not a connection; a string tied is, and then start', cl0 === 'make a connection' && await page.evaluate(() => { const s = (() => { try { return JSON.parse(document.querySelector('#sec-heat .cd').dataset.st); } catch (e) { return {}; } })(); return s.w === 'start' && s.now === 2 && s.share; }), cl0);
  const story = await page.evaluate(() => !!document.querySelector('#sec-heat [data-share-mix]'));
  await page.click('#sec-heat [data-share-mix]'); await sleep(900); const arc = 'START STORY';
  await page.waitForFunction(() => window.__da.S.view === 1 && !document.querySelector('#board').hidden && window.fabric, null, { timeout: 15000 }); await sleep(800);
  const mx = await page.evaluate(() => { const da = window.__da; const m = da.MIXES[0]; const kept = da.boardJSON(); return { view: da.S.view, radio: da.S.radio, v: m && m.v, where: m && !!m.where.place, layers: m && Object.keys(m.layers).join(), cells: m && Object.values(m.layers).every(L => Array.isArray(L.cells) && L.mood), life: m && m.layers.life.cells.length, sigs: document.querySelectorAll('#sec-book .g-sig').length, board: !document.querySelector('#board').hidden, cards: (kept.objects || []).filter(o => o.daKind === 'mix').length, kept: JSON.parse(localStorage.getItem('da.mixes.v1') || '[]').length }; });
  const md = await page.evaluate(() => window.__da.bookMD()); await page.click('#sec-book [data-mix]'); await sleep(500);
  const mp = await page.evaluate(() => ({ radio: window.__da.S.radio, view: window.__da.S.view }));
  check('START A SIGNAL, once a song is made, calls START STORY; the radio plays on and the whole mix lies on the active board in the WISH MAKER, under that board on the page; played again from there on RADIO', story && arc === 'START STORY' && mx.view === 1 && mx.radio && mx.v === 2 && mx.where && mx.layers === 'life,community,water,pollution,air' && mx.cells && mx.life > 0 && mx.sigs === 1 && mx.board && mx.cards === 1 && mx.kept === 1 && mp.radio && mp.view === 0, JSON.stringify({ mx, mp }));
  check('the field notes download as Markdown, each signal with its layers and cells', /^# Field book/.test(md) && /### LIFE/.test(md) && /### WATER/.test(md) && /partial \d+/.test(md), md.slice(0, 300));
  /* the board: a note joined to the signal, and let go again with one click on the string */
  await page.evaluate(() => { const da = window.__da; da.setRadio(false); da.setView(1); }); await sleep(900);
  const bd0 = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const bt = k => document.querySelector(`#board [data-bt="${k}"]`).click();
    const tools = [...document.querySelectorAll('#board [data-bt]')].filter(b => getComputedStyle(b).display !== 'none').map(b => b.getAttribute('aria-label') + (b.textContent.trim() ? '!' : '')); bt('note'); await wait(300); const note = da.boardJSON(); bt('save'); await wait(200);
    const n = da.MIXES[0]; da.placeMix(n); await wait(300); bt('link'); await wait(100);
    const c = document.querySelector('#board-c'); const objs = window.__da.boardObjects(); const a = objs.find(o => o.daKind === 'mix'), b = objs.find(o => o.daKind === 'note');
    const ab = o => o.daKind === 'link' && ((o.daFrom === a.daId && o.daTo === b.daId) || (o.daFrom === b.daId && o.daTo === a.daId));
    window.__da.boardLink(a, b); bt('save'); await wait(300); const joined = da.boardJSON().objects.filter(ab).length;
    window.__da.boardLink(a, b); bt('save'); await wait(300); const gone = da.boardJSON().objects.filter(ab).length;
    return { tools: tools.join(), joined, let: gone, label: document.querySelector('#board-label').textContent }; });
  check('WISH MAKER board: keys as marks, their names on a long hover; the W.I.S.H. template, ZOOM and LOCK first after ADD (the quadrant always held, no FRAME key); a note joined to a signal, and let go', bd0.tools === 'ADD,W.I.S.H.,ZOOM,LOCK,NOTE,SECT,LINK,PENCIL,IMG,PASTE,TO POSTER,UNDO,DEL,OUT,SAVE' && bd0.joined === 1 && bd0.let === 0 && /MODEL DA-03/.test(bd0.label), JSON.stringify(bd0));
  /* the W.I.S.H., written on the page and sent as a story waiting to print */
  const wf = await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); for (const [k, v] of [['for', 'Bogong moths'], ['w', 'Moths fell 99.5% in three years'], ['i', 'Dark streets after ten'], ['s', 'Dark is a habitat'], ['h', 'Shopfronts off at close']]) { const el = document.querySelector('#wf-' + k); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); }
    const btn = document.querySelector('#wish-form .make-b').getAttribute('aria-label') + (document.querySelector('#wish-form .make-b').textContent.trim() ? '!' : ''); document.querySelector('#wish-form .make-b').click(); await wait(2500);
    const da = window.__da; await wait(800); return { btn, view: da.S.view, head: (document.querySelector('#sec-slips') || { dataset: {} }).dataset.tip, waiting: document.querySelectorAll('#sec-slips .slip-row').length, base: window.__da.zineObjects().some(o => o.daKind === 'base'), fmt: da.PRESS.fmt }; });
  check('the W.I.S.H. form, made, not sent; in the PRINT SHOP the story waits to print, set on an 80 mm receipt to draw on', wf.btn === 'Make the W.I.S.H.!' && wf.view === 2 && wf.head === 'Stories waiting to print' && wf.waiting === 1 && wf.base && wf.fmt === 'r80', JSON.stringify(wf));
  const zn = await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const b0 = (window.__da.zineObjects().find(o => o.daKind === 'base') || {}).daStory; const sb = Object.assign(document.createElement('button'), { type: 'button' }); sb.dataset.style = 'conn'; document.querySelector('#view').appendChild(sb); sb.click(); await wait(1800); const b1 = (window.__da.zineObjects().find(o => o.daKind === 'base') || {}).daStory;
    document.querySelector('#view [data-pick="strip"]').click(); await wait(400); document.querySelector('#pick [data-pk-tab="stick"]').click(); await wait(300); document.querySelector('#pick [data-pk-pack="life"]').click(); await wait(500); const stk = document.querySelectorAll('#pick [data-pk-k="stk"]').length; document.querySelector('#pick [data-pk-k="stk"]').click(); await wait(900); document.querySelector('#pick [data-pk-x]').click(); document.querySelector('#zine-words').value = 'nature gets half';
    for (const k of ['head', 'cut', 'tape', 'text']) { document.querySelector(`#zine [data-zt="${k}"]`).click(); await wait(250); }
    await wait(400); const kept = JSON.parse(localStorage.getItem('da.press.r80') || '{}'); return { changed: b0 !== b1 && /true$/.test(b1 || ''), stk, map: getComputedStyle(document.querySelector('#cover')).display, kinds: [...new Set(((kept.json || {}).objects || []).map(o => o.daKind))].sort().join() }; });
  check('a style pressed sets the receipt again at once; every sticker in the ink chosen, a headline, cut-out letters, tape, typewritten words on the strip itself; the map covered', zn.changed && zn.stk >= 50 && zn.map === 'block' && zn.kinds === 'base,cut,head,sticker,tape,text', JSON.stringify(zn));
  /* what was made here, as pieces: the W.I.S.H. sent onto the WISH MAKER board, undone; onto the PRINT SHOP page, stamped */
  const pcs = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    out.shopPieces = 1; document.querySelector('#zine-words').value = 'received'; document.querySelector('#zine [data-zt="stamp"]').click(); await wait(600);
    out.page = [...new Set(JSON.parse(localStorage.getItem('da.press.r80')).json.objects.map(o => o.daKind).filter(k => k === 'base' || k === 'stamp'))].sort().join();
    da.setView(1); await wait(900); out.assets = document.querySelectorAll('#sec-assets [data-asset="s"]').length;
    const n0 = da.boardJSON().objects.length; document.querySelector('#view [data-pick="wish"]').click(); await wait(500); document.querySelector('#pick [data-pk-k="S"]').click(); await wait(500); for (let i = 0; i < 22 && da.boardJSON().objects.length === n0; i++) await wait(250); document.querySelector('#pick [data-pk-x]').click(); const n1 = da.boardJSON().objects.length;
    document.querySelector('#board [data-bt="undo"]').click(); await wait(500); out.board = [n0, n1, da.boardJSON().objects.length]; return out; });
  check('what was made here is a piece: the W.I.S.H. sent is the receipt, stamped by hand, and onto the WISH MAKER board, where UNDO takes it back', pcs.shopPieces >= 1 && pcs.page === 'base,stamp' && pcs.board[1] === pcs.board[0] + 1 && pcs.board[2] === pcs.board[0], JSON.stringify(pcs));
  const ck = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); da.setView(2); await wait(900); document.querySelector('#view [data-pout="poster"]').click(); await wait(1500); da.setView(0); await wait(700); const s = (() => { try { return JSON.parse(document.querySelector('#sec-heat .cd').dataset.st); } catch (e) { return {}; } })(); return { st: s, posters: da.POSTERS2.length, go: (document.querySelector('#sec-heat .cd') || { dataset: {} }).dataset.goView }; });
  check('once a signal is started, the countdown’s screen shows the checklist’s step waiting, make · print, and pressed goes there', ck.st.now === 2 && ck.st.n === 3 && ck.st.w === 'make · print' && ck.go === '2' && ck.posters === 1, JSON.stringify(ck));
  await page.evaluate(() => { const da = window.__da; da.setView(0); }); await sleep(500);
  const back = await page.evaluate(() => ({ cover: getComputedStyle(document.querySelector('#cover')).display, zine: document.querySelector('#zine').hidden, board: document.querySelector('#board').hidden }));
  check('only RADIO shows the ground', back.cover === 'none' && back.zine && back.board, JSON.stringify(back));
  await page.evaluate(() => window.__da.setRadio(false));
  await page.evaluate(() => { window.__da.closeRecord(); window.__da.setOpen(true); window.__da.setView(0); }); await sleep(500);
  await shot(page, '02-radio.png');
  /* SIGNALS: nothing made yet, the way back to the radar; the groups */
  await tab(page, 1); await sleep(600);
  const sg = await page.evaluate(() => ({ first: (document.querySelector('#view > section') || {}).id, pages: document.querySelectorAll('#sec-book .bgroup.on .g-sig').length, md: !!document.querySelector('#sec-book [data-book-md]'), board: !document.querySelector('#board').hidden, hash: location.hash }));
  check('W.I.S.H.: the handheld first, then the boards, the active one with its signal; the field notes to download; the board beside it', sg.first === 'sec-wish' && sg.pages === 1 && sg.md && sg.board && sg.hash === '#wish', JSON.stringify(sg));
  /* PRINT SHOP: no readings row (the style stays as set elsewhere), novel.global's printer alone, a blank slip */
  await tab(page, 2); await sleep(600);
  const sn = await page.evaluate(() => ({ styles: document.querySelectorAll('#view [data-style]').length, prn: document.querySelectorAll('.ps-printer').length, cafes: /Milk Bar|Kines|Elsie/.test(document.querySelector('#view').innerHTML), blank: !!document.querySelector('#view [data-doc="blank"]'), head: (document.querySelector('.ps-hl b') || {}).textContent, hidden: !!(document.querySelector('#ps-info') || {}).hidden, main: (() => { const k = document.querySelector('#sec-out .print-k'); return k ? { text: k.textContent.trim(), icon: !!k.querySelector('svg use[href="#g-epson"]'), on: k.classList.contains('on') } : null; })() }));
  check('PRINT: no readings row; novel.global’s printer alone at its head, named only when it is pressed; no print key on the studio side, the printers listed instead; the blank slip gone to the portfolio', sn.styles === 0 && sn.prn === 1 && !sn.cafes && !sn.blank && /NOVEL/.test(sn.head || '') && sn.hidden && !sn.main, JSON.stringify(sn));
  /* PORTFOLIO: the board, eight as cards, the rest as a list; the briefs, the tools */
  await tab(page, 3); await sleep(600);
  const st = await page.evaluate(() => { const cards = [...document.querySelectorAll('#sec-board .sig-row')], lines = [...document.querySelectorAll('#sec-board .sig-line')]; return { cards: cards.length, lines: lines.length, ex: [...cards, ...lines].filter(r => r.classList.contains('ex')).length, codes: [...cards, ...lines].map(r => r.querySelector('.code').textContent), art: [...cards, ...lines].every(r => r.querySelector('.art')), docs: document.querySelectorAll('#sec-tools [data-doc]').length, briefsShut: !document.querySelector('#sec-briefs').open, votes: document.querySelectorAll('.vote, [data-vote]').length, signup: /sign[- ]up/i.test(document.querySelector('#view').innerText) }; });
  check('PORTFOLIO: the W.I.S.H. sent here, and the orangutan, marked EX, each a card with its picture; the tools; no votes, no sign-up', st.cards === 2 && st.lines === 0 && st.ex === 1 && st.codes[1] === 'DA-0RNG' && st.art && st.docs === 5 && st.briefsShut && !st.votes && !st.signup, JSON.stringify(st));
  const tabc = await page.evaluate(() => [...document.querySelectorAll('#rail .tab')].map(t => { const b = t.getBoundingClientRect(), i = t.querySelector('svg').getBoundingClientRect(); return Math.round(Math.abs((i.left + i.width / 2) - (b.left + b.width / 2)) + Math.abs((i.top + i.height / 2) - (b.top + b.height / 2))); }));
  check('the tab icons sit at their centres', tabc.every(d => d <= 1), JSON.stringify(tabc));
  const order = await page.evaluate(() => [...document.querySelectorAll('#view > .sec:not(#sec-kit), #view > details.sec')].map(x => x.id));
  check('the printer itself, from above, heads the portfolio, then the made work swept sideways, then the quick print, then the one wall, then the stories (the W.I.S.H.es finished here among them); the settings and sources at its foot; the posters on the wall beside it', order[0] === 'sec-printer' && order[1] === 'sec-flow' && order[2] === 'sec-quick' && order[3] === 'sec-wall' && order[4] === 'sec-board' && !order.includes('sec-wishes') && order.includes('sec-board') && order.indexOf('sec-board') < order.indexOf('sec-set') && order.includes('sec-set') && order.indexOf('sec-set') > order.indexOf('sec-tools'), order.join(' '));
  await shot(page, '03-portfolio.png');
  /* the day's thread: a life looked at ties the first knot */
  const th0 = await page.evaluate(() => document.querySelectorAll('#rail .tab.tied').length);
  await page.evaluate(() => { const da = window.__da; da.select(da.S.obs.find(o => o.tx).id); }); await sleep(600);
  const th1 = await page.evaluate(() => ({ tied: [...document.querySelectorAll('#rail .tab')].map(t => t.classList.contains('tied')), kept: !!JSON.parse(localStorage.getItem('da.day.v1'))[0], tp: document.querySelector('#rail').style.getPropertyValue('--tp') }));
  check('starting and sending the signal tied the second knot; noticing a life ties the first; kept for the day', th0 === 1 && th1.tied.join() === 'true,true,false,false' && th1.kept && th1.tp === '46px', JSON.stringify({ th0, th1 }));
  await page.evaluate(() => window.__da.closeRecord()); await sleep(300);
  await page.evaluate(() => { window.__da.setOpen(true); window.__da.setView(3); }); await sleep(400);
  await tap(page, '#rail .tab[data-i="3"]'); await sleep(500);
  check('the same tab closes the page again', await page.evaluate(() => document.body.classList.contains('shut')));
  /* novel.global: the name, the muse, the radio playing on; the press's keys, packs and faces; a poster as a cards; the board out */
  const ng = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setOpen(true); da.setView(0); await wait(400); out.title = document.title; out.lockup = (document.querySelector('.lockup .lk-n') || {}).textContent; out.muse = !!document.querySelector('.lockup svg circle');
    out.icon = document.querySelector('#rail .tab[data-i="0"] use').getAttribute('href'); da.setRadio(true); da.setView(1); await wait(600); out.playsOn = da.S.radio;
    da.setView(2); await wait(1500); out.styles = document.querySelectorAll('#view [data-style]').length; out.packs = (() => { document.querySelector('#view [data-pick="strip"]').click(); document.querySelector('#pick [data-pk-tab="stick"]').click(); const n = document.querySelectorAll('#pick [data-pk-pack]').length; document.querySelector('#pick [data-pk-x]').click(); return n; })(); out.z = da.PRESS.z;
    const zt = k => document.querySelector(`#zine [data-zt="${k}"]`).click(); const nt = () => da.zineObjects().filter(o => o.daKind === 'text').length; const t0 = nt(); zt('text'); await wait(700); const f0 = (da.zineObjects().filter(o => o.daKind === 'text').pop() || {}).fontFamily; zt('text'); await wait(900); const f1 = (da.zineObjects().filter(o => o.daKind === 'text').pop() || {}).fontFamily;
    out.faces = [f0, f1]; out.texts = nt() - t0;
    zt('tape'); await wait(400); zt('tape'); await wait(900); const tp = da.zineObjects().filter(o => o.daKind === 'tape'); out.tape = (tp[tp.length - 1] || {}).type; zt('rag'); await wait(900); out.rag = da.zineObjects().some(o => o.daKind === 'rag');
    document.querySelector('#view [data-pick="strip"]').click(); await wait(400); document.querySelector('#pick [data-pk-tab="stick"]').click(); await wait(300); document.querySelector('#pick [data-pk-pack="goth"]').click(); await wait(400); out.goth = document.querySelectorAll('#pick [data-pk-k="stk"]').length; document.querySelector('#pick [data-pk-x]').click();
    const p = await da.savePoster(); da.setView(0); da.setOpen(false); da.map.jumpTo({ center: [p.lng, p.lat] }); da.life.redraw(); await wait(2500); const h = (() => { const q = da.POSTERS2.find(x => x.id === p.id)._hit; return q ? da.life.hit(q.x, q.y) : null; })(); out.hit = h && h.kind;
    await da.openPosterCard(p.id); await wait(400); out.card = !!document.querySelector('.card-view canvas.tv-card'); document.querySelector('.card-view [data-tv="x"]').click();
    da.setView(1); await wait(800); const pdf = await da.boardOut('pdf'); out.pdf = pdf ? await pdf.slice(0, 5).text() : null; return out; });
  check('novel.global: the name, the muse at the head of RADIO and on its tab; the radio plays on under the WISH MAKER', ng.title === 'novel.global' && ng.lockup === 'novel.global' && ng.muse && ng.icon === '#g-jelly' && ng.playsOn, JSON.stringify(ng));
  check('the PRINT SHOP: no readings row, the receipt larger than it prints, words again for another face, tape again for bandana, a bandana, eleven packs', ng.styles === 0 && ng.z > 1 && ng.faces[0] !== ng.faces[1] && ng.texts === 1 && ng.tape === 'image' && ng.rag && ng.packs === 11 && ng.goth > 10, JSON.stringify(ng));
  check('a poster on the map is a card that turns over; the board leaves as a PDF', ng.hit === 'poster' && ng.card && ng.pdf === '%PDF-', JSON.stringify(ng));
  /* the board's OUT key on the studio side: its menu is its own, so PNG takes the board away and SELECT stays shut */
  await page.evaluate(() => { window.__da.setOpen(true); window.__da.setView(1); }); await sleep(800);
  const [outPNG] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }).then(d => d.suggestedFilename(), () => ''), tap(page, '#board [data-bt="out"]').then(() => tap(page, '.pick [data-menu="0"]'))]); await sleep(400);
  const outSel = await page.evaluate(() => !!document.querySelector('#pick:not([hidden])'));
  check('the board’s OUT key: PNG downloads the board, and SELECT stays shut', /\.png$/.test(outPNG) && !outSel, JSON.stringify({ outPNG, outSel }));
  const ng2 = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setOpen(true); da.setView(0); await wait(400); const m = document.querySelector('[data-lmood="water"]'); m.click(); m.click(); out.tip = m.dataset.tip; out.mood = (JSON.parse(localStorage.getItem('da.prefs')).lm || {}).water;
    da.setView(2); await wait(1200); const z = []; for (let i = 0; i < 3; i++) { document.querySelector('#zine [data-zt="zoom"]').click(); await wait(200); z.push(da.PRESS.z); } out.z = z;
    da.setView(3); await wait(800); out.gallery = !document.querySelector('#gallery').hidden && !!document.querySelector('#gallery .gl-hero img'); out.filed = document.querySelectorAll('#sec-board .sig-row').length;
    document.querySelector('#ix-reset').click(); await wait(200); out.warn = !document.querySelector('#rst-w').hidden; document.querySelector('#rst-no').click(); await wait(100); out.kept = document.querySelector('#rst-w').hidden && da.POSTERS2.length > 0;
    da.setView(0); await wait(300); return out; });
  check('a layer\'s mood names itself on the hover as it turns; the strip at three sizes; the posters on the wall beside the stories; start again only after a warning', !!ng2.mood && !ng2.tip && ng2.mood !== 'weight' && new Set(ng2.z).size === 3 && ng2.gallery && ng2.filed >= 1 && ng2.warn && ng2.kept, JSON.stringify(ng2));
  const v5 = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    out.soon = document.querySelectorAll('#ctry option[disabled]').length; out.sounds = ['ship', 'toot', 'reward'].every(k => typeof da.snd[k] === 'function') && !da.snd.bed && !da.snd.drone;
    da.setView(0); await wait(300); out.pager = (document.querySelector('#sec-heat .pg-lcd') || {}).textContent;
    da.setView(2); await wait(1200); document.querySelector('#view [data-pick="strip"]').click(); await wait(400); document.querySelector('#pick [data-pk-tab="lives"]').click(); await wait(300); document.querySelector('#pick [data-pk-k="wild"][data-pk-id="any"]').click(); await wait(1500); document.querySelector('#pick [data-pk-x]') && document.querySelector('#pick [data-pk-x]').click();
    const ph = () => da.zineObjects().filter(o => o.daPhoto).map(o => Math.round(o.getScaledWidth())).join(); out.w0 = ph();
    for (const m of ['dots', 'lines', 'atk']) { document.querySelector(`[data-photo="${m}"]`).click(); await wait(700); } out.w1 = ph();
    da.setView(0); return out; });
  check('the places to come in the Country list; PRINTER ONLINE SOON; the ship, the tug and the rewards, and no bed of sound or drone under the radio; a photograph keeps its size through every look', v5.soon >= 8 && v5.pager === 'PRINTER ONLINE SOON' && v5.sounds && v5.w0 && v5.w0 === v5.w1, JSON.stringify(v5));
  /* alpha 0.2: the loop and the link; the Country on the radio only; the form as an archive files it; the shop's keys say what
     they are for; the stickers in drawers; send message; a card with its poster, and no share */
  const a2 = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setOpen(true); da.setView(0); await wait(400);
    out.ctry = !!document.querySelector('#ph .ctry'); out.fade = out.ctry ? getComputedStyle(document.querySelector('#ph .ctry')).animationName : '';
    document.querySelector('[data-loop]').click(); await wait(300); out.loop = da.LOOP.on && document.body.classList.contains('looping') && da.LOOPS.length > 0 && da.S.radio;
    const m = da.LOOP.m; const back = da.mixOfCode(da.mixCode(m)); out.code = da.mixCode(m);
    out.round = !!back && Math.abs(back.where.lat - m.where.lat) < 1e-4 && back.where.r === m.where.r && Object.keys(m.layers).every(k => back.layers[k].on === m.layers[k].on && back.layers[k].mood === m.layers[k].mood);
    document.querySelector('[data-loop]').click(); await wait(200); out.off = !da.LOOP.on;
    const nL = da.LOOPS.length; da.playLoop(da.LOOPS[0].id); await wait(300); out.again = da.LOOP.on && da.LOOP.m === da.LOOPS[0] && da.LOOPS.length === nL; da.setLoop(false); await wait(100); if (da.LOOPS.length < 2) { const m2 = da.mixNow(); m2.where.r = (m2.where.r || 750) + 250; m2.where.place = 'ELSEWHERE'; da.keepLoop(m2); da.refreshFour(); await wait(100); } da.playLoop(da.LOOPS[0].id); da.playLoop(da.LOOPS[1].id); await wait(200); out.swap = da.LOOP.ms.length === 1 && da.LOOP.m === da.LOOPS[1]; da.playLoop(da.LOOPS[1].id); out.stop = da.LOOP.m === da.LOOPS[0]; document.querySelector('#sec-heat [data-t4all]').click(); await wait(200); out.all = da.LOOP.ms.length === Math.min(4, da.LOOPS.length); document.querySelector('#sec-heat [data-loop-next]').click(); await wait(200); out.next = da.LOOP.ms.length === 1; da.setLoop(false, null); await wait(100); { const k = () => [...document.querySelectorAll('#sec-heat [data-t4k]')]; k()[0].click(); await wait(100); k()[1].click(); await wait(100); const two = da.LOOP.ms.length === 2 && k().filter(b => b.classList.contains('on')).length === 2; da.setRadio(false); await wait(100); const paused = !da.LOOP.on; da.setRadio(true); await wait(100); const back = da.LOOP.ms.length === 2; const n0 = da.LOOPS.length; document.querySelector('#sec-heat [data-t4save]').click(); await wait(400); out.mix = { two, paused, back, kept: (da.LOOPS[0].parts || []).length === 2 && da.LOOPS.length === Math.min(8, n0 + 1), link: (da.mixCode(da.LOOPS[0]).match(/;/g) || []).length === 1 }; k()[1].click(); await wait(100); out.mix.one = new Set(da.LOOP.ms.map(t => t.of)).size === 2; } da.setLoop(false, null); da.setRadio(false); await wait(100);
    const nK = da.LOOPS.length; document.querySelector('#sec-heat [data-song-keep]').click(); await wait(400); const nK1 = da.LOOPS.length; out.link = { kept: da.mixCode(da.LOOPS[0]) === da.mixCode(da.mixNow()) && nK1 <= nK + 1 }; document.querySelector('#sec-heat [data-song-keep]').click(); await wait(400); out.link.once = da.LOOPS.length === nK1 && da.mixCode(da.LOOPS[0]) === da.mixCode(da.mixNow());
    da.setView(1); await wait(700); out.ctry1 = !!document.querySelector('#ph .ctry');
    out.form = { icons: document.querySelectorAll('#wish-form .wf-i, #wish-form .wf-no, #wish-form .wf-seal, #wish-form label:not(.vs-cam) svg').length, margin: [...document.querySelectorAll('#wish-form .wf-m')].map(b => b.textContent).join() };
    da.setView(2); await wait(1200); out.shop = { head: document.querySelectorAll('#view .out-h').length, caps: document.querySelectorAll('#view .cap').length, sw: [...document.querySelectorAll('#view .ph-sw')].filter(i => /^data:image\/png/.test(i.src)).length, order: [...document.querySelectorAll('#view section')].map(x => x.id).filter(Boolean).join() };
    const open = () => [...document.querySelectorAll('#view .drawer')].filter(d => !d.hidden).map(d => d.id).join(); out.drawers = document.querySelectorAll('#view [data-drawer]').length; out.drawer = [open()]; document.querySelector('[data-drawer="look"]').click(); await wait(200); out.drawer.push(open()); document.querySelector('[data-drawer="look"]').click(); await wait(200); out.drawer.push(open());
    document.querySelector('#view [data-pick="strip"]').click(); await wait(500); out.opts = [...new Set([...document.querySelectorAll('#pick [data-pk-k]')].map(b => b.dataset.pkK))].join(); const n0 = da.zineObjects().length; document.querySelector('#pick [data-pk-k="p"]').click(); await wait(1200); const n1 = da.zineObjects().length; document.querySelector('#pick .pk-link input').value = 'https://example.org/a-zine'; document.querySelector('#pick .pk-link button').click(); await wait(800); document.querySelector('#pick [data-pk-x]').click(); out.placed = [n0, n1, da.zineObjects().length, da.zineObjects().slice(-1)[0].daKind]; out.tips = document.querySelectorAll('#dr-look [data-tip], #dr-look .cap2').length;
    const base = da.zineObjects().find(o => o.daKind === 'base'); out.base = base ? { sel: base.selectable, x: base.lockMovementX, rot: base.lockRotation, ctl: base.hasControls } : null;
    da.setView(3); await wait(800); out.send = { text: ((document.querySelector('#sec-quick .qp-go') || {}).textContent || '').trim(), icon: !!document.querySelector('#sec-quick .qp-go svg use[href="#g-epson"]') }; { const t = document.querySelector('#qp-t'); t.value = 'A note to the printer'; t.dispatchEvent(new Event('input', { bubbles: true })); await wait(400); document.querySelector('#sec-quick .qp-go').click(); for (let i = 0; i < 24 && document.querySelector('#qp-t').value; i++) await wait(250); out.send.cleared = document.querySelector('#qp-t').value === '' && !(JSON.parse(localStorage.getItem('da.quick.v1') || '{}').t); out.send.tip = document.querySelector('#sec-quick .qp-go').dataset.tip; } { const f = document.querySelector('#sec-printer .pt'); const ph = f && f.querySelector('.pt-ph'); out.pt0 = { fig: !!f, photo: !!ph && /printer-top\.jpg/.test(ph.getAttribute('src') || ''), leds: f ? f.querySelectorAll('.pt-led').length : 0, lit: f ? (f.classList.contains('on') || f.classList.contains('off')) : false }; da.ptPrint('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'DA-TEST', 'waiting'); await wait(300); out.pt1 = { printing: f.classList.contains('printing'), paper: !!f.querySelector('.pt-paper img'), over: f.querySelector('.pt-over').textContent, build: !!f.querySelector('.pt-build[href="kit.html"][target="_blank"]') }; } out.loops = document.querySelectorAll('#sec-loops').length; da.setView(2); await wait(900); document.querySelector('#view [data-pick="strip"]').click(); await wait(400); out.made = document.querySelectorAll('#pick [data-pk-k="R"]:not([data-pk-id=""])').length; document.querySelector('#pick [data-pk-x]').click(); da.setView(3); await wait(600);
    const card = da.deck().find(c => c.kind === 'poster'); if (card) { await da.openCard(card); await wait(500); out.card = { share: document.querySelectorAll('.card-view [data-tv="share"]').length, keys: [...document.querySelectorAll('.card-view .tv-k b')].map(b => b.textContent).join('|'), poster: !!document.querySelector('.card-view .tv-poster img') }; document.querySelector('.card-view [data-tv="x"]').click(); }
    da.setView(0); return out; });
  check('loop keeps this sound playing, and is kept, and plays again exactly as it was, kept among what SELECT offers in PRINT and not on the portfolio; its link carries the place and every layer and comes back the same; its main key keeps the track among the songs', a2.loop && a2.round && a2.off && a2.again && a2.swap && a2.stop && a2.all && a2.next && a2.mix && a2.mix.two && a2.mix.paused && a2.mix.back && a2.mix.kept && a2.mix.link && a2.mix.one && a2.loops === 0 && a2.made >= 1 && /^-?\d+\.\d{4},-?\d+\.\d{4},\d+,([01]\d[0-9a-z]){5}$/.test(a2.code) && a2.link.kept && a2.link.once, JSON.stringify(a2));
  check('the Country stands on the radio only, fading; the W.I.S.H. a handheld, I and its poem lettered in the margin of its screen, no marks or numbers', a2.ctry && a2.fade === 'ctryfade' && !a2.ctry1 && a2.form.icons === 0 && a2.form.margin === 'I,W,I,S,H,BY', JSON.stringify(a2));
  check('the print shop in the order it is used, the story, the looks, then the paper and the keys out; no heading over the print key; the looks the one drawer, everything else to put down from SELECT; no hover words on the looks; a poster and a link placed from SELECT; the story at the head moves up and down only', a2.shop.head === 0 && a2.shop.caps >= 9 && a2.shop.sw >= 5 && /sec-slips,sec-drawers,sec-style,sec-out/.test(a2.shop.order) && a2.drawers === 1 && a2.drawer.join('|') === '|dr-look|' && a2.tips === 0 && /p/.test(a2.opts) && /R/.test(a2.opts) && a2.placed[1] === a2.placed[0] + 1 && a2.placed[2] === a2.placed[1] + 1 && a2.placed[3] === 'qr' && !!a2.base && a2.base.sel && a2.base.x && a2.base.rot && !a2.base.ctl, JSON.stringify(a2));
  check('the printer at novel.global from above, heading the portfolio: the photograph, its lights lit as the printer is; something sent comes out of its own slot, the words over the lid while it prints', !!a2.pt0 && a2.pt0.fig && a2.pt0.photo && a2.pt0.leds === 3 && a2.pt0.lit && a2.pt1.printing && a2.pt1.paper && a2.pt1.over === 'DA-TEST' && a2.pt1.build, JSON.stringify({ pt0: a2.pt0, pt1: a2.pt1 }));
  check('send message: a printer and no words, its hover saying it prints directly to novel.global if online; sent, the form clears; a card turned over beside its poster, its keys with their words, and no share', a2.send.text === '' && a2.send.icon && a2.send.cleared && a2.send.tip === 'Message prints directly to novel.global if online' && !!a2.card && a2.card.share === 0 && a2.card.poster && /to the W.I.S.H. board[\s\S]*to the print shop/.test(a2.card.keys), JSON.stringify(a2));
  const v11 = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setOpen(true); da.setView(3); await wait(900); const n0 = document.querySelectorAll('#sec-songs .album').length; const r0 = da.S.scan.r; da.LOOPS.forEach(l => { l.at -= 7e5; }); da.S.scan.r = r0 + 250; document.querySelector('#view [data-song-keep]').click(); await wait(1500); da.S.scan.r = r0;
    out.songs = [n0, document.querySelectorAll('#sec-songs .album').length, !!(document.querySelector('#sec-songs .al-card') || {}).src, !!document.querySelector('#sec-songs [data-song-file]') && !document.querySelector('[data-song-sound], [data-t4sound]')];
    out.order = [...document.querySelectorAll('#view > .sec, #view > details.sec')].map(x => x.id).filter(x => ['sec-board', 'sec-songs', 'sec-briefs', 'sec-src'].includes(x)).join();
    out.case = (document.querySelector('#sec-briefs .lab-w') || {}).textContent; out.count = [(document.querySelector('#sec-board .labi b') || {}).textContent, String(document.querySelectorAll('#sec-board .sig-row, #sec-board .sig-line').length)];
    out.build = (document.querySelector('#sec-printer .pt-build') || {}).textContent;
    da.setView(2); await wait(1500); const ks = [...document.querySelectorAll('#zine [data-zt]')].map(b => b.dataset.zt); out.keys = [ks.indexOf('zoom'), ks.indexOf('short') === ks.indexOf('len') + 1];
    return out; });
  check('novel.global: SONGS second, each kept song an album, its card slid out of the sleeve, played or shared; CASE STUDIES above the sources; the stories counted as shown; the build key: BUILD A SOLAR THERMAL PRINTER on two lines; on PRINT, closer second, shorter beside longer', v11.songs[1] === v11.songs[0] + 1 && v11.songs[2] && v11.songs[3] && v11.order === 'sec-board,sec-songs,sec-briefs,sec-src' && v11.case === 'CASE STUDIES' && v11.count[0] === v11.count[1] && v11.build === 'BUILD A SOLARTHERMAL PRINTER' && v11.keys[0] === 1 && v11.keys[1], JSON.stringify(v11));
  /* a link to the radio, opened: tuned there, its layers as they were, play waiting for a touch */
  await page.goto('https://oan.test/studio?fresh=1#mix=-37.7712,144.9601,750,121000010128'); await ready(page); await sleep(2500);
  const lk = await page.evaluate(() => { const da = window.__da; return { lat: +da.S.scan.lat.toFixed(4), r: da.S.scan.r, water: da.T4.water, comm: da.T4.community, poll: da.T4.pollution, mood: (da.prefs.lm || {}).pollution, view: da.S.view, radio: da.S.radio }; });
  check('a radio link opened tunes the radar where it was made, with its layers and moods, and waits for play', lk.lat === -37.7712 && lk.r === 750 && lk.water === false && lk.comm === false && lk.poll === true && lk.mood === 'blown' && lk.view === 0 && !lk.radio, JSON.stringify(lk));
  await ctx.close();
} catch (e) { results.push(`FAIL  section smoke: ${e.message.split('\n').slice(0, process.env.DBG_STACK ? 8 : 1).join(' | ')}`); }

// ───────── the portfolio: a post published on the approval page, listed in the app and read on its own page ─────────
if (run('portfolio')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'portfolio');
  const made = await admin('posts', { title: 'Fan night at Kines', cat: 'case study', summary: 'Twelve fans repaired before the first 35°.', body: 'We met at six.\n\n## What worked\n\nA queue, a bench, a list.', links: ['https://example.org/fans'], status: 'published' });
  await admin('posts', { title: 'A draft nobody sees', body: 'Not yet.' });
  await admin('settings', { blogShow: true });
  await page.goto('https://oan.test/studio'); await ready(page); await tab(page, 3); await sleep(1200);
  const inApp = await page.evaluate(() => ({ view: window.__da.S.view, rows: [...document.querySelectorAll('#sec-work .sig-line')].map(a => ({ t: a.querySelector('.hl').textContent, href: a.getAttribute('href'), cat: a.querySelector('.code').textContent })) }));
  check('PORTFOLIO lists the work published, never a draft, each linking to its own page', inApp.view === 3 && inApp.rows.length === 1 && inApp.rows[0].t === 'Fan night at Kines' && inApp.rows[0].cat === 'CASE STUDY' && inApp.rows[0].href === `blog.html#${made.slug}`, JSON.stringify(inApp));
  await page.goto('https://oan.test/blog.html'); await sleep(1200);
  const idx = await page.evaluate(() => ({ home: document.querySelector('header .home').textContent, title: document.title, cats: [...document.querySelectorAll('h2.cat')].map(h => h.innerText.replace(/\s+/g, ' ')), rows: document.querySelectorAll('ol.list li').length, night: document.documentElement.classList.contains('night') }));
  await page.click('ol.list a'); await sleep(900);
  const one = await page.evaluate(() => ({ h1: document.querySelector('article h1').textContent, heads: [...document.querySelectorAll('article .body h3')].map(h => h.textContent), paras: document.querySelectorAll('article .body p').length, links: [...document.querySelectorAll('article .links a')].map(a => a.textContent), scripts: document.querySelectorAll('article script').length }));
  check('blog.html, novel.global: the work by category as a list with counts; a post on its own address, its body set as text', idx.home === 'novel.global' && idx.title === 'novel.global' && idx.cats.join() === 'CASE STUDY 1' && idx.rows === 1 && one.h1 === 'Fan night at Kines' && one.heads.join() === 'What worked' && one.paras === 2 && one.links.join() === 'example.org/fans' && !one.scripts, JSON.stringify({ idx, one }));
  await shot(page, '04-portfolio-post.png');
  /* published by hand on the approval page, as it is done for real: PUBLISH, and the post is listed for everyone */
  await page.goto('https://oan.test/admin.html'); await sleep(800);
  await page.fill('#key', ADMIN_KEY); await page.click('#gate button[type="submit"]'); await sleep(900);
  await deskTo(page, 'posts'); await sleep(700);
  await page.click('button:has-text("NEW POST")'); await sleep(500);
  await page.fill('input[name="title"]', 'Published by hand'); await page.fill('textarea[name="body"]', 'One paragraph.');
  await page.click('form.ed button.on'); await sleep(1200);
  const byHand = await page.evaluate(async () => ({ note: (document.querySelector('.ed .note') || {}).textContent || '', list: ((await (await fetch('/api/posts', { cache: 'no-store' })).json()).posts || []).map(p => p.title) }));
  check('a post written and published by hand on the approval page is listed for everyone, and the page says it is live', /live at/i.test(byHand.note) && byHand.list.includes('Published by hand'), JSON.stringify(byHand));
  for (const x of (await admin('posts')).posts) await admin(`posts/${x.id}`, { action: 'delete' });
  /* 1.0 C on the approval page: the calibration strip drawn from PRINT QUALITY, and STYLES · MOD PACKS with the house listed */
  await deskTo(page, 'quality'); await sleep(900); await page.click('button:has-text("SEE THE STRIP")'); await sleep(400);
  const cal0 = await page.evaluate(() => ({ strip: (document.querySelector('section.ed .big canvas') || {}).width || 0, opts: [...document.querySelectorAll('select')].filter(se => se.options[0] && /^(GREY 16 · ORDER 2|ORDER 2) \(DEFAULT\)$/.test(se.options[0].textContent)).length }));
  await deskTo(page, 'styles'); await sleep(900);
  const cal = await page.evaluate(s => ({ strip: s, styles: [...document.querySelectorAll('section.ed h3')].map(h => h.dataset.key).includes('STYLES · MOD PACKS'), house: /HOUSE · PRESS · QUIET · LOUD/i.test(document.body.innerText) }), cal0.strip);
  await deskTo(page, 'tune'); await sleep(900);
  check('the approval page draws the calibration strip at the printer\'s width and lists the house styles beside the mod packs', cal.strip === 512 && cal.styles && cal.house, JSON.stringify(cal));
  /* the photo test, round GREY 16 ORDER 2 alone: the sixteen greys numbered, then the photograph as saved and one change at a time */
  const t0 = Date.now(); await page.click('button:has-text("SEE TONE TEST")'); await page.waitForFunction(() => /dot for dot/i.test(document.body.innerText), null, { timeout: 30000 }); const ms = Date.now() - t0;
  const pt = await page.evaluate(async () => { const T = window.THERMAL, im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = '/cards/found-dog.jpg'; });
    const c = T.photoTest(im, { dots: 512 }).c, d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let grey = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) grey++;
    return { w: c.width, h: c.height, grey }; }); pt.opts = cal0.opts;
  /* the tone test on the settings page: the photograph light, normal and dark, as each prints now; the tone reaches every print's settings */
  const tt = await page.evaluate(() => { let e = [...document.querySelectorAll('section.ed h3')].find(h => h.dataset.key === 'TONE'); while (e && !(e.classList && e.classList.contains('big'))) e = e.nextElementSibling;
    const c = e && e.querySelector('canvas'), d = c ? c.getContext('2d').getImageData(0, 0, c.width, c.height).data : []; let grey = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) grey++;
    const T = window.THERMAL, g = t => T.settle({ tone: t }).gamma; return { w: c ? c.width : 0, h: c ? c.height : 0, grey, tones: [...document.querySelectorAll('[data-tone]')].map(b => b.dataset.tone + (b.classList.contains('on') ? '*' : '')).join(), order: g('light') < g('normal') && g('normal') < g('dark'), unknown: T.settle({ tone: 'x' }).tone, each: [...document.querySelectorAll('button')].filter(b => /^PRINT (LIGHT|NORMAL|DARK)$/.test(b.textContent)).length }; });
  check('the tone test: the photograph light, normal and dark at the printer\'s width, in greys; LIGHT, NORMAL and DARK to choose (NORMAL as built), each printable on its own; light lifts and dark deepens every print', tt.w === 512 && tt.h > 900 && tt.grey > 0 && tt.tones === 'light,normal*,dark' && tt.order && tt.unknown === 'normal' && tt.each === 3, JSON.stringify(tt));
  /* its bytes: four layers per grey part, all ORDER 2 (high bit first): step 1 of the steps (darkness 14, 1110) is full in the first layer and
     empty in the fourth; told ORDER 1 the first layer is empty; one-bit rows stay GS v 0; it fits a print */
  Object.assign(pt, await page.evaluate(async () => { const T = window.THERMAL, im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = '/cards/found-dog.jpg'; });
    const t = T.photoTest(im, { dots: 512 }), raw = atob(T.raster(t.c, { grey: true }, t.steps)), at = [], plain = atob(T.raster(t.c, {}, t.steps)), r1 = atob(T.raster(t.c, { grey: true, order: 'a' }, t.steps.map(s => ({ y: s.y })))); let mono = 0, shown = 0;
    for (let i = 0; i < raw.length - 8; i++) { const k = j => raw.charCodeAt(i + j); if (k(0) === 0x1D && k(1) === 0x28 && k(2) === 0x4C && k(5) === 0x30 && k(6) === 0x70 && k(7) === 0x34) at.push(i); if (k(0) === 0x1D && k(1) === 0x28 && k(2) === 0x4C && k(3) === 2 && k(5) === 0x30 && k(6) === 0x32) shown++; if (k(0) === 0x1D && k(1) === 0x76 && k(2) === 0x30) mono++; }
    const a1 = r1.indexOf('\x1D(L'); return { stores: at.length, shown, mono, o1: raw.charCodeAt(at[0] + 15 + 6), o4: raw.charCodeAt(at[3] + 15 + 6), r1: r1.charCodeAt(a1 + 15 + 6), c1: raw.charCodeAt(at[0] + 10), c4: raw.charCodeAt(at[3] + 10), bytes: raw.length, plainGrey: /\(L/.test(plain), keys: t.keys.join('|'), head: t.said[0] }; }));
  const pc = await page.evaluate(() => { const cs = [...document.querySelectorAll('section.ed .big canvas')]; return cs[cs.length - 1].toDataURL('image/png'); }); fs.writeFileSync(path.join(SHOTS, 'photo-test-slip.png'), Buffer.from(pc.split(',')[1], 'base64'));
  check('the photo test is round GREY 16 ORDER 2 alone: the sixteen greys numbered, then as saved, spread wide, no spread, lighter, darker, more detail at the printer\'s width; greys sent ORDER 2 (high bit first) unless told ORDER 1; words one-bit; small enough to send; GREY 16 and ORDER 2 the approval page\'s defaults', pt.w === 512 && pt.h > 1500 && pt.h < 4500 && pt.grey > 0 && pt.opts === 2 && pt.stores >= 28 && pt.stores % 4 === 0 && pt.shown === pt.stores / 4 && pt.mono > 4 && pt.o1 === 255 && pt.o4 === 0 && pt.r1 === 0 && pt.c1 === 0x31 && pt.c4 === 0x34 && pt.bytes * 4 / 3 < 900e3 && pt.plainGrey === false
    && /^GREY STEPS.*\|A  AS SAVED · MID 0.85 · LOCAL 0.35 · EDGES 0.7\|B  SPREAD WIDE.*\|C  NO SPREAD.*\|D  LIGHTER · MID 0.7 .*\|E  DARKER · MID 1 .*\|F  MORE DETAIL · MID 0.85 · LOCAL 0.55 · EDGES 1.1$/.test(pt.keys) && / · GREY 16 · ORDER 2 · /.test(pt.head), JSON.stringify({ ...pt, ms }));
  /* TUNE: the saved settings reach the paper. The owner's tweak beats the set and the style, a way from the photo test brings its own
     tones, each step either side really changes the dots, and each heat band tells the printer its own darkness */
  await page.click('button:has-text("SEE TONE TEST")'); await page.waitForFunction(() => { let e = [...document.querySelectorAll('section.ed h3')].find(h => h.dataset.key === 'TONE'); while (e && !(e.classList && e.classList.contains('big'))) e = e.nextElementSibling; return e && e.querySelector('canvas'); }, null, { timeout: 30000 });
  const tu = await page.evaluate(async () => { const T = window.THERMAL, im = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = '/cards/found-dog.jpg'; });
    const blacks = c => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 128) n++; return n / (d.length / 4); };
    const Q = T.settle({ preset: 'crisp' }), lo = blacks(T.photo(im, 160, { ...Q, gamma: 0.55 }, 200)), hi = blacks(T.photo(im, 160, { ...Q, gamma: 0.95 }, 200));
    const t = T.tune(im, { dots: 512, q: Q }), raw = atob(T.raster(t.c, T.opts(Q), t.steps)); let dens = 0; for (let i = 0; i < raw.length - 5; i++) if (raw.charCodeAt(i) === 0x1D && raw.charCodeAt(i + 1) === 0x28 && raw.charCodeAt(i + 2) === 0x4B && raw.charCodeAt(i + 5) === 0x32) dens++;
    const Qg = T.settle({ dither: 'grey' }), tg = T.tune(im, { dots: 512, q: Qg }), rg = atob(T.raster(tg.c, Object.assign(T.opts(Qg), { grey: true }), tg.steps)), tx = T.textTest({ dots: 512 }), rt = atob(T.raster(tx.c, { after: tx.after })), td = tx.c.getContext('2d').getImageData(0, 0, tx.c.width, tx.c.height).data; let tgrey = 0; for (let i = 0; i < td.length; i += 4) if (td[i] !== 0 && td[i] !== 255) tgrey++;
    let e = [...document.querySelectorAll('section.ed h3')].find(h => h.dataset.key === 'TONE'); while (e && !(e.classList && e.classList.contains('big'))) e = e.nextElementSibling; const c = e.querySelector('canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let grey = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) grey++;
    const df = T.settle({}), dq = T.settle({ preset: 'bold', cal: { b: 3, m: 6, w: 10 } });
    return { def: [df.dither, df.order, df.gamma, df.local, df.sharpen, df.clip, df.contrast, T.opts(df).order, dq.dither, dq.gamma, dq.bolden, T.settle({}, { dither: 'floyd' }).dither, T.settle({ order: 'a' }).order].join(), own: T.settle({ preset: 'soft', gamma: 1.1 }, { gamma: 0.7 }).gamma, way: T.settle({ dither: 'fs' }).gamma, old: T.settle({ dither: 'blue' }).dither, lo: +lo.toFixed(3), hi: +hi.toFixed(3), dens, w: t.c.width, h: t.c.height, grey, gBytes: rg.length, gStores: (rg.match(/\x1D\(L..0p4/gs) || []).length, text: [tx.c.width, tx.c.height, tgrey, /FONT B/.test(rt), /\x1BM\x01/.test(rt)] }; });
  check('GREY 16 ORDER 2 is the default: nothing saved prints every photograph in the sixteen greys with D\'s tones and a sixth more detail (the curve for dots left out), a style or the owner may still choose dots or order 1', tu.def === 'grey,b,0.85,0.35,0.7,0.5,0,b,grey,0.85,1,floyd,a', tu.def);
  check('TUNE proves the saved settings print: the owner\'s tweak wins, a test way brings its tones (an old way gone goes to the nearest), a step changes the dots, each speed band is sent, and in greys (the default) it fits a print', tu.own === 1.1 && tu.way === 0.78 && tu.old === 'fs' && tu.hi - tu.lo > 0.04 && tu.dens >= 4 && tu.w === 512 && tu.h > 900 && tu.gStores >= 28 && tu.gBytes < 675e3, JSON.stringify(tu));
  check('the text test: the site\'s words four ways at the printer\'s width, solid ink, then the printer\'s own letters as text (font A and B)', tu.text[0] === 512 && tu.text[1] > 500 && tu.text[2] === 0 && tu.text[3] && tu.text[4], JSON.stringify(tu.text));
  const tc = await page.evaluate(() => { let e = [...document.querySelectorAll('section.ed h3')].find(h => h.dataset.key === 'TONE'); while (e && !(e.classList && e.classList.contains('big'))) e = e.nextElementSibling; return e.querySelector('canvas').toDataURL('image/png'); }); fs.writeFileSync(path.join(SHOTS, 'tone-slip.png'), Buffer.from(tc.split(',')[1], 'base64'));
  /* EVERY LINE: a line of the paper's three cards and the home's toggle word changed on the approval page, seen at once; empty brings each back */
  await deskTo(page, 'words'); await page.waitForSelector('section.ed h3:has-text("EVERY LINE")'); await page.waitForSelector('[data-t="PAPER"] input');
  const lineIn = (t, d) => page.locator(`[data-t="${t}"] input[placeholder="${d}"]`);
  await lineIn('PAPER', 'Stories, quests and workshops, told on paper.').fill('Told on paper, together.');
  await page.click('button[data-t="HOME"]'); await lineIn('HOME', 'GHOST').fill('PHANTOM');
  await page.locator('section.ed:has(h3:has-text("EVERY LINE")) button.on:has-text("SAVE")').click(); await page.waitForFunction(() => /Saved\. 2 changed\./.test(document.body.innerText));
  const lp = await ctx.newPage(); await lp.goto('https://oan.test/paper'); await lp.waitForFunction(() => /Told on paper, together\./.test(document.querySelector('#three').textContent), null, { timeout: 8000 }).catch(() => {});
  const lines1 = await lp.evaluate(() => [...document.querySelectorAll('#three button')].map(b => b.textContent)); await lp.close();
  check('EVERY LINE: a line of the paper\'s three cards changed on the approval page shows on the paper, the others as built', lines1[2] === 'Told on paper, together.' && /Raspberry Pi/.test(lines1[0]), JSON.stringify(lines1));
  const sy = JSON.parse((await admin('settings')).say || '{}'); check('EVERY LINE keeps only the lines changed, each by the line as built', JSON.stringify(sy) === JSON.stringify({ 'Stories, quests and workshops, told on paper.': 'Told on paper, together.', GHOST: 'PHANTOM' }), JSON.stringify(sy));
  /* read again: a word that sits in two tabs shows its change in both, and emptied in one is emptied in both */
  await page.reload(); await deskTo(page, 'words'); await page.waitForSelector('[data-t="PAPER"] input'); const both = await page.evaluate(() => [...document.querySelectorAll('input[placeholder="GHOST"]')].map(i => i.value));
  check('EVERY LINE: a word in two tabs is changed in both', both.length > 1 && both.every(v => v === 'PHANTOM'), JSON.stringify(both));
  await page.click('button[data-t="HOME"]'); await lineIn('HOME', 'GHOST').fill(''); await page.click('button[data-t="PAPER"]'); await lineIn('PAPER', 'Stories, quests and workshops, told on paper.').fill('');
  await page.locator('section.ed:has(h3:has-text("EVERY LINE")) button.on:has-text("SAVE")').click(); await page.waitForFunction(() => /Saved\. 0 changed\./.test(document.body.innerText));
  check('EVERY LINE emptied brings every line back as built', ((await admin('settings')).say || '{}') === '{}', '');
  /* the desk in six groups: every page draws with its own heading and nothing is lost from the old long pages; FIND finds by any word;
     a section typed in is marked unsaved with one key to save it; on a phone the groups sit along the foot */
  const desk = await page.evaluate(async () => { const ids = [...document.querySelectorAll('#tabs [data-tab]')].map(b => b.dataset.tab), seen = {}, bad = [];
    for (const id of ids) { location.hash = id; for (let i = 0; i < 60 && !(document.querySelector('main h2') && !document.querySelector('main').hasAttribute('aria-busy') && !/(LOADING|Loading…)/.test(document.querySelector('main').innerText.slice(0, 40)) && (document.querySelector('#tabs [data-tab].on') || {}).dataset?.tab === id); i++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 250));
      const m = document.querySelector('main'); if (/No answer/i.test(m.innerText) || !m.querySelector('h2')) bad.push(id); m.querySelectorAll('h3').forEach(h => { seen[h.dataset.key || h.textContent.trim()] = 1; }); if (/(^|\s)null(\s|$)/.test(m.innerText)) bad.push(id + ':null'); }
    const want = ['PRINT QUALITY', 'TONE', 'STYLES · MOD PACKS', 'SENT WITHOUT A PRINT', 'WHO CAN PRINT', 'TIME BETWEEN PRINTS', 'TOUCH SCREENS', 'MAKING', 'WHO SEES WHAT PEOPLE MAKE', 'COURSES', 'WILD AXIS', 'BOOK CLUB LISTS', 'EVERY LINE', 'THE JOINED SLIP', 'OPEN JOINING', 'CODES', 'CLASS', 'DEVICES', 'MOTION AND PHREAK', 'START AND BOOTH', 'NOTICE', 'COUNTRY', 'LAN PARTIES', 'BLOG · THE TWELVE CURATIONS', 'PORTFOLIO · SOURCES', 'BACK TO THE BASE VERSION', 'LIVING', 'PHOTOGRAPHS', 'THE MOON', 'THE BUOY', 'THE EXAMPLE · ITS POSTER AND BOARD 00', 'BOARD 01 · THE TEMPLATE', 'ETHICS AND AI DISCLOSURE', 'INTENTION AND W.I.S.H. · THE WORDS', 'CITIES AND DATA PACKS', 'CARDS', 'CARDS · AS TEXT', 'PHOTOS', 'CARD PICTURES', 'THE LABEL', 'THE FILM', 'CARD NOTES', 'BUILDS', 'DRAFTS IN THIS BROWSER', 'THIS BROWSER', 'BACKUP AND REBUILD', 'BRING A BACKUP BACK', 'UPLOAD ZIP', 'PAIR AN ISLAND'];
    const lost = want.filter(h => !seen[h]);
    const f = document.querySelector('#find'); f.value = 'booth'; f.dispatchEvent(new Event('input')); const hit = (document.querySelector('#found [data-to]') || {}).dataset?.to; f.value = ''; document.querySelector('#found').hidden = true;
    location.hash = 'words'; await new Promise(r => setTimeout(r, 1500)); const inp = document.querySelector('main section.ed input[type=text], main section.ed textarea'); inp.value += ' '; inp.dispatchEvent(new Event('input', { bubbles: true }));
    const dirty = !!inp.closest('.dirty') && !document.querySelector('#pend').hidden; inp.closest('.dirty').classList.remove('dirty'); document.querySelector('#pend').hidden = true;
    return { pages: ids.length, bad, lost, hit, dirty }; });
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(300);
  const deskM = await page.evaluate(() => { const b = document.querySelector('#bar'), s = document.querySelector('#subs'); return { bar: getComputedStyle(b).display, groups: b.querySelectorAll('[data-grp]').length, subs: getComputedStyle(s).display, rail: getComputedStyle(document.querySelector('#tabs')).display, wide: document.documentElement.scrollWidth <= 392 }; });
  await shot(page, '04-admin-phone.png'); await page.setViewportSize({ width: 1440, height: 900 });
  check('the approval page in six groups: every page draws, no section is lost, FIND finds by any word, unsaved is shown, and on a phone the groups sit along the foot',
    desk.pages === 22 && !desk.bad.length && !desk.lost.length && desk.hit === 'first' && desk.dirty && deskM.bar === 'grid' && deskM.groups === 6 && deskM.subs === 'flex' && deskM.rail === 'none' && deskM.wide, JSON.stringify({ desk, deskM }));
  await ctx.close();
} catch (e) { results.push(`FAIL  section portfolio: ${e.message.split('\n')[0]}`); }

// ───────── pairing an island: its slip, scanned, opens the approval page on PRINTERS with its code; APPROVE, and the island takes its token by itself (ONLY=pair) ─────────
if (run('pair')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'pair');
  const ask = await (await apiServer.fetch(new URL('/api/pair', API_O), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Laundromate' }) })).json();
  await page.goto('https://oan.test/admin.html#pair=' + ask.code); await sleep(800);
  await page.fill('#key', ADMIN_KEY); await page.click('#gate button[type="submit"]'); await sleep(1500);
  const seen = await page.evaluate(() => ({ tab: (document.querySelector('#tabs [data-tab].on') || {}).dataset?.tab, card: [...document.querySelectorAll('main section h3')].map(h => h.dataset.key || h.textContent)[0], note: (document.querySelector('section.printer .note + .acts + div .note') || {}).textContent || '', opt: (document.querySelector('section.printer select option') || {}).textContent || '' }));
  await page.click('section.printer button:has-text("APPROVE")'); await sleep(900);
  const got = await (await apiServer.fetch(new URL('/api/pair/poll', API_O), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ device: ask.device }) })).json();
  check('the code on an island slip, scanned, opens PAIR AN ISLAND with its name; APPROVE hands the island a new printer and its token', seen.tab === 'printers' && seen.card === 'PAIR AN ISLAND' && /LAUNDROMATE/.test(seen.note) && /A NEW PRINTER: LAUNDROMATE/.test(seen.opt) && got.printer === 'laundromate' && got.token && got.token.length === 32, JSON.stringify({ seen, printer: got.printer }));
  await shot(page, '04-admin-pair.png');
  await page.goto('https://oan.test/admin.html#finder'); await sleep(1800); const wh = await page.evaluate(() => { const c = [...document.querySelectorAll('section.printer[data-isle]')].find(x => /laundromate/i.test(x.textContent)); return c ? [...c.querySelectorAll('h3')].map(h => h.dataset.key || h.textContent.trim()) : []; });
  check('a paired island has its own card, with WHERE IT IS for the map', wh.includes('WHERE IT IS') && wh.includes('SET-UP'), JSON.stringify(wh));
  /* ghost islands: one folded row for them all; opened, a folded row each; opened, its card */
  const gi = []; for (const name of ['Same Name', 'Same Name']) gi.push(await (await apiServer.fetch(new URL('/api/ghost', API_O), { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '10.9.9.9' }, body: JSON.stringify({ name }) })).json());
  await page.goto('https://oan.test/admin.html#printers'); await page.reload(); await sleep(1800);
  const gh = await page.evaluate(() => { const vis = e => !!e && e.getClientRects().length > 0, rows = [...document.querySelectorAll('main .ghosts')], g = rows[0], o = { rows: rows.length }; if (!g) return o; const cs = [...g.querySelectorAll(':scope > .printer')];
    o.n = cs.length; o.val = g.querySelector(':scope > .val').textContent; o.shut = !cs.some(vis); o.real = !g.querySelector('[data-isle="novelglobal"], [data-isle="laundromate"]') && vis(document.querySelector('[data-isle="laundromate"] h3')); g.querySelector(':scope > h3').click(); o.each = cs.every(c => vis(c) && !c.classList.contains('open') && !vis(c.querySelector('details')));
    cs[0].querySelector(':scope > h3').click(); o.card = vis(cs[0].querySelector('details')) && !cs[1].classList.contains('open') && g.classList.contains('open'); return o; });
  check('ghost islands stand in one folded row, a folded row each inside it, and each still opens its own card; a real island stays outside', gh.rows === 1 && gh.n >= 2 && gh.val === String(gh.n) && gh.shut && gh.real && gh.each && gh.card, JSON.stringify(gh));
  for (const g of gi) if (g.id || g.printer) await apiServer.fetch(new URL('/api/admin/printers/' + (g.id || g.printer), API_O), { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + ADMIN_KEY }, body: JSON.stringify({ action: 'drop' }) });
  await ctx.close();
} catch (e) { results.push(`FAIL  section pair: ${e.message.split('\n')[0]}`); }

// ───────── the fronts: the quickest way from a sound to a receipt; the example; BOARD 00, and its editing from the approval page ─────────
if (run('fronts')) try {
  const ctx = await newCtx(); await wire(ctx, { first: true }); await ctx.addInitScript(() => { window.__noStart = true; }); const page = await ctx.newPage(); watch(page, 'fronts');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page); await sleep(800);
  const fr = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setOpen(true); da.setView(0); await wait(700);
    out.nino = []; { const n = document.querySelector('#view [data-nino]'); n.click(); out.nino.push(!!da.prefs.nino, document.body.classList.contains('nino')); n.click(); out.nino.push(!!da.prefs.nino, document.body.classList.contains('nino')); }
    out.front = da.faceOf(0); out.keys = [...document.querySelectorAll('#view button')].map(b => (b.dataset.radio != null ? 'play' : b.dataset.knob ? 'knob' : b.className.split(' ')[0])); out.stock0 = !!document.querySelector('#view .dev.radio') && !document.querySelector('#view .mod, #view .mod-cap');
    out.up0 = ['up-lora', 'up-run', 'up-plate', 'h-screw'].every(c => !!document.querySelector(`#view .simple-r .dev.radio.upg .${c}`));
    out.flip = !!document.querySelector('#view [data-flip]'); out.step = (document.querySelector('#view .steps.clues .st.now .st-w') || {}).textContent;
    const v0 = +document.querySelector('[data-knob="water"]').getAttribute('aria-valuenow'); document.querySelector('[data-knob="water"]').click(); await wait(200); out.knob = [v0, +document.querySelector('[data-knob="water"]').getAttribute('aria-valuenow')];
    document.querySelector('#view [data-radio]').click(); await wait(2200);
    out.example = { loop: da.LOOP.on, radio: da.S.radio, near: Math.abs(da.S.scan.lat - (-37.7865)) < 0.001, r: da.S.scan.r, mood: (da.prefs.lm || {}).life, water: (da.prefs.lm || {}).water };
    await wait(7200); out.nudge = document.querySelector('#rail .tab[data-i="1"]').classList.contains('nudge');
    da.setView(1); await wait(900); out.nudged = document.querySelector('#rail .tab[data-i="1"]').classList.contains('nudge'); out.hash = location.hash;
    /* a receipt is of a life: one held from the ground before W.I.S.H. is looked at */
    { const o = da.S.obs.find(x => !x.hum && !x.hist && x.tx && x.tx.cn && x.lat); if (o) { da.jPick(da.jSelLife(o)); await wait(900); } }
    out.wish = { intent: !!document.querySelector('#view #jw-for'), offMap: document.body.classList.contains('off-map'), board: !document.querySelector('#board').hidden, jr: !!document.querySelector('#jr:not([hidden]) .jr-r img'), acts: document.querySelectorAll('#jr:not([hidden]) .jr-act').length, closed: document.querySelector('#jr .jr-acts').hidden, lines: document.querySelectorAll('#view .vs-poem textarea, #view #wf-by').length, camera: !!document.querySelector('#view input[type="file"]'), select: document.querySelectorAll('#view [data-pick]').length, stock: !document.querySelector('#view .mod, #view .mod-cap'), up: !!document.querySelector('#view .vs-body.upg .up-lora') && !!document.querySelector('#view .vs-body.upg .up-plate') };
    const f = document.querySelector('#jw-for'); f.value = 'Shade for the grey-headed flying-fox'; f.dispatchEvent(new Event('input', { bubbles: true })); await wait(1400);
    out.draft = da.JR.want; out.preview = /^data:image/.test((document.querySelector('#jr .jr-r img') || {}).src || '');
    document.querySelector('#view [data-flip]').click(); await wait(900); out.back1 = { face: da.faceOf(1), mod: !!document.querySelector('#view .visor.mod .mod-cap') && !!document.querySelector('#view .visor.mod .mod-label'), lines: ['w', 'i', 's', 'h'].map(x => (document.querySelector('#wf-' + x) || {}).value), hints: ['w', 'i', 's', 'h'].map(x => (document.querySelector('#wf-' + x) || {}).placeholder).join('|'), by: !!document.querySelector('#view #wf-by'), dice: document.querySelectorAll('#view [data-vs="dice"]').length };
    document.querySelector('#view [data-flip]').click(); await wait(900);
    document.querySelector('#view .vs-make').click(); await wait(2600); for (let i = 0; i < 16 && !['base', 'code'].every(k => da.zineObjects().some(o => o.daKind === k)); i++) await wait(250);
    out.made = { view: da.S.view, hash: location.hash, face: da.faceOf(2), base: da.zineObjects().some(o => o.daKind === 'base'), code: da.zineObjects().some(o => o.daKind === 'code'), tools: getComputedStyle(document.querySelector('#zine .tools')).display };
    out.pkeys = { all: document.querySelectorAll('#view button').length, tp: document.querySelectorAll('#view [data-tp]').length, print: document.querySelectorAll('#view [data-pout="send"]').length, sheet: document.querySelectorAll('#view .jp-sel .jp-stk').length, aa: !!document.querySelector('#view [data-tp="reset"]') && !document.querySelector('#view [data-jwords]'), paper: !!document.querySelector('#view .tp-slot .tp-paper'), slider: !!document.querySelector('#view .tp-win'), stock: !document.querySelector('#view .mod, #view .mod-cap'), up: !!document.querySelector('#view .dev.tepra.upg .up-lora') };
    out.info0 = document.querySelector('#tp-info').hidden && !document.querySelector('#tp-info').offsetHeight; document.querySelector('[data-prn]').click(); await wait(200); out.info1 = !document.querySelector('#tp-info').hidden && /NOVEL\.GLOBAL/.test(document.querySelector('#tp-info').textContent);
    const n0 = da.zineObjects().length; document.querySelector('#view .jp-sel').click(); await wait(500); document.querySelector('#pick [data-pk-tab="stick"]').click(); await wait(400); document.querySelector('#pick [data-pk-k="stk"]').click(); await wait(900); out.stk = da.zineObjects().length === n0 + 1; document.querySelector('#pick [data-pk-x]') && document.querySelector('#pick [data-pk-x]').click();
    document.querySelector('#view [data-flip]').click(); await wait(900); out.flipped = da.faceOf(2) === 'back' && !!document.querySelector('#view [data-drawer]') && !!document.querySelector('#view .dev.tepra.mod .mod-cap') && document.querySelector('#ps-info').hidden;
    da.setView(0); await wait(600); document.querySelector('#view [data-flip]').click(); await wait(900); out.back0 = da.faceOf(0) === 'back' && !!document.querySelector('#view .band.dev.radio.mod .mod-cable'); document.querySelector('#view [data-flip]').click(); await wait(900);
    return out; });
  check('the front of RADIO, for everyone once everything is open: the small radio, play, a knob for each track that turns off and through five filters (MIST, HALL, DEPTH, BLOOM, LUNG), the red El Niño switch; upgraded, a LoRa antenna, wires and the jellyfish key on a board of its own; no clues under it', fr.front === 'front' && fr.flip && fr.stock0 && fr.up0 && fr.keys.filter(k => k === 'knob').length === 5 && fr.keys.filter(k => k === 'play').length === 1 && fr.keys.length === 9 && fr.keys.includes('rd-nino') && fr.keys.includes('flip-b') && fr.keys.includes('gd-k') && fr.nino.join() === 'true,true,false,false' && !fr.step && fr.knob[1] === (fr.knob[0] + 1) % 6, JSON.stringify(fr));
  check('play before anywhere is chosen: the radio over Royal Park, deep and slow (DUB on the lives, WEIGHT on the water), playing what the hand finds there and no loop; then the W.I.S.H. tab glows until it is opened', !fr.example.loop && fr.example.radio && fr.example.near && fr.example.r === 700 && fr.example.mood === 'dub' && fr.example.water === 'weight' && fr.nudge && !fr.nudged && fr.hash === '#wish', JSON.stringify(fr));
  check('the front of W.I.S.H.: the intention device over the map, upgraded, no camera and no SELECT; its receipt beside it and six suggestions behind a tab, the intention shown as typed; turned over, the board and the handheld opened, its four lines empty, each showing what its letter stands for; make takes the receipt to PRINT, its tools over the strip once open', fr.wish.intent && !fr.wish.offMap && !fr.wish.board && fr.wish.jr && fr.wish.acts === 6 && fr.wish.closed && !fr.wish.camera && fr.wish.select === 0 && fr.wish.lines === 0 && fr.wish.stock && fr.wish.up && fr.draft === 'Shade for the grey-headed flying-fox' && fr.preview && fr.back1.face === 'back' && fr.back1.mod && fr.back1.by && fr.back1.lines.every(x => !x) && fr.back1.hints === "What we know|It would be great|So let's create|Here is how it works" && fr.back1.dice === 0 && fr.made.view === 2 && fr.made.hash === '#print' && fr.made.face === 'front' && fr.made.base && fr.made.code && fr.made.tools === 'flex', JSON.stringify(fr));
  check('the front of PRINT once everything is open: the same dongle a first visit has, a sheet of stickers to SELECT from, a key to start again, a keycap to take back, one closer, and print, its paper out of the slot and no window that reads as a slider; the printer\'s name and state out of sight until its light is pressed; upgraded; turned over, the studio on the opened label maker, and the radio opened too', fr.pkeys.all === 7 && fr.pkeys.tp === 3 && fr.pkeys.print === 1 && fr.pkeys.sheet >= 1 && fr.pkeys.aa && fr.pkeys.paper && !fr.pkeys.slider && fr.pkeys.stock && fr.pkeys.up && fr.info0 && fr.info1 && fr.stk && fr.flipped && fr.back0, JSON.stringify(fr));
  /* a connection laid on the W.I.S.H. board on purpose: W.I.S.H. opens on its board, and the Settings keys and the corner */
  const bf = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); da.setFace(1, 'front'); da.setView(0); await wait(600); const m = da.shareMix(); await wait(1600);
    const out = { mix: !!m, view: da.S.view, face: da.faceOf(1), board: !document.querySelector('#board').hidden, offMap: document.body.classList.contains('off-map') };
    da.setView(3); await wait(1200); const tops = [...document.querySelectorAll('#sec-set .set > .tog')].map(b => Math.round(b.getBoundingClientRect().top)); const at = document.querySelector('.maplibregl-ctrl-attrib');
    out.set = { keys: tops.length, level: new Set(tops).size === 1, name: !!document.querySelector('#sec-set .sig input') }; out.folded = !at.classList.contains('maplibregl-compact-show');
    const lm = da.prefs.lm; da.prefs.lm = { ...(lm || {}), life: 'jelly', pollution: 'haunt' }; out.retired = [da.moodOfLayer('life'), da.moodOfLayer('pollution')].join(); da.prefs.lm = lm;
    return out; });
  check('a connection laid on the W.I.S.H. board opens W.I.S.H. on its board, the blueprint, not its front', bf.mix && bf.view === 1 && bf.face === 'back' && bf.board && bf.offMap, JSON.stringify(bf));
  check('Settings: every key level on one line on a wide screen, the name under them; the information corner folded until it is pressed', bf.set.keys >= 7 && bf.set.level && bf.set.name && bf.folded, JSON.stringify(bf));
  check('a mood from before the one deep key sounds as the nearest deep one: JELLY as DUB, HAUNT as STAB', bf.retired === 'dub,stab', JSON.stringify(bf));
  await shot(page, '50-fronts.png');
  const ex = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    da.setView(1); await wait(600); if (da.faceOf(1) === 'front') { document.querySelector('#view [data-flip]').click(); await wait(900); }
    out.keys = [...document.querySelectorAll('#view .b-keys li')].map(li => (li.querySelector('input') ? li.querySelector('input').value : li.textContent.trim()));
    await da.switchBoard('b00'); await wait(6000);
    const objs = da.boardObjects(); const n0 = objs.length;
    out.b00 = { n: n0, locked: document.querySelector('#board').classList.contains('locked'), sections: objs.filter(o => o.daKind === 'section').length, steps: objs.filter(o => o.text && /^(NOTICED|RESPONSE|DIRECT ACTION)$/.test(o.text)).length, images: objs.filter(o => o.type === 'image').length, links: objs.filter(o => o.daKind === 'link').length, src: objs.filter(o => o.text && /↗/.test(o.text)).length };
    document.querySelector('#board [data-bt="note"]').click(); await wait(900);
    out.guard = { id: da.boardId(), b00: (JSON.parse(localStorage.getItem('da.board.b00')).json.objects || []).length === n0 };
    da.setView(2); await wait(800); if (da.faceOf(2) === 'front') { document.querySelector('#view [data-flip]').click(); await wait(900); }
    document.querySelector('#view [data-pick="strip"]').click(); await wait(500); out.opt = !!document.querySelector('#pick [data-pk-k="X"]');
    const story0 = da.PRESS.story; document.querySelector('#pick [data-pk-k="X"]').click(); await wait(7000); out.story0 = story0; document.querySelector('#pick [data-pk-x]') && document.querySelector('#pick [data-pk-x]').click();
    out.zine = { story: da.PRESS.story, kinds: [...new Set(da.zineObjects().map(o => o.daKind))].sort().join() };
    da.setView(3); await wait(9000);
    out.hero = { img: !!document.querySelector('#gallery .gl-hero.ex img'), cap: (document.querySelector('#gallery .gl-hero figcaption') || {}).textContent, swim: !!document.querySelector('#ph .swim .sw-j'), name: !!document.querySelector('#ph .lk-n') };
    return out; });
  check('BOARD 00 stands before BOARD 01: the example built from its kit, the three steps side by side, photographs, sources and strings; looked at, not changed, and nothing placed lands on it', ex.keys[0] === 'BOARD 00' && ex.keys[1] === 'BOARD 01' && ex.b00.locked && ex.b00.sections === 3 && ex.b00.steps === 3 && ex.b00.images >= 6 && ex.b00.links >= 10 && ex.b00.src >= 8 && ex.b00.n >= 40 && ex.guard.b00 && ex.guard.id !== 'b00', JSON.stringify(ex));
  check('the example zine, from the drawer: onto the receipt already there as art, that receipt kept; the portfolio\'s hero, the muse swimming where the name was', ex.opt && (ex.story0 ? ex.zine.story === ex.story0 : ex.zine.story === 'ex:DA-0RNG') && /art/.test(ex.zine.kinds) && /sticker/.test(ex.zine.kinds) && ex.hero.img && /000/.test(ex.hero.cap || '') && ex.hero.swim && !ex.hero.name, JSON.stringify(ex));
  await shot(page, '51-example-hero.png');
  /* BOARD 00 opened to editing on the approval page: changed here, sent, shown there, and then the example everyone is served */
  await admin('settings', { exampleEdit: true });
  const ed = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); const out = {};
    await da.loadSettings(); da.setView(1); await wait(600); if (da.faceOf(1) === 'front') { document.querySelector('#view [data-flip]').click(); await wait(900); }
    await da.switchBoard('b00'); await wait(2500);
    out.open = !document.querySelector('#board').classList.contains('locked'); out.send = getComputedStyle(document.querySelector('#board [data-bt="exsend"]')).display !== 'none';
    const n0 = da.boardObjects().length; document.querySelector('#board [data-bt="note"]').click(); await wait(600); out.added = da.boardObjects().length === n0 + 1 && da.boardId() === 'b00';
    document.querySelector('#board [data-bt="exsend"]').click(); await wait(1500); return out; });
  const exw = (await admin('stories?status=waiting')).stories.filter(x => x.kind === 'example');
  if (exw[0]) await admin(`stories/${exw[0].id}`, { action: 'show' });
  const served = await (await apiServer.fetch(new URL('/api/example', API_O))).json();
  const pub = (await (await apiServer.fetch(new URL('/api/stories', API_O))).json()).stories.filter(x => x.kind === 'example').length;
  await admin('settings', { exampleEdit: false });
  const locked = await (await apiServer.fetch(new URL('/api/stories', API_O), { method: 'POST', headers: { 'content-type': 'application/json', origin: API_O }, body: JSON.stringify({ kind: 'example', code: 'DA-EX00', body: '{"objects":[]}', lat: -37.78, lng: 144.95 }) })).status;
  check('editing switched on at the approval page: BOARD 00 opens and changes, is sent, waits there, and once shown is the example everyone is served; locked again, nothing more is taken', ed.open && ed.send && ed.added && exw.length === 1 && !!served.board && served.board.objects.length >= 40 && pub === 0 && locked === 403, JSON.stringify({ ed, waiting: exw.length, served: !!served.board, pub, locked }));
  for (const st of ['waiting', 'shown']) for (const x of (await admin('stories?status=' + st)).stories.filter(y => y.kind === 'example')) await admin(`stories/${x.id}`, { action: 'delete' });
  /* more than one printer online: PRINT's light opens a short list, each with its light and its place, and the one chosen is kept */
  for (const id of ['milkbar', 'kines']) await admin(`printers/${id}`, { action: 'live', on: true });
  const pc = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); await da.loadPartners(); da.setFace(2, 'front'); da.setView(2); await wait(900);
    document.querySelector('#view [data-prn]').click(); await wait(300); const ks = [...document.querySelectorAll('#view [data-prn-pick]')]; const out = { n: ks.length, places: ks.map(k => (k.querySelector('small') || {}).textContent || '').filter(Boolean).length };
    if (ks[1]) { ks[1].click(); await wait(200); out.chosen = da.prefs.prn === ks[1].dataset.prnPick && ks[1].classList.contains('on') && !ks[0].classList.contains('on'); } return out; });
  for (const id of ['milkbar', 'kines']) await admin(`printers/${id}`, { action: 'live', on: false });
  check('more than one printer online: PRINT\'s light opens the printers to choose from, each with its light and its one-word name, and the one chosen is kept', pc.n === 2 && pc.places === 0 && pc.chosen, JSON.stringify(pc));
  await ctx.close();
} catch (e) { results.push(`FAIL  section fronts: ${e.message.split('\n')[0]}`); }

// ───────── a first visit: no radar until a tap says where you are ─────────
if (run('first')) try {
  const ctx = await newCtx(); await wire(ctx, { first: true }); await ctx.addInitScript(() => { window.__noStart = true; }); const page = await ctx.newPage(); watch(page, 'first');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page); await sleep(800);
  const f = await page.evaluate(() => { const da = window.__da; return { placed: da.placed(), knob: document.querySelector('#knob').hidden, shown: da.life.items.filter(it => da.life.shown(it)).length, press: !document.querySelector('#arcade') && !document.querySelector('#view .steps') }; });
  check('a first visit: every mark on the map, no radar, nothing over the ground; no clues on the quick radio', !f.placed && f.knob && f.shown > 20 && f.press, JSON.stringify(f));
  check('day is the default on a first visit', await page.evaluate(() => !document.documentElement.classList.contains('night')));
  await page.evaluate(() => window.__da.setOpen(false)); await sleep(500);
  const m = await page.evaluate(() => { const r = window.__da.map.getContainer().getBoundingClientRect(); return [r.left + r.width * 0.42, r.top + r.height * 0.55]; });
  await page.mouse.click(m[0], m[1]); await sleep(700);
  const g = await page.evaluate(([x, y]) => { const da = window.__da; const r = da.map.getContainer().getBoundingClientRect(); const ll = da.map.unproject([x - r.left, y - r.top]); return { placed: da.placed(), knob: !document.querySelector('#knob').hidden, off: Math.round(da.haversine(ll.lat, ll.lng, da.S.scan.lat, da.S.scan.lng)), kept: JSON.parse(localStorage.getItem('da.prefs') || '{}').placed === true }; }, m);
  check('a tap on the map puts the radar down where it lands, and starts the radio', g.placed && g.knob && g.off < 20 && g.kept, JSON.stringify(g));
  await ctx.close();
} catch (e) { results.push(`FAIL  section first: ${e.message.split('\n')[0]}`); }

// ───────── the first visit: the simple way through, gate by gate, to everything open; at a desk's width and a phone's ─────────
/* a code read off a picture, as a phone's camera would */
const qrIn = async src => { const { data, info } = await sharp(Buffer.from(String(src).split(',')[1] || '', 'base64')).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const q = jsQR(new Uint8ClampedArray(data), info.width, info.height); return q ? q.data : null; };
/* where on the screen a life the sweep has found can be touched: inside the radar, clear of the device and the page, its mark alone under the finger */
const lifeSpot = (page, skip) => page.evaluate(skip => { const da = window.__da; da.life.reveal(); const r = da.map.getContainer().getBoundingClientRect(); const dev = document.querySelector('#view .dev'); const d = dev ? dev.getBoundingClientRect() : { left: innerWidth, top: innerHeight };
  for (const it of da.life.items) { if (!it.inS || it.binned || (it.pile || 0) >= 2 || typeof it.o.id !== 'number' || it.o.hum || it.o.hist || !da.life.shown(it)) continue; const x = it.x + (it.dx || 0), y = it.y + (it.dy || 0); const X = x + r.left, Y = y + r.top;
    if (X < 40 || Y < 70 || X > innerWidth - 40 || Y > innerHeight - 70 || (X > d.left - 30 && Y > d.top - 30 && Y < d.bottom + 30) || X > innerWidth - (innerWidth >= 760 ? 470 : 0) || (innerWidth < 760 && Y > d.top - 40)) continue;
    if (skip != null && (it.o.id === skip || !(document.elementFromPoint(X, Y) || { closest: () => null }).closest('#world, .maplibregl-canvas-container'))) continue;
    const h = da.life.hit(x, y, true); if (h && h.kind === 'cell' && h.id === it.o.id) return { id: it.o.id, n: da.S.byId.get(it.o.id) ? it.o.id : null, x: X, y: Y }; }
  return null; }, skip ?? null);
async function walkJourney(page, tag, phoneSize) {
  const out = {}; const st = () => page.evaluate(() => ({ j: window.__da.prefs.journey, view: window.__da.S.view, simple: window.__da.simple(), cls: ['simple', 'j0', 'j1', 'j2', 'j3'].filter(c => document.body.classList.contains(c)).join(' ') }));
  const press = async (sel, x) => (phoneSize ? page.tap(sel, { timeout: 20000, ...(x || {}) }) : tap(page, sel, x));
  /* 0: the map alone */
  out.s0 = await page.evaluate(() => { const da = window.__da; const vis = el => !!el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0; const so = document.querySelector('.jr-sonar'); const sr = so.getBoundingClientRect(); return { j: da.prefs.journey, cls: document.body.classList.contains('j0'), placed: da.placed(), panel: vis(document.querySelector('#panel')), rail: vis(document.querySelector('#rail')), sonar: !so.hidden && sr.left > 0 && sr.left < innerWidth && sr.top > 0 && sr.top < innerHeight, printers: da.PARTNERS.every(p => p._x == null), start: Math.round(da.haversine(da.S.scan.lat, da.S.scan.lng, da.CONFIG.SCAN.lat, da.CONFIG.SCAN.lng)), milkbar: (pk => Math.round(da.haversine(da.S.scan.lat, da.S.scan.lng, pk.lat, pk.lng)))(da.PARTNERS.find(p => p.id === 'milkbar')) }; });
  await shot(page, `${tag}0-map.png`);
  /* 1: a touch on the map, and the radar lands where it fell, 500 m; the radio comes up, half its height, no jellyfish */
  const m = await page.evaluate(() => { const r = window.__da.map.getContainer().getBoundingClientRect(); return [r.left + r.width * 0.48, r.top + r.height * 0.36]; });
  if (phoneSize) await page.touchscreen.tap(m[0], m[1]); else await page.mouse.click(m[0], m[1]);
  await page.waitForFunction(() => window.__da.prefs.journey === 1 && !!document.querySelector('#view .simple-r .dev'), null, { timeout: 15000 }); await sleep(1400);
  await page.waitForFunction(() => { const d = document.querySelector('#view .simple-r .dev'); if (!d) return false; const r = d.getBoundingClientRect(); const k = `${Math.round(r.left)},${Math.round(r.top)}`; const same = window.__devK === k; window.__devK = k; return same; }, null, { polling: 250, timeout: 6000 }).catch(() => {});
  out.s1 = await page.evaluate(([x, y]) => { const da = window.__da; const r = da.map.getContainer().getBoundingClientRect(); const ll = da.map.unproject([x - r.left, y - r.top]); const dev = document.querySelector('#view .simple-r .dev').getBoundingClientRect();
    return { r: da.S.scan.r, placed: da.placed(), off: Math.round(da.haversine(ll.lat, ll.lng, da.S.scan.lat, da.S.scan.lng)), radio: da.S.radio, h: Math.round(dev.height), w: Math.round(dev.width), inView: dev.left >= 0 && dev.right <= innerWidth && dev.bottom <= innerHeight, flip: document.querySelectorAll('[data-flip]').length, keys: document.querySelectorAll('#view .simple-r [data-knob]').length, play: !!document.querySelector('#view .simple-r [data-radio]'), nino: !!document.querySelector('#view .simple-r [data-nino]'),
      tabs: [...document.querySelectorAll('#rail .tab')].map(t => getComputedStyle(t).visibility !== 'hidden') }; }, m);
  out.snd = await page.evaluate(() => { const da = window.__da; const n = document.querySelector('#view [data-nino]'); const t0 = da.life.tempo(); n.click(); const t1 = da.life.tempo(); const hot = document.body.classList.contains('nino'); n.click(); return { moods: ['life', 'community', 'water', 'pollution'].map(k => da.moodOfLayer(k)).join(), t0, t1, hot }; });
  await shot(page, `${tag}1-radio.png`);
  /* 2: a life touched: W.I.S.H. opens over the map with the receipt of it, the clear intention device, the stories */
  await page.evaluate(() => { const da = window.__da; da.map.easeTo({ center: [da.S.scan.lng, da.S.scan.lat], zoom: Math.max(da.map.getZoom(), 15.6), offset: innerWidth < 760 ? [0, -innerHeight * 0.2] : [-220, 0], duration: 0 }); }); await settle(page); await sleep(500);
  const spot = await lifeSpot(page); out.spot = !!spot;
  if (phoneSize) await page.touchscreen.tap(spot.x, spot.y); else await page.mouse.click(spot.x, spot.y);
  await page.waitForFunction(() => window.__da.prefs.journey === 2 && window.__da.S.view === 1 && !!document.querySelector('#jr:not([hidden]) .jr-r img[src^="data:"]'), null, { timeout: 15000 }); await sleep(900);
  /* the device at rest on its rail (on a phone it slides into place) */
  await page.waitForFunction(() => { const d = document.querySelector('#view .simple-w .vs-body'); if (!d) return false; const t = Math.round(d.getBoundingClientRect().top); const same = window.__devT === t; window.__devT = t; return same; }, null, { polling: 250, timeout: 6000 }).catch(() => {});
  out.s2 = await page.evaluate(id => { const da = window.__da; const b = el => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; };
    const dev = document.querySelector('#view .simple-w .vs-body'); const cs = getComputedStyle(dev); const acts = [...document.querySelectorAll('#jr .jr-act')];
    return { sel: da.JR.sel && da.JR.sel.id === id, name: da.JR.sel && da.JR.sel.n, offMap: document.body.classList.contains('off-map'), mapSeen: !document.querySelector('#board:not([hidden])') && getComputedStyle(document.querySelector('#cover')).display === 'none', dev: b(dev), modded: !!dev.querySelector('.h-lora') && dev.querySelectorAll('.h-screw').length === 2 && !dev.querySelector('.up-lora'), same: new Set(acts.map(a => { const r = a.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; })).size === 1, small: acts.some(a => a.querySelector('small')), select: document.querySelectorAll('#view [data-pick]').length, cam: document.querySelectorAll('#view input[type="file"]').length, flip: document.querySelectorAll('[data-flip]').length,
      rcpt: b(document.querySelector('#jr .jr-r img')), acts: acts.length, actFont: acts.length ? parseFloat(getComputedStyle(acts[0].querySelector('b')).fontSize) : 0, actBox: acts.length ? b(acts[0]) : null, src: document.querySelector('#jr .jr-r img').src, tabs: [...document.querySelectorAll('#rail .tab')].map(t => getComputedStyle(t).visibility !== 'hidden') }; }, spot.id);
  out.s2.qr = await qrIn(out.s2.src); out.s2.src = out.s2.src.length;
  /* what is held is kept in sight: the map slides it clear of the receipt, the suggestions and the device */
  await sleep(300); await page.waitForFunction(() => !window.__da.map.isMoving(), null, { timeout: 5000 }).catch(() => {});
  out.s2.closed = await page.evaluate(() => ({ list: document.querySelector('#jr .jr-acts').hidden, tab: document.querySelector('#jr .jr-tab').getAttribute('aria-expanded'), key: !!document.querySelector('#view .vs-sg[data-jtab]'), held: getComputedStyle(document.querySelector('.jr-held')).display !== 'none' && document.querySelectorAll('.jr-held .h').length === 1,
    clear: (() => { const h = document.querySelector('.jr-held .h'); if (!h) return false; const X = +h.getAttribute('cx'), Y = +h.getAttribute('cy'); return X > 0 && Y > 0 && X < innerWidth && Y < innerHeight && [...document.querySelectorAll('#jr .jr-r img, #jr .jr-tab, #view .simple-w .vs-body')].every(el => { const b = el.getBoundingClientRect(); return X < b.left || X > b.right || Y < b.top || Y > b.bottom; }); })() }));
  await press('#view .vs-sg'); await sleep(500); await page.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'jsgin' && a.playState === 'running'), null, { timeout: 5000 }).catch(() => {});
  out.s2.opened = await page.evaluate(() => ({ list: !document.querySelector('#jr .jr-acts').hidden, tab: document.querySelector('#jr .jr-tab').getAttribute('aria-expanded') }));
  Object.assign(out.s2, await page.evaluate(() => { const b = el => { const r = el.getBoundingClientRect(); return { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom), w: Math.round(r.width), h: Math.round(r.height) }; }; const acts = [...document.querySelectorAll('#jr .jr-act')];
    return { same: new Set(acts.map(a => { const r = a.getBoundingClientRect(); return `${Math.round(r.width)}x${Math.round(r.height)}`; })).size === 1 && acts[0].getBoundingClientRect().height > 0, actFont: acts.length ? parseFloat(getComputedStyle(acts[0].querySelector('b')).fontSize) : 0, actBox: acts.length ? b(acts[0]) : null, rcpt: b(document.querySelector('#jr .jr-r img')) }; }));
  await shot(page, `${tag}2-wish.png`);
  /* the intention device holds its size: a long intention scrolls in its two-line LCD, an arrow on the glass */
  const devAt = () => page.evaluate(() => { const d = document.querySelector('#view .simple-w .vs-body').getBoundingClientRect(), m = document.querySelector('#view .vs-make').getBoundingClientRect(); return { t: Math.round(d.top), h: Math.round(d.height), mb: Math.round(m.bottom), dt: document.documentElement.style.getPropertyValue('--dev-top') }; });
  const m0 = await devAt(); await page.fill('#jw-for', 'Shallow water out with a stone in it, under the old gum by the creek path, every hot day'); await sleep(900); const m1 = await devAt();
  out.fixed = { m0, m1, same: Math.abs(m0.t - m1.t) <= 1 && Math.abs(m0.h - m1.h) <= 1 && Math.abs(m0.mb - m1.mb) <= 1 && m0.dt === m1.dt, ...(await page.evaluate(() => { const f = document.querySelector('#jw-for'), l = f.parentNode; return { scroll: f.scrollHeight > f.clientHeight + 4, arrow: l.classList.contains('lcd-up') || l.classList.contains('lcd-dn') }; })) };
  await page.fill('#jw-for', ''); await sleep(400);
  if (!phoneSize) {
    /* the receipt rolled up into its clip: the map clear but for what is held; another life touched changes it, still rolled; the strip lets it down */
    const ft0 = await page.evaluate(() => Math.round(document.querySelector('#jr .jr-r').getBoundingClientRect().top));
    await press('#jr .jr-fold'); await sleep(200); await page.waitForFunction(() => !document.getAnimations().some(a => a.animationName === 'jroll' && a.playState === 'running'), null, { timeout: 4000 }).catch(() => {}); await sleep(150);
    const roll = await page.evaluate(id => { const j = document.querySelector('#jr'), im = j.querySelector('.jr-r img').getBoundingClientRect(); return { fold: j.classList.contains('fold'), sg: getComputedStyle(j.querySelector('.jr-sg')).display, h: Math.round(im.height), b: Math.round(im.bottom), ft: Math.round(j.querySelector('.jr-r').getBoundingClientRect().top), aria: j.querySelector('.jr-fold').getAttribute('aria-expanded'), held: getComputedStyle(document.querySelector('.jr-held')).display !== 'none', same: !!window.__da.JR.sel && window.__da.JR.sel.id === id }; }, spot.id);
    const other = await lifeSpot(page, spot.id); let changed = null;
    if (other) {
      const s0 = await page.evaluate(() => document.querySelector('#jr .jr-r img').src); await page.mouse.click(other.x, other.y);
      await page.waitForFunction(([id, s0]) => window.__da.JR.sel && window.__da.JR.sel.id === id && document.querySelector('#jr .jr-r img').src !== s0 && !window.__da.map.isMoving(), [other.id, s0], { timeout: 10000 }).catch(() => {});
      changed = await page.evaluate(id => ({ sel: !!window.__da.JR.sel && window.__da.JR.sel.id === id, fold: !!document.querySelector('#jr.fold'), now: document.querySelector('#view .vs-now').textContent.startsWith(String(window.__da.JR.sel.place || '').toUpperCase()) }), other.id);
    }
    await press('#jr .jr-r img'); await sleep(900); await page.waitForFunction(() => !window.__da.map.isMoving(), null, { timeout: 5000 }).catch(() => {});
    const unroll = await page.evaluate(() => ({ fold: !!document.querySelector('#jr.fold'), zoom: !!document.querySelector('.zoomv'), list: !document.querySelector('#jr .jr-acts').hidden, h: Math.round(document.querySelector('#jr .jr-r img').getBoundingClientRect().height) }));
    await page.evaluate(id => window.__da.select(id), spot.id); await page.waitForFunction(id => window.__da.JR.sel && window.__da.JR.sel.id === id, spot.id, { timeout: 8000 }).catch(() => {}); await sleep(900);
    out.roll = { roll, ft0, other: !!other, changed, unroll };
  } else {
    /* on a phone the tab lowers the device to its lip and rolls the receipt up with it, the map in full; the tab, the strip or a touch on its head brings both back */
    const t0 = (await devAt()).t; const tab = () => press('#rail .tab[data-i="1"]');
    const at = () => page.evaluate(() => { const j = document.querySelector('#jr'), im = j.querySelector('.jr-r img').getBoundingClientRect(), d = document.querySelector('#view .simple-w .vs-body').getBoundingClientRect(); return { main: document.body.classList.contains('pane-main'), fold: j.classList.contains('fold'), h: Math.round(im.height), above: im.bottom <= d.top - 4, t: Math.round(d.top), low: d.top >= innerHeight - 160, held: getComputedStyle(document.querySelector('.jr-held')).display !== 'none', focus: document.activeElement && document.activeElement.id === 'jw-for' }; });
    /* the device and the receipt come to rest: read once nothing has moved for a moment */
    const rest = async down => { await page.waitForFunction(([down, t0]) => { const d = document.querySelector('#view .simple-w .vs-body').getBoundingClientRect(), im = document.querySelector('#jr .jr-r img').getBoundingClientRect(); const ok = down ? document.body.classList.contains('pane-main') && d.top >= innerHeight - 160 && im.height <= 56 : document.body.classList.contains('pane-page') && Math.abs(d.top - t0) <= 2 && im.height > 200; return ok && !document.getAnimations().some(a => a.playState === 'running' && /jroll|hang/.test(a.animationName || '')); }, [down, t0], { timeout: 4000 }).catch(() => {}); await sleep(250); return at(); };
    await tab(); const lo = await rest(true); await shot(page, `${tag}2b-map.png`);
    await tab(); const up = await rest(false);
    await tab(); await rest(true); await press('#jr .jr-r img'); const strip = await rest(false);
    await tab(); await rest(true); const hb = await page.evaluate(() => { const r = document.querySelector('#view .simple-w .vs-body').getBoundingClientRect(); return [r.left + r.width * 0.3, r.top + 30]; });
    await page.touchscreen.tap(hb[0], hb[1]); const head = await rest(false);
    out.roll = { t0, lo, up, strip, head };
  }
  /* suggestions taken up, as many as wanted, each onto the receipt with its fact; then words of one's own, and make */
  await press('#jr li:first-child .jr-act'); await sleep(400); await press('#jr li:nth-child(5) .jr-act'); await sleep(500);
  out.story = await page.evaluate(() => ({ acts: window.__da.JR.acts.slice(), on: document.querySelectorAll('#jr .jr-act.on').length, field: document.querySelector('#jw-for').value, next: document.querySelector('#view .vs-make').classList.contains('next'), signal: window.__da.jSignal().acts.length }));
  const pv0 = await page.evaluate(() => document.querySelector('#jr .jr-r img').src);
  await page.fill('#jw-for', 'Water out for the flying-foxes'); await sleep(900);
  out.typed = await page.evaluate(p0 => ({ want: window.__da.JR.want, redrawn: document.querySelector('#jr .jr-r img').src !== p0 }), pv0);
  /* a place near it touched on the map is tied to the life: a connection, on the receipt */
  if (!phoneSize) {
    const pl = await page.evaluate(() => { const da = window.__da; const r = da.map.getContainer().getBoundingClientRect(); for (let i = 0; i < 600; i++) { const p = da.life.place(i); if (!p) break; if (p._x == null) continue; const X = p._x + r.left, Y = p._y + r.top; const el = document.elementFromPoint(X, Y); const h = da.life.hit(p._x, p._y, true); if (el && el.closest('.maplibregl-canvas-container, #world') && h && h.kind === 'place' && h.id === i) return { x: X, y: Y, n: p.n }; } return null; });
    out.tie = { found: !!pl };
    if (pl) { const p1 = await page.evaluate(() => document.querySelector('#jr .jr-r img').src); await page.mouse.click(pl.x, pl.y); await sleep(900); out.tie = await page.evaluate(([p0, n]) => { const f = window.__da.JR.sel.fig || { nodes: [] }; return { found: true, tied: f.nodes.length === 1 && f.nodes[0].n === n, j: window.__da.prefs.journey, view: window.__da.S.view, redrawn: document.querySelector('#jr .jr-r img').src !== p0 }; }, [p1, pl.n]); }
  }
  await press('#view .vs-make');
  /* 3: PRINT: the label maker at half its size, the receipt on the strip, its words typed on it, its code to scan */
  await page.waitForFunction(() => window.__da.prefs.journey === 3 && window.__da.S.view === 2 && window.__da.zineObjects().some(o => o.daKind === 'code'), null, { timeout: 20000 }); await sleep(1400);
  out.s3 = await page.evaluate(() => { const da = window.__da; const dev = document.querySelector('#view .simple-p .dev').getBoundingClientRect(); const objs = da.zineObjects(); const s = da.S.signals.find(x => x.key === da.JR.key) || {};
    return { h: Math.round(dev.height), w: Math.round(dev.width), kinds: objs.map(o => o.daKind).join(), sel: !!document.querySelector('#view .jp-sel'), hero: Math.round(document.querySelector('#view .jp-sel').getBoundingClientRect().width), print: document.querySelectorAll('#view [data-pout="send"]').length, lcd: document.querySelectorAll('#view #tp-words, #view .tp-lcd').length, flip: document.querySelectorAll('[data-flip]').length, note: s.note, jr: !!s.jr, code: s.code, src: objs.find(o => o.daKind === 'code').getSrc(), caret: !!document.querySelector('#jr-caret:not([hidden])'), cleared: !da.JR.sel && !da.JR.want && !(da.JR.acts || []).length }; });
  out.s3.qr = await qrIn(out.s3.src); out.s3.src = out.s3.src.length;
  /* and off the screen itself, at the size it shows, as a phone held up to it would */
  const cr = await page.evaluate(() => { const da = window.__da; const c = da.zineObjects().find(o => o.daKind === 'code'); const up = document.querySelector('#zine .upper-canvas'); const r = up.getBoundingClientRect(); const z = r.width / 320; const desk = document.querySelector('#zine .desk'); desk.scrollTop = Math.max(0, c.top * z - 40); const r2 = up.getBoundingClientRect(); return { x: Math.max(0, r2.left), y: Math.max(0, r2.top + c.top * z), width: Math.min(r2.width, innerWidth - r2.left), height: Math.min(c.getScaledHeight() * z, innerHeight - (r2.top + c.top * z)) }; });
  try { const png = await page.screenshot({ clip: cr, animations: 'disabled' }); const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let q = jsQR(new Uint8ClampedArray(data), info.width, info.height);
    /* a camera sees the screen finer than its pixels: read again at twice the size if the first read misses */
    if (!q) { const u = await sharp(png).resize(info.width * 2, info.height * 2, { kernel: 'nearest' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); q = jsQR(new Uint8ClampedArray(u.data), u.info.width, u.info.height); }
    out.s3.screen = q ? q.data === out.s3.qr : false; out.s3.px = Math.round(cr.width); } catch (e) { out.s3.screen = String(e.message).slice(0, 60); }
  out.s3.unpacked = out.s3.qr ? await page.evaluate(q => { try { const s = window.__da.unpackSignal(q.split('#x=')[1]); return { code: s.code, note: s.note, n: s.pin.cn, tied: s.nodes.length }; } catch (e) { return null; } }, out.s3.qr) : null;
  out.s3.keys = await page.evaluate(() => ({ sheet: document.querySelectorAll('#view .jp-sel .jp-stk').length, aa: !!document.querySelector('#view [data-tp="reset"]') && !document.querySelector('#view [data-jwords]'), undo: !!document.querySelector('#view [data-tp="undo"]'), zoom: !!document.querySelector('#view [data-tp="zoom"]') }));
  /* words are typed on the receipt itself: a press on its caret */
  await page.waitForSelector('#jr-caret:not([hidden])', { timeout: 8000 }).catch(() => {}); await press('#jr-caret'); await sleep(300); await page.keyboard.type('Back at dusk'); await sleep(700);
  out.words = await page.evaluate(() => { const w = window.__da.zineObjects().find(o => o.daKind === 'words'); const c = window.__da.zineObjects().find(o => o.daKind === 'code'); return { text: w.text, below: c.top > w.top + w.getScaledHeight() }; });
  await shot(page, `${tag}3-print.png`);
  /* SELECT, the hero: the lives first, then stickers, nothing confusing; a life chosen lands on the receipt, the code kept clear on top */
  await press('#view .jp-sel'); await page.waitForSelector('#pick:not([hidden]) [data-pk-k]', { timeout: 10000 }); await sleep(400);
  out.pick = await page.evaluate(() => ({ simple: document.querySelector('#pick').classList.contains('simple'), tabs: [...document.querySelectorAll('#pick [data-pk-tab]')].map(b => b.dataset.pkTab + (b.getAttribute('aria-pressed') === 'true' ? '*' : '')).join(), lives: document.querySelectorAll('#pick [data-pk-k="L"], #pick [data-pk-k="W"]').length, made: document.querySelectorAll('#pick [data-pk-k="X"], #pick [data-pk-k="S"]').length }));
  const n0 = await page.evaluate(() => window.__da.zineObjects().length);
  await press('#pick [data-pk-k="L"]'); await page.waitForFunction(n0 => window.__da.zineObjects().length > n0, n0, { timeout: 12000 }).catch(() => {}); await sleep(600);
  out.placed = await page.evaluate(n0 => { const o = window.__da.zineObjects(); return { more: o.length === n0 + 1, top: o[o.length - 1].daKind }; }, n0);
  await shot(page, `${tag}4-select.png`);
  await press('#pick [data-pk-x]'); await sleep(300);
  /* 4: printed: everything opens; the print waits to print, the hero of the showcase; no glass rings for the steps it met */
  await page.evaluate(() => { const da = window.__da; window.__rw = 0; const r = da.snd.reward; da.snd.reward = (...a) => { window.__rw++; return r.apply(da.snd, a); }; });
  await press('#view [data-pout="send"]');
  await page.waitForFunction(() => window.__da.prefs.journey === 4 && window.__da.S.view === 3 && !!document.querySelector('#gallery .gl-vfd b'), null, { timeout: 20000 }); await sleep(1800);
  out.s4 = await page.evaluate(() => { const da = window.__da; return { rewards: window.__rw, card: (c => (c ? { name: c.name, intel: da.cardIntel(c) } : null))(da.deck().find(x => x.kind === 'poster')), gc: (document.querySelector('#gallery .gc-b b') || {}).textContent || '', simple: da.simple(), cls: document.body.classList.contains('simple'), waiting: document.querySelector('#gallery').classList.contains('waiting'), led: !!document.querySelector('#gallery .gl-st:not(.done)'), vfd: document.querySelector('#gallery .gl-vfd').textContent, hero: (() => { const tr = document.querySelector('#gallery .gl-track'); const i = Math.round(tr.scrollLeft / Math.max(1, tr.clientWidth)); const im = document.querySelector(`#gallery .gl-slide[data-i="${i}"] img`); return !!im && im.src === (da.POSTERS2[0] || {}).img; })(), tabs: [...document.querySelectorAll('#rail .tab')].filter(t => getComputedStyle(t).visibility !== 'hidden').length, phonePane: document.body.classList.contains('pane-main'), strip: da.zineObjects().length, pstory: da.PRESS.story,
    board: (() => { try { return ((da.boardJSON() || {}).objects || []).filter(o => o.daKind === 'receipt').length; } catch (e) { return -1; } })() }; });
  await shot(page, `${tag}5-showcase.png`);
  out.still = await page.evaluate(async () => { const wait = ms => new Promise(r => setTimeout(r, ms)); const d0 = document.querySelector('#gallery .gl-deck'); const tr = document.querySelector('#gallery .gl-track'); const v0 = document.querySelector('#gallery .gl-vfd').textContent; tr.scrollTo({ left: 0 }); await wait(1600); return { same: d0 === document.querySelector('#gallery .gl-deck') && d0.isConnected, moved: document.querySelector('#gallery .gl-vfd').textContent !== v0 }; });
  out.flip = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); da.setView(0); await wait(600); const f0 = document.querySelectorAll('#view [data-flip]').length; da.setView(2); await wait(800); return [f0, document.querySelectorAll('#view [data-flip]').length, !!document.querySelector('#view .simple-p .jp-sel') && !!document.querySelector('#view .simple-p .up-lora') && !!document.querySelector('#view .simple-p .up-plate')]; });
  /* the first board, opened on the studio side of W.I.S.H.: its template, and what the first visit made already in W */
  out.tpl = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); da.setView(1); await wait(500); if (da.faceOf(1) === 'front') { document.querySelector('#view [data-flip]').click(); await wait(1800); }
    const o = da.boardObjects(); const txt = o.filter(x => x.text).map(x => x.text).join('|'); const made = o.filter(x => x.daKind === 'receipt' || x.daKind === 'print');
    const res = { id: da.boardId(), sections: o.filter(x => x.daKind === 'section').length, codec: o.filter(x => x.daKind === 'codec').length, keys: ['W ·', 'I ·', 'S ·', 'H ·', 'HOW THIS BOARD WORKS'].concat(txt.includes('make it real') ? ['make it real'] : []).filter(k => !txt.includes(k)), made: made.length, inW: made.every(x => x.left < 340 && x.top < 460) };
    da.CFG.template = 'W · WHAT WE SAW\nCounts and maps.\n\n140.85 · NOTE\nA note to write on.'; const w = da.tplWords(); res.words = [w.W[0], w.NOTE[1], w.HOW[0]]; da.CFG.template = '';
    document.querySelector('#view [data-flip]').click(); await wait(800); return res; });
  /* the radio sounds on once everything is open; and when a phone leaves its sound broken (running, nothing coming out), the
     next touch builds it again instead of waiting for a reload */
  const heard = () => page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); let ok = 0; const s = da.snd, o = s.ping; s.ping = (...a) => { const r = o.apply(s, a); if (r) ok++; return r; };
    for (let i = 0; i < 60 && !ok; i++) await wait(250); s.ping = o; return { ok, run: s.running(), radio: da.S.radio }; });
  await page.evaluate(() => window.__da.setView(0)); await sleep(600);
  out.snd0 = await heard();
  out.sick = await page.evaluate(() => { const s = window.__da.snd; s.__sicken(); return !s.running(); });
  await press('#view .rd-grille', { force: true }); await sleep(500);
  out.snd1 = await heard();
  return out;
}
if (run('journey')) try {
  /* at a desk's width */
  const ctx = await newCtx(); await wire(ctx, { first: true, journey: true }); await ctx.addInitScript(() => { window.__noStart = true; }); const page = await ctx.newPage(); watch(page, 'journey');
  /* the veil's own life, timed in the page: when the test first sees it depends on how long the page takes to load */
  await ctx.addInitScript(() => { window.__veil = {}; new MutationObserver(() => { const on = !!document.getElementById('jr-veil'); const t = performance.now(); if (on && !window.__veil.add) window.__veil.add = t; if (!on && window.__veil.add && !window.__veil.rm) window.__veil.rm = t; }).observe(document, { childList: true, subtree: true }); });
  await page.goto('https://oan.test/studio'); const v0 = Date.now();
  /* the veil first: small words alone over the map as it loads, gone by themselves */
  const vq = await page.waitForSelector('#jr-veil .jv-q', { timeout: 40000 }).then(el => el.textContent()).catch(() => ''); const v1 = Date.now();
  await page.waitForSelector('#jr-veil', { state: 'detached', timeout: 20000 }).catch(() => {}); const vt = await page.evaluate(() => Math.round((window.__veil.rm || 0) - (window.__veil.add || 0)));
  check('a first visit opens on a veil over the map: small words alone, What have you noticed?, held a few seconds and gone by itself', vq === 'What have you noticed?' && vt >= 3000 && vt < 12000, JSON.stringify({ vq, vt, load: v1 - v0 }));
  await ready(page); await settle(page); await sleep(1200);
  const d = await walkJourney(page, 'j-');
  check('a first visit: the map alone, no page, no rail, no radar; a sonar where life gathers says where to touch; no printer shown until one is online, and the map not opened on one', d.s0.j === 0 && d.s0.cls && !d.s0.placed && !d.s0.panel && !d.s0.rail && d.s0.sonar && d.s0.printers && d.s0.start < 50 && d.s0.milkbar > 400, JSON.stringify(d.s0));
  check('the sound in one deep key at one tempo: LIFE after Boadicea (a choir for a cluster, a depth charge for a life in danger), COMMUNITY dust, WATER a falling sub, POLLUTION a low stab; El Niño turns the radar twice as fast and drives the heat, its notes still on the beat', d.snd.moods.split(',').length === 4 && d.snd.moods.split(',').every(m => ['boa', 'dub', 'weight', 'dust', 'stab', 'fog', 'burial', 'collective', 'breath'].includes(m)) && d.snd.t0 === 1 && d.snd.t1 === 2 && d.snd.hot, JSON.stringify(d.snd));
  check('a touch on the map: the radar lands where it fell, 500 m across its reach, and plays; the radio comes up at half its height with its switch, grille, play and knobs, no jellyfish; only RADIO on the rail', d.s1.r === 500 && d.s1.placed && d.s1.off < 30 && d.s1.radio && d.s1.h <= 160 && d.s1.inView && d.s1.flip === 0 && d.s1.keys === 5 && d.s1.play && d.s1.nino && d.s1.tabs.join() === 'true,false,false,false', JSON.stringify(d.s1));
  { const f = d.fixed || {}; check('the intention device holds its size: a long intention scrolls in its two-line screen with an arrow on the glass, and the device and its make key stay where they were', f.same && f.scroll && f.arrow, JSON.stringify(f)); }
  { const r = d.roll || {}; check('the receipt rolls up into its clip, pinned where its head hung, and the map is clear but for what is held; another life touched changes it while it stays rolled, the ring and the screen with it; the strip lets it down as it was', r.roll && r.roll.fold && r.roll.sg === 'none' && r.roll.h <= 56 && Math.abs(r.roll.ft - r.ft0) <= 4 && r.roll.aria === 'false' && r.roll.held && r.roll.same && r.other && r.changed && r.changed.sel && r.changed.fold && r.changed.now && r.unroll && !r.unroll.fold && !r.unroll.zoom && r.unroll.list && r.unroll.h > 200, JSON.stringify(r)); }
  check('a life touched opens W.I.S.H. over the map itself, the life still marked on the ground: its receipt as intel with no code on it, the intention device as small as the radio, old kit modded but not yet upgraded, no SELECT key; the suggestions closed behind a tab until the device\'s key opens them, six of one size and no small print; W.I.S.H. now on the rail', d.spot && d.s2.sel && !d.s2.offMap && d.s2.mapSeen && d.s2.qr === null && d.s2.rcpt.h > 200 && d.s2.dev.h <= 150 && Math.abs(d.s2.dev.w - d.s1.w) <= 40 && d.s2.modded && d.s2.select === 0 && d.s2.flip === 0 && d.s2.closed.list && d.s2.closed.tab === 'false' && d.s2.closed.key && d.s2.closed.held && d.s2.opened.list && d.s2.opened.tab === 'true' && d.s2.acts === 6 && d.s2.same && !d.s2.small && d.s2.actFont >= 11 && d.s2.tabs.join() === 'true,true,false,false', JSON.stringify(d.s2));
  check('what W.I.S.H. holds stays in sight: the map slides it clear of the receipt, the suggestions and the device', d.s2.closed.clear, JSON.stringify(d.s2.closed));
  check('what is made goes on the board too: the receipt waits on the studio side of W.I.S.H. once everything is open', d.s4.board === 1, JSON.stringify({ board: d.s4.board }));
  check('suggestions are taken up as many as wanted, each onto the receipt with its fact, the intention left as typed; the receipt shows what is typed as it is typed', d.story.acts.length === 2 && d.story.on === 2 && d.story.field === '' && d.story.next && d.story.signal === 2 && d.typed.want === 'Water out for the flying-foxes' && d.typed.redrawn, JSON.stringify({ story: d.story, typed: d.typed }));
  check('a place touched near the life on W.I.S.H. is tied to it, a connection on its receipt, and travels in its code', d.tie.tied && d.tie.j === 2 && d.tie.view === 1 && d.tie.redrawn && !!d.s3.unpacked && d.s3.unpacked.tied === 1, JSON.stringify({ tie: d.tie, unpacked: d.s3.unpacked }));
  check('make: PRINT opens with a label maker half the size, SELECT its hero and no form; the receipt on the strip, then its words, then its code, which a phone reads as the receipt itself, off the screen too', d.s3.screen === true && d.s3.h <= 170 && d.s3.w <= 340 && d.s3.sel && d.s3.hero >= 120 && d.s3.print === 1 && d.s3.lcd === 0 && d.s3.flip === 0 && d.s3.kinds === 'base,ink,words,code' && d.s3.jr && d.s3.caret && /^https:\/\/novel\.global\/#x=/.test(d.s3.qr || '') && !!d.s3.unpacked && d.s3.unpacked.code === d.s3.code && d.s3.unpacked.note === 'Water out for the flying-foxes', JSON.stringify(d.s3));
  check('PRINT on a first visit is a dongle: a sheet of stickers for some bling, a key to start again and one closer, words and photographs from SELECT or typed on the receipt itself, the code moving down to stay under them', d.s3.keys.sheet >= 1 && d.s3.keys.aa && d.s3.keys.undo && d.s3.keys.zoom && d.words.text === 'Back at dusk' && d.words.below, JSON.stringify({ keys: d.s3.keys, words: d.words }));
  check('SELECT on a first visit: the lives first, then the stickers, nothing made yet to confuse; a life chosen lands on the receipt and the code stays on top', d.pick.simple && d.pick.tabs === 'lives*,stick' && d.pick.lives >= 3 && d.pick.made === 0 && d.placed.more && d.placed.top === 'code', JSON.stringify({ pick: d.pick, placed: d.placed }));
  const waiting = (await admin('stories?status=waiting')).stories.filter(x => x.code === d.s3.code);
  check('a line: once its receipt goes to PRINT, W.I.S.H. is clear for what is noticed next; once printed, PRINT is clear too, the print kept on the wall', d.s3.cleared && d.s4.strip === 0 && d.s4.pstory === null && d.s4.hero, JSON.stringify({ cleared: d.s3.cleared, strip: d.s4.strip, pstory: d.s4.pstory, hero: d.s4.hero }));
  check('everything opened answers with the chord alone: no glass rings for the steps the first visit met', d.s4.rewards === 0, JSON.stringify({ rewards: d.s4.rewards }));
  check('the print\'s card carries its poster: the life, the day it was made and its intel, on its back too; the showcase holds still as it slides, its number changing, its screen not drawn again', !!d.s4.card && d.s4.card.name === d.s2.name && /\d\d\.\d\d\.\d\d/.test(d.s4.card.intel) && d.s4.gc === String(d.s2.name || '').toUpperCase() && d.still.same && d.still.moved, JSON.stringify({ card: d.s4.card, gc: d.s4.gc, name: d.s2.name, still: d.still }));
  check('print: it goes to novel.global\'s printer through approval, and is the hero of the showcase, waiting to print, its light amber; everything is open, every device upgraded with its jellyfish key and LoRa antenna, PRINT the same dongle', !d.s4.simple && !d.s4.cls && d.s4.waiting && d.s4.led && /№ 001/.test(d.s4.vfd) && /IN THE QUEUE|WAITING/.test(d.s4.vfd) && d.s4.hero && d.s4.tabs === 4 && waiting.length === 1 && d.flip[0] === 1 && d.flip[1] === 1 && d.flip[2], JSON.stringify({ s4: d.s4, flip: d.flip, waiting: waiting.length }));
  await page.reload(); await ready(page); await sleep(800);
  const again = await page.evaluate(() => ({ j: window.__da.prefs.journey, simple: window.__da.simple(), cls: document.body.classList.contains('simple'), tabs: [...document.querySelectorAll('#rail .tab')].filter(t => getComputedStyle(t).visibility !== 'hidden').length }));
  check('the first board opens on its template: a box for each of W, I, S and H and how the board works beside them, nothing under it, and what the first visit made already in W; the words as rewritten on the approval page', d.tpl.id !== 'b00' && d.tpl.sections === 4 && d.tpl.codec === 0 && !d.tpl.keys.length && d.tpl.made >= 1 && d.tpl.inW && d.tpl.words.join('|') === 'W · WHAT WE SAW|A note to write on.|HOW THIS BOARD WORKS', JSON.stringify(d.tpl));
  check('the radio keeps sounding once everything is open; broken as a phone can leave it, the next touch brings the sound back without a reload', d.snd0.ok >= 1 && d.snd0.run && d.snd0.radio && d.sick && d.snd1.ok >= 1 && d.snd1.run, JSON.stringify({ snd0: d.snd0, sick: d.sick, snd1: d.snd1 }));
  check('done once on this device, it stays done', again.j === 4 && !again.simple && !again.cls && again.tabs === 4, JSON.stringify(again));
  /* Settings plays it again, from the bare map; nothing made is lost */
  const posters = await page.evaluate(() => window.__da.POSTERS2.length);
  await page.evaluate(() => window.__da.setView(3)); await sleep(800); await tap(page, '#ix-journey'); await sleep(300); await tap(page, '#ix-journey'); await page.waitForNavigation({ timeout: 20000 }).catch(() => {}); await ready(page); await sleep(800);
  const rp = await page.evaluate(() => ({ j: window.__da.prefs.journey, j0: document.body.classList.contains('j0'), posters: window.__da.POSTERS2.length, sel: window.__da.JR.sel }));
  check('Settings plays the first visit again from the bare map, and what was made stays', rp.j === 0 && rp.j0 && rp.posters === posters && !rp.sel, JSON.stringify(rp));
  for (const x of (await admin('stories?status=waiting')).stories.filter(y => y.code === d.s3.code)) await admin(`stories/${x.id}`, { action: 'delete' });
  await ctx.close();
  /* at a phone's width: the same way through, each device on its rail, what it holds in view above it */
  const pc = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wire(pc, { first: true, journey: true }); await pc.addInitScript(() => { window.__noStart = true; }); const pp = await pc.newPage(); watch(pp, 'journey-phone');
  await pp.goto('https://oan.test/studio');
  const pv = await pp.waitForSelector('#jr-veil .jv-q', { timeout: 40000 }).then(() => true).catch(() => false); const tv0 = Date.now();
  await pp.tap('#jr-veil').catch(() => {}); await pp.waitForSelector('#jr-veil', { state: 'detached', timeout: 8000 }).catch(() => {}); const tv = Date.now() - tv0;
  check('on a phone the veil goes at a touch', pv && tv < 4800, JSON.stringify({ pv, tv }));
  await ready(pp); await settle(pp); await sleep(1200);
  const p = await walkJourney(pp, 'jp-', true);
  const layout = p.s2.rcpt.b <= p.s2.actBox.t + 2 && p.s2.actBox.b <= p.s2.dev.t + 2 && p.s2.rcpt.t >= 0 && p.s2.dev.r <= 390 && p.s2.dev.l >= 0 && p.s2.actBox.l >= 8 && p.s2.closed.clear;
  check('on a phone: the map alone, then the radio rides its rail at half its height, RADIO alone on the bar', p.s0.j === 0 && !p.s0.panel && !p.s0.rail && p.s1.r === 500 && p.s1.h <= 150 && p.s1.inView && p.s1.flip === 0 && p.s1.tabs.join() === 'true,false,false,false', JSON.stringify({ s0: p.s0, s1: p.s1 }));
  { const f = p.fixed || {}; check('on a phone the intention device holds its size: a long intention scrolls in its two-line screen with an arrow on the glass, the device, its make key and its place on the rail where they were', f.same && f.scroll && f.arrow, JSON.stringify(f)); }
  { const r = p.roll || {}; check('on a phone the W.I.S.H. tab lowers the device to its lip and rolls the receipt up with it, the map in full, the held life still ringed; the tab, the strip or a touch on its head brings both back, the device where it was', r.lo && r.lo.main && r.lo.fold && r.lo.h <= 56 && r.lo.above && r.lo.low && r.lo.held && !r.lo.focus && r.up && !r.up.main && !r.up.fold && Math.abs(r.up.t - r.t0) <= 2 && r.strip && !r.strip.main && !r.strip.fold && r.head && !r.head.main && !r.head.fold && !r.head.focus && Math.abs(r.head.t - r.t0) <= 2, JSON.stringify(r)); }
  check('on a phone W.I.S.H. holds the receipt over the map, the suggestions under it and the intention device under them, nothing over anything', p.spot && p.s2.qr === null && p.s2.acts === 6 && p.s2.same && p.s2.select === 0 && p.s2.modded && layout, JSON.stringify(p.s2));
  check('on a phone PRINT: the receipt, its words typed on it, its code read by a phone off the screen; SELECT the hero; printed, everything opens (the old showcase on its own is no longer reached)', p.s3.screen === true && p.s3.h <= 170 && p.s3.kinds === 'base,ink,words,code' && /^https:\/\/novel\.global\/#x=/.test(p.s3.qr || '') && p.words.text === 'Back at dusk' && p.pick.tabs === 'lives*,stick' && p.placed.more && !p.s4.simple  && p.s4.tabs === 4 && p.flip[0] === 1, JSON.stringify({ s3: p.s3, words: p.words, pick: p.pick, s4: p.s4, flip: p.flip }));
  check('on a phone nothing spills sideways at any gate', await pp.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0);
  for (const x of (await admin('stories?status=waiting')).stories.filter(y => y.code === p.s3.code)) await admin(`stories/${x.id}`, { action: 'delete' });
  await pc.close();
  /* the easter egg: the tiny NOVEL.GLOBAL in the information corner, pressed twice, opens everything at once */
  const ec = await newCtx(); await wire(ec, { first: true, journey: true }); await ec.addInitScript(() => { window.__noStart = true; }); const ep = await ec.newPage(); watch(ep, 'journey-egg');
  await ep.goto('https://oan.test/studio'); await ep.waitForSelector('#jr-veil', { state: 'detached', timeout: 15000 }).catch(() => {}); await ready(ep); await sleep(800);
  await tap(ep, '.maplibregl-ctrl-attrib-button'); await sleep(300); await ep.dblclick('.da-egg'); await sleep(1500);
  const egg = await ep.evaluate(() => ({ j: window.__da.prefs.journey, simple: window.__da.simple(), open: window.__da.S.open, flip: document.querySelectorAll('#view [data-flip]').length, tabs: [...document.querySelectorAll('#rail .tab')].filter(t => getComputedStyle(t).visibility !== 'hidden').length }));
  check('the easter egg: NOVEL.GLOBAL in the information corner, pressed twice, opens everything at once', egg.j === 4 && !egg.simple && egg.open && egg.flip === 1 && egg.tabs === 4, JSON.stringify(egg));
  /* a link someone was sent skips the bare map: the radio is there, tuned where the link was made */
  await ep.evaluate(() => localStorage.clear());
  await ep.goto('https://oan.test/studio?fresh=2#mix=-37.7712,144.9601,750,121000010128'); await ready(ep, '', true); await sleep(2500);
  const ln = await ep.evaluate(() => ({ j: window.__da.prefs.journey, open: window.__da.S.open, radio: !!document.querySelector('#view .simple-r .dev'), lat: +window.__da.S.scan.lat.toFixed(4), r: window.__da.S.scan.r, panel: getComputedStyle(document.querySelector('#panel')).display !== 'none' }));
  check('a link someone was sent skips the bare map: the small radio is there, tuned where the link was made', ln.j === 1 && ln.open && ln.radio && ln.panel && ln.lat === -37.7712 && ln.r === 750, JSON.stringify(ln));
  await ec.close();
} catch (e) { results.push(`FAIL  section journey: ${e.message.split('\n')[0]}`); }

// ───────── the radar: moved, resized, kept ─────────
if (run('radar')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'radar');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page); await sleep(400);
  const scrXY = (la, ln) => page.evaluate(([la, ln]) => { const da = window.__da; const p = da.map.project([ln, la]); const r = da.map.getContainer().getBoundingClientRect(); return [p.x + r.left, p.y + r.top]; }, [la, ln]);
  await page.evaluate(() => { const da = window.__da; da.life.reveal(); window.__song = null; const o = da.snd.song; da.snd.song = seq => { window.__song = seq; return o.call(da.snd, seq); }; });
  const kd = await (await page.$('#knob')).boundingBox(); await page.mouse.click(kd.x + kd.width / 2, kd.y + kd.height / 2); await sleep(300);
  const sg = await page.evaluate(() => ({ notes: (window.__song || []).length, sing: document.querySelector('#knob').classList.contains('sing'), dot: getComputedStyle(document.querySelector('#knob'), '::before').width, hit: Math.round(document.querySelector('#knob').getBoundingClientRect().width) }));
  check('the centre is a small dot with a full-size touch, and a tap on it plays what the radar holds', sg.notes > 0 && sg.sing && parseFloat(sg.dot) <= 8 && sg.hit >= 34, JSON.stringify(sg));
  const s0 = await page.evaluate(() => ({ ...window.__da.S.scan }));
  const t = { la: s0.lat - 0.0042, ln: s0.lng + 0.0045 }; const [tx, ty] = await scrXY(t.la, t.ln);
  await page.mouse.click(tx, ty); await sleep(1400);
  const s1 = await page.evaluate(() => ({ ...window.__da.S.scan }));
  check('a tap outside the radar moves it there', Math.abs(s1.lat - t.la) < 0.0006 && Math.abs(s1.lng - t.ln) < 0.0006, `${JSON.stringify(s0)} → ${JSON.stringify(s1)}`);
  const kept = await page.evaluate(() => JSON.parse(localStorage.getItem('da.prefs') || '{}').scan);
  check('the radar is kept where it was left', kept && Math.abs(kept.lat - s1.lat) < 0.0002, JSON.stringify(kept));
  const pr = await page.evaluate(() => { const da = window.__da; return da.life.items.filter(it => da.life.seen().has(it.o.id) && !it.inS).length; });
  check('what the radar left behind is no longer shown', pr === 0, String(pr));
  await settle(page);
  const rb = await (await page.$('#ring')).boundingBox(); await page.mouse.move(rb.x + rb.width / 2, rb.y + rb.height / 2); await page.mouse.down(); await page.mouse.move(rb.x + rb.width / 2 + 140, rb.y + rb.height / 2, { steps: 10 }); await page.mouse.up(); await sleep(400);
  const r1 = await page.evaluate(() => window.__da.S.scan.r);
  check('dragging the rim widens its reach', r1 > s1.r + 100 && r1 <= 1500, `${s1.r} → ${r1}`);
  const wide = await page.evaluate(() => { const da = window.__da; const ins = da.life.items.filter(i => i.inS); return { inside: ins.length, seen: ins.filter(i => da.life.seen().has(i.o.id)).length }; });
  check('a wider reach shows all it holds at once, without waiting for the hand', wide.inside > 0 && wide.seen === wide.inside, JSON.stringify(wide));
  const rb2 = await (await page.$('#ring')).boundingBox(); const kc = await (await page.$('#knob')).boundingBox(); await page.mouse.move(rb2.x + rb2.width / 2, rb2.y + rb2.height / 2); await page.mouse.down(); await page.mouse.move(kc.x + kc.width / 2 + 6, kc.y + kc.height / 2, { steps: 10 }); await page.mouse.up(); await sleep(300);
  check('the reach stops at its least', await page.evaluate(() => window.__da.S.scan.r) === 250);
  const kb = await (await page.$('#knob')).boundingBox(); await page.mouse.move(kb.x + kb.width / 2, kb.y + kb.height / 2); await page.mouse.down(); await page.mouse.move(kb.x + kb.width / 2 - 160, kb.y + kb.height / 2 + 60, { steps: 10 }); await page.mouse.up(); await sleep(400);
  const s2 = await page.evaluate(() => ({ ...window.__da.S.scan }));
  check('dragging the centre moves the radar with it', s2.lng < s1.lng - 0.001 && s2.lat < s1.lat, `${JSON.stringify(s1)} → ${JSON.stringify(s2)}`);
  await page.focus('#knob'); await page.keyboard.press('ArrowUp'); await sleep(300);
  const s3 = await page.evaluate(() => ({ ...window.__da.S.scan }));
  check('the arrow keys move it too', s3.lat > s2.lat + 0.0004, `${s2.lat} → ${s3.lat}`);
  const [ix, iy] = await scrXY(s3.lat + 0.0006, s3.lng + 0.0004);
  await page.evaluate(() => window.__da.life.reveal());
  await page.mouse.click(ix, iy); await sleep(1400);
  const sc4 = await page.evaluate(() => ({ ...window.__da.S.scan, mode: window.__da.S.mode }));
  check('a short click inside the radar glides it there, and places nothing', !sc4.mode && Math.abs(sc4.lat - (s3.lat + 0.0006)) < 0.0003 && Math.abs(sc4.lng - (s3.lng + 0.0004)) < 0.0003, JSON.stringify(sc4));
  const [hx, hy] = await scrXY(sc4.lat + 0.0005, sc4.lng - 0.0006);
  await page.mouse.move(hx, hy); await page.mouse.down(); await sleep(900); await page.mouse.up(); await sleep(600);
  check('only a long press makes a new record', await page.evaluate(() => window.__da.S.mode) === 'place');
  await tap(page, '#r-back'); await sleep(500);
  check('back from placing returns to the bare radar', await page.evaluate(() => !window.__da.S.mode && document.body.classList.contains('shut')));
  /* a life alone under the pointer where it is drawn, looked for without the side effects of a press; closer in if none is */
  const [rid, rx, ry] = await page.evaluate(async () => { const da = window.__da; const find = () => { da.life.reveal(); const r = da.map.getContainer().getBoundingClientRect(); const it = da.life.items.find(i => i.inS && da.life.shown(i) && !i.binned && (i.pile || 0) < 2 && typeof i.o.id === 'number' && !i.o.hum && i.x > 60 && i.y > 60 && i.x < r.width - 60 && i.y < r.height - 60 && (() => { const h = da.life.hit(i.x + (i.dx || 0), i.y + (i.dy || 0), true); return h && h.kind === 'cell' && h.id === i.o.id; })()); return it ? [it.o.id, it.x + (it.dx || 0) + r.left, it.y + (it.dy || 0) + r.top] : null; };
    let f = find(); if (!f) { da.map.jumpTo({ center: [da.S.scan.lng, da.S.scan.lat], zoom: 16.4 }); await new Promise(res => setTimeout(res, 1200)); f = find(); } return f || [null, 0, 0]; });
  await page.mouse.click(rx, ry, { button: 'right' }); await sleep(1200);
  check('a right-click on a life opens it', await page.evaluate(id => window.__da.S.mode === 'ping' && window.__da.S.sel === id, rid));
  await page.keyboard.press('Escape'); await sleep(600);
  await page.reload(); await ready(page); await sleep(500);
  const s4 = await page.evaluate(() => ({ ...window.__da.S.scan }));
  check('after a reload the radar is where it was left', Math.abs(s4.lat - sc4.lat) < 0.0002 && s4.r === 250, JSON.stringify(s4));
  await ctx.close();
} catch (e) { results.push(`FAIL  section radar: ${e.message.split('\n')[0]}`); }

/* a cell inside the radar near the most places, opened by a click on its icon */
const openNear = async page => {
  const id = await page.evaluate(() => { const da = window.__da; da.life.reveal(); const its = da.life.items.filter(it => it.inS && da.life.shown(it) && typeof it.o.id === 'number' && !it.o.hist && !it.o.hum && it.b.tone !== 'flora' && it.b.tone !== 'cold'); its.sort((a, b) => da.bizNear(b.lat, b.lng, 300).length - da.bizNear(a.lat, a.lng, 300).length); return its[0] && its[0].o.id; });
  await page.evaluate(id => { const da = window.__da; const o = da.S.byId.get(id); da.map.jumpTo({ center: [o.lng, o.lat], zoom: 15.6 }); }, id); await settle(page); await sleep(400);
  const [x, y] = await xy(page, id); await page.mouse.click(x, y); await sleep(1600);
  return id;
};
const nodeXY = (page, key) => page.evaluate(k => { const da = window.__da; const n = da.strings.pos(k); const r = da.map.getContainer().getBoundingClientRect(); return n ? [n.x + r.left, n.y + r.top] : null; }, key);
const fig = page => page.evaluate(() => ({ e: window.__da.strings.fig.e.length, end: window.__da.strings.fig.end, prev: !!window.__da.strings.fig.prev }));

// ───────── strings: looked at first, tied, carried on, cut, untied, your own, outside, kept ─────────
const clickNode = async (page, k) => { const p = await nodeXY(page, k); await page.mouse.click(p[0], p[1]); await sleep(300); };
/* a point on the ground with nothing on it: inside the open cell's radius, or outside it */
const bareXY = (page, inside) => page.evaluate(inside => { const da = window.__da; const o = da.S.byId.get(da.S.sel); const R = da.rangeOf(o); const r = da.map.getContainer().getBoundingClientRect(); const right = r.width - (innerWidth >= 760 ? 460 : 20);
  for (const k of inside ? [0.55, 0.4, 0.7] : [1.6, 2.2, 1.3]) for (let a = 0; a < 360; a += 15) { const la = o.lat + Math.cos(a * Math.PI / 180) * R * k / 111320, ln = o.lng + Math.sin(a * Math.PI / 180) * R * k / (111320 * Math.cos(o.lat * Math.PI / 180)); const p = da.map.project([ln, la]); if (p.x < 40 || p.y < 40 || p.x > right || p.y > r.height - 40) continue; if (!da.life.hit(p.x, p.y)) return [p.x + r.left, p.y + r.top]; }
  return null; }, inside);
if (run('strings')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'strings');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  const id = await openNear(page);
  const card = await page.evaluate(() => { const da = window.__da; const img = document.querySelector('#r-img'); return { mode: da.S.mode, face: da.face(), open: !document.body.classList.contains('shut'), photo: !img.hidden && img.naturalWidth > 0, figH: document.querySelector('#r-fig').getBoundingClientRect().height, name: document.querySelector('#r-name').textContent, threat: document.querySelector('#r-threat').textContent, chips: document.querySelectorAll('#r-chips .c').length, knob: document.querySelector('#knob').hidden }; });
  check('a click on a life opens its card: the photograph large, the name, the threat, the chips', card.mode === 'ping' && card.face === 'front' && card.open && card.photo && card.figH >= 260 && card.name && card.threat.length > 8 && card.chips >= 2 && card.knob, JSON.stringify(card));
  const sw0 = await page.evaluate(() => window.__da.life.sweep); await sleep(1200);
  check('the sweep stops while a cell is open', await page.evaluate(() => window.__da.life.sweep) === sw0);
  const nodes = await page.evaluate(() => { const ns = [...window.__da.strings.nodes.values()]; const biz = ns.filter(n => n.t === 'biz'); return { all: ns.length, biz: biz.map(n => n.key), listed: biz.filter(n => n.cur).length, fams: [...new Set(biz.map(n => n.fam))], harm: biz.filter(n => (n.harm || []).length).length, kinds: [...new Set(ns.map(n => n.t))] }; });
  check('inside its radius the human ecology is knots: places listed by name and from the map, in their parts', nodes.biz.length >= 3 && nodes.listed >= 1 && nodes.fams.length >= 3 && nodes.kinds.includes('pin'), JSON.stringify({ ...nodes, biz: nodes.biz.length }));
  const [k1, k2, k3] = nodes.biz;
  await clickNode(page, k1);
  const pk = await page.evaluate(() => { const da = window.__da; const c = document.querySelector('#peek'); const r = c.getBoundingClientRect(); return { peeked: da.strings.peeked, card: !c.hidden && r.width > 150, buttons: [...c.querySelectorAll('button')].map(b => b.dataset.pk || b.className), words: c.innerText.split(/\s+/).length, name: (c.querySelector('.pk-nm') || {}).textContent, score: !!c.querySelector('.pk-snd svg'), e: da.strings.fig.e.length, mode: da.S.mode, inMap: r.left >= 0 && r.right <= innerWidth - 400 }; });
  check('a click looks at a knot first: its name and one line, no notes, nothing to press', pk.peeked === k1 && pk.card && pk.buttons.every(b => b === 'close') && pk.name && !pk.score && pk.words <= 34 && pk.e === 0 && pk.mode === 'ping' && pk.inMap, JSON.stringify(pk));
  await shot(page, '10-peek.png');
  await clickNode(page, k1); let f = await fig(page);
  check('the same knot again joins it', f.e === 1 && f.end === k1, JSON.stringify(f));
  const z0 = await page.evaluate(() => window.__da.map.getZoom());
  const p2 = await nodeXY(page, k2); await page.mouse.dblclick(p2[0], p2[1]); await sleep(600); f = await fig(page);
  const z1 = await page.evaluate(() => window.__da.map.getZoom());
  check('a double-click joins too, and the map stays put', f.e === 2 && f.end === k2 && Math.abs(z1 - z0) < 0.01, JSON.stringify({ ...f, z0, z1 }));
  check('the card counts the strings', await page.evaluate(() => document.querySelector('#r-strings .st-n b').textContent) === '2');
  await clickNode(page, k1); await clickNode(page, k1); f = await fig(page);
  check('a joined knot, twice, carries on from there', f.e === 2 && f.end === k1, JSON.stringify(f));
  await clickNode(page, k3); await clickNode(page, k3); f = await fig(page);
  const tied3 = f.e === 3 && f.end === k3;
  await clickNode(page, k3); f = await fig(page);
  check('the last knot, clicked again, cuts its string', tied3 && f.e === 2 && f.end === k1, JSON.stringify(f));
  const p3 = await nodeXY(page, k3); await page.mouse.click(p3[0], p3[1], { button: 'right' }); await sleep(300); f = await fig(page);
  const rj = f.e === 3 && f.end === k3;
  const p2b = await nodeXY(page, k2); await page.mouse.click(p2b[0], p2b[1], { button: 'right' }); await sleep(300); f = await fig(page);
  check('a right-click joins a knot at once, and on a joined knot lets it go', rj && f.e === 2 && f.end === k3 && !(await page.evaluate(k => window.__da.strings.inFig(k), k2)), JSON.stringify(f));
  const kept1 = await page.evaluate(() => (JSON.parse(localStorage.getItem('da.figs.v1') || '{}')[window.__da.S.sel] || { e: [] }).e.length);
  check('what the right button joins is kept', kept1 === 2, String(kept1));
  const hotStr = await page.evaluate(k => { const da = window.__da; const n = da.strings.nodes.get(k); return { harm: (n.harm || []).length > 0 }; }, k3);
  const gp0 = await bareXY(page, true); await page.mouse.click(gp0[0], gp0[1], { button: 'right' }); await sleep(700);
  const rc = await page.evaluate(() => ({ mode: window.__da.S.mode, shut: document.body.classList.contains('shut'), ghost: !!window.__da.strings.ghost, place: !!window.__da.S.place }));
  check('a right-click on open ground backs out to the radar, keeping the figure', !rc.mode && rc.shut && !rc.ghost && !rc.place && (await page.evaluate(() => (JSON.parse(localStorage.getItem('da.figs.v1') || '{}')[Object.keys(JSON.parse(localStorage.getItem('da.figs.v1') || '{}'))[0]] || { e: [] }).e.length)) === 2, JSON.stringify({ rc, hotStr }));
  await page.evaluate(id => window.__da.select(id), id); await sleep(1400); f = await fig(page);
  await tap(page, '#r-strings [data-st="undo"]'); await sleep(200); f = await fig(page);
  check('undo takes back the last string', f.e === 1 && f.end === k1, JSON.stringify(f));
  await clickNode(page, k2); await clickNode(page, k2); f = await fig(page);
  await tap(page, '#r-strings [data-st="reset"]'); await sleep(200); const fr = await fig(page);
  check('cut all leaves nothing joined, and can be brought back', f.e === 2 && fr.e === 0 && fr.prev, JSON.stringify(fr));
  await tap(page, '#r-strings [data-st="restore"]'); await sleep(200); f = await fig(page);
  check('bring back restores the figure', f.e === 2, JSON.stringify(f));
  await page.evaluate(() => { document.querySelector('#r-strings details').open = true; }); await sleep(200);
  const row = await page.evaluate(() => { const r = [...document.querySelectorAll('#r-strings .nrow')].find(b => !b.classList.contains('on')); r.click(); return r.dataset.node; }); await sleep(400);
  const lr = await page.evaluate(() => ({ peeked: window.__da.strings.peeked, e: window.__da.strings.fig.e.length, pk: !!document.querySelector('#r-strings .nrow.pk') }));
  check('a knot in the list is looked at first', lr.peeked === row && lr.e === 2 && lr.pk, JSON.stringify(lr));
  await page.evaluate(k => document.querySelector(`#r-strings [data-tie="${CSS.escape(k)}"]`).click(), row); await sleep(300); f = await fig(page);
  check('its string button joins it', f.e === 3 && f.end === row, JSON.stringify(f));
  await page.keyboard.press('Escape'); await sleep(200);
  check('Esc steps back from looking before it closes anything', await page.evaluate(() => window.__da.S.mode === 'ping'));
  await page.evaluate(() => window.__da.strings.unpeek()); await sleep(200);
  const gp = await bareXY(page, true);
  await page.mouse.click(gp[0], gp[1]); await sleep(400);
  const gh = await page.evaluate(() => !!window.__da.strings.ghost);
  await page.mouse.click(gp[0], gp[1]); await sleep(500);
  const form = await page.evaluate(() => !!document.querySelector('#pk-new'));
  await page.fill('#pk-n', 'Side gate tap'); await page.click('#peek [data-kind="place"]'); await page.click('#pk-new .pk-main'); await sleep(400);
  const own = await page.evaluate(() => { const s = window.__da.strings; const ks = Object.keys(s.fig.c); return { n: ks.length, peeked: s.peeked, key: ks[0], name: ks[0] && s.fig.c[ks[0]].n, row: !!document.querySelector(`#r-strings [data-node="${CSS.escape(ks[0] || '')}"]`) }; });
  check('open ground inside the radius takes a knot of your own', gh && form && own.n === 1 && own.peeked === own.key && own.name === 'Side gate tap' && own.row, JSON.stringify({ gh, form, ...own }));
  await clickNode(page, own.key); f = await fig(page);
  check('your own knot joins like any other', f.e === 4 && f.end === own.key, JSON.stringify(f));
  /* the ledger: who in the radius sells or leaves what harms this life, and who can help */
  const lg = await page.evaluate(() => { const el = document.querySelector('#r-ledger'); const rows = [...el.querySelectorAll('[data-lg]')]; return { shown: !el.hidden, heads: [...el.querySelectorAll('h4')].map(h => h.textContent), rows: rows.map(r => ({ k: r.dataset.lg, n: +r.dataset.n, t: r.querySelector('span').textContent })) }; });
  const harmRows = lg.rows.filter(r => !r.k.startsWith('fam:'));
  check('the card counts plainly who in the radius sells or leaves what harms this life, and who can help', lg.shown && lg.rows.length >= 2 && lg.rows.every(r => r.n >= 1 && /^[a-z]/.test(r.t)) && (harmRows.length ? /HARM IT/.test(lg.heads[0]) && harmRows.every(r => /^(sell|leave|light|wash|spray)/.test(r.t)) : true) && lg.heads.some(h => /CAN HELP/.test(h)), JSON.stringify(lg));
  const target = harmRows[0] || lg.rows[0]; const e0 = (await fig(page)).e;
  const pending = await page.evaluate(k => { const s = window.__da.strings; const L = s.ledgerOf(); const ks = k.startsWith('fam:') ? (L.help.find(([f]) => 'fam:' + f === k) || [0, []])[1] : (L.harm.find(([r]) => r === k) || [0, []])[1]; return ks.filter(x => !s.inFig(x)).length; }, target.k);
  await page.evaluate(k => document.querySelector(`#r-ledger [data-lg="${CSS.escape(k)}"]`).click(), target.k); await sleep(400);
  const fo = await page.evaluate(() => ({ focus: window.__da.strings.focus, on: !!document.querySelector('#r-ledger .lg-row.on') }));
  await page.evaluate(k => document.querySelector(`#r-ledger [data-lg="${CSS.escape(k)}"]`).click(), target.k); await sleep(1200); f = await fig(page);
  const allIn = await page.evaluate(k => !!document.querySelector(`#r-ledger [data-lg="${CSS.escape(k)}"].in`), target.k);
  check('a row once lights those places; twice, joins them all to the life', fo.focus === target.k && fo.on && f.e === e0 + pending && allIn, JSON.stringify({ fo, e0, e: f.e, pending, n: target.n, allIn }));
  await shot(page, '11-ledger.png');
  await page.evaluate(() => window.__da.map.jumpTo({ zoom: 14.4 })); await settle(page); await sleep(400);
  const outId = await page.evaluate(() => { const da = window.__da; const o = da.S.byId.get(da.S.sel); const R = da.rangeOf(o); const r = da.map.getContainer().getBoundingClientRect();
    const it = da.life.items.find(i => i.o.id !== o.id && da.life.shown(i) && !i.o.hist && !i.o.ob && !i.o.story && !da.isCold(i.o) && !i.binned && da.haversine(o.lat, o.lng, i.lat, i.lng) > R + 40 && da.haversine(o.lat, o.lng, i.lat, i.lng) < 1400 && i.x > 50 && i.y > 50 && i.x < r.width - 480 && i.y < r.height - 50 && (() => { const h = da.life.hit(i.x, i.y); return h && h.kind === 'cell' && h.id === i.o.id; })());
    return it ? it.o.id : null; });
  if (outId != null) {
    const [ox, oy] = await xy(page, outId); await page.mouse.click(ox, oy); await sleep(400);
    const po = await page.evaluate(() => ({ sel: window.__da.S.sel, peeked: window.__da.strings.peeked, buttons: [...document.querySelectorAll('#peek button')].map(b => b.dataset.pk) }));
    check('a life outside the radius is looked at, and the cell keeps its focus', po.sel === id && po.peeked === 'x:' + outId && po.buttons.every(b => b === 'open' || b === 'close'), JSON.stringify(po));
    const [ox2, oy2] = await xy(page, outId); await page.mouse.click(ox2, oy2, { button: 'right' }); await sleep(700);
    const bi = await page.evaluate(k => ({ node: window.__da.strings.nodes.has(k), tied: window.__da.strings.inFig(k), sel: window.__da.S.sel }), 'o:' + outId);
    check('a right-click on it widens the radius to take it in, and joins it', bi.node && bi.tied && bi.sel === id, JSON.stringify(bi));
  } else check('a life outside the radius is looked at, and the cell keeps its focus', false, 'none on screen');
  await shot(page, '12-strings.png');
  /* every figure is a constellation: named, kept, listed on NOW, traced */
  await page.fill('#con-n', 'Side gate web'); await page.press('#con-n', 'Tab'); await sleep(300);
  const before = await fig(page);
  await page.reload(); await ready(page); await settle(page);
  await page.evaluate(id => window.__da.select(id), id); await sleep(1200); f = await fig(page);
  const ownKept = await page.evaluate(() => ({ c: Object.keys(window.__da.strings.fig.c).length, name: document.querySelector('#con-n').value, born: !!window.__da.strings.fig.born }));
  check('the figure, its name and the knot of your own are kept for the cell', f.e === before.e && ownKept.c === 1 && ownKept.name === 'Side gate web' && ownKept.born, JSON.stringify({ f, ownKept }));
  await page.evaluate(() => { const s = window.__da.strings; s.peek(Object.keys(s.fig.c)[0]); }); await sleep(200);
  await page.keyboard.press('Delete'); await sleep(400);
  const del = await page.evaluate(() => ({ c: Object.keys(window.__da.strings.fig.c).length, e: window.__da.strings.fig.e.length }));
  check('Delete removes a knot of your own', del.c === 0 && del.e < f.e, JSON.stringify(del));
  const op = await bareXY(page, false);
  await clickNode(page, k1); await page.mouse.click(op[0], op[1]); await sleep(500);
  const st = await page.evaluate(() => ({ mode: window.__da.S.mode, peeked: window.__da.strings.peeked }));
  check('a click outside the radius closes only what is looked at; the cell stays open', st.mode === 'ping' && !st.peeked, JSON.stringify(st));
  await page.keyboard.press('Escape'); await sleep(600);
  check('Esc closes the cell and the sweep goes on', await page.evaluate(() => !window.__da.S.mode && document.body.classList.contains('shut')));
  await tab(page, 1); await sleep(600);
  const knots = await page.evaluate(() => [...document.querySelectorAll('#rail .tab')].map(t => t.classList.contains('tied')).join());
  check('a string tied ties the second knot on the thread', knots === 'true,true,false,false', knots);
  const cons = await page.evaluate(() => [...document.querySelectorAll('#sec-cons li.con')].map(li => ({ name: li.querySelector('.nm b').textContent, chart: !!li.querySelector('.con-chart svg path'), play: !!li.querySelector('[data-con-play]'), trace: !!li.querySelector('[data-con-trace]') })));
  check('SIGNALS lists the constellations as they form, each with its chart, its song and its story', cons.length >= 1 && cons[0].name === 'Side gate web' && cons[0].chart && cons[0].play && cons[0].trace, JSON.stringify(cons));
  await shot(page, '13-signals-cons.png');
  await page.evaluate(() => { window.__songs = 0; const da = window.__da; const o = da.snd.song; da.snd.song = seq => { window.__songs++; return o.call(da.snd, seq); }; });
  await page.click('#sec-cons [data-con-play]'); await sleep(300);
  check('a constellation plays as a song from the list', await page.evaluate(() => window.__songs) >= 1);
  await page.click('#sec-cons [data-con-trace]'); await sleep(1700);
  const tr = await page.evaluate(id => ({ sel: window.__da.S.sel, tracing: window.__da.strings.tracing, cap: (document.querySelector('#trace') || {}).innerText || '', shown: !document.querySelector('#trace').hidden }), id);
  check('its story is traced on the ground, string by string, in the order it formed', tr.sel === id && tr.tracing && tr.shown && /^\d+\/\d+/.test(tr.cap) && /→/.test(tr.cap), JSON.stringify(tr));
  await shot(page, '14-trace.png');
  /* with motion reduced the ground is hardly redrawn: the line is there at once all the same, turns, and ends */
  await page.emulateMedia({ reducedMotion: 'reduce' }); await sleep(300);
  const tq = await page.evaluate(() => new Promise(res => { const s = window.__da.strings, c = document.querySelector('#trace'), t0 = performance.now(), seen = []; s.traceIt(); const at0 = !c.hidden && /^1\//.test(c.innerText);
    const iv = setInterval(() => { const n = c.hidden ? '' : c.innerText.split('/')[0].trim(); if (n && seen.at(-1) !== n) seen.push(n); if (!s.tracing || performance.now() - t0 > 60000) { clearInterval(iv); res({ at0, n: s.fig.e.length, seen, over: !s.tracing && c.hidden }); } }, 60); }));
  check('its line is there the moment it is asked for, turns and ends, with motion reduced too', tq.at0 && tq.over && (tq.n < 2 || tq.seen.length > 1), JSON.stringify(tq));
  await ctx.close();
} catch (e) { results.push(`FAIL  section strings: ${e.message.split('\n')[0]}`); }

// ───────── places: the listed places stand without OpenStreetMap, and a failed answer is never kept ─────────
if (run('places')) try {
  const ctx = await newCtx(); await wire(ctx, { overpass: false }); const page = await ctx.newPage(); watch(page, 'places');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  const pl = await page.evaluate(async () => { const da = window.__da; const P = da.PLACES; const lib = P.find(p => /Brunswick Library/.test(p.n)) || P[0];
    da.map.jumpTo({ center: [lib.lng, lib.lat], zoom: 15.6 }); const o = da.life.items.map(i => i.o).filter(o => typeof o.id === 'number' && !o.hum && !o.hist).sort((a, b) => da.haversine(a.lat, a.lng, lib.lat, lib.lng) - da.haversine(b.lat, b.lng, lib.lat, lib.lng))[0];
    da.select(o.id); await new Promise(r => setTimeout(r, 2500));
    const biz = [...da.strings.nodes.values()].filter(n => n.t === 'biz');
    return { listed: P.length, near: biz.length, allListed: biz.every(n => n.cur), withSite: biz.filter(n => n.url).length, state: da.S.bizState, tiles: Object.keys(JSON.parse(localStorage.getItem('da.tiles.v5') || '{}')).length, fams: [...new Set(P.map(p => p.cat))].sort() }; });
  check('with OpenStreetMap unreachable, the places listed by name still stand around a life, each with its site', pl.listed >= 50 && pl.near >= 1 && pl.allListed && pl.withSite === pl.near && pl.state === 'off', JSON.stringify(pl));
  check('a failed answer is not kept', pl.tiles === 0, JSON.stringify(pl));
  check('the list covers every part of the human ecology', ['artists', 'brand', 'circular', 'network', 'third'].every(f => pl.fams.includes(f)), JSON.stringify(pl.fams));
  const pk = await page.evaluate(async () => { const da = window.__da; const n = [...da.strings.nodes.values()].find(x => x.t === 'biz' && x.url); da.strings.peek(n.key); await new Promise(r => setTimeout(r, 300)); const a = document.querySelector('#peek a.pk-nm'); return { href: a && a.href, url: n.url, line: (document.querySelector('#peek .pk-line') || {}).textContent }; });
  check('a listed place links to its own site from its name', pk.href && pk.href.replace(/\/$/, '') === pk.url.replace(/\/$/, '') && pk.line, JSON.stringify(pk));
  await ctx.close();
} catch (e) { results.push(`FAIL  section places: ${e.message.split('\n')[0]}`); }

/* the four lines filled by hand, then issued */
/* the four lines on the receipt are off unless asked for */
const wishLinesOn = page => page.evaluate(() => { const b = document.querySelector('#w-wtog'); if (b && b.getAttribute('aria-pressed') !== 'true') b.click(); });
const fillAndIssue = async page => {
  await wishLinesOn(page); for (const k of ['w', 'i', 's', 'h']) await page.fill('#w-' + k, `A line for ${k}`);
  await tap(page, '#r-alt'); await page.waitForFunction(() => window.__da.face() === 'signal', null, { timeout: 15000 }); await sleep(600);
};
/* each knot looked at, then tied */
const tieNodes = async (page, keys) => { for (const k of keys) { await clickNode(page, k); await clickNode(page, k); } };

// ───────── the slip: its photograph and statement changeable, four blank lines, chosen before it is issued ─────────
if (run('wish')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'wish');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  await openNear(page);
  const btn = await page.evaluate(async () => { const da = window.__da; const b = document.querySelector('#r-act'); const out = { label: b.getAttribute('aria-label'), words: (b.querySelector('.hw') || {}).textContent || '', go: b.classList.contains('go'), bg: getComputedStyle(b).backgroundColor }; const n0 = da.SPECIES.length; b.click(); await new Promise(r => setTimeout(r, 700)); out.sent = da.SPECIES.length - n0 === 1 || da.SPECIES[0].id === String(da.S.sel); out.face = da.face(); return out; });
  check('the card leads on with no words: its species card goes to the WISH MAKER, in orange; the card stays open', btn.label === 'To the WISH maker' && !btn.words.trim() && btn.go && btn.bg === 'rgb(255, 122, 0)' && btn.sent && btn.face === 'front', JSON.stringify(btn));
  const ks = await page.evaluate(() => [...window.__da.strings.nodes.values()].filter(n => n.t === 'biz').slice(0, 3).map(n => n.key));
  await tieNodes(page, ks);
  const mini = await page.evaluate(() => { const c = document.querySelector('#st-print'); if (!c) return null; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let ink = 0; for (let i = 0; i < d.length; i += 4) if (d[i] < 100) ink++; return { w: c.width, h: c.height, ink }; });
  check('the card shows the print the figure will make, small', mini && mini.ink > 200, JSON.stringify(mini));
  const NOTE = 'A bowl of water by the side gate';
  await page.fill('#r-note', NOTE); await sleep(400);
  const nt = await page.evaluate(() => { const n = document.querySelector('#r-note'); return { last: document.querySelector('#r-front').lastElementChild === n, shown: !n.hidden && n.getBoundingClientRect().height > 30, kept: JSON.parse(localStorage.getItem('da.notes.v1') || '{}') }; });
  check('notes sit just above NOTICED, kept on this device', nt.last && nt.shown && Object.values(nt.kept).includes(NOTE), JSON.stringify(nt));
  await page.evaluate(() => { const da = window.__da; da.toWish(da.S.byId.get(da.S.sel)); }); await sleep(1400);
  const w0 = await page.evaluate(() => ({ face: window.__da.face(), main: document.querySelector('#r-act .hw').textContent, values: ['w', 'i', 's', 'h'].map(k => document.querySelector('#w-' + k).value), max: ['w', 'i', 's', 'h'].map(k => document.querySelector('#w-' + k).maxLength), ph: ['w', 'i', 's', 'h'].map(k => document.querySelector('#w-' + k).placeholder), letters: document.querySelectorAll('#w-slip .sl-wish label, #w-slip .sl-wish b').length, sug: document.querySelectorAll('#w-sug, #r-wish [data-s], #r-wish select').length, life: document.querySelector('#w-slip .sl-life b').textContent, site: document.querySelector('#w-slip .sl-meta dd').textContent, code: document.querySelector('#w-slip .sl-code').textContent, off: document.querySelector('#w-slip').classList.contains('wish-off'), alt: (document.querySelector('#r-alt .mono') || {}).textContent }));
  check('it turns over to the receipt: the four lines of 48 there but off until asked for; TO THE BOARD lays it on the board, STORY issues it', w0.face === 'wish' && w0.main === 'RESEARCH' && w0.off && w0.alt === 'PRINT' && w0.values.every(v => v === '') && w0.max.every(m => m === 48) && /^What we know/.test(w0.ph[0]) && /^It would be great/.test(w0.ph[1]) && /^So let's create/.test(w0.ph[2]) && /^Here is how it works/.test(w0.ph[3]) && !w0.letters && !w0.sug && w0.life.length > 5 && /-37\.\d{4} 144\.\d{4}/.test(w0.site) && w0.code === 'DA-····', JSON.stringify(w0));
  /* the photograph: black and white, changeable, or none */
  const im0 = await page.evaluate(() => { const c = document.querySelector('#w-img'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; const vals = new Set(); for (let i = 0; i < d.length; i += 4 * 97) vals.add(d[i] === d[i + 1] && d[i + 1] === d[i + 2] ? d[i] : -1); return { w: c.width, h: c.height, vals: [...vals].sort((a, b) => a - b), n: document.querySelector('#w-imgn').textContent, cap: document.querySelector('#w-cap').textContent, ratio: c.getBoundingClientRect().height / c.getBoundingClientRect().width }; });
  check('the slip opens with the photograph in black and white, credited, with no figure number', im0.w > 100 && im0.vals.length <= 2 && !im0.vals.includes(-1) && !/FIG/.test(im0.cap) && /iNaturalist/i.test(im0.cap) && im0.ratio > 0.7, JSON.stringify(im0));
  const nOf = await page.evaluate(() => window.__da.imgList(window.__da.S.byId.get(window.__da.S.sel)).length);
  if (nOf > 1) { await tap(page, '#w-imgs [data-img="next"]'); await sleep(900); }
  const im1 = await page.evaluate(() => ({ n: document.querySelector('#w-imgn').textContent, kept: JSON.parse(localStorage.getItem('da.img.v1') || '{}')[window.__da.S.sel] }));
  check('another photograph can be chosen, and the choice is kept', nOf < 2 || (im1.n.startsWith('2/') && im1.kept && im1.kept.k === 'inat'), JSON.stringify({ nOf, ...im1 }));
  await tap(page, '#w-imgs [data-img="none"]'); await sleep(300);
  const none = await page.evaluate(() => ({ none: document.querySelector('#w-fig').classList.contains('none'), img: getComputedStyle(document.querySelector('#w-img')).display }));
  await tap(page, '#w-imgs [data-img="none"]'); await sleep(900);
  const back = await page.evaluate(() => !document.querySelector('#w-fig').classList.contains('none'));
  check('or none, and back again', none.none && none.img === 'none' && back, JSON.stringify({ ...none, back }));
  /* the statement: rewritten here, or as it was */
  const st0 = await page.evaluate(() => ({ v: document.querySelector('#w-st').value, reset: !document.querySelector('#w-st-reset').hidden, dflt: window.__da.stDefault(window.__da.S.byId.get(window.__da.S.sel)) }));
  check('the statement is there to be rewritten: two full sentences for this life', st0.v === st0.dflt && st0.v.length > 80 && (st0.v.match(/\. /g) || []).length >= 1 && !st0.reset, JSON.stringify(st0));
  const ST = 'Nine shops in reach sell what washes into its drain.';
  await page.fill('#w-st', ST); await sleep(300);
  const st1 = await page.evaluate(() => ({ reset: !document.querySelector('#w-st-reset').hidden, kept: JSON.parse(localStorage.getItem('da.st.v1') || '{}')[window.__da.S.sel] }));
  check('a statement rewritten is kept for this life, with a way back', st1.reset && st1.kept === ST, JSON.stringify(st1));
  await tap(page, '#w-st-reset'); await sleep(300);
  const st2 = await page.evaluate(() => ({ v: document.querySelector('#w-st').value, kept: JSON.parse(localStorage.getItem('da.st.v1') || '{}')[window.__da.S.sel] }));
  check('and set back as it was', st2.v === st0.v && st2.kept === undefined, JSON.stringify(st2));
  await page.fill('#w-st', ST); await sleep(300);
  const kn = await page.evaluate(() => [...document.querySelectorAll('#w-knots li')].map(li => ({ on: li.querySelector('[data-inc]').checked, name: li.querySelector('[data-lb]').value, word: li.querySelector('small').textContent, no: li.querySelector('.kn-i').textContent })));
  check('the slip lists the relations joined, numbered, each ticked and named with what it does', kn.length === 3 && kn.every((k, i) => k.on && k.name && k.word && k.no === String(i + 1).padStart(2, '0')), JSON.stringify(kn));
  await page.uncheck('#w-knots li:nth-child(2) [data-inc]'); await page.fill('#w-knots li:nth-child(1) [data-lb]', 'The corner shop'); await sleep(400);
  const nn = await page.evaluate(() => ({ note: document.querySelector('#w-note-t').value, on: document.querySelector('#w-note-on').checked }));
  check('the note comes across, ticked to print', nn.note === NOTE && nn.on, JSON.stringify(nn));
  await wishLinesOn(page); await page.fill('#w-h', ''); await page.type('#w-h', 'x'.repeat(60));
  check('a line stops at 48 characters', (await page.evaluate(() => document.querySelector('#w-h').value.length)) === 48);
  await page.evaluate(() => { document.querySelector('#r-scroll').scrollTop = 0; });
  await shot(page, '20-wish.png');
  await fillAndIssue(page);
  const s = await page.evaluate(() => { const da = window.__da; const s = da.S.signals[0]; const fig = document.querySelector('#s-slip .sl-fig'); const body = document.querySelector('#s-slip .sl-body'); const img = document.querySelector('#s-slip .sl-img');
    return { face: da.face(), code: s.code, mine: s.mine, lines: s.lines, nodes: s.nodes.map(n => n.n), edges: s.edges.length, note: s.note, threat: s.threat, img: s.img, letters: document.querySelectorAll('#s-slip .sl-wish b, #s-slip .sl-wish label').length, poem: [...document.querySelectorAll('#s-slip .sl-wish li')].map(li => li.textContent), slipNote: (document.querySelector('#s-slip .sl-note') || {}).textContent, hash: location.hash, qr: !!document.querySelector('#s-slip .sl-qr svg'),
      fig: fig && { h: fig.offsetHeight, w: fig.offsetWidth, body: body.offsetHeight, dithered: /^data:image\/png/.test(img.src), cap: fig.querySelector('.sl-cap').textContent }, rel: [...document.querySelectorAll('#s-slip .sl-rel li')].map(li => li.querySelector('b').textContent + ' ' + li.querySelector('span').textContent), fig2: !!document.querySelector('#s-slip .sl-fig2 svg'), noFig: !/FIG\.|NORTH UP/.test(document.querySelector('#s-slip').innerText), chartFirst: document.querySelector('#s-slip .sl-rel').firstElementChild.classList.contains('sl-fig2') }; });
  check('issued: the code, the four lines with no letters, the knots chosen and renamed, the statement rewritten, the note', s.face === 'signal' && /^DA-[0-9A-HJKMNP-TV-Z]{4}$/.test(s.code) && s.mine && Object.values(s.lines).every(Boolean) && s.nodes.length === 2 && s.nodes[0] === 'The corner shop' && s.edges === 2 && s.note === NOTE && s.threat === ST && !s.letters && s.poem[0] === 'A line for w' && /^NOTE\s+/.test(s.slipNote) && s.slipNote.endsWith(NOTE) && s.hash === '#' + s.code && s.qr, JSON.stringify(s));
  check('set as an archive record: the photograph in black and white, credited, as tall as the slip under it; the figure above the relations it numbers; no FIG. or NORTH UP', s.img && s.img.k === 'inat' && s.fig && s.fig.dithered && s.fig.h >= s.fig.w * 0.8 && s.fig.h >= Math.min(s.fig.body, s.fig.w * 1.2) - 2 && /iNaturalist/.test(s.fig.cap) && s.rel[0] === '01 The corner shop' && s.fig2 && s.noFig && s.chartFirst, JSON.stringify({ img: s.img, fig: s.fig, rel: s.rel, noFig: s.noFig, chartFirst: s.chartFirst }));
  const story = await page.evaluate(() => ({ groups: [...document.querySelectorAll('#s-slip .sl-rel li[data-g]')].map(li => li.dataset.g), harm: [...document.querySelectorAll('#s-slip .sl-rel li.harm small')].map(x => x.textContent), nums: [...document.querySelectorAll('#s-slip .sl-fig2 svg text')].map(t => t.textContent), dashed: !!document.querySelector('#s-slip .sl-fig2 svg path[stroke-dasharray]') }));
  check('the relations tell the story: what harms it first, in plain words; every point numbered in FIG. 2', /^HARM · 1/.test(story.groups[0]) && /^(sells|leaves|lights|washes|sprays) /.test(story.harm[0]) && story.nums.join(',') === '1,2' && story.dashed, JSON.stringify(story));
  const link = await qrOf(page, '#s-slip .sl-qr');
  check('the slip carries the whole signal in its code, linked to the live site', !!link && link.startsWith('https://novel.global/#x='), String(link).slice(0, 80));
  await shot(page, '21-signal.png');
  await tap(page, '#r-back'); await sleep(600);
  check('back from the signal returns to its card', await face(page) === 'front');
  await page.evaluate(() => window.__da.closeRecord()); await page.evaluate(() => window.__da.setView(3)); await sleep(500);
  const top = await page.evaluate(() => { const r = document.querySelector('#sec-board .sig-row'); return { code: r.querySelector('.code').textContent, ex: r.classList.contains('ex'), count: document.querySelector('#sec-board .lab').textContent }; });
  check('the board shows it first, above the examples', top.code === s.code && !top.ex && +String(top.count).replace(/\D/g, '') === 2, JSON.stringify(top));
  const ctx2 = await newCtx(); await wire(ctx2); const p2 = await ctx2.newPage(); watch(p2, 'wish-recv');
  /* the receipt's code opens on novel.global, in DESIGN PRINT's own window, never the bare studio */
  await p2.goto(link); let f2 = null; for (let i = 0; i < 80 && !f2; i++) { f2 = p2.frames().find(f => /\/studio\?from=aura&only=print/.test(f.url())) || null; if (!f2) await sleep(250); }
  check('a receipt\'s code (#x=…) opens in DESIGN PRINT on the home, not the bare studio', !!f2 && new URL(p2.url()).pathname === '/', p2.url().slice(0, 60)); f2 = f2 || p2.mainFrame();
  await ready(f2); await sleep(2200);
  const rv = await f2.evaluate(code => { const da = window.__da; const s = da.S.signals.find(x => x.code === code); const img = document.querySelector('#s-slip .sl-img'); return { have: !!s, recv: s && s.recv, mode: da.S.mode, face: da.face(), lines: s && s.lines.h, note: s && s.note, threat: s && s.threat, img: s && s.img && s.img.k, shown: !!img && /^data:image\/png/.test(img.src) }; }, s.code);
  check('the link opens the signal on another device, received, with its statement, its photograph and its note', rv.have && rv.recv && rv.mode === 'ping' && rv.face === 'signal' && rv.lines === s.lines.h && rv.note === NOTE && rv.threat === ST && rv.img === 'inat' && rv.shown, JSON.stringify(rv));
  await ctx2.close();
  await ctx.close();
} catch (e) { results.push(`FAIL  section wish: ${e.message.split('\n')[0]}`); }

// ───────── outputs: a slip, a mesh message, a pager line, two images, raw bytes ─────────
if (run('outputs')) try {
  const ctx = await newCtx({ acceptDownloads: true }); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://oan.test' }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'outputs');
  await page.addInitScript(() => { window.print = () => { window.__printed = (window.__printed || 0) + 1; }; });
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  await openNear(page);
  const ks = await page.evaluate(() => [...window.__da.strings.nodes.values()].filter(n => n.t === 'biz').slice(0, 2).map(n => n.key));
  await tieNodes(page, ks);
  const cn = await page.evaluate(() => { const c = window.__da.strings.list()[0]; return c ? c.name : ''; });
  check('a constellation, once more than the life alone, is named for what it holds: the place, the life, its shape', /^The \S+ \S+ (Tie|Line|Kite|Crown|Net|Web)$/.test(cn), cn);
  await page.evaluate(() => { const da = window.__da; da.toWish(da.S.byId.get(da.S.sel)); }); await sleep(800); await fillAndIssue(page);
  const code = await page.evaluate(() => window.__da.S.signals[0].code);
  await tap(page, '#s-out [data-out="mesh"]'); await sleep(400);
  const mesh = await page.evaluate(() => document.querySelector('#s-text').textContent); const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('MESH: 200 bytes at most, the code first, the four lines without their letters, copied', Buffer.byteLength(mesh) <= 200 && mesh.startsWith(code) && clip.replace(/\r\n/g, '\n') === mesh && /\nA line for w\n/.test(mesh) && /\nA line for h$/.test(mesh) && !/\n[WISH] /.test(mesh), `${Buffer.byteLength(mesh)} B`);
  await tap(page, '#s-out [data-out="pager"]'); await sleep(300);
  const pager = await page.evaluate(() => document.querySelector('#s-text').textContent);
  check('PAGER: 80 plain characters at most', pager.length <= 80 && /^[\x20-\x7E]+$/.test(pager) && pager.startsWith(code), pager);
  const dl = async sel => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), page.click(sel)]); const f = `${SHOTS}/${d.suggestedFilename()}`; await d.saveAs(f); return f; };
  const bits = await dl('#s-out [data-out="bits"]'); const bm = await sharp(bits).metadata(); const braw = await sharp(bits).greyscale().raw().toBuffer();
  const bset = new Set(braw); check('1-BIT: 384 dots wide, black and white only', bm.width === 384 && bset.size <= 2, `${bm.width}×${bm.height} · ${[...bset].join(',')}`);
  let dark = 0; for (let y = 60; y < 340; y++) for (let x = 0; x < 384; x++) if (braw[y * 384 + x] < 128) dark++; const share = dark / (280 * 384);
  check('1-BIT: the photograph dithered at the head of the slip, half of it', share > 0.08 && share < 0.92 && bm.height > 384 * 0.8 * 2, `${(share * 100).toFixed(0)}% ink · ${bm.height} rows`);
  const gb = await dl('#s-out [data-out="gb"]'); const gm = await sharp(gb).metadata(); const graw = await sharp(gb).greyscale().raw().toBuffer();
  const gset = new Set(graw); check('GB: 160 pixels wide, four greys', gm.width === 160 && gset.size <= 4, `${gm.width}×${gm.height} · ${[...gset].join(',')}`);
  const bin = fs.readFileSync(await dl('#s-out [data-out="escpos"]'));
  const hasQR = bin.includes(Buffer.from([0x1D, 0x28, 0x6B])); check('ESC/POS: initialise, the slip, a QR code, a cut', bin[0] === 0x1B && bin[1] === 0x40 && hasQR && bin.slice(-4).equals(Buffer.from([0x1D, 0x56, 0x42, 0x00])) && bin.includes(Buffer.from(code)), `${bin.length} bytes`);
  check('ESC/POS: the photograph as raster lines, 48 bytes a row', bin.includes(Buffer.from([0x1D, 0x76, 0x30, 0x00, 48, 0])) && bin.length > 48 * 300, `${bin.length} bytes`);
  const refs = await page.evaluate(() => [...document.querySelectorAll('#s-out .out-w')].map(w => ({ k: w.querySelector('[data-out]').dataset.out, icon: !!w.querySelector('.out svg use'), ref: (w.querySelector('a.out-ref') || {}).href || '' })));
  check('each machine is drawn as itself and links to what it is, the browser 58 mm print among them', refs.length === 7 && refs.some(r => r.k === 'print') && refs.every(r => r.icon && /^https:\/\//.test(r.ref)) && refs.some(r => /Game_Boy_Printer/.test(r.ref)) && refs.some(r => /meshtastic/.test(r.ref)) && refs.some(r => /escpos/.test(r.ref)), JSON.stringify(refs));
  await tap(page, '#s-out [data-out="link"]'); await sleep(400);
  check('LINK: the whole signal in a link', /#x=[A-Za-z0-9_-]{40,}/.test(await page.evaluate(() => document.querySelector('#s-text').textContent)));
  await tap(page, '#s-out [data-out="print"]'); await page.waitForFunction(() => window.__printed >= 1, null, { timeout: 15000 });
  const pg = await page.evaluate(() => ({ size: (document.querySelector('#page-size') || {}).textContent, text: (window.__lastSlip || {}).text || '' }));
  check('PRINT: a strip 58 mm wide with the code and the four lines', /size:58mm \d+mm/.test(pg.size) && pg.text.includes(code), JSON.stringify(pg).slice(0, 160));
  /* two styles: the paper slip as it was, and the terminal, chosen with > beside PIN: the hero, the code, the name, the lines */
  const t0 = await page.evaluate(async () => { const da = window.__da; const s = da.S.signals[0]; const acts = [...document.querySelectorAll('#s-acts [data-sa]')].map(x => x.dataset.sa);
    return { tty: da.isTty(), acts, cls: document.querySelector('#s-slip').classList.contains('tty'), hero: getComputedStyle(document.querySelector('#s-slip .sl-hero')).display, text: da.slipText(s, 32).split('\n'), btn: document.querySelector('#s-acts [data-sa="style"]').textContent }; });
  check('the paper slip stays as it was until > is chosen, beside PIN', !t0.tty && !t0.cls && t0.hero === 'none' && t0.text[0] === t0.text[0].toUpperCase() && !/^DIRECT|^DA-/.test(t0.text[0]) && t0.text.some(l => /DA-\w{4}/.test(l)) && !t0.text.some(l => /^(CODE|SITE|ISSUED)\b/.test(l)) && t0.text.some(l => /SOVEREIGNTY HAS NEVER BEEN CEDED/.test(l)) && t0.btn === '>' && t0.acts.indexOf('style') === t0.acts.indexOf('pin') + 1, JSON.stringify(t0));
  await tap(page, '#s-acts [data-sa="style"]'); await sleep(1500);
  const t1 = await page.evaluate(async () => { const da = window.__da; const s = da.S.signals[0]; const b58 = await da.escpos(s, '58'); const str = new TextDecoder('latin1').decode(b58); const btn = document.querySelector('#s-acts [data-sa="style"]'); const q = sel => document.querySelector('#s-slip ' + sel); const shown = sel => !!q(sel) && getComputedStyle(q(sel)).display !== 'none';
    const hero = q('.sl-hero').getBoundingClientRect(); const slip = document.querySelector('#s-slip').getBoundingClientRect(); const hi = q('.sl-hi');
    return { tty: da.isTty(), kept: JSON.parse(localStorage.getItem('da.prefs')).slip, pressed: btn.getAttribute('aria-pressed'), btnFont: getComputedStyle(btn).fontFamily, slipFont: getComputedStyle(q('.sl-code')).fontFamily, vt: document.fonts.check('16px VT323'),
      hero: { w: Math.round(hero.width), h: Math.round(hero.height), full: Math.abs(hero.width - slip.width) < 2, img: /^data:image\/png/.test(hi.src || ''), art: q('.sl-hero').classList.contains('art') },
      hidden: ['.sl-threat', '.sl-rel', '.sl-fig'].filter(x => q(x)).every(x => !shown(x)), meta: q('.sl-meta').innerText.trim(), lines: document.querySelectorAll('#s-slip .sl-wish li').length, bg: getComputedStyle(document.querySelector('#s-slip')).backgroundImage,
      text: da.slipText(s, 32).split('\n'), rel: /RELATIONS|SITE/.test(str), rev: b58.some((v, i) => v === 0x1D && b58[i + 1] === 0x42 && b58[i + 2] === 1), rasterFirst: b58.findIndex((v, i) => v === 0x1D && b58[i + 1] === 0x76) < str.indexOf(s.code), cut: [...b58.slice(-4)].join() === '29,86,66,0', code58: str.includes(s.code) }; });
  check('the terminal: > on, in VT323; the slip in VT323 on plain paper', t1.tty && t1.kept === 'tty' && t1.pressed === 'true' && /VT323/.test(t1.btnFont) && /VT323/.test(t1.slipFont) && t1.vt && t1.bg === 'none', JSON.stringify(t1));
  check('the terminal is the most minimal: the life as a hero, square, the width of the slip; its code, name and lines; nothing more', t1.hero.full && Math.abs(t1.hero.w - t1.hero.h) < 2 && (t1.hero.img || t1.hero.art) && t1.hidden && t1.lines === 4 && /^DA-\w{4}$/.test(t1.meta) && !t1.text[0].startsWith('DA-') && t1.text.some(l => /^DA-\w{4} \. \d\d\.\d\d\.\d\d/.test(l)) && t1.text.filter(l => l.startsWith('> ')).length === 4 && !t1.text.some(l => /SITE|WINDOW|RELATIONS/.test(l)), JSON.stringify({ hero: t1.hero, hidden: t1.hidden, meta: t1.meta, lines: t1.lines, text: t1.text }));
  check('the same at the printer: the hero first, then the code, the name, the lines; no bar, no relations', t1.rasterFirst && !t1.rev && !t1.rel && t1.cut && t1.code58, JSON.stringify({ rasterFirst: t1.rasterFirst, rev: t1.rev, rel: t1.rel }));
  const tb = await dl('#s-out [data-out="bits"]'); const tm = await sharp(tb).metadata(); const traw = await sharp(tb).greyscale().raw().toBuffer();
  let heroInk = 0; for (let y = 0; y < 384; y++) for (let x = 0; x < 384; x++) if (traw[y * 384 + x] < 128) heroInk++; const hs = heroInk / (384 * 384);
  check('1-BIT as the terminal: 384 dots, two inks, the hero square across its head', tm.width === 384 && new Set(traw).size <= 2 && hs > 0.05 && hs < 0.95 && tm.height > 384 + 200, `${tm.width}×${tm.height} · hero ${(hs * 100).toFixed(0)}% ink`);
  await tap(page, '#s-acts [data-sa="style"]'); await sleep(700);
  const t2 = await page.evaluate(() => ({ tty: window.__da.isTty(), cls: document.querySelector('#s-slip').classList.contains('tty'), font: getComputedStyle(document.querySelector('#s-slip .sl-code')).fontFamily }));
  check('and back to the paper slip, in its own type', !t2.tty && !t2.cls && /IBM Plex Mono/.test(t2.font), JSON.stringify(t2));
  await page.emulateMedia({ media: 'print' }); const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true }); await page.emulateMedia({ media: 'screen' }); fs.writeFileSync(`${SHOTS}/slip.pdf`, pdf);
  const pages = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length; const box = (pdf.toString('latin1').match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/) || []).slice(1).map(Number);
  check('the slip prints as one strip, 58 mm wide', pages === 1 && Math.abs(box[0] - 164.4) < 3, `${pages} page · ${box.join('×')} pt`);
  await page.evaluate(() => window.__da.printBlank()); await page.waitForFunction(() => window.__printed >= 2, null, { timeout: 15000 });
  check('a blank slip prints for filling in by hand', await page.evaluate(() => /DA-____/.test(window.__lastSlip.text)));
  const csv = fs.readFileSync(await (async () => { await page.evaluate(() => { window.__da.closeRecord(); window.__da.setView(3); }); await sleep(500); return dl('#sec-tools [data-doc="signals"]'); })(), 'utf8');
  check('the signals download as a table', csv.split('\n').length === 3 && csv.startsWith('code,issued') && csv.includes(code), `${csv.split('\n').length} rows`);
  await ctx.close();
} catch (e) { results.push(`FAIL  section outputs: ${e.message.split('\n')[0]}`); }

// ───────── the board: examples, remix, receiving, removing ─────────
if (run('board')) try {
  const ctx = await newCtx(); await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'https://oan.test' }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'board');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  await tab(page, 3); await sleep(400);
  await page.click('#sec-board [data-sig="ex:DA-0RNG"]'); await sleep(2200);
  const ex = await page.evaluate(() => { const da = window.__da; const c = da.map.getCenter(); const s = da.S.signals.find(x => x.code === 'DA-0RNG'); return { mode: da.S.mode, sel: da.S.sel, face: da.face(), no: document.querySelector('#r-no').textContent, near: Math.hypot(c.lat - s.pin.lat, c.lng - s.pin.lng) < 0.01, knots: document.querySelectorAll('#s-slip .sl-knots li').length, live: [...da.strings.nodes.keys()].filter(k => k.startsWith('s:DA-0RNG:')).length, marks: da.life.items.filter(i => i.o.code === 'DA-0RNG').length, acts: [...document.querySelectorAll('#s-acts [data-sa]')].map(b => b.dataset.sa).join(' ') }; });
  check('an example opens as one cell, open and live, its slip turned up, marked EX and not removable', ex.mode === 'ping' && ex.sel === 'sp:DA-0RNG' && ex.face === 'signal' && /EX/.test(ex.no) && ex.near && ex.knots === 3 && ex.live === 3 && ex.marks === 1 && ex.acts === 'remix pin style conn', JSON.stringify(ex));
  await settle(page); await clickNode(page, 's:DA-0RNG:a');
  const lk = await page.evaluate(() => ({ peeked: window.__da.strings.peeked, card: !document.querySelector('#peek').hidden }));
  check('its knots can be looked at, like any other', lk.peeked === 's:DA-0RNG:a' && lk.card, JSON.stringify(lk));
  await shot(page, '30-example.png');
  await tap(page, '#s-acts [data-sa="remix"]'); await sleep(1800);
  const rm = await page.evaluate(() => { const da = window.__da; return { sel: da.S.sel, face: da.face(), lines: ['w', 'i', 's', 'h'].map(k => document.querySelector('#w-' + k).value), fig: da.strings.fig.e.length }; });
  check('REMIX opens the slip on the same life with its lines and its figure', rm.sel === 'sp:DA-0RNG' && rm.face === 'wish' && rm.lines.every(Boolean) && rm.fig === 3, JSON.stringify(rm));
  await page.evaluate(() => { window.__da.closeRecord(); window.__da.setView(3); }); await sleep(400);
  await tap(page, '#rx-open'); await page.fill('#rx-t', 'DA-TST1 BOGONG MOTH\n-37.7700,144.9600\nW Moths fell 99.5% in three years\nI Dark streets\nS Dark is a habitat.\nH Lights off at close'); await tap(page, '#rx button[type="submit"]'); await sleep(1500);
  const rx = await page.evaluate(() => { const da = window.__da; const s = da.S.signals.find(x => x.code === 'DA-TST1'); return { have: !!s, recv: s && s.recv, mode: da.S.mode, h: s && s.lines.h }; });
  check('RECEIVE takes a mesh message pasted in', rx.have && rx.recv && rx.mode === 'ping' && rx.h === 'Lights off at close', JSON.stringify(rx));
  await page.evaluate(() => window.__da.receive('DA-TST2 GREY-HEADED FLYING-FOX\n-37.7800,144.9500\nCamps cook above 42 degrees\nShade before the heat\nWater is a habitat\nHose the trees at noon')); await sleep(900);
  const rx2 = await page.evaluate(() => { const s = window.__da.S.signals.find(x => x.code === 'DA-TST2'); return s && s.lines; });
  check('and one without letters, line by line', rx2 && rx2.w === 'Camps cook above 42 degrees' && rx2.h === 'Hose the trees at noon', JSON.stringify(rx2));
  await page.evaluate(() => { window.__da.closeRecord(); window.__da.setView(3); }); await sleep(400);
  await tap(page, '#rx-open'); await page.fill('#rx-t', ' da-0rng '); await tap(page, '#rx button[type="submit"]'); await sleep(1200);
  const rc = await page.evaluate(() => ({ code: window.__da.S.issued && window.__da.S.issued.code, face: window.__da.face(), mode: window.__da.S.mode }));
  await page.evaluate(() => window.__da.receive('DA-ZZZZ')); await sleep(600);
  const nf = await page.evaluate(() => document.querySelector('#toast').textContent);
  check('RECEIVE takes the code printed on a slip, as it is typed, and says when there is none', rc.code === 'DA-0RNG' && rc.face === 'signal' && rc.mode === 'ping' && /DA-ZZZZ · NOT FOUND/.test(nf), JSON.stringify({ rc, nf }));
  const n0 = await page.evaluate(() => window.__da.S.signals.length);
  const packed = await page.evaluate(() => window.__da.linkOf(window.__da.S.signals.find(x => x.code === 'DA-0RNG')) || '#x=' + window.__da.packSignal(window.__da.S.signals.find(x => x.code === 'DA-0RNG')));
  await page.evaluate(t => window.__da.receive(t), packed); await sleep(900);
  check('a signal already here opens, and is not added twice', await page.evaluate(n => window.__da.S.signals.length === n && window.__da.S.signals.find(x => x.key === window.__da.S.sig).code === 'DA-0RNG', n0));
  await page.evaluate(() => window.__da.receive('hello')); await sleep(300);
  check('anything else is turned away', await page.evaluate(() => document.querySelector('#toast').textContent) === 'NOT A SIGNAL');
  await page.evaluate(() => { const s = window.__da.S.signals.find(x => x.code === 'DA-TST1'); window.__da.openSignal(s.key); }); await sleep(800);
  await tap(page, '#s-acts [data-sa="remove"]'); await sleep(700);
  check('REMOVE takes a received signal off the board', await page.evaluate(() => !window.__da.S.signals.some(x => x.code === 'DA-TST1')));
  await page.evaluate(() => window.__da.closeRecord()); await sleep(400);
  await page.evaluate(() => window.__da.openSignal('ex:DA-0RNG')); await sleep(2200);
  const exp = await page.evaluate(async () => { const da = window.__da; const s = da.S.signals.find(x => x.code === 'DA-0RNG'); const img = document.querySelector('#s-slip .sl-fig .sl-img'); const b = await da.escpos(s, '58');
    return { img: !!img && /^data:image\/png/.test(img.src || ''), cap: (document.querySelector('#s-slip .sl-cap') || {}).textContent || '', head: (document.querySelector('#s-slip .sl-life b') || {}).textContent, code: (document.querySelector('#s-slip .sl-meta .sl-code') || {}).textContent, raster: b.some((v, i) => v === 0x1D && b[i + 1] === 0x76) }; });
  check('the example prints with the life as the heading and the code among the details', exp.head === 'SUMATRAN ORANGUTAN' && exp.code === 'DA-0RNG', JSON.stringify(exp));
  await ctx.close();
} catch (e) { results.push(`FAIL  section board: ${e.message.split('\n')[0]}`); }

// ───────── one board: the W.I.S.H. board in BLUEPAPER and the RESEARCH BOARD keep the same boards; the W.I.S.H. device on both (ONLY=oneboard) ─────────
if (run('oneboard')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'oneboard');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  const put = await page.evaluate(async () => { const da = window.__da; const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30);
    const id = await da.addToBoard(c.toDataURL('image/png'), 'art', 120); await new Promise(r => setTimeout(r, 600)); return { id, board: da.boardId() }; });
  const rb = await ctx.newPage(); watch(rb, 'oneboard-rb'); await rb.goto('https://oan.test/research.html?in=1'); await rb.waitForFunction(() => window.__rb && window.__rb.cv); await sleep(1500);
  const seen = await rb.evaluate(id => ({ at: window.__rb.at(), has: window.__rb.cv.getObjects().some(o => o.daId === id && o.daKind === 'art') }), put.id);
  check('art put on the board in BLUEPAPER is on the RESEARCH BOARD, the same board open on both', seen.has && seen.at === put.board, JSON.stringify({ put, seen }));
  await rb.click('[data-t="wish"]'); await sleep(200); await rb.fill('#wsh [name="for"]', 'Shade for the street'); await rb.fill('#wsh [name="w"]', 'The footpath is hot by noon'); await rb.fill('#wsh [name="i"]', 'A tree at every corner');
  await rb.click('[data-t="wish"]'); await sleep(200); await rb.click('[data-t="wish"]'); await sleep(200);
  const kept = await rb.evaluate(() => ({ w: document.querySelector('#wsh [name="w"]').value, shared: JSON.parse(localStorage.getItem('da.wish.v1') || '{}').i }));
  await rb.fill('#wsh [name="s"]', 'A planting day'); await rb.fill('#wsh [name="h"]', 'Bring a spade at nine'); await rb.click('#wsh .go'); await sleep(700);
  const poem = await rb.evaluate(() => { const os = window.__rb.cv.getObjects(); const ns = os.filter(o => o.daKind === 'note' && /hot by noon|tree at every|planting day|spade at nine/.test(o.text)); const ids = new Set(ns.map(o => o.daId));
    return { notes: ns.length, links: os.filter(o => o.daKind === 'link' && ids.has(o.daFrom) && ids.has(o.daTo)).length, head: os.some(o => o.daKind === 'sect' && o.text === 'SHADE FOR THE STREET'), shut: document.querySelector('#wsh').hidden, cleared: !JSON.parse(localStorage.getItem('da.wish.v1') || '{}').w }; });
  check('the W.I.S.H. device on the RESEARCH BOARD keeps its words when shut, the same words as BLUEPAPER\'s; MAKE lays the poem, its lines joined in order', kept.w === 'The footpath is hot by noon' && kept.shared === 'A tree at every corner' && poem.notes === 4 && poem.links === 3 && poem.head && poem.shut && poem.cleared, JSON.stringify({ kept, poem }));
  await sleep(800); await page.reload(); await ready(page); await sleep(800);
  const back = await page.evaluate(() => { const os = (window.__da.boardJSON() || {}).objects || []; return { notes: os.filter(o => o.type === 'note').length, tpl: os.some(o => o.daTpl) }; });
  check('and the poem is on the board in BLUEPAPER, which keeps its W.I.S.H. squares as its own ground, never in the board', back.notes >= 5 && !back.tpl, JSON.stringify(back));
  await rb.click('[data-t="blue"]'); await rb.reload(); await rb.waitForFunction(() => window.__rb && window.__rb.cv); await sleep(400);
  const blue = await rb.evaluate(() => ({ on: document.documentElement.classList.contains('blue'), key: document.querySelector('[data-t="blue"]').getAttribute('aria-pressed'), hero: getComputedStyle(document.querySelector('[data-t="wish"]')).backgroundColor }));
  await rb.screenshot({ path: path.join(SHOTS, 'oneboard-blue.png') });
  await rb.setViewportSize({ width: 390, height: 780 }); await rb.click('[data-t="wish"]'); await sleep(300); await rb.screenshot({ path: path.join(SHOTS, 'oneboard-phone-wish.png') }); await rb.click('[data-t="wish"]');
  check('BLUE puts the RESEARCH BOARD on blueprint, kept for next time; W.I.S.H. is the hero key', blue.on && blue.key === 'true' && blue.hero === 'rgb(217, 242, 74)', JSON.stringify(blue));
  await ctx.close();
} catch (e) { results.push(`FAIL  section oneboard: ${e.message.split('\n')[0]}`); }

// ───────── one library of songs: the radio's, BLUEPAPER's SOUND desk and the old deck under the home page, each song in one album (ONLY=onesound) ─────────
/* the buoy's song and an album: one music at a time */
if (run('onesound')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'buoy');
  await page.addInitScript(() => { window.__n = 0; const P = BaseAudioContext.prototype, o = P.createOscillator; P.createOscillator = function () { window.__n++; return o.call(this); }; });
  await page.goto('https://oan.test/'); await page.waitForSelector('.rd-nino', { state: 'attached' }); await sleep(1200);
  const count = async () => { await page.evaluate(() => { window.__n = 0; }); await sleep(4500); return page.evaluate(() => window.__n); };
  await page.mouse.click(5, 5); await page.evaluate(() => { document.querySelector('.sk-radio').scrollIntoView(); document.querySelector('.rd-nino').click(); const m = document.querySelector('.rd-mute'); if (m.getAttribute('aria-pressed') !== 'true') m.click(); }); await sleep(600);
  const alone = await count(); await page.evaluate(() => { const n = 8000 * 30, b = new DataView(new ArrayBuffer(44 + n)), t = (o, x) => [...x].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0))); t(0, 'RIFF'); b.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true); b.setUint32(24, 8000, true); b.setUint32(28, 8000, true); b.setUint16(32, 1, true); b.setUint16(34, 8, true); t(36, 'data'); b.setUint32(40, n, true); for (let i = 0; i < n; i++) b.setUint8(44 + i, 128); return window.NGAWAY.play(new Blob([b.buffer], { type: 'audio/wav' }), { id: 'x', title: 'X' }); });
  await sleep(400); const on = await page.evaluate(() => window.NGAWAY.on()), under = await count(); await page.evaluate(() => window.NGAWAY.stop()); await sleep(300); const after = await count();
  check('the buoy\'s song waits while an album plays, and comes back after it', on && alone > 0 && under === 0 && after > 0, JSON.stringify({ on, alone, under, after })); await ctx.close();
} catch (e) { results.push(`FAIL  section onesound, the buoy: ${e.message.split('\n')[0]}`); }
if (run('onesound')) try {
  const tracks = fs.readFileSync(path.join(ROOT, 'src/app/68-tracks.js'), 'utf8');
  check('no player is left for buttons nothing draws (data-dsong)', !/data-dsong/.test(tracks));
  const ctx = await newCtx(); await wire(ctx); const row = (a, b) => (a + '.'.repeat(32)).slice(0, 32) + (b ? '' : '');
  const radioRec = 'v101' + [row('3...'), row('.'), row('.'), row('.')].join('-'), radioOnly = 'v101' + [row('..5.'), row('.'), row('.'), row('.')].join('-'), desk = 'v120' + [row('1.2.'), row('.'), row('7'), row('.')].join('-');
  await ctx.addInitScript(([a, b, c]) => { if (localStorage.getItem('da.snd.seeded')) return; localStorage.setItem('da.snd.seeded', '1');
    localStorage.setItem('da.loops.v1', JSON.stringify([{ id: 'L1', at: Date.now(), rec: { s: 3, type: 'audio/webm' }, where: { place: 'Creek', lat: -37.8, lng: 144.9, r: 300 }, layers: {} }]));
    localStorage.setItem('da.aura.songs', JSON.stringify([{ code: a, at: 3, lab: [{}, {}, {}, {}], from: 'radio', rec: 'L1', name: 'Creek' }, { code: b, at: 2, lab: [{}, {}, {}, {}], name: 'Lane' }, { code: c, at: 1, name: 'Desk' }]));
    const st = []; for (let i = 0; i < 16; i++) st.push(i === 2 ? { d: 4, id: 'n1', t: 'Wattle' } : null);
    localStorage.setItem('da.base.songs', JSON.stringify([{ at: 5, song: { bpm: 80, scale: 'pelog', tracks: [{ steps: st }, { steps: [] }, { steps: [] }, { steps: [] }] } }])); }, [radioRec, radioOnly, desk]);
  const page = await ctx.newPage(); watch(page, 'onesound');
  await page.goto('https://oan.test/?base'); await page.waitForSelector('#o-radio'); await sleep(400);
  await page.goto('https://oan.test/'); await page.waitForFunction(() => window.AURA && window.NGAWAY && window.NGAWAY.lib); await sleep(800);
  const lib = await page.evaluate(() => window.NGAWAY.lib.albums().filter(a => a.v !== 'nf').map(a => ({ n: a.n, t: a.tracks.map(t => t.n) })));
  const all = lib.flatMap(a => a.t), radio = lib.find(a => a.n === 'DIRECT ACTION RADIO') || { t: [] }, blue = lib.find(a => a.n === 'BLUEPAPER') || { t: [] };
  check('the albums carry the card names: DIRECT ACTION RADIO has the radio\'s songs, its recording once; BLUEPAPER has the desk\'s and the old deck\'s; no song twice',
    radio.t.join() === 'CREEK,LANE' && blue.t.includes('DESK') && blue.t.includes('WATTLE') && all.length === new Set(all).size && !lib.some(a => /^(RADIO|W\.I\.S\.H\.)$/.test(a.n)), JSON.stringify(lib));
  /* one music at a time, and none left behind: the page's one player and the desk, as pressed */
  const kc = desk; await page.evaluate(() => { window.__au = []; const P0 = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { if (!window.__au.includes(this)) window.__au.push(this); return P0.call(this); }; });
  await page.mouse.click(5, 5); await sleep(300);
  const nf = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), L = window.NGAWAY.lib; await L.ready(); const seen = {}, note = e => { if (e.target.tagName === 'AUDIO') seen[e.target.src] = 1; }; document.addEventListener('error', note, true); document.addEventListener('loadstart', note, true); L.play('nf', 0); for (let i = 0; i < 80; i++) { await w(100); if (!window.NGAWAY.state().has && !L.now().wait && Object.keys(seen).length > 1) break; } return { tried: Object.keys(seen).length, n: L.album('nf').tracks.length, st: window.NGAWAY.state(), now: L.now() }; });
  check('an album with no signal: the next track is tried, and with none to be had it stops where it was asked, never held on a silent one', nf.tried > 1 && !nf.st.has && !nf.now.held && !nf.now.live && nf.now.i === 0, JSON.stringify(nf));
  const gone = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), L = window.NGAWAY.lib, i = L.album('wish').tracks.findIndex(t => t.n === 'DESK'); L.play('nf', i - 1); await w(20); const nf = document.querySelector('audio').src; L.play('wish', i); await w(20); const wait = L.now().wait, other = /inaturalist/.test(document.querySelector('audio').src) && document.querySelector('audio').src !== nf; window.NGAWAY.stop(); const f = await window.AURA.songFile(L.album('wish').tracks[i].code); window.__f = f; await w(1500); const again = await Promise.race([window.AURA.songFile(L.album('wish').tracks[i].code), w(300)]) === f; return { wait, other, again, on: window.NGAWAY.on(), has: window.NGAWAY.state().has }; });
  check('an album picked while another plays starts its own track, not the other\'s next; a song stopped while it is still being made never starts by itself later; once made it is kept, so a second press sounds at once', gone.wait && gone.again && !gone.other && !gone.on && !gone.has, JSON.stringify(gone));
  const one = await page.evaluate(async code => { const w = ms => new Promise(r => setTimeout(r, ms)), A = window.AURA, N = window.NGAWAY, o = {}; A.play([code]); await w(300); await N.play(window.__f, { id: 'rec:Z', title: 'Z' }); await w(300); o.tape = [N.on(), !!A.playing()];
    A.play([code]); await w(300); o.desk = [N.on(), !!A.playing()]; A.hush();
    await new Promise(r => { const q = indexedDB.open('novelglobal-kept', 1); q.onupgradeneeded = () => q.result.createObjectStore('kv'); q.onsuccess = () => { const t = q.result.transaction('kv', 'readwrite'); t.objectStore('kv').put(window.__f, 'rec:L1'); t.oncomplete = r; }; });
    A.wake(); document.documentElement.classList.add('hm-away'); A.go('globe'); A.desk(); await w(700); await N.play(window.__f, { id: 'rec:Z', title: 'Z' }); window.__au.length = 0; const k = document.querySelector('[data-kr="L1"]'); k.click(); k.click(); await w(700); o.rec = [N.on(), window.__au.filter(a => !a.paused).length]; A.hush(); N.stop(); return o; }, kc);
  check('one music at a time: a tape started stops the desk\'s song, the desk\'s song rests the tape, a recording pressed twice sounds once and alone', one.tape.join() === 'true,false' && one.desk.join() === 'false,true' && one.rec.join() === 'false,1', JSON.stringify(one));
  const rs = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)), hid = h => { Object.defineProperty(document, 'hidden', { get: () => h, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }, o = {}, ac = window.NG.ac();
    const row = document.querySelector('.sd-pl button'); o.row = row ? row.getBoundingClientRect().height : 0; window.AURA.stop(); window.AURA.sleep(); window.AURA.wake(); await w(100); o.on = window.__auraHum; hid(true); o.locked = window.__auraHum; hid(false); o.back = window.__auraHum;
    document.querySelector('#sd-drone').click(); for (let i = 0; i < 30 && ac.state === 'running'; i++) await w(500); o.rest = ac.state; const g = document.querySelector('.au-desk canvas').getContext('2d'); let n = 0; const c0 = g.clearRect; g.clearRect = function () { n++; return c0.apply(g, arguments); }; await w(400); o.drawn = n > 0; window.AURA.sleep(); await w(200); n = 0; await w(500); o.asleep = n; return o; });
  check('the phone locked: the drone goes quiet and comes back with the page; turned off, the sound engine sleeps; back at the home, the desk draws nothing; its tracks are tall enough to press',
    rs.on > 0 && rs.locked === 0 && rs.back > 0 && rs.rest === 'suspended' && rs.drawn && rs.asleep === 0 && rs.row >= 26, JSON.stringify(rs));
  await ctx.close();
} catch (e) { results.push(`FAIL  section onesound: ${e.message.split('\n')[0]}`); }

// ───────── what a finger lands on: 44 px keys, one line in the dock and in a date field, words dark enough, a tall picture in its own shape (ONLY=touch) ─────────
if (run('touch')) try {
  /* the square round a key's middle that presses it, or something in it */
  const hits = (pg, q) => pg.evaluate(q => q.map(s => { const e = document.querySelector(s); if (!e) return s + ' none'; const r = e.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, on = (x, y) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
    const run = (dx, dy) => { let a = 0, b = 0; while (a < 60 && on(cx - dx * (a + 1), cy - dy * (a + 1))) a++; while (b < 60 && on(cx + dx * (b + 1), cy + dy * (b + 1))) b++; return a + b + 1; }; const w = run(1, 0), h = run(0, 1); return Math.min(w, h) < 43 ? s + ' ' + w + 'x' + h : ''; }).filter(Boolean), q);
  const dim = (pg, q) => pg.evaluate(q => q.map(s => { const e = document.querySelector(s); if (!e) return s + ' none'; const n = c => { const x = document.createElement('canvas').getContext('2d'); x.fillStyle = c; x.fillRect(0, 0, 1, 1); return [...x.getImageData(0, 0, 1, 1).data]; }; let b = e, bg = [0, 0, 0, 0]; while (b && bg[3] < 250) { bg = n(getComputedStyle(b).backgroundColor); b = b.parentElement; }
    const c = document.createElement('canvas').getContext('2d'); c.fillStyle = `rgb(${bg[0]},${bg[1]},${bg[2]})`; c.fillRect(0, 0, 1, 1); c.fillStyle = getComputedStyle(e).color; c.fillRect(0, 0, 1, 1); const L = d => { const [r, g, b] = [0, 1, 2].map(i => { const v = d[i] / 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; }, x = L(c.getImageData(0, 0, 1, 1).data), y = L(bg), k = (Math.max(x, y) + .05) / (Math.min(x, y) + .05); return k < 4.5 ? s + ' ' + k.toFixed(2) : ''; }).filter(Boolean), q);
  for (const [w, h] of [[360, 640], [390, 844]]) {
    const ctx = await newCtx({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true }); await wire(ctx); const pg = await ctx.newPage(); watch(pg, 'touch-' + w); const bad = [];
    const go = async (u, q, words = []) => { await pg.goto('https://oan.test' + u, { waitUntil: 'load' }); await sleep(2000); for (const x of [...await hits(pg, q), ...await dim(pg, words)]) bad.push(u + ' ' + x); };
    await go('/', (await pg.goto('https://oan.test/'), await sleep(2000), await pg.evaluate(() => [...document.querySelectorAll('#hm-top nav button')].filter(b => b.offsetWidth).map(b => '#' + b.id))));
    await go('/paper', ['.pull']); await go('/islands', ['.bk', '.none a'], ['.none', '.live span']); await go('/art', ['#top a', '#keys button'], ['#top span, #top small, #top b']);
    const tall = await pg.evaluate(async () => { const c = document.createElement('canvas'), i = document.querySelector('.sl img'); c.width = 300; c.height = 3000; c.getContext('2d').fillRect(0, 0, 300, 3000); i.src = c.toDataURL(); await i.decode(); const r = i.getBoundingClientRect(); return [r.width / r.height, r.height <= innerHeight]; });
    await go('/pinetum', ['[data-n="find"]', '[data-n="near"]', '[data-n="new"]', '[data-n="key"]']); const st = await pg.evaluate(() => [...document.querySelectorAll('#nav button')].every(e => e.scrollWidth <= e.clientWidth + 1));
    await go('/farm', ['[data-n="find"]', '[data-n="near"]', '[data-n="day"]', '#rec', '[data-n="more"]']); const farm = await pg.evaluate(() => { const lines = b => { const r = document.createRange(); r.selectNodeContents(b.firstChild); return r.getClientRects().length; }, keys = [...document.querySelectorAll('#sw button')].filter(b => b.offsetWidth && lines(b) > 1).map(b => b.textContent);
      const bd = document.querySelector('#bd'), box = document.createElement('div'); document.querySelector('#lg').hidden = false; box.innerHTML = '<label class="fl">WHEN<input class="in" style="width:190px" type="datetime-local" value="2026-12-28T00:15"></label>'; bd.append(box); const i = box.querySelector('input'), cs = getComputedStyle(i), x = document.createElement('canvas').getContext('2d'); x.font = cs.font; return { keys, room: Math.round(i.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - x.measureText('28 Dec 2026 at 12:15 am').width) }; });
    check(`touch (${w}): the top keys, the paper's handle, back and the maps' keys are 44 px to press; the small words are 4.5:1 or more`, !bad.length, bad.join(' | '));
    check(`touch (${w}): the farm's three keys stay on one line, a phone's own date fits its field, the count of trees is whole, a very tall picture keeps its shape`, !farm.keys.length && farm.room >= 0 && st && Math.abs(tall[0] - .1) < .005 && tall[1], JSON.stringify({ farm, st, tall }));
    await ctx.close();
  }
} catch (e) { results.push(`FAIL  section touch: ${e.message.split('\n')[0]}`); }

// ───────── every page at a small phone, a phone, a tablet and a desk: nothing scrolls sideways, nothing runs off the edge (ONLY=sweep) ─────────
if (run('sweep')) try {
  const PAGES = ['/', '/studio?from=aura&only=radio', '/research.html?in=1', '/islands', '/island.html', '/kit.html', '/bench.html', '/archipelagos.html', '/play.html', '/cart.html', '/art.html', '/desk.html', '/x.html', '/c.html', '/note'];
  const SIZES = [[320, 640, 1], [390, 844, 1], [768, 1024, 1], [1280, 800, 0]], bad = [], small = [], links = new Set();
  for (const [w, h, touch] of SIZES) {
    const ctx = await newCtx({ viewport: { width: w, height: h }, isMobile: !!touch && w < 700, hasTouch: !!touch }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'sweep-' + w);
    for (const u of PAGES) {
      try { await page.goto('https://oan.test' + u, { waitUntil: 'load', timeout: 30000 }); } catch (e) { bad.push(`${w} ${u} load`); continue; }
      await sleep(1600);
      const r = await page.evaluate(() => { const W = innerWidth, out = [];
        const sx = Math.max(document.documentElement.scrollWidth, document.body ? document.body.scrollWidth : 0) - W;
        for (const el of document.querySelectorAll('body *')) { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || cs.position === 'fixed' && +cs.opacity === 0) continue;
          const b = el.getBoundingClientRect(); if (!b.width || !b.height) continue; let p = el.parentElement, clip = false; while (p && p !== document.body) { const ps = getComputedStyle(p); if (/(hidden|auto|scroll|clip)/.test(ps.overflowX + ps.overflow)) { clip = true; break; } p = p.parentElement; }
          if (!clip && b.right > -3000 && (b.right > W + 2 || b.left < -2) && b.width < W * 3) out.push((el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal != null ? el.className.baseVal : el.className).split(' ')[0]) + ' ' + Math.round(b.left) + '..' + Math.round(b.right)); }
        const tiny = W < 700 ? [...document.querySelectorAll('button, a[href], input, select, [role=button]')].filter(el => { const b = el.getBoundingClientRect(), cs = getComputedStyle(el); return b.width && b.height && cs.visibility !== 'hidden' && b.right > 0 && b.left < W && b.top < innerHeight * 3 && Math.min(b.width, b.height) < 20 && !el.closest('[hidden], [aria-hidden=true]'); }).map(el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + '.' + String(el.className).split(' ')[0]) + ' ' + Math.round(el.getBoundingClientRect().width) + 'x' + Math.round(el.getBoundingClientRect().height)) : [];
        return { sx, out: out.slice(0, 4), tiny: tiny.slice(0, 6), nt: tiny.length }; });
      if (w === 1280) for (const h of await page.evaluate(() => [...new Set([...document.querySelectorAll('a[href]')].map(a => a.href).filter(h => h.startsWith(location.origin) && !/^blob:|#$/.test(h)).map(h => h.split('#')[0]))])) links.add(h);
      if (r.nt) small.push(`${w} ${u} ${r.nt}: ${r.tiny.join(', ')}`);
      if (r.sx > 2) bad.push(`${w} ${u} sideways ${r.sx}px`); if (r.out.length) bad.push(`${w} ${u} off: ${r.out.join(', ')}`);
      if (u === '/' || u === '/research.html?in=1') await shot(page, `sweep-${w}-${u === '/' ? 'home' : 'research'}.png`);
    }
    await ctx.close();
  }
  check('every page, at 320, 390, 768 and 1280 wide: nothing scrolls sideways, nothing runs off the edge', !bad.length, bad.join(' | '));
  { const ctx = await newCtx(); await wire(ctx); const pg = await ctx.newPage(), dead = [];
    await pg.goto('https://oan.test/kit.html');
    for (const h of links) { const st = await pg.evaluate(u => fetch(u).then(r => r.status, () => 0), h); if (!st || st >= 400) dead.push(h.replace('https://oan.test', '') + ' ' + st); }
    check(`every link on those pages opens something (${links.size} links)`, !dead.length, dead.join(' | ')); await ctx.close(); }
  /* the radio left while it is still being told what lives here: the question goes no further; turned away, the browser does ask itself */
  { const ctx = await newCtx(); await wire(ctx); const pg = await ctx.newPage(), round = []; let turn = false, asked = 0;
    await ctx.route('https://api.inaturalist.org/**', r => { round.push(1); return r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"total_results":0,"results":[]}' }); });
    await ctx.route('**/api/inat/**', r => { asked++; if (turn) return r.fulfill({ status: 503, body: '' }); /* else no answer yet */ });
    for (let i = 0; i < 5; i++) { asked = 0; await pg.goto('https://oan.test/studio?from=aura&only=radio', { waitUntil: 'load' }); for (let k = 0; k < 100 && !asked; k++) await sleep(50); await sleep(100); await pg.goto('https://oan.test/research.html?in=1', { waitUntil: 'load' }); await sleep(200); }
    const left = round.length; turn = true; await pg.goto('https://oan.test/studio?from=aura&only=radio', { waitUntil: 'load' }); for (let k = 0; k < 100 && !round.length; k++) await sleep(50);
    check('the radio left half way asks iNaturalist nothing itself; turned away by novel.global, it does', asked && !left && round.length > 0, JSON.stringify({ asked, left, round: round.length })); await ctx.close(); }
  if (small.length) results.push('NOTE  keys under 20 px on a phone: ' + small.join(' | '));
} catch (e) { results.push(`FAIL  section sweep: ${e.message.split('\n')[0]}`); }

// ───────── access: the label as a small card that opens full screen (the label as it was kept); the opener's key to the islands; the islands as a live list (ONLY=access) ─────────
if (run('access')) try {
  const L0 = (await admin('settings')).label || '';
  await admin('settings', { label: JSON.stringify({ on: true, as: 'card', top: 'novel.global', line: 'Each printer is an island.', title: 'T', body: 'First words. More words.' }) });
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'access');
  await page.goto('https://oan.test/?label=1'); await page.waitForSelector('#lbm', { timeout: 15000 }); await sleep(1200);
  const mini = await page.evaluate(() => { const m = document.getElementById('lbm'); m.getAnimations().forEach(a => a.finish()); const r = m.getBoundingClientRect(); return { lb: !!document.getElementById('lb'), t: m.querySelector('.lbm-s').textContent, w: r.width, l: r.left, r: r.right, b: r.bottom, H: innerHeight, W: innerWidth }; });
  await shot(page, 'access-card.png');
  await page.click('#lbm .lbm-o'); await sleep(700);
  const full = await page.evaluate(() => { const l = document.getElementById('lb'), r = l && l.getBoundingClientRect(); return l ? { full: l.classList.contains('lb-full'), x: !!l.querySelector('.lb-cl'), w: r.width, W: innerWidth, h: r.height, H: innerHeight, mini: !!document.getElementById('lbm') } : null; });
  await shot(page, 'access-full.png');
  await page.click('#lb .lb-cl'); await sleep(900);
  const back = await page.evaluate(() => ({ lb: !!document.getElementById('lb'), mini: !!document.getElementById('lbm') }));
  await page.click('#lbm .lbm-x'); await sleep(500); const away = await page.evaluate(() => !document.getElementById('lbm'));
  check('the label as a card: one sentence on a small card inside the screen; a tap opens it over the full screen; closed, the card is back; × puts it away',
    mini && !mini.lb && mini.t === 'Each printer is an island.' && mini.w <= 300 && mini.l >= 15 && mini.r <= mini.W - 15 && mini.b <= mini.H - 15 && full && full.full && full.x && !full.mini && Math.abs(full.w - full.W) < 2 && Math.abs(full.h - full.H) < 2 && !back.lb && back.mini && away, JSON.stringify({ mini, full, back, away }));
  await admin('settings', { label: JSON.stringify({ on: true, title: 'T', body: 'First words.' }) });
  await page.goto('https://oan.test/?label=1'); await page.waitForSelector('#lb', { timeout: 15000 }); await sleep(500);
  const old = await page.evaluate(() => ({ full: document.getElementById('lb').classList.contains('lb-full'), mini: !!document.getElementById('lbm') }));
  check('the label as it was stays the way it comes: over the site, no small card', !old.full && !old.mini, JSON.stringify(old));
  /* as built now: an i only where something is added and on. The copy card's (the site's label) on its words side, top right; a big
     card's for its own note, at its foot right; one for a nine whose card has a note, just outside it. A tap opens it; it always closes */
  const NB = (await admin('settings')).notes || ''; await admin('settings', { notes: JSON.stringify({ on: true, radio: 'A NOTE\n\nOn the radio.' }) });
  await page.goto('https://oan.test/'); await page.waitForSelector('.hm-card[data-id="radio"] > .hm-i', { timeout: 15000 }); await sleep(800);
  const dots = await page.evaluate(() => { const col = document.getElementById('hm-col'), big = [...col.querySelectorAll('.hm-card')].filter(c => !c.closest('.hm-trio.p9') && !c.classList.contains('sk-intro')), i0 = col.querySelector('.hm-card[data-id="radio"] > .hm-i'), r = i0.getBoundingClientRect(), c = i0.parentNode.getBoundingClientRect();
    return { withI: big.filter(c => c.querySelector(':scope > .hm-i')).map(c => c.dataset.id).join(), nines: col.querySelectorAll('.hm-i-nine').length, inNine: col.querySelectorAll('.hm-trio.p9 .hm-card .hm-i').length, front: document.querySelectorAll('.sk-intro .in-front .hm-i').length,
      top: !!document.querySelector('.sk-intro .in-f > .hm-i-top'), over: !!document.getElementById('lb') || !!document.getElementById('lbm'), right: c.right - r.right, foot: c.bottom - r.bottom, solid: !/rgba\(0, 0, 0, 0\)|transparent/.test(getComputedStyle(i0).backgroundColor) }; });
  check('the i (as built): only where something is added and on: the radio\'s note gives the radio one, solid, at its foot right; no other card, no nine; the copy card\'s label only on its words side, top right; nothing over the site first', dots.withI === 'radio' && dots.nines === 0 && dots.inNine === 0 && dots.front === 0 && dots.top && !dots.over && dots.right < 20 && dots.foot < 20 && dots.solid, JSON.stringify(dots));
  /* the copy card turned over: its i, tapped a little off the circle, opens the label; it closes by its × and by a double tap */
  await page.evaluate(() => { document.getElementById('hm-col').scrollTo({ top: 0 }); }); await sleep(500); await page.click('.sk-intro [data-inflip]').catch(() => {}); await sleep(1200);
  const ir = await page.evaluate(() => { const a = document.querySelector('.sk-intro .in-f > .hm-i-top'), r = a.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(ir.x - 12, ir.y + 8); await sleep(800); const opened = await page.evaluate(() => !!document.getElementById('lb') && !document.getElementById('hm-x').classList.contains('on'));
  await page.click('#lb .lb-cl').catch(() => {}); await sleep(700); const shut1 = await page.evaluate(() => !document.getElementById('lb'));
  await page.mouse.click(ir.x - 12, ir.y + 8); await sleep(800); const b2 = await page.locator('#lb .lb-c').boundingBox().catch(() => null);
  if (b2) { await page.mouse.click(b2.x + b2.width / 2, b2.y + 30); await sleep(120); await page.mouse.click(b2.x + b2.width / 2, b2.y + 30); } await sleep(800); const shut2 = await page.evaluate(() => !document.getElementById('lb'));
  check('the copy card\'s i opens the label from a finger\'s reach; it closes by its × and by a double tap', opened && shut1 && shut2, JSON.stringify({ opened, shut1, shut2 }));
  await admin('settings', { notes: NB });
  const N0 = (await admin('settings')).notes || ''; await admin('settings', { label: JSON.stringify({ on: false }), notes: JSON.stringify({ on: true, radio: 'A NOTE\n\nOn the radio, for this test.' }) });
  await page.goto('https://oan.test/'); await page.waitForSelector('.hm-card[data-id="radio"] .hm-i', { timeout: 15000 }); await sleep(2500);
  const nt0 = await page.evaluate(() => ({ auto: !!document.querySelector('.hm-note[role=note]'), others: document.querySelectorAll('.hm-card:not([data-id="radio"]) .hm-i').length }));
  await page.click('.hm-card[data-id="radio"] .hm-i'); await sleep(900); const nt1 = await page.evaluate(() => [...document.querySelectorAll('.hm-note[role=note]')].map(n => n.textContent).join(' | '));
  check('CARD NOTES (as built): opened only from the i on their own card, never by themselves; with the label off, only cards with a note have an i', !nt0.auto && nt0.others === 0 && /On the radio/.test(nt1), JSON.stringify({ nt0, nt1 }));
  await admin('settings', { notes: N0 });
  /* MORE on a phone: the whole label on the whole screen, read by scrolling, closed by its ×. Never squeezed to fit */
  await admin('settings', { label: JSON.stringify({ on: true, title: 'T', fold: 1, body: ['First words.'].concat(Array.from({ length: 40 }, (_, i) => 'More words, paragraph ' + (i + 2) + ', long enough to need the whole screen and then some more of it.')).join(String.fromCharCode(10, 10)) }) });
  await page.goto('https://oan.test/?label=1'); await page.waitForSelector('#lb .lb-mo', { timeout: 15000 }); await sleep(500);
  await page.click('#lb .lb-mo'); await sleep(1000);
  const more = await page.evaluate(async () => { const l = document.getElementById('lb'), c = l.querySelector('.lb-c'), r = l.getBoundingClientRect(); const o = { full: l.classList.contains('lb-full'), x: !!l.querySelector('.lb-cl'), ta: getComputedStyle(l).touchAction, fs: parseFloat(c.style.fontSize), w: r.width, W: innerWidth, h: r.height, H: innerHeight, tall: l.scrollHeight > l.clientHeight + 200, shown: [...c.querySelectorAll('.lb-b p')].every(p => p.offsetHeight > 0) };
    l.scrollTop = 400; await new Promise(z => setTimeout(z, 80)); o.top = l.scrollTop; l.dispatchEvent(new WheelEvent('wheel', { deltaY: 300, bubbles: true, cancelable: true })); await new Promise(z => setTimeout(z, 400)); o.still = !!document.getElementById('lb') && !l.classList.contains('lb-out'); const x = l.querySelector('.lb-cl').getBoundingClientRect(); o.xTop = Math.round(x.top); return o; });
  await page.mouse.move(195, 500); await page.mouse.wheel(0, 300); await sleep(300); await shot(page, 'access-more.png');
  await page.click('#lb .lb-cl'); await sleep(500); const shut = await page.evaluate(() => !document.getElementById('lb'));
  check('MORE on a phone opens the whole label over the whole screen: every paragraph at a readable size, it scrolls (a wheel or a finger never closes it), its × stays in the corner as it scrolls and closes it', more.full && more.x && more.ta === 'pan-y' && more.fs >= 11.5 && Math.abs(more.w - more.W) < 2 && Math.abs(more.h - more.H) < 2 && more.tall && more.shown && more.top > 300 && more.still && more.xTop >= 0 && more.xTop < 60 && shut, JSON.stringify({ more, shut }));
  /* a label the size of the real one: MORE shows its words alone, on one screen; put away, day or night brings it back */
  await admin('settings', { label: JSON.stringify({ on: true, title: 'T', fold: 3, links: [{ b: 'Find a printer:', t: 'islands', to: 'islands' }], body: Array.from({ length: 8 }, (_, i) => 'Paragraph ' + (i + 1) + ': words about the islands, the printers and who gets to benefit from what is made here.').join(String.fromCharCode(10, 10)) }) });
  await page.goto('https://oan.test/?label=1'); await page.waitForSelector('#lb .lb-mo', { timeout: 15000 }); await sleep(500); await page.click('#lb .lb-mo'); await sleep(600);
  const fits = await page.evaluate(() => { const l = document.getElementById('lb'), c = l.querySelector('.lb-c'), k = l.querySelector('.lb-l'); return { read: l.classList.contains('lb-read'), fit: l.scrollHeight <= l.clientHeight + 1, fs: parseFloat(c.style.fontSize), links: k ? k.offsetHeight : 0, all: [...c.querySelectorAll('.lb-b p')].every(p => p.offsetHeight > 0) }; });
  await page.click('#lb .lb-cl'); await sleep(600); const gone = await page.evaluate(() => !document.querySelector('#lb, #lbm'));
  await page.click('#hm-theme'); await sleep(1200); const again = await page.evaluate(() => !!document.querySelector('#lb, #lbm'));
  await page.evaluate(() => { document.querySelectorAll('#lb, #lbm').forEach(e => e.remove()); }); await page.click('#hm-theme'); await sleep(600); await page.evaluate(() => { document.querySelectorAll('#lb, #lbm').forEach(e => e.remove()); });
  check('MORE on a real-sized label shows only its words, all on one screen at a readable size; put away, switching day or night brings it back', fits.read && fits.fit && fits.fs >= 11.5 && fits.links === 0 && fits.all && gone && again, JSON.stringify({ fits, gone, again }));
  await page.evaluate(() => { const l = document.getElementById('lb'); if (l) l.remove(); });
  const go = await page.evaluate(() => { const a = document.querySelector('.sk-intro .in-ia a.in-go'); return a ? { href: a.getAttribute('href'), t: a.textContent.trim(), tt: a.title } : null; });
  const gw = await page.evaluate(() => { const a = document.querySelector('.sk-intro .in-ia a.in-go'), s = a && getComputedStyle(a), r = a && a.getBoundingClientRect(); return a ? { bg: s.backgroundColor, c: s.color, h: r.height, fs: parseFloat(s.fontSize), ws: s.whiteSpace } : null; });
  check('the opener\'s key reads ISLAND ARCHIPELAGOS: FIND A THERMAL PRINTER, orange with black type on one line, no target', go && go.href === '/islands' && /^island archipelagos: find a thermal printer$/i.test(go.t) && /printer/i.test(go.tt) && gw && gw.bg === 'rgb(242, 106, 33)' && gw.c === 'rgb(18, 18, 18)' && gw.ws === 'nowrap' && gw.h < gw.fs * 3.2, JSON.stringify([go, gw]));
  /* the islands: three, one open with its pop-up, one asleep, one out of paper */
  const ISLES = { isles: [{ id: 'milkbar', name: 'Milk Bar', number: 2, on: true, open: true, paper: 1, sig: 3, mesh: true, queue: 2, addr: '1 Test St, Brunswick VIC 3056', lat: -37.77, lng: 144.96, words: 'Mornings', pop: 'milkbar', card: true, home: { order: ['radio'] } },
    { id: 'deadtree', name: 'Dead Tree', number: 3, on: false, open: false, paper: null, sig: null, mesh: false, queue: 0 }, { id: 'novelglobal', name: 'novel.global', number: 1, on: true, open: false, paper: 0, sig: 1, mesh: false, queue: 0 }], paired: 3, meshOn: true };
  ISLES.isles[0].find = 'Back counter, under the clock';
  await page.route('**/api/isles', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(ISLES) }));
  await page.goto('https://oan.test/islands'); await page.waitForSelector('#list li .row'); await sleep(400); await shot(page, 'islands-open.png');
  const ls = await page.evaluate(() => ({ n: [...document.querySelectorAll('#list .row .n')].map(e => e.textContent), cells: [...document.querySelectorAll('#list .row')].map(r => r.querySelector('.gl').children.length), sub: document.querySelector('#list .row .nm span').textContent, tally: document.getElementById('tally').textContent, sx: document.documentElement.scrollWidth - innerWidth,
    dots: document.querySelectorAll('#dots .isl').length, back: !document.getElementById('bk').hidden, names: (document.body.innerText.match(/novel\.global/gi) || []).length }));
  const det = await page.evaluate(() => { const li = document.querySelector('#list li.pick'), m = li && li.querySelector('.more'); return m ? { id: li.dataset.id, find: m.querySelector('.fd') && m.querySelector('.fd').textContent, map: m.querySelector('.acts a.go').getAttribute('href') || '', gl: li.querySelector('.gl').innerText, print: !!document.querySelector('a[href*="popup"]'), mores: document.querySelectorAll('#list .more').length } : null; });
  await Promise.all([page.waitForURL('https://oan.test/', { timeout: 15000 }), page.click('#list li.pick .acts button.isl')]); await sleep(300);
  const pick = await page.evaluate(() => JSON.parse(localStorage.getItem('da.pop.home') || 'null'));
  await page.goto('https://oan.test/'); await sleep(2500);
  const homeCard = await page.evaluate(() => !!document.querySelector('.hm-card[data-id="pop-milkbar"]'));
  check('the finder: open first, one glance strip each (WAITING only when something waits), a dot each on the dial; the open one already picked with how to find it, MAP and HOME, no print; its strip in words; novel.global named once; ISLAND goes to it: novel.global opens as it, with its card',
    ls.n.join() === '02,01,03' && ls.cells.join() === '5,4,4' && /^OPEN · BRUNSWICK$/i.test(ls.sub) && /^2 ON · 1 OPEN$/.test(ls.tally) && ls.sx <= 1 && ls.dots === 3 && ls.back && ls.names === 1
    && det && det.id === 'milkbar' && det.find === 'Back counter, under the clock' && /directions/.test(det.map) && /HAS PAPER/.test(det.gl) && /MESH/.test(det.gl) && /2\s*WAITING/.test(det.gl) && !det.print && det.mores === 1
    && pick && pick.pick === true && pick.id === 'milkbar' && pick.isle === 'milkbar' && homeCard, JSON.stringify({ ls, det, pick, homeCard }));
  /* the opener's key opens the finder over the site */
  await page.evaluate(() => localStorage.removeItem('da.pop.home')); await page.goto('https://oan.test/'); await page.waitForSelector('.sk-intro'); await sleep(1500);
  await page.evaluate(() => { const c = document.querySelector('.sk-intro'); if (c && !c.classList.contains('flip')) c.classList.add('flip'); c.scrollIntoView(); }); await sleep(900); await shot(page, 'opener-key.png');
  await page.evaluate(() => document.querySelector('.sk-intro .in-go').click()); await sleep(1800); await shot(page, 'finder-sheet.png');
  const fr1 = await page.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find(f => /islands\?in=1/.test(f.src)); return f ? { bk: f.contentDocument && f.contentDocument.getElementById('bk') ? f.contentDocument.getElementById('bk').hidden : null, url: location.pathname } : null; });
  check('the opener\'s key opens the finder over the site, with no back key of its own (the sheet\'s own takes you back)', fr1 && fr1.bk === true && fr1.url === '/', JSON.stringify(fr1));
  await admin('settings', { label: L0 });
  await ctx.close();
} catch (e) { results.push(`FAIL  section access: ${e.message.split('\n')[0]}`); }

// ───────── sharing: NOTICED, RESPONSE with nothing written, DIRECT ACTION to a partner; approval; the board; RECEIVE by code ─────────
if (run('share')) try {
  /* what people make is shown to visitors once the approval page switches it on */
  await admin('settings', { madeShow: true });
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'share');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  await openNear(page);
  await page.evaluate(() => { const da = window.__da; da.toWish(da.S.byId.get(da.S.sel)); }); await sleep(1200);
  const w = await page.evaluate(() => ({ face: window.__da.face(), main: document.querySelector('#r-act .hw').textContent }));
  const n0 = await page.evaluate(() => (window.__da.boardJSON().objects || []).filter(o => o.daKind === 'receipt').length);
  await tap(page, '#r-act'); await sleep(2500);
  const tb = await page.evaluate(() => ({ face: window.__da.face(), n: (window.__da.boardJSON().objects || []).filter(o => o.daKind === 'receipt').length }));
  check('TO THE BOARD lays the receipt, as an image, on the board open in the WISH MAKER; the card stays', tb.n === n0 + 1 && tb.face === 'wish', JSON.stringify({ n0, tb }));
  await tap(page, '#r-alt'); await page.waitForFunction(() => window.__da.face() === 'signal', null, { timeout: 15000 }); await sleep(700);
  const s0 = await page.evaluate(() => { const da = window.__da; const s = da.S.issued; return { code: s.code, lines: Object.values(s.lines).filter(Boolean).length, poem: !!document.querySelector('#s-slip .sl-wish'), main: document.querySelector('#r-act .hw').textContent, mesh: da.meshText(s), pager: da.pagerText(s) }; });
  check('the receipt issued as a story with nothing written; then TO PRINT', w.face === 'wish' && w.main === 'RESEARCH' && s0.lines === 0 && !s0.poem && s0.main === 'TO PRINT' && !/\n\n|\n$/.test(s0.mesh) && s0.pager.startsWith(s0.code), JSON.stringify({ w, s0 }));
  const bin = await page.evaluate(async () => { const da = window.__da; const b58 = await da.escpos(da.S.issued, '58'), b80 = await da.escpos(da.S.issued, '80'); const has = (b, w) => { for (let i = 0; i < b.length - 6; i++) if (b[i] === 0x1D && b[i + 1] === 0x76 && b[i + 2] === 0x30 && b[i + 4] === w) return true; return false; }; const txt = String.fromCharCode(...b80.slice(0, 4000)); return { w58: has(b58, 48), w80: has(b80, 64), fig: /FIG\.|NORTH UP/.test(String.fromCharCode(...b58)) }; });
  check('ESC/POS for 58 mm and for 80 mm paper, with no FIG. or NORTH UP', bin.w58 && bin.w80 && !bin.fig, JSON.stringify(bin));
  await tap(page, '#r-act'); await sleep(1600);
  const dp = await page.evaluate(code => ({ view: window.__da.S.view, mode: window.__da.S.mode, story: window.__da.PRESS.story === window.__da.S.signals.find(x => x.code === code).key, base: window.__da.zineObjects().some(o => o.daKind === 'base') }), s0.code);
  check('TO PRINT takes the receipt to the ZINEMAKER, at the head of the strip, ready to print', dp.view === 2 && !dp.mode && dp.story && dp.base, JSON.stringify(dp));
  /* the server's side of a print to a place: it waits for approval, its print with it */
  await admin('settings', { freePrint: false });
  await page.evaluate(async code => { const da = window.__da; const s = da.S.signals.find(x => x.code === code); await da.directAction(s, 'milkbar'); da.openSignal(s.key); }, s0.code); await sleep(1200);
  const st0 = await page.evaluate(() => document.querySelector('#s-status').textContent);
  const waiting = await admin('stories?status=waiting'); const mine = waiting.stories.find(x => x.code === s0.code);
  check('sent to Milk Bar: it waits for approval, its print with it, and says so', /MILK BAR/.test(st0) && mine && mine.dest === 'milkbar' && mine.job === 'held', JSON.stringify({ st0, mine: mine && { code: mine.code, dest: mine.dest, job: mine.job } }));
  await admin('settings', { freePrint: true }); await admin(`stories/${mine.id}`, { action: 'show' });
  await page.evaluate(() => window.__da.checkSent()); await sleep(900);
  const st1 = await page.evaluate(() => document.querySelector('#s-status').textContent);
  check('approved: the sender sees it join the printer queue', /IN THE QUEUE/.test(st1) && /MILK BAR/.test(st1), st1);
  /* another device: the board shows it to everyone */
  const ctx2 = await newCtx(); await wire(ctx2); const p2 = await ctx2.newPage(); watch(p2, 'share-2');
  await p2.goto('https://oan.test/studio'); await ready(p2); await sleep(1500); await tab(p2, 3); await sleep(600);
  const b2 = await p2.evaluate(code => { const r = [...document.querySelectorAll('#sec-board .sig-row')].find(x => x.querySelector('.code').textContent === code); return { row: !!r, sh: !!r && r.classList.contains('sh'), st: r ? (r.querySelector('.st') || { getAttribute: () => '' }).getAttribute('aria-label') || '' : '' }; }, s0.code);
  check('on another device it stands on the board, for everyone', b2.row && b2.sh && /SHOWN/.test(b2.st), JSON.stringify(b2));
  await ctx2.close();
  /* a story approved before CONFIG.SHARED_SINCE, made while the site was being built, is shown nowhere */
  const ctxC = await newCtx(); await wire(ctxC, { config: BASE_CONFIG.replace(/SHARED_SINCE: '[^']*'/, "SHARED_SINCE: '2099-01-01T00:00:00Z'") }); const pC = await ctxC.newPage(); watch(pC, 'share-cut');
  await pC.goto('https://oan.test/studio'); await ready(pC); await sleep(1500);
  const cut = await pC.evaluate(code => ({ shared: window.__da.S.shared.length, here: window.__da.S.signals.some(x => x.code === code), cfg: window.__da.CONFIG.SHARED_SINCE }), s0.code);
  check('a story approved before the cut-off is shown nowhere: the ones made while the site was being built are gone', cut.shared === 0 && !cut.here && /2099/.test(cut.cfg), JSON.stringify(cut));
  await ctxC.close();
  /* a third device, from the code printed on the slip */
  const ctx3 = await newCtx(); await wire(ctx3); const p3 = await ctx3.newPage(); watch(p3, 'share-3');
  await p3.goto('https://oan.test/studio'); await ready(p3); await p3.evaluate(() => localStorage.removeItem('da.shared.v1')); await tab(p3, 3); await sleep(400);
  await tap(p3, '#rx-open'); await p3.fill('#rx-t', s0.code.toLowerCase()); await tap(p3, '#rx button[type="submit"]'); await sleep(1600);
  const r3 = await p3.evaluate(() => ({ code: window.__da.S.issued && window.__da.S.issued.code, face: window.__da.face(), mode: window.__da.S.mode }));
  check('RECEIVE: the code printed on the slip brings the story up on any device', r3.code === s0.code && r3.face === 'signal' && r3.mode === 'ping', JSON.stringify(r3));
  await ctx3.close();
  /* the printer at Milk Bar: always on the map, its own card */
  await page.evaluate(() => { const da = window.__da; da.closeRecord(); da.setView(0); da.setOpen(false); da.life.moveScan(-37.758, 144.952, false); }); await sleep(500);
  const pk = await page.evaluate(() => { const da = window.__da; const p = da.PARTNERS.find(x => x.id === 'milkbar'); da.map.jumpTo({ center: [p.lng, p.lat], zoom: 15.2 }); return { lat: p.lat, lng: p.lng }; }); await settle(page); await sleep(500);
  const pxy = await page.evaluate(({ lat, lng }) => { const da = window.__da; const q = da.map.project([lng, lat]); const r = da.map.getContainer().getBoundingClientRect(); return { x: q.x + r.left, y: q.y + r.top, hit: (da.life.hit(q.x, q.y) || {}).kind, inScan: da.life.inScan(lat, lng) }; }, pk);
  await page.mouse.click(pxy.x, pxy.y); await sleep(1400);
  const pc = await page.evaluate(() => ({ mode: window.__da.S.mode, name: document.querySelector('#r-name').textContent, no: document.querySelector('#r-no').textContent, main: document.querySelector('#r-act .hw').textContent, chips: document.querySelector('#r-chips').textContent, sent: document.querySelectorAll('#r-strings [data-sig]').length }));
  check('Milk Bar: its printer on the map, outside the radar too, opening its card', !pxy.inScan && pxy.hit === 'partner' && pc.mode === 'partner' && pc.name === 'Milk Bar' && /PRINTER/.test(pc.no) && pc.main === 'VISIT' && /80 MM/.test(pc.chips) && pc.sent >= 1, JSON.stringify({ pxy, pc }));
  await shot(page, '35-partner.png');
  /* switched online on the approval page: its icon on the map is online at once, without a Pi */
  await admin('printers/kines', { action: 'live', on: true }); await page.evaluate(() => window.__da.loadPartners()); await sleep(300);
  const kon = await page.evaluate(() => { const da = window.__da; return { ready: !!(da.PSTATE.kines || {}).ready, heard: !!(da.PSTATE.kines || {}).heard }; });
  await admin('printers/kines', { action: 'live', on: false }); await page.evaluate(() => window.__da.loadPartners()); await sleep(300);
  const koff = await page.evaluate(() => !!(window.__da.PSTATE.kines || {}).ready);
  check('a printer switched online on the approval page shows online on the map, and offline again', kon.ready && !kon.heard && !koff, JSON.stringify({ kon, koff }));
  /* a record placed here, shared */
  await page.evaluate(() => { const da = window.__da; da.closeRecord(); da.startPlace({ lat: -37.7712, lng: 144.9611 }); }); await sleep(700);
  await page.fill('#pl-text', 'a magpie nesting low'); await page.fill('#pl-contact', '0400 000 000'); await tap(page, '#r-act'); await sleep(1500);
  await tap(page, '#r-do [data-do="share"]'); await sleep(1500);
  const rs = await page.evaluate(() => (document.querySelector('#r-do .share small') || {}).textContent);
  const recs = (await admin('stories?status=waiting')).stories.filter(x => x.kind === 'record');
  check('a record placed here is shared for approval, without its contact', /WAITING FOR APPROVAL/.test(rs) && recs.length === 1 && /magpie/.test(recs[0].body) && !/0400/.test(recs[0].body), JSON.stringify({ rs, recs: recs.map(r => r.body) }));
  /* a pack of cells: read from a Markdown file, seen, sent for approval, then on the map for everyone */
  await page.evaluate(() => { const da = window.__da; da.closeRecord(); da.setOpen(true); da.setView(3); }); await sleep(700);
  const MD = ['# Fruit and radios', 'by: Merri Street neighbours', '', '- fruit | Lemon tree, laneway | -37.7701, 144.9602 | pick freely', '- node | Rooftop repeater | -37.7664, 144.9731 | LongFast | https://meshtastic.org',
    '| kind | name | lat | lng |', '|---|---|---|---|', '| water | Bird bath | -37.7688 | 144.9705 |', '- Fig on the corner | -37.7712, 144.9611', '- tree | Somewhere far | -33.86, 151.21', '- no place at all'].join('\n');
  await page.setInputFiles('#pack-f', { name: 'fruit-and-radios.md', mimeType: 'text/markdown', buffer: Buffer.from(MD) }); await page.waitForSelector('#pack .pk-n', { timeout: 15000 }).catch(() => {}); await sleep(200);
  const pv = await page.evaluate(() => ({ n: (document.querySelector('#pack .pk-n') || {}).textContent || '', rows: [...document.querySelectorAll('#pack .pk-l li')].map(li => li.textContent), send: !!document.querySelector('#pack [data-pack="send"]'), cells: (window.__da.S.packPv || {}).cells }));
  check('a cell pack in Markdown is read and shown before it is sent: four placed, by kind; two left out', /4 CELLS/.test(pv.n) && /2 NOT PLACED/.test(pv.n) && pv.send && pv.cells.map(c => c.k).join() === 'fruit,node,water,fruit' && pv.cells[1].url === 'https://meshtastic.org', JSON.stringify(pv));
  const e0 = errors.length; await tap(page, '#pack [data-pack="send"]'); await sleep(1200);
  const packs = (await admin('stories?status=waiting')).stories.filter(x => x.kind === 'cells');
  const sentNote = await page.evaluate(() => (document.querySelector('#pack .pk-sent') || {}).textContent || ''); const setOff = errors.slice(e0);
  check('sent for approval, as a pack, nothing on the map yet, and nothing else set off', packs.length === 1 && JSON.parse(packs[0].body).cells.length === 4 && /SENT · DA-/.test(sentNote) && !setOff.length && !(await page.evaluate(() => window.__da.S.community.some(o => o.pack))), JSON.stringify({ n: packs.length, sentNote, setOff }));
  await admin(`stories/${packs[0].id}`, { action: 'show' });
  await page.evaluate(() => window.__da.loadShared()); await sleep(800);
  const onMap = await page.evaluate(() => { const da = window.__da; const its = da.life.items.filter(it => it.o.pack); return { n: its.length, kinds: its.map(it => it.o.pk).sort().join(), tones: [...new Set(its.map(it => it.b.tone))].sort().join(), icons: its.map(it => it.b.i || it.b.g).sort().join(), who: (its[0] || {}).o && its[0].o.who }; });
  check('approved, its cells stand on the map for everyone, each as its kind', onMap.n === 4 && onMap.kinds === 'fruit,fruit,node,water' && onMap.tones === 'offer' && /mesh/.test(onMap.icons) && /give/.test(onMap.icons) && onMap.who === 'Merri Street neighbours', JSON.stringify(onMap));
  await page.evaluate(() => { const da = window.__da; da.setOpen(true); da.setView(0); }); await sleep(700);
  const ptk = await page.evaluate(() => { const da = window.__da; da.setRadio(true); const t = [...document.querySelectorAll('#sec-heat [data-t4="community"]')].length; da.snd.wake(); da.setTrack4('community', true); const on = Object.entries(da.TRK.on).filter(([k, v]) => k.startsWith('p:') && v).map(([k]) => k); const seen = da.life.items.filter(it => it.o.pack && da.life.shown(it)).length; da.setTrack4('community', false); const off = Object.entries(da.TRK.on).filter(([k, v]) => k.startsWith('p:') && v).length; da.setRadio(false); return { t, on, seen, off }; });
  check('a pack of cells sounds with COMMUNITY when the radio is on, and stops with it', ptk.t === 1 && ptk.on.length === 1 && ptk.off === 0, JSON.stringify(ptk));
  /* this group's stories go, so the other checks see the board as it was */
  for (const st of ['waiting', 'shown', 'refused']) for (const x of (await admin('stories?status=' + st)).stories) await admin(`stories/${x.id}`, { action: 'delete' });
  /* a slip of one's own taken away: UNDO, as for everything else taken away */
  { const key = await page.evaluate(() => { const da = window.__da, s = da.S.signals.find(x => !x.ex && x.code && !x.shared); if (s) da.openSignal(s.key); return s && s.key; }); await sleep(900);
    await page.evaluate(() => document.querySelector('#s-acts [data-sa="remove"]').click()); await sleep(500); const has = () => page.evaluate(k => window.__da.S.signals.some(x => x.key === k), key), gone = !(await has());
    await page.evaluate(() => { const b = document.querySelector('#toast button'); if (b) b.click(); }); await sleep(400); check('SHARE: a slip removed can be put back', !!key && gone && await has(), JSON.stringify({ key, gone })); }
  await ctx.close();
  /* what waited for a signal: sent once however many times the signal comes back, and kept when it is asked to wait */
  { const c2 = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(c2); const sent = [], talk = []; let waits = 1;
    await c2.addInitScript(() => { if (localStorage.getItem('da.t.once')) return; localStorage.setItem('da.t.once', '1'); localStorage.setItem('da.who', '"K7P"'); const one = c => ({ kind: 'record', code: c, body: '{}', lat: -37.8, lng: 144.9, dest: '' }); localStorage.setItem('da.outbox.v1', JSON.stringify([one('DA-AAA2'), { ...one('DA-CCC4'), ref: 'gone1' }, one('DA-BBB3')])); localStorage.setItem('da.ledger.v4', JSON.stringify([{ key: 'r1', type: 'redact', ref: 'gone1', at: Date.now() }])); localStorage.setItem('da.sent.v1', JSON.stringify({ 'DA-AAA2': { dest: '', status: 'outbox', at: Date.now() }, 'DA-BBB3': { dest: '', status: 'outbox', at: Date.now() } })); });
    await c2.route('**/api/stories', async r => { if (r.request().method() !== 'POST') return r.fallback(); const c = r.request().postDataJSON().code; sent.push(c); await sleep(300); if (c === 'DA-BBB3' && waits-- > 0) return r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"wait","wait":1}' }); return r.fulfill({ status: 201, contentType: 'application/json', body: '{"id":"x' + c.slice(3) + '","status":"waiting"}' }); });
    await c2.route('**/api/talk**', async r => { if (r.request().method() === 'POST') { talk.push(r.request().postDataJSON().text); await sleep(400); return r.fulfill({ status: 201, contentType: 'application/json', body: '{}' }); } return r.fulfill({ status: 200, contentType: 'application/json', body: '{"talk":[]}' }); });
    const pg = await c2.newPage(); watch(pg, 'share-out'); await pg.goto('https://oan.test/studio?from=aura&only=portfolio'); await pg.waitForFunction(() => window.__da, null, { timeout: 60000 });
    await pg.evaluate(() => { dispatchEvent(new Event('online')); dispatchEvent(new Event('online')); });
    const o = await pg.waitForFunction(() => { const l = JSON.parse(localStorage.getItem('da.outbox.v1') || '[]'), s = JSON.parse(localStorage.getItem('da.sent.v1') || '{}'); return !l.length && s['DA-BBB3'] && s['DA-BBB3'].status === 'waiting' ? s : false; }, null, { timeout: 30000 }).then(() => true, () => false);
    check('SHARE: what waited for a signal goes once, what is asked to wait stays and goes after, and what was taken away while it waited does not go', o && sent.join() === 'DA-AAA2,DA-BBB3,DA-BBB3', JSON.stringify({ o, sent }));
    /* TALK stands only where the studio is inside the home's window */
    await pg.goto('https://oan.test/note'); await pg.evaluate(() => { const f = document.createElement('iframe'); f.name = 'st'; f.src = '/studio?from=aura'; f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%'; document.body.appendChild(f); });
    let fr = null; for (let k = 0; k < 100 && !(fr = pg.frame('st')); k++) await sleep(50); await fr.waitForFunction(() => window.__da, null, { timeout: 60000 });
    await fr.evaluate(() => { const da = window.__da; if (!da.S.open) da.setOpen(true); da.setView(3); }); await fr.waitForSelector('#sec-talk form', { state: 'attached', timeout: 20000 }); await sleep(600);
    await fr.evaluate(() => { const f = document.querySelector('#sec-talk form'); f.querySelector('input').value = 'said once'; f.requestSubmit(); f.requestSubmit(); }); await sleep(1500);
    check('SHARE: TALK pressed twice is said once', talk.length === 1, JSON.stringify(talk)); await c2.close(); }
} catch (e) { results.push(`FAIL  section share: ${e.message.split('\n')[0]}`); }

// ───────── placing a record by hand ─────────
if (run('place')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'place');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  const c = await page.evaluate(() => { const da = window.__da; const p = da.map.project([da.S.scan.lng + 0.001, da.S.scan.lat + 0.0005]); const r = da.map.getContainer().getBoundingClientRect(); return [p.x + r.left, p.y + r.top]; });
  await page.mouse.click(c[0], c[1], { button: 'right' }); await sleep(900);
  check('a right-click on open ground makes no record', await page.evaluate(() => !window.__da.S.mode));
  await page.mouse.move(c[0], c[1]); await page.mouse.down(); await sleep(900); await page.mouse.up(); await sleep(700);
  const p0 = await page.evaluate(() => ({ mode: window.__da.S.mode, face: window.__da.face(), kind: document.querySelector('#pl-kinds .chip.on').textContent, life: (document.querySelector('#pl-lives .lchip.on, #pl-lives .lchip.auto') || {}).dataset, alt: document.querySelector('#r-alt').textContent, main: document.querySelector('#r-act').textContent }));
  check('holding the left button starts a record: SEEN, any animal, PLACE or NOTICED', p0.mode === 'place' && p0.face === 'place' && p0.kind === 'SEEN' && /NOTICED/.test(p0.alt) && /PLACE/.test(p0.main), JSON.stringify(p0));
  await tap(page, '#r-back'); await sleep(500);
  check('back cancels it without the close button', await page.evaluate(() => !window.__da.S.mode && document.body.classList.contains('shut')));
  await page.mouse.move(c[0], c[1]); await page.mouse.down(); await sleep(900); await page.mouse.up(); await sleep(700);
  const again = await page.evaluate(() => window.__da.S.mode) === 'place';
  await page.mouse.click(c[0] + 40, c[1] + 40, { button: 'right' }); await sleep(600);
  check('and holding again starts another; a right-click cancels it', again && await page.evaluate(() => !window.__da.S.mode));
  await page.mouse.move(c[0], c[1]); await page.mouse.down(); await sleep(900); await page.mouse.up(); await sleep(700);
  await page.fill('#pl-text', 'a ringtail possum on the ground, hurt'); await sleep(700);
  const p1 = await page.evaluate(() => ({ kind: document.querySelector('#pl-kinds .chip.on').textContent, name: document.querySelector('#pl-name').textContent, call: (document.querySelector('#pl-hint a[href^="tel:"]') || {}).href }));
  check('the words choose the kind, the species and the call', p1.kind === 'HURT' && p1.name === 'Common Ringtail Possum' && /0384007300/.test(p1.call), JSON.stringify(p1));
  await page.fill('#pl-contact', '@possum_lover'); await tap(page, '#r-act'); await sleep(500);
  check('social media handles are refused', await page.evaluate(() => window.__da.S.mode) === 'place');
  await page.fill('#pl-contact', ''); await tap(page, '#r-act'); await sleep(1500);
  const p2 = await page.evaluate(() => { const da = window.__da; const o = da.S.byId.get(da.S.sel); return { mode: da.S.mode, user: !!(o && o.user), kind: o && o.kind, main: document.querySelector('#r-act .hw').textContent, alt: !document.querySelector('#r-alt').hidden }; });
  check('placed without a name: it opens with CALL first and NOTICED second', p2.mode === 'ping' && p2.user && p2.kind === 'injured' && p2.main === 'CALL' && p2.alt, JSON.stringify(p2));
  await page.evaluate(() => { const da = window.__da; da.closeRecord(); da.life.moveScan(-37.80, 144.95, false); }); await sleep(800);
  const fl = await page.evaluate(() => { const da = window.__da; const it = da.life.items.find(i => i.o.user && i.o.kind === 'injured'); return { flag: it.flag, inS: it.inS, shown: da.life.shown(it), pulse: it.pulse }; });
  check('an animal hurt stays on the map in red when the radar moves away', fl.flag && !fl.inS && fl.shown && fl.pulse === 3, JSON.stringify(fl));
  const kinds = await page.evaluate(async () => { const da = window.__da; da.startPlace({ lat: -37.7712, lng: 144.9611 }); await new Promise(r => setTimeout(r, 700)); const chips = [...document.querySelectorAll('#pl-lives [data-g]')].map(b => b.dataset.tip); const k = document.querySelector('#pl-kind'); if (k) { k.value = 'Stick insect'; k.dispatchEvent(new Event('input', { bubbles: true })); } await new Promise(r => setTimeout(r, 500)); const out = { insect: chips.includes('INSECT'), moth: chips.includes('MOTH'), input: !!k, name: document.querySelector('#pl-name').textContent }; da.closeRecord(); return out; });
  check('a sighting of one’s own: INSECT and MOTH among the kinds, and any kind typed names it', kinds.insect && kinds.moth && kinds.input && kinds.name === 'Stick insect', JSON.stringify(kinds));
  await page.evaluate(() => window.__da.startPlace({ lat: -37.7712, lng: 144.9611 })); await sleep(800);
  await page.fill('#pl-text', 'an orb weaver on the fence'); await sleep(500); await tap(page, '#r-alt'); await sleep(1800);
  const p3 = await page.evaluate(() => { const da = window.__da; const o = da.S.byId.get(da.S.sel); return { face: da.face(), name: o && o.tx && o.tx.cn, life: document.querySelector('#w-slip .sl-life b').textContent }; });
  check('NOTICED places it and goes straight to the slip', p3.face === 'wish' && /orb/i.test(p3.life), JSON.stringify(p3));
  await page.evaluate(() => window.__da.closeRecord()); await sleep(300);
  await page.evaluate(() => window.__da.startPlace({ lat: -37.7712, lng: 144.9611 })); await sleep(1200);
  await page.fill('#pl-text', 'a blue-tongue under the shed'); await sleep(300);
  const mk = await page.evaluate(() => { const da = window.__da; const p = da.map.project([da.S.place.lng, da.S.place.lat]); const r = da.map.getContainer().getBoundingClientRect(); return [p.x + r.left, p.y + r.top]; });
  await page.mouse.click(mk[0], mk[1]); await sleep(600);
  const cx1 = await page.evaluate(() => ({ mode: window.__da.S.mode, toast: document.querySelector('#toast').textContent, undo: !!document.querySelector('#toast button') }));
  check('a tap on the marker itself cancels placing, with UNDO', !cx1.mode && /CANCELLED/.test(cx1.toast) && cx1.undo, JSON.stringify(cx1));
  await page.click('#toast button'); await sleep(900);
  const cx2 = await page.evaluate(() => ({ mode: window.__da.S.mode, text: document.querySelector('#pl-text').value, back: document.querySelector('#r-back').classList.contains('cancel') }));
  check('UNDO brings back what was begun; the way out reads CANCEL', cx2.mode === 'place' && cx2.text === 'a blue-tongue under the shed' && cx2.back, JSON.stringify(cx2));
  const away = await page.evaluate(() => { const da = window.__da; const p = da.map.project([da.S.place.lng - 0.012, da.S.place.lat]); const r = da.map.getContainer().getBoundingClientRect(); return [Math.max(20, p.x + r.left), p.y + r.top]; });
  await page.mouse.click(away[0], away[1]); await sleep(600);
  check('a tap outside its radius cancels it too', await page.evaluate(() => !window.__da.S.mode));
  await ctx.close();
} catch (e) { results.push(`FAIL  section place: ${e.message.split('\n')[0]}`); }

// ───────── hiding any cell; changing the five ─────────
if (run('hide')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'hide');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  const it = await page.evaluate(() => { const da = window.__da; da.life.reveal(); const r = da.map.getContainer().getBoundingClientRect(); const it = da.life.items.find(i => i.inS && da.life.shown(i) && !i.binned && !i.o.hero && !i.o.user && typeof i.o.id === 'number' && i.x > 80 && i.y > 120 && i.x < r.width - 320 && i.y < r.height - 120 && (() => { const h = da.life.hit(i.x, i.y); return h && h.id === i.o.id; })()); return it && it.o.id; });
  const [x, y] = await xy(page, it); await page.mouse.move(x, y, { steps: 4 }); await sleep(600);
  const tagOf = () => page.evaluate(id => { const t = document.querySelector('#tag'); const r = t.getBoundingClientRect(); const it = window.__da.life.items.find(i => i.o.id === id); const m = window.__da.map.getContainer().getBoundingClientRect();
    return { tag: !t.hidden, hide: !!t.querySelector('.hide'), img: t.querySelectorAll('img').length, beside: it ? Math.min(Math.abs(r.left - (m.left + it.x + it.dx)), Math.abs(r.right - (m.left + it.x + it.dx))) : -1, level: it ? Math.abs((r.top + r.bottom) / 2 - (m.top + it.y + it.dy)) : -1 }; }, it);
  /* the pointer comes to rest over the mark: the tag follows within 40 ms, or later on a busy machine; waited for, up to 3 s */
  const landed = async () => { let t = await tagOf(); for (let k = 0; k < 20 && !(t.tag && t.level <= 12 && t.beside >= 44 && t.beside <= 62); k++) { await sleep(150); t = await tagOf(); } return t; };
  let tg = await landed(); if (!tg.tag) { await page.mouse.move(x + 40, y + 40); await settle(page); await sleep(300); const [x2, y2] = await xy(page, it); await page.mouse.move(x2, y2, { steps: 4 }); await sleep(800); tg = await landed(); }
  check('every cell under the pointer has a small hide button', tg.tag && tg.hide, JSON.stringify(tg));
  check('the tag under the pointer is words only, level with the mark and beside the photograph it grows into', tg.img === 0 && tg.beside >= 44 && tg.beside <= 62 && tg.level <= 12, JSON.stringify(tg));
  await page.click('#tag .hide'); await sleep(500);
  const h1 = await page.evaluate(id => ({ gone: !window.__da.life.items.some(i => i.o.id === id), kept: JSON.parse(localStorage.getItem('da.hide.v1') || '[]').includes(String(id)), toast: document.querySelector('#toast').textContent }), it);
  check('HIDE takes it off the map, on this device, with UNDO', h1.gone && h1.kept && /HIDDEN/.test(h1.toast), JSON.stringify(h1));
  await page.click('#toast button'); await sleep(400);
  check('UNDO puts it back', await page.evaluate(id => window.__da.life.items.some(i => i.o.id === id), it));
  await page.evaluate(id => window.__da.select(id), it); await sleep(1200);
  await tap(page, '#r-hide'); await sleep(500);
  const h2 = await page.evaluate(id => ({ mode: window.__da.S.mode, gone: !window.__da.life.items.some(i => i.o.id === id) }), it);
  check('its card hides it too, and closes', !h2.mode && h2.gone, JSON.stringify(h2));
  await page.evaluate(() => window.__da.select(window.__da.S.heroes[0].id)); await sleep(1400);
  const hf = await page.evaluate(() => ({ hide: !document.querySelector('#r-hide').hidden, change: !!document.querySelector('#r-chips [data-five]'), name: document.querySelector('#r-name').textContent }));
  check('the five carry CHANGE instead of HIDE', !hf.hide && hf.change, JSON.stringify(hf));
  await tap(page, '#r-chips [data-five]'); await sleep(300); await page.fill('#five-q', 'frog'); await sleep(500);
  const pick = await page.evaluate(() => document.querySelector('#five-r .nrow .n').textContent);
  await tap(page, '#five-r [data-five-pick]'); await sleep(1600);
  const f1 = await page.evaluate(() => { const o = window.__da.S.byId.get(window.__da.S.sel) || {}; return { name: document.querySelector('#r-name').textContent, slot: o.slot, hero: !!o.hero, five: window.__da.S.heroes.length, stored: (JSON.parse(localStorage.getItem('da.five.v1') || '[]')[0] || {}).cn, select: !!document.querySelector('#pick:not([hidden])') }; });
  check('CHANGE swaps one of the five for any life', f1.name === pick && f1.slot === 0 && f1.hero && f1.five === 5 && f1.stored === pick, JSON.stringify({ pick, ...f1 }));
  check('and SELECT stays shut', !f1.select, JSON.stringify(f1));
  await tap(page, '#r-chips [data-five]'); await sleep(300); await page.fill('#five-q', 'Night garden visitor'); await sleep(500);
  const ownRow = await page.evaluate(() => [...document.querySelectorAll('#five-r .nrow')].map(b => b.textContent).find(t => /YOUR OWN/.test(t)) || '');
  check('or for one of your own', /Night garden visitor/i.test(ownRow), ownRow);
  await tap(page, '#r-five [data-five-reset]'); await sleep(1600);
  const f2 = await page.evaluate(() => ({ name: document.querySelector('#r-name').textContent, stored: (JSON.parse(localStorage.getItem('da.five.v1') || '[]')[0]) || null }));
  check('RESET brings the first back', f2.name === hf.name && !f2.stored, JSON.stringify(f2));
  await page.evaluate(() => { window.__da.closeRecord(); window.__da.setOpen(true); window.__da.setView(3); }); await sleep(700);
  const sh = await page.evaluate(() => (document.querySelector('#ix-hidden') || { dataset: {} }).dataset.tip || '');
  await tap(page, '#ix-hidden'); await sleep(500);
  const back = await page.evaluate(id => window.__da.life.items.some(i => i.o.id === id) && !document.querySelector('#ix-hidden'), it);
  check('settings counts what is hidden, and brings it all back', /^1 hidden/.test(sh) && back, sh);
  await ctx.close();
} catch (e) { results.push(`FAIL  section hide: ${e.message.split('\n')[0]}`); }

// ───────── an animal lost: its search area, on and off ─────────
if (run('lost')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'lost');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page);
  await page.evaluate(() => { const da = window.__da; da.startPlace({ lat: -37.7660, lng: 144.9580 }); }); await sleep(600);
  await page.fill('#pl-text', 'lost dog, a kelpie, ran off'); await sleep(500); await tap(page, '#r-act'); await sleep(1400);
  const l0 = await page.evaluate(() => { const da = window.__da; const it = da.life.items.find(i => i.o.kind === 'lost'); return { main: document.querySelector('#r-act .hw').textContent, areas: da.prefs.areas, radar: it && it.radar, toggle: !!document.querySelector('#r-do [data-do="areas"]') }; });
  check('a lost animal opens with SEARCH; its area is off until asked for', l0.main === 'SEARCH' && !l0.areas && l0.radar >= 800 && l0.toggle, JSON.stringify(l0));
  await tap(page, '#r-do [data-do="areas"]'); await sleep(300);
  check('the area toggles on from its card', await page.evaluate(() => window.__da.prefs.areas === true && document.querySelector('#r-do [data-do="areas"]').getAttribute('aria-pressed') === 'true'));
  await page.evaluate(() => { window.__da.closeRecord(); window.__da.setView(3); }); await sleep(400);
  await tap(page, '#ix-areas'); await sleep(200);
  check('and off again from the settings', await page.evaluate(() => window.__da.prefs.areas === false));
  await ctx.close();
} catch (e) { results.push(`FAIL  section lost: ${e.message.split('\n')[0]}`); }

// ───────── a phone: the radar above, the sheet below ─────────
if (run('phone')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'phone');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page); await sleep(800);
  const a = await page.evaluate(() => { const p = document.querySelector('#panel').getBoundingClientRect(); return { shut: document.body.classList.contains('shut'), off: p.top >= innerHeight - 2, tabs: [...document.querySelectorAll('#rail .tab')].map(t => Math.round(t.getBoundingClientRect().right)), knob: !document.querySelector('#knob').hidden }; });
  check('on a phone the radar has the screen; the page waits below', a.shut && a.off && a.knob && a.tabs.every(r => r <= 390), JSON.stringify(a));
  const ic = await page.evaluate(() => { const b = document.querySelector('.maplibregl-ctrl-attrib-button'); const r = b.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); const rail = document.querySelector('#rail').getBoundingClientRect(); const tabs = [...document.querySelectorAll('#rail .tab')].map(t => t.getBoundingClientRect());
    return { hit: top === b || b.contains(top), gap: Math.round(rail.top - r.bottom), tabH: Math.min(...tabs.map(t => Math.round(t.height))), tabW: Math.min(...tabs.map(t => Math.round(t.width))), railH: Math.round(rail.height) }; });
  check('on a phone the information corner, with the way to the approval page, stands clear above the tab bar and the page, and takes a touch; the tabs smaller, still a finger wide', ic.hit && ic.gap >= 44 && ic.tabH >= 44 && ic.tabW >= 44 && ic.railH <= 56, JSON.stringify(ic));
  await shot(page, 'p01-radar.png');
  await page.tap('#rail .tab[data-i="0"]'); await sleep(700);
  const s = await page.evaluate(() => { const pn = document.querySelector('#panel'); const dv = document.querySelector('#view #sec-heat, #view .dev').getBoundingClientRect(); const fk = document.querySelector('#view [data-flip]').getBoundingClientRect(); const dock = innerHeight - pn.getBoundingClientRect().bottom; return { devTop: Math.round(dv.top), devBottom: Math.round(dv.bottom), foot: Math.round(innerHeight - dock), key: Math.round(fk.bottom), bg: getComputedStyle(pn).backgroundColor, bar: getComputedStyle(document.querySelector('#sheetbar')).display, over: document.documentElement.scrollWidth - innerWidth }; });
  /* the studio on its own, with its dock, is no longer reached: the radio is seen only inside the RADIO card, so its rail over the dock is not checked */
  await shot(page, 'p02-now.png');
  const id = await page.evaluate(() => { const da = window.__da; da.life.reveal(); const it = da.life.items.find(i => i.inS && typeof i.o.id === 'number' && !i.o.hist && !i.o.hum && i.b.tone !== 'flora' && i.b.tone !== 'cold'); return it.o.id; });
  await page.evaluate(() => window.__da.setOpen(false)); await sleep(500);
  await page.evaluate(id => { const o = window.__da.S.byId.get(id); window.__da.map.jumpTo({ center: [o.lng, o.lat], zoom: 15.6 }); }, id); await settle(page);
  const [x, y] = await xy(page, id); await page.touchscreen.tap(x, y); await sleep(1600);
  const c = await page.evaluate(() => ({ mode: window.__da.S.mode, fig: Math.round(document.querySelector('#r-fig').getBoundingClientRect().height), hero: !!document.querySelector('#r-act').getBoundingClientRect().height }));
  check('a tap opens the card in the sheet, the photograph first', c.mode === 'ping' && c.fig >= 180 && c.hero, JSON.stringify(c));
  await shot(page, 'p03-card.png');
  const kk = await page.evaluate(() => { const n = [...window.__da.strings.nodes.values()].find(n => n.t !== 'pin' && n.x != null && n.y > 30 && n.y < innerHeight * 0.38 && n.x > 30 && n.x < innerWidth - 30); return n ? n.key : null; });
  if (kk) { const p = await nodeXY(page, kk); await page.touchscreen.tap(p[0], p[1]); await sleep(600);
    const pv = await page.evaluate(() => { const c = document.querySelector('#peek').getBoundingClientRect(); return { peeked: window.__da.strings.peeked, bottom: Math.round(c.bottom), left: Math.round(c.left), right: Math.round(c.right), sheet: Math.round(document.querySelector('#panel').getBoundingClientRect().top) }; });
    check('on a phone a knot is looked at above the sheet', pv.peeked === kk && pv.bottom <= pv.sheet + 2 && pv.left >= 0 && pv.right <= 390, JSON.stringify(pv)); await shot(page, 'p03b-peek.png');
    await page.touchscreen.tap(p[0], p[1]); await sleep(400);
    check('and joined with a second tap', await page.evaluate(k => window.__da.strings.fig.e.some(e => e.includes(k)), kk));
    const kk2 = await page.evaluate(k0 => { const n = [...window.__da.strings.nodes.values()].find(n => n.t !== 'pin' && n.key !== k0 && !window.__da.strings.inFig(n.key) && n.x != null && n.y > 30 && n.y < innerHeight * 0.38 && n.x > 30 && n.x < innerWidth - 30); return n ? n.key : null; }, kk);
    if (kk2) {
      const q = await nodeXY(page, kk2); const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: q[0], y: q[1] }] }); await sleep(700); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(600);
      const lp = await page.evaluate(k => ({ tied: window.__da.strings.inFig(k), mode: window.__da.S.mode, place: !!window.__da.S.place }), kk2);
      check('a long press on a knot joins it at once, and makes no record', lp.tied && lp.mode === 'ping' && !lp.place, JSON.stringify(lp));
    }
  } else check('on a phone a knot is looked at above the sheet', false, 'no knot above the sheet');
  await page.evaluate(() => { const da = window.__da; da.toWish(da.S.byId.get(da.S.sel)); }); await sleep(900);
  const w = await page.evaluate(() => { const s = document.querySelector('#w-slip').getBoundingClientRect(); return { face: window.__da.face(), left: s.left, right: s.right, over: document.documentElement.scrollWidth - innerWidth }; });
  check('the slip fits the phone', w.face === 'wish' && w.left >= 0 && w.right <= 390 && w.over <= 0, JSON.stringify(w));
  await shot(page, 'p04-wish.png');
  /* the press on a phone: a finger on bare paper scrolls the strip (the page keeps the touch); on a piece, it moves the piece */
  const tz = await page.evaluate(async () => { const da = window.__da; const wait = ms => new Promise(r => setTimeout(r, ms)); da.closeRecord && da.closeRecord(); da.setOpen(true); da.setView(2); await wait(1500); da.setPane('main'); await wait(900);
    const up = document.querySelector('#zine .upper-canvas'); const r = up.getBoundingClientRect();
    const touch = (x, y) => { const t = new Touch({ identifier: Date.now(), target: up, clientX: x, clientY: y }); const ev = new TouchEvent('touchstart', { touches: [t], targetTouches: [t], changedTouches: [t], bubbles: true, cancelable: true }); up.dispatchEvent(ev); document.dispatchEvent(new TouchEvent('touchend', { touches: [], changedTouches: [t], bubbles: true, cancelable: true })); return ev.defaultPrevented; };
    const bare = touch(r.left + r.width / 2, r.top + Math.min(r.height - 20, 300));
    await da.zineTool('shape'); await wait(300); const o = da.zineObjects().filter(x => x.daKind === 'shape').pop(); const c = o.getCenterPoint(); const k = r.width / 320;
    const onPiece = touch(r.left + c.x * k, r.top + c.y * k); const d = document.querySelector('#zine .desk');
    return { bare, onPiece, block: getComputedStyle(d).display }; });
  check('on a phone a finger on bare paper scrolls the strip; on a piece it moves the piece', tz.bare === false && tz.onPiece === true && tz.block === 'block', JSON.stringify(tz));
  await ctx.close();
} catch (e) { results.push(`FAIL  section phone: ${e.message.split('\n')[0]}`); }

// ───────── a hot day: drinking water and the air temperature now, inside the radar ─────────
if (run('hot')) try {
  const ctx = await newCtx(); await wire(ctx, { tmax: 41, night: 8 }); const page = await ctx.newPage(); watch(page, 'hot');
  await page.goto('https://oan.test/studio'); await ready(page); await sleep(800);
  await tab(page, 0);
  await page.waitForFunction(() => window.__da.S.sensors.length > 0 && window.__da.S.fountains.length > 0, null, { timeout: 30000 }).catch(() => {});
  const hot = await page.evaluate(() => ({ tmax: window.__da.S.wx.tmax, sensors: window.__da.S.sensors.length, fountains: window.__da.S.fountains.length }));
  check('on a day over the heat line, the drinking water and the air temperature arrive', hot.tmax >= 40 && hot.sensors > 0 && hot.fountains > 0, JSON.stringify(hot));
  await ctx.close();
  const ctx2 = await newCtx(); await wire(ctx2, { tmax: 24 }); const p2 = await ctx2.newPage(); watch(p2, 'mild');
  await p2.goto('https://oan.test/studio'); await ready(p2); await tab(p2, 0); await sleep(1500);
  check('on a mild day the water and the air temperature stay away, unless WATER is on (it is, by default)', await p2.evaluate(() => (window.__da.S.sensors.length === 0 && window.__da.S.fountains.length === 0) || window.__da.T4.water));
  await ctx2.close();
} catch (e) { results.push(`FAIL  section hot: ${e.message.split('\n')[0]}`); }

// ───────── no signal: the radar, the five and the examples still stand ─────────
if (run('offline')) try {
  const ctx = await newCtx(); await wire(ctx, { inat: false, ens: false, comOK: false }); const page = await ctx.newPage(); watch(page, 'offline');
  await page.goto('https://oan.test/studio');
  await page.waitForFunction(() => window.__da && window.__da.S.mapReady && document.body.classList.contains('nosignal'), null, { timeout: 60000 });
  await sleep(800); await tab(page, 3); await sleep(400);
  const off = await page.evaluate(() => ({ items: window.__da.life.items.length, five: window.__da.S.heroes.length, sigs: document.querySelectorAll('#sec-board .sig-row, #sec-board .sig-line').length, codes: [...document.querySelectorAll('#sec-board .code')].map(c => c.textContent).join(' ') }));
  check('without a signal the five and the example still stand', off.five === 5 && off.items >= 5 && off.sigs === 1, JSON.stringify(off));
  await ctx.close();
} catch (e) { results.push(`FAIL  section offline: ${e.message.split('\n')[0]}`); }

// ───────── night: as the device is set, or chosen in Settings; the page darkens, the ground dims, a slip stays paper ─────────
if (run('night')) try {
  const ctx = await newCtx(); await wire(ctx, { dark: true }); const page = await ctx.newPage(); watch(page, 'night');
  await page.goto('https://oan.test/studio'); await ready(page, '', true); await settle(page);
  const n0 = await page.evaluate(() => ({ night: document.documentElement.classList.contains('night'), page: getComputedStyle(document.querySelector('#panel')).backgroundColor, ground: getComputedStyle(document.querySelector('.maplibregl-canvas')).filter }));
  check('night, chosen: the page darkens, the ground dims', n0.night && (n0.page.match(/\d+/g) || [255, 255, 255]).slice(0, 3).reduce((x, y) => x + +y, 0) < 160 && /brightness/.test(n0.ground), JSON.stringify(n0));
  await tab(page, 3); await sleep(500); await tap(page, '#ix-night'); await sleep(300);
  const n1 = await page.evaluate(() => ({ night: document.documentElement.classList.contains('night'), kept: JSON.parse(localStorage.getItem('da.prefs')).night, pressed: document.querySelector('#ix-night').getAttribute('aria-pressed') }));
  check('and NIGHT in Settings turns it off, or on, and keeps it', !n1.night && n1.kept === false && n1.pressed === 'false', JSON.stringify(n1));
  await tap(page, '#ix-night'); await sleep(300); await page.evaluate(() => window.__da.openSignal('ex:DA-0RNG')); await sleep(1500);
  const n2 = await page.evaluate(() => ({ night: document.documentElement.classList.contains('night'), slip: getComputedStyle(document.querySelector('#s-slip')).backgroundColor, tty: document.querySelector('#s-slip').classList.contains('tty') }));
  check('a slip stays paper at night, set as the terminal', n2.night && n2.slip === 'rgb(252, 251, 247)' && n2.tty, JSON.stringify(n2));
  /* every tab's icon stands out from its tab at night, pressed or not */
  const tn = await page.evaluate(() => [...document.querySelectorAll('#rail .tab')].map(t => { const rgb = s => { const m = (s.match(/[\d.]+/g) || []).map(Number); const a = m.length > 3 ? m[3] : 1; return m.slice(0, 3).map(v => v * a + 8 * (1 - a)); }; const c = s => rgb(s).reduce((a, b) => a + b, 0); return Math.round(Math.abs(c(getComputedStyle(t).color) - c(getComputedStyle(t).backgroundColor))); }));
  check('at night every tab icon stands out from its tab', tn.every(d => d > 300), JSON.stringify(tn));
  await shot(page, '70-night.png');
  await ctx.close();
} catch (e) { results.push(`FAIL  section night: ${e.message.split('\n')[0]}`); }

// ───────── the field list page ─────────
if (run('field')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'field');
  await page.goto('https://oan.test/studio'); await ready(page); await sleep(600);
  await page.goto('https://oan.test/field.html'); await sleep(900);
  const f = await page.evaluate(() => ({ rows: document.querySelectorAll('#rows tr').length, glyphs: document.querySelectorAll('#tools [data-g]').length, maps: document.querySelectorAll('#rows a[href^="studio#"]').length, overflow: document.documentElement.scrollWidth - innerWidth }));
  check('the field list renders every kind, with links to the map', f.rows >= 200 && f.glyphs >= 30 && f.maps >= 5 && f.overflow <= 0, JSON.stringify(f));
  const hb = []; for (const wd of [1366, 390, 360]) { await page.setViewportSize({ width: wd, height: 800 }); await sleep(150); hb.push(await page.evaluate(() => { const a = document.querySelector('[data-home-back]').getBoundingClientRect(), n = document.querySelector('header .n').getBoundingClientRect(); return Math.round(n.left - (a.left + a.width / 2)); })); hb.push(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)); } await page.setViewportSize({ width: 1440, height: 900 });
  check('the way home stands clear of the count at every width', hb.every((v, i) => i % 2 ? v <= 0 : v >= 12), JSON.stringify(hb));
  const href = await page.evaluate(() => document.querySelector('#rows a[href^="studio#"]').getAttribute('href'));
  await page.goto('https://oan.test/' + href); await ready(page); await sleep(1500);
  const sel = await page.evaluate(() => ({ sel: window.__da.S.sel, face: window.__da.face(), hidden: document.querySelector('#record').hidden }));
  check('a MAP link opens its life on the map', sel.sel != null && !sel.hidden && sel.face === 'front', `${href} → ${JSON.stringify(sel)}`);
  await ctx.close();
} catch (e) { results.push(`FAIL  section field: ${e.message.split('\n')[0]}`); }

// ───────── gatherings from a published sheet ─────────
if (run('events')) try {
  const ctx = await newCtx(); await wire(ctx, { config: BASE_CONFIG.replace("EVENTS_URL: ''", "EVENTS_URL: 'https://sheet.test/events.csv'") }); const page = await ctx.newPage(); watch(page, 'events');
  await page.goto('https://oan.test/studio'); await ready(page); await sleep(800); await tab(page, 0); await sleep(400);
  const ev = await page.evaluate(() => { const da = window.__da; const e = da.S.community.filter(o => String(o.id).startsWith('e:')); const its = da.life.items.filter(it => String(it.o.id).startsWith('e:')); return { n: e.length, title: e[0] && e[0].title, onMap: its.filter(it => da.life.shown(it)).length, gig: its.some(it => it.b.tone === 'event' && it.b.i === 'hug') }; });
  check('a published sheet of gatherings stands on the map, a gig with a hug', ev.n === 2 && ev.title === 'Frog count, Merri Creek' && ev.onMap === 2 && ev.gig, JSON.stringify(ev));
  await page.evaluate(() => { location.hash = 'E01'; }); await sleep(900);
  check('#E01 opens the gathering', await page.evaluate(() => window.__da.S.sel) === 'e:1');
  await ctx.close();
  /* a pop-up's desk: what is typed and not yet saved stays while the page looks for news of the printer; saved, it is as the site has it */
  const dx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(dx); const dk = await dx.newPage(); watch(dk, 'desk'); await dk.clock.install(); let pop = { id: 'cafe', key: 'k1', name: 'Cafe', promo: 'Old words', on: true, private: true, logos: [] }, reads = 0;
  await dk.route(u => new URL(u).pathname === '/api/pop/desk', r => { if (r.request().method() === 'POST') { pop = { ...pop, ...JSON.parse(r.request().postData()).set }; return r.fulfill({ json: { ok: true } }); } reads++; return r.fulfill({ json: { pop, posts: [], printers: [], now: 0 } }); });
  await dk.goto('https://oan.test/desk?d=abc'); await dk.waitForSelector('#desk:not([hidden])'); await dk.fill('#promo', 'New words, half done'); await dk.evaluate(() => document.activeElement.blur()); const r0 = reads; await dk.clock.runFor(31e3); await sleep(400); const p1 = await dk.inputValue('#promo'), looked = reads > r0; await dk.click('#save'); await dk.clock.runFor(1000); await sleep(400); const said = await dk.textContent('#say'), p2 = await dk.inputValue('#promo');
  check('a pop-up\'s desk: words typed and not yet saved are never put back while the page looks for its printer; SAVE keeps them', looked && p1 === 'New words, half done' && said === 'SAVED' && p2 === p1 && pop.promo === p1, JSON.stringify({ looked, p1, said, p2 })); await dx.close();
} catch (e) { results.push(`FAIL  section events: ${e.message.split('\n')[0]}`); }

// ───────── the guide ─────────
if (run('guide')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'guide');
  await page.goto('https://oan.test/guide.html'); await sleep(1400);
  const g = await page.evaluate(() => { const n = s => document.querySelectorAll(s).length; return { key: n('#key li'), kc: n('#kind-colours li'), radar: n('#radar-steps li'), strings: n('#string-steps li'), sounds: n('#snd-lives li') + n('#snd-people li'), refs: n('#outs a[href^="https"]'), wish: n('#wish-slip ol li'), five: n('#five-steps li'), outs: n('#outs li'), degs: n('#degs li'), wins: n('#wins li'), heroes: n('#heroes li'), on: n('#roles-on li'), back: n('#roles-back li'), groups: n('#group-list li'), calls: n('#calls li'), words: document.body.innerText.split(/\s+/).length, sentences: (document.body.innerText.match(/[a-z]{3,}\.(\s|$)/g) || []).length, overflow: document.documentElement.scrollWidth - innerWidth }; });
  check('the guide is a key: the radar, the icons, the strings, the lines, the outputs, the danger, the places, the groups', g.key === 22 && g.kc === 8 && g.radar === 8 && g.strings === 22 && g.sounds === 15 && g.wish === 4 && g.five === 2 && g.outs === 8 && g.refs === 7 && g.degs === 5 && g.wins === 4 && g.heroes === 5 && g.on === 10 && g.back === 14 && g.groups === 6 && g.calls === 9 && g.overflow <= 0, JSON.stringify(g));
  check('the guide is labels, not prose', g.words < 620 && g.sentences === 0, `${g.words} words · ${g.sentences} sentences`);
  await shot(page, '60-guide.png', { fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  check('the guide fits a phone', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0);
  await ctx.close();
} catch (e) { results.push(`FAIL  section guide: ${e.message.split('\n')[0]}`); }

// ───────── the paper sends to the mesh: MESH among the printers, the drawing as one LoRa message for the phone's share sheet (ONLY=paper) ─────────
if (run('paper')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx);
  await ctx.addInitScript(() => { window.__shared = []; window.__sheet = 0; Object.defineProperty(navigator, 'share', { value: () => { window.__sheet++; return Promise.resolve(); }, configurable: true }); Object.defineProperty(navigator, 'clipboard', { value: { writeText: t => { window.__shared.push(t); return Promise.resolve(); } }, configurable: true }); });
  await admin('settings', { meshOn: false });
  const page = await ctx.newPage(); watch(page, 'paper'); await page.goto('https://oan.test/paper'); await page.waitForSelector('#strip'); await sleep(800);
  { await page.click('#nib'); const b0 = await page.locator('#strip').boundingBox(); await page.mouse.move(b0.x + 60, b0.y + 60); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(b0.x + 60 + i * 12, b0.y + 70); await page.mouse.up(); await sleep(300);
    await page.click('#tick'); await sleep(300); const seen = []; for (let i = 0; i < 6; i++) { const t = (await page.textContent('#to b')).trim(); if (seen.includes(t)) break; seen.push(t); await page.click('#to'); await sleep(150); }
    check('PAPER: the mesh is off as built: MESH is not among the printers', seen.length && !seen.includes('MESH'), JSON.stringify(seen)); }
  await admin('settings', { meshOn: true }); await page.goto('https://oan.test/paper'); await page.waitForSelector('#strip'); await sleep(800);
  await page.click('#nib'); const b = await page.locator('#strip').boundingBox();
  await page.mouse.move(b.x + 60, b.y + 60); await page.mouse.down(); for (let i = 1; i <= 20; i++) await page.mouse.move(b.x + 60 + i * 12, b.y + 60 + Math.round(Math.sin(i / 3) * 40)); await page.mouse.up(); await sleep(300);
  await page.click('#tick'); await sleep(300); let to = '';
  for (let i = 0; i < 6 && to !== 'MESH'; i++) { to = (await page.textContent('#to b')).trim(); if (to !== 'MESH') { await page.click('#to'); await sleep(150); } }
  await page.click('#tick'); await sleep(500); const shared = await page.evaluate(() => window.__shared);
  const msg = shared[0] || '', bytes = msg.startsWith('ng1:') ? Buffer.from(msg.slice(4), 'base64url') : Buffer.alloc(0);
  const sheet = await page.evaluate(() => window.__sheet);
  check('PAPER: MESH is among the printers; with it the tick copies the drawing as one mesh message (ng1, its strokes, under 240 characters), never through a share sheet', to === 'MESH' && sheet === 0 && msg.length > 8 && msg.length <= 240 && bytes[0] > 0 && bytes.length > 4, JSON.stringify({ to, msg }));
  await admin('settings', { meshOn: false });
  /* a print with no answer, or a no: said, and the piece is back to print again, the same to the byte, on the wall once; a yes, and the paper is new */
  { const c2 = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(c2); const pg = await c2.newPage(); watch(pg, 'paper-back'); const posts = []; let how = 'lost';
    const A = { full: [503, { error: 'its queue is full' }], wait: [429, { error: 'wait', wait: 41 }], yes: [201, { job: { status: 'queued' } }] };
    await c2.route('**/api/stories', r => { if (r.request().method() !== 'POST') return r.fallback(); posts.push(r.request().postDataJSON()); return how === 'lost' ? r.abort() : r.fulfill({ status: A[how][0], contentType: 'application/json', body: JSON.stringify(A[how][1]) }); });
    await pg.goto('https://oan.test/paper'); await pg.waitForSelector('#strip'); await sleep(600);
    const ink = () => pg.evaluate(() => { const c = document.querySelector('#pv'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n; });
    const inked = async on => { for (let k = 0; k < 60; k++) { if (!!(await ink()) === on) return true; await sleep(100); } return false; };
    /* as on an iPhone, the keys do not take the writing's place: the words under way are part of the print */
    const press = async () => { await pg.evaluate(() => { document.querySelector('#say').textContent = ''; document.querySelector('#tick').click(); }); await sleep(60); await pg.evaluate(() => document.querySelector('#tick').click()); await pg.waitForFunction(() => /[^·]/.test(document.querySelector('#say').textContent), null, { timeout: 30000 }); return pg.evaluate(() => { const s = document.querySelector('#say'); return s.classList.contains('on') ? s.textContent : ''; }); };
    await pg.touchscreen.tap(120, 200); await sleep(200); await pg.keyboard.type('Half made'); await sleep(900); await pg.reload(); await pg.waitForSelector('#strip'); const kept = await inked(true);
    check('PAPER: a half-made piece is there again after a reload', kept);
    await pg.touchscreen.tap(120, 400); await sleep(200); await pg.keyboard.type('and more'); const said = {}, back = {};
    for (const h of ['lost', 'full', 'wait', 'yes']) { how = h; said[h] = await press(); await sleep(900); back[h] = await inked(h !== 'yes'); }
    const wall = await pg.evaluate(() => JSON.parse(localStorage.getItem('da.paper.wall') || '[]').length);
    check('PAPER: sent again after no answer, or a site that broke down, it goes under the same number, so it cannot print twice; sent after a no it is a new send', posts.length === 4 && /^[0-9a-f]{24}$/.test(posts[0].once) && posts[1].once === posts[0].once && posts[3].once !== posts[2].once, JSON.stringify(posts.map(p => p.once)));
    check('PAPER: no answer, a full queue and a wait are each said, and the piece comes back; sent, it is said and the paper is new', said.lost === '×' && /· ×$/.test(said.full) && /· 41s$/.test(said.wait) && /· ✓$/.test(said.yes) && Object.values(back).every(Boolean), JSON.stringify({ said, back }));
    check('PAPER: each try prints the same, with the words still being written, and the piece hangs on the wall once', posts.length === 4 && new Set(posts.map(p => p.escpos)).size === 1 && JSON.parse(posts[0].body).h > 520 && wall === 1, JSON.stringify({ n: posts.length, h: posts[0] && posts[0].body, wall }));
    await sleep(700); await pg.reload(); await pg.waitForSelector('#strip'); await sleep(700); check('PAPER: printed, it is not on the paper again', (await ink()) === 0);
    /* six photographs: longer than the printer takes in greys, so it goes whole in dots */
    const ph = await sharp({ create: { width: 900, height: 1200, channels: 3, background: '#888', noise: { type: 'gaussian', mean: 128, sigma: 40 } } }).jpeg().toBuffer();
    await pg.setInputFiles('#pick', Array.from({ length: 6 }, (_, i) => ({ name: i + '.jpg', mimeType: 'image/jpeg', buffer: ph }))); await inked(true); await sleep(1500); const long = await press(), lp = posts.at(-1);
    check('PAPER: a strip of six photographs is short enough to send', /✓/.test(long) && JSON.parse(lp.body).h > 3600 && lp.escpos.length < 900e3, JSON.stringify({ long, body: lp.body, n: lp.escpos.length })); await c2.close(); }
  await ctx.close();
} catch (e) { results.push(`FAIL  section paper: ${e.message.split('\n')[0]}`); }

// ───────── CLASS: a teacher's card. Played on a phone with no island: names in, species given, locked; a student opens their name
// with their species and ticks this week; a week's words show, the hidden ones only while unlocked (ONLY=class) ─────────
if (run('class')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx, { nocode: true }); const page = await ctx.newPage(); watch(page, 'class'); const sent = [];
  await ctx.addInitScript(() => { try { localStorage.removeItem('da.hm.key'); sessionStorage.removeItem('da.admin'); } catch (e) { /* none */ } });
  await page.route(u => new URL(u).pathname === '/api/stories', r => { sent.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true } }); });
  await page.goto('https://oan.test/class'); await page.waitForSelector('#pane'); await sleep(800);
  const s0 = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('#tabs [data-t]')].map(b => b.textContent).join(), lock: document.getElementById('lk').getAttribute('aria-label'), w: document.querySelector('main').getBoundingClientRect().width }));
  /* a second class, taken away, and back by UNDO */
  await page.click('[data-cadd]'); await page.once('dialog', d => d.accept()); await page.click('[data-do="cdel"]'); await sleep(200); const gone = await page.evaluate(() => document.querySelectorAll('#cls [data-c]').length);
  await page.click('#say [data-undo]'); await sleep(200); const back = await page.evaluate(() => document.querySelectorAll('#cls [data-c]').length);
  await page.click('#cls [data-c="0"]');
  /* this week as the course's first, so a week is open whatever the day */
  await page.click('#tabs [data-t="dates"]'); const mon = await page.evaluate(() => { const t = new Date(new Intl.DateTimeFormat('en-CA', { timeZone: 'Australia/Melbourne' }).format(new Date()) + 'T00:00:00Z'); return new Date(t - ((t.getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); });
  await page.fill('[data-f="start"]', mon); await page.dispatchEvent('[data-f="start"]', 'change'); await page.fill('[data-f="breaks"]', ''); await page.dispatchEvent('[data-f="breaks"]', 'change'); await sleep(200);
  await page.click('#tabs [data-t="students"]'); await page.fill('#names', 'Ada, wombat\nBo\nCy'); await page.click('[data-do="names"]'); await page.click('[data-do="give"]'); await sleep(200);
  const sp = await page.evaluate(() => [...document.querySelectorAll('[data-k="sp"]')].map(i => i.value));
  /* what is said is seen, however long the list */
  await page.evaluate(() => { const d = document.createElement('div'); d.id = 'tall'; d.style.height = '2400px'; document.getElementById('pane').after(d); }); await page.click('[data-do="give"]').catch(() => {}); 
  const seen = await page.evaluate(() => { const s = document.getElementById('say'); if (!s.textContent) s.textContent = 'HERE'; scrollTo(0, 0); const r = s.getBoundingClientRect(); document.getElementById('tall').remove(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; });
  check('CLASS: what is said is held at the foot of the screen, however long the class', seen[1] <= seen[2] && seen[0] > 0, JSON.stringify(seen));
  /* week 1: its name, its code, its reading; words shown and words hidden; a PDF on this phone, drawn as pages */
  await page.click('#tabs [data-t="content"]'); await page.fill('[data-wf="n"]', 'Kelp'); await page.dispatchEvent('[data-wf="n"]', 'change'); await page.fill('[data-wf="code"]', 'tide'); await page.dispatchEvent('[data-wf="code"]', 'change');
  await page.fill('[data-wf="read"]', 'Chapter one of the book.'); await page.dispatchEvent('[data-wf="read"]', 'change');
  await page.click('[data-add="text"]'); await page.fill('[data-k="t"]', 'Bring a printer.'); await page.dispatchEvent('[data-k="t"]', 'change');
  await page.click('[data-add="text"]'); await page.locator('[data-k="t"]').nth(1).fill('Only for me.'); await page.dispatchEvent('[data-k="t"] >> nth=1', 'change'); await page.click('[data-hide="1"]'); await sleep(200);
  await page.click('[data-add="file"]'); const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('[data-up="2"]')]); await fc.setFiles({ name: 'week1.pdf', mimeType: 'application/pdf', buffer: pdf }); await page.waitForSelector('.pdfv canvas', { timeout: 15000 }).catch(() => {});
  const pages = await page.evaluate(() => document.querySelectorAll('.pdfv canvas').length); const wrap = await page.evaluate(() => getComputedStyle(document.querySelector('.wk')).flexWrap);
  await shot(page, 'class-edit.png');
  await page.click('#lk'); await sleep(300); const content = await page.evaluate(() => document.getElementById('pane').textContent);
  await page.click('#tabs [data-t="students"]'); await page.click('[data-who]'); await page.fill('#sp', 'koala'); await page.click('[data-do="in"]'); await sleep(200); const no = await page.textContent('#say');
  await page.fill('#sp', 'Wombat'); await page.click('[data-do="in"]'); await sleep(200); await page.fill('#wc', 'nope'); await page.click('[data-do="here"]'); await sleep(200); const nocode = await page.textContent('#say');
  await page.fill('#wc', 'Tide'); await page.click('[data-do="here"]'); await sleep(200);
  const s1 = await page.evaluate(() => ({ weeks: [...document.querySelectorAll('.wl')].map(r => r.textContent).slice(0, 2), sp: /WOMBAT/.test(document.getElementById('pane').textContent), tick: (document.querySelector('[data-who] i') || {}).textContent, lock: document.getElementById('lk').hidden }));
  await page.click('[data-do="slip"]'); await sleep(800); await page.fill('#ln', '888'); await page.click('[data-do="link"]'); await sleep(200); const linked = await page.textContent('#say');
  await shot(page, 'class-student.png');
  check('CLASS (no island, on this phone): three tabs and a lock, 80 mm wide; a class taken away comes back by UNDO; names in with a species each; the weeks wrap; a week named, coded, with its reading; a PDF drawn as pages; locked, a student opens their name with their species in any case (the wrong one refused), ticks this week only with its code, sees their weeks, prints this week\'s slip and links 888; never sees a species; hidden content left out',
    s0.tabs === 'STUDENTS,CONTENT,DATES' && s0.lock === 'UNLOCKED' && s0.w <= 420 && gone === 1 && back === 2 && sp.length === 3 && sp[0] === 'WOMBAT' && sp.every(Boolean) && new Set(sp).size === 3 && wrap === 'wrap' && pages >= 1
    && /Bring a printer/.test(content) && /Chapter one/.test(content) && /KELP|Kelp/.test(content) && !/Only for me/.test(content) && /NOT THAT SPECIES/.test(no) && /CODE/.test(nocode) && /WEEK 1 · Kelp✓/.test(s1.weeks[0]) && !s1.sp && s1.tick === '✓' && sent.length === 1 && /LINKED · 888/.test(linked),
    JSON.stringify({ s0, gone, back, sp, wrap, pages, content: content.slice(0, 160), no, nocode, s1, sent: sent.length, linked }));
  /* what a teacher types is kept: names half in when a tab is looked at or the page reloaded; a tap on a key straight after typing a week's name is not lost */
  await page.click('#lk'); await page.click('#tabs [data-t="students"]'); await page.fill('#names', 'Dee\nEli'); await page.click('#tabs [data-t="dates"]'); await page.click('#tabs [data-t="students"]'); const nm1 = await page.inputValue('#names'); await page.reload(); await page.waitForSelector('#names'); const nm2 = await page.inputValue('#names');
  await page.click('#tabs [data-t="content"]'); const it0 = await page.locator('#pane [data-ix]').count(); await page.click('[data-wf="n"]'); await page.fill('[data-wf="n"]', 'Salt'); await page.click('[data-add="link"]'); await sleep(200); const it1 = await page.locator('#pane [data-ix]').count();
  await page.locator('[data-wf="copy"]').pressSequentially('half a line'); await page.reload(); await page.waitForSelector('[data-wf="copy"]'); const cp = await page.inputValue('[data-wf="copy"]');
  check('CLASS: names typed and not yet added stay through a tab and a reload; a key tapped straight after a week\'s name does its work; a line half typed is there after a reload', nm1 === 'Dee\nEli' && nm2 === 'Dee\nEli' && it1 === it0 + 1 && cp === 'half a line', JSON.stringify({ nm1, nm2, it0, it1, cp }));
  /* an island's keeper with no signal: the edit waits on this phone and goes up when the site answers */
  let doc = { locked: false, classes: [{ id: 'c1', name: 'CLASS', start: '2030-03-04', weeks: 12, breaks: [], wk: {}, students: [], content: {}, dates: [] }] }, down = true, posts = 0;
  const cx = await newCtx({ viewport: { width: 390, height: 844 } }); await wire(cx, { nocode: true }); await cx.addInitScript(() => localStorage.setItem('da.hm.key', JSON.stringify('k'.repeat(24)))); const kp = await cx.newPage(); watch(kp, 'class keeper');
  await kp.route(u => new URL(u).pathname === '/api/class', r => { if (r.request().method() === 'POST') { if (down) return r.abort(); posts++; doc = JSON.parse(r.request().postData()).doc; } return r.fulfill({ json: { own: true, isle: 'here', doc, marks: [], links: [] } }); });
  await kp.goto('https://oan.test/class'); await kp.waitForSelector('[data-f="name"]'); await kp.fill('[data-f="name"]', 'Tuesday group'); await kp.click('#tabs [data-t="content"]'); await sleep(900); const w1 = await kp.textContent('#say'); await kp.click('#tabs [data-t="students"]'); await kp.reload(); await kp.waitForSelector('[data-f="name"]'); const w2 = await kp.inputValue('[data-f="name"]'); down = false; await kp.evaluate(() => dispatchEvent(new Event('online'))); await sleep(900);
  check('CLASS: a keeper\'s edit made with no signal waits on the phone and goes up when there is one', /NOT SAVED/.test(w1) && w2 === 'Tuesday group' && posts >= 1 && doc.classes[0].name === 'Tuesday group', JSON.stringify({ w1, w2, posts, name: doc.classes[0].name })); await cx.close();
  await ctx.close();
} catch (e) { results.push(`FAIL  section class: ${e.message.split('\n')[0]}`); }

// ───────── the book club: another island's hero card (ONLY=bookclub) ─────────
if (run('bookclub')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'bookclub');
  const titles = ['The Waves', 'Middlemarch', 'Beloved', 'The Rings of Saturn', 'Housekeeping', 'Austerlitz', 'Stoner', 'The Hours'];
  const fake = { g: g => ({ g, books: Array.from({ length: 100 }, (_, i) => ['OL' + (1000 + i) + 'W', i < titles.length ? titles[i] : 'A Book ' + (i + 1), 'An Author ' + (i % 7), 1900 + i, 200 - i, i === 1 ? 'middlemarch00elio' : '']) }),
    w: id => ({ w: id, d: 'A town, a marriage, a slow reckoning. Set in the years before the Reform Act, it follows a young idealist and a doctor whose ambitions meet the provinces. ' + 'The town watches and the town talks; every hope is weighed against the rent and the weather and the long memory of neighbours. '.repeat(12) + 'LAST WORDS OF THE SUMMARY.', f: 'Miss Brooke had that kind of beauty which seems to be thrown into relief by poor dress.', pp: 880, ia: '' }),
    q: t => ({ book: ['OL9999W', t.split(' ').slice(0, 2).join(' '), 'Looked Up', 2021, 3, ''], f: 'Dawno temu w jednym ze starych rezerwatów lasu bukowego w moim rewirze zobaczyłem osobliwe omszałe kamienie.' }) };
  let asks = 0, stories = [];
  await page.route(u => new URL(u).pathname === '/api/bookclub', r => { asks++; const q = new URL(r.request().url()).searchParams; if (q.has('g')) return r.fallback(); return r.fulfill({ json: q.has('w') ? fake.w(q.get('w')) : fake.q(q.get('q')) }); });
  await page.route(u => new URL(u).pathname === '/api/stories', r => { stories.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true, job: { status: 'queued' } } }); });
  await admin('settings', { bookclub: '# SUMMER GUIDE\nThe Bee Sting | Paul Murray | a family, a fall\nThe Covenant of Water | Abraham Verghese' });
  const t0 = Date.now(); await page.goto('https://oan.test/bookclub'); await page.waitForSelector('.list li', { timeout: 8000 }); const ms = Date.now() - t0;
  const s1 = await page.evaluate(() => ({ keys: document.querySelectorAll('#keys .k').length, modes: [...document.querySelectorAll('#modes .k')].map(k => k.textContent), rows: document.querySelectorAll('.list li').length, parts: [...document.querySelectorAll('.cat .part')].map(h => h.textContent).join(), groups: [...document.querySelectorAll('#keys .kg')].map(g => g.textContent).join(), nonfic: [...document.querySelectorAll('#keys > *')].findIndex(e => e.textContent === 'ESSAYS') > [...document.querySelectorAll('#keys > *')].findIndex(e => e.textContent === 'GRAPHIC NOVELS'), nums: document.querySelectorAll('.it .n').length + [...document.querySelectorAll('#keys .k')].filter(k => getComputedStyle(k, '::before').content !== 'none' && getComputedStyle(k, '::before').content !== 'normal').length, sub: document.querySelectorAll('.cat .sub').length, h1: document.querySelector('.cat h1').textContent, lcd: document.querySelector('#lcd2').textContent, name: document.querySelector('#nm').textContent, wide: document.documentElement.scrollWidth - innerWidth }));
  check('BOOK CLUB opens on a genre at once: twenty-one genre keys, four modes, its books in two parts (FULL BOOKS, SUMMARIES), no numbers or counts, the name at the top, fitting a phone', ms < 5000 && s1.keys === 21 && s1.modes.length === 4 && s1.rows >= 15 && s1.parts === 'FULL BOOKS,SUMMARIES' && s1.groups === 'FICTION,NON-FICTION' && s1.nonfic && s1.nums === 0 && s1.sub === 0 && s1.h1 === 'FICTION' && s1.name === 'EFTPOS BOOK CLUB' && s1.wide <= 0, JSON.stringify({ ms, ...s1 }));
  await page.click('.list li:nth-child(2) .it'); await page.waitForFunction(() => document.querySelector('#pre .desc') && document.querySelector('#pre canvas').height > 300, null, { timeout: 8000 });
  const pv = await page.evaluate(() => ({ first: document.querySelector('#pre .first').textContent, read: !!document.querySelector('#pre a[href*="gutenberg.org/ebooks/search"]'), more: !!document.querySelector('#pre a[href$="/works/OL9999W"]'), t: document.querySelector('.list li.on .t').textContent, y: document.querySelector('.list li.on .y').textContent, slip: [document.querySelector('#pre canvas').width, document.querySelector('#pre canvas').height] }));
  check('a book opened shows its first line, its description, its sample slip at the printer\'s width, and FULL BOOK where it is free to read whole', pv.t === 'Robinson Crusoe' && pv.y === '1719' && /Miss Brooke/.test(pv.first) && pv.read && pv.more && pv.slip[0] === 512 && pv.slip[1] > 500, JSON.stringify(pv));
  await shot(page, 'bookclub-phone.png');
  const prv = await page.evaluate(() => ({ en: !/Dawno/.test(document.getElementById('pre').textContent) && /Miss Brooke/.test(document.getElementById('pre').textContent) }));
  stories.length = 0; await page.click('#pre [data-do="print"]'); await page.waitForFunction(() => /SENT/.test(document.querySelector('#say').textContent), null, { timeout: 8000 }).catch(() => {}); await sleep(500);
  const rasterH = b64 => { const r = Buffer.from(b64 || '', 'base64'); let h = 0, w = 0; for (let i = 0; i + 7 < r.length; i++) if (r[i] === 0x1D && r[i + 1] === 0x76 && r[i + 2] === 0x30) { w = (r[i + 4] + r[i + 5] * 256) * 8; h += r[i + 6] + r[i + 7] * 256; i += 7 + (r[i + 4] + r[i + 5] * 256) * (r[i + 6] + r[i + 7] * 256); } return { h, w }; };
  const pr = stories[0] ? rasterH(stories[0].escpos) : { h: 0, w: 0 }, cv = await page.evaluate(() => document.querySelector('#pre canvas').height), cvAt = pr.w ? cv * pr.w / 512 : cv;
  check('a book\'s lines are English only (an edition\'s first line in another language is left out); the preview stops short, the print carries the whole summary', prv.en && pr.h > cvAt * 1.4, JSON.stringify({ prv, print: pr, preview: Math.round(cvAt) }));
  stories.length = 0;
  await page.click('#pre [data-do="pick"]'); await page.click('.list li:nth-child(3) .it'); await page.waitForSelector('#pre [data-do="pick"]'); await page.click('#pre [data-do="pick"]');
  await page.click('#all'); await page.waitForFunction(() => /SENT · 2/.test(document.querySelector('#say').textContent), null, { timeout: 8000 });
  const job = stories[0], raw = Buffer.from(job.escpos, 'base64'); let cuts = 0; for (let i = 0; i + 1 < raw.length; i++) if (raw[i] === 0x1D && raw[i + 1] === 0x56) cuts++;
  check('PRINT SELECTED sends the two selected as one job, a cut after each, one-bit and plain (no stored settings)', stories.length === 1 && cuts === 2 && job.from === 'bookclub' && !raw.includes(Buffer.from([0x1D, 0x28, 0x45])) && !raw.includes(Buffer.from([0x1D, 0x28, 0x4C])), JSON.stringify({ n: stories.length, cuts, bytes: raw.length }));
  /* the answer lost on its way back: the same print sent again goes under the same number (the site prints it once); sent again after an answer, a new one */
  { const on = [], lose = r => { on.push(JSON.parse(r.request().postData()).once); return on.length === 1 ? r.abort() : r.fulfill({ status: 201, json: { ok: true } }); }, go = async re => { await page.waitForFunction(() => !document.querySelector('#all').disabled); await page.click('#all'); await page.waitForFunction(x => new RegExp(x).test(document.querySelector('#say').textContent), re, { timeout: 8000 }).catch(() => {}); await sleep(300); };
    if (!await page.evaluate(() => document.querySelectorAll('.list li [aria-pressed="true"], .list li.on').length)) await page.click('#pre [data-do="pick"]').catch(() => {});
    await page.route('**/api/stories', lose); await go('NOT SENT'); await go('SENT · '); await go('SENT · '); await page.unroute('**/api/stories', lose);
    check('a print whose answer was lost, sent again, is the same print; the next one is its own', on.length === 3 && /^[0-9a-f]{24}$/.test(on[0]) && on[1] === on[0] && on[2] !== on[0], JSON.stringify(on)); }
  await page.click('#modes [data-m="lists"]'); await page.waitForSelector('.list li'); const li = await page.evaluate(() => ({ h1: document.querySelector('.cat h1').textContent, rows: [...document.querySelectorAll('.list .t')].map(t => t.textContent) }));
  await page.click('.list li:nth-child(1) .it'); await page.waitForFunction(() => document.querySelector('#pre .first'), null, { timeout: 8000 });
  await page.waitForFunction(() => document.querySelector('#pre .desc'), null, { timeout: 8000 }); const ln = await page.evaluate(() => ({ note: document.querySelector('#pre .note').textContent, first: document.querySelector('#pre .first').textContent }));
  check('LISTS: the lists the approval page holds; a book looked up when opened, the keeper\'s note kept above its first line', li.h1 === 'SUMMER GUIDE' && li.rows.join() === 'The Bee Sting,The Covenant of Water' && ln.note === 'a family, a fall' && ln.first.length > 10, JSON.stringify({ li, ln }));
  await page.click('#modes [data-m="publish"]'); await page.click('#keys [data-kind="POEM"]'); await page.fill('#p-t', 'Low Tide'); await page.fill('#p-by', 'A Reader'); await page.fill('#p-b', 'The water leaves\nwhat it was holding.');
  await page.waitForTimeout(400); const pub = await page.evaluate(() => ({ h: document.querySelector('#p-c').height, all: document.querySelector('#all').disabled }));
  await page.click('#p-keep'); await page.click('#all'); await page.waitForFunction(() => /SENT · 1/.test(document.querySelector('#say').textContent), null, { timeout: 8000 });
  check('PUBLISH: a poem set as a slip as it is written, kept on the phone, and printed', pub.h > 300 && pub.all === false && stories.length === 2 && stories[1].from === 'bookclub' && JSON.parse(stories[1].body).type === 'publish' && (await page.evaluate(() => JSON.parse(localStorage.getItem('da.club.mine')).length)) === 1, JSON.stringify(pub));
  await shot(page, 'bookclub-publish.png');
  await page.unroute(u => new URL(u).pathname === '/api/bookclub'); await page.route(u => new URL(u).pathname === '/api/bookclub', r => r.abort());
  await page.evaluate(() => localStorage.setItem('da.club.mode', 'genres')); await page.reload(); await page.waitForSelector('.list li', { timeout: 8000 }).catch(() => {});
  check('with no internet, the genre read before opens from what the phone kept', (await page.evaluate(() => document.querySelectorAll('.list li').length)) === s1.rows);
  await page.setViewportSize({ width: 1280, height: 860 }); await page.reload(); await page.waitForSelector('.list li'); await page.click('.list li:nth-child(1) .it'); await page.waitForSelector('#pre canvas'); await page.waitForTimeout(500); await shot(page, 'bookclub-desk.png');
  await page.goto('https://oan.test/'); await sleep(1500);
  check('the card stands in the custom nine beside SPECIES LIST', await page.evaluate(() => !!document.querySelector('[data-id="bookclub"]') || (window.__da && JSON.stringify(window.__da).includes('bookclub'))));
  /* the genre chosen last is in sight when the page opens on a phone */
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('https://oan.test/bookclub'); await page.evaluate(() => { localStorage.setItem('da.club.g', '"travel"'); localStorage.setItem('da.club.mode', '"genres"'); }); await page.reload(); await sleep(600);
  const gk = await page.evaluate(() => { const k = document.querySelector('#keys [data-g="travel"]').getBoundingClientRect(); return [Math.round(k.left), Math.round(k.right)]; }); await page.evaluate(() => localStorage.setItem('da.club.g', '"fiction"')); check('BOOK CLUB: come back to, the genre chosen last is in sight among its keys', gk[0] >= 0 && gk[1] <= 390, JSON.stringify(gk));
  /* a stack too big for one job goes as several, each one the site takes (its limit is 900 kB a job) */
  await page.route(u => new URL(u).pathname === '/api/bookclub', r => { const q = new URL(r.request().url()).searchParams; return q.has('g') ? r.fallback() : r.fulfill({ json: q.has('w') ? fake.w(q.get('w')) : fake.q(q.get('q')) }); });
  await page.setViewportSize({ width: 390, height: 844 }); await page.goto('https://oan.test/bookclub'); await page.waitForSelector('.list li'); const long = 'The town watches and the town talks; every hope is weighed against the rent. '.repeat(24);
  await page.evaluate(d => localStorage.setItem('da.club.picked', JSON.stringify(Array.from({ length: 9 }, (_, i) => ({ id: 'OL' + i + 'W', t: 'Book ' + i, a: 'A Writer', y: 1900 + i, e: 0, ia: '', g: 'fiction', n: i, f: '', d, note: '', pp: '' })))), long);
  await page.reload(); await page.waitForSelector('.list li'); stories.length = 0; await page.click('#all'); await page.waitForFunction(() => /^(SENT|NOT SENT)/.test(document.querySelector('#say').textContent), null, { timeout: 20000 }).catch(() => {});
  const cutsOf = b64 => { const r = Buffer.from(b64, 'base64'); let n = 0; for (let i = 0; i + 1 < r.length; i++) { if (r[i] === 0x1D && r[i + 1] === 0x76 && r[i + 2] === 0x30) i += 7 + (r[i + 4] + r[i + 5] * 256) * (r[i + 6] + r[i + 7] * 256); else if (r[i] === 0x1D && r[i + 1] === 0x56) n++; } return n; };
  const st9 = { jobs: stories.length, big: Math.max(...stories.map(s => s.escpos.length)), slips: stories.reduce((a, s) => a + cutsOf(s.escpos), 0), say: await page.textContent('#say') };
  check('PRINT SELECTED with nine long books: every slip goes, in jobs the printer\'s limit takes', st9.slips === 9 && st9.big <= 900e3 && /SENT · 9/.test(st9.say), JSON.stringify(st9));
  /* PUBLISH: a long essay is printed to its last word; a draft half written is kept when a kept piece is opened, its kind with it; the site's words arriving do not take the keyboard away */
  await page.evaluate(() => { localStorage.setItem('da.club.mode', '"publish"'); localStorage.setItem('da.club.draft', '{}'); localStorage.setItem('da.club.mine', JSON.stringify([{ kind: 'ESSAY', title: 'Kept one', by: '', body: 'Already on the shelf.', at: 1 }])); });
  let slowSet; await page.route(u => new URL(u).pathname === '/api/settings', async r => { await new Promise(z => { slowSet = z; }); await r.fulfill({ json: {} }); });
  await page.reload(); await page.waitForSelector('#p-b'); await page.click('#keys [data-kind="POEM"]'); await page.fill('#p-t', 'Half written'); await page.fill('#p-b', 'A line not kept yet'); await page.focus('#p-b'); await sleep(200); slowSet(); await sleep(500);
  const wr = { focus: await page.evaluate(() => document.activeElement.id) }; await page.unroute(u => new URL(u).pathname === '/api/settings'); await page.reload(); await page.waitForSelector('#p-b'); await sleep(400);
  wr.kind = await page.evaluate(() => document.querySelector('#keys [aria-pressed="true"]').textContent); await page.click('#mine li:last-child .it'); await sleep(200); wr.now = await page.inputValue('#p-t'); wr.shelf = await page.evaluate(() => [...document.querySelectorAll('#mine .t')].map(t => t.textContent).join());
  check('PUBLISH: a piece half written is never lost: its kind is there after a reload, opening another from MY SHELF puts it on the shelf first, and the site answering late leaves the cursor where it is', wr.focus === 'p-b' && wr.kind === 'POEM' && wr.now === 'Kept one' && /Half written/.test(wr.shelf), JSON.stringify(wr));
  await page.fill('#p-t', 'Long'); await page.fill('#p-b', Array.from({ length: 90 }, () => 'The water leaves what it was holding and the shore keeps the shape of it for a while, as anyone would who was left like that, and then it too lets go. ').join('\n').slice(0, 13900)); await sleep(500);
  stories.length = 0; await page.click('#all'); await page.waitForFunction(() => /^(SENT|NOT SENT)/.test(document.querySelector('#say').textContent), null, { timeout: 20000 }).catch(() => {}); const es = { h: stories.reduce((a, s) => a + rasterH(s.escpos).h, 0), big: Math.max(...stories.map(s => s.escpos.length)), jobs: stories.length };
  check('PUBLISH: a long essay prints to its end, as more than one slip where one is too long to send', es.h > 9400 && es.big <= 900e3 && es.jobs > 1, JSON.stringify(es));
  /* one's own book: each kind it says it reads, as they really come (an old encoding, a poem's lines, a chapter called discovery, no spaces at all), and what is not a book is said to be so */
  const zip = files => { const L = [], C = []; let at = 0; for (const [n, t] of files) { const nb = Buffer.from(n), raw = Buffer.from(t), d = zlib.deflateRawSync(raw), h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(nb.length, 26);
      const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(nb.length, 28); c.writeUInt32LE(at, 42); L.push(h, nb, d); C.push(c, nb); at += 30 + nb.length + d.length; }
    const cd = Buffer.concat(C), e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(files.length, 8); e.writeUInt16LE(files.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(at, 16); return Buffer.concat([...L, cd, e]); };
  const para = 'It was the kind of morning that had not made up its mind. '.repeat(7), W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const epub = zip([['META-INF/container.xml', '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/c.opf"/></rootfiles></container>'],
    ['OEBPS/c.opf', '<package xmlns="http://www.idpf.org/2007/opf" xmlns:dc="http://purl.org/dc/elements/1.1/"><metadata><dc:title>Tide Book</dc:title><dc:creator>A Writer</dc:creator></metadata><manifest><item id="a" href="cover.xhtml"/><item id="b" href="ch1.xhtml"/><item id="c" href="discovery.xhtml"/></manifest><spine><itemref idref="a"/><itemref idref="b"/><itemref idref="c"/></spine></package>'],
    ['OEBPS/cover.xhtml', '<html><body><p>COVERPAGE</p></body></html>'], ['OEBPS/ch1.xhtml', '<html><body><p>' + para + '</p></body></html>'], ['OEBPS/discovery.xhtml', '<html><body><p>FOUND AT LAST. ' + para + '</p></body></html>']]);
  const docx = zip([['word/document.xml', `<w:document ${W}><w:body><w:p><w:r><w:t>low</w:t><w:br/><w:t>tide</w:t><w:tab/><w:t>early</w:t></w:r></w:p><w:p><w:r><w:t>${para}</w:t></w:r></w:p></w:body></w:document>`], ['docProps/core.xml', '<x/>']]);
  const odt = zip([['content.xml', `<office:document-content xmlns:office="urn:oasis:names:tc:opendocument:xmlns:office:1.0" xmlns:text="urn:oasis:names:tc:opendocument:xmlns:text:1.0"><office:body><office:text><text:p>low<text:line-break/>tide<text:tab/>early</text:p></office:text></office:body></office:document-content>`], ['meta.xml', '<x/>']]);
  const fb2 = Buffer.concat([Buffer.from('<?xml version="1.0" encoding="windows-1251"?><FictionBook xmlns="http://www.gribuser.ru/xml/fictionbook/2.0"><description><title-info><book-title>Fb</book-title></title-info></description><body><section><p>'), Buffer.from([0xCF, 0xF0, 0xE8, 0xE2, 0xE5, 0xF2]), Buffer.from('</p><poem><stanza><v>a verse of it</v></stanza></poem></section></body></FictionBook>')]);
  const shelf = await ctx.newPage(); watch(shelf, 'own book'); await shelf.route(u => new URL(u).pathname === '/api/book', r => r.abort()); await shelf.goto('https://oan.test/cart?c=book'); await shelf.waitForSelector('#opts [data-a="add"]'); await sleep(800);
  const add = async (name, buffer) => { const [fc] = await Promise.all([shelf.waitForEvent('filechooser'), shelf.click('#opts [data-a="add"]')]); await shelf.evaluate(() => { window.__d = null; }); await fc.setFiles({ name, mimeType: 'application/octet-stream', buffer }); await shelf.waitForFunction(() => !/· · ·/.test(document.getElementById('st').textContent), null, { timeout: 15000 }).catch(() => {}); await sleep(300);
    return shelf.evaluate(() => new Promise(ok => { const st = document.getElementById('st').textContent, q = indexedDB.open('da-books', 1); q.onupgradeneeded = () => q.result.createObjectStore('b', { keyPath: 'id' }); q.onsuccess = () => { const g = q.result.transaction('b').objectStore('b').getAll(); g.onsuccess = () => { const l = g.result.sort((a, b) => b.when - a.when), sel = document.querySelector('#pick select'); q.result.close(); ok({ st, n: l.length, t: l[0] ? l[0].title : '', p: l[0] ? l[0].paras.join('|') : '', shown: sel && sel.selectedOptions[0] ? sel.selectedOptions[0].textContent : '', go: document.getElementById('paper').classList.contains('has') }); }; }; })); };
  const own = { epub: await add('tide.epub', epub), docx: await add('a.docx', docx), odt: await add('b.odt', odt), fb2: await add('c.fb2', fb2), txt: await add('caf.txt', Buffer.from([0x63, 0x61, 0x66, 0xE9, 0x20, 0x92, 0x73])), bare: await add('saved book', epub) }, n0 = own.bare.n;
  const bad = { pdf: await add('d.pdf', Buffer.from('%PDF-1.4\n%\u00e2\u00e3 stream \u0000\u0001\u0002 endstream')), broken: await add('e.epub', epub.subarray(0, 300)), none: await add('f.txt', Buffer.from('  \n ')) };
  check('a reader\'s own book, with no internet: EPUB, Word, ODT, FB2 and text each opened at once with every word (a chapter named discovery, line breaks between words, an old encoding, a poem\'s lines, a book saved with no ending to its name)',
    /ADDED · Tide Book/.test(own.epub.shown) && own.epub.go && /FOUND AT LAST/.test(own.epub.p) && !/COVERPAGE/.test(own.epub.p) && /^low tide early\|/.test(own.docx.p) && own.odt.p === 'low tide early' && own.fb2.p === 'Привет|a verse of it' && own.txt.p === 'café ’s' && own.bare.t === 'Tide Book', JSON.stringify(own).slice(0, 900));
  check('a file that is not a book, or a broken one, is said to be so and never kept as one', bad.none.n === n0 && [bad.pdf, bad.broken].every(b => b.st === 'UNREAD') && bad.none.st === 'EMPTY', JSON.stringify(Object.fromEntries(Object.entries(bad).map(([k, v]) => [k, [v.st, v.n]]))));
  await add('g.txt', Buffer.from('潮'.repeat(9000) + 'END')); await sleep(300); const cj = await shelf.evaluate(() => { const cv = document.querySelector('#paper canvas'), d = cv.getContext('2d').getImageData(0, 200, cv.width, Math.min(cv.height - 200, 1200)).data; let rows = 0; for (let y = 0; y < d.length / 4 / cv.width; y++) { let ink = 0; for (let x = 20; x < 480; x++) if (d[(y * cv.width + x) * 4] < 128) ink++; if (ink > 40) rows++; } return { rows, pages: document.querySelectorAll('#pick select')[1].options.length }; });
  check('a book with no spaces in it is set line under line, page after page, none of it running off the paper', cj.rows > 300 && cj.pages >= 2, JSON.stringify(cj));
  await shot(shelf, 'book-own.png'); await shelf.close();
  await admin('settings', { bookclub: '' }); await ctx.close();
} catch (e) { results.push(`FAIL  section bookclub: ${e.message.split('\n')[0]}`); }

// ───────── the course cards: each week its own colours and scene; the example under a field shown whole; the paper beside it on a desk (ONLY=courses) ─────────
if (run('courses')) try {
  const ctx = await newCtx({ viewport: { width: 1280, height: 800 } }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'courses');
  const wk = (n, x) => ({ n: 'N' + n, q: 'Question ' + n + '?', d: 'Do ' + n + '.', l: 'Holds ' + n + '.', k: 'Leaves ' + n + '.', s: ['question ' + n, 'WHO  [one group of people | e.g. night-shift cleaners at Southern Cross, on the long walk home' + x + ']', 'PLACE [where you stood]'], a: n === 1 ? ['Which group of people will you work for?'] : [], o: n === 1 ? 'Why do you think it happens?' : '' });
  await admin('settings', { courses: JSON.stringify([{ id: 'sis', name: 'Course A', look: 'sis', weeks: Array.from({ length: 12 }, (_, i) => wk(i + 1, '')) }, { id: 'fai', name: 'Course B', look: 'fai', weeks: Array.from({ length: 12 }, (_, i) => wk(i + 1, '')) }]) });
  await page.goto('https://oan.test/courses#sis-1'); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 1?', null, { timeout: 8000 });
  const look = () => page.evaluate(() => { const b = document.getElementById('board'), cs = getComputedStyle(b); return { bg: cs.backgroundColor, wn: document.getElementById('wn').textContent, plate: document.querySelector('#art svg').innerHTML.length, lines: [...document.querySelectorAll('#open p')].map(p => p.className).join(), pr: document.getElementById('print').getBoundingClientRect(), last: document.querySelector('#open p:last-child').getBoundingClientRect().bottom }; });
  const a = await look(); await page.evaluate(() => { location.hash = '#sis-6'; }); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 6?'); await sleep(800); const b = await look();
  await page.evaluate(() => { location.hash = '#fai-6'; }); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 6?' && /6$/.test(document.getElementById('wn').textContent) && getComputedStyle(document.getElementById('board')).backgroundColor !== ''); await sleep(800); const c = await look();
  check('each week its own colours and scene: week one, week six and the other course\'s week six all differ; the week said plainly above its question (WEEK 1), no name made up for it; what to do, what holds it and what it leaves told apart', new Set([a.bg, b.bg, c.bg]).size === 3 && a.wn === 'WEEK 1' && b.wn === 'WEEK 6' && a.plate > 2000 && a.lines === 'd,l,k', JSON.stringify({ a: [a.bg, a.wn, a.lines], b: b.bg, c: c.bg }));
  check('on a desk, START YOUR PRINT sits just under the lines, not at the foot of the page', a.pr.top - a.last < 80 && a.pr.bottom < 700, JSON.stringify({ gap: Math.round(a.pr.top - a.last), bottom: Math.round(a.pr.bottom) }));
  await page.evaluate(() => { location.hash = '#sis-1'; }); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 1?');
  await page.click('#print'); await page.waitForSelector('#mk:not([hidden]) #mki');
  const m = await page.evaluate(() => { const eg = document.querySelector('#mkf .eg'), cv = document.getElementById('mkc').getBoundingClientRect(), f = document.getElementById('mkf').getBoundingClientRect(), i = document.getElementById('mki');
    return { lab: document.querySelector('#mkf .lab').textContent, eg: eg && eg.textContent, egFits: eg && eg.scrollWidth <= eg.clientWidth + 1, ph: i.getAttribute('placeholder') || '', cvW: cv.width, cvL: cv.left, cvR: cv.right, fL: f.left, fT: f.top, cvT: cv.top }; });
  check('each step asked in the week\'s own plain question, its example shown whole under it, never cut short inside the box', m.lab === 'Which group of people will you work for?' && m.eg === 'e.g. night-shift cleaners at Southern Cross, on the long walk home' && m.egFits && !m.ph, JSON.stringify(m));
  check('on a desk, the paper is large and stands beside the field near the middle, both from the top', m.cvW >= 360 && m.cvR < 640 && m.cvR > 520 && m.fL > 640 && m.fT < 260 && m.cvT < 140, JSON.stringify(m));
  await page.type('#mki', 'night cleaners'); await page.keyboard.press('Enter'); await page.waitForFunction(() => /PLACE|where you stood/.test(document.querySelector('#mkf .lab').textContent));
  check('Enter in a one-line field goes to the next field', true);
  await page.click('#mkn'); await sleep(200); const own = await page.evaluate(() => document.querySelector('#mkf .lab').textContent); await page.click('#mkn'); await sleep(150); await page.click('#mkn'); await sleep(200);
  const end = await page.evaluate(() => ({ g: (document.querySelector('#mkf .guide') || {}).textContent, p: !!document.getElementById('mkp') }));
  check('their own words asked for in the week\'s own question; at the end, what the paper is for, above PRINT', own === 'Why do you think it happens?' && end.g === 'Leaves 1.' && end.p, JSON.stringify({ own, end }));
  await page.setViewportSize({ width: 390, height: 844 }); await sleep(400); const ph = await page.evaluate(() => ({ sx: document.documentElement.scrollWidth, cv: document.getElementById('mkc').getBoundingClientRect().width }));
  check('on a phone the paper and field still fit', ph.sx <= 390 && ph.cv > 200 && ph.cv <= 390, JSON.stringify(ph));
  /* what is typed for a week stays: closed, another week looked at, the page reloaded; one UNDO gives the clean paper; sent, it is cleared. A photo a phone cannot read does not hold up the ones it can */
  await page.goto('https://oan.test/courses#sis-2'); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 2?'); await page.click('#print'); await page.waitForSelector('#mki'); await page.fill('#mki', 'the early bakers'); await page.click('#mkn'); await sleep(150); await page.fill('#mki', 'Sydney Rd'); await page.click('#mkx');
  await page.click('#print'); await page.waitForSelector('#mki'); const k1 = await page.evaluate(() => document.getElementById('mki').value); await page.click('#mkx'); await page.evaluate(() => { location.hash = '#sis-3'; }); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 3?'); await page.click('#print'); await page.waitForSelector('#mki'); const k3 = await page.evaluate(() => document.getElementById('mki').value);
  await page.goto('https://oan.test/courses#sis-2'); await page.reload(); await page.waitForFunction(() => document.getElementById('q').textContent === 'Question 2?'); await page.click('#print'); await page.waitForSelector('#mki'); const k2 = await page.evaluate(() => document.getElementById('mki').value); await page.click('#mkb'); await sleep(150); const k2a = await page.evaluate(() => document.getElementById('mki').value);
  await page.click('#mkn'); await sleep(100); await page.click('#mkn'); await sleep(100); await page.click('#mkn'); await page.waitForSelector('#mki[type="file"]', { state: 'attached' }); const px = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGNgYGD4z0AAMBEgAABmIwH/0kX0ogAAAABJRU5ErkJggg==', 'base64');
  await page.setInputFiles('#mki', [{ name: 'a.heic', mimeType: 'image/heic', buffer: Buffer.from('not a picture') }, { name: 'b.png', mimeType: 'image/png', buffer: px }]); await sleep(600); const th = await page.evaluate(() => document.querySelectorAll('#mkf .th').length);
  await page.route(u => new URL(u).pathname === '/api/stories', r => r.fulfill({ json: { ok: true } })); await page.click('#mkn'); await page.click('#mkp'); await page.click('#mkyes'); await page.waitForFunction(() => document.getElementById('mk').hidden, null, { timeout: 8000 }); await page.click('#print'); await page.waitForSelector('#mki'); const k4 = await page.evaluate(() => document.getElementById('mki').value);
  check('what a student has typed for a week is kept: closed and opened, another week looked at (its paper its own), the page reloaded; sent, it is cleared for the next', k1 === 'Sydney Rd' && k3 === '' && k2 === 'Sydney Rd' && k2a === 'the early bakers' && k4 === '', JSON.stringify({ k1, k3, k2, k2a, k4 }));
  check('photos: one a phone cannot read does not hold up the others chosen with it', th === 1, String(th));
  await page.fill('#mki', 'again'); await page.click('#mkx'); await page.click('#print'); await page.waitForSelector('#mki'); const u0 = await page.evaluate(() => [document.getElementById('mki').value, document.getElementById('mku').hidden]); await page.click('#mku'); await sleep(100); const u1 = await page.evaluate(() => document.getElementById('mki').value); check('one UNDO on a paper come back to gives the clean one', u0[0] === 'again' && !u0[1] && u1 === '', JSON.stringify({ u0, u1 }));
  /* THE WILD AXIS: the question before a print is asked each time, and a card opened and left does not print in place of the next */
  await page.route(u => new URL(u).pathname === '/api/wild', r => r.fulfill({ json: { cover: { q: [] }, cards: [{ n: 'I', t: 'One', w: { W: 'w', I: 'i', S: 's', H: 'h' }, l: [] }, { n: 'II', t: 'Two', w: { W: 'w', I: 'i', S: 's', H: 'h' }, l: [] }] } })); let wildSent = 0; await page.unroute(u => new URL(u).pathname === '/api/stories'); await page.route(u => new URL(u).pathname === '/api/stories', r => { wildSent++; return r.fulfill({ json: { ok: true } }); });
  await page.goto('https://oan.test/wild#I'); await page.waitForSelector('.card[data-i="1"]'); await sleep(900); const wo = async () => { const c = '.card[data-i="1"]'; if (!await page.locator(c + '.turned').count()) { await page.click(c + ' .face'); await sleep(900); } if (await page.locator(c + ' .wish[hidden]').count()) { await page.click(c + ' .iruk'); await sleep(500); } await page.click(c + ' [data-a="print"]'); await page.waitForFunction(() => !document.getElementById('shp').disabled, null, { timeout: 15000 }); };
  await wo(); await page.click('#shp'); await page.click('#shx'); await wo(); await page.click('#shp'); await sleep(400); const wa = { sent: wildSent, say: await page.textContent('#shsay') }; check('THE WILD AXIS: a print asked about, then closed, is asked about again the next time, never sent on one tap', wa.sent === 0 && wa.say === 'SEND TO PRINTER?', JSON.stringify(wa));
  await shot(page, 'courses-phone.png'); await admin('settings', { courses: '' }); await ctx.close();
} catch (e) { results.push(`FAIL  section courses: ${e.message.split('\n')[0]}`); }
// ───────── island archipelagos as one page: the three ways down one scroll, a card jumps to its way; the ghost switch as wide as the page (ONLY=archi) ─────────
if (run('archi')) try {
  for (const vp of [{ width: 1280, height: 800 }, { width: 390, height: 844, isMobile: true, hasTouch: true }]) {
    const ctx = await newCtx({ viewport: { width: vp.width, height: vp.height }, ...vp }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'archi');
    await page.goto('https://oan.test/archipelagos.html'); await sleep(900);
    const a = await page.evaluate(() => ({ shown: ['pick', 'hardware', 'software', 'stories'].filter(id => { const r = document.getElementById(id).getBoundingClientRect(); return !document.getElementById(id).hidden && r.height > 100; }).join(), plates: document.querySelectorAll('#plates .plate').length, sw: (r => [Math.round(r.width), Math.round(r.height)])(document.getElementById('gsw').getBoundingClientRect()), main: Math.round(document.querySelector('main').getBoundingClientRect().width), sx: document.documentElement.scrollWidth }));
    await page.click('[data-go="software"]'); await sleep(1200); const at = await page.evaluate(() => ({ top: Math.round(document.getElementById('software').getBoundingClientRect().top), y: Math.round(scrollY), drawn: document.querySelectorAll('#software .pic svg').length }));
    await page.click('#gsw'); await sleep(300); const g = await page.evaluate(() => ({ on: document.documentElement.classList.contains('ghost'), checked: document.getElementById('gsw').getAttribute('aria-checked'), box: !document.getElementById('gbox').hidden }));
    check(`archipelagos (${vp.width}): one page, ISLAND, ARCHIPELAGOS and STORIES down one scroll with the parts already laid out; a card scrolls to its way and draws it; the ghost switch spans the page, tall, and turns the page ghost`,
      a.shown === 'pick,hardware,software,stories' && a.plates > 3 && a.sw[0] >= a.main - 40 && a.sw[1] >= 64 && a.sx <= vp.width && at.y > 200 && Math.abs(at.top) < 40 && at.drawn >= 1 && g.on && g.checked === 'true' && g.box, JSON.stringify({ a, at, g }));
    await page.click('#gsw'); await ctx.close(); }
  /* the ghost switch changes the page's colours, never its layout; BUILD brings the ghost's name box onto the screen; scrolled past, the hand-drawn spinner rests */
  { const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'archi');
    await page.addInitScript(() => { window.__n = 0; const f = CanvasRenderingContext2D.prototype.clearRect; CanvasRenderingContext2D.prototype.clearRect = function () { if (this.canvas.className === 'spin') window.__n++; return f.apply(this, arguments); }; });
    await page.goto('https://oan.test/archipelagos.html'); await sleep(1200);
    const lay = () => page.evaluate(() => ({ top: getComputedStyle(document.documentElement).marginTop, al: getComputedStyle(document.querySelector('#hardware h2')).textAlign, y: Math.round(document.querySelector('#gsw').getBoundingClientRect().top + scrollY) }));
    const l0 = await lay(); await page.click('#gsw'); await sleep(600); const l1 = await lay();
    await page.evaluate(() => { document.querySelector('[data-gup]').scrollIntoView({ block: 'center' }); }); await sleep(400);
    const rest = await page.evaluate(async () => { window.__n = 0; await new Promise(r => setTimeout(r, 600)); return window.__n; });
    await page.click('[data-gup]'); await page.waitForFunction(() => { const r = document.querySelector('[data-gkey] input').getBoundingClientRect(); return r.top > 0 && r.bottom < innerHeight; }, null, { timeout: 6000 }).catch(() => {});
    const up = await page.evaluate(() => { const i = document.querySelector('[data-gkey] input'), r = i.getBoundingClientRect(); return { seen: r.top > 0 && r.bottom < innerHeight, held: document.activeElement === i }; });
    check('archipelagos: the ghost switch turns the colours and moves nothing; BUILD brings the name box onto the screen, ready to type; the spinner rests when it is scrolled away', JSON.stringify(l0) === JSON.stringify(l1) && up.seen && up.held && rest === 0, JSON.stringify({ l0, l1, up, rest }));
    await ctx.close(); }
  /* the finder: a row in hand stays in hand when the list is asked again; a long name read whole once picked; an island known only by its town is never HERE;
     with no signal the last islands are still there, and nothing is claimed of what cannot be known */
  { const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: -37.8, longitude: 144.9 }, permissions: ['geolocation'] }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'archi');
    const J = o => ({ status: 200, contentType: 'application/json', body: JSON.stringify(o) }); let off = false, q = 0;
    await page.route('**/api/isles', r => off ? r.abort() : r.fulfill(J({ isles: [{ id: 'a', name: 'FIRST ISLAND', number: 1, on: true, open: true, paper: 1, sig: 2, queue: q, addr: '1 Shed Rd, Sunbury VIC 3429', lat: -37.58, lng: 144.73, find: 'By the window' },
      { id: 'b', name: 'AN ISLAND WITH A NAME THAT GOES ON AND ON AND ON', number: 2, on: true, open: true, paper: 1, near: [-37.8, 144.9] }, { id: 'c', name: 'SHUT ISLAND', number: 3, on: false, open: false }] })));
    await page.goto('https://oan.test/islands'); await page.waitForSelector('li[data-id=b]'); await sleep(600);
    await page.click('li[data-id=b] .row'); await sleep(200); const nm = await page.$eval('li.pick .nm b', e => e.scrollWidth <= e.clientWidth);
    await ctx.setGeolocation({ latitude: -37.80003, longitude: 144.90003 }); await sleep(700); const near = await page.$eval('li[data-id=b] .d', e => e.textContent);
    await page.focus('li[data-id=a] .row'); q = 3; await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await page.waitForSelector('li[data-id=a] .q'); const held = await page.evaluate(() => { const l = document.activeElement.closest('li'); return l && l.dataset.id; });
    off = true; await page.reload(); await page.waitForFunction(() => document.querySelector('#tally').textContent === 'OFFLINE', null, { timeout: 5000 }).catch(() => {});
    const cold = await page.evaluate(() => ({ n: document.querySelectorAll('#list li').length, tally: document.querySelector('#tally').textContent, on: document.querySelectorAll('.gl .y .pw, .gl .y > .pw').length, asleep: /ASLEEP|NO PAPER/.test(document.querySelector('#list').textContent), none: !document.querySelector('#none').hidden }));
    check('islands: a long name is read whole once picked; an island known by its town keeps its ~ and is never HERE; the row in hand stays in hand as the list comes again; with no signal the last islands are still there, marked OFFLINE, none said to be on, asleep or out of paper',
      nm && /^~/.test(near) && held === 'a' && cold.n === 3 && cold.tally === 'OFFLINE' && !cold.on && !cold.asleep && !cold.none, JSON.stringify({ nm, near, held, cold }));
    await ctx.close(); }
  /* the finder's lines are the owner's to change, and kept for no signal; the ways to find, join and build an island are kept with the first visit to the site */
  { const ctx = await newCtx({ viewport: { width: 390, height: 844 } }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'archi'); let off = false;
    await page.route('**/api/settings', r => off ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ say: JSON.stringify({ ISLANDS: 'PRINTERS', CLOSED: 'NOT TODAY' }) }) }));
    await page.route('**/api/isles', r => off ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ isles: [{ id: 'c', name: 'SHUT ISLAND', number: 3, on: false, open: false }] }) }));
    const see = () => page.evaluate(() => document.querySelector('h1').textContent + '|' + document.querySelector('#list em').textContent);
    await page.goto('https://oan.test/islands'); await page.waitForFunction(() => /PRINTERS/.test(document.querySelector('h1').textContent), null, { timeout: 5000 }).catch(() => {}); await page.waitForSelector('#list em'); const w1 = await see(); off = true; await page.reload(); await sleep(500); const w2 = await see();
    const sw = fs.readFileSync(path.join(ROOT, 'dist/sw.js'), 'utf8'), shell = sw.slice(sw.indexOf('const SHELL'), sw.indexOf('];', sw.indexOf('const SHELL'))), miss = ['islands', 'islands.js', 'archipelagos', 'archipelagos.js', 'bench', 'bench.js', 'bench-plus.js', 'bench-plus.css', 'play-kit.js', 'play-kit.css', 'starters.js', 'island', 'kit', 'build-a-solar-printer.txt', 'twin'].filter(f => !shell.includes("'" + f + "'"));
    check('islands: its lines are the owner\'s to change, with no signal too; finding, joining, building and repairing an island are all kept from the first visit', w1 === 'PRINTERS|NOT TODAY' && w2 === w1 && !miss.length, JSON.stringify({ w1, w2, miss })); await ctx.close(); }
  /* a keeper's key and a ghost's bench: the key typed or its link pasted opens the island; an old key scanned over a good one never loses the good one;
     START tapped twice makes one ghost; a part added with no signal is still there after a reload, and goes up when the site answers */
  { const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx, { plain: true }); const page = await ctx.newPage(); watch(page, 'archi');
    const GOOD = 'good-key-good-key-good', OLD = 'old-key-old-key-old-key', S = { off: false, ghosts: 0, bench: { p: [['p1', 'tm-t88v']], j: [], f: [], m: 0 } }, J = (o, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify(o) });
    await page.route(u => /^\/api\/(twin|island|ghost)$/.test(u.pathname), async r => { if (S.off) return r.abort(); const rq = r.request(), p = new URL(rq.url()).pathname, post = rq.method() === 'POST';
      if (p === '/api/ghost') { S.ghosts++; await sleep(300); return r.fulfill(J({ id: 'g1', key: GOOD }, 201)); }
      if (S.busy) return r.fulfill(J({ error: 'slow down' }, 429));
      if (rq.headers().authorization !== 'Bearer ' + GOOD) return r.fulfill(J({ error: 'key' }, 401));
      if (p === '/api/island') return r.fulfill(J({ id: 'g1', build: [], joins: null }));
      if (post) { const b = JSON.parse(rq.postData() || '{}'); if (b.bench) S.bench = b.bench; return r.fulfill(J({ ok: true })); }
      return r.fulfill(J({ id: 'g1', name: 'Gull Rock', number: 7, ghost: true, paper: '80', joins: { to: [] }, bench: S.bench, roll: [], took: [] })); });
    const twin = async (h = '') => { await page.goto('about:blank'); await page.goto('https://oan.test/twin' + h); await sleep(700); }, open = () => page.evaluate(() => !document.querySelector('#twin').hidden && document.querySelector('#ptn').textContent), key = () => page.evaluate(() => JSON.parse(localStorage.getItem('da.hm.key') || '""')), clear = () => page.evaluate(() => localStorage.clear());
    const K = {}; await twin(); await page.fill('#kf input', 'nope'); await page.click('#kf button'); K.short = await page.textContent('#gsay'); await page.fill('#kf input', GOOD); await page.click('#kf button'); await sleep(600); K.typed = await open();
    await clear(); await twin(); await page.fill('#kf input', `https://novel.global/twin#k=${GOOD}`); await page.click('#kf button'); await sleep(600); K.link = await open();
    await twin('#k=' + OLD); await sleep(500); K.old = [await key() === GOOD, await open()];
    await page.route('**/?panel', r => r.fulfill({ status: 200, contentType: 'text/html', body: 'home' })); await page.goto('about:blank'); await page.goto('https://oan.test/island#k=' + OLD).catch(() => {}); await page.waitForURL('**/?panel', { timeout: 8000 }).catch(() => {}); K.slip = await key() === GOOD;
    check('twin: its key typed opens the island, and so does its whole link; too short says so; an old or wrong key scanned over a good one, on the twin or on /island, leaves the good one held', K.short === '×' && K.typed === 'Gull Rock' && K.link === 'Gull Rock' && K.old[0] && K.old[1] === 'Gull Rock' && K.slip, JSON.stringify(K));
    S.busy = true; await page.goto('about:blank'); await page.goto('https://oan.test/island#k=' + OLD).catch(() => {}); await page.waitForURL('**/?panel', { timeout: 8000 }).catch(() => {}); K.busy = await key() === OLD; S.busy = false; await twin(); await sleep(500); K.after = [await key() === GOOD, await open()];
    check('a slip scanned while the site cannot answer is tried, and the key held before it comes back if the site then refuses it', K.busy && K.after[0] && K.after[1] === 'Gull Rock', JSON.stringify(K));
    await clear(); await twin(); await page.fill('#gn', 'Gull Rock'); await page.evaluate(() => { const b = document.querySelector('#gf button'); b.click(); b.click(); }); await sleep(1200);
    check('twin: START tapped twice makes one ghost', S.ghosts === 1 && await open() === 'Gull Rock', String(S.ghosts));
    const n = () => page.evaluate(() => document.querySelectorAll('#bnv [data-body]').length), O = { was: await n() }; S.off = true;
    await page.click('#na [data-act=add]'); await page.click('#bnl [data-part]'); await sleep(1000); O.say = await page.textContent('#bnsay'); O.here = await n();
    await page.reload(); await sleep(1000); O.cold = await n(); O.name = await open(); O.site = S.bench.p.length;
    S.off = false; await page.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(1200); O.back = await n(); O.sent = S.bench.p.length; O.waits = await page.evaluate(() => Object.keys(localStorage).some(k => /^da\.twin\.pend/.test(k)));
    check('twin: with no signal its name and its bench still open; a part added then is said to be OFFLINE, kept through a reload, and sent when the site answers', O.was === 1 && O.here === 2 && O.say === '× OFFLINE' && O.cold === 2 && O.name === 'Gull Rock' && O.site === 1 && O.back === 2 && O.sent === 2 && !O.waits, JSON.stringify(O));
    await ctx.close(); }
} catch (e) { results.push(`FAIL  section archi: ${e.message.split('\n')[0]}`); }
// ───────── the custom nine grows a second nine with MAKE leading it; NOTICINGS keeps a note and sends it on; CONIFER LIST ticks a tree off (ONLY=notice) ─────────
/* the noticings when the phone has no room: what was written stays in hand and says so; room again, it is kept, once */
if (run('notice')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'notice');
  await page.goto('https://oan.test/noticings'); await page.waitForSelector('#txt'); await sleep(500);
  await page.evaluate(() => { const P = IDBObjectStore.prototype, o = P.put; window.__room = false; P.put = function (...a) { const r = o.apply(this, a); if (!window.__room) this.transaction.abort(); return r; }; });
  await page.click('#txt'); await page.fill('#nf textarea', 'the tide left a glass float'); await page.click('#nf button'); await sleep(500);
  const st = () => page.evaluate(() => new Promise(res => { const q = indexedDB.open('novelglobal-notice', 1); q.onsuccess = () => { const g = q.result.transaction('n').objectStore('n').getAll(); g.onsuccess = () => res({ v: document.querySelector('#nf textarea').value, open: !document.querySelector('#nf').hidden, said: document.querySelector('#nf button').dataset.full || '', n: g.result.length }); }; }));
  const no = await st(); await page.evaluate(() => { window.__room = true; }); await page.evaluate(() => { const b = document.querySelector('#nf button'); b.click(); b.click(); }); await sleep(500); const yes = await st();
  check('noticings: with no room on the phone a note stays in hand and says FULL; with room it is kept, once', no.v === 'the tide left a glass float' && no.open && no.said === 'FULL' && no.n === 0 && yes.v === '' && !yes.open && yes.n === 1, JSON.stringify({ no, yes }));
  await ctx.close();
} catch (e) { results.push(`FAIL  section notice, no room: ${e.message.split('\n')[0]}`); }
if (run('notice')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'notice');
  /* here the trees read from their own tags are left out, so the one tree recorded is the only one; /pinetum below has them */
  await page.route('**/pinetum-lidar.json*', r => { const j = JSON.parse(fs.readFileSync(path.join(DIST, 'pinetum-lidar.json'), 'utf8')); delete j.known; return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(j) }); });
  await page.goto('https://oan.test/'); await page.waitForSelector('.hm-card[data-id="conifers"]', { timeout: 15000 }); await sleep(600);
  const nine = () => page.evaluate(() => { const t = id => { const c = document.querySelector('.hm-card[data-id="' + id + '"]'); return c && c.closest('.hm-trio'); }, mk = document.querySelector('.hm-card[data-id="dev-mk-a"]'), sec = document.querySelector('.hm-trio.dv-nine');
    return { both: !!t('noticings') && !!t('conifers'), sameNine: !!sec && t('noticings') === sec && t('species') === sec, mk: !!mk && mk.closest('.hm-trio') === sec, cards: sec ? sec.querySelectorAll('.hm-card').length : 0, nines: document.querySelectorAll('.hm-trio.dv-nine').length, next: !!(sec && sec.querySelector('.dv-nx:not([hidden])')), n: sec ? (sec.querySelector('.dv-n') || {}).textContent : '' }; });
  const g = await nine(); await page.click('.dv-nine .dv-nx'); await page.waitForSelector('.dv-nine .hm-card[data-id="dev-mk-a"]', { timeout: 8000 }); const g2 = await nine();
  check('the custom nine full: NOTICINGS and CONIFER LIST in it, and NEXT turns the same nine to the next, MAKE leading it', g.both && g.sameNine && !g.mk && g.cards === 9 && g.next && g.nines === 1 && g2.mk && g2.nines === 1 && /^2\//.test(g2.n), JSON.stringify({ g, g2 }));
  await page.click('.dv-nine .dv-bk'); await page.waitForSelector('.dv-nine .hm-card[data-id="conifers"]', { timeout: 8000 });
  const backAt = async () => { await page.waitForURL(u => new URL(u).pathname === '/', { timeout: 8000 }); await page.waitForSelector('.hm-card[data-id="conifers"]', { timeout: 15000 }); await sleep(700);
    return page.evaluate(() => ({ y: Math.round(scrollY + (document.scrollingElement || document.documentElement).scrollTop * 0), top: Math.round(document.querySelector('.hm-card[data-id="species"]').closest('.hm-trio').getBoundingClientRect().top) })); };
  await page.evaluate(() => HOME.open('conifers')); await page.waitForURL(/\/conifers/, { timeout: 8000 }); await page.click('.back'); const b1 = await backAt();
  await admin('settings', { courses: JSON.stringify([{ id: 'sis', name: 'Course A', look: 'sis', weeks: [{ n: 'N', q: 'Question 1?', d: 'Do.', l: 'Holds.', k: 'Leaves.', s: ['question', 'WHO [one group]'] }] }]) });
  await page.evaluate(() => HOME.open('crs-sis')); await page.waitForURL(/\/courses#sis-1/, { timeout: 8000 }); await sleep(800); await page.click('#back'); const b2 = await backAt();
  await admin('settings', { courses: '' });
  check('back from a card of the custom nine, or from a course opened from its card, the home opens at that nine', Math.abs(b1.top) < 140 && Math.abs(b2.top) < 140, JSON.stringify({ b1, b2 }));
  await page.goto('https://oan.test/noticings'); await page.click('#txt'); await page.fill('#nf textarea', 'Kauri dieback signs at the track head'); await page.click('#nf button'); await sleep(300);
  await page.click('#cols [data-c="+"]'); await page.fill('#cf input', 'Rangiwahia'); await page.press('#cf input', 'Enter'); await sleep(200);
  await page.click('#txt'); await page.fill('#nf textarea', 'Cathaya in the far corner'); await page.click('#nf button'); await sleep(300);
  await page.reload(); await sleep(900); const n = await page.evaluate(() => ({ shown: document.querySelectorAll('#list .it').length, col: document.querySelector('#cols [aria-pressed="true"]').textContent }));
  await page.click('#cols [data-c=""]'); await sleep(200); const all = await page.evaluate(() => document.querySelectorAll('#list .it').length);
  await page.click('#list .it'); await sleep(200); const w0 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.paper.wall') || '[]').length); await page.click('[data-go="pf"]'); await sleep(900);
  const pf = await page.evaluate(() => ({ kept: document.querySelector('[data-go="pf"]').textContent, wall: JSON.parse(localStorage.getItem('da.paper.wall') || '[]').length }));
  await page.click('[data-go="rb"]'); await page.waitForURL(/\/research/, { timeout: 8000 }); const rb = new URL(page.url()).pathname;
  check('NOTICINGS: notes kept on the phone by collection, looked at whole, kept into the portfolio and sent to the research board', n.shown === 1 && n.col === 'RANGIWAHIA' && all === 2 && pf.kept === 'KEPT' && pf.wall === w0 + 1 && rb === '/research', JSON.stringify({ n, all, pf, rb }));
  /* a note half written is there after a reload; words being changed are kept when it is closed, sent on or reloaded */
  await page.goto('https://oan.test/noticings'); await sleep(500); const shut0 = !await page.isVisible('#nf'); await page.click('#txt'); await page.fill('#nf textarea', 'Ruru calling, second gate'); await page.reload(); await sleep(700); const d1 = await page.evaluate(() => { const t = document.querySelector('#nf textarea'); return { v: t.value, up: !document.getElementById('nf').hidden }; }); await page.click('#nf button'); await sleep(300); await page.reload(); await sleep(600); const d2 = await page.evaluate(() => ({ v: document.querySelector('#nf textarea').value, n: document.querySelectorAll('#list .it').length }));
  await page.click('#list .it'); await page.click('[data-go="ed"]'); await page.fill('#view textarea', 'Ruru calling, third gate'); await page.click('#view .x'); await sleep(200); const d3 = await page.textContent('#list .it p'); await page.click('#list .it'); await page.click('[data-go="ed"]'); await page.fill('#view textarea', 'Ruru calling, fourth gate'); await page.click('[data-go="rb"]'); await page.waitForURL(/\/research/, { timeout: 8000 }); await page.goto('https://oan.test/noticings'); await sleep(600); const d4 = await page.textContent('#list .it p');
  check('NOTICINGS: the note\'s box is out of sight until its key; a note half written is there after a reload, once only; words changed are kept when the note is closed or sent on', shut0 && d1.v === 'Ruru calling, second gate' && d1.up && d2.v === '' && d2.n === 3 && /third gate/.test(d3) && /fourth gate/.test(d4), JSON.stringify({ shut0, d1, d2, d3, d4 }));
  await page.goto('https://oan.test/conifers'); await page.waitForFunction(() => +document.getElementById('mp').dataset.crowns > 0, null, { timeout: 10000 }).catch(() => {}); await sleep(600); await UI.list(page); await sleep(400); await UI.q(page, 'cathaya'); await page.click('#list .tick'); await page.click('#list .nm'); await sleep(150);
  const c1 = await page.evaluate(() => ({ rows: document.querySelectorAll('#list .tr').length, got: document.querySelectorAll('#list .got').length, link: (document.querySelector('#list .more a') || {}).href || '' }));
  await page.setInputFiles('#list .open .pk input', { name: 'tree.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGNgYGD4z0AAMBEgAABmIwH/0kX0ogAAAABJRU5ErkJggg==', 'base64') }); await page.waitForSelector('#list .nm .th', { timeout: 6000 }).catch(() => {}); await page.waitForSelector('#list .open .ph', { timeout: 6000 }).catch(() => {}); await sleep(300);
  c1.ph = await page.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]').some(r => r.l === 'Cathaya argyrophylla' && r.ph.length === 1));
  await page.reload(); await sleep(400); await UI.list(page); await sleep(400); await page.click('.kds [data-s="got"]'); await sleep(150); await sleep(500); const c2 = await page.evaluate(() => ({ found: [...document.querySelectorAll('#list .tr')].map(l => l.dataset.l).join(), n: document.getElementById('kdn').textContent, th: !!document.querySelector('#list .nm .th') }));
  check('CONIFER LIST: a tree found and ticked off stays ticked, with its one thing to know, a link, and a photo of it kept beside its name', c1.ph && c2.th && c1.rows === 1 && c1.got === 1 && /wikipedia\.org\/wiki\/Cathaya_argyrophylla/.test(c1.link) && c2.found === 'Cathaya argyrophylla' && /^1 kind/.test(c2.n), JSON.stringify({ c1, c2 }));
  /* the pinetum walked: every species there to find (an older name or a letter out still finds it), a tree recorded with photographs marked
     with what they show, its sign's number and where it stands; on the map; found by its number; and all of it given back as one .zip */
  await ctx.grantPermissions(['geolocation'], { origin: 'https://oan.test' }); await ctx.setGeolocation({ latitude: -39.87845, longitude: 175.96522, accuracy: 4 });
  await page.goto('https://oan.test/conifers'); await sleep(400); await UI.list(page); await sleep(400);
  const findN = async q => { await UI.q(page, q); return page.evaluate(() => [...document.querySelectorAll('#list .tr')].map(l => l.dataset.l)); };
  const cf = { total: +(await page.evaluate(() => document.getElementById('kdn').textContent.split(' ')[0])), dup: (await findN('dupreziana')).join(), typo: (await findN('cupresus duprezziana')).join(), old: (await findN('Chamaecyparis nootkatensis')).join() };
  await UI.q(page, ''); const png = c => ({ name: c + '.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEklEQVR4nGNgYGD4z0AAMBEgAABmIwH/0kX0ogAAAABJRU5ErkJggg==', 'base64') });
  await UI.shut(page); await sleep(300); cf.recBack = await page.locator('#nav').isVisible();
  let camNow = false; page.once('filechooser', () => { camNow = true; }); await UI.rec(page); await sleep(700); cf.noCam = !camNow; cf.sheetUp = await page.evaluate(() => !document.getElementById('sh').hidden && !!document.querySelector('#nav') && document.querySelector('#rec').getBoundingClientRect().height >= 44);
  const [fc] = await Promise.all([page.waitForEvent('filechooser', { timeout: 5000 }), page.click('#phs .pa')]); await fc.setFiles([png('sign'), png('tree'), png('cones')]); await sleep(1200);
  await page.fill('#sp', 'dupre'); await sleep(150); await page.click('#sug button'); await page.click('#shm'); await page.fill('#no', '962568'); await page.fill('#nt', 'By the gate'); await sleep(1500);
  await page.click('#phs figure:nth-child(3) .tg'); await sleep(100); cf.kinds = await page.$$eval('#phs .tgp [data-g]', b => b.length); await page.click('#phs .tgp [data-g="GROWTH"]'); await sleep(100); await page.click('#phs .tgp .pkg [data-t="LEAVES"]'); await sleep(100);
  cf.sheet = await page.evaluate(() => ({ sp: document.getElementById('sp').value, tags: [...document.querySelectorAll('#phs .tg')].map(b => b.textContent).join(), gps: document.getElementById('gps').textContent }));
  await UI.rec(page); await sleep(300); await UI.list(page); await UI.q(page, 'dupreziana'); await sleep(300); if (!await page.locator('#list .open').count()) await page.click('#list .nm'); await sleep(500);
  cf.rec = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]').find(x => x.no === '962568') || {}; return { l: r.l, no: r.no, lat: r.lat, acc: r.acc, ph: (r.ph || []).length, got: !!JSON.parse(localStorage.getItem('da.conifers.v1'))[r.l], rows: document.querySelectorAll('#list .open .strip img').length }; });
  cf.byNo = (await findN('962568')).join(); await UI.q(page, '');
  /* the map: a tap on the dot shows the tree; OPEN, back to the map; MOVE with the cross, SET, UNDO; three views; dots near each other kept apart */
  await UI.map(page); await sleep(900); const mb = await page.locator('#mc').boundingBox(); { const at = await page.evaluate(() => { const c = document.getElementById('mc'), r = c.getBoundingClientRect(), m = c.mk.filter(q => q.t === 't' && q.k === 'd').map(q => [r.left + q.x + q.w / 2, r.top + q.y + q.h / 2]).sort((a, b) => Math.hypot(a[0] - r.width / 2, a[1] - r.height / 2) - Math.hypot(b[0] - r.width / 2, b[1] - r.height / 2))[0]; return m || [174, 409]; }); await page.evaluate(() => { const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); }); await sleep(300); await page.mouse.click(...at); await sleep(700); }
  cf.map = await page.evaluate(() => ({ peek: !document.getElementById('pk').hidden && /962568/.test(document.getElementById('pk').textContent), tiles: +document.getElementById('mp').dataset.tiles, view: document.getElementById('mp').dataset.view, ground: (JSON.parse(localStorage.getItem('da.conifers.ground.v1') || '{}').e || []).length, elev: Object.keys(JSON.parse(localStorage.getItem('da.conifers.elev.v1') || '{}')).length, st: (document.getElementById('mp').dataset.st || '') }));
  await page.click('#pk [data-a="open"]'); await sleep(300); cf.map.open = await page.evaluate(() => !document.getElementById('sh').hidden);
  await page.click('#shb'); await sleep(400); cf.back1 = await page.evaluate(() => document.getElementById('sh').hidden && !document.getElementById('mp').hidden && !document.getElementById('pk').hidden);
  await page.evaluate(() => { document.querySelector('#pk [data-k="bad"]').open = true; }); await sleep(300); await page.click('#pk [data-a="move"]'); await sleep(300); await page.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await page.mouse.down(); await page.mouse.move(mb.x + mb.width / 2 - 60, mb.y + mb.height / 2 - 40, { steps: 6 }); await page.mouse.up(); await sleep(200);
  cf.place = await page.evaluate(() => ({ on: !document.getElementById('pl').hidden, info: document.getElementById('plr').textContent })); await page.click('#pls'); await sleep(300);
  const at = () => page.evaluate(() => { const r = JSON.parse(localStorage.getItem('da.conifers.rec.v1')).find(x => x.no === '962568'); return { lat: r.lat, src: r.src }; });
  cf.moved = await at(); await page.click('#un'); await sleep(300); cf.undone = await at();
  await page.evaluate(() => { const R = JSON.parse(localStorage.getItem('da.conifers.rec.v1')); for (let k = 0; k < 4; k++) R.push({ id: 'n' + k, l: 'Pinus radiata', no: '90' + k, lat: -39.87845 + k * 0.000005, lon: 175.96522, acc: 4, src: 'gps', at: Date.now(), ed: Date.now(), ph: [], note: '' }); R.push({ id: 'far', l: 'Pinus radiata', no: '999', lat: -37.8136, lon: 144.9631, acc: 5, src: 'gps', at: Date.now(), ed: Date.now(), ph: [], note: '' }); localStorage.setItem('da.conifers.rec.v1', JSON.stringify(R)); });
  await page.reload(); await sleep(500); await UI.map(page); await sleep(900);
  cf.spread = await page.evaluate(() => ({ dots: +document.getElementById('mp').dataset.dots, shifted: +document.getElementById('mp').dataset.shifted, st: (document.getElementById('mp').dataset.st || '') }));
  const views = []; await UI.more(page); await sleep(300); for (const v of ['plan', 'photo', 'land']) { if (await page.evaluate(() => document.getElementById('lg').hidden)) { await UI.more(page); await sleep(300); } await page.click('#lg [data-v="' + v + '"]'); await sleep(1200); views.push(await page.evaluate(() => [document.querySelector('#lg [data-v][aria-pressed="true"]').textContent, +document.getElementById('mp').dataset.crowns > 800 ? 1 : ''])); } await UI.more(page); await sleep(300);
  cf.land = { views: views.map(v => v.join(':')).join(), tiles: (await page.evaluate(async () => (await (await caches.open('conifers-terrain-v1')).keys()).length)) };
  cf.backHome = await page.evaluate(() => new URL(document.querySelector('.back').href).pathname); await UI.shut(page); const mapAt = async () => { let a = '', n = 0; for (let i = 0; i < 20 && n < 3; i++) { const b = await page.evaluate(() => { dispatchEvent(new Event('pagehide')); return sessionStorage.getItem('da.conifers.at'); }); n = b === a ? n + 1 : 0; a = b; await sleep(250); } return a; }, at0 = await mapAt(); await UI.list(page); await sleep(400); cf.backList = await page.evaluate(() => !document.getElementById('mp').hidden && !document.getElementById('lg').hidden && location.pathname === '/conifers');
  await page.goBack(); await sleep(400); cf.backFind = await page.evaluate(() => document.getElementById('lg').hidden || document.getElementById('lg').dataset.face === 'find'); await UI.shut(page); await sleep(300); cf.backMap = await page.evaluate(() => document.getElementById('lg').hidden && location.pathname === '/conifers') && JSON.stringify(JSON.parse(await mapAt()).slice(0, 3).map(v => +v.toFixed(5))) === JSON.stringify(JSON.parse(at0).slice(0, 3).map(v => +v.toFixed(5))) && cf.backFind; cf.at = [at0, await mapAt()]; await UI.list(page); await sleep(400);
  await UI.q(page, 'dupreziana'); await sleep(150); await page.click('#list .nm'); await sleep(900);
  cf.ref = await page.evaluate(() => ({ ref: !!document.querySelector('#list .open .rf .ref img'), cap: (document.querySelector('#list .open .rf figcaption') || {}).textContent, mine: document.querySelectorAll('#list .open .strip img').length, map: !!document.querySelector('#list .open .mp') }));
  await page.click('#list .open .mp'); await sleep(500); cf.focus = await page.evaluate(() => !document.getElementById('fo').hidden && !document.getElementById('mp').hidden); await UI.list(page); await sleep(400); await UI.q(page, '');
  await UI.face(page, 'foot'); await page.click('#out'); await sleep(150); const [dl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('#om [data-x="zip"]')]); const zp = await dl.path(); const zb = fs.readFileSync(zp);
  const names = []; for (let o = 0; o < zb.length - 4; o++) if (zb.readUInt32LE(o) === 0x02014b50) { const nl = zb.readUInt16LE(o + 28); names.push(zb.slice(o + 46, o + 46 + nl).toString()); }
  cf.zip = { name: dl.suggestedFilename(), files: names.length, csv: zb.includes(Buffer.from('962568')), photos: names.filter(n => /^photos\/962568_Cupressus-dupreziana_(SIGN|TREE|LEAVES)\.jpg$/.test(n)).length };
  await page.evaluate(() => { localStorage.removeItem('da.conifers.rec.v1'); }); await page.reload(); await sleep(400); await page.setInputFiles('#inp', zp); await sleep(1500);
  cf.back = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]'), m = r.find(x => x.no === '962568'); return r.length + ':' + (m && m.no) + ':' + (m && m.ph.length); });
  check('CONIFER LIST: every species to find, an older name or a letter out still finding it; a tree recorded with its photographs marked, its sign\'s number and where it stands; on the map; found by its number; all of it out as a .zip and back in',
    cf.total > 550 && cf.dup === 'Cupressus dupreziana' && cf.typo === 'Cupressus dupreziana' && cf.old === 'Cupressus nootkatensis' && cf.sheet.sp === 'Cupressus dupreziana' && cf.sheet.tags === 'Sign,Tree,Leaves' && cf.kinds === 4 && /out by 8 metres/.test(cf.sheet.gps) &&
    cf.rec.no === '962568' && Math.abs(cf.rec.lat + 39.87845) < 1e-6 && cf.rec.acc === 8 && cf.rec.ph === 3 && cf.rec.got && cf.rec.rows === 3 && cf.byNo === 'Cupressus dupreziana' && cf.map.open && cf.map.ground === 3 && cf.map.elev >= 1 && cf.recBack && cf.back1 && cf.map.peek && cf.noCam && cf.sheetUp && cf.map.view === 'land' && /^1 TREES 1 KINDS$/.test(cf.map.st) && cf.place.on && /m from you/.test(cf.place.info) && cf.moved.src === 'map' && Math.abs(cf.moved.lat + 39.87845) > 1e-5 && cf.undone.src === 'gps' && Math.abs(cf.undone.lat + 39.87845) < 1e-6 && cf.spread.dots === 5 && cf.spread.shifted === 0 && /^5 TREES/.test(cf.spread.st) && cf.land.views === 'Plain:1,Photo:1,Drawing:1' && cf.land.tiles >= 1 && cf.backList && cf.backMap && cf.backHome === "/" && cf.ref.ref && cf.ref.cap === 'Wikipedia' && cf.ref.mine === 3 && cf.ref.map && cf.focus &&
    /^conifers-\d{4}-\d\d-\d\d\.zip$/.test(cf.zip.name) && cf.zip.files >= 7 && cf.zip.csv && cf.zip.photos === 3 && cf.back === '7:962568:3', JSON.stringify(cf));
  /* the record's one-tap facts; walks (a tree tapped is a stop), a track as a job, the + menu's JOBS, GPX and Darwin Core out, a walk's code
     opening it again with its stops, ROUTE and its slip; FEEDBACK sent */
  const w = {}; await UI.list(page); await sleep(400); await UI.q(page, 'dupreziana'); await sleep(150); await page.click('#list .nm'); await sleep(300); await page.click('#list .open .rc'); await sleep(300);
  await page.click('#shm'); await page.click('#cnd [data-c="st"]'); await page.click('#cnd [data-c="vf"]'); await page.click('#cnd [data-c="vf"]'); await page.fill('#gi', '212'); await sleep(100);
  w.cnd = await page.evaluate(() => { const r = JSON.parse(localStorage.getItem('da.conifers.rec.v1')).find(x => x.no === '962568'); return [r.st, r.vf, r.gi].join(); }); await UI.rec(page); await sleep(200); await UI.q(page, '');
  await UI.map(page); await sleep(800); const mb2 = await page.locator('#mc').boundingBox(), mid = [mb2.x + mb2.width / 2, mb2.y + mb2.height / 2];
  await UI.more(page); await sleep(200); await UI.jobs(page); await sleep(100); w.menu = await page.evaluate(() => [...document.querySelectorAll('#am button')].map(b => b.textContent).join()); await page.click('#am [data-m]'); w.more = await page.evaluate(() => [...document.querySelectorAll('#am button')].map(b => b.textContent).join());
  await page.click('#am [data-k="walk"]'); await sleep(200); await page.mouse.click(...await page.evaluate(m => { const c = document.getElementById('mc'), r = c.getBoundingClientRect(), q = c.mk.filter(q => q.t === 't' && q.k === 'd').map(q => [r.left + q.x + q.w / 2, r.top + q.y + q.h / 2]).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0]; return q || m; }, mid)); await sleep(200); w.draw = await page.evaluate(() => document.getElementById('dwr').textContent);
  await page.click('#dws'); await sleep(300); w.walk = await page.evaluate(() => ({ open: !document.getElementById('fs').hidden, stops: document.querySelectorAll('#fst li').length })); await page.fill('#fn', 'First walk'); await page.click('#fsx'); await sleep(300); await page.click('#pk [data-a="x"]'); await sleep(100);
  await UI.more(page); await sleep(200); await UI.jobs(page); await page.click('#am [data-m]'); await page.click('#am [data-k="track"]'); await sleep(200); await page.click('#dwa'); await page.mouse.move(mid[0], mid[1]); await page.mouse.down(); await page.mouse.move(mid[0] - 80, mid[1] - 60, { steps: 5 }); await page.mouse.up(); await page.click('#dwa'); await page.click('#dws'); await sleep(300);
  w.track = await page.evaluate(() => document.getElementById('fsm').textContent); await page.click('#fsc [data-a="s"]'); await sleep(100); w.job = await page.evaluate(() => document.querySelector('#fsc [data-a="s"]').textContent); await page.click('#fsb'); await sleep(300); await page.click('#pk [data-a="x"]'); await sleep(100);
  await UI.more(page); await sleep(200); await UI.jobs(page); await sleep(100); w.jobs = await page.evaluate(() => (document.querySelector('#am [data-l="jobs"]') || {}).textContent || ''); await page.click('#am [data-l="jobs"]'); await sleep(200); w.list = await page.evaluate(() => document.querySelectorAll('#fll li').length); await page.click('#flb');
  await UI.list(page); await sleep(400); await UI.face(page, 'foot'); await page.click('#out'); await sleep(100);
  const grab = async x => { const [d] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.click('#om [data-x="' + x + '"]')]); return fs.readFileSync(await d.path(), 'utf8'); };
  const gpx = await grab('gpx'), dwc = await grab('csv'); w.gpx = /<wpt [^>]*><ele>|<wpt /.test(gpx) && /<name>First walk<\/name>/.test(gpx) && /<type>track<\/type>/.test(gpx); w.dwc = /^\uFEFFoccurrenceID,basisOfRecord,catalogNumber,scientificName/.test(dwc) && /LivingSpecimen,962568,Cupressus dupreziana/.test(dwc) && /NZTM2000/.test(dwc);
  w.key = await page.evaluate(() => /^Key [a-z0-9]{5}/.test(document.getElementById('key').textContent) && /^[a-z0-9]{26}$/.test(JSON.parse(localStorage.getItem('da.conifers.key.v1'))));
  await UI.about(page); await page.fill('#mif textarea', 'Add a seat layer'); await page.click('#mif [type=submit]'); await sleep(900); w.fb = await page.evaluate(() => ({ b: document.getElementById('fb').textContent, q: JSON.parse(localStorage.getItem('da.conifers.say.v1') || '[]').length }));
  const code = Buffer.from(JSON.stringify({ n: 'Visit', s: [['Pinus radiata', '901', -39.8779, 175.9647], ['Sequoia sempervirens', '', -39.8789, 175.9657], ['Agathis australis', '', -39.8780, 175.9648]] })).toString('base64url');
  await page.goto('https://oan.test/conifers#w=' + code); await sleep(900); w.hash = await page.evaluate(() => ({ map: !document.getElementById('mp').hidden, pk: document.getElementById('pk').textContent, url: location.hash }));
  await page.click('#pk [data-a="fopen"]'); await sleep(300); w.stops0 = await page.evaluate(() => [...document.querySelectorAll('#fst li b')].map(b => b.textContent).join('|')); await page.click('#fsc [data-a="route"]'); await sleep(200);
  w.stops1 = await page.evaluate(() => [...document.querySelectorAll('#fst li b')].map(b => b.textContent).join('|'));
  w.printOff = await page.evaluate(() => !document.querySelector('#slk') && !window.SLIPS && !document.getElementById('fsv').hidden); await admin('settings', { coniferPrint: true }); await page.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(600);
  const [wdl] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }).catch(() => null), page.click('#fsv')]); w.save = wdl ? /\.jpg$/.test(wdl.suggestedFilename()) : false;
  await page.click('#slk'); await page.waitForSelector('#sls canvas', { timeout: 15000 }).catch(() => {}); w.print = await page.evaluate(() => { const c = document.querySelector('#sls canvas'); return c ? c.getAttribute('aria-label') : ''; }); await admin('settings', { coniferPrint: false });
  check('CONIFER LIST: a tree\'s status, how sure its name is and its girth one tap away; a walk through trees tapped; a track kept as a job; JOBS; GPX and Darwin Core out; the phone\'s KEY; FEEDBACK sent; a walk\'s code opens it with its stops, ROUTE orders them, SAVE keeps it as an image, its slip shows only once admin switches it on',
    w.cnd === 'ALIVE,CHECKED,212' && w.menu === 'Plan a walk,Draw a path,Draw or report something else' && ['Plan a walk', 'Track', 'Gate', 'Seat', 'Hazard', 'Make this the centre'].every(k => w.more.split(',').includes(k)) && /1 trees/i.test(w.draw) && w.walk.open && w.walk.stops === 1 && / m$| m ·/.test(w.track + ' ·') && w.job === 'Doing' && /Jobs 1/.test(w.jobs) && w.list === 1 && w.gpx && w.dwc && w.key && w.fb.q === 0 && /^sent$/i.test(w.fb.b) &&
    w.hash.map && /Visit/.test(w.hash.pk) && w.hash.url === '' && w.stops0.split('|').length === 3 && w.stops1.split('|').length === 3 && w.stops1.split('|')[2] !== 'Kauri' && w.printOff && w.save && w.print === 'Visit', JSON.stringify(w));
  /* its own address: /pinetum is the same list on its own, a KEY link joins a phone to the others, the board's trees in squares at the top,
     a tree tried far away never counted or centred on */
  await page.evaluate(() => localStorage.setItem('da.conifers.view.v2', JSON.stringify('photo')));
  { const p2 = await ctx.newPage(); await p2.goto('https://oan.test/pinetum#k=pinetumgrouppinetumgroup12'); await sleep(2200);
    /* it opens on the pinetum itself: every crown the laser found, the name on the way in; a crown tapped offers RECORD; the key offers 1994 */
    const om = await p2.evaluate(() => { const mp = document.getElementById('mp'), c = document.getElementById('mc'), r = c.getBoundingClientRect(); return { map: !mp.hidden, crowns: +mp.dataset.crowns, back: !document.querySelector('.back').hidden, bar: Math.round(document.querySelector('.bar').getBoundingClientRect().top), w: r.width, h: r.height }; });
    /* the two trees by the west gate, read from their own tag, stand on the map for every phone; from this far the gates are left off (close in they are on it: EVERY MARK) */
    om.tag = await p2.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => r.no === '370' && r.l === 'Juniperus macropoda' && r.cr).length + ':' + (+document.getElementById('mc').dataset.gates || 0));
    { const at = await p2.evaluate(() => { const c = document.getElementById('mc'), r = c.getBoundingClientRect(), W = r.width / 2, H = r.height / 2, m = c.mk.filter(q => q.t === 't' && q.k === 'd').map(q => [r.left + q.x + q.w / 2, r.top + q.y + q.h / 2]).sort((a, b) => Math.hypot(a[0] - W, a[1] - H) - Math.hypot(b[0] - W, b[1] - H))[0]; return m || [W, H]; }); await p2.mouse.click(...at); } /* on the tree itself, where it stands */ await sleep(700); om.pk = await p2.evaluate(() => { const p = document.getElementById('pk'); return !p.hidden ? (p.querySelector('[data-a="cname"]') || p.querySelector('[data-a="open"]') ? 'ok' : p.textContent) : 'none'; });
    /* the tapped crown recorded: SEEN keeps what was seen on it, dated, and its height can be set by hand */
    await p2.click('#pk [data-a="cname"], #pk [data-a="open"]'); await sleep(500); await p2.click('#shm'); await p2.click('#obs .obb'); await sleep(150); om.obc = await p2.$$eval('#obs .obc [data-g]', b => b.length); await p2.click('#obs [data-g="GROWTH"]'); await sleep(100);
    await p2.fill('#obt', 'first candles'); await p2.click('#obs .pkg [data-o="CANDLES"]'); await sleep(150); await p2.fill('#hi', '31'); await sleep(100);
    om.seen = await p2.evaluate(() => ({ li: (document.querySelector('#obs .obl li') || {}).textContent || '', last: (document.querySelector('#obs .obh em') || {}).textContent || '' })); await UI.rec(p2); await sleep(500);
    om.rec = await p2.evaluate(() => { const R = JSON.parse(localStorage.getItem('da.conifers.rec.v1')), r = R.find(x => (x.ob || []).length); return r ? { c: r.ob[0].c, t: r.ob[0].t, hm: r.hm, cr: !!r.cr } : null; });
    await UI.map(p2); await sleep(600);
    await p2.evaluate(() => { const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); }); await sleep(200);
    await UI.more(p2); await sleep(1500); om.k1994 = await p2.evaluate(() => !document.querySelector('#lgc [data-yr]')); await UI.face(p2, 'old'); om.k1994 = om.k1994 && await p2.evaluate(() => !!document.querySelector('#lg [data-yr="1994"]') && document.querySelector('#lg [data-yr="NOW"]').getAttribute('aria-pressed') === 'true');
    /* the sheet: a tap on its head raises it to the top and back, its head and close always in view */
    await UI.face(p2, 'walks'); om.det = await p2.evaluate(() => document.getElementById('lg').dataset.d); await p2.click('#lg .lgt'); await sleep(450); om.det += ':' + await p2.evaluate(() => { const l = document.getElementById('lg'), z = l.querySelector('.lgz').getBoundingClientRect(); return l.dataset.d + ':' + (z.bottom < innerHeight && z.top > 0); }); await p2.click('#lg .lgt'); await sleep(450); om.det += ':' + await p2.evaluate(() => document.getElementById('lg').dataset.d);
    await UI.about(p2); om.audit = await p2.evaluate(() => [...document.querySelectorAll('#lg .lga button')].map(b => b.dataset.u + ':' + b.querySelector('b').textContent).join(' '));
    /* each layer switched in the key: the trees off takes every dot away, on brings them back; the three maps chosen there too */
    await UI.face(p2, 'look'); om.layers = await p2.$$eval('#lg [data-y]', b => b.map(x => x.dataset.y).join()); om.hero = await p2.evaluate(() => { const m = document.getElementById('mp'); return m.dataset.plate + ':' + (+m.dataset.paths > 20); }); await p2.click('#lg [data-y="lidar"]'); await sleep(400); om.bare = await p2.evaluate(() => document.getElementById('mp').dataset.plate); await p2.click('#lg [data-y="lidar"]'); await sleep(200); om.dots0 = await p2.evaluate(() => +document.getElementById('mp').dataset.dots);
    await p2.click('#lg [data-y="trees"]'); await sleep(300); om.dots1 = await p2.evaluate(() => +document.getElementById('mp').dataset.dots); await p2.click('#lg [data-y="trees"]'); await sleep(300);
    await UI.key(p2); await p2.click('#lg [data-v="plan"]'); await sleep(300); om.view = await p2.evaluate(() => document.getElementById('mp').dataset.view); await p2.click('#lg [data-v="land"]'); await sleep(200); om.land = await p2.evaluate(() => document.getElementById('mp').dataset.view);
    await UI.list(p2); await sleep(200);
    const sa = await p2.evaluate(() => ({ key: localStorage.getItem('da.conifers.key.v1') || '', hash: location.hash, back: document.getElementById('mp').hidden, hp: document.querySelectorAll('#hp button').length, man: !!document.querySelector('link[rel="manifest"]'), url: location.pathname }));
    await UI.map(p2); sa.toMap = await p2.evaluate(() => !document.getElementById('mp').hidden && document.querySelector('.back').hidden);
    sa.om = om; sa.back = om.tag === '2:0' && !sa.back && sa.toMap && om.map && om.crowns > 800 && !om.back && om.bar === 0 && om.pk === 'ok' && om.k1994 && om.det === 'half:full:true:half' && om.obc === 4 && /candles/i.test(om.seen.li) && /first candles/.test(om.seen.li) && /last seen/i.test(om.seen.last) && om.rec && om.rec.c === 'CANDLES' && om.rec.hm === '31' && /kinds:\d+\/\d+/.test(om.audit) && /arch:\d+\/236/.test(om.audit) && /crowns:\d+\/\d+/.test(om.audit) && om.layers === 'lidar,trees,paths,areas,contours,labels,photos,~trk' && om.dots0 > 0 && om.dots1 === 0 && om.view === 'plan' && om.land === 'land' && om.hero === 'art:true' && om.bare === 'bare';
    await p2.evaluate(() => { const R = JSON.parse(localStorage.getItem('da.conifers.rec.v1')); R.push({ id: 'far1', l: '', no: '', lat: -39.80, lon: 175.90, acc: 5, src: 'gps', at: Date.now(), ed: Date.now(), ph: [], note: '' }); localStorage.setItem('da.conifers.rec.v1', JSON.stringify(R)); });
    await p2.reload(); await sleep(1200); await UI.map(p2); await sleep(900); sa.st = await p2.evaluate(() => (document.getElementById('mp').dataset.st || '')); sa.back2 = await p2.evaluate(() => document.querySelector('.back').hidden);
    /* the tree went to the pinetum's own record, what was seen on it with it; the tree tried far away did not */
    await sleep(1500); sa.pin = await p2.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => ({ n: j.records.length, seen: j.records.some(r => (r.ob || []).some(o => o.c === 'CANDLES')), far: j.records.some(r => r.id === 'far1') })));
    /* a way drawn, set to ROAD, its point dragged, deleted and brought back; each change kept in its history and sent to the shared record */
    { const r = await p2.evaluate(() => { const b = document.getElementById('mc').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 + 40 }; }), wy = { };
      await UI.more(p2); await sleep(300); await UI.jobs(p2); await sleep(200); await p2.click('#am [data-w="path"]'); await sleep(300);
      await p2.mouse.click(r.x - 70, r.y); await sleep(120); await p2.mouse.click(r.x + 70, r.y); await sleep(120); await p2.click('#dws'); await sleep(300);
      const ways = () => p2.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.ways.v1') || '[]').filter(w => w.id[0] === 'w'));
      wy.peek = await p2.evaluate(() => { const p = document.getElementById('pk'); return !p.hidden && (p.querySelector('[data-a="wk"][aria-pressed="true"]') || {}).dataset.k; });
      await p2.click('#pk [data-a="more"]'); await p2.click('#pk [data-a="wk"][data-k="road"]'); await sleep(200); const w1 = (await ways())[0] || {}; wy.k = w1.k;
      await p2.click('#pk [data-a="wshape"]'); await sleep(300); wy.handles = await p2.evaluate(() => document.body.classList.contains('drawing') && !document.getElementById('dwr2').hidden);
      await p2.mouse.move(r.x - 70, r.y); await p2.mouse.down(); await p2.mouse.move(r.x - 40, r.y - 30, { steps: 6 }); await p2.mouse.up(); await sleep(150); await p2.click('#dws'); await sleep(300);
      const w2 = (await ways())[0] || {}; wy.moved = JSON.stringify(w2.g) !== JSON.stringify(w1.g) && w2.g.length === 2; wy.hx = (w2.hx || []).length + ':' + Object.keys((w2.hx || [{}])[0].f || {}).sort().join();
      await p2.locator('#pk [data-a="more"]:visible').click({ timeout: 9000 }).catch(() => {}); await p2.click('#pk [data-a="wdel"]'); await p2.click('#pk [data-a="wdel"]'); await sleep(200); wy.del = !!((await ways())[0] || {}).x && await p2.evaluate(() => document.getElementById('pk').hidden);
      await p2.click('#un'); await sleep(200); wy.undo = !((await ways())[0] || {}).x; await sleep(5200);
      wy.shared = await p2.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => (j.ways || []).some(w => w.id[0] === 'w' && w.k === 'road')));
      sa.ways = wy; }
    await p2.click('#kf, #key').catch(() => {}); sa.link = await p2.evaluate(() => { document.getElementById('key').click(); return document.getElementById('ki').value; });
    /* TOP 10: the dropdown, one taken out in EDIT and kept on the phone; a crown deleted, kept in its history and sent to the shared record; the live guide */
    { const t = {}; await UI.map(p2); await sleep(500);
      await UI.ten(p2); await sleep(300); t.rows = await p2.$$eval('#tpl li', l => l.length); await p2.click('#tpl [data-a="edit"]'); await sleep(150); await p2.locator('#tpl .tx').first().click(); await sleep(200);
      t.kept = await p2.evaluate(() => (JSON.parse(localStorage.getItem('da.conifers.top.v1') || '[]') || []).length); await p2.click('#lg .lgz'); await sleep(400); t.shut = await p2.evaluate(() => document.getElementById('lg').hidden);
      t.cid = await p2.evaluate(async () => { const c = document.getElementById('mc'), r = c.getBoundingClientRect(), w = ms => new Promise(f => setTimeout(f, ms)); const tap = (x, y) => { for (const k of ['pointerdown', 'pointerup']) c.dispatchEvent(new PointerEvent(k, { clientX: x, clientY: y, pointerId: 1, bubbles: true, isPrimary: true })); c.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, bubbles: true })); };
        for (let dy = -120; dy <= 120; dy += 12) for (let dx = -120; dx <= 120; dx += 12) { tap(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy); await w(60); if (document.querySelector('#pk:not([hidden]) [data-a="cdel"]')) return 1; const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); } return 0; });
      if (t.cid) { t.calm = !(await p2.locator('#pk [data-a="cdel"]').isVisible()); await p2.evaluate(() => { document.querySelector('#pk [data-k="bad"]').open = true; }); await sleep(300); await p2.click('#pk [data-a="cdel"]'); await p2.click('#pk [data-a="cdel"]'); await sleep(300); }
      t.cx = await p2.evaluate(() => { const o = (JSON.parse(localStorage.getItem('da.conifers.cx.v1') || '[]') || [])[0] || {}; return !!o.x + ':' + Object.keys(((o.hx || [])[0] || {}).f || {}).join(); });
      await sleep(5200); t.shared = await p2.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => (j.cx || []).some(o => o.x)));
      await p2.goto('https://oan.test/pinetum-guide'); await p2.waitForSelector('#gd article', { timeout: 8000 }).catch(() => {}); await p2.waitForSelector('.gdm img', { timeout: 8000 }).catch(() => {});
      t.guide = await p2.evaluate(() => ({ trees: document.querySelectorAll('#gd article').length, map: !!document.querySelector('.gdm img'), name: /McKean/.test((document.querySelector('.gdc h1') || {}).textContent || ''), print: !!document.querySelector('.gdp'), list: !document.getElementById('main').offsetHeight }));
      sa.top = t; sa.extra = t.rows === 10 && t.kept === 9 && t.shut && t.cid === 1 && t.calm && t.cx === 'true:x' && t.shared && t.guide.trees >= 5 && t.guide.map && t.guide.name && t.guide.print && t.guide.list; }
    check('CONIFER LIST on its own at /pinetum: it opens on the pinetum, every crown from the laser, a crown tapped to record, 1994 in the key; SEEN dated on a tree and its height set by hand; how much of each list is met; every tree in the pinetum to its shared record (none from far away); ← to the list; a KEY link joins this phone to the others, the board\'s trees in squares above the list, a tree tried far away neither counted nor centred on, the KEY giving the link to pass on',
      sa.url === '/pinetum' && sa.key.includes('pinetumgrouppinetumgroup12') && sa.hash === '' && sa.back && sa.hp === 10 && sa.man && /^7 TREES/.test(sa.st) && sa.back2 && sa.pin.seen && !sa.pin.far && /\/pinetum#k=pinetumgrouppinetumgroup12$/.test(sa.link) && sa.ways.peek === 'path' && sa.ways.k === 'road' && sa.ways.handles && sa.ways.moved && sa.ways.hx === '1:g,k' && sa.ways.del && sa.ways.undo && sa.ways.shared && sa.extra, JSON.stringify(sa)); await p2.close(); }
  await ctx.close();
} catch (e) { results.push(`FAIL  section notice: ${e.message.split("\n").slice(0, 12).join(" | ")} ${(e.stack.match(/run.mjs:\d+/) || [])[0]}`); }
// ───────── the pinetum's main map: the trees standing, one mark at most to a tree and none from afar; KINDS HOME AGE behind one key; a number found, one tap kept
// with its day; what else was written down, each its own record and the way back; the whole survey only when RECORDS asks for it (ONLY=survey) ─────────
if (run('survey')) try {
  const c = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(c, { survey: true }); const p = await c.newPage(); watch(p, 'survey'); const s = {}, snap1 = n => p.screenshot({ path: path.join(SHOTS, `survey-${n}.png`) });
  const D = () => p.evaluate(() => { const d = document.getElementById('mp').dataset; return Object.fromEntries(['marks', 'names', 'book', 'recs', 'standing', 'kinds', 'tints', 's'].map(k => [k, +d[k]])); });
  /* no tree has two marks, and no name lies on another */
  const clean = () => p.evaluate(() => { const c = document.getElementById('mc'), n = c.sn, o = n.filter((a, i) => n.slice(i + 1).some(b => a.x0 < b.x1 - 0.5 && b.x0 < a.x1 - 0.5 && a.y0 < b.y1 - 0.5 && b.y0 < a.y1 - 0.5)).length, own = c.mk.filter(m => m.k === 'd' && m.t === 't'); return new Set(c.sm.map(m => m.i)).size === c.sm.length && !o && !c.sm.some(m => own.some(q => Math.hypot(q.x + q.w / 2 - m.x, q.y + q.h / 2 - m.y) < 3)); });
  const wheel = async k => { await p.evaluate(k => document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: -400 * Math.log(k), clientX: 160, clientY: 400, bubbles: true, cancelable: true })), k); await sleep(1200); };
  const J = JSON.parse(fs.readFileSync(path.join(DIST, 'pinetum-trees.json'), 'utf8')), at = new Set(J.standing.filter(q => q[5] > 0).map(q => q[4]));
  await p.goto('https://oan.test/pinetum'); await p.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(4500); s.far = await D(); s.st = await p.evaluate(() => document.getElementById('mp').dataset.st); s.ttl = await p.locator('#ttl.on').isVisible(); s.hint = /Tap any tree to read about it/.test(await p.locator('#ttl').innerText()); s.c0 = await clean(); s.wide = await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth); s.shut = await p.evaluate(() => [...document.querySelectorAll('button, a')].filter(e => e.offsetWidth && getComputedStyle(e).visibility !== 'hidden').map(e => e.textContent.trim()).join()) === 'Find,Near me,Add,More'; await snap1('1-whole');
  await wheel(2); s.near = await D(); s.c1 = await clean(); await snap1('2-near'); await wheel(2.4); s.mid = await D(); s.c2 = await clean(); await snap1('3-middle'); await wheel(2); s.close = await D(); s.c3 = await clean(); await snap1('4-close');
  check('PINETUM, THE TREES STANDING: it opens on the named trees, each in its colour, a dozen names at most, the name of the place over them with one line on what to do, and four words to press and nothing else; closer, more names; no tree has two marks and no name lies on another; the count is of the trees standing that have a name', s.far.names >= 3 && s.far.names <= 14 && s.hint && s.c0 && s.far.book === 0 && s.far.recs === 0 && s.far.standing > 100 && s.far.standing <= at.size && s.far.tints === s.far.standing && new RegExp('\\b' + s.far.standing + '\\b').test(s.st) && !/1268/.test(s.st) && s.ttl && s.wide && s.shut && s.near.names > 2 && s.near.names < 40 && s.mid.marks > 0 && s.c1 && s.c2 && s.c3 && s.close.book === 0, JSON.stringify(s));
  const k = {}; await UI.nav(p, 'find'); await sleep(500); k.open = await p.locator('#bkm').isVisible() && await p.locator('#q').isVisible(); k.keys = (await p.locator('#bkm button').allInnerTexts()).join(); k.tap = await p.evaluate(() => [...document.querySelectorAll('#bkc button, #bko, #fnl .rw, #nav button')].every(b => !b.offsetHeight || b.getBoundingClientRect().height >= 41.5)); k.in = await p.evaluate(() => { const r = document.getElementById('lg').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight && r.top > innerHeight * 0.4 && !document.getElementById('nav').checkVisibility({ visibilityProperty: true, opacityProperty: true }); }); k.count = await p.locator('#fnn').textContent(); await snap1('5-find');
  for (const m of ['from', 'age', 'kind']) { await p.click(`#bkm [data-m="${m}"]`); await sleep(400); k[m] = await p.locator('#bkc button').count(); } await p.click('#bkc [data-g="pine"]'); await sleep(700); k.chip = await p.locator('#bkx').innerText(); k.shut = !(await p.locator('#lg').isVisible()); k.few = (await D()).tints; await snap1('6-pines'); await p.click('#bkx button'); await sleep(400); k.off = !(await p.locator('#bkx').isVisible()) && (await D()).tints;
  await UI.nav(p, 'find'); await p.click('#bkm [data-m="from"]'); await UI.nav(p, 'find'); await sleep(500); k.key = await p.locator('#bkx').innerText(); await snap1('7-homeland'); await p.locator('#bkx button').last().click(); await UI.ten(p); await sleep(400); k.ten = await p.locator('#tpl li').count(); await p.click('#lg .lgz'); await sleep(400); k.ten0 = await p.locator('#lg').isVisible();
  /* typed: what stands here first, each a tap away; a kind with several trees is shown on the map under one chip */
  await UI.nav(p, 'find'); await p.fill('#q', 'fir'); await sleep(300); k.typed = await p.locator('#fnr button').allInnerTexts(); await p.fill('#q', 'coast redwood'); await sleep(300); await p.locator('#fnr button').first().click(); await sleep(900); k.kind1 = await p.locator('#fo').innerText(); k.kind0 = await p.locator('#lg').isVisible(); await snap1('7-kind'); await p.click('#fo'); await sleep(300); k.kind2 = await p.locator('#fo').isVisible() || (await D()).tints !== s.far.standing;
  check('PINETUM, FIND: one key opens the name or number, and kind, homeland and planted, each a finger wide and inside the screen; one chosen puts the panel away and stands as a single chip with how many there are and its way off; homeland says so, with a way to what its colours are; the ten are in there; a name typed lists what stands here first', k.open && k.keys === 'Kind,Homeland,Planted' && k.tap && k.in && k.count.includes(String(s.far.standing)) && k.from >= 9 && k.age === 5 && k.kind >= 9 && /Pines/.test(k.chip) && k.chip.includes(String(k.few)) && k.shut && k.few > 0 && k.few < s.far.standing && k.off === s.far.standing && /homeland/.test(k.key) && k.ten === 10 && !k.ten0 && k.typed.length > 5 && /tree/.test(k.typed[0]) && /Coast redwood/.test(k.kind1) && /trees/.test(k.kind1) && !k.kind0 && !k.kind2, JSON.stringify(k));
  /* every name the map or a card shows can be typed, whole or in part, and its own kind is there under that name with how many stand here */
  { const K = {}; J.standing.filter(q => q[5] > 0).forEach(q => { const x = J.species[J.trees[q[4]][3]]; if (x) K[x[0]] = x[1]; }); await UI.nav(p, 'find'); await sleep(400);
    const miss = await p.evaluate(async K => { const q = document.getElementById('q'), out = [], ask = async t => { q.value = t; q.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(r => setTimeout(r, 130)); return [...document.querySelectorAll('#fnr button')].map(b => [b.querySelector('b').textContent, b.querySelector('i').textContent, b.querySelector('span').textContent]); };
      for (const l of Object.keys(K)) for (const t of new Set([K[l], K[l].split(' ').slice(-2).join(' '), K[l].split(' ')[0]])) { const r = (await ask(t)).find(x => x[1] === l); if (!r || r[0] !== K[l] || !/tree/.test(r[2])) out.push([l, t, r]); } await ask(''); return out; }, K);
    check('PINETUM, EVERY NAME IS FOUND: the name on the map and on the card of each of the kinds standing, typed in FIND whole, by its last words or by its first word, brings up that kind by that same name', Object.keys(K).length > 140 && !miss.length, JSON.stringify([Object.keys(K).length, miss.length, miss.slice(0, 9)])); await p.click('#lg .lgz'); await sleep(400); }
  const t = {}, find = async n => { await UI.find(p, n); return p.locator('#pk').innerText(); };
  t.card = await find('371'); t.one = await D(); t.fits = await p.evaluate(() => { const k = document.getElementById('pk'), r = k.getBoundingClientRect(); return r.top > 150 && r.left >= 0 && r.right <= innerWidth && [...k.querySelectorAll('.pka button')].every(b => { const g = document.createRange(); g.selectNodeContents(b); return g.getBoundingClientRect().width <= b.clientWidth; }); }); await snap1('8-card'); t.says = /What the records say/.test(t.card) && /Its kind/.test(t.card); await p.click('#pk [data-k="hist"] summary'); await sleep(400); t.years = await p.locator('#pk .cdt > li > b').allInnerTexts(); await snap1('8-history'); await p.click('#pk [data-k="bad"] summary'); await sleep(400);
  const rec = () => p.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]').filter(r => /^b/.test(r.ar || '')).map(r => [r.no, r.st, r.vf || ''].join(':')).join());
  await p.click('#pk [data-v="here"]'); await sleep(300); t.here = await rec(); t.c = await clean(); await p.click('#pk [data-v="wrong"]'); await sleep(300); t.wrong = await rec(); t.soft = /\?$/.test(await p.locator('#pk .pki > b').innerText()); await p.click('#pk [data-v="wrong"]'); await sleep(300); t.off = await rec();
  const was = await p.locator('#pk .pki > b').innerText(); if (await p.locator('#pk [data-a="bnext"]').count()) await p.click('#pk [data-a="bnext"]'); await sleep(1000); t.next = (await p.locator('#pk .pki > b').innerText()) !== was; await p.click('#pk .pkb'); await sleep(300);
  /* a tree where more than one was written down: it says so, and each of the rest is a tap away and back */
  const cnt = J.trees.reduce((a, q) => { a[q[4]] = (a[q[4]] || 0) + 1; return a; }, {}), two = J.standing.filter(q => q[5] === 1 && q[6].length && q[6].some(i => J.trees[i][3] !== J.trees[q[4]][3]) && J.trees[q[4]][4] && cnt[J.trees[q[4]][4]] === 1).sort((a, b) => b[2] - a[2])[0];
  if (two) { t.two = await find(J.trees[two[4]][4]); await p.evaluate(() => { document.querySelector('#pk [data-k="hist"]').open = true; }); await sleep(300); t.also = await p.locator('#pk .als button').count() === two[6].length + 1; await snap1('9-also'); await p.locator('#pk .als button').last().click(); await sleep(500); t.sub = (await D()).book === 1 && await p.locator('#pk [data-a="btree"]').isVisible(); await p.click('#pk [data-a="btree"]'); await sleep(700); t.back = await p.locator('#pk [data-a="btree"]').count() === 0 && await p.locator('#pk .als button').count() > 1; await p.click('#pk .pkb'); await sleep(300); }
  /* a number whose tree stands no more: its own record, and only that */
  const held = new Set(J.standing.flatMap(q => [q[4], ...q[6]])), lone = J.trees.find((q, i) => !held.has(i) && q[4] && cnt[q[4]] === 1 && q[3] >= 0); if (lone) { t.lone = await find(lone[4]); t.lone1 = await D(); await p.click('#pk .pkb'); await sleep(1500); t.lone0 = (await D()).book; }
  check('PINETUM, A TREE: number 371 found on its own tree with no record beside it; its history in years, from the survey to the laser; still here, wrong (its name is softened) and taken back in one tap each; the next is another kind; where several were written down it says so and lists the rest, each its own record with the way back; one that stands no more opens alone', t.says && t.years.join().startsWith('2000') && t.years.includes('2025') && t.one.recs === 0 && t.one.book <= 1 && t.fits && t.here === '371:ALIVE:' && t.c && t.wrong === '371::CF.' && t.soft && t.off === '371::' && t.next && (!two || /more than one tree at this spot/.test(t.two) && t.also && t.sub && t.back) && (!lone || /Nothing stands here now|Another tree stands/.test(t.lone) && t.lone1.book === 1 && t.lone1.recs === 0 && t.lone0 === 0), JSON.stringify(t));
  const r = {}, yr = async y => { if (!await p.locator('#fxb [data-yr="NOW"]').isVisible()) await UI.face(p, 'old'); await sleep(300); await p.click(`#fxb [data-yr="${y}"]`); await sleep(700); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 60))))); };
  r.off = (await D()).recs; await yr('2000'); r.years = await p.locator('#fxb .lgo button').count(); r.on = await D(); await p.click('#fxb [data-k="check"]'); await p.click('#lg .lgz'); await sleep(700); r.check = await p.locator('#bkx').innerText(); await snap1('10-check'); await yr('1994'); r.one = await D(); await p.click('#lg .lgz'); await sleep(500); r.name = await p.locator('#bkx').innerText(); await snap1('10-1994');
  await p.reload(); await p.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(3500); r.kept = [(await D()).recs, await p.locator('#bkx').isVisible()].join(); await yr('2000'); await p.click('#lg .lgz'); await sleep(400); await p.click('#bkx button'); await p.waitForFunction(() => !+document.getElementById('mp').dataset.recs && +document.getElementById('mp').dataset.tints > 0, null, { timeout: 9000 }).catch(() => {}); r.away = await D();
  /* close in, the ground where a tree was written down and none stands says so */
  const gone0 = J.trees.map((q, i) => [q, i]).filter(([q, i]) => !J.standing.some(z => z[4] === i || z[6].includes(i)) && q[3] >= 0 && q[4] && cnt[q[4]] === 1)[0]; await UI.find(p, gone0[0][4]); r.gone = await p.locator('#pk').innerText(); await p.click('#pk .pkb'); await sleep(400);
  check('PINETUM, OLD MAPS: today, 2000 and 1994 in one list, one at a time, each named over the map with one way back; every one of the 1268 is there as it was; the next visit opens on today; a tree that stands no more says so', r.off === 0 && r.years >= 4 && r.on.recs === 1268 && r.on.book > 0 && r.on.marks === 0 && /2000/.test(r.check) && /Nothing standing/.test(r.check) && r.one.recs === 0 && /1994/.test(r.name) && r.kept === '0,false' && r.away.recs === 0 && r.away.book === 0 && /Nothing stands here now|Another tree stands/.test(r.gone), JSON.stringify(r)); await c.close();
  /* a name chosen beside the tree, on two phones: each keeps its own word, the shared record holds both, and two that differ are shown as two */
  { const u = {}, un = J.standing.filter(q => q[5] === 0 && J.trees[q[4]][4] && cnt[J.trees[q[4]][4]] === 1), nk = q => [...new Set([q[4], ...q[6]].map(i => J.trees[i][3]).filter(i => i >= 0))], one = un.find(q => nk(q).length === 1 && / /.test(J.species[nk(q)[0]][0])), more = un.find(q => nk(q).length > 1), no = J.trees[one[4]][4], nm = J.species[nk(one)[0]][1];
    const phone = async () => { const x = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(x, { survey: true }); const z = await x.newPage(); watch(z, 'survey'); return z; };
    const go = async (z, n) => { if (!/pinetum/.test(z.url())) await z.goto('https://oan.test/pinetum'); else await z.reload(); await z.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(4500); await seek(z, n); }, seek = async (z, n) => { await UI.find(z, n); };
    const txt = z => z.locator('#pk').innerText(), num = z => z.evaluate(() => +document.getElementById('mp').dataset.standing), sent = f => (async () => { for (let i = 0; i < 40; i++) { if (await A.evaluate(async f => { const j = await (await fetch('/api/pinetum', { cache: 'no-store' })).json(); return j.records.flatMap(r => r.ob || []).filter(o => /^NAME/.test(o.c)).length === f; }, f)) return true; await sleep(500); } return false; })();
    const fits = z => z.evaluate(async () => { const f = document.getElementById('pk'); await Promise.race([Promise.all(f.getAnimations().map(a => a.finished.catch(() => {}))), new Promise(r => setTimeout(r, 3000))]); const k = document.getElementById('pk').getBoundingClientRect(), d = document.getElementById('nav').getBoundingClientRect(); const bad = [...document.querySelectorAll('#pk .nms button, #pk .pka button')].filter(b => { const r = b.getBoundingClientRect(); return !(r.height >= 41.5 && r.left >= k.left && r.right <= k.right && b.scrollWidth <= b.clientWidth + 1); }).map(b => [b.textContent, b.scrollWidth, b.clientWidth, Math.round(b.getBoundingClientRect().height)].join(':')); return k.top > 110 && k.bottom <= innerHeight + 1 && k.left >= 0 && k.right <= innerWidth && !bad.length || JSON.stringify([k.top, k.bottom, d.top, k.left, k.right, bad]); });
    /* a page and its code are of one release: a slow signal once gave the new page the code kept from before, and KINDS did nothing */
    { const rd = f => fs.readFileSync(path.join(ROOT, 'dist', f), 'utf8'), w = rd('sw.js'), rel = (/const V = 'da-v(\d+)'/.exec(w) || [])[1], pg = (/conifers\.js\?v=(\d+)"/.exec(rd('conifers.html')) || [])[1], kept = (/'conifers\.js\?v=(\d+)'/.exec(w) || [])[1];
      check('PINETUM, ITS CODE: the page, its code and the offline copy all name one release', !!rel && rel === pg && rel === kept, JSON.stringify({ rel, pg, kept })); }
    /* the trees that need a name, asked for in KINDS: only they are lit, NEXT TREE goes from one to another, and naming one leaves one fewer */
    { const o = {}, Z = await phone(); await Z.goto('https://oan.test/pinetum'); await Z.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(4500); const tint = n => Z.waitForFunction(n => +document.getElementById('mp').dataset.tints === n, n, { timeout: 9000 }).then(() => true).catch(() => false), all = J.standing.filter(q => q[5] === 0).length;
      await UI.nav(Z, 'find'); await sleep(400); o.tall = await Z.evaluate(() => { const r = document.getElementById('lg').getBoundingClientRect(), b = document.getElementById('bko').getBoundingClientRect(); return r.bottom <= innerHeight && b.height >= 43.5; }); await Z.screenshot({ path: path.join(SHOTS, 'survey-16-row.png') }); await Z.click('#bko'); o.lit = await tint(all); o.chip = await Z.locator('#bkx').innerText(); o.shut = !(await Z.locator('#lg').isVisible()); await sleep(600); await Z.screenshot({ path: path.join(SHOTS, 'survey-17-open.png') });
      await seek(Z, no); const out = []; for (let i = 0; i < 4; i++) { out.push(await Z.locator('#pk .nms').isVisible() ? await Z.evaluate(() => document.querySelector('#pk [data-a="bnext"]').dataset.id) : 'none'); await Z.click('#pk [data-a="bnext"]'); await sleep(1300); } o.walk = new Set(out).size === 4 && !out.includes('none'); await Z.screenshot({ path: path.join(SHOTS, 'survey-18-next.png') });
      await seek(Z, no); await Z.click('#pk [data-a="nm"]'); o.less = await tint(all - 1); o.still = (await Z.locator('#bkx').innerText()).includes(String(all - 1)); await Z.evaluate(() => document.getElementById('un').click()); o.back = await tint(all); await Z.click('#pk .pkb'); await Z.click('#bkx button'); o.off = await tint(s.far.standing);
      for (let i = 0; i < 30 && await Z.evaluate(async () => (await (await fetch('/api/pinetum', { cache: 'no-store' })).json()).records.flatMap(r => r.ob || []).some(x => /^NAME/.test(x.c))); i++) await sleep(500);
      check('PINETUM, THE TREES THAT NEED A NAME: a row in FIND lights only them, with how many there are; NEXT TREE walks from one to the next; one named is one fewer, taken back it returns; its chip brings every kind back', o.tall && o.lit && /need a name/.test(o.chip) && o.chip.includes(String(all)) && o.shut && o.walk && o.less && o.still && o.back && o.off, JSON.stringify([o, out])); await Z.context().close(); }
    const A = await phone(), B = await phone(); if (more) { await go(A, J.trees[more[4]][4]); u.two = await txt(A); u.f0 = await fits(A); await A.screenshot({ path: path.join(SHOTS, 'survey-11-two.png') }); }
    await go(A, no); u.n0 = await num(A); u.ask = await txt(A); u.f1 = await fits(A); await A.screenshot({ path: path.join(SHOTS, 'survey-12-ask.png') });
    await A.click('#pk [data-a="nm"]'); await sleep(500); u.mine = await txt(A); u.n1 = await num(A); u.f2 = await fits(A); await A.screenshot({ path: path.join(SHOTS, 'survey-13-chosen.png') }); u.s1 = await sent(1);
    await A.evaluate(() => document.getElementById('un').click()); await sleep(900); u.undo = await num(A) === u.n0 && await A.locator('#pk .nms').isVisible(); u.s0 = await sent(0); await A.click('#pk [data-a="nm"]'); u.s2 = await sent(1); await go(A, no); u.kept = /You chose/.test(await txt(A)) && await num(A) === u.n1;
    await go(B, no); await B.waitForSelector('#pk [data-a="nmc"]', { timeout: 12000 }).catch(() => {}); u.other = await txt(B); u.b1 = await num(B); await B.click('#pk [data-k="bad"] summary'); await sleep(400); await B.click('#pk [data-a="nmc"]'); await B.click('#pk [data-a="nmt"]'); await B.fill('#nmi', 'dawn redwood'); await sleep(300); u.f3 = await fits(B); await B.screenshot({ path: path.join(SHOTS, 'survey-14-type.png') }); await B.click('#nmr button'); await sleep(500); u.split = await txt(B); u.b2 = await num(B); u.f4 = await fits(B); await B.screenshot({ path: path.join(SHOTS, 'survey-15-disagree.png') }); u.s3 = await sent(2);
    await go(A, no); await A.waitForFunction(() => /disagree/.test(document.getElementById('pk').innerText), null, { timeout: 12000 }).catch(() => {}); u.both = await txt(A); u.a2 = await num(A); await B.click('#pk [data-a="nm"][aria-pressed="true"]'); u.s4 = await sent(1); await go(A, no); await A.waitForFunction(() => /You chose/.test(document.getElementById('pk').innerText), null, { timeout: 12000 }).catch(() => {}); u.again = await txt(A);
    await A.evaluate(() => { document.querySelector('#pk [data-k="hist"]').open = true; }); await sleep(300); u.old = await A.locator('#pk .cdt > li').count(); u.rec = /2000/.test(await A.locator('#pk .cdt').innerText()) && u.old >= 2;
    check('PINETUM, A NAME CHOSEN BESIDE THE TREE: the names it could be are buttons, each a finger wide; one tap names it, with its day, for everyone; UNDO takes it back everywhere; it is there after a reload and on a second phone; that phone types another and both say people disagree, the tree unnamed till one changes; the old records stand as they were, a tap away',
      (!more || /Which one is it/.test(u.two) && u.f0 === true) && /Is this an? /.test(u.ask) && u.ask.includes(nm) && u.f1 === true && u.f2 === true && u.f3 === true && u.f4 === true && /You chose this name on/.test(u.mine) && u.n1 === u.n0 + 1 && u.s1 && u.undo && u.s0 && u.s2 && u.kept && /1 person chose this name/.test(u.other) && u.b1 === u.n1 && /People disagree/.test(u.split) && /Dawn redwood/i.test(u.split) && u.b2 === u.n0 && u.s3 && /People disagree/.test(u.both) && u.a2 === u.n0 && u.s4 && /You chose/.test(u.again) && u.old >= 1 && u.rec, JSON.stringify(u)); await A.context().close(); await B.context().close(); }
  /* the list of kinds, the walks and the checklists: all from the trees on the map, over the map, and away again to the same place; ticks and lists are there the next time */
  { const w = {}, x = await newCtx({ viewport: { width: 402, height: 660 }, isMobile: true, hasTouch: true, geolocation: { latitude: -36.8485, longitude: 174.7633, accuracy: 20 }, permissions: ['geolocation'] }); await wire(x, { survey: true }); const z = await x.newPage(); watch(z, 'survey'); const at = async () => { let a = '', n = 0; for (let i = 0; i < 20 && n < 3; i++) { const b = await z.evaluate(() => { dispatchEvent(new Event('pagehide')); return sessionStorage.getItem('da.conifers.at'); }); n = b === a ? n + 1 : 0; a = b; await sleep(250); } return JSON.parse(a).slice(0, 3); }, same = (a, b) => Math.abs(a[0] - b[0]) < 2e-5 && Math.abs(a[1] - b[1]) < 2e-5 && Math.abs(a[2] / b[2] - 1) < 0.01, face = () => z.evaluate(() => document.getElementById('lg').hidden ? '' : document.getElementById('lg').dataset.face), go = async () => { await z.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(3500); };
    await z.goto('https://oan.test/pinetum'); await go(); w.share = await z.evaluate(() => { let n = 0, m = 0; for (let y = 5; y < innerHeight; y += 10) for (let q = 5; q < innerWidth; q += 10) { n++; const e = document.elementFromPoint(q, y); if (e && e.id === 'mc') m++; } return Math.round(m / n * 100); });
    await z.evaluate(() => document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: -350, clientX: 160, clientY: 300, bubbles: true, cancelable: true }))); await sleep(1200); const a0 = await at();
    await UI.nav(z, 'find'); await z.click('#fnl [data-t="all"]'); await sleep(400); w.kinds = await z.evaluate(() => [document.querySelectorAll('#list .tr').length, +document.getElementById('mp').dataset.kinds].join()); w.trees = (await z.locator('#kdn').innerText()).includes(await z.evaluate(() => document.getElementById('mp').dataset.standing)); await z.locator('#list .nm').nth(4).click(); await sleep(400); await z.click('#list .open .mp'); await sleep(1200); w.shown = await z.locator('#fo').isVisible() && await face() === ''; await z.click('#fo'); await sleep(900); for (let k = 0; k < 12 && !same(await at(), a0); k++) await sleep(250); w.at = [a0, await at()]; w.a1 = same(w.at[1], a0);
    for (const f of ['guide', 'walks', 'old', 'look', 'foot']) { await UI.face(z, f); const n = await face(); await z.click('#lgk'); await sleep(250); w[f] = n + '>' + await face(); await z.click('#lg .lgz'); await sleep(300); } await UI.face(z, 'guide'); await z.goBack(); await sleep(400); w.phone = await face(); await UI.shut(z); await sleep(300); w.at.push(await at()); w.a2 = same(w.at[2], a0);
    await UI.face(z, 'walks'); w.walks = await z.locator('#fxb [data-wk]').count(); await z.click('#fxb [data-wk="river"]'); await sleep(1500); w.river = await z.locator('#pk').innerText(); await z.click('#pk .pkb'); await z.locator('#bkx [data-x="wx"]').click(); await sleep(900); w.a3 = same(await at(), a0);
    await UI.face(z, 'walks'); await z.click('#fxb [data-wk="world"]'); await sleep(1500); await z.locator('#pk [data-a="ktick"]').first().click(); await sleep(200); w.tick = /1 of 11 found/.test(await z.locator('#pk').innerText()); await z.locator('#pk [data-a="kstop"]').nth(1).click(); await sleep(1300); w.stop = await z.locator('#pk [data-a="ktick"]').isVisible() && await z.locator('#pk .pki > b').innerText(); await z.locator('#pk [data-a="kadd"]').click(); await z.locator('#pk [data-a="knew"]').click(); await sleep(200); await z.click('#pk .pkb'); await sleep(500); w.back = /1 of 11 found/.test(await z.locator('#pk').innerText());
    await z.reload(); await go(); await UI.face(z, 'walks'); w.list = /My trees/.test(await z.locator('#fxb').innerText()); await z.click('#fxb [data-wk="world"]'); await sleep(900); w.kept = /1 of 11 found/.test(await z.locator('#pk').innerText()); await z.screenshot({ path: path.join(SHOTS, 'survey-20-walk.png') }); await z.click('#pk .pkb'); await z.locator('#bkx [data-x="wx"]').click(); await sleep(700);
    check('PINETUM, WALKS AND LISTS OVER THE MAP: nine parts in ten of the screen are map; the kinds listed are the kinds standing; a kind shown and put away, the guide, the walks, the old maps and the layers each go back a step at a time and leave the map where it was, by the phone\'s own back too; seven walks and more, the river one with its warning; a stop ticked, a tree put on a list, both there after a reload', w.share >= 90 && w.kinds.split(',')[0] === w.kinds.split(',')[1] && +w.kinds.split(',')[0] > 140 && w.trees && w.shown && w.a1 && w.a2 && w.a3 && w.guide === 'guide>key' && w.walks >= 7 && w.old === 'old>key' && w.look === 'look>key' && w.foot === 'save>key' && w.phone === 'key' && /after rain/.test(w.river) && /Nobody has walked/.test(w.river) && w.tick && w.stop && w.back && w.list && w.kept, JSON.stringify(w));
    /* far away: said so, and your own dot, put where you tap, leaves the map as close as it was, and stays yours when the phone finds a place */
    const n = {}, S = () => z.evaluate(() => +document.getElementById('mp').dataset.s); await z.evaluate(() => document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: -560, clientX: 200, clientY: 300, bubbles: true, cancelable: true }))); await sleep(1200); const s0 = await S(); await UI.nav(z, 'near'); await sleep(2500); n.away = await z.locator('#nrb').innerText(); await z.click('#nrb [data-w="tap"]'); await sleep(900); const s1 = await S(); await z.touchscreen.tap(210, 200); await sleep(1500); n.list = await z.locator('#nrb').innerText(); await x.setGeolocation({ latitude: -36.8486, longitude: 174.7634, accuracy: 9 }); await sleep(2000); await z.click('#lg .lgz'); await sleep(700); n.s = [s0, s1, await S()]; await x.close();
    const f = await newCtx({ viewport: { width: 402, height: 660 }, isMobile: true, hasTouch: true }); await f.addInitScript(() => { const no = !sessionStorage.getItem('ok'); sessionStorage.setItem('ok', '1'); Object.defineProperty(navigator, 'geolocation', { value: { watchPosition(ok, bad) { setTimeout(() => no ? bad({ code: 1 }) : ok({ coords: { latitude: -39.8784, longitude: 175.9652, accuracy: 6 }, timestamp: Date.now() }), 60); return 1; }, clearWatch() {}, getCurrentPosition(ok, bad) { if (bad) bad({ code: 1 }); } } }); }); await wire(f, { survey: true }); const y = await f.newPage(); watch(y, 'survey');
    await y.goto('https://oan.test/pinetum'); await y.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(3000); await UI.nav(y, 'near'); await y.waitForFunction(() => !/^Finding where you are/.test(document.getElementById('nrb').innerText), null, { timeout: 8000 }).catch(() => {}); await sleep(700); n.no = await y.locator('#nrb').innerText(); await y.click('#nrb [data-w="again"]'); await sleep(6500); n.yes = await y.locator('#nrb').innerText(); await f.close();
    check('PINETUM, WHERE YOU ARE: a no from the phone says how to allow it, and once allowed the page asks again and finds you, back on the same map; far away it says how far; your own dot keeps the map as close as it was', /not sharing/.test(n.no) && /Safari Websites/.test(n.no) && !/not sharing/.test(n.yes) && /\d+ m/.test(n.yes) && /Your location works/.test(n.away) && /km from the pinetum/.test(n.away) && /\d+ m/.test(n.list) && n.s.every(v => Math.abs(v / n.s[0] - 1) < 0.02), JSON.stringify(n)); }
  /* photographs added to many trees: every tree keeps its one small dot, a dark centre says that it has a photograph, none lies over the map; on the card the newest, how many, and all of them large */
  { const w = {}, x = await newCtx({ viewport: { width: 402, height: 660 }, isMobile: true, hasTouch: true }); await wire(x, { survey: true }); const T1 = J.standing.filter(q => q[5] > 0).slice(0, 40).map((q, i) => ({ id: 'many' + i, by: 'many', ar: J.trees[q[4]][0], l: J.species[J.trees[q[4]][3]][0], no: '', lat: q[0], lon: q[1], acc: 4, src: 'map', at: 1e12 + i, ed: 1e12 + i, ob: [], note: '', ph: [0, 1].slice(0, 1 + i % 2).map(k => ({ id: 'manyp' + i + k, tag: 'TREE', at: 1e12 + k })) }));
    await x.addInitScript(R => { if (!localStorage.getItem('many')) { localStorage.setItem('many', '1'); localStorage.setItem('da.conifers.rec.v1', JSON.stringify(R)); } }, T1); const z = await x.newPage(); watch(z, 'survey'); await z.goto('https://oan.test/pinetum'); await z.waitForFunction(() => +document.getElementById('mp').dataset.standing > 0, null, { timeout: 20000 }); await sleep(4000);
    const st = () => z.evaluate(() => { const c = document.getElementById('mc'); return { big: c.mk.filter(m => m.t === 't' && m.n > 0).length, over: c.mk.filter(m => m.k === 'p').length, ph: c.sm.filter(m => m.ph).length, r: Math.max(0, ...c.sm.map(m => m.r)) }; }), zoom = async k => { await z.evaluate(k => document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: -400 * Math.log(k), clientX: 200, clientY: 320, bubbles: true, cancelable: true })), k); await sleep(1300); };
    w.n = await z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => (r.ph || []).length).length); w.a = await st(); await zoom(2); w.b = await st(); await zoom(2.2); w.c = await st(); await z.screenshot({ path: path.join(SHOTS, 'survey-21-photos.png') }); await x.close();
    check('PINETUM, MANY TREES WITH PHOTOGRAPHS: forty trees with a photograph are forty small dots like any other, each with its dark centre once the map is close, and no photograph over the map', w.n >= 40 && [w.a, w.b, w.c].every(q => q.over === 0 && q.r < 5 && q.big <= 2) && w.c.ph > 0, JSON.stringify(w)); }
} catch (e) { check('PINETUM, THE TREES STANDING', false, e.message.split('\n').slice(0, 8).join(' | ') + ' ' + ((e.stack || '').match(/run.mjs:\d+:\d+/g) || []).slice(0, 2).join(' ')); }

// ───────── the pinetum's record held safe, on a real phone and the real approval page: a phone takes its own tree away, PUT BACK returns it there too (ONLY=record) ─────────
if (run('record')) try {
  /* a walk kept as a picture: its metres are the way round by the paths, the same on the paper and on the screen, and every stop has a name */
  { const cw = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, acceptDownloads: true }); await wire(cw); const w = await cw.newPage(); watch(w, 'record'); const S = [['Juniperus macropoda', '370', -39.878312, 175.962872], ['', '513', -39.878875, 175.964743], ['', '', -39.878747, 175.964808], ['Pinus strobus', '20', -39.878561, 175.965045]], code = Buffer.from(JSON.stringify({ n: 'Paths', s: S })).toString('base64url');
    await cw.addInitScript(() => { const P = CanvasRenderingContext2D.prototype, o = P.fillText; window.INK = []; P.fillText = function (t, ...a) { if (this.canvas.width === 576) window.INK.push(String(t)); return o.call(this, t, ...a); }; });
    await w.goto('https://oan.test/pinetum#w=' + code); await w.waitForSelector('#pk [data-a="fopen"]', { timeout: 20000 }); await sleep(2500); await w.click('#pk [data-a="fopen"]'); await w.waitForSelector('#fst li'); await sleep(400);
    const m = await w.locator('#fsm').innerText().catch(() => ''), li = await w.locator('#fst li b').allInnerTexts(), [dl] = await Promise.all([w.waitForEvent('download', { timeout: 10000 }).catch(() => null), w.click('#fsv')]); await sleep(300); const ink = await w.evaluate(() => window.INK), head = ink.find(t => /Trees/.test(t)) || '', on = +(/(\d+) m/.exec(m) || [])[1], paper = +(/(\d+) m/.exec(head) || [])[1];
    if (dl) fs.copyFileSync(await dl.path(), path.join(SHOTS, 'pinetum-walk-paper.jpg'));
    check('PINETUM, A WALK ON PAPER: the metres are the way round by the paths, one figure on the screen and on the paper, well over the straight line; a tree with no name goes by its number, one with neither by its height', on === paper && on > 300 && !ink.includes('?') && ink.includes('No. 513') && ink.some(t => /^\d+ m tall$/.test(t)) && li.length === 4 && !li.includes('?'), JSON.stringify({ m, head, li, ink: ink.slice(0, 24) })); await cw.close(); }
  const c = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(c); const p = await c.newPage(); watch(p, 'record');
  await c.addInitScript(() => { if (!localStorage.getItem('rec.seed')) { localStorage.setItem('rec.seed', '1'); localStorage.setItem('da.conifers.me.v1', '"zz9z"'); const t = Date.now() - 6e6; localStorage.setItem('da.conifers.rec.v1', JSON.stringify([1, 2].map(n => ({ id: 'keep' + n, by: 'zz9z', l: 'Pinus pinea', lat: -39.8784 + n / 1e4, lon: 175.9652, at: t, ed: n === 2 ? t + 9e8 : t, ph: [], ob: [] })))); } });
  const G = () => p.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json())), has = j => j.records.filter(r => /^keep/.test(r.id)).map(r => r.id).sort().join(), mine = () => p.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1')).map(r => r.id).filter(i => /^keep/.test(i)).sort().join());
  await p.goto('https://oan.test/pinetum'); await sleep(3500); const s1 = await G(), clock = await p.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.mw.v1')).length === 26);
  /* its own tree taken away, as the ✕ on its sheet does it */
  await p.evaluate(() => { const R = JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => r.id !== 'keep1'), g = JSON.parse(localStorage.getItem('da.conifers.gone.v2') || '{}'); g.keep1 = Date.now(); localStorage.setItem('da.conifers.rec.v1', JSON.stringify(R)); localStorage.setItem('da.conifers.gone.v2', JSON.stringify(g)); localStorage.setItem('da.conifers.pind.v1', '1'); });
  await p.reload(); await sleep(3500); const s2 = await G(), l2 = await mine();
  const d = await newCtx({ viewport: { width: 1200, height: 900 } }); await wire(d); const q = await d.newPage(); watch(q, 'record'); q.on('dialog', x => x.accept()); await q.goto('https://oan.test/admin.html'); await sleep(800); await q.fill('input[type=password]', ADMIN_KEY); await q.keyboard.press('Enter'); await sleep(1200); await q.evaluate(() => { location.hash = 'pinetum'; }); await sleep(400); await q.goto('https://oan.test/admin.html#pinetum'); await q.reload(); await sleep(1800);
  const op = await q.evaluate(() => [...document.querySelectorAll('select[aria-label="COPY"] option')].map(o => o.textContent)); await q.selectOption('select[aria-label="COPY"]', { label: op.find(x => /^BEFORE/.test(x)) || '' }); await q.getByRole('button', { name: 'RESTORE MISSING TREES ONLY' }).click(); await sleep(1500); const said = await q.evaluate(() => (document.getElementById('pin-back') || {}).textContent); await q.locator('select[aria-label="COPY"]').scrollIntoViewIfNeeded(); await shot(q, 'admin-pinetum-back.png');
  await p.reload(); await sleep(3500); const s3 = await G(), l3 = await mine(); await p.reload(); await sleep(3000); const s4 = await G();
  const far = await p.evaluate(() => Math.max(...JSON.parse(localStorage.getItem('da.conifers.rec.v1')).map(r => r.ed || 0)) <= Date.now() + 1000);
  check('PINETUM RECORD: a phone takes its own tree away and it goes for everyone; PUT BACK on the approval page returns it to everyone and to that phone, and it stays; an edit dated in the future is set to now on the phone too',
    has(s1) === 'keep1,keep2' && clock && has(s2) === 'keep2' && l2 === 'keep2' && /^Put back: [1-9]/.test(said || '') && has(s3) === 'keep1,keep2' && l3 === 'keep1,keep2' && has(s4) === 'keep1,keep2' && far, JSON.stringify([has(s1), clock, has(s2), l2, op, said, has(s3), l3, has(s4), far]));
  /* in the field: no signal, a slip of the thumb, the phone's own back */
  { const s = {}, e = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, geolocation: { latitude: -39.8784, longitude: 175.9652, accuracy: 4 }, permissions: ['geolocation'] }); await wire(e); await e.addInitScript(() => { if (!localStorage.getItem('fld')) { localStorage.setItem('fld', '1'); localStorage.setItem('da.conifers.me.v1', '"fld1"'); const t = Date.now() - 9e6; localStorage.setItem('da.conifers.feat.v1', JSON.stringify([{ id: 'fldgate', k: 'gate', n: 'Top gate', note: '', g: [[-39.8786, 175.9654]], at: t, ed: t, ph: [], s: 'OPEN', by: 'fld1' }, { id: 'fldlong', k: 'track', n: 'Long', note: '', g: [...Array(450).keys()].map(i => [-39.8790 + i * 2e-6, 175.9640 + i * 3e-6]), at: t, ed: t, ph: [], by: 'fld1' }])); localStorage.setItem('da.conifers.pind.v1', '1'); } });
    const z = await e.newPage(); watch(z, 'record'); const FE = () => z.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => Object.fromEntries(j.feat.map(f => [f.id, [f.s || '', f.g.length].join()]))));
    await z.goto('https://oan.test/pinetum'); await sleep(3500); s.sent = await FE();
    await z.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => !window.OFFL, configurable: true }); window.OFFL = 1; }); await UI.rec(z); await sleep(400); await z.fill('#sp', '12'); await z.fill('#sp', ''); s.no = await z.inputValue('#no'); await z.fill('#sp', 'radi'); await z.click('#sug button'); s.alive = await Promise.race([z.evaluate(() => 1), sleep(4000).then(() => 0)]); await UI.rec(z); await sleep(500); s.card = await z.locator('#pk').isVisible(); await z.goBack(); await sleep(400); s.back = !(await z.locator('#pk').isVisible()) && /pinetum/.test(z.url());
    await z.evaluate(() => { window.OFFL = 0; }); await UI.more(z); await sleep(400); await UI.jobs(z); await sleep(300); await z.click('#am [data-l="jobs"]'); await sleep(400); await z.locator('#fll button', { hasText: 'Top gate' }).first().click(); await sleep(700); if (!await z.locator('#fs').isVisible()) await z.click('#pk [data-a="fopen"]'); await sleep(400); await z.locator('#fsc button', { hasText: 'Open' }).first().click(); await sleep(200); s.doing = await z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.feat.v1')).find(f => f.id === 'fldgate').s); if (s.doing === 'OPEN') { await z.locator('#fsc button', { hasText: 'Doing' }).first().click(); await sleep(200); } await sleep(3600); s.on = (await FE()).fldgate; await z.click('#un'); await sleep(4000); s.undone = [(await FE()).fldgate, await z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.feat.v1')).find(f => f.id === 'fldgate').s)].join('|');
    /* the list redrawn while the camera is open: the photo still lands on its own kind of tree */
    await z.goto('https://oan.test/pinetum'); await sleep(2500); await UI.list(z); await sleep(500); await UI.q(z, 'cathaya'); await sleep(200); await z.click('#list .nm'); await sleep(300);
    { const h = await z.$('#list .open .pk input'), [fc] = await Promise.all([z.waitForEvent('filechooser'), h.evaluate(x => x.click())]); await UI.q(z, 'cathay'); await sleep(300); s.gone = !(await h.evaluate(x => x.isConnected)); await fc.setFiles(path.join(DIST, 'printer-top.jpg'));
      await z.waitForFunction(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]').some(r => r.l === 'Cathaya argyrophylla' && r.ph.length === 1), null, { timeout: 8000 }).catch(() => {}); s.cam = await z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1') || '[]').filter(r => r.l === 'Cathaya argyrophylla').map(r => r.ph.length).join()); }
    check('PINETUM IN THE FIELD: with no signal a tree is named and the page still answers; a number typed and cleared leaves none; the phone\'s back closes a tree\'s card and stays; a track of 450 points reaches everyone; UNDO of what was already sent holds, here and for everyone; a photo taken while the list was redrawn is kept', s.gone && s.cam === '1' && s.sent.fldgate === 'OPEN,1' && /^,(399|400)$/.test(s.sent.fldlong || '') && s.no === '' && s.alive === 1 && s.card && s.back && s.on === 'DOING,1' && s.undone === 'OPEN,1|OPEN', JSON.stringify(s)); await e.close(); }
  /* under trees, the fix 18 m out and no signal: RECORD goes in to where it stands, the crown tapped is the tree, DONE keeps it with no name, one UNDO takes
     it back whole; the next is named by the likely kind, three taps in all; one begun and left leaves nothing, here or for anyone */
  for (const [w, h] of [[390, 844], [360, 640]]) { const s = { w }, e = await newCtx({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, geolocation: { latitude: -39.8786, longitude: 175.9655, accuracy: 18 }, permissions: ['geolocation'] }); await wire(e);
    await e.addInitScript(() => { if (!localStorage.getItem('gps')) { localStorage.setItem('gps', '1'); localStorage.setItem('da.conifers.me.v1', '"gps1"'); const t = Date.now() - 9e6; localStorage.setItem('da.conifers.rec.v1', JSON.stringify([{ id: 'gpsone', by: 'gps1', l: 'Pinus pinea', no: '', lat: -39.8790, lon: 175.9670, acc: 5, src: 'gps', at: t, ed: t, ph: [], note: '' }])); } });
    const z = await e.newPage(); watch(z, 'record'); const M = () => z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => r.by === 'gps1' && r.id !== 'gpsone')), T = x => z.textContent(x), ids = () => z.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => j.records.filter(r => r.by === 'gps1').length));
    await z.goto('https://oan.test/pinetum'); await sleep(4500); await UI.rec(z); await sleep(3600); s.blank = (await M()).length + ':' + await ids(); await z.click('#shb'); await sleep(300); s.left = (await M()).length;
    await z.evaluate(() => { Object.defineProperty(navigator, 'onLine', { get: () => false, configurable: true }); }); await UI.ten(z); await sleep(200); await UI.rec(z); await sleep(900); s.top = await z.locator('#tpl').isVisible(); s.near = await z.evaluate(() => +document.getElementById('mp').dataset.s) >= 3;
    s.seen = await z.evaluate(() => [...document.querySelectorAll('button, a, input, label')].filter(x => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.top < innerHeight && r.bottom > 0 && (!x.checkVisibility || x.checkVisibility({ opacityProperty: true, visibilityProperty: true })); }).length);
    for (let k = 0; k < 12 && !/^The laser measured/.test(await T('#gps')); k++) { await z.touchscreen.tap(w / 2 + (k % 4) * 24 - 40, 130 + Math.floor(k / 4) * 24); await sleep(400); } s.gps = await T('#gps'); { const r = (await M())[0] || {}; s.on = !!r.cr && r.src === 'lidar' && r.ch > 1; }
    await UI.rec(z); await sleep(500); s.kept = (await M()).length === 1 && await z.locator('#pk [data-a="open"]').isVisible() && await z.locator('#pk .tl').count() === 1; await z.click('#un'); await sleep(300); s.undone = (await M()).length === 0 && !(await z.locator('#pk').isVisible());
    await UI.rec(z); await sleep(700); s.guess = await z.evaluate(() => (document.querySelector('#sug button') || {}).textContent); await z.click('#sug button'); await UI.rec(z); await sleep(500); s.named = (await M()).map(r => r.l).join(); s.fact = /pine nuts/.test(await T('#pk')); await UI.rec(z); await sleep(300); s.safe = !(await z.locator('#un').isVisible()); await z.click('#shb'); await sleep(200); s.safe = s.safe && await z.locator('#un').isVisible() && (await M()).length === 1; await shot(z, 'pinetum-saved-' + w + '.png');
    check('PINETUM, ONE TREE AFTER ANOTHER ' + w + ': the fix 18 m out and no signal, RECORD goes in to where it stands with the ten put away, a tap on a crown is the tree, DONE keeps it nameless and one UNDO takes it back whole; the next named by its likely kind in three taps, its card with the one thing to know; one begun and left leaves nothing', s.blank === '1:1' && s.left === 0 && !s.top && s.near && s.seen <= 10 && /^The laser measured this tree at \d+ m/.test(s.gps) && s.on && s.kept && s.undone && s.guess === 'Stone pine' && s.named === 'Pinus pinea' && s.fact && s.safe, JSON.stringify(s)); await e.close(); }
  /* someone who knows nothing of conifers: the first tap goes in to a tree drawn as tall as it is, nothing to break in sight, and a tap on another is another; one RECORD */
  { const s = {}, e = await newCtx({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true }); await wire(e); const z = await e.newPage(); watch(z, 'record'); await z.goto('https://oan.test/pinetum'); await sleep(4500);
    const S = () => z.evaluate(() => +document.getElementById('mp').dataset.s), up = () => z.evaluate(() => { const t = document.querySelector('#pk:not([hidden]) .tl'); return t ? t.innerHTML : ''; }); s.s0 = await S();
    for (let k = 0; k < 12 && !(await up()); k++) { await z.touchscreen.tap(150 + (k % 3) * 22, 300 + Math.floor(k / 3) * 22); await sleep(900); } const a = await up(); s.drawn = !!a; s.in = s.s0 < 1.2 && await S() >= 2.5; s.calm = !(await z.locator('#pk [data-a="cdel"], #pk [data-a="del"]').first().isVisible());
    let b = a; for (let k = 0; k < 12 && (!b || b === a); k++) { await z.touchscreen.tap(70 + (k % 4) * 70, 70 + Math.floor(k / 4) * 40); await sleep(500); b = await up(); } s.next = !!b && b !== a && !(await z.locator('#pk [data-a="next"]').count()) && await z.locator('#pk .pka button:visible').count() <= 2; await shot(z, 'pinetum-next.png'); s.card = await z.evaluate(() => { const r = document.getElementById('pk').getBoundingClientRect(); return r.right <= innerWidth && r.bottom < innerHeight + 1; });
    check('PINETUM, A FIRST VISIT: the first tap on the map goes in to a tree, drawn as tall as it is beside a person, with nothing to break in sight and two keys at most; a tap on another tree is that tree', s.drawn && s.in && s.calm && s.next && s.card, JSON.stringify(s)); await e.close(); }
  /* the × only closes: what was typed is kept, with UNDO; Escape too; a finger held still begins a tree there, one that moves or is joined by another does not;
     to the farm and back is the same place; PHOTO with no signal is the land; another phone's tree is looked for when the map is touched, once in 15 s */
  { const s = {}, e = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(e); const z = await e.newPage(); watch(z, 'record'); let asks = 0; z.on('request', r => { if (/\/api\/pinetum$/.test(r.url()) && r.method() === 'GET') asks++; });
    const M = () => z.evaluate(() => { const me = JSON.parse(localStorage.getItem('da.conifers.me.v1')); return JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => r.by === me); }), V = x => z.locator(x).isVisible(), S = () => z.evaluate(() => +document.getElementById('mp').dataset.s);
    await z.goto('https://oan.test/pinetum'); await sleep(4500); s.names = await z.evaluate(() => [document.getElementById('mc').getAttribute('aria-label'), document.getElementById('me').getAttribute('aria-label')].join());
    await UI.rec(z); await sleep(300); s.focus = await z.evaluate(() => document.getElementById('sh').contains(document.activeElement) && document.activeElement.tagName !== 'INPUT'); await z.fill('#sp', 'some pine'); await z.click('#shb'); await sleep(400); s.x = [await V('#plh'), await V('#sh'), await V('#un'), (await M()).map(r => r.l).join()].join(); await z.click('#un'); await sleep(300); s.un = (await M()).length;
    await UI.rec(z); await sleep(300); await z.keyboard.press('Escape'); await sleep(300); s.esc = !(await V('#sh')) && (await M()).length === 0;
    const P = (k, id, x, y) => z.evaluate(([k, id, x, y]) => document.getElementById('mc').dispatchEvent(new PointerEvent(k, { clientX: x, clientY: y, pointerId: id, isPrimary: id === 1, bubbles: true, pointerType: 'touch' })), [k, id, x, y]);
    await P('pointerdown', 1, 200, 300); await P('pointermove', 1, 200, 312); await sleep(700); await P('pointerup', 1, 200, 312); await sleep(300); s.pan = await V('#sh'); await P('pointerdown', 1, 150, 300); await P('pointerdown', 2, 250, 300); await sleep(700); await P('pointermove', 2, 330, 300); await P('pointerup', 2, 330, 300); await P('pointerup', 1, 150, 300); await sleep(400); s.pinch = await V('#sh');
    await z.evaluate(() => { const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); }); /* on open ground it is a spot; the first crown found under it is a tree */ s.spots = 0; for (let k = 0; k < 24 && !(await V('#sh')); k++) { if (await V('#fs')) { s.spots++; await z.click('#fsb'); await sleep(200); } const x = 90 + (k % 6) * 42, y = 330 + Math.floor(k / 6) * 26; await P('pointerdown', 1, x, y); await sleep(700); await P('pointerup', 1, x, y); await sleep(450); } { const r = (await M())[0] || {}; s.hold = await V('#sh') && r.lat != null && /^(map|lidar)$/.test(r.src); } await z.fill('#sp', 'held pine'); await z.click('#shx').catch(() => UI.rec(z)); await sleep(500); s.held = (await M()).map(r => r.l).join();
    await z.evaluate(() => { const b = document.querySelector('#pk [data-a="open"]'); if (b) b.click(); }); await sleep(300); await z.fill('#sp', 'other pine'); await z.click('#shb'); await sleep(300); s.ed = (await M()).map(r => r.l).join(); await z.evaluate(() => document.getElementById('un').click()); await sleep(300); s.back = (await M()).map(r => r.l).join();
    /* its own trees sent first */ await sleep(3500); await z.evaluate(() => { const o = Date.now.bind(Date); Date.now = () => o() + 16000; }); asks = 0; await P('pointerdown', 1, 60, 200); await P('pointermove', 1, 90, 240); await sleep(700); s.down = asks; await P('pointerup', 1, 90, 240); await sleep(1300); s.asks = asks; await P('pointerdown', 1, 60, 200); await P('pointermove', 1, 70, 230); await P('pointerup', 1, 70, 230); await sleep(900); s.again = asks;
    const s1 = await S(); await UI.more(z); await z.click('#lgc [data-go="farm"]'); await z.waitForURL(/\/farm/); await sleep(800); await z.goto('https://oan.test/pinetum'); await sleep(4500); s.at = Math.abs(await S() / s1 - 1) < 0.02;
    await z.route(/arcgis|amazonaws|\.tiff/, r => r.abort()); await UI.more(z); await sleep(400); await z.click('#lg [data-v="photo"]'); await sleep(1500); await z.waitForSelector('#yl .yn', { timeout: 15000 }).catch(() => {}); s.now = await z.evaluate(() => [document.getElementById('lg').hidden, !document.getElementById('yl').hidden, document.querySelector('#yl .yn').textContent].join()); s.land = await z.evaluate(() => { const c = document.getElementById('mc'); return +c.dataset.farm > 0 || document.getElementById('mp').dataset.tiles !== '0'; }); await shot(z, 'pinetum-photo-off.png');
    s.hit = await z.evaluate(() => { const o = [], at = (e, x, y) => { const h = document.elementFromPoint(x, y); return !!h && (h === e || e.contains(h)); }; for (const e of document.querySelectorAll('#nav button')) { const r = e.getBoundingClientRect(), y = r.top + r.height / 2, x = r.left + r.width / 2; if (!at(e, x, y - 19) || !at(e, x, y + 19)) o.push(e.id); } return o.join(); }); await e.close();
    const f = await newCtx({ viewport: { width: 1400, height: 850 } }); await wire(f); const y = await f.newPage(); watch(y, 'record'); await y.goto('https://oan.test/pinetum'); await sleep(4000); await UI.rec(y); await sleep(400); s.desk = await y.evaluate(() => { const a = document.getElementById('sh').getBoundingClientRect(), b = document.getElementById('rec').getBoundingClientRect(); return Math.abs(a.right - b.right) < 2 && b.top - a.bottom >= 0 && b.top - a.bottom < 24; }); await shot(y, 'pinetum-desk-sheet.png'); await f.close();
    check('PINETUM, NOTHING LOST: the × keeps what was typed with UNDO and never opens PLACE, Escape closes, an old tree\'s change is one step back; a finger held still begins a tree there, a pan or a pinch does not; to the farm and back is the same place; PHOTO with no signal is the land; the others\' trees are looked for on a touch, once in 15 s, never under a finger; on a desk the sheet stands on DONE', s.names === 'Map,Whole map' && s.focus && s.x === 'false,false,true,some pine' && s.un === 0 && s.esc && !s.pan && !s.pinch && s.hold && s.held === 'held pine' && s.ed === 'other pine' && s.back === 'held pine' && s.down === 0 && s.asks === 1 && s.again === 1 && s.at && s.land && s.now === 'true,true,2026' && s.hit === '' && s.desk, JSON.stringify(s)); }
  /* a spot: a finger held on open ground, a name, a photo and a few words, kept as typed and plain on the map; its photograph large first; one UNDO takes it back;
     SPOT on a tree just begun and behind the +; a tap moves one just begun; an old one's change is one step back; a spot is no job */
  { const s = {}, e = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(e); const z = await e.newPage(); watch(z, 'record'); const V = x => z.locator(x).isVisible(), F = () => z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.feat.v1') || '[]').filter(f => f.by === JSON.parse(localStorage.getItem('da.conifers.me.v1')))), mk = k => z.evaluate(k => document.getElementById('mc').mk.filter(m => m.k === k).map(m => [m.x + m.w / 2, m.y + m.h / 2, m.ok]), k);
    const P = (k, x, y) => z.evaluate(([k, x, y]) => document.getElementById('mc').dispatchEvent(new PointerEvent(k, { clientX: x, clientY: y, pointerId: 1, isPrimary: true, bubbles: true, pointerType: 'touch' })), [k, x, y]), hold = async (x, y) => { await P('pointerdown', x, y); await z.waitForSelector('#fs.sm, #sh:not([hidden])', { timeout: 4000 }).catch(() => {}); await sleep(200); await P('pointerup', x, y); await sleep(500); };
    await z.goto('https://oan.test/pinetum'); await sleep(4500); const d0 = (await mk('d')).length;
    await hold(200, 240); s.sheet = await V('#fs.sm') && !await V('#sh') && !await V('#fsk') && !await V('#fdel') && await z.evaluate(() => document.getElementById('fs').getBoundingClientRect().height < innerHeight * 0.4); const at = (await F())[0]; s.at = at.k === 'other' && !at.s && at.g.length === 1; await z.click('#fsb'); await sleep(300); s.none = (await F()).length === 0 && !await V('#pk') && (await mk('d')).length === d0;
    await hold(200, 240); await P('pointerdown', 230, 260); await P('pointerup', 230, 260); await sleep(300); s.moved = JSON.stringify((await F())[0].g) !== JSON.stringify(at.g) && await V('#fs.sm');
    await z.setInputFiles('#fph input[type=file]', path.join(DIST, 'printer-top.jpg')); await z.waitForSelector('#fph img'); await z.fill('#fn', 'Kererū roost'); await z.fill('#fnt', 'Two at dusk'); await z.click('#fsx'); await sleep(500); s.card = await z.evaluate(() => document.getElementById('pk').innerText.replace(/\s+/g, ' ')); s.kept = (await F()).map(f => [f.n, f.note, f.ph.length].join()).join(); await shot(z, 'pinetum-spot.png');
    /* the map says it is there; close in, its photograph stands over it, and a tap opens that large with its words */
    s.on = (await mk('d')).length > d0; await z.click('#pk .pkb'); for (let k = 0; k < 3; k++) { await z.mouse.move(230, 260); await z.mouse.wheel(0, -240); await sleep(600); } s.clear = (await mk('p')).length === 0; await UI.face(z, 'look'); await z.click('#lg [data-y="photos"]'); await z.click('#lg .lgz'); await sleep(500); await z.mouse.move(230, 260); for (let k = 0; k < 4 && !(await mk('p')).length; k++) { await z.mouse.wheel(0, -240); await sleep(700); } const p0 = (await mk('p'))[0] || [0, 0]; await sleep(300); s.thumb = !!p0[2] || !!((await mk('p'))[0] || [])[2]; await z.touchscreen.tap(p0[0], p0[1]); await sleep(500); s.large = await V('.pics') && /Kererū roost · Two at dusk/.test(await z.textContent('.pics em')); await shot(z, 'pinetum-spot-large.png'); await z.goBack(); await sleep(400); s.under = !await V('.pics') && await V('#pk') && /pinetum/.test(z.url());
    /* opened again and changed: one step back; put away with PHOTOS */
    await z.click('#pk [data-a="fopen"]'); await sleep(300); await z.fill('#fn', 'Gone'); await z.click('#fsb'); await sleep(300); s.ch = (await F())[0].n; await z.click('#un'); await sleep(300); s.un1 = (await F())[0].n; await z.click('#pk .pkb').catch(() => {}); await UI.face(z, 'look'); await z.click('#lg [data-y="photos"]'); await sleep(500); s.off = (await mk('p')).length; await z.click('#lg [data-y="photos"]'); await sleep(400);
    /* the +: three things first, the rest behind MORE; a spot is not counted as a job */
    await UI.jobs(z); await sleep(300); s.plus = (await z.locator('#am button').allInnerTexts()).join(); await z.click('#am [data-l="spots"]'); await sleep(300); s.list = await z.locator('#fll li').count(); await z.click('#flb'); await sleep(200);
    /* begun as a tree, it is a spot after all: what was typed goes with it; and a spot is a tree after all */
    const R = () => z.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.rec.v1')).filter(r => r.by === JSON.parse(localStorage.getItem('da.conifers.me.v1'))).length); await UI.rec(z); await sleep(400); s.b2 = await V('#shs'); await z.fill('#sp', 'Old seat'); await z.evaluate(() => document.activeElement.blur()); await sleep(200); await z.click('#shs'); await sleep(500); s.over = await z.inputValue('#fn') + (await R()); await z.click('#fsmo'); await z.click('#fsk button'); await z.click('#fsk [data-k="tree"]'); await sleep(500); s.tree = await V('#sh') && !await V('#fs') && (await F()).length === 1 && await R() === 1; await UI.rec(z); await sleep(400); await z.click('#un'); await sleep(300); s.un2 = (await F()).length + ':' + await R();
    /* everyone has it, and it is drawn on another phone */
    await sleep(4500); const o = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(o); const y = await o.newPage(); watch(y, 'record'); await y.goto('https://oan.test/pinetum'); await sleep(5500); s.other = await y.evaluate(() => JSON.parse(localStorage.getItem('da.conifers.feat.v1') || '[]').filter(f => f.n === 'Kererū roost' && !f.s && f.ph.length === 1).length + ':' + document.getElementById('mc').mk.filter(m => m.k === 'w').length); await o.close();
    check('PINETUM, A SPOT: held on open ground a small sheet of a name, PHOTO and a few words, the rest behind MORE; begun and left leaves nothing, a tap moves it, DONE shows it on the map and on another phone; its photograph over it close in, large first at a tap, the phone\'s back to its card; one UNDO; no photograph lies on the map until they are asked for, and PHOTOS puts them away again; SPOT first behind the +, no job; a tree begun turns into a spot and back',
      s.sheet && s.at && s.none && s.moved && /Kererū roost Two at dusk/.test(s.card) && s.kept === 'Kererū roost,Two at dusk,1' && s.on && s.clear && s.thumb && s.large && s.under && s.ch === 'Gone' && s.un1 === 'Kererū roost' && s.off === 0 && /^Plan a walk,Draw a path,(Jobs \d+,)?(Walks \d+,)?Notes and places 1,Draw or report something else$/.test(s.plus) && s.list === 1 && s.b2 && s.over === 'Old seat0' && s.tree && s.un2 === '1:0' && /^1:[1-9]/.test(s.other), JSON.stringify(s)); await e.close(); }
  /* every mark in its own room: 300 trees, 60 spots and 25 jobs, 190 photographs among them, thick in three places; five closenesses, a phone and a desk */
  { const s = [], bad = []; for (const [w, h] of [[390, 844], [1280, 800]]) { const e = await newCtx({ viewport: { width: w, height: h } }); await wire(e); await e.route(/\/api\/pinetum$/, r => r.abort());
      await e.addInitScript(() => { let q = 7; const R = () => (q = q * 16807 % 2147483647) / 2147483647, hot = [[-39.8790, 175.9640], [-39.8775, 175.9662], [-39.8784, 175.9652]], at = () => { if (R() < 0.6) { const p = hot[Math.floor(R() * 3)]; return [p[0] + (R() - 0.5) * 8e-4, p[1] + (R() - 0.5) * 1e-3]; } return [-39.8784 + (R() - 0.5) * 3e-3, 175.9652 + (R() - 0.5) * 4e-3]; }, L = ['Pinus radiata', 'Pinus wallichiana', 'Cedrus deodara', 'Sequoia sempervirens', ''], t = 1e12, r = [], f = [];
        for (let i = 0; i < 300; i++) { const a = at(); r.push({ id: 't' + i, by: 'mark', l: L[i % 5], no: i % 3 ? String(9000 + i) : '', lat: a[0], lon: a[1], acc: 4, src: i % 2 ? 'map' : 'gps', at: t + i, ed: t + i, ph: i % 2 ? [{ id: 'ph' + i, tag: 'TREE', at: t + i }] : [], note: '' }); }
        for (let i = 0; i < 85; i++) { const j = i > 59; f.push({ id: 'f' + i, by: 'mark', k: j ? ['gate', 'seat', 'hazard', 'weed'][i % 4] : 'other', ...(j ? { s: 'OPEN' } : {}), n: i % 2 ? 'Spot number ' + i : '', note: '', g: [at()], pi: [''], at: t, ed: t + i, ph: !j && i % 3 ? [{ id: 'sp' + i, tag: 'SITE', at: t + i }] : [] }); }
        localStorage.setItem('da.conifers.rec.v1', JSON.stringify(r)); localStorage.setItem('da.conifers.feat.v1', JSON.stringify(f)); });
      const z = await e.newPage(); watch(z, 'record'); await z.goto('https://oan.test/pinetum'); await sleep(4500); await UI.face(z, 'look'); await z.click('#lg [data-y="photos"]'); await UI.shut(z); await sleep(400); await z.waitForFunction(() => +document.getElementById('mp').dataset.s < 1.2 || +document.getElementById('mc').dataset.gates > 0, null, { timeout: 15000 }).catch(() => {}); await z.mouse.move(w / 2, h / 2 - 60);
      const look = () => z.evaluate(() => { const c = document.getElementById('mc'), W = c.clientWidth, H = c.clientHeight, L = c.mk, hit = []; L.forEach((a, i) => L.slice(i + 1).forEach(b => { if (a.x < b.x + b.w - 0.2 && a.x + a.w > b.x + 0.2 && a.y < b.y + b.h - 0.2 && a.y + a.h > b.y + 0.2 && !(a.r && b.r && Math.hypot(a.x + a.w / 2 - b.x - b.w / 2, a.y + a.h / 2 - b.y - b.h / 2) >= a.r + b.r - 0.2)) hit.push(a.k + b.k); }));
        const cover = L.reduce((t, m) => t + (m.a || 0) / (m.w * m.h) * Math.max(0, Math.min(W, m.x + m.w) - Math.max(0, m.x)) * Math.max(0, Math.min(H, m.y + m.h) - Math.max(0, m.y)), 0) / W / H * 100; return { s: +document.getElementById('mp').dataset.s, hit: hit.length, cover: +cover.toFixed(1), rep: L.reduce((t, m) => t + (m.k === 'd' ? m.n : 0), 0), ph: L.filter(m => m.k === 'p').length, off: Math.max(0, ...L.filter(m => m.t === 't' && m.k === 'd').map(m => m.e)), moved: +document.getElementById('mp').dataset.shifted, gates: +document.getElementById('mc').dataset.gates || 0 }; });
      for (let k = 0; k < 5; k++) { const q = await look(); s.push([q.s.toFixed(2), q.hit, q.cover, q.rep, q.ph, q.off.toFixed(1), q.moved, q.gates].join('/')); if (q.s > 1.2 && q.s < 2 && !q.gates) bad.push(q.s.toFixed(2) + ' no gates');  if (q.hit || q.cover > 4 || q.moved || q.off > 9 || (k === 0 && q.rep !== 387) || (k === 4 && !q.ph)) bad.push(w + ':' + k); if (k === 2) await shot(z, 'pinetum-marks-' + w + '.png');
        /* moved, nothing changes its place against the others */ if (k === 3) { const rel = () => z.evaluate(() => { const L = document.getElementById('mc').mk.filter(m => m.k === 'd' && m.x > 90 && m.x < innerWidth - 90 && m.y > 120 && m.y < innerHeight - 160), a = L[0]; return L.map(m => [Math.round(m.x - a.x), Math.round(m.y - a.y), m.n].join()); }); const a = await rel(); await z.mouse.down(); await z.mouse.move(w / 2 + 40, h / 2 - 30, { steps: 5 }); await sleep(150); await z.mouse.up(); await sleep(900); const all = await z.evaluate(() => document.getElementById('mc').mk.filter(m => m.k === 'd').map(m => [m.x, m.y, m.n])); const ok = await z.evaluate(([a, all]) => all.some(o => a.every(q => { const [x, y, n] = q.split(',').map(Number); return all.some(m => m[2] === n && Math.abs(m[0] - o[0] - x) < 2 && Math.abs(m[1] - o[1] - y) < 2); })), [a, all]); if (!ok) bad.push(w + ':still'); await z.mouse.move(w / 2, h / 2 - 60); }
        await z.mouse.wheel(0, -290); await sleep(900); }
      await e.close(); }
    check('PINETUM, EVERY MARK IN ITS OWN ROOM: 387 trees, spots and jobs, five closenesses, a phone and a desk: no mark, photograph or name lies on another, every one is a mark or in a count, together they keep to 4 parts in 100 of the map, every tree is on its own place, or in one dot within 9 px of it, and none shifts when the map is moved', !bad.length, JSON.stringify([bad, s])); }
  /* the farm about it: a tap says what is there and goes nowhere; the map moved or a tap elsewhere puts it away; its button, or a second tap, opens the farm over the
     same ground with what was tapped; inside the fence a double tap still goes in; with no signal too; back is the same view */
  { const s = {}, e = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(e); const z = await e.newPage(); watch(z, 'record'); const ask = () => z.evaluate(() => { const b = document.getElementById('fgo'); return b.hidden ? '' : b.innerText.replace(/\s+/g, ' '); }), S = () => z.evaluate(() => +document.getElementById('mp').dataset.s), T = (x, y) => z.touchscreen.tap(x, y);
    await z.goto('https://oan.test/pinetum'); await sleep(4500); const s0 = await S(); const t0 = Date.now(); await T(200, 240); s.a = await ask(); s.ms = Date.now() - t0; await shot(z, 'pinetum-farm-ask.png'); s.fits = await z.evaluate(() => { const r = document.getElementById('fgo').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height >= 40 && r.bottom <= 240; });
    await sleep(500); await T(195, 420); await sleep(700); s.in = await ask(); await z.evaluate(() => { const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); }); await sleep(300); await UI.whole(z); await sleep(900);
    await T(200, 640); await sleep(300); s.b = await ask(); await z.mouse.move(120, 650); await z.mouse.down(); await z.mouse.move(150, 620, { steps: 4 }); await z.mouse.up(); await sleep(400); s.pan = await ask(); await T(200, 640); await sleep(300); await UI.rec(z); await sleep(400); s.rec = await ask(); await z.click('#shb'); await sleep(400);
    await UI.whole(z); await sleep(900); const s1 = await S(); await z.touchscreen.tap(195, 420); await z.touchscreen.tap(195, 420); await sleep(900); s.zoom = await S() / s1 > 1.7 && /pinetum/.test(z.url()); await z.evaluate(() => { const b = document.querySelector('#pk:not([hidden]) .pkb'); if (b) b.click(); }); await UI.whole(z); await sleep(900);
    s.pin = await S(); await z.evaluate(() => { window.G0 = document.getElementById('mc'); }); const go = []; z.on('request', r => { if (r.isNavigationRequest()) go.push(r.url()); }); await T(200, 640); await sleep(120); await T(204, 643); await z.waitForURL(/\/farm/); s.url = /\/farm\?at=-39\.88\d{4},175\.96\d{4},0\.\d+&tap=1$/.test(go[0] || ''); s.scale = Math.abs(+(/,([\d.]+)&/.exec(go[0]) || [])[1] - s.pin) < 0.002; await sleep(1200); await z.goto('https://oan.test/pinetum'); await sleep(4500); s.back = Math.abs(await S() / s.pin - 1) < 0.02; await T(200, 240); await sleep(300); await z.click('#fgo'); await z.waitForURL(/\/farm/); s.btn = true; await e.close();
    check('PINETUM, THE FARM ABOUT IT: a tap on the farm\'s ground says at once what is there, a press or a second tap opens it there on the farm at the same closeness; a pan, ADD or a tap in the pinetum puts it away; a double tap in the pinetum still goes in; back is the same view', /^Paddock [A-Z]\d+ Farm →$/.test(s.a) && s.ms < 2500 && s.fits && s.in === '' && /Farm/.test(s.b) && s.pan === '' && s.rec === '' && s.zoom && s.url && s.scale && s.back && s.btn, JSON.stringify(s)); }
  /* the password: with no signal it is kept and asked again at a press; a change's name goes to the thing on the map and its card gives the list back where it was; an UNDO
     that did not go says so on its own line and the list stays; come in from the home page, the way back to it holds past the farm */
  { const s = {}, e = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(e); const z = await e.newPage(); watch(z, 'record'); const V = x => z.locator(x).isVisible(), back = () => z.evaluate(() => { const b = document.querySelector('.back'); return b.hidden ? '' : new URL(b.href).pathname; });
    await z.goto('https://oan.test/pinetum'); await sleep(3500); s.alone = await back(); await z.evaluate(() => fetch('/api/pinetum', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ me: 'pw01', key: 'a'.repeat(26), records: [], gone: {}, ways: [], cx: [], feat: [{ id: 'pwspot', k: 'other', by: 'pw01', n: 'Fallen larch', note: '', g: [[-39.8781, 175.9650]], pi: [''], at: Date.now(), ed: Date.now(), ph: [] }] }) }).then(r => r.status)); await z.reload(); await sleep(4000);
    await admin('settings', { editPass: 'larch' }); await UI.more(z); await sleep(300); await UI.about(z); await sleep(300); await z.click('#madm [data-adm="open"]'); let dead = true; await e.route(/changes\.js|\/api\/admin\/changes/, r => dead ? r.abort() : r.fallback()); await z.fill('#admf input', 'larch'); await z.keyboard.press('Enter'); await z.waitForSelector('#chg [data-adm="again"], #chg [data-again]', { timeout: 6000 }).catch(() => {}); s.no = /no signal/i.test(await z.textContent('#chg')); dead = false; await z.click('#chg [data-adm="again"], #chg [data-again]');
    const row = () => z.locator('#chg .cg', { hasText: 'Fallen larch' }).first(); await row().waitFor({ timeout: 8000 }); await z.evaluate(() => { document.querySelector('#lg .lgb').scrollTop = 200; }); await sleep(100); await row().locator('[data-go]').click(); await sleep(800); s.shown = await V('#pk') && /Fallen larch/.test(await z.textContent('#pk')) && !await V('#lg') && await z.evaluate(() => +document.getElementById('mp').dataset.s) >= 2.5; await shot(z, 'pinetum-change-shown.png'); await z.click('#pk .pkb'); await row().waitFor({ timeout: 8000 }); await sleep(400); s.list = await z.evaluate(() => document.querySelector('#lg .lgb').scrollTop) >= 150;
    dead = true; await row().locator('button').click(); await sleep(600); s.said = /no signal/i.test(await row().innerText()) && await z.locator('#chg [data-cg]').count() > 0 && await row().locator('button').isEnabled(); dead = false; await row().locator('button').click(); await z.waitForFunction(() => [...document.querySelectorAll('#chg .cg')].some(c => /Fallen larch/.test(c.textContent) && /redo/i.test(c.textContent)), null, { timeout: 8000 }).catch(() => {}); s.undone = await z.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => !j.feat.some(f => f.id === 'pwspot'))); await admin('settings', { editPass: '' });
    await z.goto('https://oan.test/'); await sleep(800); await z.evaluate(() => { location.href = '/conifers'; }); await z.waitForURL(/conifers/); await sleep(3000); await UI.more(z); await z.click('#lgc [data-go="farm"]'); await z.waitForURL(/\/farm/); await sleep(800); await z.evaluate(() => { location.href = '/pinetum'; }); await z.waitForURL(/\/pinetum/); await sleep(3000); s.home = await back();
    check('PINETUM, PUT RIGHT WITH THE PASSWORD: no signal is said with TRY AGAIN; a change opens on the map and the list comes back where it was read to; an UNDO that did not go says so on its line, and goes at the next press; come in from the home page, ← leads back to it past the farm, and on its own the map has none', s.no && s.shown && s.list && s.said && s.undone && s.alone === '' && s.home === '/', JSON.stringify(s)); await e.close(); }
  await q.evaluate(() => { location.hash = 'printers'; }); await q.goto('https://oan.test/admin.html#printers'); await q.reload(); await sleep(1500); await shot(q, 'admin-printers.png'); await c.close(); await d.close();
} catch (e) { results.push(`FAIL  section record: ${e.message.split('\n').slice(0, 6).join(' | ')} ${((e.stack || '').match(/run.mjs:\d+/g) || []).slice(0, 3).join(' ')}`); }

// ───────── the farm about the pinetum: reached from it, every record made by touch, two phones on one key (ONLY=farm) ─────────
if (run('farm')) try {
  const ph = async () => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true }); await wire(c); const p = await c.newPage(); watch(p, 'farm'); return [c, p]; };
  const [c1, p] = await ph(), f = {}, tap = (s, q = p) => q.locator('#lg [data-a]:visible').getByText(FM.rx(s)).first().click({ timeout: 5000 }).then(() => sleep(250)), at = async id => { const xy = await p.evaluate(id => { const A = FARMAPP, V = A.V, m = A.geo().by[id].m; return [m[0] * V.s + innerWidth / 2 - V.x * V.s, m[1] * V.s + innerHeight / 2 - V.y * V.s]; }, id); await p.touchscreen.tap(...xy); await sleep(350); };
  /* from the pinetum: four words at the foot, one way back to the whole map once it is moved, and the farm behind MORE opens this page */
  await p.goto('https://oan.test/pinetum'); await p.waitForSelector('#fm:not([hidden])', { state: 'attached', timeout: 15000 }); await sleep(1800);
  const s0 = await p.evaluate(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return { foot: r('#nav').bottom > innerHeight - 40, still: !document.querySelector('#me').offsetWidth }; }); f.top = s0.foot && s0.still;
  await p.evaluate(() => document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: -500, clientX: 200, clientY: 300, bubbles: true, cancelable: true }))); await sleep(1500); f.ring = [await p.locator('#me').isVisible()]; f.land = +(await p.evaluate(() => document.getElementById('mc').dataset.farm)) > 0; await UI.whole(p); await sleep(1500); f.ring.push(await p.locator('#me').isVisible()); await p.screenshot({ path: path.join(SHOTS, 'farm-pinetum.png') });
  await UI.more(p); await p.click('#lgc [data-go="farm"]'); await p.waitForFunction(() => window.FARMAPP && document.getElementById('mc').dataset.ready, null, { timeout: 15000 }); await sleep(1500); f.url = new URL(p.url()).pathname; f.pads = await p.evaluate(() => FARMAPP.geo().pads.length);
  /* a mob put in a paddock, some dead, a trough leaking there: worked out, put first */
  await FM.nav(p, 'log'); await tap('ADD ANIMALS'); await tap('SHEEP'); await tap('EWES'); await p.fill('[data-d="an"]', '320'); await tap('Choose the paddock'); await at('B10'); await tap('SAVE'); await sleep(250);
  await p.evaluate(() => FARMAPP.open('pad', { id: 'B10' })); await sleep(700); await p.fill('#hd input', 'River flat'); await p.keyboard.press('Enter'); await sleep(250);
  await FM.rec(p); await sleep(250); await tap('MORE'); await tap('DEAD'); await p.fill('[data-d="n"]', '2'); await p.setInputFiles('#cam', path.join(DIST, 'printer-top.jpg')); await p.waitForSelector('.ph img', { timeout: 8000 }); await FM.rec(p); await sleep(350);
  await FM.rec(p); await sleep(250); await tap('WATER PROBLEM'); await tap('LEAK'); await FM.rec(p); await sleep(500);
  f.now = await p.evaluate(() => { const A = FARMAPP, q = Object.values(A.F.M)[0]; return [q.n, q.pad, A.geo().by.B10.nm, A.PLAN.run[0].w, A.PLAN.run[0].u].join('|'); });
  /* split, undone, and shut away; the day saved as a slip; printing off until it is switched on */
  await p.evaluate(() => FARMAPP.open('pad', { id: 'E13', map: 1 })); await sleep(700); await p.click('#lg [data-v="s|sh"]'); await sleep(200); await tap('SPLIT'); await sleep(700); for (const k of [-1, 1]) { const xy = await p.evaluate(k => { const V = FARMAPP.V, g = FARMAPP.geo().by.E13, y = k < 0 ? g.bb[1] - 8 : g.bb[3] + 8; return [g.m[0] * V.s + innerWidth / 2 - V.x * V.s, y * V.s + innerHeight / 2 - V.y * V.s]; }, k); await p.touchscreen.tap(...xy); await sleep(350); }
  await p.click('#edk'); await sleep(350); const n1 = await p.evaluate(() => FARMAPP.geo().pads.length); await p.click('#un button'); await sleep(300); f.split = [n1, await p.evaluate(() => FARMAPP.geo().pads.length)].join();
  await p.evaluate(() => { const P = CanvasRenderingContext2D.prototype, o = P.fillText; window.INK = []; P.fillText = function (t, ...a) { if (this.canvas.width === 576) window.INK.push(String(t)); return o.call(this, t, ...a); }; }); await FM.nav(p, 'day'); await sleep(900); f.noPrint = !(await p.locator('[data-a="print"]').count()); const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.locator('[data-a="slip"]').click()]), png = await sharp(await dl.path()).metadata(); f.slip = png.format === 'jpeg' && /\.jpg$/.test(dl.suggestedFilename()) ? png.width : 0; f.ink = await p.evaluate(() => { const q = FARMAPP.PLAN.run.filter(j => j.pad).map(j => FARMAPP.geo().by[j.pad]); return q.length > 0 && q.every(p => window.INK.some(t => t.includes(p.nm || p.c))); }); await p.screenshot({ path: path.join(SHOTS, 'farm-day.png') });
  /* another phone with the KEY has it all; what it does comes back */
  await p.evaluate(() => { Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true }); }); await sleep(1200);
  const key = JSON.parse(await p.evaluate(() => localStorage.getItem('da.farm.key.v1'))), [c2, q] = await ph(); await q.goto('https://oan.test/farm'); await q.waitForFunction(() => window.FARMAPP && document.getElementById('mc').dataset.ready, null, { timeout: 15000 }); await q.evaluate(() => FARMAPP.open('pad', { id: 'A1' })); await sleep(300); await q.fill('#hd input', 'Mine'); await q.keyboard.press('Enter'); await sleep(300); await q.evaluate(k => { location.hash = 'k=' + k; }, key); await q.waitForFunction(() => window.FARMAPP && Object.keys(FARMAPP.S.e).length >= 3, null, { timeout: 12000 }).catch(() => {}); f.two = await q.evaluate(() => { const A = FARMAPP, m = Object.values(A.F.M)[0] || {}; return [m.n, A.geo().by.B10.nm, location.hash === ''].join('|'); }); f.apart = await q.evaluate(() => !FARMAPP.geo().by.A1.nm && JSON.parse(localStorage.getItem('da.farm.keys.v1')).length === 1);
  await FM.nav(q, 'day'); await sleep(700); await q.locator('.ok').first().click(); await sleep(400); await q.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(1200); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(1200); f.done = await p.evaluate(() => FARMAPP.PLAN.run.length);
  f.photo = await q.evaluate(k => fetch('/api/keep/' + k + '/f-' + Object.values(FARMAPP.S.e).find(e => e.ph && e.ph.length).ph[0].id + '.jpg').then(r => r.status), key); await p.reload(); await p.waitForFunction(() => window.FARMAPP && Object.keys(FARMAPP.S.e).length, null, { timeout: 8000 }).catch(() => {}); f.again = await p.evaluate(() => Object.keys(FARMAPP.S.e).length);
  check('THE FARM: from the pinetum by its own button, the ring going round pinetum and farm; a mob, its dead with a photograph and a leaking trough kept by touch and worked out; a paddock named, split and put back; the day saved 576 wide with printing off; a second phone on the KEY has it all, its own farm kept apart, and its tick comes back; all there after a reload',
    f.top && f.ring.join() === 'true,false' && f.land && f.url === '/farm' && f.pads === 113 && f.now === '318|B10|River flat|WATER|0' && f.split === '114,113' && f.noPrint && f.slip === 576 && f.ink && f.two === '318|River flat|true' && f.apart && f.done === 0 && f.photo === 200 && f.again === 3, JSON.stringify(f));
  /* put down for later, done today: the group split off is made and counted, the young are born to one of their own; one UNDO takes each back */
  { const K = 'farmplannedfarmplannedfarm', T0 = Date.now(), e = (id, d, v) => ({ [id]: { id, t: T0 - d * 864e5, ed: 1, c: '', ph: [], ...v } });
    await apiServer.fetch(new URL('/api/keep/' + K + '/farm.json', API_O), { method: 'PUT', headers: { 'content-type': 'application/json', origin: API_O }, body: JSON.stringify({ v: 1, set: {}, o: { gm: { id: 'gm', k: 'mob', kind: 'sheep', cls: 'EWES', nm: '', ed: 1 } }, e: { ...e('g0', 9, { k: 'start', mob: 'gm', n: 100, pad: 'B10' }), ...e('g1', 2, { k: 'split', mob: 'gm', n: 30, to: 'B6', job: 1, u: 1 }) } }) });
    const [cg, g] = await ph(), n = () => g.evaluate(() => Object.values(FARMAPP.F.M).filter(q => q.n).map(q => q.n + q.pad).sort().join()); await g.goto('https://oan.test/farm#k=' + K); await g.waitForFunction(() => window.FARMAPP && document.getElementById('mc').dataset.ready && Object.keys(FARMAPP.S.e).length === 2, null, { timeout: 15000 }); await sleep(500); const o = [await n()];
    await FM.nav(g, 'day'); await sleep(500); await g.locator('#bd .ok').first().click(); await sleep(500); await shot(g, 'farm-split-later.png'); await FM.rec(g); await sleep(500); o.push(await n()); await g.locator('#un button').click(); await sleep(400); o.push(await n()); await cg.close();
    check('A SPLIT PUT DOWN FOR LATER and done today makes the new group, counted where it went; one UNDO puts them back', o.join('|') === '100B10|30B6,70B10|100B10', o.join('|')); }
  /* what is on the land, by hand: a trough held and dragged, taken back; its kind changed and put back; ground painted, rubbed, its trees named; samples and land brought in from files */
  { const g = {}, V = q => p.evaluate(q), look = (x, y, s) => p.evaluate(([x, y, s]) => { const V = FARMAPP.V; V.an = null; V.x = x; V.y = y; V.s = s; document.getElementById('mc').dispatchEvent(new WheelEvent('wheel', { deltaY: 0 })); }, [x, y, s]).then(() => sleep(300)), sc = (x, y) => p.evaluate(([x, y]) => { const V = FARMAPP.V, c = document.getElementById('mc'); return [(x - V.x) * V.s + c.clientWidth / 2, (y - V.y) * V.s + c.clientHeight / 2]; }, [x, y]), away = () => p.evaluate(() => { let n = 0; while (!document.getElementById('lg').hidden && n++ < 9) document.querySelector('#lg [data-a="close"]').click(); });
    const cdp = await c1.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }), at3 = () => V(() => FARMAPP.thing('T3').at.map(Math.round).join());
    await away(); const t0 = await V(() => FARMAPP.thing('T3').at), was = await at3(); await look(t0[0], t0[1], 3); let q0 = await sc(...t0); await touch('touchStart', ...q0); await sleep(600); for (const k of [10, 30, 60]) await touch('touchMove', q0[0] + k, q0[1] - k); await touch('touchEnd'); await sleep(400);
    g.moved = await at3(); await p.click('#un button'); await sleep(300); g.back = (await at3()) === was && g.moved !== was; q0 = await sc(...t0); await p.touchscreen.tap(...q0); await sleep(500); await p.locator('#lg [data-a="det"]').click(); await sleep(200); await p.click('#lg [data-v="f|map"]'); await sleep(200); await p.click('#lg [data-v="s|kind"]'); await sleep(200); await p.locator('#lg [data-a="kind"]').getByText('TANK').click(); await sleep(250); g.kind = await V(() => FARMAPP.thing('T3').k); await p.click('#lg [data-v="s|was"]'); await sleep(200); await p.locator('#lg [data-a="ver"]').last().click(); await sleep(250); g.kind += '>' + await V(() => FARMAPP.thing('T3').k); await p.screenshot({ path: path.join(SHOTS, 'farm-thing.png') }); await away();
    const tr = await V(async () => (await FARMAPP.trees()).filter(t => t[2] > 14 && t[3] > 3.5)[200]); await look(tr[0], tr[1], 1.8); const s1 = await sc(...tr); await touch('touchStart', 60, 640); await sleep(700); await touch('touchEnd'); await sleep(500); g.hold = await p.locator('#hd input[data-i="pnm"]').count(); await p.click('#lg [data-a="pinO"]'); await sleep(300); await p.click('#lg [data-a="lmore"]'); await sleep(200); await p.locator('#lg [data-a="addT"]').click(); await sleep(250); await p.click('#lg [data-v="g|LAND"]'); await sleep(200); await p.locator('#lg [data-a="newT"][data-v="area"]').click(); await sleep(900);
    const c0 = await sc(...tr); for (const k of [-20, 0, 20]) { await touch('touchStart', c0[0] - 60, c0[1] + k); for (let x = -40; x <= 60; x += 20) await touch('touchMove', c0[0] + x, c0[1] + k); await touch('touchEnd'); } await sleep(300); await p.click('#edk'); await sleep(400); await p.fill('#lg [data-i="allsp"]', 'Pinus radiata'); await p.keyboard.press('Enter'); await sleep(400); g.trees = await V(() => Object.values(FARMAPP.S.o).filter(o => o.sp === 'Pinus radiata' && o.k === 'tree').length); g.area = await V(() => Object.values(FARMAPP.S.o).filter(o => o.k === 'area').length); await away(); void s1;
    const file = (name, t) => p.setInputFiles('#imp', { name, mimeType: 'text/plain', buffer: Buffer.from(t) }); await file('Bridge.csv', 'Date,Nitrate-N,E. coli,Turbidity,Rainfall\n2030-06-01,0.5,120,1.2,3\n2030-07-01,0.7,900,3.1,20\n'); await sleep(900); g.water = await V(() => Object.values(FARMAPP.S.e).filter(e => e.k === 'sample').length); await p.locator('#lg [data-a="put"]').first().click(); await sleep(500); await p.click('#edk'); await sleep(600); g.graph = await p.locator('#lg .wq').count(); await p.screenshot({ path: path.join(SHOTS, 'farm-water.png') }); await away();
    await file('a.geojson', JSON.stringify({ type: 'Feature', properties: { appellation: 'Lot 1' }, geometry: { type: 'Polygon', coordinates: [[[175.955, -39.872], [175.962, -39.872], [175.962, -39.878], [175.955, -39.872]]] } })); await sleep(900); g.plot = await V(() => Object.values(FARMAPP.S.o).filter(o => o.k === 'plot').map(o => o.nm).join()); await away();
    await FM.more(p, 'sty', 'photo'); await FM.off(p); for (let k = 0; k < 20 && !(+(await V(() => document.getElementById('mc').dataset.air || 0)) > 0); k++) await sleep(300); g.photo = +(await V(() => document.getElementById('mc').dataset.air || 0)) > 0;
    /* the years on one line: moved to the start, the photograph is the first year's */ g.yr = await p.locator('#yl').isVisible(); await p.locator('#yl input').focus(); await p.keyboard.press('Home'); await sleep(500); g.yr = g.yr && await V(() => FARMAPP.YR) === 1984; await FM.more(p, 'sty', 'land'); await FM.more(p, 'sty', 'photo'); g.yr = g.yr && await V(() => FARMAPP.YR === Math.max(...AIR.YEARS)); await FM.more(p, 'sty', 'land');
    const plots = await FM.layer(p, 'PLOTS'); g.land = await plots.getAttribute('aria-pressed'); if (g.land === 'true') await plots.click(); await plots.click(); await FM.off(p); await p.waitForFunction(() => FARMAPP.geo().things.some(t => t.par), null, { timeout: 5000 }).catch(() => {}); await p.evaluate(() => FARMAPP.open('pad', { id: 'B10' })); await sleep(500); await p.click('#lg [data-v="f|plot"]'); await sleep(200); await p.locator('#lg').getByText('Section 1 Block I Test SD').first().click().catch(() => {}); await sleep(400); g.title = /WN1\/1/.test(await p.locator('#lg').innerText()) && !(await V(() => Object.keys(FARMAPP.S.o).some(k => k[0] === 'N')));
    check('THE LAND BY HAND: a trough held and dragged, and taken back; made a tank and put back from its changes; ground painted and every tree in it named at once; water samples and a plot brought in from files, the site put on the map with its graph; LINZ\'s photograph under it; its parcels only when asked for, a paddock saying which it is on', g.back && g.kind === 'tank>trough' && g.area === 1 && g.trees > 2 && g.water === 2 && g.graph > 0 && g.plot === 'Lot 1' && g.photo && g.yr && g.title, JSON.stringify(g)); }
  /* everyone sees it: the farm made EVERYONE's under its KEY; a stranger's phone has its names and places, and none of its stock or records. A gate named in the pinetum is on it too */
  { const s = {}, ready = q => q.waitForFunction(() => window.FARMAPP && document.getElementById('mc').dataset.ready, null, { timeout: 15000 }); await p.evaluate(() => { let n = 0; while (!document.getElementById('lg').hidden && n++ < 9) document.querySelector('#lg [data-a="close"]').click(); });
    await FM.nav(p, 'more'); await tap('SETTINGS'); await tap('ANOTHER PHONE'); await tap('SHOW EVERYONE'); await p.fill('#lg [data-i="adm"]', ADMIN_KEY); await p.keyboard.press('Enter'); await p.waitForFunction(() => JSON.parse(localStorage.getItem('da.farm.is.v1') || '""').length === 26, null, { timeout: 8000 }).catch(() => {}); await sleep(900); s.on = await p.locator('#lg [data-a="every"]').getAttribute('aria-pressed');
    await p.evaluate(() => FARMAPP.open('pad', { id: 'C3' })); await sleep(400); await p.fill('#hd input', 'Top terrace'); await p.keyboard.press('Enter'); await p.waitForFunction(() => { const i = document.querySelector('#hd .rc'); return i && i.dataset.on === '1'; }, null, { timeout: 9000 }).catch(() => {}); s.dot = await p.locator('#hd .rc').getAttribute('data-on').catch(() => null);
    const [c3, z] = await ph(); await c3.addInitScript(() => { if (!localStorage.getItem('da.conifers.feat.v1')) { localStorage.setItem('da.conifers.me.v1', '"yy8y"'); } }); await z.goto('https://oan.test/farm'); await ready(z); await z.waitForFunction(() => (FARMAPP.geo().by.C3 || {}).nm, null, { timeout: 8000 }).catch(() => {});
    s.sees = await z.evaluate(() => { const A = FARMAPP, g = A.geo(); return [g.by.B10.nm, g.by.C3.nm, Object.keys(A.F.M).length, Object.keys(A.S.e).length, g.things.some(t => t.k === 'area')].join('|'); }); await z.screenshot({ path: path.join(SHOTS, 'farm-everyone.png') });
    /* its own change stays its own */
    await z.evaluate(() => FARMAPP.open('pad', { id: 'C3' })); await sleep(300); await z.fill('#hd input', 'Mine only'); await z.keyboard.press('Enter'); await sleep(4000); s.own = [await z.evaluate(() => FARMAPP.geo().by.C3.nm), await z.evaluate(() => fetch('/api/farm').then(r => r.json()).then(j => j.o.C3.nm))].join('|');
    /* the animals too, once asked for: on a phone with no key, and no job made of them there. In with the approval page's key: the farm itself, and what another phone did taken back and put on again */
    { await p.evaluate(() => FARMAPP.open('set', { o: 'adm' })); await sleep(900); await p.locator('#lg [data-a="anim"]').click(); await sleep(900); const [ca, a] = await ph(); await a.goto('https://oan.test/farm'); await ready(a); await a.waitForFunction(() => Object.keys(FARMAPP.F.M).length, null, { timeout: 8000 }).catch(() => {}); await a.evaluate(() => FARMAPP.open('stock')); await sleep(400); s.herd = await a.evaluate(() => [Object.values(FARMAPP.F.M).map(q => q.n + q.pad).join(), Object.keys(FARMAPP.S.o).length, Object.keys(FARMAPP.S.e).length].join('|')); await shot(a, 'farm-everyone-stock.png');
      await admin('settings', { editPass: 'Tōtara' }); await a.evaluate(() => FARMAPP.open('set', { o: 'adm' })); await sleep(300); await a.fill('#lg [data-i="admin"]', 'totara'); await a.keyboard.press('Enter'); await a.waitForFunction(() => document.querySelector('#chg [data-cg]'), null, { timeout: 12000 }).catch(() => {}); await sleep(300); const row = a.locator('#chg .cg', { hasText: 'Top terrace' }).first(); s.row = (await row.innerText().catch(() => '')).replace(/\s+/g, ' ').replace(/ \d.*?(AM|PM|am|pm)/, ''); await shot(a, 'farm-changes.png');
      const nm = q => q.evaluate(() => FARMAPP.geo().by.C3.nm || ''), press = async w => { await a.locator('#chg .cg', { hasText: 'NAME' }).filter({ hasText: 'Top terrace' }).locator('button', { hasText: w }).first().click(); await a.waitForTimeout(1600); }; s.pass = await a.evaluate(() => [JSON.parse(localStorage.getItem('da.edit.v1')), sessionStorage.getItem('da.admin') || '', document.querySelectorAll('#lg [data-a="every"], #lg [data-a="anim"]').length].join('|')); s.adm = [await a.evaluate(() => Object.keys(FARMAPP.S.e).length > 0)]; await press('UNDO'); s.adm.push(await nm(a)); await press('REDO'); s.adm.push(await nm(a));
      await a.evaluate(() => FARMAPP.open('pad', { id: 'C4' })); await sleep(300); await a.fill('#hd input', 'By admin'); await a.keyboard.press('Enter'); await sleep(3800); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(1200); s.adm.push(await p.evaluate(() => FARMAPP.geo().by.C4.nm));
      /* the password changed: what was done on that phone since stays on it, and goes up once the new one is typed; too many tried there says wait, and the one remembered is kept */
      await admin('settings', { editPass: 'Kauri tree' }); await a.evaluate(() => FARMAPP.open('pad', { id: 'C5' })); await sleep(300); await a.fill('#hd input', 'Since then'); await a.keyboard.press('Enter'); await a.waitForSelector('#lg [data-i="admin"]', { timeout: 15000 }).catch(() => {}); s.end = [await a.evaluate(() => [localStorage.getItem('da.edit.v1') || '', FARMAPP.geo().by.C5.nm, /^zzlent/.test(JSON.parse(localStorage.getItem('da.farm.key.v1')))].join('|'))];
      await a.fill('#lg [data-i="admin"]', 'kauri tree'); await a.keyboard.press('Enter'); await a.waitForSelector('#chg [data-cg]', { timeout: 15000 }).catch(() => {}); await sleep(2500); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(1500); s.end.push(await p.evaluate(() => FARMAPP.geo().by.C5.nm), await a.evaluate(() => [JSON.parse(localStorage.getItem('da.edit.v1')), Object.keys(FARMAPP.S.e).length > 0, document.querySelectorAll('#lg [data-a="every"]').length].join('|')));
      await a.route('**/api/admin/**', r => r.fulfill({ status: 429, contentType: 'application/json', body: '{"error":"too many"}' })); await a.evaluate(() => { FARMAPP.open('pad', { id: 'C5' }); FARMAPP.open('set', { o: 'adm' }); }); await sleep(900); s.end.push(await a.evaluate(() => (document.querySelector('#chg') || {}).innerText.replace(/\s+/g, ' ').trim() + '|' + JSON.parse(localStorage.getItem('da.edit.v1')))); await a.unroute('**/api/admin/**');
      /* signed out on a phone the farm was only opened on: nothing of it stays, after a reload too */
      /* the password changed again with a name not yet sent: SIGN OUT says so once, and leaves it behind only when pressed again */
      await admin('settings', { editPass: 'Totara' }); await a.evaluate(() => FARMAPP.open('pad', { id: 'C6' })); await sleep(300); await a.fill('#hd input', 'Never sent'); await a.keyboard.press('Enter'); await a.waitForFunction(() => /password has changed/i.test(document.querySelector('#un').innerText), null, { timeout: 15000 }).catch(() => {});
      await a.evaluate(() => FARMAPP.open('set', { o: 'adm' })); await sleep(300); await a.locator('#lg [data-a="admo"]').click(); await a.waitForFunction(() => /again/i.test(document.querySelector('#un').innerText), null, { timeout: 8000 }).catch(() => {}); s.end.push(await a.evaluate(() => document.querySelector('#un').innerText.trim() + '|' + FARMAPP.geo().by.C6.nm));
      await a.evaluate(() => FARMAPP.open('set', { o: 'adm' })); await sleep(300); await a.locator('#lg [data-a="admo"]').click(); await a.waitForFunction(() => !Object.keys(FARMAPP.S.e).length, null, { timeout: 8000 }).catch(() => {}); await sleep(600); await a.reload(); await ready(a); await sleep(500); s.left = await a.evaluate(() => new Promise(res => { const r = indexedDB.open('da-farm', 1); r.onsuccess = () => { const q = r.result.transaction('s').objectStore('s').getAllKeys(); q.onsuccess = () => res([Object.keys(FARMAPP.S.e).length, q.result.filter(k => /^farm-/.test(k)).length, JSON.parse(localStorage.getItem('da.farm.keys.v1') || '[]').length, sessionStorage.getItem('da.admin') || localStorage.getItem('da.edit.v1') || ''].join('|')); }; })); await ca.close(); await p.evaluate(() => FARMAPP.open('set', { o: 'adm' })); await sleep(500); await p.locator('#lg [data-a="anim"]').click(); await sleep(900); s.herd += '|' + await p.evaluate(() => fetch('/api/farm', { cache: 'no-store' }).then(r => r.json()).then(j => !!j.m)); }
    /* the pinetum: a gate from one phone, by name, on another that never met it; hidden mid-touch, one finger still moves the map */
    await p.evaluate(() => { localStorage.setItem('da.conifers.feat.v1', JSON.stringify([{ id: 'gateone', k: 'gate', n: 'Lower gate', note: '', g: [[-39.8784, 175.9652]], at: Date.now(), ed: Date.now(), ph: [], s: 'OPEN' }])); localStorage.setItem('da.conifers.pind.v1', '1'); }); await p.goto('https://oan.test/pinetum'); await p.waitForFunction(async () => (await (await fetch('/api/pinetum', { cache: 'no-store' })).json()).feat.some(f => f.id === 'gateone'), null, { timeout: 60000, polling: 500 }).catch(() => {}); await z.goto('https://oan.test/pinetum'); await z.waitForFunction(() => /gateone/.test(localStorage.getItem('da.conifers.feat.v1') || ''), null, { timeout: 60000 }).catch(() => {}); await sleep(1500); s.gate = await z.evaluate(() => (JSON.parse(localStorage.getItem('da.conifers.feat.v1') || '[]').find(f => f.id === 'gateone') || {}).n);
    { const [cb, b] = await ph(), has = () => b.evaluate(() => fetch('/api/pinetum', { cache: 'no-store' }).then(r => r.json()).then(j => j.feat.some(f => f.id === 'gateone') ? 1 : 0)), row = () => b.locator('#chg .cg', { hasText: 'Lower gate' }).first(); await b.goto('https://oan.test/pinetum'); await b.waitForSelector('#nav'); await sleep(2500); await UI.more(b); await sleep(500); await UI.about(b); await sleep(400); s.pin = [await b.locator('#chg').count()]; await b.click('#madm [data-adm="open"]'); await b.fill('#admf input', 'wrongone'); await b.keyboard.press('Enter'); await b.waitForFunction(() => /wrong/i.test((document.querySelector('#admf input') || {}).placeholder || ''), null, { timeout: 8000 }).catch(() => {}); s.wrong = await b.evaluate(() => ((document.querySelector('#admf input') || {}).placeholder || '') + '|' + (localStorage.getItem('da.edit.v1') || '')); await b.fill('#admf input', 'TOTARA'); await b.keyboard.press('Enter'); await row().waitFor({ timeout: 10000 }).catch(() => {}); await row().scrollIntoViewIfNeeded().catch(() => {}); await shot(b, 'pinetum-changes.png');
      await row().locator('button').click(); await sleep(1500); s.pin.push(await has(), await row().locator('button').innerText()); await row().locator('button').click(); await sleep(1500); s.pin.push(await has(), await row().locator('button').innerText()); await b.reload(); await b.waitForSelector('#nav'); await sleep(1500); await UI.more(b); await sleep(500); await UI.about(b); await sleep(400); s.kept = await b.locator('#madm em').innerText(); await cb.close(); }
    const cd = await c3.newCDPSession(z), T = (type, P) => cd.send('Input.dispatchTouchEvent', { type, touchPoints: P });
    for (const page of ['pinetum', 'farm']) { if (page === 'farm') { await z.goto('https://oan.test/farm'); await ready(z); await sleep(1500); } const sc = () => z.evaluate(() => window.FARMAPP ? FARMAPP.V.s : +document.getElementById('mp').dataset.s); await z.evaluate(() => { document.getElementById('mc').dispatchEvent(new PointerEvent('pointerdown', { pointerId: 77, pointerType: 'touch', isPrimary: true, clientX: 90, clientY: 300, bubbles: true })); }); const a = await sc(); await T('touchStart', [{ x: 200, y: 400 }]); for (let k = 1; k <= 6; k++) await T('touchMove', [{ x: 200 - 15 * k, y: 400 }]); await T('touchEnd', []); await sleep(300); s[page] = Math.abs(await sc() / a - 1) < 0.001; }
    check('ADMIN: the animals are on a phone with no key only once asked for, and nothing of them is kept there; the editing password opens the farm itself, with none of the owner\'s switches, and is remembered, a wrong one not; its changes are listed, taken back, put on again and reach the farm\'s own phone; the pinetum\'s the same; signed out, nothing of the farm stays on that phone', s.left === '0|0|0|' && s.pass === 'totara||0' && s.wrong === 'Wrong password|' && s.kept === 'On' && s.end.join() === '|Since then|true,Since then,kauri tree|true|0,Too many tries. Wait ten minutes. Try again|kauri tree,Your last changes were not sent. Sign out again to leave them behind.|Never sent' && s.herd === '318B10|0|0|false' && /Top terrace Name . → Top terrace/.test(s.row) && s.adm.join() === 'true,,Top terrace,By admin' && s.pin.join() === '0,0,Redo,1,Undo', JSON.stringify([s.herd, s.row, s.adm, s.pin, s.left, s.pass, s.wrong, s.kept, s.end]));
  check('EVERYONE SEES IT: a paddock named on the farm\'s KEY and a gate named in the pinetum are on a stranger\'s phone by name, with none of the farm\'s stock or records; what the stranger renames stays on their own phone; a lift the phone never told of leaves no finger behind, so one finger moves both maps and never zooms them', s.on === 'true' && s.dot === '1' && s.sees === 'River flat|Top terrace|0|0|true' && s.own === 'Mine only|Top terrace' && s.gate === 'Lower gate' && s.pinetum && s.farm, JSON.stringify(s)); await c3.close(); }
  /* however a record is left, what was put in it is kept, and nothing that was not */
  /* sent from the pinetum a second time: the farm opens on the ground looked at, not where it was left the first time */
  await c1.close(); await c2.close();
} catch (e) { results.push(`FAIL  section farm: ${e.message.split("\n").slice(0, 12).join(" | ")} ${(e.stack.match(/run.mjs:\d+/) || [])[0]}`); }

/* the farm's own paper: nothing of it while printing is off; on, the day, a paddock and a track; a printed list opened again by its five letters */
if (run('farmslips')) try {
  const K2 = 'farmslipsfarmslipsfarmslip', NOW = Date.UTC(2030, 5, 11, 18), H1 = 36e5, D1 = 864e5, r = {}, st = { on: false, code: 200, see: false, posts: [], asked: 0, wait: false }, reqs = [];
  const ev = (id, v) => ({ [id]: { id, t: NOW - H1, ed: NOW - H1, c: '', ...v } }), doc = { v: 1, set: {}, o: { m1: { id: 'm1', k: 'mob', kind: 'sheep', cls: 'LAMBS', ed: 5 }, 'who-aa': { id: 'who-aa', k: 'who', nm: 'HAND 1', ed: 5 }, 'who-bb': { id: 'who-bb', k: 'who', nm: 'HAND 2', ed: 5 } }, e: { ...ev('s1', { k: 'start', mob: 'm1', n: 40, pad: 'B8', t: NOW - 3 * D1 }), ...ev('j1', { k: 'fence', pad: 'B15', c: 'POST', job: 1, note: 'By a very long name for a tree that has to turn onto another line' }), ...ev('j2', { k: 'weed', pad: 'B12', c: 'THISTLE', job: 1 }), ...ev('j3', { k: 'count', mob: 'm1', pad: 'B8', job: 1 }), ...ev('j4', { k: 'job', note: 'FUEL', job: 1 }), ...ev('hz', { k: 'hazard', pad: 'B12', c: 'HOLE' }) } };
  await apiServer.fetch(new URL('/api/keep/' + K2 + '/farm.json', API_O), { method: 'PUT', headers: { 'content-type': 'application/json', origin: API_O }, body: JSON.stringify(doc) });
  const ph = async (key, adm) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true, timezoneId: 'Pacific/Auckland', serviceWorkers: 'block' }); await wire(c); await c.addInitScript(([k, a]) => { if (k) localStorage.setItem('da.farm.key.v1', JSON.stringify(k)); if (a) sessionStorage.setItem('da.admin', a); localStorage.setItem('da.farm.prn.v1', 'true'); }, [key, adm]);
    const js = o => ({ contentType: 'application/json', body: JSON.stringify(o) }); await c.route('**/api/settings', async q => { st.asked++; return st.code === 200 ? q.fulfill(js({ coniferPrint: st.on })) : q.fulfill({ status: st.code, body: '' }); }); await c.route('**/api/wx*', q => q.fulfill({ status: 503, body: '' })); await c.route('**/api/admin/slips', q => q.fulfill({ status: st.see && q.request().headers().authorization === 'Bearer ' + ADMIN_KEY ? 200 : 404, contentType: 'application/json', body: '{}' }));
    await c.route('**/api/slips', q => { if (q.request().method() === 'GET') return q.fulfill(js({ to: [{ id: 'novelglobal', name: 'TEST', paper: 80 }] })); st.posts.push([q.request().headers().authorization, JSON.parse(q.request().postData())]); return q.fulfill(st.wait ? { status: 429, ...js({ wait: 5 }) } : js({ ok: true })); }); const p = await c.newPage(); watch(p, 'farmslips'); p.on('request', q => reqs.push(new URL(q.url()).pathname)); await p.clock.setFixedTime(NOW); return [c, p]; };
  const go = async (p, u, n = 3) => { await p.goto('https://oan.test' + u); await p.waitForFunction(n => window.FARMAPP && document.getElementById('mc').dataset.ready && Object.keys(FARMAPP.S.e).length >= n, n, { timeout: 15000 }); await sleep(700); }, face = (p, f, o) => p.evaluate(([f, o]) => FARMAPP.open(f, o), [f, o]).then(() => sleep(450));
  const look1 = async p => { const o = []; for (const [f, a] of [['day', {}], ['pad', { id: 'B15' }], ['thing', { id: 'R7' }], ['job', { id: 'j1' }], ['book', {}]]) { await face(p, f, a); o.push(await p.evaluate(() => document.getElementById('lg').innerHTML.replace(/(<div id="bd")[^>]*>/, '$1>'))); } return JSON.stringify(o); }, seen = async p => { /* the heights come after the map: every sheet is read once they are in */ await p.waitForFunction(() => { FARMAPP.open('thing', { id: 'R7' }); return /above the sea/i.test(document.getElementById('lg').innerText); }, null, { timeout: 20000, polling: 400 }).catch(() => {}); let a = '', b = await look1(p); for (let k = 0; k < 6 && a !== b; k++) { a = b; b = await look1(p); } return b; }, again = async p => { await p.evaluate(() => window.dispatchEvent(new Event('online'))); await sleep(900); }, bad = p => p.evaluate(() => [!!window.SLIPS, !!document.querySelector('#slk,#slcss,#sls,script[src*="slips"]'), /\b(PRINT|PRINTED|PRINTER|SLIP|THERMAL|RECEIPT)\b/.test(document.getElementById('lg').innerText)].some(Boolean));
  /* off, however it is asked: the same sheets to the letter, nothing asked for */
  const [c1, p] = await ph(K2); await go(p, '/farm'); const was = await seen(p); r.off = [await bad(p)]; await face(p, 'day', {}); r.off.push(await bad(p)); { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 10000 }), p.locator('[data-a="slip"]').click()]); r.save = (await sharp(await d.path()).metadata()).width; }
  await go(p, '/farm?slips=1#s=abcde'); r.off.push(await bad(p), await seen(p) !== was); st.code = 500; st.on = true; await again(p); r.off.push(await bad(p)); st.code = 200; st.on = false; const [cw, w] = await ph(K2, 'not-the-key'); st.see = true; await go(w, '/farm?slips=1'); r.off.push(await bad(w), await seen(w) !== was); r.none = !reqs.includes('/slips.js') && !st.posts.length; await cw.close();
  /* to look at first, with the approval page's key: drawn, never sent, never written down */
  const open = async (p, id) => { await p.locator('#slk').click(); await p.waitForSelector('#sls canvas', { timeout: 12000 }); if (id) for (let k = 0; k < 6 && !(await p.getAttribute('#sls canvas', 'aria-label')).includes(id); k++) { await p.click('#sls .sln'); await sleep(900); } }, shut = p => p.click('#sls .slb');
  const [cs, a] = await ph(K2, ADMIN_KEY); await go(a, '/farm?slips=1'); await face(a, 'day', {}); await open(a); r.see = [await a.locator('#sls .slg').innerText(), st.posts.length, await a.evaluate(() => Object.keys(FARMAPP.S.o).some(k => /^slip-/.test(k)))].join(); await cs.close(); st.see = false;
  /* on: one key on each, and what it draws */
  st.on = true; await go(p, '/farm'); await face(p, 'day', {}); r.key = [await p.locator('#slk').count()]; await p.screenshot({ path: path.join(SHOTS, 'farm-slip-key.png') }); await face(p, 'pad', { id: 'B15' }); r.key.push(await p.locator('#slk').count()); await face(p, 'thing', { id: 'R7' }); r.key.push(await p.locator('#slk').count()); await face(p, 'job', { id: 'j1' }); r.key.push(await p.locator('#slk').count());
  r.paper = await p.evaluate(async () => { const out = []; for (const [f, a, id] of [['day', {}, 'day'], ['pad', { id: 'B12' }, 'paddock'], ['pad', { id: 'P' }, 'paddock'], ['thing', { id: 'R7' }, 'strip']]) { FARMAPP.open(f, a); await window.SLIPS.open(id); let c = null; for (let k = 0; k < 90 && !(c = document.querySelector('#sls canvas')); k++) await new Promise(r => setTimeout(r, 100)); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, bands = c.bands || [], grey = y => bands.some(b => y >= b[0] && y < b[0] + b[1]); let odd = 0, bar = 1; for (let y = 0; y < c.height; y++) if (!grey(y)) for (let x = 0; x < c.width; x++) { const v = d[(y * c.width + x) * 4]; if (v !== 0 && v !== 255) odd++; } const yb = id === 'strip' ? 3 : c.height - 4; for (let x = 0; x < c.width; x++) if (d[(yb * c.width + x) * 4]) bar = 0; out.push([id, odd, bar, bands.every(b => b[1] < 400)].join()); document.querySelector('#sls .slb').click(); } return out; });
  /* the day printed: its code read off the paper, kept with the farm, and on no farm but its own */
  await face(p, 'day', {}); await open(p); const cv = await p.evaluate(() => { const c = document.querySelector('#sls canvas'), h = Math.min(c.height, 260), d = c.getContext('2d').getImageData(0, c.height - h, c.width, h); return [Array.from(d.data), c.width, h]; }), qr = jsQR(new Uint8ClampedArray(cv[0]), cv[1], cv[2]); r.qr = !!qr && /^https:\/\/oan\.test\/farm#s=[a-z0-9]{5}$/.test(qr.data); await p.locator('#sls').screenshot({ path: path.join(SHOTS, 'farm-slip-day.png') });
  st.wait = true; await p.click('#sls .slg'); await sleep(500); r.wait = await p.evaluate(() => Object.values(FARMAPP.S.o).filter(o => o.k === 'slip' && o.L).length); st.wait = false; await sleep(2700); await p.click('#sls .slg'); await sleep(900); r.sent = [st.posts.length, st.posts[1] && st.posts[1][0] === 'Bearer ' + K2, st.posts[1] && st.posts[1][1].page].join(); await shut(p); await again(p); await sleep(800); r.kept = await p.evaluate(() => { const L = Object.values(FARMAPP.S.o).filter(o => o.k === 'slip'); return [L.length, L[0].L.length, Object.keys(FARMAPP.F.M).length].join(); });
  /* the code on another phone with the KEY: every row ticked; one touched off; the count typed; one DONE, one UNDO */
  const url = (qr ? qr.data : 'https://oan.test/farm').replace('https://oan.test', ''), [c2, q] = await ph(K2); await go(q, url); await q.waitForFunction(() => FARMAPP.FACE === 'slip', null, { timeout: 8000 }).catch(() => {}); const tk = () => q.locator('#lg .ok[aria-pressed="true"]').count(); r.list = [await q.evaluate(() => FARMAPP.FACE + '|' + location.hash), await tk()].join(); await q.screenshot({ path: path.join(SHOTS, 'farm-slip-list.png') });
  const live = () => q.evaluate(() => ['j1', 'j2', 'j3', 'j4'].map(k => FARMAPP.S.e[k].done ? 1 : 0).join('')); for (const j of ['j1', 'j2', 'j3', 'j4']) { await q.locator('#lg [data-sl="tick"][data-v="' + j + '"]').click(); await sleep(200); } r.off1 = await tk(); await q.locator('#lg [data-sl="all"]').click(); await sleep(300); r.must = await live(); await q.fill('#lg [data-sf="j3|n"]', '38'); await q.locator('#lg [data-sl="all"]').click(); await sleep(500); r.done = [await live(), await q.evaluate(() => FARMAPP.F.M.m1.n)].join(); await q.screenshot({ path: path.join(SHOTS, 'farm-slip-done.png') }); await q.locator('#un button').click(); await sleep(400); r.undo = [await live(), await q.evaluate(() => FARMAPP.F.M.m1.n)].join();
  /* a drench with no days written is never kept in silence: the days, or that they are not known */
  await q.evaluate(t => { const S = FARMAPP.S; S.e.j5 = { id: 'j5', k: 'treat', c: 'DRENCH', mob: 'm1', pad: 'B8', n: 40, job: 1, t, ed: t, ph: [], note: '' }; S.o['slip-meatt'] = { id: 'slip-meatt', k: 'slip', t, d: t, who: '', L: ['j5'], ed: t }; FARMAPP.open('slip', { id: 'meatt' }); }, NOW); await sleep(400); { const all = () => q.locator('#lg [data-sl="all"]').click().then(() => sleep(400)), is = () => q.evaluate(() => { const e = FARMAPP.S.e.j5; return [e.done ? 1 : 0, e.meat || '', e.note || ''].join(':'); }); await all(); r.meat = [await is()]; await q.locator('#lg [data-sl="nk"]').click(); await sleep(200); await all(); r.meat.push(await is()); await q.locator('#un button').click(); await sleep(300); await q.evaluate(() => FARMAPP.open('slip', { id: 'meatt' })); await sleep(300); await q.fill('#lg [data-sf="j5|meat"]', '14'); await all(); r.meat.push(await is()); await q.locator('#un button').click(); await sleep(300); }
  /* no signal: the same list saved as a picture, its code read back from it; nothing leaves the phone */
  { const k0 = reqs.length, n0 = st.posts.length; await face(p, 'day', {}); await c1.setOffline(true); await sleep(400); await open(p); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 12000 }), p.locator('#sls .slg').click()]), m = sharp(await d.path()).ensureAlpha(), i = await m.raw().toBuffer({ resolveWithObject: true }), v = jsQR(new Uint8ClampedArray(i.data), i.info.width, i.info.height); fs.copyFileSync(await d.path(), path.join(SHOTS, 'farm-slip-saved.jpg')); r.jpg = [/\.jpg$/.test(d.suggestedFilename()), i.info.width, !!v && /#s=[a-z0-9]{5}$/.test(v.data) && await p.evaluate(id => Array.isArray((FARMAPP.S.o['slip-' + id] || {}).L), v.data.slice(-5)), st.posts.length - n0, reqs.slice(k0).filter(x => /keep/.test(x)).length].join(); await sleep(300); await shut(p); await c1.setOffline(false); await sleep(600); }
  /* a phone without the KEY: nothing said, nothing shown */
  const [c3, z] = await ph(null); await go(z, url, 0); await sleep(1200); r.other = await z.evaluate(() => FARMAPP.FACE !== 'slip' && document.getElementById('lg').hidden && !document.querySelector('#slk') && !Object.keys(FARMAPP.S.o).length); await c3.close();
  /* switched off while a list is open: all of it goes */
  st.on = false; await q.evaluate(id => FARMAPP.open('slip', { id }), url.slice(-5)); await sleep(300); await again(q); r.gone = [await bad(q), await q.evaluate(() => FARMAPP.FACE), await q.locator('[data-sl]').count()].join(); await c1.close(); await c2.close();
  check('THE FARM\'S PAPER: off, every sheet is the same to the letter with nothing asked for, whatever the address or an old setting says, and the list still saves; to look at first it is drawn, never sent or kept; on, one key on the day, a paddock and a track, black and white but for the ground; the printed day\'s code opens it on another phone of the farm, that day\'s rows ticked and LATER not, a figure asked for, a drench never kept without its days or NOT KNOWN, one UNDO; with no signal it saves as a picture and nothing is sent; without the KEY nothing; off again, all of it gone',
    r.off.every(x => !x) && r.save === 576 && r.none && r.see === 'SAVE,0,false' && r.key.join() === '1,1,1,0' && r.paper.length === 4 && r.paper.every(x => /^\w+,0,1,true$/.test(x)) && r.qr && r.wait === 0 && r.sent === '2,true,farm' && r.kept === '1,4,1' && r.list === 'slip|,1' && r.off1 === 3 && r.must === '0000' && r.done === '1110,38' && r.undo === '0000,40' && r.meat.join() === '0::,1::NOT FOR MEAT NOT KNOWN,1:14:' && r.jpg === 'true,1152,true,0,0' && r.other && r.gone === 'false,day,0', JSON.stringify(r));
} catch (e) { results.push(`FAIL  section farmslips: ${e.message.split("\n").slice(0, 12).join(" | ")} ${(e.stack.match(/run.mjs:\d+/) || [])[0]}`); }

// ───────── slips: both pages with printing off, on and looked at by the owner; every one of the pinetum's own drawn (ONLY=slips) ─────────
let slipSrv; if (run('slips')) try {
  const NOW = Date.UTC(2031, 0, 14, 1, 10), DAYS = ['2031-01-14 14:30 Seed walk from the gate', '2031-01-14 Bring water', '2031-01-15 09:00 Another day'], st = { on: false, code: 200, to: [], wx: true, days: DAYS, looks: {}, log: [] }, PR = { id: 'novelglobal', name: 'TEST', paper: '80' };
  const srv = slipSrv = (await import('node:http')).createServer((q, r) => { const u = new URL(q.url, 'http://x'), js = (o, c = 200) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }; if (q.method !== 'GET' || !/^\/api\/keep\//.test(u.pathname)) st.log.push(q.method + ' ' + u.pathname); q.resume();
    if (q.method === 'POST' && u.pathname === '/api/slips') return js({ job: { id: 'j', status: 'queued' } }, 201); if (u.pathname === '/api/settings') return st.code === 200 ? js({ coniferPrint: st.on }) : js({}, st.code);
    const mine = { days: st.days, looks: st.looks }; if (u.pathname === '/api/slips') return st.on ? js({ ...mine, to: st.to }) : js({}, 404); if (u.pathname === '/api/admin/slips') return q.headers.authorization === 'Bearer ' + ADMIN_KEY ? js({ ok: true, ...mine }) : js({}, 401);
    if (u.pathname === '/api/wx') return st.wx ? js({ at: NOW - 6e5, daily: { time: ['2031-01-14'], temperature_2m_max: [21.2], precipitation_sum: [0], wind_gusts_10m_max: [38] } }) : js({}, 503); if (u.pathname.startsWith('/api/')) return js({}, 404);
    let f = path.join(DIST, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)); if (!path.extname(f)) f += '.html'; if (!f.startsWith(DIST) || !fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': MIME[path.extname(f)] || (/json$/.test(f) ? 'application/json' : 'application/octet-stream'), 'cache-control': (HEAD.match(new RegExp('^' + u.pathname.replace(/[.]/g, '\\.') + '\\n(?:[ \\t]+.*\\n)*?[ \\t]+cache-control:[ ]*(.+)$', 'im')) || [])[1] || 'no-cache' }); r.end(fs.readFileSync(f)); }), HEAD = fs.readFileSync(path.join(DIST, '_headers'), 'utf8');
  await new Promise(k => srv.listen(0, '127.0.0.1', k)); const U = 'http://localhost:' + srv.address().port;
  const crowns = JSON.parse(fs.readFileSync(path.join(DIST, 'pinetum-lidar.json'), 'utf8')).crowns, near = crowns.filter(c => c[3] > 9).sort((a, b) => Math.hypot(a[1] + 39.879, a[2] - 175.9645) - Math.hypot(b[1] + 39.879, b[2] - 175.9645)), PIN = ['Pinus strobus', 'Pinus radiata', 'Pinus sylvestris', 'Pinus nigra', 'Pinus wallichiana', 'Pinus ponderosa', 'Picea abies', 'Abies alba', 'Pseudotsuga menziesii', 'Larix decidua', 'Sequoia sempervirens', 'Cedrus deodara'];
  const rec = (id, no, l, c) => ({ id, l, no, lat: c[1], lon: c[2], acc: 1, src: 'lidar', cr: c[0], at: 1, ed: 1, ph: [], by: 'x', note: '' }), R = PIN.map((l, i) => rec('p' + i, String(901 + i), l, near[(i * 7) % 90])).concat(rec('bare', '', '', near[95])), at = r => [[r.lat, r.lon]], job = (id, k, v) => ({ id, k, n: '', s: 'OPEN', at: 2, ed: 1, ph: [], ...v });
  const LONG = 'The long way round by the river and up through every one of the old trees', walk = (id, n, W) => ({ id, k: 'walk', n, at: 1, ed: 1, ph: [], g: W.map(r => [r.lat, r.lon]), pi: W.map(r => r.id), ss: {} }), F = [walk('w1', LONG, [R[0], R[5], R[12]]), job('g1', 'gate', { s: 'DONE', g: [[-39.879566, 175.965556]] }), job('j1', 'other', { n: 'New stake', p: 'SOON', g: at(R[4]) }), job('j2', 'hazard', { n: 'Dead limb', p: 'SAFETY', g: at(R[1]) })];
  const ph = async ({ adm, was, sw, recs = [], feats = [] } = {}) => { const c = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, acceptDownloads: true, timezoneId: 'Europe/London', serviceWorkers: sw ? 'allow' : 'block' }); await c.clock.setFixedTime(NOW); await c.route(u => u.hostname !== 'localhost', r => r.abort());
    await c.addInitScript(([a, w, r, f]) => { if (a) sessionStorage.setItem('da.admin', a); if (w) { localStorage.setItem('da.conifers.prn.v1', 'true'); localStorage.setItem('da.farm.prn.v1', 'true'); } if (!localStorage.getItem('da.conifers.rec.v1')) { localStorage.setItem('da.conifers.rec.v1', JSON.stringify(r)); localStorage.setItem('da.conifers.feat.v1', JSON.stringify(f)); } localStorage.setItem('da.conifers.key.v1', JSON.stringify('pinetumtestpinetumtestpine')); localStorage.setItem('da.farm.key.v1', JSON.stringify('farmtestfarmtestfarmtestfa')); }, [adm || '', !!was, recs, feats]); const p = await c.newPage(); watch(p, 'slips'); return p; };
  /* every sheet of a page in turn, and what each holds */
  const WORD = '\\b(re)?print(s|ed|er|ers|ing)?\\b|\\breceipt|\\bthermal\\b|\\bslips?\\b', holds = p => p.evaluate(src => { const W = new RegExp(src, 'i'), o = []; document.querySelectorAll('body *').forEach(e => { if (/^(SCRIPT|STYLE)$/.test(e.tagName)) return; const t = [...e.childNodes].filter(x => x.nodeType === 3).map(x => x.nodeValue).join('') + ' ' + ['aria-label', 'title', 'placeholder', 'alt'].map(a => e.getAttribute(a) || '').join(' '); if (W.test(t)) o.push((e.checkVisibility() ? 'SEEN ' : 'hidden ') + e.tagName + '#' + e.id + ' ' + t.trim().slice(0, 40)); }); return { w: o, h: document.body.innerHTML, up: !!(window.SLIPS || window.THERMAL || document.querySelector('#slk,#sls,#slcss')) }; }, WORD);
  const CODE = Buffer.from(JSON.stringify({ n: 'Visit', s: [['Pinus radiata', '901', -39.8779, 175.9647], ['Sequoia sempervirens', '', -39.8789, 175.9657]] })).toString('base64url');
  const sheets = { pinetum: async (p, q) => { const o = {}, t = async (n, s, ms = 300) => { if (s) await p.click(s); await sleep(ms); o[n] = await holds(p); }; await p.goto(U + '/pinetum' + q + '#w=' + CODE); await p.waitForSelector('#pk [data-a="fopen"]', { timeout: 15000 }); await p.waitForSelector('#fm:not([hidden])', { state: 'attached', timeout: 20000 }).catch(() => {}); await t('map', '', 900); await t('walk', '#pk [data-a="fopen"]'); await t('back', '#fsb'); await UI.more(p); await t('key', ''); await UI.nav(p, 'new'); await t('add', ''); await UI.list(p); await t('list', '', 500); await UI.face(p, 'foot'); await t('out', ''); return o; },
    farm: async (p, q) => { const o = {}; await p.goto(U + '/farm' + q); await p.waitForFunction(() => window.FARMAPP && document.getElementById('mc').dataset.ready, null, { timeout: 15000 }); await sleep(700); for (const [f, a] of [['day'], ['book'], ['stock'], ['set'], ['set', { o: 'off' }], ['pad', { id: 'C10' }], ['log', {}]]) { await p.evaluate(([f, a]) => FARMAPP.open(f, a || {}), [f, a]); await sleep(200); o[f + (a && a.o || '')] = await holds(p); } return o; } };
  const asked = () => st.log.filter(x => /\/slips|tree-sides/.test(x)), clean = o => Object.values(o).every(s => !s.w.length && !s.up), bare = h => h.replace(/<canvas[^>]*>|<div id="sb".*?<\/div>/g, '').replace(/<div id="ttl"[^>]*>/, '<div id="ttl">').replace(/ (style|data-at|data-tiles|data-s|data-paths)="[^"]*"|blob:[^"]+|\d+ MB/g, ''), same = (a, b) => Object.keys(a).map(k => { const x = bare(a[k].h), y = bare(b[k].h); if (x === y) return ''; let i = 0; while (x[i] === y[i]) i++; return k + ': ' + x.slice(i - 40, i + 40) + ' | ' + y.slice(i - 40, i + 40); }).filter(Boolean);
  for (const pg of ['pinetum', 'farm']) { const s = {}, go = async (n, o, q = '') => { st.log = []; const p = await ph(o); const r = await sheets[pg](p, q); s[n] = { r, ok: clean(r), asked: asked(), posts: st.log.filter(x => /^POST/.test(x)).length }; await p.context().close(); return s[n]; };
    st.on = false; st.code = 200; await go('off', {}); await go('was', { was: 1 }); await go('nokey', {}, '?slips=1'); await go('wrong', { adm: 'not-the-key' }, '?slips=1'); st.code = 500; st.on = true; await go('down', {}); st.code = 200; st.on = false;
    const diff = [...same(s.off.r, s.nokey.r), ...same(s.off.r, s.wrong.r)], words = Object.entries(s).flatMap(([n, x]) => Object.entries(x.r).flatMap(([k, v]) => v.w.map(w => n + ' ' + k + ' ' + w)));
    check('OFF, /' + pg + ': not a word, a key or a file of the slips, on a phone that remembers them, with ?slips=1 and no key or the wrong one, or with no answer from the site; every sheet the same to the letter',
      ['off', 'was', 'nokey', 'wrong', 'down'].every(n => s[n].ok && !s[n].posts && !s[n].asked.some(x => /slips\.js|tree-sides|GET \/api\/slips/.test(x))) && !s.off.asked.length && !s.was.asked.length && !s.nokey.asked.length && !s.down.asked.length && !diff.length, JSON.stringify({ diff, words: words.slice(0, 6), asked: Object.fromEntries(Object.entries(s).map(([n, x]) => [n, x.asked])) })); }
  { const files = fs.readdirSync(DIST).filter(f => /\.html$/.test(f) || f === 'sw.js' || f === 'shelf.json').filter(f => /slips\.js|tree-sides/.test(fs.readFileSync(path.join(DIST, f), 'utf8')));
    /* on a phone that keeps the site: never kept; switched off, gone with the next look at the page */
    st.on = true; st.log = []; const p = await ph({ sw: 1 }); await p.goto(U + '/pinetum'); await p.waitForFunction(() => navigator.serviceWorker.controller, null, { timeout: 40000 }); await sleep(1500); await p.reload(); await p.waitForFunction(() => window.SLIPS, null, { timeout: 15000 }); await UI.more(p); await sleep(400); await p.evaluate(() => SLIPS.open()); await p.waitForSelector('#sls canvas', { timeout: 20000 }); await p.click('#sls .slb');
    const keys = () => p.evaluate(async () => { const o = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) if (/slips|tree-sides/.test(r.url)) o.push(r.url); return o; }), on = { key: await p.evaluate(() => !!document.querySelector('#slk') && document.querySelector('#slk').checkVisibility()), kept: await keys(), sw: await p.evaluate(() => !!navigator.serviceWorker.controller) };
    st.on = false; await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await sleep(900); const off = { up: (await holds(p)).up, w: (await holds(p)).w, kept: await keys() }; await p.context().close();
    check('ON THEN OFF: the key goes the next time the page is looked at, nothing of it is left on the phone, and no page, list or worker names the file', !files.length && on.key && on.sw && !on.kept.length && !off.up && !off.w.length && !off.kept.length, JSON.stringify({ files, on, off })); }
  /* the owner's look before anything is on: drawn, saved, never sent */
  { st.on = false; st.to = [PR]; st.log = []; const p = await ph({ adm: ADMIN_KEY, recs: R, feats: F }); await p.goto(U + '/pinetum?slips=1'); await p.waitForFunction(() => window.SLIPS, null, { timeout: 15000 }); await UI.more(p); await sleep(400); const k = await p.textContent('#slk'); await p.click('#slk'); await p.waitForSelector('#sls canvas', { timeout: 20000 }); const t = await p.evaluate(() => [...document.querySelectorAll('#sls button')].map(b => b.textContent).join('|'));
    const [d] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#sls .slg')]); const own = await p.evaluate(() => SLIPS.send(SLIPS.list()[0], document.querySelector('#sls canvas')).then(r => r.ok)); await p.context().close();
    check('SEE SLIPS: with the owner\'s key they show while off, SAVE gives a picture, and nothing can be sent', k === 'Slips' && /Save$/.test(t) && !/print/i.test(t) && /\.jpg$/.test(d.suggestedFilename()) && !own && !st.log.some(x => /^POST/.test(x)), JSON.stringify({ k, t, f: d.suggestedFilename(), own })); }
  /* on: every slip of the pinetum's at both widths */
  { st.on = true; st.to = []; st.log = []; st.looks = Object.fromEntries([['strobus', '5'], ['radiata', '3'], ['sylvestris', '2'], ['nigra', '2'], ['wallichiana', '5'], ['ponderosa', '3']].map(([l, is]) => ['Pinus ' + l, { verb: 'COUNT', part: 'NEEDLES', pick: ['2', '3', '5'], is, ok: true }]));
    /* each tree with a photograph of its leaves, so today's has one */
    const p = await ph({ recs: R.map(r => ({ ...r, ph: [{ id: 'leaf', tag: 'LEAVES' }] })), feats: F }); await p.addInitScript(() => { let S; Object.defineProperty(window, 'SLIPS', { configurable: true, get: () => S, set: v => { S = v; const at = v.at; v.at = (g, on, h) => at(g, on, { ...h, photo: () => Promise.resolve({ src: '/pinetum-bare.webp' }) }); } }); });
    await p.goto(U + '/pinetum'); await p.waitForFunction(() => window.SLIPS, null, { timeout: 15000 }); await UI.more(p); await sleep(400); const key0 = await p.textContent('#slk'); await p.click('#slk'); await p.waitForSelector('#sls canvas', { timeout: 20000 });
    const all = () => p.evaluate(async () => { const o = []; for (const s of SLIPS.list()) for (const W of [512, 576]) { const c = await s.draw(W), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data, B = c.bands || [], inB = y => B.some(b => y >= b[0] && y < b[0] + b[1]); let grey = 0, edge = 0, bar = 1; for (let y = 0; y < c.height; y++) for (let x = 0; x < W; x++) { const v = d[(y * W + x) * 4]; if (y >= c.height - 10) { if (v) bar = 0; continue; } if (inB(y)) continue; if (v && v !== 255) grey++; if (v < 128 && x > W - 6) edge++; } o.push({ id: s.id, W: c.width, h: c.height, mm: c.mm, grey, edge, bar, band: Math.max(0, ...B.map(b => b[1])) }); } return o; });
    const A = await all(), ids = A.filter((a, i) => i % 2).map(a => a.id), h = (L, id) => (L.find(a => a.id === id && a.W === 576) || {}).h, short = async f => { f(); await p.click('#sls .slb'); await p.evaluate(() => SLIPS.open()); await p.waitForSelector('#sls canvas', { timeout: 20000 }); return all(); };
    check('EVERY SLIP at 512 and 576: words and lines pure black, greys only in the ground and never over 400 rows, nothing over the edge, the bar last; a long name turns onto the next line',
      ids.includes('today') && ids.includes('t-needles') && ids.includes('walk-w1') && ids.includes('jobs') && A[1].band > 300 && ids.filter(i => /^t-/.test(i)).length <= 3 && A.every(a => a.W === (A.indexOf(a) % 2 ? 576 : 512) && !a.grey && a.bar && a.band <= 400 && a.mm > 40 && (a.id === 'jobs' || a.edge < 30)), JSON.stringify(A));
    /* the walk's picture, with no printer and then no signal: a JPG, its code read back, nothing sent */
    const to = async id => { for (let i = 0; i < 9; i++) { if (await p.evaluate(id => { const s = SLIPS.list().find(s => s.id === id); return document.querySelector('#sls canvas') && document.querySelector('#sls canvas').getAttribute('aria-label') === s.name; }, id)) return; await p.click('#sls .sln'); await sleep(500); } }, save = async sel => { const [d] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click(sel)]), b = fs.readFileSync(await d.path()), m = await sharp(b).metadata(), { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), hh = Math.min(info.height, 1000), off = (info.height - hh) * info.width * 4, q = jsQR(new Uint8ClampedArray(data.subarray(off)), info.width, hh); return { f: d.suggestedFilename(), t: m.format, w: m.width, q: q ? q.data : '' }; };
    const says = t => p.waitForFunction(t => { const b = document.querySelector('#sls .slg'); return b && b.textContent === t && !b.disabled; }, t, { timeout: 8000 }).catch(() => {});
    await to('t-needles'); const s1 = await save('#sls .slg'); await says('Save'); await to('walk-w1'); await p.context().setOffline(true); const s2 = await save('#sls .slg'); await says('Save'); const off = await p.textContent('#sls .slg'), up = !!(await p.evaluate(() => window.SLIPS && SLIPS.on())), none = !st.log.some(x => /^POST/.test(x)); await p.context().setOffline(false);
    check('NO PRINTER: the key says SLIPS and the sheet SAVE; a JPG at twice the dots, its code still read, the same with no signal, nothing sent', key0 === 'Slips' && s1.t === 'jpeg' && s1.w === 1152 && s1.f === 'Needles.jpg' && s1.q === U + '/pinetum#t=needles' && /^The long way.*\.jpg$/.test(s2.f) && s2.t === 'jpeg' && s2.q.startsWith(U + '/pinetum#w=') && off === 'Save' && up && none, JSON.stringify({ key0, s1, s2, off, up, none }));
    /* a printer comes on while the sheet is open */
    st.to = [PR]; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await says('Print'); const g = await p.evaluate(() => [...document.querySelectorAll('#sls button')].map(b => b.textContent).join('|')); st.log = []; const [rq] = await Promise.all([p.waitForRequest(r => r.method() === 'POST' && /\/api\/slips$/.test(r.url()), { timeout: 8000 }).catch(() => null), p.click('#sls .slg')]), b = rq ? rq.postDataJSON() : {}; await p.waitForFunction(() => document.querySelector('#sls .slg').textContent === 'Sent', null, { timeout: 6000 }).catch(() => {}); const sent = await p.textContent('#sls .slg'); await says('Print'); const s3 = await save('#sls .slq'), key1 = await p.textContent('#slk');
    check('A PRINTER ON: the key turns to PRINT by itself, SAVE beside it; one slip sent, to that printer; PRINT on the page', /Save\|Print$/.test(g) && b.dest === 'novelglobal' && b.page === 'pinetum' && b.escpos.length > 1000 && sent === 'Sent' && s3.t === 'jpeg' && key1 === 'Print' && st.log.filter(x => /^POST \/api\/slips/.test(x)).length === 1, JSON.stringify({ g, dest: b.dest, page: b.page, sent, s3, key1 }));
    /* nothing typed, no forecast, no look approved: left out and closed up */
    const C = await short(() => { st.days = []; st.wx = false; st.looks = {}; }); const o = { today: [h(A, 'today'), h(C, 'today')], ids: C.map(a => a.id) }; await p.context().close();
    check('WHAT IS NOT KNOWN is left out and closes up: no events, no look approved, no question asked', o.today[1] < o.today[0] - 100 && !o.ids.includes('t-needles') && C.every(a => a.bar && !a.grey), JSON.stringify(o)); }
  /* a trail's code opens at that trail, only while on */
  { st.on = true; st.days = DAYS; st.wx = true; const go = async () => { const p = await ph({ recs: R, feats: F }); await p.goto(U + '/pinetum#t=tall'); const o = await p.waitForSelector('#sls canvas', { timeout: st.on ? 20000 : 2500 }).then(() => p.getAttribute('#sls canvas', 'aria-label'), () => ''); await p.context().close(); return o; }, a = await go(); st.on = false; const z = await go(); check('A TRAIL\'S CODE opens the page at that trail while on, the plain page while off', a === 'Tallest' && z === '', JSON.stringify([a, z])); }
} catch (e) { results.push(`FAIL  section slips: ${e.message.split("\n").slice(0, 12).join(" | ")} ${(e.stack.match(/run.mjs:\d+/) || [])[0]}`); } finally { if (slipSrv) { slipSrv.closeAllConnections(); slipSrv.close(); } }
// ───────── the made cards: SPECIES LIST as a paper to tap, and a mixtape whose every sound leads back to where it was heard (ONLY=cards) ─────────
if (run('cards')) try {
  const ctx = await newCtx(); await wire(ctx); const page = await ctx.newPage(); watch(page, 'cards');
  await page.goto('https://oan.test/cart.html?c=species'); await sleep(1600);
  const names = () => page.evaluate(() => [...document.querySelectorAll('#spov .sp-o')].map(b => b.getAttribute('aria-label')));
  const n0 = await names();
  check('the species paper is the list: a box, a name and × on each row, no second list above it', n0.length >= 5 && !(await page.$('#spf')) && await page.evaluate(() => document.querySelectorAll('#spov .sp-k').length === document.querySelectorAll('#spov .sp-x').length), JSON.stringify(n0));
  await page.click('#spov .sp-k'); await sleep(300);
  check('a box on the paper ticks it as spotted', await page.evaluate(() => document.querySelector('#spov .sp-k').classList.contains('on') && Object.keys(window.SPOT.all()).length === 1));
  await page.click('#spov .sp-x >> nth=1'); await sleep(300); const n1 = await names();
  check('× takes a species off this list, and it stays off', n1.length === n0.length - 1 && !n1.includes(n0[1]) && /"drop":\[/.test(await page.evaluate(() => localStorage.getItem('da.species.edit.v1') || '')), JSON.stringify(n1));
  const add = await page.evaluate(async had => { const F = (await (await fetch('base-db.json')).json()).field; const f = F.find(x => !had.includes(x.cn) && /^[A-Za-z ]+$/.test(x.cn)); const q = document.querySelector('#spq'); q.value = f.cn.slice(0, 7); q.dispatchEvent(new Event('input')); await new Promise(r => setTimeout(r, 400)); const b = [...document.querySelectorAll('#spov .sp-a')].find(x => x.getAttribute('aria-label') === 'Add ' + f.cn); if (b) b.click(); await new Promise(r => setTimeout(r, 300)); return { cn: f.cn, found: !!b }; }, n0);
  const n2 = await names();
  check('a search on the paper adds a species to the list on show', add.found && n2.includes(add.cn) && n2.length === n1.length + 1, JSON.stringify({ add, n2 }));
  const ln = await page.evaluate(async () => { const F = (await (await fetch('base-db.json')).json()).field; return window.SPOT.link(window.SPOT.list(document.querySelector('#opts [aria-pressed="true"]').dataset.a, F)); });
  await page.evaluate(() => { localStorage.removeItem('da.species.edit.v1'); }); await page.goto(ln.replace(/^https?:\/\/[^/]+/, 'https://oan.test')); await sleep(1600);
  check('its link opens the same list as SHARED', JSON.stringify(await names()) === JSON.stringify(n2) && await page.evaluate(() => document.querySelector('#opts [data-a="shared"]').getAttribute('aria-pressed') === 'true'), ln);
  /* the sounds stand in as a second of quiet, so the player has something real to play */
  const wav = (() => { const n = 8000, b = Buffer.alloc(44 + n); b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(8000, 24); b.writeUInt32LE(8000, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40); b.fill(128, 44); return b; })();
  await ctx.route(u => u.host === 'static.inaturalist.org' && u.pathname.startsWith('/sounds'), r => r.fulfill({ status: 200, body: wav, headers: { 'content-type': 'audio/wav' } }));
  await page.goto('https://oan.test/cart.html?c=tape'); await sleep(1600);
  const tp = await page.evaluate(() => ({ rows: document.querySelectorAll('#tpov button[data-i]').length, out: document.querySelectorAll('#tpov a').length, go: !!document.querySelector('#tpov .tp-go'), h: document.querySelector('#paper canvas').height }));
  check('the mixtape shows ten tracks, each played where it is, nothing leading off the page, and a play key on its cover', tp.rows === 10 && tp.out === 0 && tp.go && tp.h > 1200, JSON.stringify(tp));
  await page.click('#opts [data-a="play"]'); await sleep(500);
  check('PLAY plays it from the first track, its place lit on the cover', await page.evaluate(() => document.querySelector('#opts [data-a="play"]').getAttribute('aria-pressed') === 'true' && !!document.querySelector('#tpov button.on[data-i="0"]') && !!document.querySelector('#tpov .tp-at')));
  await page.click('#opts [data-a="play"]'); await sleep(200);
  check('and stops', await page.evaluate(() => document.querySelector('#opts [data-a="play"]').getAttribute('aria-pressed') === 'false'));
  await page.click('#tpov .tp-go'); await sleep(500);
  check('the key on the cover plays it too', await page.evaluate(() => document.querySelector('#tpov .tp-go').getAttribute('aria-pressed') === 'true' && !!document.querySelector('#tpov button.on[data-i="0"]')));
  await page.click('#tpov .tp-go'); await sleep(200);
  /* the showcase with a hundred made: one nine, paged through to the last with none missed; a shelf, an island's picks and FIND group them */
  const AB = 'ABCDEFGHJKMNPQRSTVWXYZ23456789', hund = [...Array(100)].map((_, i) => ({ c: 'PL-' + AB[(i / 900 | 0) % 30] + AB[(i / 30 | 0) % 30] + AB[i % 30] + 'Z', n: 'APP ' + i, th: 'cyan', lk: 0, ...(i ? {} : { star: true }) }));
  await ctx.route(u => u.pathname === '/api/plays' && u.host === 'oan.test', r => { const q = new URL(r.request().url()).searchParams, off = +q.get('off') || 0, n = +q.get('n') || 9, l = q.get('q') ? hund.filter(x => x.n.includes(q.get('q').toUpperCase())) : q.get('sh') ? hund.slice(0, 5) : q.get('isle') ? hund.slice(5, 8) : hund;
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ plays: l.slice(off, off + n), more: off + n < l.length, total: l.length, heroes: [], shelves: [{ sh: 'GAMES', n: 5 }], isles: [{ id: 'milkbar', name: 'Milk Bar', n: 3 }] }) }); });
  await page.goto('https://oan.test/'); await sleep(2500);
  const walk = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), seen = new Set(), ids = () => [...document.querySelectorAll('.dv-nine .hm-card[data-id^="pl-"]')].map(c => c.dataset.id);
    const star = !!document.querySelector('.dv-nine .pl-star'); let pages = 0; for (; pages < 14; pages++) { ids().forEach(x => seen.add(x)); const nx = document.querySelector('.dv-bar [data-dv="next"]'); if (!nx || nx.hidden || nx.textContent !== 'NEXT') break; nx.click(); await z(700); }
    const count = document.querySelector('.dv-bar .dv-n').textContent; document.querySelector('.dv-bar [data-sh="GAMES"]').click(); await z(700); const sh = ids().length;
    document.querySelector('.dv-bar [data-isle="milkbar"]').click(); await z(700); const isle = ids().length; document.querySelector('.dv-bar [data-sh=""]').click(); await z(700);
    document.querySelector('.dv-bar [data-dv="find"]').click(); await z(200); const f = document.querySelector('.dv-q'); f.querySelector('input').value = 'APP 4'; f.requestSubmit(); await z(800); const found = ids().length, nine = document.querySelectorAll('.dv-nine .hm-card').length;
    return { seen: seen.size, pages: pages + 1, count, sh, isle, found, nine, star }; });
  check('a hundred made cards stay one nine, paged through with none missed, grouped by shelf and island, found by name', walk.seen === 100 && walk.star && walk.pages === 13 && walk.count === '13/13' && walk.sh === 5 && walk.isle === 3 && walk.found === 9 && walk.nine === 9, JSON.stringify(walk));
  await page.setViewportSize({ width: 375, height: 812 }); await sleep(400);
  check('both papers fit a phone', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) <= 0);
  /* TAROT, and any card's own art: a picture put on a card prints in the printer's greys through the one engine; its words stay solid */
  { const { png } = await import('../../spec/tools/see.mjs'), rows = Array.from({ length: 120 }, (_, y) => Uint8Array.from({ length: 160 }, (_, x) => Math.round(x / 159 * 255)));
    const url = 'data:image/png;base64,' + png(rows, 160).toString('base64'), art = Object.fromEntries(Array.from({ length: 22 }, (_, i) => ['t' + i, url]));
    const tx = await newCtx(); await wire(tx); await tx.addInitScript(a => { try { localStorage.setItem('da.art.tarot', a); } catch (e) { /* none */ } }, JSON.stringify(art));
    const tp = await tx.newPage(); watch(tp, 'tarot'); const sent = []; await tp.route(u => new URL(u).pathname === '/api/stories', r => { sent.push(JSON.parse(r.request().postData())); return r.fulfill({ json: { ok: true, job: { status: 'queued' } } }); });
    await tp.goto('https://oan.test/cart.html?c=tarot'); await tp.waitForFunction(() => document.querySelector('#paper.has') && !document.querySelector('#go').disabled, null, { timeout: 10000 }); await tp.waitForTimeout(600);
    await tp.click('#go'); await tp.waitForFunction(n => n, sent.length, { timeout: 1 }).catch(() => {}); await tp.waitForTimeout(1500);
    const raw = sent[0] ? Buffer.from(sent[0].escpos, 'base64') : Buffer.alloc(0), greys = raw.includes(Buffer.from([0x1D, 0x28, 0x4C])) && raw.includes(Buffer.from([0x30, 0x70, 0x34])), stored = raw.includes(Buffer.from([0x1D, 0x28, 0x45]));
    check('TAROT: a picture put on the card prints in the printer\'s greys (the engine\'s sixteen-grey graphics), never stored settings', sent.length === 1 && greys && !stored, JSON.stringify({ sent: sent.length, bytes: raw.length, greys, stored })); await tx.close(); }
  /* BOOK: a book still being paged shows its title and line at once, PRINT held, then its page; each page read (and the next) is kept, so the
     shelf opens with no internet; no adding a book, no text sizes; on a phone the choices and PRINT stand above the long page */
  { const bx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(bx); const bp = await bx.newPage(); watch(bp, 'book'); let calls = 0;
    await bp.route(u => new URL(u).pathname === '/api/book', r => { calls++; const u = new URL(r.request().url()), b = +u.searchParams.get('b') || 1, p = +u.searchParams.get('p') || 1;
      const base = { b, books: 3, all: ['A · X', 'B · Y', 'C · Z'], title: 'Book ' + b, author: 'X', year: 1900, review: 'A line.', p };
      return r.fulfill({ json: calls === 1 ? { ...base, p: 1, of: 1, text: '', warming: 1 } : { ...base, of: 5, text: 'Page ' + p + ' of book ' + b + '.' } }); });
    const t0 = Date.now(); await bp.goto('https://oan.test/cart.html?c=book'); await bp.waitForFunction(() => document.querySelector('#paper.has'), null, { timeout: 8000 });
    const first = await bp.evaluate(() => ({ ms: 0, go: document.querySelector('#go').disabled, opts: [...document.querySelectorAll('#opts [data-a]')].map(b => b.dataset.a), books: [...document.querySelectorAll('#pick select[data-a="pick"] option, #opts select[data-a="pick"] option')].map(o => o.textContent) })); first.ms = Date.now() - t0;
    await bp.waitForFunction(() => /Page 1 of book 1/.test(localStorage.getItem('da.book.pages') || ''), null, { timeout: 12000 });
    const lay = await bp.evaluate(() => { const go = document.querySelector('#go').getBoundingClientRect(), pp = document.querySelector('#paper').getBoundingClientRect(); return { goTop: go.top, paperTop: pp.top, go: document.querySelector('#go').disabled }; });
    await bp.waitForTimeout(3500); const kept = await bp.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('da.book.pages') || '{}')));
    check('BOOK: a book still being paged shows at once (its title, its line) with PRINT held, never a blank minute; adding one\'s own book, TEXT and PAGE length all there', first.ms < 4000 && first.go === true && ['len', 'size', 'add'].every(a => first.opts.includes(a)) && first.books.some(t => /ADD A BOOK/.test(t)), JSON.stringify(first));
    check('BOOK: on a phone, PRINT stands above the page, and is free once the page is in', lay.goTop < lay.paperTop && lay.go === false, JSON.stringify(lay));
    check('BOOK: the page read, the next, and the first of the other books are kept on the phone', kept.includes('all:1:1') && kept.includes('all:1:2') && kept.includes('all:2:1'), JSON.stringify(kept));
    await bp.unroute(u => new URL(u).pathname === '/api/book'); await bp.route(u => new URL(u).pathname === '/api/book', r => r.abort());
    await bp.reload(); await bp.waitForFunction(() => document.querySelector('#paper.has'), null, { timeout: 8000 }).catch(() => {});
    const off = await bp.evaluate(() => ({ st: document.querySelector('#st').textContent, has: !!document.querySelector('#paper.has') }));
    check('BOOK: with no internet, a kept page opens', off.has && off.st !== 'OFFLINE', JSON.stringify(off));
    /* PAGE: SHORT asks the site for short pages (and keeps them apart); a reader's own book, any of the formats, is read on the phone and paged too */
    await bp.unroute(u => new URL(u).pathname === '/api/book'); const zs = [];
    await bp.route(u => new URL(u).pathname === '/api/book', r => { const u = new URL(r.request().url()); zs.push(u.searchParams.get('z') || 'l'); const b = +u.searchParams.get('b') || 1, p = +u.searchParams.get('p') || 1;
      return r.fulfill({ json: { b, books: 3, all: ['A · X', 'B · Y', 'C · Z'], title: 'Book ' + b, author: 'X', year: 1900, review: '', p, of: 12, text: 'Short page ' + p + '.' } }); });
    await bp.reload(); await bp.waitForSelector('#paper.has'); await bp.click('#opts [data-a="len"]'); await bp.waitForTimeout(800);
    const len = await bp.evaluate(() => document.querySelector('#opts [data-a="len"]').textContent);
    check('BOOK: PAGE cycles LONG, SHORT, MEDIUM; SHORT asks the site for short pages', len === 'PAGE SHORT' && zs.includes('s'), JSON.stringify({ len, zs }));
    const [fc] = await Promise.all([bp.waitForEvent('filechooser'), bp.click('#opts [data-a="add"]')]);
    await fc.setFiles({ name: 'my-zine.txt', mimeType: 'text/plain', buffer: Buffer.from(Array.from({ length: 30 }, (_, i) => 'Paragraph ' + (i + 1) + ' of my own book, long enough to read as a real paragraph of a real book on a real island today.').join('\n\n')) });
    await bp.waitForFunction(() => /ADDED/.test(document.querySelector('#pick select[data-a="pick"]').selectedOptions[0].textContent), null, { timeout: 8000 });
    const own = await bp.evaluate(() => ({ sel: document.querySelector('#pick select[data-a="pick"]').selectedOptions[0].textContent, pages: document.querySelectorAll('#pick select[data-a="go"] option').length }));
    check('BOOK: + ADD A BOOK reads a reader\'s own file on the phone, adds it to the list and pages it at the length chosen', /ADDED · MY ZINE/i.test(own.sel) && own.pages >= 2, JSON.stringify(own));
    await bx.close(); }
  await ctx.close();
} catch (e) { results.push(`FAIL  section cards: ${e.message.split('\n')[0]}`); }

// ───────── no names, no traces, nothing invented left over ─────────
if (run('static')) try {
  /* the words to keep out: general ones here, private ones (names, tools) one per line in test/.private-words, which never leaves this machine */
  const priv = path.join(ROOT, 'test/.private-words'); const words = ['utm_source', ...(fs.existsSync(priv) ? fs.readFileSync(priv, 'utf8').split(/\r?\n/).map(w => w.trim()).filter(Boolean) : [])];
  const bad = new RegExp(words.map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'i'); const hits = [];
  const left = /DA_DEMO|demo\.js|(?<!Living)specimen|sign-up sheet|signed up|upvote/i; const old = [];
  /* AI is said in three places only, all chosen by the owner: the class's name (Fashion AI), the Ethics and AI disclosure, and the label;
     the label's own words are taken out before looking */
  const LBL = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'src/worker/label.js'), 'utf8').match(/export const LABEL = (\{[\s\S]*?\n\});/)[1]).body || ''; } catch (e) { return ''; } })();
  const unLabel = t => (LBL ? t.split(LBL).join('').split(JSON.stringify(LBL).slice(1, -1)).join('') : t);
  for (const f of fs.readdirSync(DIST, { recursive: true })) { const p = path.join(DIST, f); if (fs.statSync(p).isDirectory() || /\.(png|woff2)$/.test(f) || /maplibre|qrcode/.test(f)) continue; const t = fs.readFileSync(p, 'utf8'); const m = unLabel(t).match(bad); if (m) hits.push(`${f}: ${m[0]}`); const o = t.match(left); if (o) old.push(`${f}: ${o[0]}`); }
  /* and every file a commit would carry, because the repository is public; this file holds the list, so it is skipped */
  let repo = []; try { repo = require('child_process').execSync('git ls-files --cached --others --exclude-standard', { cwd: ROOT }).toString().split('\n'); } catch (e) { /* no git: the site alone is checked */ }
  for (const f of repo) { const p = path.join(ROOT, f); if (!f || f === 'test/run.mjs' || /\.(png|woff2)$/.test(f) || !fs.existsSync(p)) continue; const m = unLabel(fs.readFileSync(p, 'utf8')).match(bad); if (m) hits.push(`${f}: ${m[0]}`); }
  /* and the commits themselves: their words, and who made them (the owner's own GitHub address only), since every commit is public too */
  let log = ''; try { log = require('child_process').execSync('git log -40 --format=%ae%x1f%B%x1e', { cwd: ROOT }).toString(); } catch (e) { /* no git */ }
  log.split('\x1e').map(c => c.trim()).filter(Boolean).forEach(c => { const [who, msg = ''] = c.split('\x1f'); if (!/@users\.noreply\.github\.com$/.test(who)) hits.push(`commit by ${who}`);
    const m = msg.match(bad) || msg.match(/\/session_[A-Za-z0-9]{10,}/); if (m) hits.push(`commit: ${m[0]}`); if (msg.trim().split('\n').length > 1) hits.push(`commit: more than one line`); });
  check('no names or authorship traces in the site or the repository', !hits.length, hits.join(' · '));
  check('no demo data, sign-up, votes or specimens left in the repository', !old.length, old.join(' · '));
  /* the example mixtape: ten real recordings, each tuned its own way, each with its recordist, licence and observation */
  const tape = JSON.parse(fs.readFileSync(path.join(DIST, 'tapes/night-field.json'), 'utf8')), T = tape.tracks || [];
  check('the example mixtape: ten sounds from iNaturalist, each with who, licence, place and its own tuning', T.length === 10 && T.every(t => /^https:\/\/static\.inaturalist\.org\/sounds\/\d+\.(m4a|mp3|wav)/.test(t.src) && t.obs > 0 && t.by && /^CC/.test(t.lic) && t.where && t.st < 0) && new Set(T.map(t => t.st)).size === 10, JSON.stringify(T.map(t => [t.n, t.st, t.lic])));
  const readme = fs.readFileSync(path.join(DIST, 'README.md'), 'utf8');
  check('the README is short', readme.split('\n').length <= 40, `${readme.split('\n').length} lines`);
} catch (e) { results.push(`FAIL  section static: ${e.message.split('\n')[0]}`); }

// ───────── the base, at /: one question, a photograph and a line, its key facts and few connections, printed or queued ─────────
/* a JPEG that says where and when it was taken, as a phone's camera writes it: Carlton Gardens, 23 October 2026 */
async function exifJPEG() {
  const jpg = await sharp({ create: { width: 320, height: 240, channels: 3, background: { r: 90, g: 140, b: 70 } } }).jpeg().toBuffer();
  const t = Buffer.alloc(178); t.write('II', 0); t.writeUInt16LE(42, 2); t.writeUInt32LE(8, 4);
  const ent = (o, tag, type, count, val) => { t.writeUInt16LE(tag, o); t.writeUInt16LE(type, o + 2); t.writeUInt32LE(count, o + 4); if (typeof val === 'string') t.write(val, o + 8, 'latin1'); else t.writeUInt32LE(val, o + 8); };
  t.writeUInt16LE(2, 8); ent(10, 0x8769, 4, 1, 38); ent(22, 0x8825, 4, 1, 76);
  t.writeUInt16LE(1, 38); ent(40, 0x9003, 2, 20, 56); t.write('2026:10:23 14:05:00\0', 56, 'latin1');
  t.writeUInt16LE(4, 76); ent(78, 1, 2, 2, 'S\0'); ent(90, 2, 5, 3, 130); ent(102, 3, 2, 2, 'E\0'); ent(114, 4, 5, 3, 154);
  [[37, 1], [48, 1], [216, 10], [144, 1], [58, 1], [1704, 100]].forEach(([a, b], i) => { t.writeUInt32LE(a, 130 + i * 8); t.writeUInt32LE(b, 134 + i * 8); });
  const head = Buffer.alloc(10); head.writeUInt16BE(0xFFE1, 0); head.writeUInt16BE(2 + 6 + t.length, 2); head.write('Exif\0\0', 4, 'latin1');
  return Buffer.concat([jpg.subarray(0, 2), head, t, jpg.subarray(2)]);
}
if (run('base')) try {
  /* one print a minute for each person and address (da-v275): each print here comes from someone new */
  let FRESH = 0; const fresh = async pg => { FRESH++; await pg.context().setExtraHTTPHeaders({ 'cf-connecting-ip': '10.7.0.' + FRESH }); await pg.evaluate(w => localStorage.setItem('da.who', JSON.stringify(w)), 'G' + 'ABCDEFGHJK'[FRESH % 10] + (2 + FRESH % 8)); };
  const src = fs.readFileSync(path.join(ROOT, 'src/base/base.js'), 'utf8');
  check('the base is plain script for old phones: no optional chaining, no ??, no class fields', !/\?\.[a-zA-Z_$[(]|\?\?/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'/g, "''")));
  const ctx = await newCtx({ timezoneId: 'Australia/Melbourne' }); await wire(ctx, { plain: true }); const page = await ctx.newPage(); watch(page, 'base');
  const loaded = []; page.on('request', r => loaded.push(new URL(r.url()).pathname));
  await page.clock.setFixedTime(new Date('2026-10-23T14:20:00+11:00'));
  await page.goto('https://oan.test/?base'); await page.waitForSelector('#o-radio'); await sleep(600);
  await page.waitForFunction(() => window.__base.nowItems().length > 0, null, { timeout: 8000 }).catch(() => {});
  const spot = () => page.evaluate(() => ['#o-radio', '#o-wish', '#o-print'].map(q => document.querySelector(q).style.transform));
  const t1 = await spot(); await sleep(1500); const t2 = await spot();
  const home = await page.evaluate(() => ({ orbs: [...document.querySelectorAll('#orrery .orb')].map(a => a.getAttribute('aria-label') + '>' + a.getAttribute('href') + (a.textContent.trim() ? '+words' : '')), rings: document.querySelectorAll('#rg path.rf').length, words: document.body.innerText.trim(), shown: ['#top', '#oled', '#dock', '#sheet'].filter(q => { const e = document.querySelector(q); return e && !e.hidden && getComputedStyle(e).display !== 'none'; }), bg: getComputedStyle(document.querySelector('#home')).backgroundColor, paper: (getComputedStyle(document.querySelector('#home')).backgroundImage.match(/feTurbulence/g) || []).length, knots: document.querySelectorAll('#net circle').length, gl: !!document.querySelector('canvas'), now: window.__base.nowItems().map(i => i.k + ': ' + i.t) }));
  check('the start is blueprint paper with three hand-drawn rings turning, a page riding each (RADIO, W.I.S.H., PRINT): no words, no menus, no heading', home.orbs.join() === 'RADIO>#radio,W.I.S.H.>#wish,PRINT>#print' && home.rings === 3 && home.words === '' && !home.shown.length && home.bg === 'rgb(23, 69, 127)' && home.paper >= 2 && !home.knots && !home.gl, JSON.stringify(home).slice(0, 400));
  check('the rings turn and the pages ride them', t1.join() !== t2.join() && t1.every(Boolean), JSON.stringify([t1[0], t2[0]]));
  const st1 = await page.evaluate(() => ({ fav: document.querySelector('link[rel=icon]').getAttribute('href'), nums: document.querySelectorAll('#orrery .orb svg.num').length }));
  await page.mouse.click(30, 30); await sleep(600);
  const humOn = await page.evaluate(() => window.__hum);
  check('the start: the plain blue grain as the icon, each page numbered by hand (1, 2, 3), and a quiet hum that begins at the first touch', st1.fav === 'tex.svg' && st1.nums === 3 && humOn === 1, JSON.stringify({ st1, humOn }));
  check('the base loads no map library, nothing of the studio, and one small pixel font for the box (Departure Mono)', !loaded.some(p => /maplibre|fonts|app\.js|style\.css|config\.js|field\.js/.test(p)) && loaded.filter(p => /\.woff2$/.test(p)).every(p => /departure-mono\.woff2$/.test(p)), loaded.filter(p => !/tile/.test(p)).join(' '));
  /* 1.0 C, thermal-first (after the count of what the base loads: the strip draws in every paper font): the measured curve, the dots chosen per picture, the calibration strip, the printer's bytes, styles checked */
  const thm = await page.evaluate(() => { const T = window.THERMAL, lut = T.curve({ b: 1, m: 6, w: 10 }); let mono = true; for (let i = 1; i < 256; i++) if (lut[i] < lut[i - 1]) mono = false;
    const W = 64, H = 64, flat = new Float32Array(W * H).map((_, i) => (i % W) < 32 ? 0 : 255), soft = new Float32Array(W * H).map((_, i) => 60 + (i % W) * 2);
    const strip = T.strip({ dots: 512, cal: { b: 1, m: 6, w: 10 }, heat: 3 }), d = strip.getContext('2d').getImageData(0, 0, strip.width, strip.height).data; let grey = 0; for (let i = 0; i < d.length; i += 4) if (d[i] !== 0 && d[i] !== 255) grey++;
    const bad = T.clean({ id: 'x', fonts: { head: 'evil; font' }, colours: { paper: 'red', ink: '#000000' }, frame: 'zz', assets: { a: 'javascript:1' } });
    const pk = T.pack({ name: 'a pack', styles: [{ id: 'one', fonts: { body: 'mono' } }, { id: 'two', photo: { dither: 'floyd' } }] });
    const esc = [...atob(T.raster(strip, { speed: 3 })).slice(0, 9)].map(c => c.charCodeAt(0)), dk = [...atob(T.darkness(2))].map(c => c.charCodeAt(0)).join(), dip = [...atob(T.darkness('dip'))].slice(14, 20).map(c => c.charCodeAt(0)).join();
    return { dk, dip, mono, ends: [lut[0], lut[128], lut[255]], pickFlat: T.pick(flat, W, H), pickSoft: T.pick(soft, W, H), strip: [strip.width, strip.height, grey], bad: [bad.fonts.head, !!bad.colours, bad.frame, !!bad.assets], pk: pk && pk.styles.map(s => s.id + ':' + s.fonts.body + ':' + (s.photo.dither || '')), esc, house: T.HOUSE.map(h => h.id), grid: [T.grid(512).dpi, T.grid(576).dpi], size: window.NG.pq().size, dial: (() => { const q = T.dial(T.settle({}), { light: 0.5, detail: 0.2, contrast: -0.3 }), z = T.dial(T.settle({}), { light: 9, detail: -9 }), n = T.dial(T.settle({}), null); return [q.gamma, q.local, q.sharpen, q.contrast, z.gamma, z.local, n.gamma].join(); })(), auto: window.NG.pq().dither, line: (() => { const c = document.createElement('canvas'); c.width = 64; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 64); x.strokeStyle = '#000'; x.lineWidth = 3; x.beginPath(); x.arc(32, 32, 20, 0, 7); x.stroke(); return T.photo(c, 64, T.settle({}), 64).how; })() }; });
  check('thermal: the curve sends black to the solid patch, half grey to the half patch and paper to paper, never turning back', thm.mono && thm.ends[0] === 26 && thm.ends[1] > 148 && thm.ends[1] < 160 && thm.ends[2] === 255, JSON.stringify(thm.ends));
  check('thermal: a photograph prints in the printer\'s sixteen greys by default; drawn art stays black or white; chosen dots still pick per picture (a graphic black or white, a soft one Floyd-Steinberg)', thm.pickFlat === 'none' && thm.pickSoft === 'floyd' && thm.auto === 'grey' && thm.line === 'none', JSON.stringify([thm.pickFlat, thm.pickSoft, thm.auto, thm.line]));
  check('thermal: the print dial lifts the mid-tones up to half, scales the detail and bends the contrast either way, no further than half; nothing set changes nothing', thm.dial === '0.43,0.42,0.84,-0.3,0.43,0.18,0.85', thm.dial);
  check('thermal: the calibration strip is the printer\'s width and solid ink, and goes out as ESC/POS with its speed first; the darkness kept in the printer goes in and out of its settings (one-bit and greys), or back to its switches', thm.strip[0] === 512 && thm.strip[1] > 500 && thm.strip[2] === 0 && thm.esc.join() === '27,64,29,40,75,2,0,50,3' && thm.dk === '29,40,69,3,0,1,73,78,29,40,69,7,0,5,5,2,0,117,2,0,29,40,69,4,0,2,79,85,84' && thm.dip === '5,100,0,117,0,0', JSON.stringify({ strip: thm.strip, esc: thm.esc, dk: thm.dk, dip: thm.dip }));
  check('thermal: the TM-T88V grid is 512 dots at 180 dpi (576 at 203 for others); words on paper a third bigger as built', thm.grid.join() === '180,203' && thm.size === 1.3, JSON.stringify([thm.grid, thm.size]));
  check('styles: four house styles; a pack\'s fields checked (a bad font, colour, frame or asset let go), its styles kept', thm.house.join() === 'house,press,quiet,loud' && thm.bad.join() === 'sans,false,hand,false' && thm.pk && thm.pk.join() === 'one:mono:,two:sans:floyd', JSON.stringify({ house: thm.house, bad: thm.bad, pk: thm.pk }));
  check('NOW in October: fledglings on the ground and El Niño\'s early heat, a line each, four at most', home.now.length <= 4 && home.now.some(t => /^YOUNG: Fledglings on the ground: .*magpies.*lorikeets/.test(t)) && home.now.some(t => /^EL NIÑO: Early heat/.test(t)), JSON.stringify(home.now));
  await shot(page, 'b01-home.png');
  /* a lorikeet fledgling in Carlton Gardens: the photograph says where */
  await page.evaluate(() => document.querySelector('#o-print').click()); await page.waitForSelector('#sheet .eye .shot', { state: 'attached' });
  await page.setInputFiles('#sheet .eye .shot', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() });
  await page.waitForSelector('#n-next', { timeout: 15000 });
  const w = await page.evaluate(() => ({ where: document.querySelector('#n-where').textContent, img: !!document.querySelector('#sheet .ph img'), loc: document.querySelector('#n-loc').classList.contains('on') }));
  check('the photograph reaches the next screen, with where and when it says it was taken (Carlton Gardens)', w.img && w.loc && /^23 OCT 14:05 · 37\.806\dS 144\.971\dE$/.test(w.where), JSON.stringify(w));
  /* a photograph that will not draw still goes on, without its picture */
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#print'); await page.waitForSelector('#sheet .eye .shot', { state: 'attached' });
  const broken = await page.evaluate(() => new Promise(r => { const f = new File([new Uint8Array([1, 2, 3, 4])], 'x.jpg', { type: 'image/jpeg' }); const s = document.querySelector('#sheet .eye .shot'); const dt = new DataTransfer(); dt.items.add(f); s.files = dt.files; s.dispatchEvent(new Event('change')); setTimeout(() => r({ next: !!document.querySelector('#n-next'), img: !!document.querySelector('#sheet .ph img') }), 4000); }));
  check('a photograph that will not draw never stalls: the noticing goes on without its picture', broken.next && !broken.img, JSON.stringify(broken));
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#print'); await page.waitForSelector('#sheet .eye .shot', { state: 'attached' });
  await page.setInputFiles('#sheet .eye .shot', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await page.waitForSelector('#sheet .ph img', { timeout: 8000 });
  await page.fill('#n-say', 'lorikeet fledgling on the path, not flying'); await sleep(900);
  await page.waitForFunction(() => document.querySelector('#n-sp'), null, { timeout: 8000 }).catch(() => {});
  const n = await page.evaluate(() => ({ who: [...document.querySelectorAll('#n-sp option')].map(o => o.textContent), key: [...document.querySelectorAll('#n-alert .alert p')].map(l => l.textContent), call: (document.querySelector('#n-alert .call') || {}).textContent || '', chips: document.querySelectorAll('#sheet .chip').length, data: (window.__base.notes()[0] || {}).data }));
  check('who it may be is one small list, Rainbow Lorikeet first, Musk Lorikeet offered, — for none; no tags or chips', n.who[0] === 'Rainbow Lorikeet' && n.who.includes('Musk Lorikeet') && n.who[n.who.length - 1] === '—' && !n.chips, JSON.stringify(n.who) + n.chips);
  check('a real alert, three lines at most: what to do with a fledgling, the season with El Niño, who to call', n.key.length <= 3 && /fledgling: leave it/.test(n.key[0]) && n.key.some(k => /BREEDING JUN–JAN/.test(k) && /El Niño, early heat/.test(k)) && /WILDLIFE VICTORIA.*8400 7300/.test(n.call), JSON.stringify(n.key) + n.call);
  const quiet = await page.evaluate(() => { const t = document.querySelector('#n-say'); t.value = 'a nice tree shadow'; t.dispatchEvent(new Event('input')); return new Promise(r => setTimeout(() => r(document.querySelector('#n-alert').innerHTML), 500)); });
  check('nothing to say, nothing said: no alert for a line with no need and no life in it', quiet === '', quiet.slice(0, 120));
  await page.fill('#n-say', 'lorikeet fledgling on the path, not flying'); await sleep(500);
  const broad = await page.evaluate(() => { const b = window.__base; return ['affected by El Niño', 'hot day, lots of birds', 'magpie swooping cyclists', 'snake on the creek path', 'dead raven in the gutter'].map(t => { const r = b.read({ id: 'x', say: t, tags: [], lat: -37.8, lng: 144.97 }); return { t, issue: r.issue ? r.issue.k : '', rel: r.rel.length, lines: r.lines.length, call: r.call ? r.call.label : '' }; }); });
  check('the engine stays narrow: nothing reads as everything, each need finds its own call', broad.every(r => r.rel <= 3 && r.lines <= 3) && broad[0].rel === 0 && broad[2].issue === 'swoop' && broad[3].issue === 'snake' && /DEECA/.test(broad[3].call) && broad[4].issue === 'dead' && /SICK OR DEAD/.test(broad[4].call), JSON.stringify(broad));
  await shot(page, 'b02-notice.png');
  await tap(page, '#n-next');
  /* the reveal: read from what it keeps (the sightings tied to the noticing); the knots counted if the moment is still on screen */
  const seen = await (await page.waitForFunction(() => { const n0 = window.__base.notes()[0]; if (!n0 || !n0.seen) return null; const l = [...document.querySelectorAll('#n-seen li:not(.wait)')]; const ids = n0.seen.map(s => s.id); const k = l.length ? window.__base.hits().knots.filter(h => ids.includes(h.n.id)).length : ids.length; if (l.length && k < ids.length && !window.__kw) { window.__kw = Date.now(); return null; } if (l.length && k < ids.length && Date.now() - window.__kw < 3000) return null; return { rows: n0.seen.map(s => s.cn + ' ' + (s.d || '')), shown: l.length, knots: k }; }, null, { timeout: 15000, polling: 50 })).jsonValue();
  check('placed: the knot falls on the ground and a few nearby sightings of the same and related lives are revealed and tied to it, three at most', seen.rows.length >= 1 && seen.rows.length <= 3 && /Rainbow Lorikeet/.test(seen.rows[0]) && seen.knots === seen.rows.length, JSON.stringify(seen));
  check('the data travels with it: suburb, nearest water, canopy, today\'s heat, Niño 3.4', (await page.evaluate(() => window.__base.notes()[0].data.join())) === 'CARLTON,CARLTON GARDENS PONDS,CANOPY 22%,29° TODAY,NIÑO 3.4 +2.8');
  await shot(page, 'b02b-placed.png');
  await page.waitForSelector('#p-slip canvas', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelector('#p-to option') && document.querySelector('#p-to').value, null, { timeout: 8000 }); await sleep(600);
  const pr = await page.evaluate(() => { const c = document.querySelector('#p-slip canvas'); return { w: c.width, h: c.height, to: document.querySelector('#p-to').value, dots: document.querySelectorAll('#p-dots [data-a]').length, notes: window.__base.notes().length, words: [...document.querySelectorAll('#sheet button, #sheet a')].filter(b => b.offsetParent && b.textContent.trim().length > 1).map(b => b.textContent.trim()) }; });
  check('the design stage: the receipt 80 mm wide for novel.global, four arts as glyphs, no words on its keys', pr.notes === 1 && pr.w === 512 && pr.h > 700 && pr.to === 'novelglobal' && pr.dots === 4 && !pr.words.length, JSON.stringify(pr));
  await page.evaluate(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__said.push(String(t)); return f.apply(this, arguments); }; });
  await tap(page, '#p-wish'); await sleep(900);
  const ws = await page.evaluate(() => ({ lines: window.__base.wish().map(l => l[1]), said: window.__said, h: document.querySelector('#p-slip canvas').height }));
  check('W.I.S.H. on the receipt: four lines as a poem from the template, the place and time first, never the letters', ws.lines.length === 4 && /Rainbow Lorikeet at Carlton Gardens Ponds/.test(ws.lines[0]) && ws.lines.every(l => ws.said.some(s => l.indexOf(s) === 0 || s.indexOf(l.slice(0, 12)) === 0)) && !ws.said.some(s => /^[WISH]\b/.test(s.trim()) && s.trim().length <= 2), JSON.stringify(ws.lines) + JSON.stringify(ws.said.filter(s => s.length < 4)));
  await tap(page, '#p-dots [data-a="sign"]'); await sleep(800);
  const sg = await page.evaluate(() => { const c = document.querySelector('#p-slip canvas'); const x = c.getContext('2d').getImageData(0, 10, c.width, 1).data; let dark = 0; for (let i = 0; i < x.length; i += 4) if (x[i] < 128) dark++; return { band: dark / (x.length / 4), w: c.width, h: c.height }; });
  check('SIGN: the same noticing as a sign for the place, a black band across its head, still 80 mm wide', sg.band > 0.9 && sg.w === 512 && sg.h > 500, JSON.stringify(sg));
  await shot(page, 'b03c-sign.png'); await tap(page, '#p-dots [data-a="photo"]'); await sleep(500);
  await shot(page, 'b03-design.png');
  await tap(page, '#p-send'); await page.waitForFunction(() => /●/.test(document.querySelector('#p-st').textContent) && document.querySelector('#p-send').textContent === '→', null, { timeout: 10000 });
  const st = await page.evaluate(() => ({ pips: document.querySelector('#p-st').textContent, words: document.querySelector('#p-st').innerText.replace(/[●○✕\s]/g, '') }));
  const waiting = await admin('stories?status=waiting'); const rec = (waiting.stories || []).find(s => s.kind === 'record' && /fledgling/.test(s.body));
  const body = rec ? JSON.parse(rec.body) : {};
  check('PRINT sends it to novel.global\'s printer as a noticing with its photograph and its W.I.S.H.; status as pips, no words', !!rec && rec.photo && body.type === 'noticed' && body.tx && body.tx.cn === 'Rainbow Lorikeet' && body.issue === 'young' && body.wish.length === 4 && rec.dest === 'novelglobal' && /^●[●○]{2}$/.test(st.pips.trim()) && !st.words, JSON.stringify(st) + JSON.stringify(rec || waiting).slice(0, 300));
  /* no share step: → goes to its thread on W.I.S.H. */
  await tap(page, '#p-send'); await page.waitForSelector('.wish-grid #w-new');
  const th = await page.evaluate(() => ({ h: (document.querySelector('.wish-grid h2') || {}).textContent, hero: !!document.querySelector('.wish-grid .hero'), first: [...document.querySelectorAll('.reply')].map(r => r.innerText), opts: [...document.querySelectorAll('#w-new select')].map(s => s.options.length), shut: [...document.querySelectorAll('#w-new select')].every(s => s.value === '' && s.options[0].textContent === '▾') }));
  check('then its thread: the poster as hero, the poem it was sent with, and four lines to answer, each with a minimised list of lines that fit it', /lorikeet fledgling/.test(th.h) && th.hero && th.first.length === 1 && /Rainbow Lorikeet/.test(th.first[0]) && th.opts.length === 4 && th.opts.every(k => k >= 3) && th.shut, JSON.stringify(th));
  const stock = await page.evaluate(() => [...document.querySelectorAll('#w-new select option, #w-new textarea')].map(o => o.textContent || o.value).filter(t => /water and shade|sign at the spot|printed here|taped up|neighbours. net|this place kept for|who know the/i.test(t)));
  check('no stock lines in W.I.S.H.: every suggestion is the need\'s own, the life\'s own, a number to call or a case that worked', !stock.length, JSON.stringify(stock));
  await page.selectOption('#w-new select[data-o="1"]', { index: 1 }); await sleep(200);
  const picked = await page.evaluate(() => document.querySelector('#w-new [data-l="1"]').value);
  await page.fill('#w-new [data-l="2"]', 'A sign on the gate, and water out'); await tap(page, '#w-post');
  await page.waitForFunction(() => document.querySelectorAll('.reply').length === 2, null, { timeout: 8000 }); await sleep(800);
  const wr = (((await admin('stories?status=waiting')).stories) || []).map(s => { try { return JSON.parse(s.body); } catch (e) { return {}; } }).find(b => b.type === 'wish');
  check('a W.I.S.H. answered: a line picked from the list, a line written, kept in the thread at once and sent as a reply to its poster', !!picked && !!wr && wr.re === rec.code && wr.lines[1] === picked && wr.lines[2] === 'A sign on the gate, and water out', JSON.stringify(wr) + picked);
  await shot(page, 'b03b-thread.png');
  /* RADIO: a 4-track played from the map's own cells, and the web of noticing */
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#radio'); await page.waitForSelector('#deck', { timeout: 8000 });
  await page.waitForFunction(() => document.querySelectorAll('#r-body .tiles button').length > 3, null, { timeout: 15000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('#net circle').length > 10, null, { timeout: 15000 }).catch(() => {});
  const radio = await page.evaluate(() => ({ sos: document.querySelectorAll('#sheet .sos').length, tracks: document.querySelectorAll('#deck .ins').length, steps: document.querySelectorAll('#deck .cells').length && document.querySelector('#deck .cells').children.length, tiles: document.querySelectorAll('#r-body .tiles button').length, photos: [...document.querySelectorAll('#r-body .tiles button')].filter(b => b.style.backgroundImage).length, mine: document.querySelectorAll('#r-body .tiles button.mine').length, knots: document.querySelectorAll('#net circle').length, tones: new Set([...document.querySelectorAll('#net circle.cell')].map(c => c.style.fill)).size, studio: !!document.querySelector('#sheet a[href^="studio"]') }));
  check('RADIO: no numbers on top (they are under HELP), a 4-track of 16 steps, the sightings about now as photographs with one\'s own, every cell a dot in the earth tone of its kind', !radio.sos && radio.tracks === 4 && radio.steps === 16 && radio.tiles > 10 && radio.photos > 5 && radio.mine >= 1 && radio.knots > 10 && radio.tones >= 3 && !radio.studio, JSON.stringify(radio));
  await page.click('#r-min'); await sleep(300);
  const mn = await page.evaluate(() => ({ h: document.querySelector('#sheet').getBoundingClientRect().height, min: document.querySelector('#sheet').classList.contains('min') }));
  await page.click('#r-min'); await sleep(200);
  check('RADIO folds away to show the whole map, and back', mn.min && mn.h <= 120 && !(await page.evaluate(() => document.querySelector('#sheet').classList.contains('min'))), JSON.stringify(mn));
  const bar = await page.evaluate(() => ({ keys: [...document.querySelectorAll('#top a.pg, #top button, #top label')].map(k => k.getAttribute('href') || k.id), dock: !!document.querySelector('#dock'), x: (() => { const x = document.querySelector('#sheet .hd .x'); return x ? !x.hidden : false; })(), hum: window.__hum || 0, rec: !!document.querySelector('#r-rec.on') }));
  check('one bar, in order: the three pages, then the map, the guide, + and where-I-am, light and dark; no dock; no × on a page; the start\'s hum stopped', bar.keys.join() === '#radio,#wish,#print,b-map,b-search,b-add,b-me,b-theme' && !bar.dock && !bar.x && bar.hum === 0, JSON.stringify(bar));
  const url0 = page.url();
  await page.evaluate(() => { window.__notes = 0; const A = window.AudioContext; window.AudioContext = function () { const c = new A(); const o = c.createOscillator.bind(c); c.createOscillator = function () { window.__notes++; return o(); }; return c; }; });
  await tap(page, '#d-play'); await sleep(1200);
  const sd = await page.evaluate(() => ({ placed: window.__base.song().tracks.reduce((a, t) => a + t.steps.filter(Boolean).length, 0), sounds: window.__notes }));
  await tap(page, '#d-play'); await page.click('#deck .cells[data-t="0"] button[data-s="3"]'); await sleep(200);
  const empty = await page.evaluate(() => window.__base.song().tracks[0].steps.filter(Boolean).length);
  check('▶ on an empty deck plays nothing, and an empty step touched with no cell open stays empty: no sound that is not a cell on the map', sd.placed === 0 && sd.sounds === 0 && empty === 0, JSON.stringify({ sd, empty }));
  await tap(page, '#d-rec'); await sleep(300);
  for (let k = 0; k < 4; k++) { await page.click(`#r-body .tiles button:nth-child(${k + 2})`); await sleep(260); }
  const rc = await page.evaluate(() => { const st = window.__base.song().tracks.flatMap(t => t.steps.filter(Boolean)); const ids = [...document.querySelectorAll('#r-body .tiles button')].slice(1, 5).map(b => b.id.slice(2)); return { notes: st.length, tied: st.every(x => ids.includes(x.id) && x.t && x.g), on: window.__base.seq().on, peek: !document.querySelector('#peek').hidden }; });
  check('● records: each tile touched places its own cell on the armed track, like tape, pitched by its kind and named, and nothing opens over it', rc.notes >= 2 && rc.tied && rc.on && !rc.peek, JSON.stringify(rc));
  await tap(page, '#d-rec');
  await tap(page, '#d-undo'); await sleep(150);
  const un = await page.evaluate(() => window.__base.song().tracks.reduce((a, t) => a + t.steps.filter(Boolean).length, 0));
  check('↶ takes back the last change to the deck, one at a time', un === rc.notes - 1, JSON.stringify({ before: rc.notes, after: un }));
  await page.click('#deck .ins[data-t="1"]'); await page.click('#deck .ins[data-t="1"]'); await sleep(200);
  const set = await page.evaluate(() => ({ open: !!document.querySelector('#deck .set'), ins: [...document.querySelectorAll('#deck .set [data-ins]')].map(b => b.title) }));
  await page.click('#deck .set [data-ins="taiko"]'); await sleep(150);
  check('a double tap on a track opens its settings: the instruments (paired gamelan, bamboo bass, choir, harp, kecak breath, soft drum), level, pitch, length, mute', set.open && set.ins.join() === 'gamelan,jegog,voice,harp,chak,taiko' && (await page.evaluate(() => window.__base.song().tracks[1].ins)) === 'taiko', JSON.stringify(set));
  await tap(page, '#d-radar'); await sleep(400);
  const sw = await page.evaluate(() => ({ len: window.__base.song().tracks[0].steps.length, bars: document.querySelectorAll('#deck .bars [data-pg]').length, kept: window.__base.song().tracks[0].steps.filter(Boolean).length }));
  await tap(page, '#d-radar');
  check('◎ the radar turns the song to four bars, one full sweep, to record the whole turn of the web; what was there is kept', sw.len === 64 && sw.bars === 4 && sw.kept >= 1, JSON.stringify(sw));
  const dl = page.waitForEvent('download', { timeout: 15000 }).catch(() => null); await tap(page, '#d-wav'); const file = await dl;
  const kept = await page.evaluate(() => ({ bpm: window.__base.song().bpm, room: window.__base.room(), songs: document.querySelectorAll('.songs li').length, wav: window.__lastWav || 0, loop: window.__lastLoop, store: JSON.parse(localStorage.getItem('da.base.songs') || '[]').length }));
  check('every voice goes into one room: Freeverb\'s long hall, a slow chorus, Tuna\'s ping-pong delay', !!kept.room && kept.room.freeverb && kept.room.tuna, JSON.stringify(kept.room));
  check('⇩ keeps the song and downloads it as a loop (WAV): whole turns of the song, the tail folded to the start, no fade, so it carries on when repeated', kept.songs === 1 && kept.store === 1 && !!kept.loop && kept.loop.samples === Math.round(44100 * 64 * 60 / kept.bpm / 4) && kept.wav === 44 + kept.loop.samples * 4 && !!file && /loop\.wav$/.test(file.suggestedFilename()), JSON.stringify(kept));
  /* a cell opened: its photograph large, its name to the guide here, no link out; ＋ puts it in the track */
  const seq0 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web') || '{"seq":[]}').seq.length);
  const lori = await page.evaluate(() => { const b = [...document.querySelectorAll('#r-body .tiles button:not(.mine)')].find(x => /Rainbow Lorikeet/.test(x.title)); return b ? b.id : null; });
  await page.click(lori ? '#' + lori : '#r-body .tiles button:not(.mine)'); await sleep(500);
  const pk = await page.evaluate(() => ({ peek: !document.querySelector('#peek').hidden, ph: (document.querySelector('#peek .pk-ph') || { offsetHeight: 0 }).offsetHeight, guide: !!document.querySelector('#pk-g'), out: [...document.querySelectorAll('#peek a')].filter(a => a.target === '_blank' || /inaturalist/.test(a.href)).length, deck: !!document.querySelector('#deck') }));
  check('a cell opens as a card in place: its photograph large, its name a way into the guide, no link out to its source; RADIO stays', pk.peek && pk.ph >= 150 && pk.guide && !pk.out && pk.deck && page.url() === url0, JSON.stringify(pk) + page.url());
  await page.click('#pk-g'); await sleep(250);
  const unf = await page.evaluate(() => ({ more: !document.querySelector('#pk-more').hidden, spec: document.querySelectorAll('#pk-more dl.spec dt').length, yr: !!document.querySelector('#pk-more table.yr'), deck: !!document.querySelector('#deck'), tab: [...document.querySelectorAll('#top a.pg.on')].map(a => a.getAttribute('href')).join() }));
  check('its name unfolds what the guide says inside the card, and RADIO stays, marked in the dock as the page one is on', unf.more && unf.spec >= 2 && unf.yr && unf.deck && unf.tab === '#radio' && page.url() === url0, JSON.stringify(unf));
  await page.evaluate(() => { const t = window.__base.song().tracks[0]; t.steps = Array(t.steps.length).fill(null); }); await page.click('#deck .ins[data-t="0"]'); await sleep(450); await page.click('#pk-add'); await sleep(200);
  const added = await page.evaluate(() => window.__base.song().tracks[0].steps.filter(Boolean).map(x => x.t));
  const s9 = await page.evaluate(() => +document.querySelectorAll('#deck .cells[data-t="0"] button')[9].dataset.s);
  await page.click(`#deck .cells[data-t="0"] button[data-s="${s9}"]`); await sleep(200);
  const at9 = await page.evaluate(s9 => (window.__base.song().tracks[0].steps[s9] || {}).t, s9);
  check('the cell open goes into the armed track by ＋, or onto any step touched while it is open', added.length === 1 && /Rainbow Lorikeet/.test(added[0]) && /Rainbow Lorikeet/.test(at9 || ''), JSON.stringify({ added, at9, s9, dbg: await page.evaluate(() => ({ on: window.__base.seq().on, page: window.__base.seq().page, filled: window.__base.song().tracks.map(t => t.steps.map((x, i) => x ? i : -1).filter(i => i >= 0)), len: window.__base.song().tracks.map(t => t.steps.length), peek: !document.querySelector('#peek').hidden })) }));
  /* the web: built only from what is opened, each line with its reason */
  const tiles2 = await page.evaluate(() => [...document.querySelectorAll('#r-body .tiles button:not(.mine)')].filter(x => !/Rainbow Lorikeet/.test(x.title)).slice(0, 2).map(b => '#' + b.id));
  for (const t of tiles2) { await page.click('#pk-x').catch(() => {}); await page.click(t); await sleep(400); }
  const web = await page.evaluate(() => { const W = JSON.parse(localStorage.getItem('da.base.web')); const why = window.__base.hits().sticks.map(s => s.why).filter(Boolean); return { seq: W.seq.length, trail: document.querySelectorAll('#net path.w.trail').length, why: why.slice(0, 4), opened: why.some(w => /^opened .+, then .+/.test(w)) }; });
  await page.click('#pk-x').catch(() => {}); await page.click('#r-rec'); const s0 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).seq.length);
  await page.click('#r-body .tiles button:nth-child(9)'); await sleep(300); const s1 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).seq.length);
  await page.click('#pk-x').catch(() => {}); await page.click('#r-rec');
  check('the path\'s memory turns off and on: off, a cell opened is not tied into the web', s1 === s0 && await page.evaluate(() => !!document.querySelector('#r-rec.on')), JSON.stringify({ s0, s1 }));
  check('the web of noticing builds as cells are opened: kept, each one tied to the one before by a trail stick that says why', web.seq >= seq0 + 3 && web.trail >= 2 && web.opened, JSON.stringify(web));
  await sleep(300); const dr = await page.evaluate(() => ({ glides: window.__glides || 0, ...window.__base.drone() }));
  check('the web has a voice, fluid not stepped: each new stick a glide from cell to cell, and a held tone for each life opened', dr.on && dr.glides >= 2 && dr.voices >= 1, JSON.stringify(dr));
  await page.click('#pk-x').catch(() => {}); await tap(page, '#d-play');
  const ik = await page.evaluate(() => window.__base.iruk(Array.from({ length: 9 }, (_, i) => ({ id: 'x' + i, cn: 'Rainbow Lorikeet', lat: -37.8, lng: 144.97 }))).concat(['|'], window.__base.iruk(Array.from({ length: 3 }, (_, i) => ({ id: 'y' + i, cn: 'Noisy Miner', lat: -37.8, lng: 144.97 })))));
  check('an irukandji forms for every four of a life opened, never more than four tentacles, none for three', ik.join() === '4,4,|', JSON.stringify(ik));
  /* collections: each with its own shape; added to the web and kept, not replacing; what prints or downloads, shown */
  await tap(page, '#r-way [data-w="sets"]'); await page.waitForSelector('#r-body .list.sets'); await sleep(300);
  const sets = await page.evaluate(() => ({ t: [...document.querySelectorAll('#r-body [data-c] span')].map(s => s.textContent), shapes: [...document.querySelectorAll('#r-body [data-c] svg.shape')].map(s => s.innerHTML).filter(Boolean) }));
  await page.click('#r-body [data-c="0"]'); await sleep(400); await page.click('#r-body [data-c="1"]'); await sleep(900);
  const sel = await page.evaluate(() => { const c = document.querySelector('#r-pv canvas'); let ink = 0; if (c && c.width) { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let i = 0; i < d.length; i += 16) if (d[i] < 150) ink++; } return { sets: JSON.parse(localStorage.getItem('da.base.web')).sets.map(s => s.t), chips: document.querySelectorAll('#r-sets button[data-x]').length, w: c ? c.width : 0, ink, swell: document.querySelectorAll('#net path.w.swell').length, rough: !!window.rough, d3: !!(window.d3 && window.d3.forceSimulation) }; });
  check('SETS: every collection with its own shape; two touched are both added to the web and kept, each shown as a swell and a chip to take off', sets.t.includes('Rainbow Lorikeet') && sets.shapes.length === sets.t.length && new Set(sets.shapes).size > 1 && sel.sets.length === 2 && sel.chips === 2 && sel.swell >= 1, JSON.stringify({ t: sets.t.slice(0, 4), sel }));
  check('what prints or downloads is shown first: the web laid out by d3-force and drawn by hand with Rough.js', sel.w === 720 && sel.ink > 50 && sel.rough && sel.d3, JSON.stringify(sel));
  const wd = page.waitForEvent('download', { timeout: 15000 }).catch(() => null); await page.click('#r-dl'); const wf = await wd;
  /* the print is read back once the site has answered it */
  const RSP = page.waitForResponse(r => r.url().includes('/api/stories') && r.request().method() === 'POST', { timeout: 10000 }).catch(() => null);
  await fresh(page); await page.click('#r-pr'); await page.waitForFunction(() => /●/.test(document.querySelector('#r-pst').textContent) && !document.querySelector('#r-pst .wait'), null, { timeout: 10000 });
  await RSP;
  const wrec = (((await admin('stories?status=waiting')).stories) || []).find(x => x.kind === 'record' && /"web"/.test(x.body));
  check('⇩ downloads the web as a picture; ⎙ prints it on novel.global\'s printer', !!wf && /novel-global-web\.png$/.test(wf.suggestedFilename()) && !!wrec && wrec.dest === 'novelglobal', String(wf && wf.suggestedFilename()) + JSON.stringify(wrec || {}).slice(0, 120));
  await page.click('#r-sets button[data-x="0"]'); await sleep(300);
  check('× takes one set off and leaves the other', (await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).sets.length)) === 1);
  await tap(page, '#d-undo'); await sleep(300);
  check('↶ brings a set taken off back', (await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).sets.length)) === 2 && (await page.evaluate(() => document.querySelectorAll('#r-sets button[data-x]').length)) === 2);
  /* the path, a constellation of its own: hidden, and with no sets the map and the print are free of lines and the voice is quiet */
  await page.click('#r-pc'); await sleep(200);
  while (await page.$('#r-sets button[data-x]')) { await page.click('#r-sets button[data-x]'); await sleep(200); }
  await sleep(2500);
  const bare = await page.evaluate(() => ({ path: JSON.parse(localStorage.getItem('da.base.web')).path, lines: document.querySelectorAll('#net path.w').length, jelly: document.querySelectorAll('#net .jelly').length, pv: !!document.querySelector('#r-pv .empty'), voices: window.__base.drone().voices }));
  check('your path hides like any set: with none shown, the map and the print are free of lines and the web\'s voice falls quiet', bare.path === false && !bare.lines && !bare.jelly && bare.pv && bare.voices === 0, JSON.stringify(bare));
  await tap(page, '#r-path'); await sleep(400);
  check('and shows again', await page.evaluate(() => document.querySelectorAll('#net path.w.trail').length > 0 && !!document.querySelector('#r-pv canvas')));
  await page.click('#r-path-x'); await sleep(100);
  const asked = await page.evaluate(() => ({ sure: document.querySelector('#r-path-x').classList.contains('sure'), seq: JSON.parse(localStorage.getItem('da.base.web')).seq.length }));
  await page.click('#r-path-x'); await sleep(300);
  const cleared = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).seq.length);
  await page.click('.toast.undo'); await sleep(300);
  const back1 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.web')).seq.length);
  check('anything made is taken away only with a check (✓), and ↶ puts it back: your path cleared and restored', asked.sure && asked.seq > 0 && cleared === 0 && back1 === asked.seq, JSON.stringify({ asked, cleared, back1 }));
  await tap(page, '#r-way [data-w="help"]'); await sleep(500);
  const help = await page.evaluate(() => [...document.querySelectorAll('#r-body .list a')].map(a => a.getAttribute('href')));
  check('HELP has every number to call', help.includes('tel:000') && help.includes('tel:0384007300'), help.length + '');
  /* W.I.S.H.: a news page of strategies */
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#wish'); await page.waitForSelector('.wish-grid');
  const wl = await page.evaluate(() => ({ hero: (document.querySelector('.wish-grid .hero h3') || {}).textContent, rows: document.querySelectorAll('ol.hn li').length, meta: (document.querySelector('ol.hn .meta') || {}).textContent }));
  const tr = await page.evaluate(() => { const li = document.querySelector('.tree li:not(.root)'); const dp = li && li.querySelector('.dp'); return { rows: [...document.querySelectorAll('.tree li:not(.root)')].map(l => l.querySelector('i').textContent.replace(/[├└─ ]/g, '')), hidden: dp ? getComputedStyle(dp).display : '' }; });
  await page.hover('.tree li:not(.root)'); const shownDp = await page.evaluate(() => getComputedStyle(document.querySelector('.tree li:not(.root) .dp')).display);
  check('a thread as a small tree of what it touches (its life, what was near, …), the data behind each kept back until pointed at', tr.rows.includes('life') && tr.rows.includes('near') && tr.hidden === 'none' && shownDp === 'inline', JSON.stringify({ tr, shownDp }));
  await page.click('#w-edit'); await page.fill('#w-ed [data-l="1"]', 'Pets kept in while they learn to fly'); await page.click('#w-save'); await sleep(300);
  check('one\'s own W.I.S.H. can be changed and kept', (await page.evaluate(() => window.__base.notes().find(n => n.wishText && /fledgling/.test(n.say)).wishText[1])) === 'Pets kept in while they learn to fly');
  await page.click('#w-make'); await page.fill('#nw-life', 'Tawny Frogmouth'); await page.dispatchEvent('#nw-life', 'change'); await sleep(300);
  const nwOpts = await page.evaluate(() => document.querySelectorAll('#nw-lines select[data-o="1"] option').length);
  await page.fill('#nw-lines [data-l="0"]', 'Lights down along the creek'); await page.dispatchEvent('#nw-lines [data-l="0"]', 'input'); await page.click('#nw-ok'); await sleep(400);
  const nw = await page.evaluate(() => { const n = window.__base.notes()[0]; return { wish: n.wish, cn: n.cn, say: n.say, h: (document.querySelector('.wish-grid h2') || {}).textContent }; });
  check('a W.I.S.H. begun without a noticing: a life, its lines (with the lines that fit it), made into a thread of its own', nw.wish && nw.cn === 'Tawny Frogmouth' && nw.say === 'Lights down along the creek' && /Lights down/.test(nw.h) && nwOpts >= 2, JSON.stringify({ nw, nwOpts }));
  const wm = await page.evaluate(() => ({ cls: document.body.classList.contains('wishmap'), posters: document.querySelectorAll('#net .wishmap .poster').length, me: document.querySelectorAll('#net .wishmap .poster.me').length, q: !!document.querySelector('#w-q') }));
  check('beside W.I.S.H., the map shows only its posters, framed, the one open ringed with its constellation, and a search over the threads', wm.cls && wm.posters >= 1 && wm.me === 1 && wm.q, JSON.stringify(wm));
  await page.fill('#w-q', 'zzzz no such thing'); await sleep(300);
  const none = await page.evaluate(() => ({ posters: document.querySelectorAll('#net .wishmap .poster').length, empty: !!document.querySelector('#w-list .empty') }));
  await page.fill('#w-q', 'fledgling'); await sleep(300);
  const some = await page.evaluate(() => ({ posters: document.querySelectorAll('#net .wishmap .poster').length, rows: document.querySelectorAll('#w-list ol.hn li').length }));
  check('the search narrows the threads and the map together', none.posters === 0 && none.empty && some.posters >= 1 && some.rows >= 1, JSON.stringify({ none, some }));
  const pk2 = await page.evaluate(() => { const k = window.__base.hits().knots.find(h => h.wish); return k ? [k.x, k.y] : null; });
  if (pk2) { await page.mouse.click(pk2[0], pk2[1]); await sleep(400); }
  const h2now = await page.evaluate(() => (document.querySelector('.wish-grid h2') || {}).textContent || '');
  check('a poster touched on the map opens its thread beside it, nothing else', !!pk2 && /lorikeet fledgling/.test(h2now) && page.url().endsWith('#wish'), String(pk2) + page.url() + ' ' + h2now);
  check('W.I.S.H. is a ranked thread of strategies: the hero poster and its headline, then the list with points, place, age, replies and pips', /lorikeet fledgling/.test(wl.hero) && wl.rows >= 1 && /^▲ \d+ · Carlton · .* · 2 ✎ ●/.test(wl.meta), JSON.stringify(wl));
  await page.goto('https://oan.test/?base#shop'); await page.waitForSelector('#s-prn li:not(.empty)', { timeout: 8000 }).catch(() => {}); await sleep(800);
  const shop = await page.evaluate(() => ({ rec: [...document.querySelectorAll('#s-rec small')].map(s => s.textContent), prn: document.querySelectorAll('#s-prn li').length, build: !!document.querySelector('a[href="build-a-solar-printer.txt"]'), packs: !!document.querySelector('#pk-out'), add: [...document.querySelectorAll('#sheet a[href^="studio"]')].map(a => a.getAttribute('href') + '|' + !!a.querySelector('use[href="#g-crayon"]')).join(), tears: document.querySelectorAll('#sheet .eye .threads path').length, wipe: !!document.querySelector('#s-wipe'), prns: [...document.querySelectorAll('#s-prn li')].map(l => l.textContent), held: /HELD/.test(document.querySelector('#sheet').innerText) }));
  check('SHOP: one\'s posters with where each is as pips, novel.global\'s printer among every one paired, how to build one, packs, and no way into the old studio; the eye with four tears; a wipe key; never "held for a yes"', /^[●○]{3}$/.test(shop.rec[0]) && shop.prn >= 1 && shop.prns.some(p => /novel\.global|novelglobal/i.test(p)) && shop.build && shop.packs && shop.add === '' && shop.tears === 4 && shop.wipe && !shop.held, JSON.stringify(shop));
  /* the composer: an 80 mm piece of what was made */
  const heads = await page.evaluate(() => [...document.querySelectorAll('#sheet .lbl')].map(l => l.textContent));
  await page.click('#comp [data-add="web"]'); await sleep(900); await page.click('#comp [data-add="song"]'); await sleep(600);
  await page.click('#comp [data-add="text"]'); await page.fill('#c-text', 'what holds'); await sleep(900);
  await page.click('#comp [data-add="poster"]'); await page.click('#c-pick [data-p]'); await sleep(1200);
  const c1 = await page.evaluate(() => ({ blocks: JSON.parse(localStorage.getItem('da.base.comp')).blocks.map(b => b.k), w: (document.querySelector('#c-pv canvas') || {}).width, h: (document.querySelector('#c-pv canvas') || {}).height }));
  await page.click('#comp [data-b="0"]'); await page.click('#c-dn'); await page.click('#c-sz'); await sleep(400);
  const c2 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.comp')).blocks.map(b => b.k + b.size));
  await page.click('#c-undo'); await sleep(300); const c3 = await page.evaluate(() => JSON.parse(localStorage.getItem('da.base.comp')).blocks.map(b => b.k + b.size));
  check('PRINT composes an 80 mm piece from what was made (the web, the song as its score, words, a poster), each block moved, sized, undone; every group under a small head', c1.blocks.join() === 'web,song,text,poster' && c1.w === 512 && c1.h > 900 && c2.join() === 'song2,web3,text2,poster2' && c3.join() === 'song2,web2,text2,poster2' && heads.includes('COMPOSE · 80 MM') && heads.includes('ADD') && heads.includes('PIECE'), JSON.stringify({ c1, c2, c3, heads }));
  await page.click('#c-pr'); await page.waitForFunction(() => { const p = document.querySelector('#c-st .pips'); return p && p.title && p.title !== 'sending'; }, null, { timeout: 10000 });
  const pce = (((await admin('stories?status=waiting')).stories) || []).find(x => x.kind === 'record' && /"piece"/.test(x.body));
  check('the piece prints at novel.global, 80 mm', !!pce && pce.dest === 'novelglobal' && JSON.parse(pce.body).blocks.length === 4, JSON.stringify(pce || {}).slice(0, 160));
  await page.click('#c-show'); await page.waitForSelector('#sh-hero', { timeout: 10000 }); await sleep(800);
  const sh = await page.evaluate(() => ({ hash: location.hash, hero: (document.querySelector('#sh-hero') || {}).src || '', web: (document.querySelector('#sh-web') || {}).width || 0, pieces: document.querySelectorAll('.show-strip [data-sh]').length, blue: getComputedStyle(document.querySelector('#sheet')).backgroundColor }));
  check('★ sends it to the showcase: on blueprint paper, the piece as hero, the journey\'s web beside it, every piece kept below', sh.hash === '#showcase' && /^data:image\/jpeg/.test(sh.hero) && sh.web > 100 && sh.pieces === 1 && sh.blue === 'rgb(23, 69, 127)', JSON.stringify(sh).slice(0, 200));
  await page.click('#sheet .hd .x'); await sleep(500);
  check('back from the showcase is PRINT', page.url().endsWith('#print'));
  await page.click('#comp [data-b="0"]').catch(() => {});
  const n0 = await page.evaluate(() => window.__base.notes().length);
  await page.click('#s-rec [data-rm="0"]'); await sleep(100); const n1 = await page.evaluate(() => window.__base.notes().length);
  await page.click('#s-rec [data-rm="0"]'); await sleep(300); const n2 = await page.evaluate(() => window.__base.notes().length);
  await page.click('.toast.undo'); await sleep(300); const n3 = await page.evaluate(() => window.__base.notes().length);
  check('a poster in PRINT is deleted only on the second touch (✓), and ↶ brings it back', n1 === n0 && n2 === n0 - 1 && n3 === n0, JSON.stringify([n0, n1, n2, n3]));
  await page.click('#s-rec [data-i="0"]'); await page.waitForSelector('#p-slip canvas'); await page.click('#sheet .hd .x'); await sleep(400);
  check('a poster opened from PRINT closes back to PRINT, not to the start', await page.evaluate(() => !!document.querySelector('#s-rec') && document.body.classList.contains('away')));
  /* the studio is its own site now, the devices site for class: devices on, no bar back to the base over its words */
  { const sp = await ctx.newPage(); await sp.addInitScript(() => { try { localStorage.removeItem('da.devices.v2'); } catch (e) { /* fine */ } }); await sp.goto('https://oan.test/studio?from=base'); await sp.waitForFunction(() => window.__da && window.__da.S.mapReady, null, { timeout: 60000 }); await sleep(2000);
    const so = await sp.evaluate(() => ({ plain: document.documentElement.classList.contains('plain'), veil: !!document.querySelector('#jr-veil'), home: (document.querySelector('#to-base') || {}).getAttribute ? document.querySelector('#to-base').getAttribute('href') : null }));
    check('the studio stands apart: its devices on by default, no first visit from a link, and no bar back to the base', !so.plain && !so.veil && so.home === null, JSON.stringify(so)); await sp.close(); }
  /* the guide: grouped and minimised first */
  await page.goto('https://oan.test/?base#radio'); await tap(page, '#b-search'); await page.waitForSelector('.idx'); await page.waitForFunction(() => document.querySelectorAll('.idx details.sec').length >= 5, null, { timeout: 8000 });
  const idx = await page.evaluate(() => [...document.querySelectorAll('.idx details.sec')].map(d => d.querySelector('h3').firstChild.textContent + (d.open ? '+' : '')));
  check('the GUIDE: Now open, the rest minimised: If you find, Who to call, In season, Neighbours, What worked elsewhere', idx.join() === 'Now+,If you find,Who to call,In season · Oct,Neighbours,What worked elsewhere', JSON.stringify(idx));
  await page.evaluate(() => { document.querySelectorAll('.idx details.sec')[4].open = true; }); await page.click('.idx details.sub summary:has-text("Owls and frogmouths")'); await sleep(200); await page.click('.idx details.sub [data-sp="tawny-frogmouth"]'); await sleep(300);
  const life = await page.evaluate(() => ({ h: document.querySelector('#sheet h2').textContent, yr: document.querySelectorAll('#sheet table.yr td.f2').length, now: !!document.querySelector('#sheet table.yr td.m'), spec: document.querySelectorAll('#sheet dl.spec dt').length }));
  check('a neighbour in the guide: its status, where, what to watch for, its year as a data sheet', life.h === 'Tawny Frogmouth' && life.yr >= 5 && life.now && life.spec >= 3, JSON.stringify(life));
  await shot(page, 'b04b-guide.png');
  await page.click('#sheet .back'); await page.fill('#q', 'frogmouth'); await sleep(300);
  check('one field searches the guide', await page.evaluate(() => !!document.querySelector('#g-out [data-sp="tawny-frogmouth"]')));
  await page.fill('#q', 'lights'); await sleep(300);
  const cs = await page.evaluate(() => { const d = document.querySelector('#g-out details.case'); if (!d) return null; d.querySelector('summary').click(); return { open: d.open, fact: (d.querySelector('p') || {}).textContent || '', out: [...document.querySelectorAll('#g-out a[target=_blank]')].every(a => a.classList.contains('src')) }; });
  check('what worked elsewhere opens where it is: what was done, and its source last and small', !!cs && cs.open && cs.fact.length > 20 && cs.out, JSON.stringify(cs));
  /* the map: filled, every mark explains itself, a card in place */
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#radio'); await sleep(500); await tap(page, '#b-map');
  await page.waitForFunction(() => window.__base.hits().knots.length > 10, null, { timeout: 15000 }).catch(() => {}); await sleep(1500);
  const mh = await page.evaluate(() => { const h = window.__base.hits(); const kn = h.knots; const on = kn.find(x => x.x > 80 && x.x < innerWidth - 80 && x.y > 80 && x.y < innerHeight - 120 && !kn.some(o => o !== x && Math.hypot(o.x - x.x, o.y - x.y) < 18)); return { knots: kn.length, sticks: h.sticks.length, at: on ? [on.x, on.y] : null, home: getComputedStyle(document.querySelector('#home')).display }; });
  if (mh.at) await page.mouse.move(mh.at[0], mh.at[1]); await sleep(300);
  const tip = await page.evaluate(() => { const t = document.querySelector('#tip'); return t.hidden ? '' : t.textContent; });
  check('MAP is filled with what is about, and a knot says what it is when the pointer is over it', mh.knots > 10 && mh.home === 'none' && /\S+ · /.test(tip), JSON.stringify(mh) + tip);
  const box = await page.evaluate(() => { const o = document.querySelector('#oled'); const b1 = o.querySelector('.l1 b').textContent; o.click(); return { shown: getComputedStyle(o).display !== 'none', wrap: getComputedStyle(o.querySelector('.l2')).whiteSpace, crawl: getComputedStyle(o.querySelector('.l2 span')).animationName, b1, b2: o.querySelector('.l1 b').textContent, n: o.querySelector('.l1 i').textContent }; });
  check('on the map, the box at the foot: what is urgent and in season, whole and still, a touch for the next', box.shown && box.wrap === 'normal' && box.crawl === 'none' && box.b1 !== box.b2 && /^\d+\/\d+$/.test(box.n), JSON.stringify(box));
  const at2 = await page.evaluate(() => { const kn = window.__base.hits().knots; const on = kn.find(x => x.x > 80 && x.x < innerWidth - 80 && x.y > 80 && x.y < innerHeight - 120 && !kn.some(o => o !== x && Math.hypot(o.x - x.x, o.y - x.y) < 18)); return on ? [on.x, on.y] : null; });
  const u1 = page.url(); if (at2) await page.mouse.click(at2[0], at2[1]); await sleep(500);
  check('a knot touched opens its card in place, never another page', await page.evaluate(() => !document.querySelector('#peek').hidden) && page.url() === u1, page.url());
  await page.click('#pk-x');
  const before = await page.evaluate(() => window.__base.notes().length);
  await page.setInputFiles('#m-add', [{ name: 'creek.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }, { name: 'frog-call.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(2000) }]); await sleep(1200);
  const mp = await page.evaluate(() => ({ tiles: document.querySelectorAll('#tiles img').length, notes: window.__base.notes().length, call: window.__base.notes().some(n => n.call && n.audio) }));
  check('+ adds photographs and calls at once, a photograph where it was taken; the map goes to them and the first opens', mp.tiles > 3 && mp.notes === before + 2 && mp.call && await page.evaluate(() => !document.querySelector('#peek').hidden), JSON.stringify(mp));
  await page.context().grantPermissions(['geolocation']); await page.context().setGeolocation({ latitude: -37.8001, longitude: 144.9652 });
  await page.click('#pk-x').catch(() => {}); await page.click('#b-me'); await sleep(800);
  check('◎ finds where one is on the map and marks it', await page.evaluate(() => !!document.querySelector('#net .me-dot')));
  await page.click('#b-map'); await sleep(800);
  check('closing the map returns to the page it was opened from, not the start', page.url().endsWith('#radio') && await page.evaluate(() => !!document.querySelector('#deck')), page.url());
  await shot(page, 'b04c-map.png');
  /* the pixel board */
  await page.goto('https://oan.test/?base#pixel'); await page.waitForSelector('#pb-in', { state: 'attached' });
  await page.setInputFiles('#pb-in', { name: 'a.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await page.waitForSelector('#pb canvas', { timeout: 5000 });
  const px = await page.evaluate(() => { const c = document.querySelector('#pb canvas'); return { w: c.width, frames: document.querySelectorAll('#pb-f button').length }; });
  check('the pixel board turns a picture into wonky pixels', px.w > 100 && px.frames === 1, JSON.stringify(px));
  await page.click('#pb-c [data-v="128"]'); await sleep(300);
  const p128 = await page.evaluate(() => document.querySelector('#pb canvas').width);
  await page.click('#pb-icon'); await sleep(500);
  const ic1 = await page.evaluate(() => window.__base.icons().length);
  check('the pixel maker goes to 128 cells, and its art becomes an icon for posters', p128 >= 512 && ic1 === 1, JSON.stringify({ p128, ic1 }));
  const gd = page.waitForEvent('download', { timeout: 15000 }).catch(() => null); await page.click('#pb-gif'); const gf = await gd;
  check('its sprite saves moving, as a GIF (gifenc)', !!gf && /\.gif$/.test(gf.suggestedFilename()) && (await page.evaluate(() => window.__lastGif || 0)) > 200, String(gf && gf.suggestedFilename()));
  await page.click('#sheet .hd .x'); await sleep(600);
  check('closing the pixel maker goes back to PRINT, not the start', page.url().endsWith('#print') && await page.evaluate(() => !!document.querySelector('#s-rec') && !!document.querySelector('#s-ico [data-ic]')), page.url());
  const png1 = (await sharp({ create: { width: 8, height: 8, channels: 3, background: { r: 0, g: 0, b: 0 } } }).png().toBuffer()).toString('base64');
  await page.setInputFiles('#s-ico-in', { name: 'pack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ pack: 'novel.global/icons', name: 'test', icons: [{ src: 'data:image/png;base64,' + png1, t: 'dot' }] })) }); await sleep(800);
  check('an icon pack adds its icons to PRINT', (await page.evaluate(() => window.__base.icons().length)) === 2);
  await page.click('#s-ico [data-ic]'); await sleep(300); await page.click('#s-rec [data-i="0"]'); await page.waitForSelector('#p-ico [data-ic]'); await page.click('#p-ico [data-ic]'); await sleep(900);
  const iconOn = await page.evaluate(() => ({ icon: (window.__base.notes()[0].icon || '').slice(0, 10), on: document.querySelectorAll('#p-ico button.on').length }));
  check('on the design stage an icon goes on the poster, stamped in its art, and stands for it on the map', iconOn.icon === 'data:image' && iconOn.on === 1, JSON.stringify(iconOn));
  await page.click('#sheet .hd .x'); await sleep(400);
  const ex = await page.evaluate(async b64 => { await new Promise(r => { const s = document.createElement('script'); s.src = 'vendor/exifr.js'; s.onload = r; s.onerror = r; document.head.appendChild(s); }); const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0)); const o = await window.exifr.parse(bin.buffer, { gps: true }); return o ? [o.latitude, o.longitude] : null; }, (await exifJPEG()).toString('base64'));
  check('exifr reads where a photograph was taken when the small reader cannot (HEIC and others)', !!ex && Math.abs(ex[0] + 37.806) < 0.01 && Math.abs(ex[1] - 144.971) < 0.01, JSON.stringify(ex));
  await page.goto('https://oan.test/?base#print'); await page.waitForSelector('#s-wipe'); await page.click('#s-wipe'); await sleep(200);
  const w1 = await page.evaluate(() => ({ sure: document.querySelector('#s-wipe').classList.contains('sure'), notes: window.__base.notes().length }));
  await Promise.all([page.waitForNavigation({ timeout: 10000 }).catch(() => null), page.click('#s-wipe')]); await sleep(1200);
  const w2 = await page.evaluate(() => ({ keys: Object.keys(localStorage).filter(k => /^da\.base\./.test(k) && k !== 'da.base.theme'), hash: location.hash, start: !!document.querySelector('html.hm-on #hm') || (document.querySelector('#aura') ? !document.querySelector('#aura').hidden : getComputedStyle(document.querySelector('#home')).display !== 'none') }));
  check('wipe asks first (✓), then everything this device made is gone and the start returns', w1.sure && w1.notes > 0 && !w2.keys.filter(k => !/da\.base\.(packs|song|web)$/.test(k)).length && !w2.hash && w2.start, JSON.stringify({ w1, w2 }));
  /* a radio song's link opens in the aura, in the radio's window, the song tuned in */
  await page.goto('https://oan.test/#mix=-37.7712,144.9601,750,121000010128'); await page.waitForFunction(() => /#mix=-37\.7712/.test((document.querySelector('.au-win iframe') || {}).src || ''), null, { timeout: 8000 }).catch(() => {});
  const mxl = await page.evaluate(() => ({ url: location.pathname + location.hash, src: (document.querySelector('.au-win iframe') || {}).src || '', open: !!document.querySelector('.au-win:not([hidden])') }));
  check('a link the studio made (#mix=…) opens in the radio\'s window on novel.global, not the bare studio', mxl.url === '/' && /\/studio\?from=aura.*#mix=-37\.7712/.test(mxl.src) && mxl.open, JSON.stringify(mxl));
  /* the booth: a printer's own page, reached by the QR sticker kept with SHOP's downloads */
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#shop'); await page.waitForSelector('#s-qr');
  const dq = page.waitForEvent('download', { timeout: 10000 }).catch(() => null); await page.click('#s-qr'); const qf = await dq;
  const qrTo = qf ? await (async () => { const { data, info } = await sharp(await qf.path()).flatten({ background: '#ffffff' }).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); const q = jsQR(new Uint8ClampedArray(data), info.width, info.height); return q ? q.data : null; })() : null;
  check('SHOP keeps the booth\'s QR sticker with the other downloads, and it reads as the booth\'s page', qrTo === 'https://oan.test/#booth', String(qrTo));
  await page.evaluate(() => { window.__said = []; const f = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function (t) { window.__said.push(String(t)); return f.apply(this, arguments); }; });
  await fresh(page); await page.evaluate(() => localStorage.setItem('da.base.printer', JSON.stringify('novelglobal'))); const sent = page.waitForResponse(r => /\/api\/stories$/.test(r.url()) && r.request().method() === 'POST', { timeout: 10000 }).catch(() => null); await page.click('#s-poster'); await page.waitForFunction(() => /●/.test(document.querySelector('#s-pst').textContent) && !document.querySelector('#s-pst .wait'), null, { timeout: 10000 }); await sent;
  const pw = (((await admin('stories?status=waiting')).stories) || []).find(x => x.kind === 'record' && /"poster"/.test(x.body));
  const pc0 = await page.evaluate(async () => { const c = await window.__base.poster('novelglobal', 512); return { url: c.toDataURL('image/png'), w: c.width, said: [...new Set(window.__said)] }; });
  const onPoster = await qrIn(pc0.url);
  check('SHOP prints the poster on the 80 mm printer: PRINT FREE in big ASCII letters on two lines, its only words beside novel.global, its code drawn in terminal cells and still read by a camera', !!pw && pw.dest === 'novelglobal' && pc0.w === 512 && pc0.said.includes('| _ \\| _ \\|_ _|| \\| ||_   _|') && pc0.said.includes('|_|  |_|_\\|___||___|') && !pc0.said.some(t => /PRINT|FREE/.test(t)) && onPoster === 'https://oan.test/#booth', JSON.stringify({ said: pc0.said.slice(0, 12), onPoster, dest: pw && pw.dest }));
  await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#booth'); await page.waitForSelector('#booth .eye');
  const b0 = await page.evaluate(() => ({ keys: [...document.querySelectorAll('#booth label, #booth button, #booth a')].map(k => k.textContent.trim()), cams: [...document.querySelectorAll('#booth input[type=file]')].map(i => i.hasAttribute('capture')), shown: [...document.body.children].filter(e => !/^(SVG|svg|SCRIPT)$/.test(e.tagName) && getComputedStyle(e).display !== 'none').map(e => e.id || e.tagName) }));
  await shot(page, 'b06-booth.png');
  check('the booth: the jellyfish (its eye) floating in its water, the one thing to touch for a photo (a phone offers its camera or its photos); no mark, nothing else of the site shows', b0.keys.length === 1 && b0.cams.join() === 'false' && b0.shown.join() === 'booth', JSON.stringify(b0));
  await page.setInputFiles('#booth input:not([capture])', { name: 'me.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() });
  await page.waitForFunction(() => { const c = document.querySelector('#bt-pv canvas'); if (!c || c.width !== 512) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, Math.round(c.height * 0.6)).data; const lv = new Set(); for (let i = 0; i < d.length; i += 4) lv.add(d[i]); return lv.size > 2; }, null, { timeout: 15000 });
  const ed = await page.evaluate(() => { const c = document.querySelector('#bt-pv canvas'), d = c.getContext('2d').getImageData(0, 0, c.width, Math.round(c.height * 0.6)).data; let mid = 0, ink = 0; const lv = new Set(); for (let i = 0; i < d.length; i += 4) { if (d[i] % 17 || d[i] !== d[i + 1] || d[i] !== d[i + 2]) mid++; lv.add(d[i]); if (d[i] < 255) ink++; } return { w: c.width, mid, lv: lv.size, ink: +(ink / (d.length / 4)).toFixed(2), keys: [...document.querySelectorAll('#booth button')].map(b => b.textContent), go: (document.querySelector('#bt-go') || {}).textContent, dl: !!document.querySelector('#bt-dl'), st: !!document.querySelector('#bt-st') && getComputedStyle(document.querySelector('#bt-st')).display !== 'none', win: !!document.querySelector('#bt-w') }; });
  check('then the whole receipt as it will print, every dot one of the printer’s 16 greys at its 512 dots (GREY 16, the photo default), all on one screen: the words, the stamps, one print key; no colour save before printing', ed.w === 512 && ed.mid === 0 && ed.lv > 2 && ed.lv <= 16 && ed.ink > 0.1 && ed.ink < 0.97 && ed.keys.includes('<3') && ed.go === 'print' && !ed.dl && ed.st && ed.win, JSON.stringify(ed));
  await page.fill('#bt-w', 'hello from carlton'); await sleep(300);
  await page.click('#bt-st [data-k="1"]'); const bx = await page.locator('#bt-pv canvas').boundingBox(); await page.mouse.click(bx.x + bx.width * 0.3, bx.y + bx.height * 0.3); await sleep(400);
  await shot(page, 'b06b-booth-edit.png'); await fresh(page); await page.click('#bt-go');
  await page.waitForSelector('#bt-again', { timeout: 10000, state: 'attached' }); await page.waitForFunction(() => /●/.test(document.querySelector('#bt-pip').textContent) && document.querySelector('.pv.slip canvas'), null, { timeout: 10000 });
  const out = await page.evaluate(() => ({ url: document.querySelector('.pv.slip canvas').toDataURL('image/png'), w: document.querySelector('.pv.slip canvas').width, keys: [...document.querySelectorAll('#bt-on > *')].map(k => k.textContent.trim() + '>' + (k.getAttribute('href') || '')), st: window.__base.notes()[0].st }));
  const hid = await page.evaluate(() => document.querySelector('#bt-again').hidden);
  const bw = (((await admin('stories?status=waiting')).stories) || []).find(x => x.kind === 'record' && /"booth"/.test(x.body));
  const bb = bw ? JSON.parse(bw.body) : {};
  const onSlip = await qrIn(out.url);
  check('⎙ prints it: sent to the printer with its colour photograph for the gallery, its words, and the receipt\'s small code opens its page on the site', !!bw && bw.photo && bw.dest === 'novelglobal' && bb.type === 'booth' && bb.text === 'hello from carlton' && out.w === 512 && onSlip === null, JSON.stringify({ bb, onSlip, code: bw && bw.code }));
  await sleep(600); await shot(page, 'b06c-booth-sent.png');
  check('once sent, the paper fed out with no code on the screen; the full colour to save only now, and again (hidden for the ten minutes until this phone can print again)', out.keys.join() === '↓ colour>,↺>' && hid, JSON.stringify(out.keys) + hid);
  /* then the pass: the phone's three characters as a card to keep, and novel.global */
  await page.waitForSelector('#booth .kept', { timeout: 8000 }); await sleep(400); await shot(page, 'b06d-booth-pass.png');
  const pass = await page.evaluate(() => ({ card: !!document.querySelector('#booth .kept'), me: localStorage.getItem('da.who'), site: !!document.querySelector('#booth #bt-ng'), shown: document.querySelector('#booth').textContent }));
  check('then the print is the pass: the phone has its three characters, never shown on the screen, and the mark goes back to novel.global', pass.card && pass.site && /^"?[A-HJ-NP-Z2-9]{3}"?$/.test(pass.me) && !pass.shown.includes(JSON.parse(pass.me)), JSON.stringify(pass));
  await page.waitForSelector('#booth #bt-ng:not([hidden])', { timeout: 8000 }); await Promise.all([page.waitForNavigation({ timeout: 8000 }).catch(() => {}), page.evaluate(() => document.querySelector('#booth #bt-ng').click())]);
  await page.waitForFunction(() => !document.body.classList.contains('booth') && window.__base, null, { timeout: 8000 });
  check('novel.global opens the full site, and the booth photograph is kept as one\'s own, out of the W.I.S.H. thread', await page.evaluate(() => window.__base.notes()[0].booth === true && !location.hash));
  const wait = await page.evaluate(() => (+localStorage.getItem('da.booth.next')) - Date.now());
  await page.goto('https://oan.test/?base#booth'); await page.waitForSelector('#booth .eye'); await sleep(300);
  const locked = await page.evaluate(() => document.querySelectorAll('#booth .eye input').length);
  check('the next print from this phone is ten minutes on, through a reload; the booth stays open meanwhile (print counts down, save works)', wait > 590e3 && wait < 601e3 && locked === 1, JSON.stringify({ wait, locked }));
  await page.evaluate(() => localStorage.setItem('da.booth.next', '0'));
  await ctx.close();
  /* on a phone: nothing wider than the screen */
  const pc = await newCtx({ viewport: { width: 375, height: 740 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wire(pc); const pp = await pc.newPage(); watch(pp, 'base-phone');
  await pp.goto('https://oan.test/?base'); await sleep(1500); await shot(pp, 'b05-phone.png');
  await pp.goto('https://oan.test/?base'); await pp.goto('https://oan.test/?base#print'); await pp.waitForSelector('#sheet .eye .shot', { state: 'attached' });
  await pp.setInputFiles('#sheet .eye .shot', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await pp.waitForSelector('#n-next'); await pp.fill('#n-say', 'lorikeet fledgling'); await sleep(700); await shot(pp, 'b07-phone-notice.png');
  await pp.click('#n-next'); await pp.waitForSelector('#p-slip canvas'); await sleep(500); await shot(pp, 'b08-phone-s.png');
  await pp.goto('https://oan.test/?base'); await pp.goto('https://oan.test/?base#radio'); await pp.waitForSelector('#sheet .grip'); await sleep(600);
  const g = await pp.locator('#sheet .grip').boundingBox(), hA = await pp.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().height);
  await pp.mouse.move(g.x + g.width / 2, g.y + 8); await pp.mouse.down(); await pp.mouse.move(g.x + g.width / 2, g.y + 260, { steps: 8 }); await pp.mouse.up(); await sleep(300);
  const hB = await pp.evaluate(() => document.querySelector('#sheet').getBoundingClientRect().height);
  check('on a phone RADIO slides down on a rail to show the map, and settles', hB < hA - 120, JSON.stringify({ hA, hB }));
  await pp.goto('https://oan.test/?base'); await pp.goto('https://oan.test/?base#print'); await pp.waitForSelector('#sheet .eye .shot', { state: 'attached' });
  await pp.setInputFiles('#sheet .eye .shot', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await pp.waitForSelector('#n-next'); await pp.click('#n-next'); await pp.waitForSelector('#p-slip canvas'); await sleep(500);
  const still = await pp.evaluate(() => ({ vp: document.querySelector('meta[name=viewport]').content, ta: getComputedStyle(document.documentElement).touchAction, fields: [...document.querySelectorAll('#sheet textarea, #sheet input, #sheet select')].filter(e => e.offsetParent).map(e => getComputedStyle(e).fontSize) }));
  check('on a phone: no zoom on a double tap, none when a field is touched, and a pinch still zooms', !/maximum-scale|user-scalable/.test(still.vp) && still.ta === 'manipulation' && still.fields.length && still.fields.every(f => parseFloat(f) >= 16), JSON.stringify(still));
  const wide = await pp.evaluate(() => Math.max(document.documentElement.scrollWidth, document.querySelector('#sheet').scrollWidth));
  check('on a phone the base fits the screen', wide <= 375, String(wide));
  await pc.close();
} catch (e) { results.push(`FAIL  section base: ${e.message.split('\n')[0]} — after: ${(results[results.length - 1] || '').slice(6, 90)} @${((e.stack || '').match(/run\.mjs:(\d+)/) || [])[1]}`); }

// ───────── bench: a ghost built want by want, from the tray; a wrong join dull and dashed with its reason; power as ENOUGH or SHORT, and a day (ONLY=bench) ─────────
if (run('bench')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await wire(ctx, { plain: true }); await ctx.addInitScript(() => { try { if (!sessionStorage.getItem('bn')) { sessionStorage.setItem('bn', '1'); localStorage.setItem('da.ghost.build', JSON.stringify({ pi: 'Pi 3 A+', printers: 'TM-T88V', power: ['Solar'] })); localStorage.removeItem('da.ghost.seeded'); } } catch (e) { /* private */ } });
  await admin('settings', { meshOn: true });   /* the radio parts below are there only with the mesh on */
  const page = await ctx.newPage(); watch(page, 'bench'); await page.goto('https://oan.test/archipelagos.html');
  const made = await page.evaluate(async () => { const r = await fetch('/api/ghost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Bench Bb' }) }), j = await r.json(); if (j.key) { localStorage.setItem('da.hm.key', JSON.stringify(j.key)); localStorage.setItem('da.twin.born', JSON.stringify(j.id)); } return { s: r.status, id: j.id }; });
  const pl = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s); q('[data-go="hardware"]').click(); await z(200);
    const pr = [...document.querySelectorAll('.plate')].map(p => p.dataset.pn), tested = [...document.querySelectorAll('.plate .t')].map(t => t.closest('.plate').dataset.pn);
    q('[data-tab="power"]').click(); await z(100); return { pr, tested, power: [...document.querySelectorAll('.plate')].map(p => p.dataset.pn), drawn: document.querySelectorAll('.plate .pic svg').length }; });
  check('ISLAND ARCHIPELAGOS plates are the bench\'s parts (spec/parts): printers with the tested TM-T88V first and marked, the power tab the whole solar kit, each drawn',
    pl.pr[0] === 'tm-t88v' && pl.pr.includes('printer-58') && pl.tested.join() === 'tm-t88v' && pl.power.join() === 'ps-180,wall-strip,solar-100w,lifepo4-50ah,power-bank,mppt-10a,boost-24v,buck-5v' && pl.drawn === 8, JSON.stringify(pl));
  await page.goto('https://oan.test/twin#bench'); await page.waitForSelector('#bnd:not([hidden]) .bench .pt'); await sleep(900);
  const b0 = await page.evaluate(() => ({ open: !document.querySelector('#bnd').hidden, nw: document.querySelector('#nw').textContent, rite: [...document.querySelectorAll('#rite .st')].map(g => g.classList.contains('lit') ? 'L' : g.classList.contains('now') ? 'N' : '-').join(''), pwHidden: document.querySelector('#bnp').hidden,
    wantPorts: [...document.querySelectorAll('.bench .po.want')].map(e => e.getAttribute('aria-label')).sort().join(), panels: [...document.querySelectorAll('#twin > details')].map(d => d.id).join(), testHidden: document.querySelector('#test').hidden, parts: [...document.querySelectorAll('.bench .pt text.md')].map(t => t.textContent), jobs: [...document.querySelectorAll('.bench .pt text.jb')].map(t => t.textContent).sort().join(), word: document.querySelector('#bnp').textContent, why: document.querySelector('#bnp').title,
    born: (() => { const sl = document.querySelector('#roll .slip'), cv = sl && sl.querySelector('canvas, img'); return { label: sl && sl.getAttribute('aria-label'), h: cv ? cv.height : 0, kept: (JSON.parse(localStorage.getItem('da.twin.roll') || '[]')[0] || {}).cap || '', left: localStorage.getItem('da.twin.born') }; })(),
    ghost: (document.querySelector('.bench .gh') || { getAttribute: () => '' }).getAttribute('aria-label'), menus: document.querySelectorAll('#bnk, [data-kind]').length, tray: document.querySelector('#bnl').hidden, fl: document.querySelector('#fl').hidden }));
  b0.born.qr = await page.evaluate(() => { const c = document.querySelector('#roll .slip canvas'); return !!c && c.dataset.tick === '1'; }); await sleep(2600);   // the paper fed, the page back on the bench
  check('bench: a ghost opened from START prints its birth slip first (its name, GHOST, the key; its code painted over with a tick, done, not a link), kept on the roll, once; then lands on its bench with the tray\'s printer, Pi and solar; five stages with PARTS now; the dock says what it wants first in plain words (the cable from the brain to the printer, its two ends glowing); power kept out of it until POWER; the rest behind one MORE',
    made.s === 201 && b0.open && b0.parts.slice().sort().join() === 'PI 3 A+,SOLAR,TM-T88V' && b0.jobs === 'BRAIN,PRINTER,SUN' && !b0.ghost && b0.nw === 'CABLE BRAIN TO PRINTER' && b0.wantPorts === 'Pi 3 A+ USB,TM-T88V USB' && b0.rite === 'N----'
    && b0.born.label === 'BENCH BB · ghost' && b0.born.qr && b0.born.h > 500 && /^BENCH BB/.test(b0.born.kept) && b0.born.left === '""' && !b0.menus && b0.tray && b0.fl && b0.pwHidden && b0.word === 'SHORT' && b0.why === 'TM-T88V, Pi 3 A+ have no power in' && b0.panels === 'xd' && b0.testHidden, JSON.stringify({ made, b0 }));
  /* on a phone nothing hovers: the word that says more is tapped; a port chosen marks the ports a cable would fit */
  const u0 = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s);
    q('.bench [data-port][aria-label="Pi 3 A+ USB"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); await z(50);
    const fit = [...document.querySelectorAll('.bench .po.fit')].map(e => e.getAttribute('aria-label')), hint = q('#bnsay').textContent; q('#bnp').click(); await z(50);
    const r = { fit, hint, why: q('#bnw').textContent, ring: q('.bench [data-port] .ph').getAttribute('r') };
    q('.bench [data-port][aria-label="Pi 3 A+ USB"]').dispatchEvent(new MouseEvent('click', { bubbles: true })); q('#bnp').click(); await z(50); r.after = q('#bnw').textContent; return r; });
  check('bench: a chosen port marks only the ports a cable fits, and the dock says to tap its other end; the power word tapped gives its reason; each port a ring big enough to tap',
    u0.fit.join() === 'TM-T88V USB' && u0.hint === 'NOW ITS OTHER END' && u0.why === 'TM-T88V, Pi 3 A+ have no power in' && +u0.ring >= 12 && u0.after === '', JSON.stringify(u0));
  const tap = async sel => { await page.locator(sel).first().evaluate(e => e.scrollIntoView({ block: 'center' })); await page.locator(sel).first().click(); await sleep(60); };
  const port = lab => `.bench [data-port][aria-label="${lab}"]`;
  await tap(port('Solar PV')); await tap(port('TM-T88V 24 V'));
  const bad = await page.evaluate(() => ({ say: document.querySelector('#nw').textContent, red: document.querySelector('#nw').classList.contains('bad'), why: document.querySelector('#bnw').textContent, fb: document.querySelector('#bnsay').textContent, cables: document.querySelectorAll('.bench .cb').length, sel: [...document.querySelectorAll('.bench .po.sel')].map(e => e.getAttribute('aria-label')).join(), quiet: document.querySelectorAll('.bench .po.no').length, fit: document.querySelectorAll('.bench .po.fit').length }));
  check('bench: a cable that cannot fit is never made: no cable drawn, no WRONG CABLE; why is said under the dock, the first end stays chosen, the ports it cannot reach go quiet', bad.say === 'CABLE BRAIN TO PRINTER' && !bad.red && bad.cables === 0 && /No cable from MC4 to round power plug/.test(bad.why) && bad.fb === '× NO FIT' && bad.sel === 'Solar PV' && bad.quiet > 3, JSON.stringify(bad));
  await tap(port('Solar PV')); await sleep(60);
  /* the build, followed: each time, whatever the island wants (a ghost tapped for the parts that fit, or the two breathing ports joined), until it has all it needs.
     The first cable is pulled by hand from one port to the other */
  /* FLASH: the imager mimicked on the bench's Pi and SD, the latest release as the real Imager lists it; the Wi-Fi never leaves the screen */
  await page.route('**/api/os', r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ os: { version: 'v1.1.1', download: 612317232, size: 3112173568, sha: '7d99383403ba', devices: ['pi3-64bit', 'pi4-64bit', 'pi5-64bit'] } }) }));
  const posts = []; page.on('request', r => { if (r.url().endsWith('/api/twin') && r.method() === 'POST') posts.push(r.postData() || ''); });
  let fl0 = null, fl = null; const doFlash = async () => { fl0 = await page.evaluate(() => ({ open: !document.querySelector('#fl').hidden, nw: document.querySelector('#nw').textContent, rite: [...document.querySelectorAll('#rite .st')].map(g => g.classList.contains('lit') ? 'L' : g.classList.contains('now') ? 'N' : '-').join('') })); await page.locator('.bench .pt.want.flash .bk').first().dispatchEvent('click'); await sleep(60);
  fl = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), c = s => q(s).click(), o = {}; let asked = 0; window.confirm = () => { asked++; return true; };
    o.open = !q('#fl').hidden; o.fromLoose = !document.querySelector('.bench .cb:not(.bad)') || ![...document.querySelectorAll('.bench .cb title')].some(t => /SD/.test(t.textContent)); await z(400);
    o.picks = [...document.querySelectorAll('#fls [data-pick] i')].map(i => i.textContent).join(); o.os = q('[data-pick=os] b').textContent; o.sd = q('[data-pick=sd] b').textContent; o.writes = document.querySelectorAll('#fl [data-write]').length;
    q('#flf [name=ssid]').value = 'reefnet'; q('#flf [name=pw]').value = 'secret12'; c('[data-write]'); await z(400); o.mid = q('#flsay').textContent; o.fill = q('#sdf') ? +q('#sdf').getAttribute('height') : 0; o.formGone = q('#flf').hidden;
    c('[data-skip]'); await z(400); o.end = q('#flp').textContent; o.say = q('#bnsay').textContent; o.fv = q('.bench .fv') ? q('.bench .fv').lastChild.textContent : ''; o.tag = (q('#roll .slip') || { getAttribute: () => '' }).getAttribute('aria-label'); o.asked = asked;
    await z(2000); o.after = { open: !q('#fl').hidden, nw: q('#nw').textContent }; return o; }); };
  const wants = [], trays = []; let dragged = false;
  for (let i = 0; i < 24; i++) {
    if (!fl && await page.evaluate(() => !!document.querySelector('.bench .pt.want.flash'))) { wants.push('F'); await doFlash(); await sleep(300); continue; }
    const w = await page.evaluate(() => { const g = document.querySelector('.bench .gh'); if (g) return { g: g.getAttribute('aria-label').replace('Wanted here: ', '') }; const p = [...document.querySelectorAll('.bench .po.want')].map(e => e.getAttribute('aria-label')); return p.length === 2 && document.querySelector('.bench .cbg') ? { p } : null; });
    if (!w) break;
    if (w.g) { wants.push(w.g); await tap('.bench .gh'); const ids = await page.evaluate(() => [...document.querySelectorAll('#bnl [data-part]')].map(b => b.dataset.part)); trays.push(ids.join('/')); await tap(`#bnl [data-part="${ids.includes('sd-32') ? 'sd-32' : ids[0]}"]`); continue; }
    wants.push('J');
    if (!dragged) { await page.locator(port(w.p[0])).scrollIntoViewIfNeeded(); await sleep(200); const at = async lab => { const b = await page.locator(port(lab) + ' circle:not(.ph)').boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, A = await at(w.p[0]), B = await at(w.p[1]);
      await page.mouse.move(A[0], A[1]); await page.mouse.down(); await page.mouse.move(A[0] + 6, A[1] + 12, { steps: 3 }); await page.mouse.move(B[0], B[1], { steps: 10 }); await page.mouse.up(); await sleep(120); dragged = w.p.join('→'); }
    else { await tap(port(w.p[0])); await tap(port(w.p[1])); } }
  await sleep(900);
  const b1 = await page.evaluate(async () => ({ cables: document.querySelectorAll('.bench .cb').length, bad: document.querySelectorAll('.bench .cb.bad').length, word: document.querySelector('#bnp').textContent, why: document.querySelector('#bnp').title, nw: document.querySelector('#nw').textContent, act: [...document.querySelectorAll('#na [data-act]')].map(b => b.dataset.act).join(), dayShut: document.querySelector('#bnday').hasAttribute('hidden'), off: document.querySelectorAll('.bench .pt.off').length, wide: document.documentElement.scrollWidth <= innerWidth,
    on: document.querySelectorAll('.bench .cb.pwr.on').length, dat: document.querySelectorAll('.bench .cb.dat').length, next: [...document.querySelectorAll('.bench .pt.want')].map(g => g.getAttribute('class') + ':' + g.querySelector('title').textContent.split(' · ')[0]).join(),
    day: await (async () => { document.querySelector('#bnp').click(); await new Promise(r => setTimeout(r, 60)); const d = document.querySelector('#bnday'); return d && !d.hasAttribute('hidden') && d.getBoundingClientRect().height > 20 ? [d.querySelectorAll('.sun').length, d.querySelectorAll('.lv').length, d.querySelectorAll('.nt').length, d.querySelector('title').textContent].join('|') : ''; })().finally(() => document.querySelector('#bnp').click()),
    rows: ['Solar', 'Charger', 'Boost', 'Pi 3 A+', 'TM-T88V'].map(n => { const g = [...document.querySelectorAll('.bench .pt')].find(g => g.querySelector('title').textContent.split(' · ')[0] === n); return g ? +g.querySelector('.bk').getAttribute('y') : -1; }) }));
  await shot(page, "bench-built.png");
  await page.reload(); await page.waitForSelector('#bnd:not([hidden]) .bench .pt'); await sleep(600);
  const b2 = await page.evaluate(() => ({ cables: document.querySelectorAll('.bench .cb').length, word: document.querySelector('#bnp').textContent, n: document.querySelectorAll('.bench .pt').length }));
  check('bench: followed want by want, the island asks for the cable from its brain to the printer, then its SD, then to write it (as in a computer, before it goes in the Pi) and put it in, then power backwards from what is cold (24 V for the printer, so the boost; 5 V for the Pi, so the buck; then the charger they hang from, the sun into it, a battery for the night), its own parts before the wall; the first cable pulled by hand',
    wants.join() === 'J,sd,F,J,converter,J,converter,J,charger,J,J,J,battery,J' && /sd-32/.test(trays[0]) && /^boost-24v\/.*ps-180$/.test(trays[1]) && /^buck-5v/.test(trays[2]) && /^mppt-10a/.test(trays[3]) && /lifepo4-50ah/.test(trays[4]) && /^(TM-T88V USB→Pi 3 A\+ USB|Pi 3 A\+ USB→TM-T88V USB)$/.test(dragged), JSON.stringify({ wants, trays, dragged }));
  check('bench: built, a Pi, an SD, a TM-T88V and solar (charger, battery, boost, buck) read ENOUGH, the sums in its hover; it reads top to bottom from the sun to the paper, power running along its cables; the day drawn (the sun, the battery, never asleep); what it wants now is to start; kept with the ghost through a reload; nothing runs off the phone',
    b1.cables === 8 && !b1.bad && !b1.off && b1.word === 'ENOUGH' && /Uses 113 Wh a day · the sun gives 338 Wh \(4\.5 h\) · the battery holds 576 Wh, 123 h with no sun/.test(b1.why) && b1.nw === 'SWITCH ON' && b1.act === 'on' && b1.dayShut && b1.wide && b1.on === 6 && b1.dat === 2 && b1.rows.every((y, i) => y >= 0 && (!i || y > b1.rows[i - 1]))
    && b1.next === 'pt l2 want boot:Pi 3 A+' && b1.day === '1|1|0|Awake all day and night' && b2.cables === 8 && b2.word === 'ENOUGH' && b2.n === 8,
    JSON.stringify({ b1, b2 }));
  await sleep(900); const bk = await page.evaluate(async () => (await (await fetch('/api/twin', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) } })).json()).bench);
  check('bench: at SD the imager opens by itself on one screen: DEVICE, OS (the latest release) and STORAGE already chosen, the settings, one WRITE (a fresh card is not asked twice); the card fills as it is written, then is checked; WRITTEN, and the dock moves on to putting the card in; the SD reads its version, the settings print on the twin, and the Wi-Fi is never sent',
    fl0.open && fl0.nw === 'WRITE THE CARD' && fl0.rite === 'LN---' && fl.picks === 'DEVICE,OS,STORAGE' && fl.os === 'ISLAND OS v1.1.1' && fl.sd === 'SD 32 GB' && fl.writes === 1 && !fl.asked && fl.formGone && /^WRITING \d+% · .* · 20 MB\/S$/.test(fl.mid) && /^WRITTEN · v1\.1\.1/.test(fl.end) && fl.say === '✓ WRITTEN'
    && fl.fill > 0 && fl.fv === 'v1.1.1' && /^Island OS v1\.1\.1/.test(fl.tag) && fl.fromLoose && fl.open && !fl.after.open && fl.after.nw === 'CARD INTO THE BRAIN' && JSON.stringify(bk.f) === '[["p4","v1.1.1","bench-bb"]]' && posts.length > 0 && !posts.some(p => /reefnet|secret12/.test(p)), JSON.stringify({ fl0, fl, f: bk.f, posts: posts.length }));
  /* written, the Pi waits to start: a touch powers it on, its log runs (a tap skips), its test strip and setup slip print; then its Wi-Fi, then its pair code. The rite lights as it goes */
  const rite = () => page.evaluate(() => [...document.querySelectorAll('#rite .st')].map(g => g.classList.contains('lit') ? 'L' : g.classList.contains('now') ? 'N' : '-').join(''));
  const nxt = () => page.evaluate(() => [...document.querySelectorAll('.bench .pt.want')].map(g => g.getAttribute('class')).join());
  const rt0 = await rite(), n0 = await nxt();
  await tap('.bench .pt.want.boot .bk'); await sleep(350);
  const bt0 = await page.evaluate(() => ({ log: !document.querySelector('#bnlog').hidden, nw: document.querySelector('#nw').textContent, run: document.querySelectorAll('.bench .la.run').length, red: document.querySelectorAll('.bench .leds .lp').length, want: document.querySelectorAll('.bench .pt.want').length }));
  const skip = async () => { await page.locator('#bnlog').click(); await sleep(1800); };
  await skip();
  const logOf = () => page.evaluate(() => ({ lines: [...document.querySelectorAll('#bnlog li')].map(l => l.textContent), tags: [...document.querySelectorAll('#roll .slip')].map(t => t.getAttribute('aria-label')).join('|'), top: Math.round(document.querySelector('.stage').getBoundingClientRect().top), wide: document.documentElement.scrollWidth <= innerWidth }));
  const bt1 = await logOf(), n1 = await nxt();
  await tap('#na [data-act=wifi]'); await sleep(300); await skip();
  const bt2 = await logOf(), n2 = await nxt(); await sleep(4500); const back = await page.evaluate(() => { const r = document.querySelector('.bench .pt.want').getBoundingClientRect(); return [Math.round(r.top), Math.round(r.bottom), innerHeight]; });
  const pc = await page.evaluate(() => ({ v: (/^APPROVE (\S+)$/.exec(document.querySelector('#nw').textContent) || [])[1], act: [...document.querySelectorAll('#na [data-act]')].map(b => b.dataset.act).join() }));
  await tap('#na [data-act=pair]'); await sleep(300); await skip(); await sleep(700);
  const bt3 = await logOf(), n3 = await nxt(), rt3 = await rite(), live = await page.evaluate(() => ({ nw: document.querySelector('#nw').textContent, act: [...document.querySelectorAll('#na [data-act]')].map(b => b.dataset.act).join(), fold: document.querySelector('#bnd').classList.contains('folded'), places: [...document.querySelectorAll('#dev [data-go]')].map(g => g.dataset.go).join(), built: +document.querySelector('#dev').dataset.parts,  pr: document.querySelector('#dev [data-go=print]').title })), o3 = await page.evaluate(async () => (await (await fetch('/api/twin', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) } })).json()).bench.o);
  check('boot: written, START is now and the Pi is what it wants; a touch powers it on (red light, the other flickering, the dock saying STARTING), its log runs as the kit logs it, a tap skips; its test strip and setup slip print, then JOIN its Wi-Fi and its pair code, then APPROVE that code; kept with the ghost; all five lit with HOME, the bench folded away, the dock LIVE, and the ledger: what it was built from, into the island, out to what it now does (home, print, radio, joins, bench, each with what it gained in its hover)',
    rt0 === 'LLLN-' && n0 === 'pt l2 want boot' && bt0.log && bt0.nw === 'STARTING' && bt0.run === 1 && bt0.red === 1 && !bt0.want
    && /^the setup Wi-Fi is open: .+ SETUP$/.test(bt1.lines[bt1.lines.length - 1]) && bt1.lines.includes('island v1.1.1: bench-bb, not set up yet') && /^Setup Wi-Fi BENCH BB SETUP, slip key [a-z0-9]{10}\|Test strip\|/.test(bt1.tags) && n1 === 'pt l2 want wifi' && bt1.wide
    && bt2.lines.some(l => /^pairing code [a-z0-9]{4}-[a-z0-9]{4} for https:\/\/novel\.global$/i.test(l)) && /^Pair code [A-Z0-9]{4}-[A-Z0-9]{4}\|On Wi-Fi /.test(bt2.tags) && n2 === 'pt l2 want pair'
    && pc.act === 'pair' && bt2.tags.indexOf('Pair code ' + pc.v) === 0
    && /^(Your code [A-Z0-9]{3,6}\|)?Paired, ready to print\|/.test(bt3.tags) && n3 === '' && JSON.stringify(o3) === '["p4","v1.1.1",3]' && rt3 === 'LLLLL' && live.nw === 'LIVE' && live.act === 'home' && live.fold && live.places === 'print,radio,joins,home' && live.built === 8 && /receipts$/.test(live.pr), JSON.stringify({ rt0, n0, bt0, bt1, n1, bt2, n2, pc, bt3, n3, o3, rt3, live }));
  /* the set-up's reward: switched on and paired, the ghost makes this phone's code real (GHOST beside it), prints it, and shows it to keep */
  await sleep(2500); const rw = await page.evaluate(async () => { const g = k => JSON.parse(localStorage.getItem(k) || 'null'), who = g('da.who'), k = document.querySelector('#keep');
    const m = await (await fetch('/api/mine/' + who)).json(); return { who, ok: g('da.who.ok'), via: g('da.who.via'), home: /^[0-9a-f]{16}$/.test(g('da.who.home') || ''), shown: !k.hidden, kh: document.querySelector('#kh').textContent, kb: document.querySelector('#kb').textContent, kt: document.querySelector('#kt').textContent.length, dl: !!document.querySelector('#kdl'), slip: [...document.querySelectorAll('#roll .slip')].map(t => t.getAttribute('aria-label')).filter(Boolean)[0], m: { printed: m.printed, via: m.via } }; });
  check('reward: a ghost switched on and paired makes this phone’s code real with a GHOST badge, prints it on a slip, and shows it with its note and a DOWNLOAD to keep it',
    /^[A-Z0-9]{3,6}$/.test(rw.who || '') && rw.ok === 1 && rw.via === 'ghost' && rw.home && rw.shown && rw.kh === 'YOUR CODE · GHOST' && rw.kb === rw.who && rw.kt > 40 && rw.dl && rw.slip === 'Your code ' + rw.who && rw.m.printed === true && rw.m.via === 'ghost', JSON.stringify(rw));
  await page.click('#kx');
  /* while a slip feeds the page shows the printer; after, it comes back */
  check('boot: each slip is seen as it comes out: the page goes down to the printer, then back to the Pi that waits; the page never wider than the phone', bt3.wide && bt2.wide && bt2.top > -40 && bt2.top < 600 && back[0] >= 0 && back[1] <= back[2], JSON.stringify({ t1: bt1.top, t2: bt2.top, t3: bt3.top, back }));
  /* on, nothing glows on the bench (the rite's HOME is next); a touch on the printer is a print, and the roll is shorter by what came out */
  const r0 = await page.evaluate(() => ({ next: [...document.querySelectorAll('.bench .pt.want')].map(g => g.getAttribute('class')).join(), roll: document.querySelector('.bench .roll title').textContent, r: +document.querySelector('.bench .roll .rl').getAttribute('r') }));
  await page.evaluate(() => [...document.querySelectorAll('.bench .pt')].find(g => /^TM-T88V/.test(g.querySelector('title').textContent)).querySelector('.bk').dispatchEvent(new MouseEvent('click', { bubbles: true }))); await sleep(1400);
  const r1 = await page.evaluate(async () => ({ tags: [...document.querySelectorAll('#roll .slip')].map(t => t.getAttribute('aria-label')).join('|'), tag: document.querySelectorAll('#roll .slip:first-child .tag').length, r: +document.querySelector('.bench .roll .rl').getAttribute('r'), m: (await (await fetch('/api/twin', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) } })).json()).bench.m }));
  check('bench: on, a touch on the printer makes a print (the test strip, as TEST makes); its 80 m roll is drawn on it and gets smaller with each print, kept with the ghost',
    r0.next === '' && /^\d\d m of paper left · about \d+ receipts$/.test(r0.roll) && r0.r < 12 && /^Test strip\|/.test(r1.tags) && !r1.tag && r1.m > 100 && r1.m < 1500, JSON.stringify({ r0, r1 }));
  /* OFFLINE: the twin stops asking the site; back, it asks again */
  let asks = 0; page.on('request', q => { if (/\/api\/twin$/.test(q.url()) && q.method() === 'GET') asks++; });
  await tap('#body'); const off = await page.evaluate(() => ({ p: document.querySelector('#body').getAttribute('aria-pressed'), w: document.querySelector('#bodyw').textContent })); asks = 0; await sleep(6000); const offAsks = asks;
  await tap('#body'); await sleep(1500);
  check('offline: the light opens up, OFFLINE, and the twin asks the site nothing; tapped again it asks', off.p === 'true' && off.w === 'OFFLINE' && offAsks === 0 && asks > 0, JSON.stringify({ off, offAsks, asks }));
  /* MESH: RADIO offers a T-Beam; on the bench it asks for its power (the Pi 3 A+'s one USB is the printer's, so a 5 V supply off the charger); on air it waves, and a line goes out */
  await tap('#dev [data-go=radio]'); await sleep(200); const m0 = await page.evaluate(() => ({ add: !document.querySelector('#madd').hidden, form: !document.querySelector('#mf').hidden, rs: document.querySelector('#rs').textContent }));
  await tap('#madd'); await sleep(500); const mw = [];
  for (let i = 0; i < 8; i++) { const w = await page.evaluate(() => { const g = document.querySelector('.bench .gh'); if (g) return { g: 1 }; const p = [...document.querySelectorAll('.bench .po.want')].map(e => e.dataset.port), l = [...document.querySelectorAll('.bench .po.want')].map(e => e.getAttribute('aria-label')); return p.length === 2 ? { p, l } : null; });
    if (!w) break; if (w.g) { await tap('.bench .gh'); const ids = await page.evaluate(() => [...document.querySelectorAll('#bnl [data-part]')].map(b => b.dataset.part)); mw.push(ids[0]); await tap(`#bnl [data-part="${ids[0]}"]`); continue; }
    mw.push(w.l.join('→')); await tap(`.bench [data-port="${w.p[0]}"]`); await tap(`.bench [data-port="${w.p[1]}"]`); }
  /* a new part takes the island out of LIVE a moment, and its panels go back under MORE; live again, RADIO opens its own */
  await sleep(900); await page.evaluate(() => { const d = document.querySelector('#dev'); if (!d.hidden) { if (document.querySelector('#ddr').hidden) d.querySelector('[data-go=radio]').click(); } else document.querySelector('#xd').open = true; document.querySelector('#rd').open = true; });
  const m1 = await page.evaluate(async () => ({ air: document.querySelectorAll('.bench .air').length, rd: document.querySelector('#rd').classList.contains('air'), rs: document.querySelector('#rs').textContent, form: !document.querySelector('#mf').hidden, add: !document.querySelector('#madd').hidden, word: document.querySelector('#bnp').textContent,
    mesh: (await (await fetch('/api/twin', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) } })).json()).mesh }));
  await page.fill('#ml', 'tide turning at the reef'); await page.press('#ml', 'Enter'); await sleep(200); await tap('#dev [data-go=print]'); await sleep(600);
  const m2 = await page.evaluate(() => ({ log: [...document.querySelectorAll('#rlog li')].slice(0, 2).map(l => l.textContent), tx: document.querySelectorAll('.bench .air.tx').length }));
  check('mesh: RADIO offers a T-Beam; on the bench it asks for its power (no USB free on a Pi 3 A+, so a 5 V supply off the charger), then it is on air: waves from its aerial, MESH on RADIO and on the island, a line box; a line typed and the test strip go out as mesh lines',
    m0.add && !m0.form && /^buck-5v,(T-Beam USB→Buck #2 5 V|Buck #2 5 V→T-Beam USB),(Charger 12 V→Buck #2 12 V|Buck #2 12 V→Charger 12 V)$/.test(mw.join()) && m1.air === 1 && m1.rd && /^MESH · \d+$/.test(m1.rs) && m1.form && !m1.add && m1.word === 'ENOUGH' && m1.mesh === true
    && m2.log[0] === '→DA-TEST BENCH BB' && m2.log[1] === '→tide turning at the reef' && m2.tx === 1, JSON.stringify({ m0, mw, m1, m2 }));
  await shot(page, 'bench-mesh.png'); for (const [sel, nm] of [['#bnv', 'bench-mesh-parts.png'], ['#rd', 'bench-mesh-radio.png']]) { const e = await page.$(sel); if (e) await e.screenshot({ path: SHOTS + '/' + nm }).catch(() => {}); }
  /* a Meshtastic radio on this screen's USB (mocked: what is written is kept, what it says is fed in): the frames as the radio reads them; a line from a node, by its name */
  await page.addInitScript(() => { window.__w = []; let push = null; const rs = new ReadableStream({ start(c) { push = c; } }); window.__in = u => push.enqueue(new Uint8Array(u));
    Object.defineProperty(navigator, 'serial', { configurable: true, value: { requestPort: async () => ({ open: async () => {}, close: async () => {}, readable: rs, writable: { getWriter: () => ({ write: async u => { window.__w.push(Array.from(u)); }, releaseLock() {} }) } }) } }); });
  await page.reload(); await page.waitForSelector('#bnd:not([hidden]) .bench .pt', { state: 'attached' }); await sleep(700); await tap('#dev [data-go=radio]'); await sleep(200);
  await tap('#mu'); await sleep(400); await page.fill('#ml', 'heard you'); await page.press('#ml', 'Enter'); await sleep(300);
  const mu0 = await page.evaluate(() => { const w = window.__w, last = w[w.length - 1], R = MESH._read, to = R(new Uint8Array(last.slice(4))), pk = R(to[1][0]), dt = R(pk[4][0]);
    const v = (n, o) => { n >>>= 0; while (n > 127) { o.push(n & 127 | 128); n >>>= 7; } o.push(n); return o; }, by = (f, b, o) => { v(f << 3 | 2, o); v(b.length, o); o.push(...b); return o; }, te = t => [...new TextEncoder().encode(t)], F = p => [0x94, 0xC3, p.length >> 8, p.length & 255, ...p];
    const ni = by(2, by(3, te('REEF'), []), v(1 << 3, []).concat(v(0x1234, []))), data = by(2, te('hello island'), [8, 1]), pkt = [13, 0x34, 0x12, 0, 0]; by(4, data, pkt);
    window.__in([...te('INFO | boot\n'), ...F(by(4, ni, [])), ...F(by(2, pkt, []))]);
    return { n: w.length, wake: w[0].length === 32 && w[0].every(b => b === 0xC3), hello: w[1][0] === 0x94 && w[1][1] === 0xC3 && R(new Uint8Array(w[1].slice(4)))[3] != null, to: pk[2][0] === 0xFFFFFFFF, port: dt[1][0], text: new TextDecoder().decode(dt[2][0]), on: document.querySelector('#mu').getAttribute('aria-pressed') }; });
  await sleep(400); const mu1 = await page.evaluate(() => ({ top: document.querySelector('#rlog li').textContent, inn: document.querySelector('#rlog li').classList.contains('in'), rx: document.querySelector('#rd').classList.contains('rx') }));
  await tap('#mu'); await sleep(300); const mu2 = await page.evaluate(() => document.querySelector('#mu').getAttribute('aria-pressed'));
  check('mesh: a Meshtastic radio on USB: woken, asked for its config, then a line goes out as a text packet to every node; a line from a node shows by its short name, its log passed over; tapped again it lets go',
    mu0.wake && mu0.hello && mu0.to && mu0.port === 1 && mu0.text === 'heard you' && mu0.on === 'true' && mu1.top === '←REEF hello island' && mu1.inn && mu1.rx && mu2 === 'false', JSON.stringify({ mu0, mu1, mu2 }));
  /* POWER: a bench with no power asks for it as a choice, the wall, the sun or a bank; the wall brings the printer's own supply too */
  const pw = {};
  for (const pick of ['wall-strip', 'power-bank']) {
    await page.evaluate(async () => { localStorage.setItem('da.ghost.build', JSON.stringify({ pi: 'Pi 3 A+', printers: 'TM-T88V', power: [] })); localStorage.removeItem('da.ghost.seeded');
      await fetch('/api/twin', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) }, body: JSON.stringify({ bench: { p: [], j: [], f: [], m: 0, o: null } }) }); });
    await page.reload(); await page.waitForSelector('#bnd:not([hidden]) .bench .pt'); await sleep(700); fl = null; const o = pw[pick] = { w: [] };
    for (let i = 0; i < 16; i++) {
      if (!fl && await page.evaluate(() => !!document.querySelector('.bench .pt.want.flash'))) { await doFlash(); await sleep(300); continue; }
      const w = await page.evaluate(() => { const g = document.querySelector('.bench .gh'); if (g) return { g: g.getAttribute('aria-label').replace('Wanted here: ', ''), jb: (g.querySelector('text.jb') || {}).textContent }; const p = [...document.querySelectorAll('.bench .po.want')].map(e => e.dataset.port); return p.length === 2 ? { p } : null; });
      if (!w) break;
      if (w.g) { o.w.push(w.g); await tap('.bench .gh'); const t = await page.evaluate(() => ({ ids: [...document.querySelectorAll('#bnl [data-part]')].map(b => b.dataset.part), head: (document.querySelector('#bnl .th') || {}).textContent, jobs: [...document.querySelectorAll('#bnl [data-part] b')].map(b => b.textContent).join() }));
        if (w.g === 'power') { o.ghost = w.jb; o.tray = t; if (pick === 'wall-strip') { await shot(page, 'bench-power.png'); const e = await page.$('#bnl'); if (e) await e.screenshot({ path: SHOTS + '/bench-power-tray.png' }).catch(() => {}); } }
        await tap(`#bnl [data-part="${w.g === 'power' ? pick : t.ids.includes('sd-32') ? 'sd-32' : t.ids[0]}"]`); continue; }
      await tap(`.bench [data-port="${w.p[0]}"]`); await tap(`.bench [data-port="${w.p[1]}"]`); }
    await sleep(500); Object.assign(o, await page.evaluate(() => ({ word: document.querySelector('#bnp').textContent, why: document.querySelector('#bnp').title, parts: [...document.querySelectorAll('.bench .pt text.md')].map(t => t.textContent).sort().join(), cold: document.querySelectorAll('.bench .bolt.no').length, bolts: document.querySelectorAll('.bench .bolt').length })));
  }
  await shot(page, 'bench-bank.png');
  const W = pw['wall-strip'], B = pw['power-bank'];
  check('bench: with no power it asks for POWER, a choice of PLUG, SUN or BANK; the wall brings the printer its own 24 V supply and reads ENOUGH; a bank reads CHARGED, what it holds and how long it lasts; every part that draws power wears a bolt, hollow when cold',
    W.w.includes('power') && W.ghost === 'power?' && W.tray.head === 'POWER' && W.tray.jobs === 'PLUG,SUN,BANK' && /PS-180/.test(W.parts) && /POWER STRIP/.test(W.parts) && W.word === 'ENOUGH' && W.why === 'From the wall' && !W.cold && W.bolts >= 2
    && B.w.includes('power') && /POWER BANK/.test(B.parts) && B.word === 'CHARGED' && /the bank holds 84 Wh: about \d+ h/.test(B.why) && !B.cold, JSON.stringify(pw));
  /* becoming real: the server says the ghost's Pi took over; the twin prints REAL with the island's new number, once */
  const tj = await page.evaluate(async () => (await fetch('/api/twin', { headers: { authorization: 'Bearer ' + JSON.parse(localStorage.getItem('da.hm.key')) } })).json());
  Object.assign(tj, { ghost: false, paired: true, ready: true, number: 9, took: [] }); delete tj.bench;
  await page.route('**/api/twin', r => r.request().method() !== 'GET' ? r.fallback() : r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(tj) }));
  const realOf = async () => { await page.goto('https://oan.test/twin'); await page.waitForSelector('#roll .slip'); await sleep(2500); return page.evaluate(() => ({ first: document.querySelector('#roll .slip').getAttribute('aria-label'), n: [...document.querySelectorAll('#roll .slip')].filter(s => /· real$/.test(s.getAttribute('aria-label') || '') || /^BENCH BB +REAL$/.test(s.dataset.cap || '')).length })); };
  const re1 = await realOf(), re2 = await realOf();
  check('bench: a ghost seen real at last prints REAL with its island number on its twin, once',
    re1.first === 'BENCH BB · real' && re1.n === 1 && re2.n === 1, JSON.stringify({ re1, re2 }));
  await ctx.close();
} catch (e) { check('bench ran', false, String(e && e.stack || e)); }

// ───────── home: the switchboard (ONLY=home) ─────────
for (const HD of [false, true]) if (run('home')) try {
  const tag = HD ? 'desk' : 'phone';
  const ctx = await newCtx(HD ? { viewport: { width: 1280, height: 800 }, timezoneId: 'Australia/Melbourne' } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'Australia/Melbourne' });
  await wire(ctx, { plain: true }); await ctx.addInitScript(() => { try { localStorage.setItem('da.hm.cables', 'true'); localStorage.removeItem('da.sb.found'); if (!localStorage.getItem('da.sb.v2')) localStorage.setItem('da.sb.v2', '[["radio","wish"]]'); } catch (e) { /* none */ } });
  const page = await ctx.newPage(); watch(page, 'home-' + tag); await page.goto('https://oan.test/'); await page.waitForSelector('#hm-sb .sl'); await sleep(900);
  const h0 = await page.evaluate(() => { const sb = document.querySelector('#hm-sb'); return { low: sb.classList.contains('low'), jacks: [...sb.querySelectorAll('.sl')].map(s => s.dataset.s), dark: sb.querySelectorAll('.sl.lk').length, wires: HOME.wires(), oc: sb.querySelector('.oc').textContent, wired: [...document.querySelectorAll('.hm-card.wired')].map(c => c.dataset.id).sort(), gets: document.querySelector('[data-id="wish"] .hm-lamps').textContent, sbH: sb.getBoundingClientRect().height, peek: innerHeight - sb.getBoundingClientRect().top, fit: [HOME.fits('zine', 'kit'), HOME.fits('wish', 'space'), HOME.fits('radio', 'wish')], mix: [HOME.mix('#FF5436', '#FFB000', 0), HOME.mix('#FF5436', '#FFB000', 1), HOME.mix('#FF5436', '#FFB000') === HOME.mix('#FFB000', '#FF5436')] }; });
  check(`home (${tag}): idle the board sits low; only found jacks show, none dark; RADIO and W.I.S.H. start wired, both cards wear it, no read-out of the wiring anywhere`, h0.low && h0.peek < 40 && !h0.dark && h0.jacks.slice(0, 9).join() === 'portfolio,wish,radio,zine,research,kit,space,reef,eye' && h0.jacks.length <= 10 && JSON.stringify(h0.wires) === '[["radio","wish"]]' && !h0.oc && h0.wired.join() === 'radio,wish' && !h0.gets, JSON.stringify(h0));
  check(`home (${tag}): ports decide every cable; colours mix in OKLab, each end its own`, h0.fit.join() === 'false,false,true' && h0.mix[0] === '#FF5436' && h0.mix[1] === '#FFB000' && h0.mix[2], JSON.stringify(h0));
  const hc = await page.evaluate(() => { const cs = [...document.querySelectorAll('#hm-col .hm-card')], r = cs[0].getBoundingClientRect(); return { ids: cs.slice(0, 7).map(c => c.dataset.id).join(), zine: cs.find(c => c.dataset.id === 'zine').getAttribute('aria-label'), strip: !!document.querySelector('[data-strip]'), w: r.width, h: r.height, small: cs.slice(0, 6).every(c => c.classList.contains('small')) && !!cs[0].closest('.hm-trio'), big: cs.slice(0, 6).some(c => c.classList.contains('small') || c.closest('.hm-trio')), qr: !document.querySelector('#hm-col [data-id="portfolio"]') && !document.querySelector('#hm-col [data-id="slot-2"]') && !document.querySelector('.sk-intro .in-f a:not(.in-go), .sk-intro .in-f button:not(.in-flip):not(.hm-i)'), grey: [...document.querySelectorAll('.hm-pics img, .hm-bgimg, .hm-prn .ph')].filter(e => !e.closest('.sm-prn, .sp-prn')).some(e => /grayscale/.test(getComputedStyle(e).filter)) }; });
  check(`home (${tag}): the opener leads, then the archipelagos, BLUEPAPER, RADIO, and the paper after DESIGN PRINT; portfolio and the unlock put away; the photos in colour, design print named in full; the main cards big on a phone, small three to a row on a desk, by default`, hc.ids === 'intro,space,wish,radio,research,zine,paper' && hc.zine === 'DESIGN PRINT' && !hc.strip && hc.qr && !hc.grey && (HD ? hc.w <= 461 && hc.small : !hc.big), JSON.stringify(hc));
  /* a card not made yet: the phone's back puts its question away and stays; NO too; YES goes on to the maker */
  { const ask = () => page.locator('.sn-ask').count(), tap = async () => { await page.evaluate(() => { const c = document.querySelector('.hm-card[data-id^="soon"]'); (c.querySelector('button') || c).click(); }); await sleep(300); }, n = { }; const y0 = await page.evaluate(() => history.length); await tap(); n.up = await ask(); await page.goBack(); await sleep(400); n.back = await ask() + page.url(); await tap(); await page.click('.sn-ask [data-a="0"]'); await sleep(400); n.no = await ask(); await tap(); await page.click('.sn-ask [data-a="1"]'); await page.waitForFunction(() => document.documentElement.classList.contains('hm-sheet'), null, { timeout: 8000 }).catch(() => {}); n.yes = await page.evaluate(() => document.documentElement.classList.contains('hm-sheet')); await sleep(600); await page.goBack(); await sleep(900); n.home = await page.evaluate(() => !document.documentElement.classList.contains('hm-sheet')); n.len = await page.evaluate(() => history.length) - y0 <= 2;
    check(`home (${tag}): a card not made yet: the phone's back puts its question away and stays on the page; NO too, and YES goes on`, n.up === 1 && n.back === '0https://oan.test/' && n.no === 0 && n.yes && n.home && n.len, JSON.stringify(n)); }
  /* a cable from ZINE: KIT goes dull and takes nothing; ENGINE takes it */
  const h1 = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), sb = document.querySelector('#hm-sb');
    sb.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' })); await z(600); for (let i = 0; i < 20; i++) { const a = sb.getBoundingClientRect().top; await z(100); if (Math.abs(sb.getBoundingClientRect().top - a) < 1) break; }
    const at = id => { const b = sb.querySelector('[data-j="' + id + '"]').getBoundingClientRect(); return [b.x + b.width / 2, b.y + b.height / 2]; }, j = sb.querySelector('[data-j="zine"]');
    const still = async () => { if (sb.classList.contains('low')) sb.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, pointerType: 'touch' })); for (let i = 0; i < 20; i++) { const a = sb.getBoundingClientRect().top; await z(100); if (Math.abs(sb.getBoundingClientRect().top - a) < 1 && !sb.getAnimations().length) break; } };
    const drag = async to => { await still(); const [x, y] = at('zine'), [tx, ty] = at(to), ev = (t, X, Y) => j.dispatchEvent(new PointerEvent(t, { bubbles: true, cancelable: true, clientX: X, clientY: Y, pointerId: 5, pointerType: 'touch' }));
      ev('pointerdown', x, y); ev('pointermove', x + 12, y + 12); ev('pointermove', tx, ty); await z(120); const s = { ok: [...sb.querySelectorAll('.sl.ok')].map(q => q.dataset.s), dl: [...sb.querySelectorAll('.sl.dl')].map(q => q.dataset.s) }; ev('pointerup', tx, ty); await z(200); return s; };
    const toKit = await drag('kit'), w1 = HOME.wires(), toSpace = await drag('space'), w2 = HOME.wires();
    return { raised: !sb.classList.contains('low'), toKit, w1, toSpace, w2, oc: [...sb.querySelectorAll('.oc li')].map(li => li.textContent), space: (document.querySelector('[data-id="space"] .hm-lamps') || {}).textContent }; });
  check(`home (${tag}): touched, it rises; a cable in hand lights what fits and dulls KIT, which takes nothing; ENGINE takes it, and nothing lists what the cables do`, h1.raised && h1.toKit.dl.includes('kit') && !h1.toKit.ok.includes('kit') && h1.toKit.ok.includes('space') && h1.w1.length === 1 && h1.w2.length === 2 && !h1.oc.length && !h1.space, JSON.stringify(h1));
  const h2 = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)); localStorage.setItem('da.sb.v2', JSON.stringify([['radio', 'wish'], ['zine', 'space'], ['kit', 'space'], ['reef', 'eye'], ['zine', 'kit']])); return 1; });
  await page.reload(); await page.waitForSelector('#hm-sb .sl'); await sleep(600);
  const h3 = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)); const w = HOME.wires(); document.querySelector('#hm-sb').classList.remove('low'); document.querySelector('#hm-col').dispatchEvent(new Event('scroll')); await z(100); return { w, low: document.querySelector('#hm-sb').classList.contains('low') }; });
  check(`home (${tag}): a saved board keeps four cables at most and drops a pair the ports refuse; scrolling sinks the board`, h2 && h3.w.length === 4 && !h3.w.some(x => x.join() === 'zine,kit') && h3.low, JSON.stringify(h3));
  /* a play from LIVE: refused without a printed code; with one, in the sandbox, up at once as a small card that runs sealed and prints onto its paper */
  if (!HD) { const post = o => apiServer.fetch(new URL('/api/plays', API_O), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(o) });
    await admin('settings', { allOpen: false, madeShow: false });   /* what a printed code guards is checked with ALL OPEN off, and who sees what is made as built */
    const pre = (await (await apiServer.fetch(new URL('/api/plays', API_O))).json()).plays.length;
    const bad = (await post({ who: 'KTW', n: '', src: 'print(1)' })).status, nocode = (await post({ who: 'KTW', n: 'Telegram', src: 'print(1)' })).status; await admin('makers', { who: 'KTW' }); const sent = await post({ who: 'KTW', n: 'Telegram', th: 'cyan', src: ["big('HI')", "print('FAR ISLAND')", "say('ok')"].join('\n'), info: [{ k: 'text', t: 'Made at the harbour.' }, { k: 'goal', have: 40, of: 100, unit: '$', t: 'Paper' }, { k: 'count', at: '2030-01-01T00:00:00Z', t: 'Launch' }] }), code = (await sent.json()).code;
    const before = (await (await apiServer.fetch(new URL('/api/plays', API_O))).json()).plays.length;
    const w = (await admin('stories?status=waiting')).stories.find(x => x.code === code); if (w) await admin(`stories/${w.id}`, { action: 'show' });
    const after = (await (await apiServer.fetch(new URL('/api/plays?who=KTW', API_O))).json()).plays, anon = (await (await apiServer.fetch(new URL('/api/plays', API_O))).json()).plays;
    await page.evaluate(() => localStorage.setItem('da.who', '"KTW"')); await page.reload(); await page.waitForSelector('#hm-sb .sl'); await sleep(1500);
    const pl = await page.evaluate(async c => { const z = ms => new Promise(r => setTimeout(r, ms)), id = 'pl-' + c.toLowerCase(), card = document.querySelector(`[data-id="${id}"]`); if (!card) return { card: false }; HOME.open(id); await z(3500);
      const f = document.querySelector('#hm-x iframe'), d = f && f.contentDocument, k = d && d.querySelector('.pk'); return { card: true, small: card.classList.contains('small'), title: card.textContent.trim(), inked: !!(k && k.classList.contains('inked')), h: k ? k.querySelector('canvas').height : 0 }; }, code);
    check(`home (${tag}): a play from LIVE needs a printed code; with one it goes up at once (sandbox) and stands as a small card in its maker's nine (not everyone's, as built) that runs sealed and prints onto its paper`, bad === 400 && nocode === 401 && sent.status === 201 && before === pre && after.some(x => x.n === 'TELEGRAM') && !anon.some(x => x.n === 'TELEGRAM') && after[0].first && pl.card && pl.small && /TELEGRAM/.test(pl.title) && pl.inked && pl.h > 60, JSON.stringify({ bad, nocode, st: sent.status, before, after, pl }));
    { const pg2 = await page.context().newPage(); await pg2.goto('https://oan.test/play.html?c=' + code); await pg2.waitForSelector('#pi:not([hidden])', { timeout: 10000 }).catch(() => {}); await pg2.click('#pi').catch(() => {}); await sleep(1500);
      const pi = await pg2.evaluate(() => { const o = document.getElementById('pio'); return { open: !!o && !o.hidden, t: o ? o.querySelector('.b').textContent : '', bar: !!document.querySelector('#pio .if-g u'), clock: ((document.querySelector('#pio .if-n b') || {}).textContent || '') }; }); await pg2.close();
      check('a play its maker gave an i shows it top right; tapped, its sections: words, an amount so far as a bar, a countdown ticking', pi.open && /harbour/.test(pi.t) && pi.bar && /^\d+D \d\d:\d\d:\d\d$/.test(pi.clock), JSON.stringify(pi)); }
    await admin('settings', { allOpen: true }); await page.evaluate(() => history.back()); await sleep(800); }
  /* v0.7 C: the code's home. /#home opens it; PLACES lists the islands where a pass was kept on the code, never when or how often by day */
  if (!HD) { await page.evaluate(() => { localStorage.setItem('da.who', JSON.stringify('K7Q')); localStorage.setItem('da.who.places', JSON.stringify([{ id: 'milkbar', name: 'Milk Bar', n: 7, use: { kind: 'shop', every: 5 } }, { id: 'novelglobal', name: 'novel.global', n: 1 }])); });
    await page.goto('https://oan.test/#home'); await sleep(2500);
    const hm = await page.evaluate(() => { const dl = document.querySelector('.mn-id'), row = dl && [...dl.querySelectorAll('div')].find(d => (d.querySelector('dt') || {}).textContent === 'JOINED'); return { open: !!document.querySelector('[aria-label="HOME"].on'), hash: location.hash, code: dl && dl.querySelector('dd').textContent, places: row && row.querySelector('dd').textContent }; });
    check(`home (${tag}): /#home opens the code's own home; PLACES names each island a pass was kept at, a shop's card as dots`, hm.open && hm.hash === '' && /K7Q/.test(hm.code || '') && hm.places === 'MILK BAR●●○○○ · NOVEL.GLOBAL', JSON.stringify(hm));
    /* v0.7: HOME in four folded parts; the animal hidden; a code opened on another phone needs its animal */
    await page.screenshot({ path: path.join(SHOTS, 'home-mine-code.png') });
    const ms = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), secs = [...document.querySelectorAll('.mn-sec')];
      const out = { secs: secs.map(d => d.querySelector('summary b').textContent), open: secs.filter(d => d.open).map(d => d.dataset.s), an: (q('.mn-an') || {}).textContent, locked: /Locked on this phone/.test(document.querySelector('.mn-in').textContent), keepc: !!q('.mn-sec[data-s="code"] .mn-keep [data-a="keepc"]'), badge: (q('.mn-bdg') || {}).textContent || '' };
      q('.mn-sec[data-s="isles"] > summary').click(); q('.mn-sec[data-s="print"] > summary').click(); await z(400);
      const sub = q('.mn-sec[data-s="code"] .mn-sub'); sub.open = true; const f = sub.querySelector('form'); f.c.value = 'K7Q'; f.a.value = '3'; f.requestSubmit(); await z(1200);
      out.said = (q('[data-say="open"]') || {}).textContent; out.kept = JSON.parse(localStorage.getItem('da.hm.secs') || '{}'); out.key = !!q('.mn-sec[data-s="isles"] form[data-f="key"]'); out.man = secs.every(d => (d.querySelector('summary .mn-man') || {}).textContent.length > 10); out.manual = document.querySelectorAll('.mn-sec[data-s="man"] .mn-mnl > div').length; return out; });
    await page.screenshot({ path: path.join(SHOTS, 'home-mine-open.png') });
    check(`home (${tag}): HOME folds into CODE, PRINT, LAYOUT, ISLANDS and a MANUAL, each with one plain line, CODE open first; no animal row until one is picked, and a code without its key here says to open it with its animal; a code opened from another phone without its animal is refused; the parts left open are kept`,
      ms.secs.join() === 'CODE,PRINT,LAYOUT,ISLANDS,MANUAL' && ms.man && ms.manual >= 6 && ms.keepc && ms.badge === 'PRINTED' && ms.open.join() === 'code' && ms.an === undefined && ms.locked && ms.said === 'NO' && ms.kept.print === 1 && ms.kept.isles === 1 && ms.key, JSON.stringify(ms)); }
  /* the radio on air under the cards: the banner's SOUNDS key holds it (❚❚) and brings it back (▶); ON AIR still lets it go */
  if (HD) { const ra = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s); HOME.open('radio'); await z(2600);
      const fr = [...document.querySelectorAll('iframe')].find(f => /only=radio/.test(f.src)); if (!fr) return { fr: false }; const w = fr.contentWindow, pb = w.document.querySelector('[data-radio]'); if (pb) pb.click(); await z(900); const on0 = !!w.__da.S.radio;
      history.back(); await z(1100); q('#hm-snd').click(); await z(250); const go = q('#hm-sounds [data-sn="go"]'), g0 = go.textContent;
      go.click(); await z(500); const on1 = !!w.__da.S.radio, g1 = go.textContent, held = q('#hm-sounds .sn-air').classList.contains('held');
      go.click(); await z(700); const on2 = !!w.__da.S.radio, g2 = go.textContent; q('#hm-sounds .sn-air').click(); await z(300); return { fr: true, on0, on1, on2, g0, g1, g2, held, gone: !document.querySelector('iframe.hm-air') }; });
    check(`home (${tag}): the radio on air pauses from the banner's SOUNDS and plays on again; ON AIR still lets it go`, ra.fr && ra.on0 && !ra.on1 && ra.on2 && ra.g0 === '❚❚' && ra.g1 === '▶' && ra.held && ra.g2 === '❚❚' && ra.gone, JSON.stringify(ra)); }
  /* the reef's tools show only while there is work for them; a use rests one (dimmed, its ring filling back) and it cannot be picked till full; a newcomer settles where let go;
     the net comes with litter and goes when it is swept; the water test comes with cloudy water and brings the oyster, which sinks and clears it */
  const rf = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), q = s => document.querySelector(s), top = q('#hm-top'), cv = top.querySelector('canvas');
    const x0 = q('#hm-mine').getBoundingClientRect().left, s0 = q('#hm-snd').getBoundingClientRect().left; localStorage.removeItem('da.reef.up.v1');
    HOME.reef(true); await z(900); const vis = s => getComputedStyle(q(s)).display !== 'none', bar = { mine: vis('#hm-mine'), snd: vis('#hm-snd'), snork: q('#hm-snork').getBoundingClientRect().left - x0, sndAt: q('#hm-snd').getBoundingClientRect().left - s0, first: q('#hm-snork').classList.contains('first') };
    q('#hm-snork').click(); await z(300); bar.up = !document.getElementById('hm').classList.contains('reef'); HOME.reef(true); await z(400); bar.once = !q('#hm-snork').classList.contains('first'); const C = HOME.care(), c = C.c; c.cool = {}; c.life = c.life.slice(0, 3); c.trash = []; c.cots = []; c.algae.fan0 = 0.5; c.murk = 0.5; c.wt = 0; c.oys = []; for (let i = 0; i < 50 && !document.querySelector('#hm-care [data-tool="vial"]'); i++) await z(100); await z(200);
    const tray = () => [...document.querySelectorAll('#hm-care [data-tool]')], btn = k => q('#hm-care [data-tool="' + k + '"]'), at = (x, y, t) => (HOME.J.x = -999, HOME.J.y = -999, top.dispatchEvent(new PointerEvent(t, { clientX: x, clientY: y, bubbles: true, pointerId: 7 })));
    const r = cv.getBoundingClientRect(), has = k => !!btn(k), out = { n: tray().map(b => b.dataset.tool).join() }; out.first = !has('net') && !has('oyster') && has('vial') && has('urchin') && has('seed'); btn('seed').click(); await z(100); out.pick = btn('seed').getAttribute('aria-pressed');
    const n0 = c.life.length; at(r.left + r.width * 0.5, r.top + C.sea * 0.6, 'pointerdown'); at(r.left + r.width * 0.5, r.top + C.sea * 0.6, 'pointerup'); await z(300);
    out.grew = c.life.length - n0; out.rest = btn('seed').classList.contains('rest') && btn('seed').getAttribute('aria-disabled') === 'true'; out.cd = +getComputedStyle(btn('seed')).getPropertyValue('--cd');
    btn('seed').click(); await z(100); out.still = btn('seed').getAttribute('aria-pressed');
    c.trash.push([0.5, 1, 0]); await z(1300); out.netIn = has('net'); btn('net').click(); await z(100); const tp = C.tr[0] || [0, 0]; at(r.left + tp[0], r.top + tp[1], 'pointerdown'); at(r.left + tp[0], r.top + tp[1], 'pointerup'); await z(300);
    out.swept = c.trash.length === 0 && !has('net');
    btn('vial').click(); await z(100); at(r.left + r.width * 0.3, r.top + C.sea * 0.4, 'pointerdown'); at(r.left + r.width * 0.3, r.top + C.sea * 0.4, 'pointerup'); await z(1300);
    out.want = tray().filter(b => b.classList.contains('want')).map(b => b.dataset.tool).join(); out.words = tray().every(b => !b.querySelector('b') && b.querySelector('.ct').textContent.length > 4); out.oyIn = has('oyster') && !has('vial');
    const m0 = c.murk; btn('oyster').click(); await z(100); at(r.left + r.width * 0.6, r.top + C.sea * 0.7, 'pointerdown'); at(r.left + r.width * 0.6, r.top + C.sea * 0.7, 'pointerup'); await z(4500); out.oys = c.oys.length; out.clear = +(m0 - c.murk).toFixed(3);
    c.cool = {}; HOME.reef(false); await z(300); out.bar = bar; return out; });
  check(`home (${tag}): with the reef open the banner hides HOME and keeps the radio; the snorkel stands where HOME stood and nothing else moves; the first time down it breathes and lets bubbles up, and once used it stops`,
    !rf.bar.mine && rf.bar.snd && Math.abs(rf.bar.snork) < 2 && Math.abs(rf.bar.sndAt) < 2 && rf.bar.first && rf.bar.up && rf.bar.once, JSON.stringify(rf.bar));
  check(`home (${tag}): the reef shows a tool only while there is work for it, the used one resting (dimmed, its ring filling back) and not to be picked till full; a newcomer settles where let go; the net comes with litter and goes once it is swept; the water test comes with cloudy water, lights the tools with work to do and brings the oyster, which sinks and clears the water; no counts anywhere`,
    rf.first && rf.pick === 'true' && rf.grew === 1 && rf.rest && rf.cd < 0.05 && rf.still === 'false' && rf.netIn && rf.swept && /urchin/.test(rf.want) && rf.words && rf.oyIn && rf.oys === 1 && rf.clear >= 0.03, JSON.stringify(rf));
  await page.screenshot({ path: path.join(SHOTS, `home-${tag}.png`) });
  await ctx.close();
} catch (e) { results.push(`FAIL  section home: ${e.message.split('\n')[0]}`); }
/* the home under a slow answer, a quick finger and no signal: nothing moves, nothing opens twice, and it is there next time */
if (run('home')) try {
  const ctx = await newCtx({ viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 }); await wire(ctx);
  await ctx.addInitScript(() => { window.__sw = []; try { navigator.serviceWorker.register = u => { window.__sw.push(String(u)); return Promise.reject(new Error('none here')); }; } catch (e) { /* none */ }
    if (!localStorage.getItem('da.hm.isle')) localStorage.setItem('da.hm.isle', JSON.stringify({ id: 'g-1', name: 'A GHOST', ghost: true, home: {} })); });
  /* the settings and the makers' cards answer late: an order of cards, and a card that stands big before the nine */
  let slow = 2600; const late = async (route, body) => { await sleep(slow); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) }); };
  await ctx.route(u => u.pathname === '/api/settings', r => late(r, { cards: '# intro\n# space\n# wish\n# radio\n# research\n# zine' }));
  await ctx.route(u => u.pathname === '/api/plays', r => late(r, { total: 1, plays: [{ c: 'PL-AAAB', n: 'NO PICTURE', th: 'cyan' }], heroes: [{ c: 'PL-ABCD', n: 'BIG', th: 'cyan' }] }));
  const page = await ctx.newPage(); watch(page, 'home-slow'); await page.goto('https://oan.test/'); await page.waitForSelector('.hm-card[data-id="conifers"]', { state: 'attached' });
  await page.locator('.sk-intro .in-front').tap({ position: { x: 150, y: 200 } }); const f0 = await page.evaluate(() => document.querySelector('.sk-intro').classList.contains('flip'));
  await page.waitForSelector('.hm-card[data-id="pl-pl-abcd"]', { state: 'attached' }); await sleep(400);
  const f1 = await page.evaluate(() => document.querySelector('.sk-intro').classList.contains('flip'));
  check('home: the first card stays turned over when the settings and the cards people made arrive after', f0 && f1, JSON.stringify({ f0, f1 }));
  await page.evaluate(() => { localStorage.removeItem('da.hm.plays.v1'); }); await page.reload(); await page.waitForSelector('.hm-card[data-id="conifers"]', { state: 'attached' });
  const at = () => page.evaluate(() => Math.round(document.querySelector('.hm-card[data-id="conifers"]').closest('.hm-trio').getBoundingClientRect().top));
  await page.evaluate(() => document.querySelector('.hm-card[data-id="conifers"]').closest('.hm-trio').scrollIntoView({ block: 'start', behavior: 'instant' })); await sleep(300); const y0 = await at();
  await page.waitForSelector('.hm-card[data-id="pl-pl-abcd"]', { state: 'attached' }); await sleep(500); const y1 = await at();
  check('home: a card arriving above does not push away the nine being looked at', Math.abs(y1 - y0) < 3, JSON.stringify({ y0, y1 }));
  const nm = await page.evaluate(() => [...document.querySelectorAll('.dv-nine .sk-play')].map(c => { const t = c.querySelector('.pl-t'), r = document.createRange(); r.selectNodeContents(t); const T = r.getBoundingClientRect(), C = c.getBoundingClientRect(), k = c.querySelector('.hm-keys'); return { id: c.dataset.id, l: Math.round(T.left - C.left), r: Math.round(C.right - T.right), ctr: t.classList.contains('pl-c'), dash: k.getBoundingClientRect().width, bg: getComputedStyle(t).backgroundColor }; }));
  check('home: every name in the nine is whole inside its card on a small phone, a centred one in its middle, no stray mark over it', nm.length > 7 && nm.every(n => n.l >= 4 && n.r >= 4 && !n.dash && (!n.ctr || Math.abs(n.l - n.r) < 3)) && nm.filter(n => n.id === 'pl-pl-aaab').every(n => n.bg === 'rgb(30, 160, 224)'), JSON.stringify(nm));
  /* the switch in the bar is the switch's alone: the sea under it stays shut */
  slow = 0; await page.evaluate(() => document.querySelector('#hm-col').scrollTo({ top: 0, behavior: 'instant' })); await sleep(500);
  await page.locator('#hm-env [data-env="isle"]').tap(); await sleep(400);
  const sw = await page.evaluate(() => ({ env: JSON.parse(localStorage.getItem('da.hm.env')), reef: document.querySelector('#hm').classList.contains('reef') }));
  await page.locator('#hm-env [data-env="ng"]').tap(); await sleep(400);
  check('home: a tap on the switch swaps the home and does not open the sea', sw.env === 'isle' && !sw.reef, JSON.stringify(sw));
  /* a card tapped twice while it opens is one step back; back before it is up means it never comes up */
  await ctx.route(u => u.pathname === '/research', async r => { await sleep(900); return r.fallback(); });
  const st = () => page.evaluate(() => ({ on: document.querySelector('#hm-x').classList.contains('on'), hm: (history.state || {}).hm || '', n: history.length }));
  const h0 = (await st()).n; await page.evaluate(() => { const b = document.querySelector('[data-open="research"]'); b.click(); setTimeout(() => b.click(), 150); }); await sleep(2400); const o1 = await st(); await page.evaluate(() => history.back()); await sleep(700); const o2 = await st();
  check('home: a card tapped twice opens once, and one step back is home', o1.on && o1.n === h0 + 1 && !o2.on && !o2.hm, JSON.stringify({ h0, o1, o2 }));
  await page.evaluate(() => { document.querySelector('[data-open="zine"]').click(); setTimeout(() => history.back(), 40); }); await sleep(2600); const o3 = await st();
  check('home: back pressed before a card is up: it does not come up', !o3.on && !o3.hm, JSON.stringify(o3));
  /* the week's cards open on their own page at once, not by way of another */
  await page.evaluate(() => document.querySelector('[data-open="weather"]').click()); await sleep(900); const src = await page.evaluate(() => (document.querySelector('#hm-x iframe[title="weather"]') || { getAttribute: () => '' }).getAttribute('src')); await page.evaluate(() => history.back()); await sleep(600);
  check('home: WEATHER goes straight to its page', /^cart\?in=1#weather$/.test(src), src);
  await page.waitForFunction(() => window.__sw.length > 0, null, { timeout: 9000 }).catch(() => {}); const reg = await page.evaluate(() => window.__sw);
  check('home: it asks for its own offline copy', reg.includes('/sw.js'), JSON.stringify(reg));
  /* a keeper's key: no answer is not a refusal, a refusal does not erase it, and another takes its place only once the site has opened an island with it */
  const GOOD = 'good-key-0123456789abcd', NEW = 'next-key-0123456789abcd'; let say = 0; const isle = { id: 'g-1', name: 'A GHOST', ghost: true, joins: [], links: [], home: {} };
  await ctx.route(u => u.pathname === '/api/island', r => { const k = (r.request().headers().authorization || '').slice(7); return !say ? r.abort('internetdisconnected') : k === say ? r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(isle) }) : r.fulfill({ status: 401, contentType: 'application/json', body: '{"error":"key"}' }); });
  await page.evaluate(k => { localStorage.setItem('da.hm.key', JSON.stringify(k)); document.querySelector('#hm-mine').click(); }, GOOD); await sleep(900);
  const ks = () => page.evaluate(() => ({ key: JSON.parse(localStorage.getItem('da.hm.key') || '""'), own: (document.querySelector('.mn-own .hm-say') || {}).textContent || '', form: !!document.querySelector('form[data-f="key"]') }));
  const type = async k => { await page.evaluate(v => { const f = document.querySelector('form[data-f="key"]'); f.k.value = v; f.requestSubmit(); }, k); await sleep(700); return ks(); };
  const again = async () => { await page.evaluate(() => document.querySelector('#hm-mine').click()); await sleep(900); await page.evaluate(() => document.querySelector('#hm-mine').click()); await sleep(900); return ks(); };
  const k0 = await ks(); say = 'none'; const k1 = await again(), k2 = await type('wrong-key-0123456789ab'); say = 0; const k3 = await type(NEW); say = GOOD; const k4 = await again(); say = 'none'; await again(); say = NEW; const k5 = await type(NEW);
  check('home: a keeper\'s key is kept with no signal and when refused; a new one takes its place only once it has opened an island', k0.key === GOOD && k0.own === 'OFFLINE' && !k0.form && k1.key === GOOD && k1.own === 'LOCKED' && k1.form && k2.key === GOOD && k3.key === GOOD && k3.form && k4.key === GOOD && k4.own !== 'LOCKED' && !k4.form && k5.key === NEW && !k5.form, JSON.stringify({ k0, k1, k2, k3, k4, k5 }));
  await page.evaluate(k => { localStorage.setItem('da.hm.key', '"old-key-0123456789abcd"'); localStorage.setItem('da.hm.key.was', JSON.stringify(k)); }, NEW); const k6 = await again();
  check('home: a slip the site refuses after all gives way to the key held before it', k6.key === NEW && k6.own !== 'LOCKED' && !k6.form, JSON.stringify(k6));
  await page.evaluate(() => { localStorage.removeItem('da.hm.key'); });
  /* a countdown comes back to its maker as they typed it */
  const cd = await page.evaluate(async () => { await new Promise(r => { const s = document.createElement('script'); s.src = '/info.js'; s.onload = r; document.head.appendChild(s); }); const go = (parts, typed) => { const d = document.createElement('div'); document.body.appendChild(d); let got = parts; INFO.edit(d, parts, p => { got = p; }); const i = d.querySelector('input[type="datetime-local"]'), v = i.value; if (typed) { i.value = typed; i.dispatchEvent(new Event('change')); } d.remove(); return typed ? got : v; };
    const kept = go([{ k: 'count' }], '2030-03-04T18:30'); return { kept: kept[0].at, back: go(kept) }; });
  check('an i\'s countdown shows its maker the time they typed, in their own clock', cd.back === '2030-03-04T18:30' && cd.kept === '2030-03-04T07:30:00.000Z', JSON.stringify(cd));
  await ctx.close();
} catch (e) { results.push(`FAIL  section home, slow and quick: ${e.message.split('\n')[0]}`); }

// ───────── keeper: an island's own home is the island itself, the same drawing as its twin, first in the drawer; each thing it can do
// stands on it; a ghost in pencil; the guide once; one thing opened at a time (ONLY=keeper) ─────────
let KKEY = null;
for (const [tag, vp, dark] of [['phone', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, false], ['phone-night', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }, true], ['desk', { width: 1280, height: 900 }, false], ['desk-night', { width: 1280, height: 900 }, true]]) if (run('keeper')) try {
  const ctx = await newCtx({ viewport: { width: vp.width, height: vp.height }, ...vp }); await wire(ctx, { dark }); const page = await ctx.newPage(); watch(page, 'keeper');
  await page.goto('https://oan.test/archipelagos.html'); const arc = await page.evaluate(() => ({ engine: /MAKE IT (RIGHT|WORK|BEAUTIFUL)/.test(document.body.innerText), tags: document.querySelectorAll('ul.tags').length, soon: /SOON/.test(document.body.innerHTML.replace(/<!--[^]*?-->/g, '')) }));
  const made = KKEY ? { s: 201 } : await page.evaluate(async n => { const r = await fetch('/api/ghost', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n }) }), j = await r.json(); return { s: r.status, key: j.key }; }, 'Keep Island');
  if (!KKEY) KKEY = made.key; await page.evaluate(k => localStorage.setItem('da.hm.key', JSON.stringify(k)), KKEY);
  await page.evaluate(n => localStorage.setItem('da.hm.night', JSON.stringify(n)), dark);   /* the home's own night */
  await page.goto('https://oan.test/#keeper'); await page.waitForSelector('.ik-map .isle-h .sand', { timeout: 20000 }); await sleep(900);
  const k0 = await page.evaluate(() => { const q = s => document.querySelector(s); return { marks: [...document.querySelectorAll('.ik-m')].map(m => m.dataset.ik + (m.disabled ? '-' : '')).join(), step: (q('.ik-step .ik-st') || {}).textContent, sn: (q('.ik-step .ik-sn') || {}).textContent, dots: document.querySelectorAll('.ik-step [data-ikj]').length, next: [...document.querySelectorAll('.ik-step [data-ikj]')].findIndex(b => !b.classList.contains('ok')), at: [...document.querySelectorAll('.ik-step [data-ikj]')].findIndex(b => b.classList.contains('on')), coast: !!q('.isle-h .sand') && !!q('.isle-h .th-pics') && !!window.ISLE, pencil: !!q('.ik-map.gh'), keepk: !!q('.mn-own [data-keepk]'), words: document.querySelectorAll('.ik-m b, .ik-tag').length, first: !!q('.mn-own .ik') && !!(q('.mn-own').compareDocumentPosition(q('.mn-secs')) & 4), icons: document.querySelectorAll('.ik-m svg').length, name: (q('.ik-nm') || {}).textContent,
    over: [...document.querySelectorAll('.ik-m')].some(m => { const r = m.getBoundingClientRect(), b = q('.ik-map').getBoundingClientRect(); return r.left < b.left - 1 || r.right > b.right + 1; }) }; });
  await page.locator('.ik').scrollIntoViewIfNeeded(); await shot(page, `keeper-${tag}-guide.png`);
  await page.evaluate(() => document.querySelector('.mn-own [data-ikj="0"]').click()); await sleep(300); k0.step1 = await page.evaluate(() => (document.querySelector('.ik-step .ik-st') || {}).textContent); k0.bench = await page.evaluate(() => (document.querySelector('.mn-own .ik-step [data-twin]') || {}).textContent);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => document.querySelector('.mn-own [data-ikn]').click()); await sleep(250); } await page.evaluate(() => document.querySelector('.mn-own [data-ikb]').click()); await sleep(250);
  const k1 = await page.evaluate(() => ({ tour: !!document.querySelector('.ik-tour'), pane: (document.querySelector('.ik-step') || { dataset: {} }).dataset.pane, sn: (document.querySelector('.ik-step .ik-sn') || {}).textContent, at: [...document.querySelectorAll('.ik-step [data-ikj]')].findIndex(b => b.classList.contains('on')), eng: !!document.querySelector('.mn-own details.ik-eng [data-keepk]') }));
  await page.click('.ik-m[data-ik="gap"]'); await sleep(200); await page.click('.ik-gauge [data-gap="60"]'); await sleep(900);
  const k2 = await page.evaluate(() => ({ pane: (document.querySelector('.ik-step') || { dataset: {} }).dataset.pane, on: (document.querySelector('.ik-gauge .on') || { dataset: {} }).dataset.gap, set: document.querySelector('.ik-m[data-ik="gap"]').classList.contains('set') }));
  await page.click('.ik-m[data-ik="links"]'); await sleep(300); await page.locator('.ik').scrollIntoViewIfNeeded(); await shot(page, `keeper-${tag}-open.png`);
  const k3 = await page.evaluate(() => ({ pane: (document.querySelector('.ik-step') || { dataset: {} }).dataset.pane, plugs: document.querySelectorAll('.ik-pane .ik-plug').length, panes: document.querySelectorAll('.ik-step').length }));
  if (tag === 'phone') {   /* RADIO and BOOKS on the chart: its radio's place from this phone, 10 km, named; one book on its shelf */
    await ctx.grantPermissions(['geolocation'], { origin: 'https://oan.test' }); await ctx.setGeolocation({ latitude: -36.8485, longitude: 174.7633 });
    await page.click('.ik-m[data-ik="radio"]'); await sleep(300); await page.click('.ik-step [data-rhere]'); await sleep(600); await page.click('.ik-step [data-rkm="10"]'); await sleep(300);
    await page.fill('.ik-raf input[name="n"]', 'Tāmaki Makaurau'); await page.click('.ik-raf button'); await sleep(1200);
    await page.click('.ik-m[data-ik="books"]'); await page.waitForSelector('.ik-spine', { timeout: 8000 }).catch(() => {}); const sp = await page.evaluate(() => document.querySelectorAll('.ik-spine').length);
    await page.click('.ik-spine >> nth=1').catch(() => {}); await sleep(1200); await page.locator('.ik').screenshot({ path: `${SHOTS}/keeper-${tag}-books.png`, animations: 'disabled' }).catch(() => {});
    const kr = await page.evaluate(async k => { const j = await (await fetch('/api/island', { headers: { authorization: 'Bearer ' + k } })).json(); return { radio: j.home && j.home.radio, books: j.home && j.home.books, at: JSON.parse(localStorage.getItem('da.radio.at') || 'null') }; }, KKEY);
    check('keeper: RADIO takes its place from the phone, how far and its name; BOOKS shows the shelf as spines and a tap puts one on the island\'s shelf', kr.radio && Math.abs(kr.radio.lat + 36.8485) < 0.001 && kr.radio.km === 10 && kr.radio.name === 'Tāmaki Makaurau' && sp >= 10 && kr.books && kr.books.length === 1, JSON.stringify({ kr, sp }));
  }
  for (const k of ['printer', 'home', 'passes']) { await page.click(`.ik-m[data-ik="${k}"]`); await sleep(300); await page.locator('.ik').screenshot({ path: `${SHOTS}/keeper-${tag}-${k}.png`, animations: 'disabled' }).catch(() => {}); }
  check(`keeper (${tag}): an island's home is the island itself, the twin's drawing, first in the drawer, set up a step at a time (a strip of the steps, how many are done, the key folded away under ENGINE, BUILD with its SET UP first, then BACK and NEXT through each step, or a tap on the island goes to that step), no word tags on it, a ghost in pencil, no icons; one step shows at a time and a change shows on it; the island page keeps its engine words and tags to itself`,
    made.s === 201 && k0.bench === 'SET UP' && k0.keepk && k0.words === 0 && /printer,home,pics/.test(k0.marks) && k0.coast && k0.pencil && k0.first && !k0.icons && !arc.engine && !arc.tags && !arc.soon && /^BUILD/.test(k0.step1 || '') && k0.at === k0.next && k0.dots >= 10 && !k0.over && /KEEP/i.test(k0.name || '') && !k1.tour && k1.pane === 'pics' && k1.at === 2 && /^\d+ OF \d+ DONE$/.test(k1.sn || '') && k1.eng && k2.pane === 'gap' && k2.on === '60' && k2.set && k3.pane === 'links' && k3.plugs > 3 && k3.panes === 1,
    JSON.stringify({ arc, made, k0, k1, k2, k3 }));
  /* the top bar's switch: novel.global or this island, each home kept apart */
  const ev = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), g = document.getElementById('hm-env'), out = { shown: !!g && !g.hidden, names: g ? [...g.querySelectorAll('button')].map(b => b.getAttribute('aria-label')).join('|') : '', marks: g ? [...g.querySelectorAll('button')].every(b => !b.textContent.trim() && b.querySelector('svg')) : false, mid: g ? (() => { const d0 = g.style.display; g.style.display = 'flex'; const r = g.getBoundingClientRect(); g.style.display = d0; return r.width > 40 && Math.abs(r.left + r.width / 2 - innerWidth / 2) < 2; })() : false, away: !!g && getComputedStyle(g).display === 'none' }; if (!out.shown) return out;
    g.querySelector('[data-env="isle"]').click(); await z(300); out.isle = JSON.parse(localStorage.getItem('da.hm.env')); out.hero = (document.querySelector('.sk-intro') || { getAttribute: () => '' }).getAttribute('aria-label'); out.wall = !!document.querySelector('[data-id="portfolio"] .rc-wall') || !document.querySelector('[data-id="portfolio"]'); g.querySelector('[data-env="ng"]').click(); await z(300); out.ng = JSON.parse(localStorage.getItem('da.hm.env')); out.hero0 = (document.querySelector('.sk-intro') || { getAttribute: () => '' }).getAttribute('aria-label'); return out; });
  /* a share link: nothing while it is off; on, the island shows by its id, never its key */
  const shr = await page.evaluate(async () => { const z = ms => new Promise(r => setTimeout(r, ms)), id = (JSON.parse(localStorage.getItem('da.hm.isle') || 'null') || {}).id, out = { id };
    out.before = (await fetch('/api/visit/' + id)).status; const b = document.querySelector('.mn-own [data-shon]'); if (b) { b.click(); await z(1200); }
    const r = await fetch('/api/visit/' + id), j = r.ok ? await r.json() : {}; out.after = r.status; out.name = j.name; out.nokey = !JSON.stringify(j).includes(localStorage.getItem('da.hm.key').replace(/"/g, ''));
    out.link = (document.querySelector('.mn-own .ik-shr input') || {}).value || ''; const f = document.querySelector('.mn-own [data-shoff]'); if (f) { f.click(); await z(1200); } out.off = (await fetch('/api/visit/' + id)).status; return out; });
  check(`keeper (${tag}): a ghost island shows by a share link only while its keeper shares it, never with its key`, shr.before === 404 && shr.after === 200 && /KEEP/i.test(shr.name || '') && shr.nokey && /\?visit=/.test(shr.link) && shr.off === 404, JSON.stringify(shr));
  check(`keeper (${tag}): the top bar switches the home between novel.global and this island by two marks in its middle (no words), each kept apart, the switch out of sight while a menu is open; on the island its front card is its own and the portfolio shows the visitor's own work`, ev.shown && ev.away && /NOVEL\.GLOBAL\|GHOST/.test(ev.names) && ev.marks && ev.mid && ev.isle === 'isle' && ev.ng === 'ng' && /KEEP ISLAND/i.test(ev.hero || '') && ev.wall && ev.hero0 === 'Island Archipelagos', JSON.stringify(ev));
  /* the twin lives under the home's top bar: #twin opens it as a card experience; one Irukandji only (the bar's), none drawn on the island or in the dock */
  await page.goto('https://oan.test/#twin'); await page.waitForSelector('#hm-x.on iframe[src*="twin?in=1"]', { timeout: 15000 }); await sleep(2500);
  const tw = await page.evaluate(() => { const x = document.querySelector('#hm-x'), f = x.querySelector('iframe[src*="twin?in=1"]'), d = f.contentDocument; return { under: Math.round(x.getBoundingClientRect().top) > 20, hash: location.hash, inn: d.documentElement.classList.contains('in'), sea: d.querySelector('.sea') && getComputedStyle(d.querySelector('.sea')).display, jl: d.querySelectorAll('#ik, .jl').length + document.querySelectorAll('.isle-h .jl').length, lb: !!document.getElementById('lb') }; });
  check(`keeper (${tag}): a twin opened on its own opens inside the home, under the top bar, its own banner put away, no disclosure over it (the keeper’s own island); no second jellyfish anywhere on the island`,
    tw.under && !tw.hash && tw.inn && tw.sea === 'none' && tw.jl === 0 && !tw.lb, JSON.stringify(tw));
  /* the site's fresh start (its epoch): a phone meeting it first only learns it, so a slip's key and its twin survive the first visit;
     a changed epoch lets go of what the phone kept, never an island's key */
  const ep = e => admin('settings', { epoch: e });
  const kept = () => page.evaluate(() => ({ ep: localStorage.getItem('da.epoch'), key: !!localStorage.getItem('da.hm.key'), x1: localStorage.getItem('da.hm.x1'), sheet: document.querySelector('#hm-x').classList.contains('on') }));
  await page.evaluate(() => { localStorage.removeItem('da.epoch'); localStorage.setItem('da.hm.x1', '1'); });
  await ep('e1'); await page.goto('about:blank'); await page.goto('https://oan.test/#twin'); await sleep(3500); const ep1 = await kept();
  await ep('e2'); await page.goto('about:blank'); await page.goto('https://oan.test/'); await sleep(3500); const ep2 = await kept(); await ep('');
  check(`keeper (${tag}): a first visit only learns the site's fresh start (the key kept, the twin open); a new fresh start lets go of the rest, never the island's key`,
    ep1.ep === 'e1' && ep1.key && ep1.x1 === '1' && ep1.sheet && ep2.ep === 'e2' && ep2.key && ep2.x1 === null, JSON.stringify({ ep1, ep2 }));
  await ctx.close();
} catch (e) { results.push(`FAIL  section keeper: ${e.message.split('\n').slice(0, 8).join(' | ')}`); }

// ───────── aura: the showcase at /. The seed, the bang, the globe, the irukandji, one piece through its four steps (ONLY=aura) ─────────
for (const AD of (process.env.AURA_DESK ? [true] : [false, true])) if (run('aura')) try {
  const tag = AD ? 'desk' : 'phone', P = AD ? 'ad' : 'ap';
  if (!AD) { const src = fs.readFileSync(path.join(ROOT, 'src/base/aura.js'), 'utf8');
    check('the aura is plain script for old phones too: no optional chaining, no ??', !/\?\.[a-zA-Z_$[(]|\?\?/.test(src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/'(?:\\.|[^'\\])*'/g, "''")));
    check('the aura never opens another window', !/target=["']?_blank|window\.open\(/.test(src)); }
  const geo = { geolocation: { latitude: -37.7712, longitude: 144.9611, accuracy: 30 }, permissions: ['geolocation'] };
  const ctx = await newCtx(AD ? { timezoneId: 'Australia/Melbourne', ...geo } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, timezoneId: 'Australia/Melbourne', ...geo });
  await ctx.setExtraHTTPHeaders({ 'cf-connecting-ip': AD ? '10.9.0.2' : '10.9.0.1' }); await wire(ctx, { plain: true });
  /* the journey from its very start, once: only the eye in the middle; a photo taken opens the map's disc alone */
  if (!AD) { const jc = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(jc, { plain: true }); const jp = await jc.newPage(); watch(jp, 'aura-journey');
    await jp.goto('https://oan.test/?aura'); await jp.waitForSelector('#aura'); await sleep(900); await jp.mouse.click(195, 422); await sleep(3200);
    const j0 = await jp.evaluate(() => ({ orbs: [...document.querySelectorAll('.au-orb')].filter(o => getComputedStyle(o).display !== 'none').length, eye: getComputedStyle(document.querySelector('#au-eyec')).display, snd: getComputedStyle(document.querySelector('#au-snd')).display, yours: document.querySelector('#au-yours').hidden }));
    await jp.evaluate(() => { localStorage.setItem('da.who.pass', '1'); window.dispatchEvent(new Event('ng-level')); }); await sleep(600);
    const j1 = await jp.evaluate(() => ({ orbs: [...document.querySelectorAll('.au-orb')].map(o => getComputedStyle(o).display !== 'none'), yours: document.querySelector('#au-yours').hidden, lv: localStorage.getItem('da.lv') }));
    check('the journey: at first only the eye in the middle (no discs, no sound key, nothing kept yet); a photo taken opens the map disc alone, and the key for what is kept', j0.orbs === 0 && j0.eye === 'block' && j0.snd === 'none' && !j0.yours && j1.orbs.join() === 'true,false,false' && j1.lv === '1', JSON.stringify({ j0, j1 }));
    await jc.close(); }
  /* proof of presence: without a printed code the devices are seen, locked, and open nothing; with one they open */
  if (!AD) { await admin('settings', { allOpen: false });   /* what a printed code guards is checked with ALL OPEN off */
    const nc = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); await wire(nc, { plain: true, nocode: true }); await nc.addInitScript(() => { try { if (!localStorage.getItem('da.lv')) localStorage.setItem('da.lv', '6'); } catch (e) { /* no storage */ } });
    const np = await nc.newPage(); watch(np, 'aura-nocode'); await np.goto('https://oan.test/?aura'); await np.waitForSelector('#aura'); await sleep(1200);
    const n0 = await np.evaluate(async () => { document.querySelector('.au-tab[data-s="0"]').click(); await new Promise(r => setTimeout(r, 500)); const ks = [...document.querySelectorAll('.au-dev:not(.au-chatk):not([hidden])')]; window.AURA.dev(0); await new Promise(r => setTimeout(r, 400));
      const shut = !document.querySelector('.au-win:not(.away)'); localStorage.setItem('da.who.ok', '1'); window.AURA.dev(0); await new Promise(r => setTimeout(r, 600));
      return { seen: ks.length, locked: ks.every(k => k.classList.contains('locked')), shut, open: !!document.querySelector('.au-win:not(.away)') }; });
    check('aura: without a printed code the devices are seen with a lock and open nothing; a printed code opens them', n0.seen > 0 && n0.locked && n0.shut && n0.open, JSON.stringify(n0)); await admin('settings', { allOpen: true });
    const n1 = await np.evaluate(async () => { localStorage.removeItem('da.aura.sov'); document.querySelector('#au-catch').click(); await new Promise(r => setTimeout(r, 900)); const v = document.querySelector('#au-map #au-sov'), inMap = !!(v && v.closest('#au-map')), b = document.querySelector('.au-brief'), t0 = b && b.textContent; if (b) b.click(); const t1 = b && b.textContent; if (v) v.click(); await new Promise(r => setTimeout(r, 900));
      return { veil: !!v, inMap, words: v ? v.textContent : '', cycled: !!t0 && t0 !== t1, gone: !document.querySelector('#au-sov'), seen: localStorage.getItem('da.aura.sov') }; });
    check('aura: the first time El Niño opens, the Country veils its map alone until touched, then never again; its tip changes with each touch', n1.veil && n1.inMap && /sovereignty/i.test(n1.words) && n1.cycled && n1.gone && n1.seen === '1', JSON.stringify(n1));
    await nc.close(); }
  await ctx.addInitScript(() => { try { if (!localStorage.getItem('da.lv')) localStorage.setItem('da.lv', '4'); } catch (e) { /* no storage */ } });
  const page = await ctx.newPage(); watch(page, 'aura-' + tag);
  const st = () => page.evaluate(() => window.AURA.state());
  const panelText = () => page.evaluate(() => document.querySelector('#au-panel').innerText.trim());
  const toIruk = async s => { await page.mouse.click(AD ? 720 : 195, AD ? 450 : 422); await sleep(3000); await page.evaluate(n => document.querySelector(`.au-orb[data-s="${n}"]`).click(), s); await page.waitForFunction(() => window.AURA.state().mode === 'iruk', null, { timeout: 5000 }); await sleep(600); };
  await page.goto('https://oan.test/?aura'); await page.waitForSelector('#aura'); await sleep(900); await shot(page, `${P}01-seed.png`);
  const s0 = await st(); const vis0 = await page.evaluate(() => ({ home: getComputedStyle(document.querySelector('#home')).display, orbs: [...document.querySelectorAll('.au-orb')].filter(o => getComputedStyle(o).display !== 'none').length, top: getComputedStyle(document.querySelector('#top')).display }));
  /* either side of the seed: making an island (its checklist, kept), and the network of islands */
  const sk = await page.evaluate(async () => { const s = id => { const b = document.getElementById(id); return b ? getComputedStyle(b).display : 'none'; }; const v = { isl: s('au-islk'), net: s('au-netk') };
    document.getElementById('au-islk').click(); await new Promise(r => setTimeout(r, 200)); const d = document.getElementById('au-isle'); v.steps = d ? d.querySelectorAll('.au-chk [data-k]').length : 0; v.links = d ? d.querySelectorAll('.au-chk a[href^="https"]').length : 0;
    document.getElementById('au-netk').click(); await new Promise(r => setTimeout(r, 400)); v.one = document.querySelectorAll('.au-side').length; v.net = !!document.getElementById('au-net');
    document.querySelector('#au-net .au-wx').click(); v.shut = !document.querySelector('.au-side'); v.mode = window.AURA.state().mode; return v; });
  check(`aura (${tag}): beside the seed, an island key (its checklist, the Imager and the island card linked) and a network key, one open at a time, the seed left as it was`, sk.isl !== 'none' && sk.steps === 8 && sk.links === 2 && sk.one === 1 && sk.net && sk.shut && sk.mode === 'seed', JSON.stringify(sk));
  check(`aura (${tag}): the start is a seed of light alone on the paper, no rings, keys or words yet`, s0.mode === 'seed' && vis0.home === 'none' && vis0.orbs === 0 && vis0.top === 'none', JSON.stringify({ s0, vis0 }));
  await page.mouse.click(AD ? 720 : 195, AD ? 450 : 422); await sleep(700); const s1 = await st(); await shot(page, `${P}02-bang.png`);
  await sleep(2600); const s2 = await st(); await shot(page, `${P}03-globe.png`);
  check(`aura (${tag}): a touch bursts it into the globe, and the drone begins at 70% of the base's (0.385)`, s1.mode === 'bang' && s2.mode === 'globe' && Math.abs(s2.hum - 0.385) < 1e-6, JSON.stringify({ s1: s1.mode, s2: s2.mode, hum: s2.hum }));
  const g = await page.evaluate(() => [...document.querySelectorAll('.au-orb')].map(o => ({ l: o.getAttribute('aria-label'), n: !o.querySelector('.au-rune, .au-n'), ring: !!o.querySelector('.au-ring'), op: +o.style.opacity, call: getComputedStyle(o.querySelector('.au-i')).animationName })));
  const bl = await page.evaluate(() => { const e = getComputedStyle(document.querySelector('#au-base')); return e.animationName + ' ' + e.animationDelay; });
  check(`aura (${tag}): the start's corner (open everything, and the mark) waits fifteen seconds on the globe before it shows, faint`, bl === 'au-late 15s', bl);
  check(`aura (${tag}): three ways in ride the rings (the map to notice, the pencil to W.I.S.H., the wave to design and print), each saying so once in plain words, and the eye in the middle prints a photo; only the first is lit and calls`, g.length === 3 && g.every(o => o.n && o.op > 0.2) && g.map(o => o.l).join() === 'notice,story,make' && (await page.evaluate(() => (document.querySelector('#au-eyec') || {}).getAttribute && document.querySelector('#au-eyec').getAttribute('aria-label'))) === 'Print a photo' && g[0].call === 'au-call' && g[0].ring && !g[1].ring && g[1].call !== 'au-call', JSON.stringify(g));
  check(`aura (${tag}): the hand-drawn lines and the drift are the brought-in projects (perfect-freehand, simplex-noise)`, s2.pf && s2.noise, JSON.stringify(s2));
  await page.evaluate(() => document.querySelector('.au-orb[data-s="0"]').click()); await sleep(500); const sm = await st(); await shot(page, `${P}04-morph.png`); await page.waitForFunction(() => window.AURA.state().mode === 'iruk', null, { timeout: 5000 }); await sleep(150);
  const s3 = await st(); const ik = await page.evaluate(() => ({ tabs: [...document.querySelectorAll('.au-tab')].map(t => t.getAttribute('aria-label') + (t.classList.contains('on') ? '*' : '')), words: [...document.querySelectorAll('.au-tab')].map(t => t.textContent.trim()).join(''),
    held: [...document.querySelectorAll('#au-catch, .au-grab')].filter(e => getComputedStyle(e).display !== 'none').map(e => e.id), url: location.href, eye: !!document.querySelector('#au-bell input[type=file]') && !document.querySelector('#au-panel .au-eye'),
    keys: [...document.querySelectorAll('#au-panel button:not(.au-go)')].length, go: !!document.querySelector('#au-panel .au-go[data-go="1"] .au-arrow') && document.querySelector('#au-panel .au-go').textContent.trim() === '', nums: document.querySelectorAll('.au-tab .au-n').length, titles: document.querySelectorAll('#aura [title]').length, ask: document.querySelector('.au-ask').textContent, ask0: document.querySelector('.au-ask').dataset.on,
    gap: (() => { const b = document.querySelector('#au-bell').getBoundingClientRect(), c = document.querySelector('#au-catch').getBoundingClientRect(); return Math.round(c.top - b.bottom); })() }));
  await page.mouse.move(150, 300); const qt0 = Date.now(); await page.waitForFunction(() => document.querySelector('.au-ask').classList.contains('on'), null, { timeout: 22000 }).catch(() => {}); const ask1 = await page.evaluate(() => ({ on: document.querySelector('.au-ask').classList.contains('on'), hint: document.querySelector('#au-panel p.au-hint').textContent, many: document.querySelectorAll('#aura .au-hint.on').length })); await shot(page, `${P}05-iruk.png`);
  check(`aura (${tag}): a page touched draws the rings in as the irukandji on the same paper: the bell is the eye, four steps at the tips as icons alone, one thing held below it, no words on hover`, sm.mode === 'morph' && s3.mode === 'iruk' && ['https://oan.test/', 'https://oan.test/?aura'].includes(ik.url) && ik.tabs.join() === 'notice*,story,make,print' && ik.words === '' && ik.held.join() === 'au-catch' && ik.eye && ik.keys === 0 && ik.titles === 0, JSON.stringify({ sm: sm.mode, s3: s3.mode, ik }));
  { const h0 = (await st()).halo; await page.mouse.move(300, 300); await sleep(700); await page.mouse.move(320, 310); await sleep(700); const h1 = (await st()).halo;
    check(`aura (${tag}): the thing held turns slowly round the tentacles, on a halo no one sees`, h1 > h0, JSON.stringify({ h0, h1 })); }
  check(`aura (${tag}): "what’s your intention?" and what to do come one at a time, after ten seconds of quiet, said plainly; the next step waits at the foot as a sign alone; no numbers by the steps`, ik.nums === 0 && ik.ask === 'what’s your intention?' && ik.ask0 === '7' && ask1.on && ask1.many === 1 && /write what you want to happen/.test(ask1.hint) && ik.go, JSON.stringify({ ask0: ik.ask0, ask1, go: ik.go }));
  if (AD) { await page.hover('#au-bell'); await sleep(200); const tone = await page.evaluate(() => window.__auraTone); await page.mouse.move(5, 500);
    check(`aura (${tag}): the eye and the thing held breathe, and sound a deep tone when the pointer finds them`, tone === 55 && await page.evaluate(() => getComputedStyle(document.querySelector('#au-catch')).animationName === 'au-breathe'), String(tone)); }
  const gate0 = await page.evaluate(() => document.querySelector('.au-go').classList.contains('wait'));
  await page.fill('#au-say', 'rainbow lorikeet fledgling on the path'); await sleep(500); const t1 = await panelText();
  const gate1 = await page.evaluate(() => document.querySelector('.au-go').classList.contains('wait'));
  check(`aura (${tag}): the way on shows only once the intention has a few words`, gate0 && !gate1, JSON.stringify({ gate0, gate1 }));
  const nx = await page.evaluate(() => (document.querySelector('.au-tab.next') || {}).dataset);
  check(`aura (${tag}): the line, and nothing said about it (no life, no place, no time) until it is caught; the next step breathes`, !/carlton|oct/i.test(t1.replace('rainbow lorikeet fledgling on the path', '')) && nx && nx.s === '1', JSON.stringify({ t1, nx }));
  await page.focus('#au-say'); await page.keyboard.press('Enter'); await sleep(900);
  const w0 = await page.evaluate(() => ({ intent: (document.querySelector('.au-intent') || {}).textContent, gate: document.querySelector('.au-go').classList.contains('wait'), v: [...document.querySelectorAll('.au-wish textarea')].map(t => t.value), says: [...document.querySelectorAll('.au-wish .au-wtip em')].map(b => b.textContent), alts: document.querySelectorAll('.au-alt').length, on: document.querySelector('.au-tab.on').getAttribute('aria-label') }));
  check(`aura (${tag}): the intention heads the poem, the four lines start empty (the way on hidden till each has words), each letter's words there when looked for`, w0.on === 'story' && w0.intent === 'rainbow lorikeet fledgling on the path' && w0.gate && w0.v.every(v => v === '') && w0.alts === 0 && w0.says.join('|') === 'What we know|It would be great|So let’s create|Here’s how it works', JSON.stringify(w0));
  await sleep(1100); await page.mouse.move(100, 300); await sleep(300); const f0 = (await st()).frames; await sleep(500); const wf = await page.evaluate(f0 => ({ form: window.AURA.state().form, mode: window.AURA.state().mode, hidden: document.hidden, loose: document.querySelector('#aura').classList.contains('loose'), beads: getComputedStyle(document.querySelector('.au-wish li'), '::after').backgroundImage, drift: document.querySelector('.au-tab').style.transform }), f0);
  await page.mouse.move(140, 320); await sleep(600); const drift2 = await page.evaluate(() => document.querySelector('.au-tab').style.transform); await shot(page, `${P}06-lines.png`);
  check(`aura (${tag}): in W.I.S.H. the four tentacles are the four lines, and the steps they let go of drift`, wf.form === 'wish' && wf.loose && /radial-gradient/.test(wf.beads) && wf.drift !== drift2, JSON.stringify({ ...wf, drift2 }));
  { const lb = page.locator('.au-wish li:nth-child(2) b'); if (AD) await lb.click(); else await lb.tap(); await page.waitForFunction(() => +getComputedStyle(document.querySelector('.au-wish li:nth-child(2) .au-wtip')).opacity > 0.6, null, { timeout: 4000 }).catch(() => {});
    const tip = await page.evaluate(() => { const t = document.querySelector('.au-wish li:nth-child(2) .au-wtip'); return { op: +getComputedStyle(t).opacity, txt: t.textContent }; }); await shot(page, `${P}06-tip.png`);
    check(`aura (${tag}): a letter pointed at or tapped says on its own line what goes there`, tip.op > 0.4 && /It would be great/.test(tip.txt) && /what you want to happen/.test(tip.txt), JSON.stringify(tip)); await page.mouse.move(5, 500); }
  await page.setInputFiles('#au-file', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await page.waitForFunction(() => window.AURA.state().piece.eye, null, { timeout: 8000 }).catch(() => {}); await sleep(300);
  const cam = await st(); await shot(page, `${P}07-eye.png`);
  const wph = await page.evaluate(() => { const i = document.querySelector('.au-whead img'); return i ? Math.abs(i.getBoundingClientRect().width / i.getBoundingClientRect().height - i.naturalWidth / i.naturalHeight) < 0.03 : false; });
  check(`aura (${tag}): the eye takes a photograph from W.I.S.H. and the step stays: what it saw sits in its pupil, and over the four lines, small and whole`, cam.stage === 1 && cam.piece.photo && cam.piece.eye && wph, JSON.stringify({ stage: cam.stage, photo: cam.piece.photo, eye: cam.piece.eye, wph }));
  const L4 = ['rainbow lorikeet fledgling on the path', 'Left to its parents', 'We walk round, dogs on leads', 'Until it flies'];
  await tap(page, '.au-wish textarea[data-i="0"]'); for (const l of L4) { await page.keyboard.type(l); await page.keyboard.press('Enter'); await sleep(150); } await sleep(600);
  const w1 = await st();
  check(`aura (${tag}): the four lines are one's own, written straight through (Enter goes on to the next, the last on to the art)`, JSON.stringify(w1.piece.lines) === JSON.stringify(L4) && w1.stage === 2, JSON.stringify({ lines: w1.piece.lines, stage: w1.stage }));
  await tap(page, '#au-catch', { force: true }); await sleep(1300); await shot(page, `${P}08-catch.png`);
  const c0 = await page.evaluate(() => ({ deep: window.AURA.state().deep, heads: document.querySelectorAll('#au-deep h1,#au-deep h2,#au-deep h3,#au-deep .au-dh,#au-deep em,#au-deep small').length, names: [...document.querySelectorAll('#au-names button')].map(b => b.textContent), map: !!document.querySelector('#au-map'), vals: document.querySelectorAll('#au-vals button').length, nino: !!document.querySelector('#au-nino:not([hidden]) .au-spark'), tiles: document.querySelectorAll('.au-tiles img').length, blend: getComputedStyle(document.querySelector('.au-tiles img') || document.body).mixBlendMode }));
  check(`aura (${tag}): the map, the lives, the readings and El Niño are one thing held, opened in the page's place, with no headings or notes over them`, c0.deep && c0.heads === 0 && c0.map && c0.vals > 1 && c0.nino && c0.tiles > 0 && c0.blend === 'luminosity', JSON.stringify(c0));
  check(`aura (${tag}): no life is offered: only the one named in one's own words shows until one is looked for`, c0.names.join() === 'Rainbow Lorikeet', JSON.stringify(c0.names));
  /* under the map: every life as a wall of photographs, by kind; a card turns over and can be caught; what to do now under El Niño */
  await page.waitForFunction(() => document.querySelectorAll('#au-spw .au-card').length >= 12, null, { timeout: 8000 }).catch(() => {});
  const sw0 = await page.evaluate(() => ({ n: document.querySelectorAll('#au-spw .au-card').length, kinds: document.querySelectorAll('#au-kinds button').length }));
  await page.evaluate(() => document.querySelector('#au-kinds [data-k="frogs"]').click()); await sleep(500);
  const sw1 = await page.evaluate(() => [...document.querySelectorAll('#au-spw .au-card')].slice(0, 6).map(c => (window.NG.DB().field.find(f => f.id === c.dataset.id) || {}).g));
  await page.evaluate(() => { const c = document.querySelector('#au-spw .au-card'); c.scrollIntoView(); c.click(); }); await sleep(700); await shot(page, `${P}08d-cards.png`);
  const flip = await page.evaluate(() => document.querySelector('#au-spw .au-card').classList.contains('flip'));
  check(`aura (${tag}): under the map, every life as a wall of photographs that keeps coming, narrowed by kind with small signs; a card turns over`, sw0.n >= 12 && sw0.kinds === 6 && sw1.length && sw1.every(g => /^(frog|lizard|snake|turtle)$/.test(g)) && flip, JSON.stringify({ sw0, sw1, flip }));
  await page.evaluate(() => document.querySelector('#au-kinds [data-k="all"]').click()); await sleep(300);
  await page.evaluate(() => document.querySelector('#au-actb').click()); await sleep(300);
  const acts = await page.evaluate(() => [...document.querySelectorAll('#au-acts li')].map(l => l.textContent));
  check(`aura (${tag}): El Niño has what to do now, in plain words (water out for wildlife, neighbours, fire danger, who to call)`, acts.length >= 6 && acts.some(a => /Wildlife Victoria/.test(a)) && acts.some(a => /VicEmergency/.test(a)), JSON.stringify(acts.slice(0, 3)));
  await page.evaluate(() => document.querySelector('#au-actb').click());
  await page.waitForFunction(() => window.AURA.state().me, null, { timeout: 6000 }).catch(() => {}); const me = (await st()).me;
  check(`aura (${tag}): the map shows where one is (the phone asked)`, me && Math.abs(me[0] + 37.7712) < 1e-3, JSON.stringify(me));
  await tap(page, '#au-near summary'); await page.waitForFunction(() => document.querySelectorAll('#au-nearl button').length > 1, null, { timeout: 8000 }).catch(() => {}); await shot(page, `${P}08b-near.png`);
  const nr = await page.evaluate(() => [...document.querySelectorAll('#au-nearl button')].map(b => b.firstChild.textContent));
  await tap(page, '#au-nearl button'); await sleep(300); const nc = (await st()).piece.caught;
  check(`aura (${tag}): what is near this place unfolds from one line, and a touch catches it`, nr.length > 1 && nc.includes('data'), JSON.stringify({ nr, nc }));
  await tap(page, '#au-near summary'); await sleep(200);
  const mb = await page.locator('#au-map').boundingBox(); await page.mouse.click(mb.x + mb.width * 0.6, mb.y + mb.height * 0.4); await sleep(400);
  await tap(page, '#au-names button'); await sleep(250); await page.fill('#au-q', 'frog'); await sleep(300);
  const found = await page.evaluate(() => [...document.querySelectorAll('#au-names button')].map(b => b.textContent));
  check(`aura (${tag}): a life is found by its name, and what was caught stays`, found[0] === 'Rainbow Lorikeet' && found.length > 1 && found.slice(1).every(n => /frog/i.test(n)), JSON.stringify(found));
  await page.waitForFunction(() => window.AURA.state().piece.spPhoto, null, { timeout: 8000 }).catch(() => {});
  check(`aura (${tag}): the life caught brings its own photograph, credited, for when there is none of one's own`, (await st()).piece.spPhoto, '');
  await tap(page, '#au-seab'); await page.waitForFunction(() => document.querySelectorAll('#au-sea button').length > 2, null, { timeout: 8000 }).catch(() => {}); await sleep(600); await shot(page, `${P}08c-season.png`);
  const sea = await page.evaluate(() => ({ rows: [...document.querySelectorAll('#au-sea button .t')].map(b => b.textContent), near: [...document.querySelectorAll('#au-sea button.near small')].map(b => b.textContent), ninoH: Math.round(document.querySelector('#au-nino').getBoundingClientRect().height) }));
  const why = await page.evaluate(() => (document.querySelector('.au-why') || {}).textContent || '');
  check(`aura (${tag}): El Niño says why it matters now, in plain words`, /El Niño is here/.test(why) && /fire risk/.test(why) && why.length < 200, why.slice(0, 120));
  check(`aura (${tag}): El Niño is small, and this month opens to what to watch for, those seen within a kilometre first`, sea.rows.length > 2 && sea.ninoH < 90, JSON.stringify(sea));
  await tap(page, '#au-seab'); await sleep(200);
  await page.fill('#au-q', ''); await tap(page, '#au-vals li:nth-child(1) button'); await sleep(250); await tap(page, '#au-nino'); await sleep(250);
  const c1 = await st(); const dots = await page.evaluate(() => document.querySelector('#au-catch b').textContent);
  check(`aura (${tag}): what is touched is caught (the life, a reading, El Niño, the map where it was), counted on the thing held`, ['map', 'life', 'data', 'nino'].every(k => c1.piece.caught.includes(k)) && dots.length === 4, JSON.stringify({ caught: c1.piece.caught, dots }));
  await tap(page, '#au-dx'); await sleep(1600); await shot(page, `${P}09-art.png`);
  const af = (await st()).form; check(`aura (${tag}): in art the four tentacles are the four sides round the piece`, af === 'frame2', af);
  const lay = (await st()).layers; check(`aura (${tag}): only the rings' own drone, no backing layers grown under it`, lay === 0, String(lay));
  await tap(page, '.au-tray [data-add="more"]'); await sleep(300);
  const a = await page.evaluate(() => { const c = document.querySelector('.au-drag canvas'), x = c.getContext('2d'); let sat = 0; for (let i = 0; i < 40; i++) { const d = x.getImageData(Math.floor(c.width * (0.2 + i / 70)), Math.floor(c.height * 0.2), 1, 1).data; sat = Math.max(sat, Math.max(d[0], d[1], d[2]) - Math.min(d[0], d[1], d[2])); }
    return { arts: [...document.querySelectorAll('[data-art]')].map(b => b.dataset.art + (b.classList.contains('on') ? '*' : '') + (b.textContent.trim() ? '+words' : '')), thumbs: [...document.querySelectorAll('[data-art] canvas')].filter(c => c.width > 0).length, marks: document.querySelectorAll('.au-tray [data-mark]').length, stamps: document.querySelectorAll('.au-tray [data-stamp]').length, words: !!document.querySelector('.au-tray [data-add="t"]'), w: c.width, sat }; });
  check(`aura (${tag}): one way of drawing it, the photograph whole in colour on blueprint; marks behind the dots and words to add, the stamps in the pixel maker`, a.arts.length === 0 && a.marks >= 4 && a.stamps === 0 && a.words && a.w === 900 && a.sat > 40, JSON.stringify(a));
  await tap(page, '.au-tray [data-mark="star"]'); await sleep(500); await tap(page, '.au-tray [data-add="t"]'); await sleep(300);
  /* on a phone, words come through a box focused in the tap itself (so the keyboard and its microphone come up), and go on with Enter or the tick */
  const ibx = await page.evaluate(() => ({ box: !!document.querySelector('#au-inbox'), focus: (document.activeElement || {}).id || '', edit: document.querySelector('#au-inarea') ? getComputedStyle(document.querySelector('#au-inarea')).userSelect : '' }));
  if (!AD) check(`aura (${tag}): on a phone, adding words opens a box with the cursor in it, ready to type, dictate or paste`, ibx.box && ibx.focus === 'au-inarea' && ibx.edit === 'text', JSON.stringify(ibx));
  await page.keyboard.type('hello, small one'); if (ibx.box) await page.keyboard.press('Enter'); await sleep(600); await shot(page, `${P}10-added.png`);
  const ad1 = await st(); await tap(page, '.au-tray [data-mark="heart"]'); await sleep(400); const sel = (await st()).sel; await tap(page, '.au-sel .au-rm'); await sleep(400); const ad2 = await st();
  check(`aura (${tag}): marks and words go on the poster (after the day's brief, which comes on a new poster), the one chosen can be taken off`, ad1.piece.adds.length === 3 && ad1.piece.adds[2].t === 'hello, small one' && sel === 'a3' && ad2.piece.adds.length === 3 && ad2.piece.adds.every(x => x.g !== 'heart'), JSON.stringify({ adds: ad1.piece.adds.map(x => x.g || x.t), sel, after: ad2.piece.adds.map(x => x.g || x.t) }));
  const before = (await st()).piece.pos.life; const cb = await page.locator('.au-drag canvas').boundingBox(); const dim = await page.evaluate(() => { const c = document.querySelector('.au-drag canvas'); return [c.width, c.height]; });
  const lb = (await st()).boxes.life, k = cb.width / dim[0], px = cb.x + (lb[0] + 30) * k, py = cb.y + (lb[1] + 30) * k;
  await page.mouse.move(px, py); await page.mouse.down(); await page.mouse.move(px - 120 * k, py - 400 * k, { steps: 6 }); await page.mouse.up(); await sleep(500); await shot(page, `${P}11-placed.png`);
  const after = (await st()).piece.pos.life;
  check(`aura (${tag}): the caught things are scraps on the poster, placed by hand`, !before && after && after[1] < 0.8, JSON.stringify({ before, after }));
  /* the one in hand turned, sized, toned, framed or not; the words typed on the poster only */
  await page.evaluate(() => window.AURA.state()); for (const t of ['r', 's+', 'tone', 'b']) { await page.evaluate(t => document.querySelector(`.au-sel [data-t="${t}"]`).click(), t); await sleep(150); }
  const tfl = (await st()).piece.tf.life || {};
  check(`aura (${tag}): what is in hand turns, grows, changes tone and loses its frame`, tfl.r === 15 && Math.abs(tfl.s - 1.15) < 1e-6 && tfl.tone === 'turn' && tfl.b === false, JSON.stringify(tfl));
  await tap(page, '.au-tray [data-add="p"]'); await sleep(600); const pixOn = await page.evaluate(() => !!document.querySelector('.au-pix canvas')); await shot(page, `${P}11c-pix.png`);
  await page.evaluate(() => document.querySelector('[data-px="cells"]').click()); await page.evaluate(() => document.querySelector('[data-px="put"]').click()); await sleep(400);
  const px2 = (await st()).piece.adds.filter(x => x.k === 'p');
  check(`aura (${tag}): the pixel irukandji moves while it is made, and one moment of it goes on the poster`, pixOn && px2.length === 1 && px2[0].cells === 32, JSON.stringify({ pixOn, px2 }));
  for (const sub of ['coral', 'trash', 'clip']) { await page.evaluate(q => document.querySelector(`[data-pxs="${q}"]`).click(), sub); await sleep(250); for (let k = 0; k < 5 && (await st()).pix.tone !== 'colour'; k++) await page.evaluate(() => document.querySelector('[data-px="tone"]').click()); await page.evaluate(() => document.querySelector('[data-px="put"]').click()); await sleep(250); }
  await shot(page, `${P}11d-found.png`); const found2 = (await st()).piece.adds.filter(x => x.k === 'p').map(x => x.sub + ':' + x.tone2);
  check(`aura (${tag}): beside it, coral, what the tide brings and paperclips, each its own and in colour if wanted`, found2.join() === 'jelly:ink,coral:colour,trash:colour,clip:colour', JSON.stringify(found2));
  const stOn = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); document.querySelector('.au-pix [data-pxmore]').click(); await w(300); document.querySelector('.au-pix [data-pxs="st3"]').click(); await w(300);
    const o = { n: document.querySelectorAll('.au-pix [data-pxs^="st"]').length, on: !!document.querySelector('.au-pix [data-pxs="st3"].on'), tray: document.querySelectorAll('.au-tray [data-stamp]').length };
    document.querySelector('.au-pix [data-pxs="jelly"]').click(); await w(300); document.querySelector('.au-pix [data-pxmore]').click(); await w(300); return o; });
  await shot(page, `${P}11b-stamps.png`); check(`aura (${tag}): the stamps all in the pixel maker, behind its dots (stay with the trouble picked), none on the tray`, stOn.n === 6 && stOn.on && stOn.tray === 0, JSON.stringify(stOn));
  await tap(page, '.au-tray [data-add="p"]'); await sleep(300);
  const nA = (await st()).piece.adds.length; await page.setInputFiles('.au-tray #au-file2', [{ name: 'a.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }, { name: 'b.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }]);
  await page.waitForFunction(n => window.AURA.state().piece.adds.filter(a => a.k === 'im').length === 2, null, { timeout: 8000 }).catch(() => {}); await sleep(600); await shot(page, `${P}11e-pictures.png`);
  const cp = await st(); const ims = cp.piece.adds.filter(a => a.k === 'im');
  await page.evaluate(() => document.querySelector('.au-sel [data-t="x"]').click()); await sleep(300); const cp2 = await st();
  /* the strip longer and shorter, what is on it staying put; pasting words; the page scrolling over the poster */
  const len0 = await page.evaluate(() => document.querySelector('.au-drag canvas').height); const ys0 = (await st()).piece.adds.map(a => a.y);
  await page.evaluate(() => document.querySelector('[data-add="len+"]').click()); await sleep(600);
  const len1 = await page.evaluate(() => document.querySelector('.au-drag canvas').height); const ys1 = (await st()).piece.adds.map(a => a.y);
  await page.evaluate(() => document.querySelector('[data-add="len-"]').click()); await sleep(600); const len2 = await page.evaluate(() => document.querySelector('.au-drag canvas').height);
  check(`aura (${tag}): the 80 mm strip is made longer and shorter, and what is on it stays where it was`, len1 === len0 + 300 && len2 === len0 && ys0.every((y, i) => Math.abs(y * len0 - ys1[i] * len1) < 1), JSON.stringify({ len0, len1, len2 }));
  await page.evaluate(() => { document.activeElement && document.activeElement.blur && document.activeElement.blur(); const dt = new DataTransfer(); dt.setData('text/plain', 'pasted words'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); }); await sleep(500);
  const pw = (await st()).piece.adds.filter(a => a.k === 't').map(a => a.t);
  const ta2 = await page.evaluate(() => getComputedStyle(document.querySelector('.au-drag canvas')).touchAction);
  if (!AD) { await page.evaluate(() => document.querySelector('[data-add="v"]').click()); await sleep(300);
    const pb = await page.evaluate(() => { const ar = document.querySelector('#au-inarea'), on = document.activeElement === ar; const dt = new DataTransfer(); dt.setData('text/plain', 'from the box'); ar.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true })); return on; }); await sleep(500);
    const pb2 = await page.evaluate(() => ({ box: !!document.querySelector('#au-inbox'), t: window.AURA.state().piece.adds.filter(a => a.k === 't').map(a => a.t) }));
    check(`aura (${tag}): on a phone, the paste key opens the box with the cursor in it; pasted there, the words go on the poster and the box closes`, pb && !pb2.box && pb2.t.includes('from the box'), JSON.stringify({ pb, pb2 })); }
  check(`aura (${tag}): words pasted go on the poster; the poster scrolls with the page unless a piece is in hand`, pw.includes('pasted words') && /pan-y/.test(ta2), JSON.stringify({ pw, ta2 }));
  check(`aura (${tag}): pictures added in art go on the poster as pieces of their own (the photograph stays), and come off again`, ims.length === 2 && cp.piece.photo && cp.piece.adds.length === nA + 2 && cp2.piece.adds.length === nA + 1, JSON.stringify({ ims: ims.length, photo: cp.piece.photo, n: [nA, cp.piece.adds.length, cp2.piece.adds.length] }));
  const txw = await page.evaluate(() => { const t = document.querySelector('#au-tx'), b = t && t.closest('.au-sel'); return t ? { col: getComputedStyle(t).color, inSel: !!b, pos: getComputedStyle(t).position } : null; });
  check(`aura (${tag}): words are typed on the poster only, nowhere beside it`, txw && txw.inSel && txw.pos === 'absolute' && /rgba\(0, 0, 0, 0\)|transparent/.test(txw.col), JSON.stringify(txw));
  await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(1500); await shot(page, `${P}12-print.png`);
  const pv = await page.evaluate(() => ({ keys: [...document.querySelectorAll('#au-panel button')].map(b => b.id).filter(k => k !== 'au-to'), words: [...document.querySelectorAll('#au-panel .au-press button:not(#au-to)')].map(b => b.textContent.trim()).join(''), catchShown: getComputedStyle(document.querySelector('#au-catch')).display, hero: !!document.querySelector('.au-eslide.now canvas'), strip: !!document.querySelector('.au-strip'), photo: !!document.querySelector('.au-press #au-file2') }));
  const qr = await page.evaluate(() => { const c = document.querySelector('.au-eslide.now canvas'), x = c.getContext('2d'), q = 260, d = x.getImageData(c.width - 56 - q, c.height - 56 - q, q, q).data; let light = 0, dark = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] > 225 && d[i + 1] > 225) light++; else if (d[i] < 60) dark++; } return { light, dark }; });
  check(`aura (${tag}): every poster carries a small code back to the site, dark on light so a phone reads it`, qr.light > 3000 && qr.dark > 1500, JSON.stringify(qr));
  /* white is where a poster starts; the key turns it blue and back */
  await tap(page, '#au-paper'); await sleep(500); const blue = await page.evaluate(() => window.AURA.state().piece.paper); await tap(page, '#au-paper'); await sleep(500);
  const wp = await page.evaluate(() => { const c = document.querySelector('.au-eslide.now canvas'), d = c.getContext('2d').getImageData(c.width - 4, 4, 1, 1).data; return { paper: window.AURA.state().piece.paper, px: [...d].slice(0, 3) }; }); await shot(page, `${P}12b-white.png`);
  check(`aura (${tag}): the poster prints on blue or on white, its words and marks turned to stay seen`, blue === 'blue' && wp.paper === 'white' && wp.px.every(v => v > 200), JSON.stringify({ blue, ...wp }));
  await tap(page, '#au-paper'); await sleep(400);
  check(`aura (${tag}): print is this one piece and one press, first, then its STYLE and TONE, where it goes (its only words) and save; making the style one's own, signal, paper, day or night and delete folded behind the dots; the thing held is put down`, pv.hero && pv.keys.filter(k => k && k !== 'au-to').join() === 'au-print,au-style,au-tone,au-mode,au-save,au-more,au-sted,au-sigk,au-paper,au-pnight,au-reset' && !pv.photo && /^(80 mm|80 mm \+ mesh|wall only)···$/.test(pv.words) && pv.catchShown === 'none' && !pv.strip, JSON.stringify(pv));
  /* 1.0 C: one touch on STYLE sets the whole receipt in the next style, still all solid ink; four touches more come back to the house */
  const pxOf = async u => page.evaluate(async u2 => { const im = new Image(); im.src = u2; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let grey = 0, black = 0, top = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] !== 0 && d[i] !== 255) grey++; else if (!d[i]) { black++; if (i < c.width * 4 * 30) top++; } } return { w: c.width, h: c.height, grey, black, top }; }, u);
  const rHouse = await page.evaluate(() => window.AURA.receipt(512)); await tap(page, '#au-style'); await sleep(900);
  const sid = await page.evaluate(() => window.AURA.state().piece.style), rPress = await page.evaluate(() => window.AURA.receipt(512));
  const pH = rHouse && await pxOf(rHouse), pP = rPress && await pxOf(rPress);
  if (rHouse) fs.writeFileSync(`${SHOTS}/${P}12e-style-house.png`, Buffer.from(rHouse.split(',')[1], 'base64')); if (rPress) fs.writeFileSync(`${SHOTS}/${P}12f-style-press.png`, Buffer.from(rPress.split(',')[1], 'base64'));
  check(`aura (${tag}): one touch on STYLE sets the whole receipt in the next style (PRESS: its type, its top a solid band), every dot still black or white`, sid === 'press' && pH && pP && pH.grey === 0 && pP.grey === 0 && pP.w === 512 && Math.abs(pP.top - pH.top) > 5000 && Math.abs(pP.black - pH.black) > 3000, JSON.stringify({ sid, pH, pP }));
  for (let i = 0; i < 8 && (await page.evaluate(() => window.AURA.state().piece.style)) !== 'house'; i++) { await tap(page, '#au-style'); await sleep(300); }
  check(`aura (${tag}): the styles go round and come back to the house`, (await page.evaluate(() => window.AURA.state().piece.style)) === 'house');
  /* TONE: three sliders at DEFAULT; LIGHT up half lifts this phone's prints, the key marked; DEFAULT puts it back */
  await tap(page, '#au-tone'); await sleep(500); await page.evaluate(() => document.querySelector('#au-tnp').scrollIntoView({ block: 'center' })); await sleep(300); await shot(page, `${P}12g-tone.png`);
  const tn = await page.evaluate(async () => { const q = s => document.querySelector(s), o = {}; o.labels = [...document.querySelectorAll('#au-tnp label span')].map(e => e.textContent).join(); o.says = [...document.querySelectorAll('#au-tnp output')].map(e => e.textContent).join(); o.off = q('#au-tnp .au-tn0').disabled;
    const r = q('#au-tnp [data-t="light"]'); r.value = '50'; r.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(z => setTimeout(z, 300));
    o.say = r.nextElementSibling.textContent; o.mid = window.NG.pq().gamma; o.set = q('#au-tone').classList.contains('set'); q('#au-tnp .au-tn0').click(); await new Promise(z => setTimeout(z, 200));
    o.back = window.NG.dial(); o.mid0 = window.NG.pq().gamma; o.unset = !q('#au-tone').classList.contains('set'); o.say0 = q('#au-tnp output').textContent; o.wide = document.documentElement.scrollWidth <= innerWidth; return o; });
  await tap(page, '#au-tone'); await sleep(300);
  check(`aura (${tag}): TONE opens LIGHT, DETAIL and CONTRAST at DEFAULT; light up half lifts this phone's prints and marks the key; DEFAULT puts it all back`, tn.labels === 'LIGHT,DETAIL,CONTRAST' && tn.says === 'DEFAULT,DEFAULT,DEFAULT' && tn.off && tn.say === '+50%' && tn.mid === 0.43 && tn.set && tn.back === null && tn.mid0 === 0.85 && tn.unset && tn.say0 === 'DEFAULT' && tn.wide && !(await page.$('#au-tnp')), JSON.stringify(tn));
  await tap(page, '#au-print'); await page.waitForFunction(() => { const p = document.querySelector('#au-pips .pips'); return p && p.title !== 'sending'; }, null, { timeout: 15000 }).catch(() => {}); const pips0 = await page.evaluate(() => (document.querySelector('#au-pips .pips') || {}).title); await sleep(600); const rnd = await st(); await shot(page, `${P}12c-round.png`);
  const sheet = await page.evaluate(async () => { const u = window.AURA.sheet(); if (!u) return null; const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; let grey = 0, black = 0; for (let i = 0; i < d.length; i += 4) { if (d[i] !== 0 && d[i] !== 255) grey++; else if (!d[i]) black++; } return { u, w: c.width, h: c.height, grey, black }; });
  if (sheet) fs.writeFileSync(`${SHOTS}/${P}12d-receipt.png`, Buffer.from(sheet.u.split(',')[1], 'base64'));
  check(`aura (${tag}): the receipt is every dot black or white (no faded greys), at the printer's full width`, sheet && sheet.grey === 0 && sheet.black > 2000 && sheet.w >= 512, JSON.stringify(sheet && { w: sheet.w, h: sheet.h, grey: sheet.grey, black: sheet.black }));
  check(`aura (${tag}): what goes to the 80 mm printer is the poster itself, all its art, at the printer's width`, rnd.print && rnd.print[0] >= 512 && rnd.print[0] <= 576 && rnd.print[1] > rnd.print[0], JSON.stringify(rnd.print));
  check(`aura (${tag}): printed, the round is over: the receipt rises up the print tentacle and the irukandji takes a bead`, rnd.round && rnd.piece.sent, JSON.stringify({ round: rnd.round, sent: rnd.piece.sent }));
  await page.waitForFunction(() => document.querySelector('#au-panel .au-wall .au-eslide.on img'), null, { timeout: 8000 }).catch(() => {}); await sleep(900); await shot(page, `${P}12e-wall.png`);
  const wl = await page.evaluate(() => ({ wall: !!document.querySelector('#au-panel .au-wall'), hero: !!document.querySelector('.au-eslide.now'), again: !!document.querySelector('#au-again'), clips: document.querySelectorAll('.au-eslide.on .au-clip').length, form: window.AURA.state().form, seed: (document.querySelector('#au-print') || { getAttribute: () => '' }).getAttribute('aria-label'), words: [...document.querySelectorAll('#au-panel .au-hint')].length }));
  const rnd2 = await page.evaluate(() => [...document.querySelectorAll('#au-wpress .au-k')].filter(b => b.getClientRects().length).map(b => { const r = b.getBoundingClientRect(), sm = b.matches('.au-sm:not(.au-nav)'), cs = getComputedStyle(b), bf = getComputedStyle(b, '::before');
    return Math.abs(r.width - r.height) < 1 && /flex/.test(cs.display) && (!sm || (cs.borderTopStyle === 'none' && /svg/.test(bf.backgroundImage) && Math.abs(parseFloat(bf.width) - r.width) < 1)); }));
  check(`aura (${tag}): the press's keys are round, never squeezed: fixed squares, the small ones ringed by a drawn circle of round dots (not a dotted border, which Safari draws uneven)`, rnd2.length >= 3 && rnd2.every(Boolean), JSON.stringify(rnd2));
  check(`aura (${tag}): printed, it goes up on the wall: hung by two clips on the line the print tentacle has become, a seed to begin again, a key to print it again, no words`, wl.wall && !wl.hero && wl.again && wl.clips === 2 && wl.form === 'line' && wl.seed === 'Begin a new piece' && wl.words === 0, JSON.stringify(wl));
  await tap(page, '.au-eslide.on'); await page.waitForFunction(() => window.AURA.state().showing && document.querySelector('.pswp .au-x') && [...document.querySelectorAll('.pswp img.pswp__img:not(.pswp__img--placeholder)')].some(i => i.complete && i.naturalWidth), null, { timeout: 8000 }).catch(() => {}); await sleep(900);
  const pr = await page.evaluate(() => ({ pips: null, show: window.AURA.state().showing, folio: window.AURA.state().folio, img: (() => { const i = [...document.querySelectorAll('.pswp img.pswp__img:not(.pswp__img--placeholder)')].find(q => { const r = q.getBoundingClientRect(); return r.width && r.left >= -1 && r.right <= innerWidth + 1; }); if (!i) return {}; const r = i.getBoundingClientRect(); return { nw: i.naturalWidth, nh: i.naturalHeight, rw: r.width, rh: r.height, top: r.top, bottom: r.bottom, right: r.right, vh: innerHeight }; })(),
    x: (() => { const e = document.querySelector('.pswp .au-x'); if (!e) return {}; const r = e.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width }; })() }));
  await shot(page, `${P}13-folio.png`);
  const near = Math.hypot(pr.x.cx - pr.img.right, pr.x.cy - pr.img.top);
  check(`aura (${tag}): print sends the poster to novel.global, keeps it in colour on the wall, and opens it whole and full screen (PhotoSwipe)`, /waiting|shown|queued|printing|printed|held/.test(pips0) && pr.show && pr.folio === 1 && pr.img.nw === 900 && Math.abs(pr.img.rw / pr.img.rh - pr.img.nw / pr.img.nh) < 0.02 && pr.img.top >= 0 && pr.img.bottom <= pr.img.vh, JSON.stringify(pr));
  check(`aura (${tag}): the close sits on the poster's own corner, small and still easy to touch`, near < 40 && pr.x.w >= 30 && pr.x.w <= 36, JSON.stringify({ near, x: pr.x }));
  const zb = (await st()).zoom;
  await page.mouse.click(pr.img.right - pr.img.rw / 2, pr.img.top + pr.img.rh / 2); await page.waitForFunction(() => window.AURA.state().zoom > 1.5, null, { timeout: 3000 }).catch(() => {}); await sleep(400); const za = (await st()).zoom; await shot(page, `${P}14-zoom.png`);
  check(`aura (${tag}): the portfolio zooms in place, no new window`, Math.abs(zb - 1) < 0.01 && za > 1.5 && ['https://oan.test/', 'https://oan.test/?aura'].includes(page.url()), zb + ' → ' + za);
  await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.AURA.state().showing, null, { timeout: 4000 }).catch(() => {}); await sleep(300);
  const rec = (((await admin('stories?status=waiting')).stories) || []).filter(x => x.kind === 'record').map(x => JSON.parse(x.body)).find(b => b.text === 'rainbow lorikeet fledgling on the path');
  check(`aura (${tag}): the record carries one's own lines and only what was caught`, rec && JSON.stringify(rec.wish) === JSON.stringify(L4) && rec.tx && /Lorikeet/.test(rec.tx.cn), JSON.stringify(rec || {}).slice(0, 300));
  const sent = await page.evaluate(() => document.querySelector('#au-print').getAttribute('aria-label'));
  /* a printed piece does not come back as the next visit's start: notice is clear */
  await page.reload(); await page.waitForSelector('#aura'); await sleep(800); await toIruk(0); await sleep(500);
  const stale = await page.evaluate(() => ({ piece: window.AURA.state().piece, ph: !!document.querySelector('#au-panel .au-ph'), say: document.querySelector('#au-say').value }));
  check(`aura (${tag}): coming back after a print, notice is clear (the printed piece is on the wall, not left on the page)`, stale.piece === null && !stale.ph && stale.say === '', JSON.stringify(stale));
  /* printed, the round is over: going on begins the next piece, clear, and what is written there is what goes to print */
  await tap(page, '.au-tab[data-s=\"1\"]', { force: true }); await sleep(600);
  const nx1 = await page.evaluate(() => ({ piece: window.AURA.state().piece, v: [...document.querySelectorAll('.au-wish textarea')].map(t => t.value) }));
  await page.fill('.au-wish textarea[data-i="3"]', 'Until it flies, and after'); await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(1200);
  const both = await page.evaluate(() => ({ n: document.querySelectorAll('.au-eslide').length, now: document.querySelector('.au-eslide').classList.contains('now') && document.querySelector('.au-eslide').classList.contains('on') }));
  check(`aura (${tag}): print is the showcase: the piece being made in front, everything printed on the same line`, both.n === 2 && both.now, JSON.stringify(both));
  const nx2 = await page.evaluate(() => ({ lines: window.AURA.state().piece.lines, sent: window.AURA.state().piece.sent, hero: !!document.querySelector('.au-eslide.now canvas'), label: (document.querySelector('#au-print') || {}).getAttribute && document.querySelector('#au-print').getAttribute('aria-label') }));
  check(`aura (${tag}): printed, the round is over: the next W.I.S.H. begins clear, and goes to print as itself`, sent === 'Begin a new piece' && nx1.piece === null && nx1.v.every(v => v === '') && nx2.lines[3] === 'Until it flies, and after' && !nx2.lines[0] && !nx2.sent && nx2.hero && nx2.label === 'Print', JSON.stringify({ sent, nx1, nx2 }));
  /* the piece comes back with one, kept as it was typed even straight after a step */
  await tap(page, '.au-tab[data-s=\"1\"]', { force: true }); await sleep(400); await page.fill('.au-wish textarea[data-i="1"]', 'kept on the way'); await tap(page, '.au-tab[data-s=\"0\"]', { force: true }); await sleep(450);
  await page.reload(); await page.waitForSelector('#aura'); await sleep(800); await toIruk(0); await sleep(500);
  const back = await st();
  check(`aura (${tag}): the piece one was making is kept, every word, even typed just before changing step`, back.piece && back.piece.lines[3] === 'Until it flies, and after' && back.piece.lines[1] === 'kept on the way', JSON.stringify(back.piece && back.piece.lines));
  /* let go with its check: notice is clear */
  await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(800); await tap(page, '#au-reset'); await sleep(200); await tap(page, '#au-reset'); await sleep(600);
  const fresh = await page.evaluate(() => ({ piece: window.AURA.state().piece, stage: window.AURA.state().stage, ph: !!document.querySelector('#au-panel .au-ph'), say: (document.querySelector('#au-say') || {}).value }));
  check(`aura (${tag}): start again lets the piece go (with a check), and notice is clear`, fresh.piece === null && fresh.stage === 0 && !fresh.ph && fresh.say === '', JSON.stringify(fresh));
  await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(900); await sleep(600); const wall = await page.evaluate(() => ({ img: !!document.querySelector('.au-wall .au-eslide.on img'), emb: !!window.EmblaCarousel, n: document.querySelectorAll('.au-eslide').length, bring: !!document.querySelector('#au-bring'), drop: !!document.querySelector('#au-drop') })); await shot(page, `${P}15-wall.png`);
  check(`aura (${tag}): print with nothing being made is the wall, a light carousel (Embla) of what was printed`, wall.img && wall.emb && wall.n >= 1 && wall.bring && wall.drop, JSON.stringify(wall));
  await tap(page, '.au-eslide.on'); await page.waitForFunction(() => window.AURA.state().showing, null, { timeout: 6000 }).catch(() => {}); const wsh = (await st()).showing; await sleep(500); await page.keyboard.press('Escape'); await page.waitForFunction(() => !window.AURA.state().showing && !document.querySelector('.pswp'), null, { timeout: 5000 }).catch(() => {}); await sleep(300);
  check(`aura (${tag}): a touch on the one in front opens it full screen`, wsh, String(wsh));
  /* the wall's long row folds behind dots: two keys, and the rest unfolded */
  const fold = await page.evaluate(() => { const d = document.querySelector('#au-wpress .au-dots'), hid = [...document.querySelectorAll('#au-wpress .au-fold')].filter(b => !b.getClientRects().length).length; if (d) d.click(); return { dots: !!d, hid, open: [...document.querySelectorAll('#au-wpress .au-fold')].every(b => b.getClientRects().length) }; });
  check(`aura (${tag}): the wall's long row of keys folds behind dots, which unfold the rest`, fold.dots && fold.hid > 0 && fold.open, JSON.stringify(fold));
  await tap(page, '#au-bring'); await sleep(1200); const br = await st();
  check(`aura (${tag}): a finished piece is brought back to be worked on, everything as it was`, br.stage === 2 && br.piece && br.piece.lines[0] === L4[0] && br.piece.caught.length === 4 && br.piece.folioId && !br.piece.sent, JSON.stringify({ stage: br.stage, lines: br.piece && br.piece.lines }));
  await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(800); await tap(page, '#au-reset'); await sleep(200); await tap(page, '#au-reset'); await sleep(600);
  await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(800);
  /* the signal: a printed piece folded into one short line, and that line grown back into a whole piece */
  await tap(page, '#au-sigk'); await sleep(600); await shot(page, `${P}15b-signal.png`);
  const code = await page.evaluate(() => (document.querySelector('#au-sigt') || {}).textContent || '');
  const bytes = Buffer.byteLength(code);
  await page.fill('#au-sigi', code); await sleep(1500);
  const grown = await st();
  check(`aura (${tag}): a piece folds into one line short enough for a LoRa radio, and that line grows back into the whole piece`, /^ng:/.test(code) && bytes <= 200 && grown.stage === 3 && grown.piece && grown.piece.say === 'rainbow lorikeet fledgling on the path' && grown.piece.lines.filter(Boolean).length === 4 && grown.piece.caught.includes('life') && grown.piece.caught.includes('map'), JSON.stringify({ code, bytes, stage: grown.stage, piece: grown.piece && { say: grown.piece.say, lines: grown.piece.lines, caught: grown.piece.caught } }));
  await tap(page, '#au-reset'); await sleep(200); await tap(page, '#au-reset'); await sleep(600); await tap(page, '.au-tab[data-s=\"3\"]', { force: true }); await sleep(800);
  await tap(page, '#au-drop'); await sleep(200); await tap(page, '#au-drop'); await sleep(800); const dropped = await st();
  check(`aura (${tag}): a finished piece is taken down from the wall (with a check)`, dropped.folio === 0, String(dropped.folio));
  /* the deep engine as devices: one earned with a poster rides the ring under the eye; opened, the studio in a window over the aura, its own first visit skipped, the eye on its bar back */
  const dv = await page.evaluate(async () => { document.querySelector('.au-tab[data-s="0"]').click(); await new Promise(r => setTimeout(r, 400)); const ring = [...document.querySelectorAll('.au-dev:not([hidden])')].map(b => b.dataset.dev).join(); window.AURA.dev(1); await new Promise(r => setTimeout(r, 400)); const w = document.querySelector('.au-win'), f = w && w.querySelector('iframe');
    const open = !!w && !w.hidden, src = f ? f.getAttribute('src') : ''; w.querySelector('.au-wx').click(); await new Promise(r => setTimeout(r, 200)); const shut = w.classList.contains('away') && f.getAttribute('src') !== 'about:blank'; window.AURA.dev(1); await new Promise(r => setTimeout(r, 2500)); let view = '', rail = true; try { view = f.contentDocument.body.dataset.view; f.contentWindow.location.hash = 'print'; await new Promise(r => setTimeout(r, 900)); view += '/' + f.contentDocument.body.dataset.view; rail = getComputedStyle(f.contentDocument.querySelector('#rail')).display !== 'none'; } catch (e) { /* none */ } f.contentWindow.__same = 1; window.AURA.dev(2); await new Promise(r => setTimeout(r, 900)); const other = (f.contentWindow.__same === 1 ? 'same:' : 'new:') + (f.contentDocument.documentElement.className.match(/only-\w+/) || [''])[0] + ':' + f.contentDocument.body.dataset.view; w.querySelector('.au-wx').click(); return { ring, open, src, shut, view, rail, other }; });
  check(`aura (${tag}): a poster printed earns a device, and the irukandji holds out the one its step calls for (the intention device while noticing, the radio at W.I.S.H.); opened, the studio in a window over the aura on that device's page alone (no way to another; with a poster printed, design opens too), and the eye on its bar brings one back`, dv.ring === '1' && dv.open && /^\/studio\?from=aura&night=[01]&only=wish#wish$/.test(dv.src) && dv.shut && dv.view === 'signals/signals' && !dv.rail && dv.other === 'same:only-print:signs', JSON.stringify(dv));
  /* the sound desk: behind the sound key, a song made from the poster's lines, kept, and rendered as a loop of 45 seconds */
  await tap(page, '#au-snd'); await sleep(500); await shot(page, `${P}15c-sound.png`);
  const sd = await page.evaluate(async () => { const d = document.querySelector('.au-desk'); d.querySelector('[data-src="1"]').click(); await new Promise(r => setTimeout(r, 900)); document.querySelector('#sd-keep').click(); const s = window.AURA.desk(); const l = await window.AURA.songLoop(); window.AURA.desk(false); return { open: !!d, code: s && s.code, kept: window.AURA.desk(false) && s.kept, loop: l }; });
  check(`aura (${tag}): the sound key opens the sound desk: a song made of the places near (nothing played that is not made here), kept, and saved as a loop of 45 seconds`, sd.open && /^v1\d\d[.0-9]{32}(-[.0-9]{32}){3}$/.test(sd.code || '') && (sd.code.replace(/[^0-9]/g, '').length > 12) && sd.kept >= 1 && sd.loop && sd.loop.seconds === 45 && sd.loop.bytes > 1e6, JSON.stringify({ open: sd.open, code: sd.code, kept: sd.kept, loop: sd.loop }));
  /* stage 5's desk: the web of the radius as its own song, songs kept as a playlist that loops and stops, and nothing ever played that was not made */
  const pl = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); window.AURA.desk(); await w(400); const d = document.querySelector('.au-desk'); d.querySelector('[data-src="3"]').click(); await w(900); const web = window.AURA.desk();
    d.querySelector('#sd-keep').click(); if (window.AURA.desk().play) d.querySelector('#sd-go').click(); d.querySelector('#sd-list').click(); await w(300); const on = d.querySelector('.sd-amp').classList.contains('on') && !!d.querySelector('.sd-pl li.on'); d.querySelector('#sd-list').click(); const off = !window.AURA.desk().play;
    const n0 = window.AURA.state().piece ? window.AURA.state().piece.adds.length : 0; d.querySelector('#sd-lcard').click(); await w(900); const st = window.AURA.state(); window.AURA.desk(false);
    return { src: web.code.charAt(3), notes: web.code.slice(4).replace(/[^0-9]/g, '').length, on, off, card: st.piece.adds.slice(n0).some(a => a.crisp === 1), glyph: !!document.querySelector('.au-dev svg use, .au-dev svg path') }; });
  check(`aura (${tag}): the desk's web makes a song of the radius's constellations, the kept songs play in turn and stop, and the playlist goes onto the poster as line work with one code`, pl.src === '3' && pl.notes > 4 && pl.on && pl.off && pl.card, JSON.stringify(pl));
  /* one music at a time: the studio's radio coming on pauses the desk's song, and going off brings it back */
  const tt = await page.evaluate(async () => { const w = ms => new Promise(r => setTimeout(r, ms)); window.AURA.desk(); await w(300); const d = document.querySelector('.au-desk'); if (!window.AURA.desk().play) d.querySelector('#sd-go').click(); await w(200);
    const a = window.AURA.desk().play; window.postMessage({ ng: 'radio', on: true }, location.origin); await w(200); const b = window.AURA.desk().play, hum = window.__auraHum || 0;
    window.postMessage({ ng: 'radio', on: false }, location.origin); await w(200); const c = window.AURA.desk().play; if (c) d.querySelector('#sd-go').click(); window.AURA.desk(false); return { a, b, c, hum }; });
  check(`aura (${tag}): the desk's song and the studio's radio take turns: the radio on pauses the song (and the hum), off brings the song back`, tt.a && !tt.b && tt.c && !tt.hum, JSON.stringify(tt));
  await tap(page, '#au-up'); await page.waitForFunction(() => window.AURA.state().mode === 'globe', null, { timeout: 5000 }).catch(() => {}); const s4 = await st(); await shot(page, `${P}16-back.png`);
  check(`aura (${tag}): the line rising at the top takes it back up to the globe`, s4.mode === 'globe', s4.mode);
  await page.goto('https://oan.test/#radio'); await sleep(1200); const bs = await page.evaluate(() => ({ aura: document.querySelector('#aura').hidden, sheet: !document.querySelector('#sheet').hidden }));
  check(`aura (${tag}): the base's pages still open by link, the aura asleep under them`, bs.aura && bs.sheet, JSON.stringify(bs));
  await ctx.close();
} catch (e) { results.push(`FAIL  section aura: ${e.message.split('\n')[0]}`); }

// ───────── walk: every way through the base, on a phone, as a first visitor (ONLY=walk, screenshots for review) ─────────
if (ONLY.includes('walk')) try {
  const D = !!process.env.DESK;
  const ctx = await newCtx(D ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wire(ctx, { first: true, journey: true, plain: true }); const page = await ctx.newPage(); watch(page, 'walk');
  const W = async (n) => { await sleep(700); await shot(page, `w${D ? 'd' : ''}${n}.png`); };
  const step = async (n, f) => { try { await f(); } catch (e) { const at = await page.evaluate(() => { const s = document.querySelector('#sheet'); return (s.hidden ? 'hidden ' : '') + s.className + ' | ' + s.textContent.slice(0, 160) + ' | ' + [...s.querySelectorAll('[id]')].map(e => e.id).join(','); }).catch(() => ''); results.push(`FAIL  walk ${n}: ${e.message.split('\n')[0]} — ${at}`); } };
  await page.goto('https://oan.test/?base'); await sleep(2500); await W('01-open');
  await sleep(3000); await W('01b-turned');
  await step('photo', async () => { await page.evaluate(() => document.querySelector('#o-print').click()); await page.waitForSelector('#sheet .shot', { state: 'attached' }); await sleep(600); await W('02-print'); await page.setInputFiles('#sheet .shot', { name: 'lori.jpg', mimeType: 'image/jpeg', buffer: await exifJPEG() }); await page.waitForSelector('#n-say', { timeout: 10000 }); await W('03-photo'); });
  await step('line', async () => { await page.fill('#n-say', 'lorikeet fledgling on the path'); await sleep(1200); await W('04-line'); });
  await step('placed', async () => { await tap(page, '#n-next'); await page.waitForSelector('#n-seen, #p-slip', { state: 'attached' }); await sleep(2200); await W('06-placed'); });
  await step('design', async () => { await tap(page, '#n-print').catch(() => {}); await page.waitForSelector('#p-slip canvas'); await W('07-design');
    await tap(page, '#p-dots [data-a="sign"]'); await sleep(900); await W('07b-sign'); await tap(page, '#p-dots [data-a="photo"]'); await tap(page, '#p-wish'); await sleep(900); await W('08-wish'); });
  await step('send', async () => { await tap(page, '#p-send'); await sleep(1500); await W('09-sent'); await tap(page, '#p-send'); await page.waitForSelector('.wish-grid'); await sleep(800); await W('10-thread'); });
  await step('reply', async () => { await page.selectOption('#w-new select[data-o="1"]', { index: 2 }); await sleep(200); await tap(page, '#w-post'); await sleep(1200); await W('10b-replied'); });
  await step('radio', async () => { await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#radio'); await page.waitForFunction(() => document.querySelectorAll('.tiles button').length > 3, null, { timeout: 15000 }); await sleep(1500); await W('12-radio');
    await tap(page, '#d-rec'); await sleep(400); for (let k = 0; k < 4; k++) { await page.click(`.tiles button:nth-child(${k + 2})`); await sleep(260); } await W('12a-recorded');
    await page.click('#deck .ins[data-t="1"]'); await page.click('#deck .ins[data-t="1"]'); await sleep(300); await W('12b-settings');
    await tap(page, '#d-rec'); await tap(page, '#d-radar'); await sleep(2500); await W('12c-radar'); await tap(page, '#d-radar'); await tap(page, '#d-play');
    await page.click('.tiles button:nth-child(3)'); await sleep(800); await W('12d-peek'); });
  await step('sets', async () => { for (const k of [4, 5, 6, 7]) { await tap(page, '#pk-x').catch(() => {}); await page.click(`.tiles button:nth-child(${k})`); await sleep(500); } await tap(page, '#pk-x').catch(() => {});
    await tap(page, '#r-min'); await sleep(900); await W('12g-folded'); await tap(page, '#r-min'); await sleep(300);
    await tap(page, '#r-way [data-w="sets"]'); await sleep(600); await page.click('#r-body [data-c="0"]'); await sleep(500); await page.click('#r-body [data-c="1"]'); await sleep(1800); await W('12e-sets'); await tap(page, '#r-way [data-w="help"]'); await sleep(600); await W('12f-help'); });
  await step('wish', async () => { await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#wish'); await page.waitForSelector('.wish-grid'); await sleep(1200); await W('13-wish'); });
  await step('shop', async () => { await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#shop'); await sleep(1500); await W('14-shop'); });
  await step('map', async () => { await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#radio'); await sleep(600); await tap(page, '#b-map'); await sleep(3000); await W('15-map');
    const k = await page.evaluate(() => { const h = window.__base.hits().knots; const n = h.find(x => x.x > 40 && x.y > 120 && x.x < innerWidth - 40 && x.y < innerHeight - 120); return n ? [n.x, n.y] : null; });
    if (k) { await page.mouse.move(k[0], k[1]); await sleep(400); await W('15b-hover'); await page.mouse.click(k[0], k[1]); await sleep(800); await W('15c-peek'); } });
  await step('guide', async () => { await page.goto('https://oan.test/?base'); await page.goto('https://oan.test/?base#guide'); await sleep(1200); await page.click('.idx details.sec:nth-child(5) > summary').catch(() => {}); await sleep(400); await W('16-guide'); });
  await page.goto('https://oan.test/?base'); await sleep(800); await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light')); await sleep(400); await W('17-light');
  await ctx.close();
} catch (e) { results.push(`FAIL  section walk: ${e.message.split('\n')[0]}`); }

// ───────── studio: what the base's keys open, the first visit already walked (ONLY=studiolook) ─────────
if (ONLY.includes('studiolook')) try {
  for (const [tag, vp] of [['p', { width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }], ['d', { width: 1440, height: 900 }]]) {
    const ctx = await newCtx({ viewport: { width: vp.width, height: vp.height }, ...vp }); await wire(ctx, { front: true }); const page = await ctx.newPage(); watch(page, 'studiolook');
    for (const h of ['radio', 'wish', 'print', 'portfolio']) { await page.goto('https://oan.test/studio#' + h); await sleep(9000); await shot(page, `s-${tag}-${h}.png`); }
    await ctx.close();
  }
} catch (e) { results.push(`FAIL  section studiolook: ${e.message.split('\n')[0]}`); }

if (ONLY.includes('pt')) try {
  const ctx = await newCtx({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }); await wire(ctx, { first: true, journey: true }); const page = await ctx.newPage();
  for (const h of ['wish', 'print', 'radio']) { await page.goto('https://oan.test/studio?from=base#' + h); await sleep(8000);
    console.log(h, await page.evaluate(() => [[347, 758], [347, 760], [30, 20], [100, 20], [195, 25], [200, 700]].map(([x, y]) => { const e = document.elementFromPoint(x, y); const chain = []; let n = e; for (let i = 0; i < 4 && n; i++, n = n.parentElement) chain.push(n.tagName.toLowerCase() + (n.id ? '#' + n.id : '') + (n.className && typeof n.className === 'string' ? '.' + n.className.trim().split(/\s+/).join('.') : '')); return x + ',' + y + ' ' + chain.join(' < '); }).join('\n'))); }
  await ctx.close();
} catch (e) { results.push(`FAIL  section pt: ${e.message.split('\n')[0]}`); }
// ───────── look: screenshots for review only (ONLY=look) ─────────
if (ONLY.includes('look')) try {
  const W = +(process.env.W || 1440), Hh = +(process.env.H || 900); const phone = !!process.env.PHONE;
  const ctx = await newCtx({ viewport: { width: W, height: Hh }, ...(phone ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}) }); await wire(ctx); const page = await ctx.newPage(); watch(page, 'look');
  await page.goto('https://oan.test/studio'); await ready(page); await settle(page); await sleep(2500);
  const P = phone ? 'p-' : '';
  await shot(page, `${P}l01-radar.png`);
  await page.evaluate(() => { window.__da.life.reveal(); window.__da.setView(0); }); await sleep(1500); await shot(page, `${P}l02-now.png`);
  await page.evaluate(() => window.__da.setView(3)); await sleep(1500); await shot(page, `${P}l03-stories.png`);
  await page.evaluate(() => { const s = window.__da.S.signals.find(x => x.code === 'DA-0RNG'); window.__da.openSignal(s.key); }); await sleep(2500); await shot(page, `${P}l04-example.png`);
  await page.evaluate(() => window.__da.closeRecord()); await sleep(300);
  await page.evaluate(() => window.__da.selectTribe('tribe:T03')); await sleep(2200); await shot(page, `${P}l05-group.png`);
  await page.evaluate(() => window.__da.select(window.__da.S.heroes[0].id)); await sleep(2500); await shot(page, `${P}l06-hero.png`);
  await page.evaluate(() => { document.querySelector('#r-scroll').scrollTop = 600; }); await sleep(500); await shot(page, `${P}l07-hero-lower.png`);
  await page.evaluate(() => window.__da.closeRecord()); await sleep(300);
  await page.evaluate(() => window.__da.startPlace({ lat: -37.7712, lng: 144.9611 })); await sleep(1500); await shot(page, `${P}l08-place.png`);
  await page.evaluate(() => { const t = document.querySelector('#pl-text'); t.value = 'a ringtail possum on the ground, hurt'; t.dispatchEvent(new Event('input')); }); await sleep(900); await shot(page, `${P}l09-place-hurt.png`);
  await page.evaluate(() => window.__da.closeRecord()); await sleep(300);
  await page.evaluate(() => { const da = window.__da; da.life.reveal(); const it = da.life.items.find(i => i.inS && typeof i.o.id === 'number' && !i.o.hum && i.b.tone !== 'flora'); da.select(it.o.id); }); await sleep(2500); await shot(page, `${P}l10-card.png`);
  await page.evaluate(() => { const da = window.__da; const ns = [...da.strings.nodes.values()].filter(n => n.t !== 'pin').slice(0, 4); ns.forEach(n => { da.strings.tap(n.key); da.strings.tap(n.key); }); da.strings.tap(ns[0].key); }); await sleep(600); await shot(page, `${P}l11-strings.png`);
  await page.evaluate(() => { document.querySelector('#r-scroll').scrollTop = 900; document.querySelector('#r-strings details') && (document.querySelector('#r-strings details').open = true); }); await sleep(500); await shot(page, `${P}l12-card-lower.png`);
  await ctx.close();
} catch (e) { results.push(`FAIL  section look: ${e.message.split('\n')[0]}`); }

await browser.close(); await apiServer.close();
results.push(`${direct.size ? 'FAIL' : 'PASS'}  no browser asks iNaturalist or OpenStreetMap directly: novel.global asks for everyone${direct.size ? ` — ${[...direct].join(', ')}` : ''}`);
const fails = results.filter(r => r.startsWith('FAIL'));
console.log(results.join('\n'));
if (errors.length) console.log('\nERRORS\n' + [...new Set(errors)].slice(0, 30).join('\n'));
if (unexpected.size) console.log('\nUNEXPECTED HOSTS\n' + [...unexpected].join('\n'));
console.log(`\n${results.length - fails.length}/${results.length} passed`);
